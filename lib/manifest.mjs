import { createHash, randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import {
  lstat,
  mkdir,
  open,
  readdir,
  realpath,
  rename,
  stat,
  unlink,
} from 'node:fs/promises';
import { hostname } from 'node:os';
import path from 'node:path';
import { types as utilTypes } from 'node:util';

import {
  compareUnsignedUtf16,
  selectAuthoringUpstreamArtifactIds,
} from './authoring-phase-policy.mjs';
import { parseFrontmatter } from './frontmatter.mjs';
import { assertValidProjectProfileSource } from './project-profile.mjs';
import {
  assertValidRequirementsArtifactSource,
} from './requirements.mjs';
import { parseStrictJson } from './strict-json.mjs';

const ARTIFACT_TYPE_VALUES = Object.freeze([
  'project-profile',
  'requirements',
  'architecture',
  'high-level-design',
  'detailed-design',
  'test-spec',
  'execution-plan',
  'task',
  'delivery-report',
  'delivery-evidence',
  'increment-intent',
  'increment-design',
]);

const ARTIFACT_STATUS_VALUES = Object.freeze([
  'draft',
  'approval-required',
  'approved',
  'stale',
  'ready',
  'in-progress',
  'implemented',
  'completed',
  'verified',
  'delivered',
  'blocked',
  'superseded',
]);

export const ARTIFACT_TYPES = new Set(ARTIFACT_TYPE_VALUES);
export const ARTIFACT_STATUSES = new Set(ARTIFACT_STATUS_VALUES);

export const WORKFLOW_STATES = Object.freeze([
  'DISCOVERY',
  'REQUIREMENTS_DRAFT',
  'REQUIREMENTS_APPROVAL_REQUIRED',
  'ARCHITECTURE_DRAFT',
  'ARCHITECTURE_APPROVAL_REQUIRED',
  'INTENT_APPROVAL_REQUIRED',
  'DESIGN_APPROVAL_REQUIRED',
  'DESIGN_DERIVATION',
  'PLAN_READY',
  'IMPLEMENTING',
  'REVIEWING',
  'VERIFYING',
  'DELIVERED',
]);

const VALID_ARTIFACT_TYPES = new Set(ARTIFACT_TYPE_VALUES);
const VALID_ARTIFACT_STATUSES = new Set(ARTIFACT_STATUS_VALUES);
const VALID_WORKFLOW_STATES = new Set(WORKFLOW_STATES);
const CURRENT_PROJECT_PROFILE_STATUSES = new Set([
  'ready',
  'completed',
  'verified',
  'delivered',
]);
const PROJECT_ID_PATTERN = /^[a-z0-9][a-z0-9-]*$/;
const ARTIFACT_ID_PATTERN = /^[A-Z]+-[A-Z0-9]+-[0-9]{3}$/;
/*
 * Binds an artifact_type to its required artifact_id prefix, the same way
 * every other artifact type's contract module owns and enforces its own ID
 * shape (e.g. ARTIFACT_ID_PATTERNS in artifact-catalog.mjs for the
 * Machine-projected document types, TASK_ID_PATTERN/REPORT_ID_PATTERN/
 * EVIDENCE_ID_PATTERN in delivery-artifacts.mjs for the record types).
 * Scoped to only the two types this task introduces; the other eight types
 * remain governed solely by the generic ARTIFACT_ID_PATTERN here plus their
 * owning module's own binding.
 */
const ARTIFACT_TYPE_ID_PATTERNS = Object.freeze({
  'increment-intent': /^INT-[A-Z]{3}-[0-9]{3}$/,
  'increment-design': /^DSN-[A-Z]{3}-[0-9]{3}$/,
});
const CONTENT_HASH_PATTERN = /^sha256:[a-f0-9]{64}$/;
const ARTIFACT_RELATIONS = Object.freeze([
  'depends_on',
  'satisfies',
  'verified_by',
  'implemented_by',
  'supersedes',
]);
const LOCK_VERSION = 1;
const LOCK_TIMEOUT_MS = 5_000;
const LOCK_RETRY_MS = 25;
const LOCK_CREATION_GRACE_MS = 1_000;
const LOCK_OPERATION_RETRIES = 3;
const REMOTE_LOCK_STALE_MS = 24 * 60 * 60 * 1_000;
const MAX_LOCK_BYTES = 4_096;
const MAX_MANIFEST_BYTES = 16 * 1024 * 1024;
const MAX_REGISTERED_ARTIFACT_BYTES = 4 * 1024 * 1024;
const TEMP_NAME_PATTERN =
  /^\.manifest\.json\.[0-9]+\.[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}\.tmp$/;
const TOKEN_PATTERN =
  /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const DIRECTORY_SYNC_UNSUPPORTED = new Set([
  'EBADF',
  'EINVAL',
  'EISDIR',
  'ENOSYS',
  'ENOTSUP',
]);
const MANIFEST_ETAG = Symbol('manifest expected content hash');

class LostManifestLockError extends Error {
  constructor(message) {
    super(message);
    this.name = 'LostManifestLockError';
    this.code = 'ERR_MANIFEST_LOCK_LOST';
  }
}

function isPlainObject(value) {
  return (
    value !== null
    && typeof value === 'object'
    && !Array.isArray(value)
    && Object.getPrototypeOf(value) === Object.prototype
  );
}

function requirePlainObject(value, field) {
  if (!isPlainObject(value)) {
    throw new Error(`${field} must be a plain object`);
  }
}

function ownProperty(object, key) {
  return Object.hasOwn(object, key) ? object[key] : undefined;
}

function requireStringArray(value, field, validateItem) {
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
    throw new Error(`${field} must be a string array`);
  }

  if (validateItem) {
    for (const item of value) {
      validateItem(item, field);
    }
  }
}

function isNonemptyString(value) {
  return typeof value === 'string' && value.trim() !== '';
}

function ownDataProperty(object, field) {
  let descriptor;
  try {
    descriptor = Object.getOwnPropertyDescriptor(object, field);
  } catch {
    return { valid: false, value: undefined };
  }
  if (
    descriptor === undefined
    || !Object.hasOwn(descriptor, 'value')
  ) {
    return { valid: false, value: undefined };
  }
  return { valid: true, value: descriptor.value };
}

function isOrdinaryArray(value) {
  try {
    return (
      Array.isArray(value)
      && Object.getPrototypeOf(value) === Array.prototype
    );
  } catch {
    return false;
  }
}

function ordinaryArraySnapshot(value) {
  if (!isOrdinaryArray(value)) {
    return { valid: false, values: [] };
  }

  const length = ownDataProperty(value, 'length');
  if (
    !length.valid
    || !Number.isSafeInteger(length.value)
    || length.value < 0
  ) {
    return { valid: false, values: [] };
  }

  const values = [];
  for (let index = 0; index < length.value; index += 1) {
    const element = ownDataProperty(value, String(index));
    if (!element.valid) {
      return { index, valid: false, values: [] };
    }
    values.push(element.value);
  }
  return { valid: true, values };
}

function validateProjectId(projectId) {
  if (typeof projectId !== 'string' || !PROJECT_ID_PATTERN.test(projectId)) {
    throw new Error(
      'project_id must use lowercase letters, numbers, and hyphens',
    );
  }
}

export function isArtifactId(value) {
  return (
    typeof value === 'string'
    && ARTIFACT_ID_PATTERN.test(value)
  );
}

export function isContentHash(value) {
  return (
    typeof value === 'string'
    && CONTENT_HASH_PATTERN.test(value)
  );
}

function validateArtifactId(artifactId, field = 'artifact_id') {
  if (!isArtifactId(artifactId)) {
    throw new Error(
      `${field} must be an artifact ID matching ${ARTIFACT_ID_PATTERN}`,
    );
  }
}

function validateArtifactPath(artifactPath, artifactId) {
  if (
    typeof artifactPath !== 'string'
    || artifactPath.length === 0
    || artifactPath.includes('\\')
    || artifactPath.includes('\0')
    || path.posix.isAbsolute(artifactPath)
    || path.posix.normalize(artifactPath) !== artifactPath
    || artifactPath
      .split('/')
      .some((part) => part === '' || part === '.' || part === '..')
  ) {
    throw new Error(`Artifact ${artifactId} path must be a safe relative path`);
  }
}

function validateArtifactNode(key, node, paths) {
  validateArtifactId(key, `Manifest artifact key ${JSON.stringify(key)}`);
  requirePlainObject(node, `Manifest artifact ${key}`);

  const artifactId = ownProperty(node, 'artifact_id');
  validateArtifactId(artifactId);
  if (artifactId !== key) {
    throw new Error(
      `Manifest artifact key ${key} must match artifact_id ${artifactId}`,
    );
  }

  const artifactType = ownProperty(node, 'artifact_type');
  if (
    typeof artifactType !== 'string'
    || !VALID_ARTIFACT_TYPES.has(artifactType)
  ) {
    throw new Error(`Artifact ${key} has invalid artifact_type`);
  }
  const requiredIdPattern = ARTIFACT_TYPE_ID_PATTERNS[artifactType];
  if (requiredIdPattern !== undefined && !requiredIdPattern.test(artifactId)) {
    throw new Error(
      `Artifact ${key} artifact_id does not match the ${artifactType} ID prefix`,
    );
  }
  const status = ownProperty(node, 'status');
  if (
    typeof status !== 'string'
    || !VALID_ARTIFACT_STATUSES.has(status)
  ) {
    throw new Error(`Artifact ${key} has invalid status`);
  }

  const artifactPath = ownProperty(node, 'path');
  validateArtifactPath(artifactPath, key);
  if (paths.has(artifactPath)) {
    throw new Error(`Artifact path ${artifactPath} is already registered`);
  }
  paths.add(artifactPath);

  const contentHash = ownProperty(node, 'content_hash');
  if (!isContentHash(contentHash)) {
    throw new Error(`Artifact ${key} has invalid content_hash`);
  }

  for (const relation of ARTIFACT_RELATIONS) {
    requireStringArray(
      ownProperty(node, relation),
      `Artifact ${key} field ${relation}`,
      (item, field) => validateArtifactId(item, `${field} artifact ID`),
    );
  }
}

function validateManifest(manifest) {
  requirePlainObject(manifest, 'Manifest');

  if (ownProperty(manifest, 'schema_version') !== '1.0') {
    throw new Error('Manifest schema_version must be "1.0"');
  }
  const projectId = ownProperty(manifest, 'project_id');
  validateProjectId(projectId);
  const workflowState = ownProperty(manifest, 'workflow_state');
  if (
    typeof workflowState !== 'string'
    || !VALID_WORKFLOW_STATES.has(workflowState)
  ) {
    throw new Error(`Manifest has invalid workflow_state: ${workflowState}`);
  }

  const artifacts = ownProperty(manifest, 'artifacts');
  requirePlainObject(artifacts, 'Manifest artifacts');
  const paths = new Set();
  for (const [key, node] of Object.entries(artifacts)) {
    validateArtifactNode(key, node, paths);
  }

  for (const field of ['edges', 'approvals', 'invalidations']) {
    if (!Array.isArray(ownProperty(manifest, field))) {
      throw new Error(`Manifest ${field} must be an array`);
    }
  }

  const executionState = ownProperty(manifest, 'execution_state');
  requirePlainObject(executionState, 'Manifest execution_state');
  requireStringArray(
    ownProperty(executionState, 'active_tasks'),
    'Manifest execution_state active_tasks',
  );
  requireStringArray(
    ownProperty(executionState, 'completed_tasks'),
    'Manifest execution_state completed_tasks',
  );

  return manifest;
}

function auditLedgerErrors(manifest) {
  const errors = [];
  const report = (message) => {
    errors.push(message);
  };
  if (!isPlainObject(manifest)) {
    return ['Manifest must be a plain object'];
  }

  const artifactsProperty = ownDataProperty(manifest, 'artifacts');
  const artifacts = (
    artifactsProperty.valid
    && isPlainObject(artifactsProperty.value)
  )
    ? artifactsProperty.value
    : undefined;

  const approvalsProperty = ownDataProperty(manifest, 'approvals');
  const approvals = ordinaryArraySnapshot(approvalsProperty.value);
  if (!approvalsProperty.valid || !isOrdinaryArray(approvalsProperty.value)) {
    report('Manifest approvals must be an ordinary array');
  } else if (!approvals.valid) {
    report(
      `Manifest approvals[${approvals.index}] must be an own data property`,
    );
  } else {
    for (const [index, record] of approvals.values.entries()) {
      if (!isPlainObject(record)) {
        report(`Manifest approvals[${index}] must be a plain object`);
        continue;
      }
      const artifactId = ownDataProperty(record, 'artifact_id');
      if (!artifactId.valid || !isNonemptyString(artifactId.value)) {
        report(
          `Manifest approvals[${index}] artifact_id must be an own nonempty string`,
        );
      } else if (!isArtifactId(artifactId.value)) {
        report(`Manifest approvals[${index}] artifact_id is invalid`);
      } else if (
        artifacts === undefined
        || !Object.hasOwn(artifacts, artifactId.value)
      ) {
        report(
          `Manifest approvals[${index}] artifact_id is not registered`,
        );
      }
      const approvedBy = ownDataProperty(record, 'approved_by');
      if (!approvedBy.valid || !isNonemptyString(approvedBy.value)) {
        report(
          `Manifest approvals[${index}] approved_by must be an own nonempty string`,
        );
      }
      const reason = ownDataProperty(record, 'reason');
      if (!reason.valid || !isNonemptyString(reason.value)) {
        report(
          `Manifest approvals[${index}] reason must be an own nonempty string`,
        );
      }
      const contentHash = ownDataProperty(record, 'content_hash');
      if (!contentHash.valid || !isNonemptyString(contentHash.value)) {
        report(
          `Manifest approvals[${index}] content_hash must be an own nonempty string`,
        );
      } else if (!isContentHash(contentHash.value)) {
        report(`Manifest approvals[${index}] content_hash is invalid`);
      }
    }
  }

  const invalidationsProperty = ownDataProperty(manifest, 'invalidations');
  const invalidations = ordinaryArraySnapshot(invalidationsProperty.value);
  if (
    !invalidationsProperty.valid
    || !isOrdinaryArray(invalidationsProperty.value)
  ) {
    report('Manifest invalidations must be an ordinary array');
  } else if (!invalidations.valid) {
    report(
      `Manifest invalidations[${invalidations.index}] must be an own data property`,
    );
  } else {
    for (const [index, record] of invalidations.values.entries()) {
      if (!isPlainObject(record)) {
        report(`Manifest invalidations[${index}] must be a plain object`);
        continue;
      }
      const source = ownDataProperty(record, 'source');
      if (!source.valid || !isNonemptyString(source.value)) {
        report(
          `Manifest invalidations[${index}] source must be an own nonempty string`,
        );
      } else if (!isArtifactId(source.value)) {
        report(`Manifest invalidations[${index}] source is invalid`);
      } else if (
        artifacts === undefined
        || !Object.hasOwn(artifacts, source.value)
      ) {
        report(
          `Manifest invalidations[${index}] source is not registered`,
        );
      }

      const reason = ownDataProperty(record, 'reason');
      if (!reason.valid || !isNonemptyString(reason.value)) {
        report(
          `Manifest invalidations[${index}] reason must be an own nonempty string`,
        );
      }

      const affected = ownDataProperty(record, 'affected');
      const affectedSnapshot = ordinaryArraySnapshot(affected.value);
      if (
        !affected.valid
        || !affectedSnapshot.valid
        || affectedSnapshot.values.some(
          (artifactId) => !isNonemptyString(artifactId),
        )
      ) {
        report(
          `Manifest invalidations[${index}] affected must be an own array of nonempty strings using own data properties`,
        );
      } else if (
        affectedSnapshot.values.some(
          (artifactId) => !isArtifactId(artifactId),
        )
      ) {
        report(
          `Manifest invalidations[${index}] affected contains an invalid artifact_id`,
        );
      } else if (
        artifacts === undefined
        || affectedSnapshot.values.some(
          (artifactId) => !Object.hasOwn(artifacts, artifactId),
        )
      ) {
        report(
          `Manifest invalidations[${index}] affected contains an artifact_id that is not registered`,
        );
      }
    }
  }

  return errors;
}

function assertValidAuditLedger(manifest) {
  const [error] = auditLedgerErrors(manifest);
  if (error !== undefined) {
    throw new Error(error);
  }
}

function assertOrdinaryManifestDataTree(root) {
  const seen = new WeakSet();
  const stack = [{ label: 'Manifest snapshot', root: true, value: root }];
  while (stack.length > 0) {
    const current = stack.pop();
    const { label, value } = current;
    if (value === null) continue;
    if (typeof value !== 'object') {
      if (
        typeof value === 'string'
        || typeof value === 'boolean'
        || (typeof value === 'number' && Number.isFinite(value))
      ) continue;
      throw new TypeError(`${label} must contain only JSON data values`);
    }
    if (utilTypes.isProxy(value)) {
      throw new TypeError(`${label} must not contain a Proxy`);
    }
    if (seen.has(value)) {
      throw new TypeError(`${label} must be an unaliased acyclic data tree`);
    }
    seen.add(value);

    const descriptors = Object.getOwnPropertyDescriptors(value);
    const keys = Reflect.ownKeys(descriptors);
    if (Array.isArray(value)) {
      if (Object.getPrototypeOf(value) !== Array.prototype) {
        throw new TypeError(`${label} must be an ordinary array`);
      }
      const lengthDescriptor = descriptors.length;
      const length = lengthDescriptor?.value;
      if (
        lengthDescriptor === undefined
        || !Object.hasOwn(lengthDescriptor, 'value')
        || !Number.isSafeInteger(length)
        || length < 0
        || keys.length !== length + 1
        || keys[length] !== 'length'
      ) throw new TypeError(`${label} must be a dense ordinary array`);
      for (let index = 0; index < length; index += 1) {
        const key = String(index);
        const descriptor = descriptors[key];
        if (
          keys[index] !== key
          || descriptor === undefined
          || !descriptor.enumerable
          || !Object.hasOwn(descriptor, 'value')
        ) throw new TypeError(`${label} must be a dense ordinary array of data properties`);
        stack.push({
          label: `${label}[${index}]`,
          root: false,
          value: descriptor.value,
        });
      }
      continue;
    }

    if (Object.getPrototypeOf(value) !== Object.prototype) {
      throw new TypeError(`${label} must be an ordinary object`);
    }
    for (const key of keys) {
      const descriptor = descriptors[key];
      if (current.root && key === MANIFEST_ETAG) {
        if (
          !Object.hasOwn(descriptor, 'value')
          || descriptor.enumerable
          || typeof descriptor.value !== 'string'
        ) throw new TypeError('Manifest snapshot revision authority is invalid');
        continue;
      }
      if (
        typeof key !== 'string'
        || !descriptor.enumerable
        || !Object.hasOwn(descriptor, 'value')
      ) throw new TypeError(`${label} properties must be enumerable data properties`);
      stack.push({
        label: `${label}.${key}`,
        root: false,
        value: descriptor.value,
      });
    }
  }
}

export function assertValidManifestSnapshot(manifest) {
  assertOrdinaryManifestDataTree(manifest);
  validateManifest(manifest);
  assertValidAuditLedger(manifest);
  return manifest;
}

export function newManifest(projectId) {
  return {
    schema_version: '1.0',
    project_id: projectId,
    workflow_state: 'DISCOVERY',
    artifacts: {},
    edges: [],
    approvals: [],
    invalidations: [],
    execution_state: {
      active_tasks: [],
      completed_tasks: [],
    },
  };
}

export function controlDir(root) {
  return path.join(path.resolve(root), '.ai-sdlc');
}

export function manifestPath(root) {
  return path.join(controlDir(root), 'manifest.json');
}

async function entryInfo(entryPath) {
  try {
    return await lstat(entryPath);
  } catch (error) {
    if (error?.code === 'ENOENT') {
      return undefined;
    }
    throw error;
  }
}

function sameIdentity(left, right) {
  return (
    left !== undefined
    && right !== undefined
    && left.dev === right.dev
    && left.ino === right.ino
  );
}

function validateControlDirectoryInfo(info, directory) {
  if (info.isSymbolicLink() || !info.isDirectory()) {
    throw new Error(
      `.ai-sdlc must be a real directory and not a symbolic link: ${directory}`,
    );
  }

  if (typeof process.getuid === 'function') {
    if (typeof info.uid === 'number' && info.uid !== process.getuid()) {
      throw new Error(`.ai-sdlc must be owned by the current user: ${directory}`);
    }
    if (typeof info.mode === 'number' && (info.mode & 0o022) !== 0) {
      throw new Error(
        `.ai-sdlc must not be group- or world-writable: ${directory}`,
      );
    }
  }
}

function controlIdentity(info) {
  return {
    dev: info.dev,
    ino: info.ino,
  };
}

async function assertControlIdentity(control) {
  const info = await entryInfo(control.path);
  if (info === undefined) {
    throw new Error(`Control directory identity changed: ${control.path}`);
  }
  validateControlDirectoryInfo(info, control.path);
  if (!sameIdentity(info, control.identity)) {
    throw new Error(`Control directory identity changed: ${control.path}`);
  }
  return info;
}

async function ensureRootDirectory(root, create) {
  const absoluteRoot = path.resolve(root);
  if (create) {
    await mkdir(absoluteRoot, { recursive: true });
  }

  const info = await stat(absoluteRoot);
  if (!info.isDirectory()) {
    throw new Error(`Project root must be a directory: ${absoluteRoot}`);
  }
  return absoluteRoot;
}

async function ensureControlDirectory(root, create) {
  const absoluteRoot = await ensureRootDirectory(root, create);
  const directory = path.join(absoluteRoot, '.ai-sdlc');
  let info = await entryInfo(directory);

  if (info === undefined && create) {
    try {
      await mkdir(directory, { mode: 0o700 });
    } catch (error) {
      if (error?.code !== 'EEXIST') {
        throw error;
      }
    }
    info = await entryInfo(directory);
  }

  if (info === undefined) {
    throw new Error(`.ai-sdlc directory does not exist: ${directory}`);
  }
  validateControlDirectoryInfo(info, directory);

  return {
    path: directory,
    identity: controlIdentity(info),
  };
}

async function ensureControlSubdirectory(control, name, create) {
  await assertControlIdentity(control);
  const entryPath = path.join(control.path, name);
  let info = await entryInfo(entryPath);

  if (info === undefined && create) {
    try {
      await mkdir(entryPath, { mode: 0o700 });
    } catch (error) {
      if (error?.code !== 'EEXIST') {
        throw error;
      }
    }
    info = await entryInfo(entryPath);
  }

  if (info === undefined) {
    throw new Error(`${name} directory does not exist: ${entryPath}`);
  }
  if (info.isSymbolicLink() || !info.isDirectory()) {
    throw new Error(
      `${name} must be a real directory and not a symbolic link: ${entryPath}`,
    );
  }

  await assertControlIdentity(control);
  return entryPath;
}

async function inspectManifestEntry(root, allowMissing, control) {
  if (control !== undefined) {
    await assertControlIdentity(control);
  }
  const target = manifestPath(root);
  const info = await entryInfo(target);

  if (info === undefined && allowMissing) {
    return undefined;
  }
  if (info === undefined) {
    throw new Error(`Manifest does not exist: ${target}`);
  }
  if (info.isSymbolicLink() || !info.isFile()) {
    throw new Error(
      `manifest.json must be a regular file and not a symbolic link: ${target}`,
    );
  }
  if (control !== undefined) {
    await assertControlIdentity(control);
  }
  return info;
}

function setManifestEtag(manifest, etag) {
  Object.defineProperty(manifest, MANIFEST_ETAG, {
    configurable: true,
    enumerable: false,
    value: etag,
    writable: true,
  });
  return manifest;
}

async function readManifestBytes(root, allowMissing, control) {
  const before = await inspectManifestEntry(root, allowMissing, control);
  if (before === undefined) {
    return undefined;
  }
  const target = manifestPath(root);
  let handle;
  try {
    handle = await open(
      target,
      constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0),
    );
    const opened = await handle.stat();
    if (!opened.isFile() || !sameIdentity(before, opened)) {
      throw new Error(`manifest.json identity changed while reading: ${target}`);
    }
    const bytes = await readHandleFromStart(
      handle,
      opened.size,
      'manifest.json',
      MAX_MANIFEST_BYTES,
    );
    await assertControlIdentity(control);
    const afterRead = await handle.stat();
    const after = await entryInfo(target);
    if (
      after === undefined
      || after.isSymbolicLink()
      || !after.isFile()
      || !sameStableFileSnapshot(opened, afterRead)
      || !sameStableFileSnapshot(opened, after)
    ) {
      throw new Error(`manifest.json identity changed while reading: ${target}`);
    }
    return bytes;
  } finally {
    await handle?.close().catch(() => {});
  }
}

async function writeFully(handle, bytes) {
  let offset = 0;
  while (offset < bytes.length) {
    const { bytesWritten } = await handle.write(
      bytes,
      offset,
      bytes.length - offset,
      offset,
    );
    if (bytesWritten === 0) {
      throw new Error('Unable to make progress writing manifest');
    }
    offset += bytesWritten;
  }
}

async function assertTemporaryIdentity(control, temporaryPath, identity) {
  await assertControlIdentity(control);
  const info = await entryInfo(temporaryPath);
  if (
    info === undefined
    || info.isSymbolicLink()
    || !info.isFile()
    || !sameIdentity(info, identity)
  ) {
    throw new Error(`Manifest temporary file identity changed: ${temporaryPath}`);
  }
}

async function removeOwnedTemporary(control, temporaryPath, identity) {
  try {
    await assertTemporaryIdentity(control, temporaryPath, identity);
  } catch {
    return;
  }
  await unlink(temporaryPath).catch((error) => {
    if (error?.code !== 'ENOENT') {
      throw error;
    }
  });
}

async function syncControlDirectory(control) {
  await assertControlIdentity(control);
  let handle;
  try {
    handle = await open(control.path, constants.O_RDONLY);
    await handle.sync();
  } catch (error) {
    // The file itself was synced before rename. Only known "directory fsync is
    // unsupported" results degrade to that guarantee; other I/O errors escape.
    const unsupported = (
      DIRECTORY_SYNC_UNSUPPORTED.has(error?.code)
      || (
        process.platform === 'win32'
        && ['EACCES', 'EPERM', 'UNKNOWN'].includes(error?.code)
      )
    );
    if (!unsupported) {
      throw error;
    }
  } finally {
    await handle?.close().catch(() => {});
  }
}

function manifestRevisionConflict(retryOnConflict) {
  if (retryOnConflict) {
    return new LostManifestLockError(
      'Manifest revision changed during locked transaction',
    );
  }
  return new Error('Stale Manifest revision conflict');
}

async function assertExpectedManifestRevision(
  root,
  control,
  expectedEtag,
  retryOnConflict,
) {
  const currentBytes = await readManifestBytes(root, true, control);
  if (
    (currentBytes === undefined && expectedEtag !== undefined)
    || (
      currentBytes !== undefined
      && (
        expectedEtag === undefined
        || hash(currentBytes) !== expectedEtag
      )
    )
  ) {
    throw manifestRevisionConflict(retryOnConflict);
  }
}

async function saveManifestUnlocked(
  root,
  manifest,
  control,
  ownership,
  {
    expectedEtag = manifest[MANIFEST_ETAG],
    precommit,
    retryOnConflict = false,
  } = {},
) {
  validateManifest(manifest);
  assertValidAuditLedger(manifest);
  const bytes = Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`);
  const persistedManifest = parseStrictJson(
    bytes.toString('utf8'),
    'Manifest JSON',
  );
  validateManifest(persistedManifest);
  assertValidAuditLedger(persistedManifest);
  await assertControlIdentity(control);
  await assertManifestLockOwnership(control, ownership);
  await assertExpectedManifestRevision(
    root,
    control,
    expectedEtag,
    retryOnConflict,
  );

  const temporaryPath = path.join(
    control.path,
    `.manifest.json.${process.pid}.${randomUUID()}.tmp`,
  );
  let handle;
  let temporaryExists = false;
  let temporaryIdentity;

  try {
    await assertControlIdentity(control);
    handle = await open(temporaryPath, 'wx', 0o600);
    temporaryExists = true;
    const openedInfo = await handle.stat();
    if (!openedInfo.isFile()) {
      throw new Error(`Manifest temporary path is not a regular file: ${temporaryPath}`);
    }
    temporaryIdentity = controlIdentity(openedInfo);
    await assertTemporaryIdentity(control, temporaryPath, temporaryIdentity);
    await assertManifestLockOwnership(control, ownership);
    await writeFully(handle, bytes);
    await handle.sync();
    await handle.close();
    handle = undefined;

    await assertTemporaryIdentity(control, temporaryPath, temporaryIdentity);
    await inspectManifestEntry(root, true, control);
    await assertManifestLockOwnership(control, ownership);
    await assertExpectedManifestRevision(
      root,
      control,
      expectedEtag,
      retryOnConflict,
    );
    if (precommit !== undefined) {
      if (typeof precommit !== 'function') {
        throw new TypeError('Manifest precommit guard must be a function');
      }
      await precommit();
      await assertTemporaryIdentity(
        control,
        temporaryPath,
        temporaryIdentity,
      );
      await assertManifestLockOwnership(control, ownership);
      await assertExpectedManifestRevision(
        root,
        control,
        expectedEtag,
        retryOnConflict,
      );
    }

    /*
     * Node 20 has no portable descriptor-relative openat/renameat API. These
     * identity checks and restrictive directory permissions defend against
     * static or accidental replacement and replacement by a different OS
     * principal. A malicious process running as this same OS account can still
     * race the final path check and rename; that unbounded race is outside this
     * cross-platform guarantee.
     */
    await assertControlIdentity(control);
    await rename(temporaryPath, manifestPath(root));
    temporaryExists = false;
    await syncControlDirectory(control);
    setManifestEtag(manifest, hash(bytes));
  } finally {
    if (handle !== undefined) {
      await handle.close().catch(() => {});
    }
    if (temporaryExists && temporaryIdentity !== undefined) {
      await removeOwnedTemporary(
        control,
        temporaryPath,
        temporaryIdentity,
      );
    }
  }
}

export async function saveManifest(root, manifest) {
  validateManifest(manifest);
  assertValidAuditLedger(manifest);
  const expectedEtag = manifest[MANIFEST_ETAG];
  return withManifestLock(root, true, (control, ownership) => (
    saveManifestUnlocked(
      root,
      manifest,
      control,
      ownership,
      {
        expectedEtag,
      },
    )
  ));
}

export async function loadManifest(root) {
  const control = await ensureControlDirectory(root, false);
  const target = manifestPath(root);
  const bytes = await readManifestBytes(root, false, control);
  let source;

  try {
    source = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch (error) {
    throw new Error(`Invalid UTF-8 in ${target}: ${error.message}`);
  }

  let manifest;
  try {
    manifest = parseStrictJson(source, 'Manifest JSON');
  } catch (error) {
    throw new Error(`Invalid JSON in ${target}: ${error.message}`);
  }
  /*
   * Loading deliberately enforces only the Manifest base shape. Graph/CLI
   * validation then reports every detailed audit-ledger error, while every
   * persistence route applies assertValidAuditLedger before writing.
   */
  return setManifestEtag(validateManifest(manifest), hash(bytes));
}

function deepFreezeSnapshot(value, seen = new Set()) {
  if (value === null || typeof value !== 'object' || seen.has(value)) {
    return value;
  }
  seen.add(value);
  for (const key of Reflect.ownKeys(value)) {
    deepFreezeSnapshot(value[key], seen);
  }
  return Object.freeze(value);
}

function frozenArtifactInput(snapshot, nodeSnapshot) {
  const sourceBytes = new Uint8Array(snapshot.bytes);
  return Object.freeze({
    artifactId: snapshot.artifactId,
    contentHash: snapshot.contentHash,
    nodeSnapshot,
    get sourceBytes() {
      return new Uint8Array(sourceBytes);
    },
  });
}

export async function initProject(root, projectId) {
  validateProjectId(projectId);
  return withManifestLock(root, true, async (control, ownership) => {
    const existing = await inspectManifestEntry(root, true, control);

    if (existing !== undefined) {
      const manifest = await loadManifest(root);
      if (manifest.project_id !== projectId) {
        throw new Error(
          `Project is already initialized with different project_id: ${manifest.project_id}`,
        );
      }
      await ensureControlSubdirectory(control, 'artifacts', true);
      await ensureControlSubdirectory(control, 'evidence', true);
      return manifest;
    }

    await ensureControlSubdirectory(control, 'artifacts', true);
    await ensureControlSubdirectory(control, 'evidence', true);
    const manifest = newManifest(projectId);
    await saveManifestUnlocked(root, manifest, control, ownership, {
      retryOnConflict: true,
    });
    return manifest;
  });
}

function hash(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function requiredString(attributes, key) {
  if (
    !Object.hasOwn(attributes, key)
    || typeof attributes[key] !== 'string'
    || attributes[key] === ''
  ) {
    throw new Error(`Artifact requires string field: ${key}`);
  }
  return attributes[key];
}

function artifactArrayField(attributes, key) {
  if (
    !Object.hasOwn(attributes, key)
    || !Array.isArray(attributes[key])
    || attributes[key].some((item) => typeof item !== 'string')
  ) {
    throw new Error(`Artifact field ${key} must be a string array`);
  }

  for (const item of attributes[key]) {
    validateArtifactId(item, `Artifact field ${key} artifact ID`);
  }
  return attributes[key];
}

function isInsideRoot(root, candidate) {
  const relative = path.relative(root, candidate);
  return (
    relative === ''
    || (!relative.startsWith(`..${path.sep}`)
      && relative !== '..'
      && !path.isAbsolute(relative))
  );
}

function delay(milliseconds) {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}

function parseLockMetadata(source) {
  let metadata;
  try {
    metadata = JSON.parse(source);
  } catch {
    return undefined;
  }

  if (
    !isPlainObject(metadata)
    || metadata.version !== LOCK_VERSION
    || typeof metadata.token !== 'string'
    || !TOKEN_PATTERN.test(metadata.token)
    || !Number.isSafeInteger(metadata.pid)
    || metadata.pid <= 0
    || typeof metadata.hostname !== 'string'
    || metadata.hostname.length === 0
    || typeof metadata.created_at !== 'string'
    || !Number.isFinite(Date.parse(metadata.created_at))
  ) {
    return undefined;
  }
  return metadata;
}

async function readLockSnapshot(lockPath) {
  const pathInfo = await entryInfo(lockPath);
  if (pathInfo === undefined) {
    return undefined;
  }
  if (pathInfo.isSymbolicLink() || !pathInfo.isFile()) {
    return { info: pathInfo, metadata: undefined };
  }
  if (pathInfo.size > MAX_LOCK_BYTES) {
    return { info: pathInfo, metadata: undefined };
  }

  let handle;
  try {
    handle = await open(
      lockPath,
      constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0),
    );
    const openedInfo = await handle.stat();
    if (!openedInfo.isFile() || !sameIdentity(openedInfo, pathInfo)) {
      return { info: pathInfo, metadata: undefined, changed: true };
    }
    const source = await handle.readFile('utf8');
    return {
      info: openedInfo,
      metadata: parseLockMetadata(source),
    };
  } catch (error) {
    if (['ELOOP', 'ENOENT'].includes(error?.code)) {
      return { info: pathInfo, metadata: undefined, changed: true };
    }
    throw error;
  } finally {
    await handle?.close().catch(() => {});
  }
}

function localProcessIsAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    if (error?.code === 'ESRCH') {
      return false;
    }
    // EPERM explicitly means the process exists; unknown errors are treated
    // conservatively as alive so a healthy owner is never stolen.
    return true;
  }
}

function lockIsRecoverable(snapshot, now) {
  const age = now - snapshot.info.mtimeMs;
  if (age < LOCK_CREATION_GRACE_MS) {
    return false;
  }
  if (snapshot.changed) {
    return false;
  }
  if (snapshot.metadata === undefined) {
    return snapshot.info.isFile() || snapshot.info.isSymbolicLink();
  }

  if (snapshot.metadata.hostname === hostname()) {
    return !localProcessIsAlive(snapshot.metadata.pid);
  }

  const createdAt = Date.parse(snapshot.metadata.created_at);
  return (
    now - Math.max(createdAt, snapshot.info.mtimeMs)
    >= REMOTE_LOCK_STALE_MS
  );
}

async function tryRecoverStaleLock(control, lockPath) {
  await assertControlIdentity(control);
  const snapshot = await readLockSnapshot(lockPath);
  if (snapshot === undefined) {
    return true;
  }
  if (!lockIsRecoverable(snapshot, Date.now())) {
    return false;
  }

  await assertControlIdentity(control);
  const current = await entryInfo(lockPath);
  if (!sameIdentity(current, snapshot.info)) {
    return true;
  }

  const quarantinePath = path.join(
    control.path,
    `.manifest.lock.quarantine.${process.pid}.${randomUUID()}`,
  );
  try {
    await rename(lockPath, quarantinePath);
  } catch (error) {
    if (error?.code === 'ENOENT') {
      return true;
    }
    throw error;
  }

  const quarantined = await entryInfo(quarantinePath);
  if (
    sameIdentity(quarantined, snapshot.info)
    && (quarantined.isFile() || quarantined.isSymbolicLink())
  ) {
    await unlink(quarantinePath);
    return true;
  }

  if (quarantined === undefined) {
    return false;
  }

  // Another recoverer acquired a healthy lock after our stale snapshot. Never
  // restore it under the canonical name: its owner may already have released.
  // Remove only the uniquely named quarantine entry whose inode we observed,
  // then let all contenders compete for a fresh canonical lock.
  await assertControlIdentity(control);
  const stillOurs = await entryInfo(quarantinePath);
  if (sameIdentity(stillOurs, quarantined)) {
    await unlink(quarantinePath).catch((error) => {
      if (error?.code !== 'ENOENT') {
        throw error;
      }
    });
  }
  return true;
}

async function removeEntryIfIdentity(control, entryPath, identity) {
  try {
    await assertControlIdentity(control);
  } catch {
    return;
  }
  const current = await entryInfo(entryPath);
  if (
    current !== undefined
    && !current.isSymbolicLink()
    && current.isFile()
    && sameIdentity(current, identity)
  ) {
    await unlink(entryPath).catch((error) => {
      if (error?.code !== 'ENOENT') {
        throw error;
      }
    });
  }
}

async function acquireManifestLock(control) {
  const lockPath = path.join(control.path, 'manifest.lock');
  const startedAt = Date.now();

  while (true) {
    if (Date.now() - startedAt >= LOCK_TIMEOUT_MS) {
      throw new Error(
        `Timed out waiting for manifest lock after ${LOCK_TIMEOUT_MS}ms`,
      );
    }
    await assertControlIdentity(control);
    let handle;
    try {
      handle = await open(lockPath, 'wx', 0o600);
    } catch (error) {
      if (error?.code !== 'EEXIST') {
        throw error;
      }
      if (await tryRecoverStaleLock(control, lockPath)) {
        continue;
      }

      const elapsed = Date.now() - startedAt;
      if (elapsed >= LOCK_TIMEOUT_MS) {
        throw new Error(
          `Timed out waiting for manifest lock after ${LOCK_TIMEOUT_MS}ms`,
        );
      }
      await delay(Math.min(LOCK_RETRY_MS, LOCK_TIMEOUT_MS - elapsed));
      continue;
    }

    let identity;
    const token = randomUUID();
    try {
      const openedInfo = await handle.stat();
      if (!openedInfo.isFile()) {
        throw new Error(`Manifest lock must be a regular file: ${lockPath}`);
      }
      identity = controlIdentity(openedInfo);
      await assertControlIdentity(control);
      const pathInfo = await entryInfo(lockPath);
      if (
        pathInfo === undefined
        || pathInfo.isSymbolicLink()
        || !pathInfo.isFile()
        || !sameIdentity(pathInfo, identity)
      ) {
        throw new Error(`Manifest lock identity changed: ${lockPath}`);
      }

      const metadata = Buffer.from(`${JSON.stringify({
        version: LOCK_VERSION,
        token,
        pid: process.pid,
        hostname: hostname(),
        created_at: new Date().toISOString(),
      })}\n`);
      await writeFully(handle, metadata);
      await handle.sync();
      await assertControlIdentity(control);
      const ownership = {
        handle,
        identity,
        lockPath,
        token,
      };
      await assertManifestLockOwnership(control, ownership);
      return ownership;
    } catch (error) {
      await handle.close().catch(() => {});
      if (identity !== undefined) {
        await removeEntryIfIdentity(control, lockPath, identity);
      }
      if (error instanceof LostManifestLockError) {
        continue;
      }
      throw error;
    }
  }
}

async function assertManifestLockOwnership(control, ownership) {
  await assertControlIdentity(control);
  const snapshot = await readLockSnapshot(ownership.lockPath);
  if (
    snapshot === undefined
    || !sameIdentity(snapshot.info, ownership.identity)
    || snapshot.metadata?.token !== ownership.token
  ) {
    throw new LostManifestLockError(
      `Lost Manifest lock ownership: ${ownership.lockPath}`,
    );
  }
}

async function releaseManifestLock(control, ownership) {
  let verified = false;
  try {
    try {
      await assertControlIdentity(control);
    } catch {
      return;
    }
    const snapshot = await readLockSnapshot(ownership.lockPath);
    verified = (
      snapshot !== undefined
      && sameIdentity(snapshot.info, ownership.identity)
      && snapshot.metadata?.token === ownership.token
    );
  } finally {
    await ownership.handle.close().catch(() => {});
  }

  if (!verified) {
    return;
  }

  try {
    await assertControlIdentity(control);
  } catch {
    return;
  }
  const current = await readLockSnapshot(ownership.lockPath);
  if (
    current !== undefined
    && sameIdentity(current.info, ownership.identity)
    && current.metadata?.token === ownership.token
  ) {
    await unlink(ownership.lockPath).catch((error) => {
      if (error?.code !== 'ENOENT') {
        throw error;
      }
    });
  }
}

async function cleanupCrashedTemporaries(control) {
  await assertControlIdentity(control);
  const entries = await readdir(control.path, { withFileTypes: true });
  for (const entry of entries) {
    if (!TEMP_NAME_PATTERN.test(entry.name) || !entry.isFile()) {
      continue;
    }
    await assertControlIdentity(control);
    const temporaryPath = path.join(control.path, entry.name);
    const info = await entryInfo(temporaryPath);
    if (
      info !== undefined
      && !info.isSymbolicLink()
      && info.isFile()
    ) {
      await unlink(temporaryPath);
    }
  }
  await assertControlIdentity(control);
}

async function withManifestLock(root, createControl, operation) {
  const control = await ensureControlDirectory(root, createControl);
  let lastLostLock;

  for (let attempt = 0; attempt < LOCK_OPERATION_RETRIES; attempt += 1) {
    const ownership = await acquireManifestLock(control);
    try {
      await assertManifestLockOwnership(control, ownership);
      await cleanupCrashedTemporaries(control);
      await assertManifestLockOwnership(control, ownership);
      return await operation(control, ownership);
    } catch (error) {
      if (
        !(error instanceof LostManifestLockError)
        || attempt === LOCK_OPERATION_RETRIES - 1
      ) {
        throw error;
      }
      lastLostLock = error;
    } finally {
      await releaseManifestLock(control, ownership);
    }
  }

  throw lastLostLock;
}

function artifactIntegrityError(artifactId, detail) {
  return `${artifactId} ${detail}`;
}

function arraysEqual(left, right) {
  return (
    left.length === right.length
    && left.every((item, index) => item === right[index])
  );
}

function validateArtifactFrontmatter(
  artifactId,
  node,
  manifest,
  bytes,
) {
  let source;
  try {
    source = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return artifactIntegrityError(
      artifactId,
      'artifact file is not valid UTF-8',
    );
  }

  let attributes;
  try {
    ({ attributes } = parseFrontmatter(source));
  } catch {
    return artifactIntegrityError(
      artifactId,
      'artifact frontmatter is invalid',
    );
  }

  if (attributes.schema_version !== '1.0') {
    return artifactIntegrityError(
      artifactId,
      'frontmatter schema_version does not match supported version',
    );
  }
  for (const [field, expected] of [
    ['artifact_id', artifactId],
    ['artifact_type', node.artifact_type],
    ['project_id', manifest.project_id],
  ]) {
    if (attributes[field] !== expected) {
      return artifactIntegrityError(
        artifactId,
        `frontmatter ${field} does not match Manifest`,
      );
    }
  }
  if (
    !Object.hasOwn(attributes, 'status')
    || typeof attributes.status !== 'string'
    || !VALID_ARTIFACT_STATUSES.has(attributes.status)
  ) {
    return artifactIntegrityError(
      artifactId,
      'frontmatter status is invalid',
    );
  }
  for (const relation of ARTIFACT_RELATIONS) {
    const value = attributes[relation];
    if (
      !Array.isArray(value)
      || value.some((item) => typeof item !== 'string')
    ) {
      return artifactIntegrityError(
        artifactId,
        `frontmatter ${relation} is invalid`,
      );
    }
    if (!arraysEqual(value, node[relation])) {
      return artifactIntegrityError(
        artifactId,
        `frontmatter ${relation} does not match Manifest`,
      );
    }
  }

  /*
   * status is intentionally not compared. Manifest status is authoritative
   * mutable workflow state; approve/invalidate update it without rewriting
   * immutable artifact source bytes.
   */
  return undefined;
}

async function validateArtifactFile(
  physicalRoot,
  artifactId,
  node,
  manifest,
) {
  const candidate = path.resolve(
    physicalRoot,
    ...node.path.split('/'),
  );
  if (!isInsideRoot(physicalRoot, candidate)) {
    return artifactIntegrityError(
      artifactId,
      'artifact path is not a safe relative path',
    );
  }

  let before;
  try {
    before = await entryInfo(candidate);
  } catch {
    return artifactIntegrityError(
      artifactId,
      'artifact file could not be inspected',
    );
  }
  if (before === undefined) {
    return artifactIntegrityError(artifactId, 'artifact file is missing');
  }
  if (before.isSymbolicLink()) {
    return artifactIntegrityError(
      artifactId,
      'artifact path must not be a symbolic link',
    );
  }
  if (!before.isFile()) {
    return artifactIntegrityError(
      artifactId,
      'artifact path must be a regular file',
    );
  }

  let physicalFile;
  try {
    physicalFile = await realpath(candidate);
  } catch (error) {
    if (error?.code === 'ENOENT') {
      return artifactIntegrityError(artifactId, 'artifact file is missing');
    }
    return artifactIntegrityError(
      artifactId,
      'artifact file could not be resolved',
    );
  }
  if (!isInsideRoot(physicalRoot, physicalFile)) {
    return artifactIntegrityError(
      artifactId,
      'artifact path resolves outside project root',
    );
  }

  let handle;
  try {
    handle = await open(
      physicalFile,
      constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0),
    );
    const opened = await handle.stat();
    if (!opened.isFile()) {
      return artifactIntegrityError(
        artifactId,
        'artifact path must be a regular file',
      );
    }
    if (!sameIdentity(before, opened)) {
      return artifactIntegrityError(
        artifactId,
        'artifact file identity changed while reading',
      );
    }

    if (opened.size > MAX_REGISTERED_ARTIFACT_BYTES) {
      return artifactIntegrityError(
        artifactId,
        'artifact file exceeds the maximum byte length',
      );
    }
    const bytes = await readHandleFromStart(
      handle,
      opened.size,
      `${artifactId} artifact`,
      MAX_REGISTERED_ARTIFACT_BYTES,
    );
    const afterRead = await handle.stat();
    if (!sameIdentity(opened, afterRead)) {
      return artifactIntegrityError(
        artifactId,
        'artifact file identity changed while reading',
      );
    }

    const afterPath = await entryInfo(candidate);
    if (afterPath === undefined) {
      return artifactIntegrityError(artifactId, 'artifact file is missing');
    }
    if (afterPath.isSymbolicLink()) {
      return artifactIntegrityError(
        artifactId,
        'artifact path must not be a symbolic link',
      );
    }
    if (!afterPath.isFile()) {
      return artifactIntegrityError(
        artifactId,
        'artifact path must be a regular file',
      );
    }
    if (!sameIdentity(opened, afterPath)) {
      return artifactIntegrityError(
        artifactId,
        'artifact file identity changed while reading',
      );
    }

    const physicalFileAfterRead = await realpath(candidate);
    if (!isInsideRoot(physicalRoot, physicalFileAfterRead)) {
      return artifactIntegrityError(
        artifactId,
        'artifact path resolves outside project root',
      );
    }
    if (hash(bytes) !== node.content_hash) {
      return artifactIntegrityError(artifactId, 'content_hash mismatch');
    }
    const frontmatterError = validateArtifactFrontmatter(
      artifactId,
      node,
      manifest,
      bytes,
    );
    if (frontmatterError !== undefined) {
      return frontmatterError;
    }
  } catch (error) {
    if (error?.code === 'ENOENT') {
      return artifactIntegrityError(artifactId, 'artifact file is missing');
    }
    if (error?.code === 'ELOOP') {
      return artifactIntegrityError(
        artifactId,
        'artifact path must not be a symbolic link',
      );
    }
    return artifactIntegrityError(
      artifactId,
      'artifact file could not be read',
    );
  } finally {
    await handle?.close().catch(() => {});
  }

  return undefined;
}

export async function validateArtifactFiles(
  root,
  manifest,
  artifactIds,
) {
  try {
    validateManifest(manifest);
  } catch (error) {
    return [`Manifest artifact preflight failed: ${error.message}`];
  }

  let physicalRoot;
  try {
    physicalRoot = await realpath(path.resolve(root));
  } catch {
    return ['Project root could not be resolved for artifact validation'];
  }

  const selectedIds = artifactIds === undefined
    ? Object.keys(manifest.artifacts)
    : artifactIds;
  if (
    !Array.isArray(selectedIds)
    || selectedIds.some((artifactId) => typeof artifactId !== 'string')
  ) {
    return ['Artifact selection must be a string array'];
  }

  const errors = [];
  for (const artifactId of [...new Set(selectedIds)].sort()) {
    if (!Object.hasOwn(manifest.artifacts, artifactId)) {
      errors.push('Artifact is not registered');
      continue;
    }
    const error = await validateArtifactFile(
      physicalRoot,
      artifactId,
      manifest.artifacts[artifactId],
      manifest,
    );
    if (error !== undefined) {
      errors.push(error);
    }
  }
  return errors;
}

function sameStableFileSnapshot(left, right) {
  return (
    sameIdentity(left, right)
    && left.size === right.size
    && left.mtimeMs === right.mtimeMs
    && left.ctimeMs === right.ctimeMs
  );
}

async function readHandleFromStart(handle, size, label, maximumBytes) {
  if (!Number.isSafeInteger(size) || size < 0) {
    throw new Error(`${label} has an unsupported file size`);
  }
  if (
    maximumBytes !== undefined
    && (!Number.isSafeInteger(maximumBytes) || maximumBytes < 0)
  ) {
    throw new TypeError(`${label} maximum byte length is invalid`);
  }
  if (maximumBytes !== undefined && size > maximumBytes) {
    throw new Error(`${label} exceeds the maximum byte length`);
  }
  const bytes = Buffer.alloc(size);
  let offset = 0;
  while (offset < size) {
    const { bytesRead } = await handle.read(
      bytes,
      offset,
      size - offset,
      offset,
    );
    if (bytesRead === 0) {
      throw new Error(`${label} changed while reading`);
    }
    offset += bytesRead;
  }
  const overflow = Buffer.alloc(1);
  const { bytesRead } = await handle.read(overflow, 0, 1, size);
  if (bytesRead !== 0) {
    throw new Error(`${label} changed while reading`);
  }
  return bytes;
}

async function openStableArtifactSnapshot(
  physicalRoot,
  candidate,
  label,
) {
  const beforePath = await entryInfo(candidate);
  if (beforePath === undefined) {
    throw new Error(`${label} file is missing`);
  }
  if (beforePath.isSymbolicLink() || !beforePath.isFile()) {
    throw new Error(
      `${label} path must be inside project root and a regular file, not a symbolic link`,
    );
  }
  const physicalFile = await realpath(candidate);
  if (!isInsideRoot(physicalRoot, physicalFile)) {
    throw new Error(`${label} path resolves outside project root`);
  }

  let handle;
  try {
    handle = await open(
      physicalFile,
      constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0),
    );
    const opened = await handle.stat();
    if (!opened.isFile() || !sameIdentity(beforePath, opened)) {
      throw new Error(`${label} identity changed before reading`);
    }
    const bytes = await readHandleFromStart(
      handle,
      opened.size,
      label,
      MAX_REGISTERED_ARTIFACT_BYTES,
    );
    const afterRead = await handle.stat();
    const afterPath = await entryInfo(candidate);
    if (
      afterPath === undefined
      || afterPath.isSymbolicLink()
      || !afterPath.isFile()
      || !sameStableFileSnapshot(opened, afterRead)
      || !sameStableFileSnapshot(opened, afterPath)
      || await realpath(candidate) !== physicalFile
    ) {
      throw new Error(`${label} changed while reading`);
    }
    return {
      bytes,
      candidate,
      contentHash: hash(bytes),
      handle,
      label,
      opened,
      physicalFile,
    };
  } catch (error) {
    await handle?.close().catch(() => {});
    throw error;
  }
}

async function assertStableArtifactSnapshot(snapshot) {
  const beforeRead = await snapshot.handle.stat();
  const pathInfo = await entryInfo(snapshot.candidate);
  if (
    pathInfo === undefined
    || pathInfo.isSymbolicLink()
    || !pathInfo.isFile()
    || !sameStableFileSnapshot(snapshot.opened, beforeRead)
    || !sameStableFileSnapshot(snapshot.opened, pathInfo)
    || await realpath(snapshot.candidate) !== snapshot.physicalFile
  ) {
    throw new Error(`${snapshot.label} changed after validation`);
  }
  const bytes = await readHandleFromStart(
    snapshot.handle,
    snapshot.opened.size,
    snapshot.label,
    MAX_REGISTERED_ARTIFACT_BYTES,
  );
  const afterRead = await snapshot.handle.stat();
  const finalPath = await entryInfo(snapshot.candidate);
  if (
    finalPath === undefined
    || finalPath.isSymbolicLink()
    || !finalPath.isFile()
    || !sameStableFileSnapshot(snapshot.opened, afterRead)
    || !sameStableFileSnapshot(snapshot.opened, finalPath)
    || await realpath(snapshot.candidate) !== snapshot.physicalFile
    || hash(bytes) !== snapshot.contentHash
  ) {
    throw new Error(`${snapshot.label} changed after validation`);
  }
  return bytes;
}

function decodeArtifactSnapshot(bytes, label) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new Error(`${label} file is not valid UTF-8`);
  }
}

function currentRequirementsProfile(manifest, requirementsNode) {
  if (
    !Array.isArray(requirementsNode.depends_on)
    || requirementsNode.depends_on.length !== 1
  ) {
    throw new Error(
      'Requirements depends_on must reference one current complete project-profile',
    );
  }
  const profileId = requirementsNode.depends_on[0];
  const profile = Object.hasOwn(manifest.artifacts, profileId)
    ? manifest.artifacts[profileId]
    : undefined;
  if (
    profile === undefined
    || profile.artifact_type !== 'project-profile'
    || !CURRENT_PROJECT_PROFILE_STATUSES.has(profile.status)
  ) {
    throw new Error(
      'Requirements depends_on must reference one current complete project-profile',
    );
  }
  return { profile, profileId };
}

async function openRegisteredArtifactSnapshot(
  physicalRoot,
  artifactId,
  node,
  manifest,
) {
  const candidate = path.resolve(physicalRoot, ...node.path.split('/'));
  const snapshot = await openStableArtifactSnapshot(
    physicalRoot,
    candidate,
    `${artifactId} artifact`,
  );
  try {
    if (snapshot.contentHash !== node.content_hash) {
      throw new Error(`${artifactId} artifact content_hash mismatch`);
    }
    const frontmatterError = validateArtifactFrontmatter(
      artifactId,
      node,
      manifest,
      snapshot.bytes,
    );
    if (frontmatterError !== undefined) {
      throw new Error(frontmatterError);
    }
    const source = decodeArtifactSnapshot(
      snapshot.bytes,
      `${artifactId} artifact`,
    );
    if (node.artifact_type === 'project-profile') {
      assertValidProjectProfileSource(source);
    }
    if (node.artifact_type === 'requirements') {
      assertValidRequirementsArtifactSource(source);
    }
    return { ...snapshot, artifactId, node, source };
  } catch (error) {
    await snapshot.handle.close().catch(() => {});
    throw error;
  }
}

async function assertRegisteredArtifactSnapshot(
  snapshot,
  manifest,
) {
  const bytes = await assertStableArtifactSnapshot(snapshot);
  if (hash(bytes) !== snapshot.node.content_hash) {
    throw new Error(`${snapshot.artifactId} artifact content_hash mismatch`);
  }
  const frontmatterError = validateArtifactFrontmatter(
    snapshot.artifactId,
    snapshot.node,
    manifest,
    bytes,
  );
  if (frontmatterError !== undefined) {
    throw new Error(frontmatterError);
  }
  const source = decodeArtifactSnapshot(
    bytes,
    `${snapshot.artifactId} artifact`,
  );
  if (snapshot.node.artifact_type === 'project-profile') {
    assertValidProjectProfileSource(source);
  }
  if (snapshot.node.artifact_type === 'requirements') {
    assertValidRequirementsArtifactSource(source);
  }
  return source;
}

export async function withStableAuthoringArtifactSet(
  root,
  expectedSkill,
  operation,
  verifyCurrent,
) {
  if (typeof operation !== 'function') {
    throw new TypeError('Authoring artifact-set operation must be a function');
  }
  if (verifyCurrent !== undefined && typeof verifyCurrent !== 'function') {
    throw new TypeError('Authoring artifact-set verifier must be a function');
  }
  return withManifestLock(root, false, async (control, ownership) => {
    const manifest = await loadManifest(root);
    assertValidManifestSnapshot(manifest);
    const manifestRevision = manifest[MANIFEST_ETAG];
    const orderedArtifactIds = selectAuthoringUpstreamArtifactIds(
      manifest,
      expectedSkill,
    );
    const physicalRoot = await realpath(path.resolve(root));
    const snapshots = [];
    try {
      const routeArtifactIds = Object.keys(manifest.artifacts)
        .sort(compareUnsignedUtf16);
      for (const artifactId of routeArtifactIds) {
        snapshots.push(await openRegisteredArtifactSnapshot(
          physicalRoot,
          artifactId,
          manifest.artifacts[artifactId],
          manifest,
        ));
      }
      const manifestSnapshot = deepFreezeSnapshot(structuredClone(manifest));
      const snapshotsById = new Map(snapshots.map((snapshot) => [
        snapshot.artifactId,
        snapshot,
      ]));
      const registeredArtifacts = Object.freeze(routeArtifactIds.map(
        (artifactId) => frozenArtifactInput(
          snapshotsById.get(artifactId),
          manifestSnapshot.artifacts[artifactId],
        ),
      ));
      const orderedArtifacts = Object.freeze(orderedArtifactIds.map((artifactId) => (
        frozenArtifactInput(
          snapshotsById.get(artifactId),
          manifestSnapshot.artifacts[artifactId],
        )
      )));
      const result = await operation(Object.freeze({
        expectedSkill,
        manifestRevision,
        manifestSnapshot,
        orderedArtifactIds,
        orderedArtifacts,
        registeredArtifacts,
        projectId: manifestSnapshot.project_id,
      }));

      for (const snapshot of snapshots) {
        await assertRegisteredArtifactSnapshot(snapshot, manifest);
      }
      await assertManifestLockOwnership(control, ownership);
      await assertExpectedManifestRevision(
        root,
        control,
        manifestRevision,
        false,
      );
      const currentManifest = await loadManifest(root);
      assertValidManifestSnapshot(currentManifest);
      if (currentManifest[MANIFEST_ETAG] !== manifestRevision) {
        throw new Error('Manifest revision changed during authoring context');
      }
      const currentIds = selectAuthoringUpstreamArtifactIds(
        currentManifest,
        expectedSkill,
      );
      if (!arraysEqual(currentIds, orderedArtifactIds)) {
        throw new Error('Authoring upstream selection changed');
      }
      if (verifyCurrent !== undefined) {
        await verifyCurrent(Object.freeze({
          manifestRevision: currentManifest[MANIFEST_ETAG],
          manifestSnapshot: deepFreezeSnapshot(
            structuredClone(currentManifest),
          ),
          orderedArtifactIds: Object.freeze([...currentIds]),
        }));
      }
      return result;
    } finally {
      for (const snapshot of snapshots) {
        await snapshot.handle.close().catch(() => {});
      }
    }
  });
}

async function openOrCreateStableArtifactSource(
  control,
  physicalRoot,
  artifactsDirectory,
  request,
) {
  requirePlainObject(request, 'Staged artifact source request');
  const keys = Object.keys(request);
  if (
    keys.length !== 2
    || !keys.includes('relativePath')
    || !keys.includes('sourceBytes')
  ) throw new Error('Staged artifact source request has an invalid closed shape');
  const { relativePath, sourceBytes } = request;
  validateArtifactPath(relativePath, 'staged artifact source');
  if (!relativePath.startsWith('.ai-sdlc/artifacts/')) {
    throw new Error('Staged artifact source must be inside .ai-sdlc/artifacts');
  }
  if (!(sourceBytes instanceof Uint8Array)) {
    throw new TypeError('Staged artifact source bytes must be a Uint8Array');
  }
  const bytes = new Uint8Array(sourceBytes);
  if (bytes.byteLength > MAX_REGISTERED_ARTIFACT_BYTES) {
    throw new Error('Staged artifact source exceeds the maximum byte length');
  }
  const candidate = path.resolve(physicalRoot, ...relativePath.split('/'));
  if (!isInsideRoot(physicalRoot, candidate)) {
    throw new Error('Staged artifact source resolves outside the project root');
  }
  const physicalArtifactsDirectory = await realpath(artifactsDirectory);
  if (path.dirname(candidate) !== physicalArtifactsDirectory) {
    throw new Error('Staged artifact source must be a direct artifact file');
  }

  let createdIdentity;
  let handle;
  try {
    try {
      handle = await open(candidate, 'wx', 0o600);
      const opened = await handle.stat();
      if (!opened.isFile()) {
        throw new Error('Staged artifact source is not a regular file');
      }
      createdIdentity = controlIdentity(opened);
      await writeFully(handle, bytes);
      await handle.sync();
      await handle.close();
      handle = undefined;
    } catch (error) {
      if (error?.code !== 'EEXIST') throw error;
    }

    const snapshot = await openStableArtifactSnapshot(
      physicalRoot,
      candidate,
      `${relativePath} staged artifact`,
    );
    if (
      snapshot.bytes.byteLength !== bytes.byteLength
      || !snapshot.bytes.equals(Buffer.from(bytes))
    ) {
      await snapshot.handle.close().catch(() => {});
      throw new Error(`Conflicting artifact source already exists: ${relativePath}`);
    }
    return { ...snapshot, relativePath };
  } catch (error) {
    await handle?.close().catch(() => {});
    if (createdIdentity !== undefined) {
      await removeEntryIfIdentity(control, candidate, createdIdentity);
    }
    throw error;
  }
}

export async function transactWithStableRegisteredArtifacts(root, operation) {
  if (typeof operation !== 'function') {
    throw new TypeError('Registered artifact-set transaction operation must be a function');
  }
  return withManifestLock(root, false, async (control, ownership) => {
    const artifactsDirectory = await ensureControlSubdirectory(
      control,
      'artifacts',
      false,
    );
    const manifest = await loadManifest(root);
    assertValidManifestSnapshot(manifest);
    const manifestRevision = manifest[MANIFEST_ETAG];
    const physicalRoot = await realpath(path.resolve(root));
    const artifactIds = Object.keys(manifest.artifacts)
      .sort(compareUnsignedUtf16);
    const snapshots = [];
    const stagedSnapshots = [];
    const stagedByPath = new Map();
    const precommitChecks = [];
    let acceptingStages = true;
    try {
      for (const artifactId of artifactIds) {
        snapshots.push(await openRegisteredArtifactSnapshot(
          physicalRoot,
          artifactId,
          manifest.artifacts[artifactId],
          manifest,
        ));
      }
      const manifestSnapshot = deepFreezeSnapshot(structuredClone(manifest));
      const snapshotsById = new Map(snapshots.map((snapshot) => [
        snapshot.artifactId,
        snapshot,
      ]));
      const registeredArtifacts = Object.freeze(artifactIds.map(
        (artifactId) => frozenArtifactInput(
          snapshotsById.get(artifactId),
          manifestSnapshot.artifacts[artifactId],
        ),
      ));
      const stageArtifactSource = async (request) => {
        if (!acceptingStages) {
          throw new Error('Artifact source staging is closed');
        }
        const existing = stagedByPath.get(request?.relativePath);
        if (existing !== undefined) {
          const requestedBytes = request?.sourceBytes;
          if (
            !(requestedBytes instanceof Uint8Array)
            || existing.bytes.byteLength !== requestedBytes.byteLength
            || !existing.bytes.equals(Buffer.from(requestedBytes))
          ) throw new Error(`Conflicting staged artifact source: ${request?.relativePath}`);
          return Object.freeze({
            contentHash: existing.contentHash,
            relativePath: existing.relativePath,
          });
        }
        const snapshot = await openOrCreateStableArtifactSource(
          control,
          physicalRoot,
          artifactsDirectory,
          request,
        );
        stagedSnapshots.push(snapshot);
        stagedByPath.set(snapshot.relativePath, snapshot);
        return Object.freeze({
          contentHash: snapshot.contentHash,
          relativePath: snapshot.relativePath,
        });
      };

      const result = await operation(Object.freeze({
        addPrecommitCheck(check) {
          if (!acceptingStages || typeof check !== 'function') {
            throw new TypeError('Registered artifact transaction precommit check is invalid or closed');
          }
          precommitChecks.push(check);
        },
        manifest,
        manifestRevision,
        manifestSnapshot,
        physicalRoot,
        projectId: manifestSnapshot.project_id,
        registeredArtifacts,
        stageArtifactSource,
      }));
      acceptingStages = false;

      const assertAllSnapshots = async () => {
        for (const snapshot of snapshots) {
          await assertRegisteredArtifactSnapshot(snapshot, manifest);
        }
        for (const snapshot of stagedSnapshots) {
          const bytes = await assertStableArtifactSnapshot(snapshot);
          if (hash(bytes) !== snapshot.contentHash) {
            throw new Error(`${snapshot.relativePath} staged artifact content hash changed`);
          }
        }
        for (const check of precommitChecks) await check();
      };
      await assertAllSnapshots();
      await saveManifestUnlocked(root, manifest, control, ownership, {
        expectedEtag: manifestRevision,
        precommit: assertAllSnapshots,
        retryOnConflict: true,
      });
      return result;
    } finally {
      acceptingStages = false;
      for (const snapshot of [...snapshots, ...stagedSnapshots]) {
        await snapshot.handle.close().catch(() => {});
      }
    }
  });
}

export async function transactWithRegisteredArtifact(
  root,
  artifactId,
  operation,
) {
  if (typeof operation !== 'function') {
    throw new TypeError('Artifact transaction operation must be a function');
  }
  return withManifestLock(root, false, async (control, ownership) => {
    const manifest = await loadManifest(root);
    assertValidAuditLedger(manifest);
    if (!Object.hasOwn(manifest.artifacts, artifactId)) {
      throw new Error(`Unknown artifact: ${artifactId}`);
    }
    const node = manifest.artifacts[artifactId];
    const physicalRoot = await realpath(path.resolve(root));
    let artifactSnapshot;
    let profileSnapshot;
    try {
      artifactSnapshot = await openRegisteredArtifactSnapshot(
        physicalRoot,
        artifactId,
        node,
        manifest,
      );
      if (node.artifact_type === 'requirements') {
        const { profile, profileId } = currentRequirementsProfile(
          manifest,
          node,
        );
        profileSnapshot = await openRegisteredArtifactSnapshot(
          physicalRoot,
          profileId,
          profile,
          manifest,
        );
      }

      const result = await operation({
        manifest,
        node,
        source: artifactSnapshot.source,
        bytes: artifactSnapshot.bytes,
        contentHash: artifactSnapshot.contentHash,
      });

      await assertRegisteredArtifactSnapshot(artifactSnapshot, manifest);
      if (profileSnapshot !== undefined) {
        const current = currentRequirementsProfile(manifest, node);
        if (
          current.profileId !== profileSnapshot.artifactId
          || current.profile !== profileSnapshot.node
        ) {
          throw new Error('Requirements project-profile dependency changed');
        }
        await assertRegisteredArtifactSnapshot(profileSnapshot, manifest);
      }

      await saveManifestUnlocked(root, manifest, control, ownership, {
        precommit: async () => {
          await assertRegisteredArtifactSnapshot(
            artifactSnapshot,
            manifest,
          );
          if (profileSnapshot !== undefined) {
            const current = currentRequirementsProfile(manifest, node);
            if (
              current.profileId !== profileSnapshot.artifactId
              || current.profile !== profileSnapshot.node
            ) {
              throw new Error('Requirements project-profile dependency changed');
            }
            await assertRegisteredArtifactSnapshot(
              profileSnapshot,
              manifest,
            );
          }
        },
        retryOnConflict: true,
      });
      return result;
    } finally {
      await artifactSnapshot?.handle.close().catch(() => {});
      await profileSnapshot?.handle.close().catch(() => {});
    }
  });
}

function reverseDependentsForRegistrationChange(manifest, sourceId) {
  const reverse = new Map(
    Object.keys(manifest.artifacts).map((artifactId) => [artifactId, new Set()]),
  );
  for (const [artifactId, artifact] of Object.entries(manifest.artifacts)) {
    for (const relation of ARTIFACT_RELATIONS) {
      for (const reference of artifact[relation]) {
        reverse.get(reference)?.add(artifactId);
      }
    }
  }

  const queue = [sourceId];
  const visited = new Set(queue);
  const affected = [];
  for (let index = 0; index < queue.length; index += 1) {
    const current = queue[index];
    const dependents = [...(reverse.get(current) ?? [])]
      .sort(compareUnsignedUtf16);
    for (const dependentId of dependents) {
      if (visited.has(dependentId)) continue;
      visited.add(dependentId);
      queue.push(dependentId);
      const status = manifest.artifacts[dependentId].status;
      if (status !== 'stale' && status !== 'superseded') {
        affected.push(dependentId);
      }
    }
  }
  return affected.sort(compareUnsignedUtf16);
}

function exactExecutionStateFromTaskStatuses(manifest) {
  const activeStatuses = new Set(['in-progress', 'implemented']);
  const completedStatuses = new Set(['completed', 'verified', 'delivered']);
  const tasks = Object.values(manifest.artifacts).filter(
    ({ artifact_type: artifactType }) => artifactType === 'task',
  );
  return {
    active_tasks: tasks
      .filter(({ status }) => activeStatuses.has(status))
      .map(({ artifact_id: artifactId }) => artifactId)
      .sort(compareUnsignedUtf16),
    completed_tasks: tasks
      .filter(({ status }) => completedStatuses.has(status))
      .map(({ artifact_id: artifactId }) => artifactId)
      .sort(compareUnsignedUtf16),
  };
}

function invalidateRegistrationChangeDependents(manifest, sourceId) {
  const affected = reverseDependentsForRegistrationChange(manifest, sourceId);
  for (const artifactId of affected) {
    manifest.artifacts[artifactId].status = 'stale';
  }
  manifest.invalidations.push({
    source: sourceId,
    reason: 'registered content hash changed',
    affected,
  });
  manifest.execution_state = exactExecutionStateFromTaskStatuses(manifest);
}

function assertRegistrationImmutableNodeMatches(existing, candidate) {
  for (const field of [
    'artifact_id', 'artifact_type', 'path', 'content_hash',
  ]) {
    if (existing[field] !== candidate[field]) {
      throw new Error(
        `${candidate.artifact_id} immutable Manifest field ${field} does not match registered source`,
      );
    }
  }
  for (const relation of ARTIFACT_RELATIONS) {
    const left = existing[relation];
    const right = candidate[relation];
    if (
      left.length !== right.length
      || left.some((value, index) => value !== right[index])
    ) {
      throw new Error(
        `${candidate.artifact_id} immutable Manifest field ${relation} does not match registered source`,
      );
    }
  }
}

export async function registerArtifact(
  root,
  file,
  { afterRead } = {},
) {
  return withManifestLock(root, false, async (control, ownership) => {
    await ensureControlSubdirectory(control, 'artifacts', false);
    await ensureControlSubdirectory(control, 'evidence', false);

    const physicalRoot = await realpath(path.resolve(root));
    let artifactSnapshot;
    let profileSnapshot;
    try {
      artifactSnapshot = await openStableArtifactSnapshot(
        physicalRoot,
        path.resolve(file),
        'Artifact',
      );
      const source = decodeArtifactSnapshot(
        artifactSnapshot.bytes,
        'Artifact',
      );
      const { attributes } = parseFrontmatter(source);
      if (attributes.schema_version !== '1.0') {
        throw new Error('Artifact schema_version must be "1.0"');
      }

      const artifactId = requiredString(attributes, 'artifact_id');
      validateArtifactId(artifactId);
      const artifactType = requiredString(attributes, 'artifact_type');
      const status = requiredString(attributes, 'status');
      const projectId = requiredString(attributes, 'project_id');

      if (!VALID_ARTIFACT_TYPES.has(artifactType)) {
        throw new Error(`Unknown artifact_type: ${artifactType}`);
      }
      if (!VALID_ARTIFACT_STATUSES.has(status)) {
        throw new Error(`Unknown artifact status: ${status}`);
      }
      if (artifactType === 'project-profile') {
        assertValidProjectProfileSource(source);
      }
      if (
        artifactType === 'requirements'
        || artifactId.startsWith('REQ-')
      ) {
        assertValidRequirementsArtifactSource(source);
      }

      const relations = Object.fromEntries(
        ARTIFACT_RELATIONS.map((relation) => [
          relation,
          artifactArrayField(attributes, relation),
        ]),
      );
      const relative = path.relative(
        physicalRoot,
        artifactSnapshot.physicalFile,
      );
      const normalizedPath = relative.split(path.sep).join('/');
      validateArtifactPath(normalizedPath, artifactId);

      const manifest = await loadManifest(root);
      /*
       * This preflight must precede registration: a ghost audit reference to
       * the artifact being registered must not become valid as a side effect.
       */
      assertValidAuditLedger(manifest);
      if (projectId !== manifest.project_id) {
        throw new Error('Artifact project_id does not match Manifest');
      }

      const node = {
        artifact_id: artifactId,
        artifact_type: artifactType,
        status,
        path: normalizedPath,
        content_hash: artifactSnapshot.contentHash,
        ...relations,
      };
      const existing = Object.hasOwn(manifest.artifacts, artifactId)
        ? manifest.artifacts[artifactId]
        : undefined;
      if (
        existing !== undefined
        && existing.artifact_type !== artifactType
      ) {
        throw new Error(
          `${artifactId} artifact_type cannot change from the existing registration`,
        );
      }
      if (existing && existing.path !== normalizedPath) {
        throw new Error(
          `${artifactId} is already registered at ${existing.path}`,
        );
      }
      if (
        existing !== undefined
        && existing.content_hash === node.content_hash
      ) {
        assertRegistrationImmutableNodeMatches(existing, node);
      }
      if (
        existing?.artifact_type === 'task'
        && existing.content_hash !== node.content_hash
      ) {
        throw new Error(
          'Task artifact revisions must be produced by materialize-plan',
        );
      }
      if (artifactType === 'requirements') {
        const { profile, profileId } = currentRequirementsProfile(
          manifest,
          node,
        );
        profileSnapshot = await openRegisteredArtifactSnapshot(
          physicalRoot,
          profileId,
          profile,
          manifest,
        );
      }
      for (const [registeredId, registered] of Object.entries(
        manifest.artifacts,
      )) {
        if (
          registeredId !== artifactId
          && registered.path === normalizedPath
        ) {
          throw new Error(
            `Artifact path ${normalizedPath} is already registered by ${registeredId}`,
          );
        }
      }

      if (typeof afterRead === 'function') {
        await afterRead({
          artifactId,
          contentHash: artifactSnapshot.contentHash,
          profileId: profileSnapshot?.artifactId,
          source,
        });
      }

      const contentChanged = (
        existing !== undefined
        && existing.content_hash !== node.content_hash
      );
      const registeredNode = existing?.content_hash === node.content_hash
        ? existing
        : node;
      if (contentChanged && existing.status === 'superseded') {
        registeredNode.status = 'superseded';
      }
      manifest.artifacts[artifactId] = registeredNode;
      if (contentChanged) {
        invalidateRegistrationChangeDependents(manifest, artifactId);
      }
      await saveManifestUnlocked(root, manifest, control, ownership, {
        precommit: async () => {
          const currentBytes = await assertStableArtifactSnapshot(
            artifactSnapshot,
          );
          if (hash(currentBytes) !== node.content_hash) {
            throw new Error(`${artifactId} artifact content_hash mismatch`);
          }
          const currentSource = decodeArtifactSnapshot(
            currentBytes,
            `${artifactId} artifact`,
          );
          const currentFrontmatter = parseFrontmatter(
            currentSource,
          ).attributes;
          for (const [field, expected] of [
            ['schema_version', '1.0'],
            ['artifact_id', artifactId],
            ['artifact_type', artifactType],
            ['project_id', manifest.project_id],
            ['status', status],
          ]) {
            if (currentFrontmatter[field] !== expected) {
              throw new Error(
                `${artifactId} artifact frontmatter ${field} changed`,
              );
            }
          }
          if (artifactType === 'project-profile') {
            assertValidProjectProfileSource(currentSource);
          }
          if (artifactType === 'requirements') {
            assertValidRequirementsArtifactSource(currentSource);
          }
          if (profileSnapshot !== undefined) {
            const current = currentRequirementsProfile(manifest, node);
            if (
              current.profileId !== profileSnapshot.artifactId
              || current.profile !== profileSnapshot.node
            ) {
              throw new Error(
                'Requirements project-profile dependency changed',
              );
            }
            await assertRegisteredArtifactSnapshot(
              profileSnapshot,
              manifest,
            );
          }
        },
        retryOnConflict: true,
      });
      return registeredNode;
    } finally {
      await artifactSnapshot?.handle.close().catch(() => {});
      await profileSnapshot?.handle.close().catch(() => {});
    }
  });
}
