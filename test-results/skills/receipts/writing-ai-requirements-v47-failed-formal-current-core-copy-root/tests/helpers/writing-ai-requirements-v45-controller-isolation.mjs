import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { constants as FS_CONSTANTS } from 'node:fs';
import {
  lstat,
  mkdtemp,
  open,
  realpath,
  rm,
  stat,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { types } from 'node:util';

import {
  ARCHIVED_RED_DESCRIPTORS,
} from './writing-ai-requirements-v39-sealed-child-environment.mjs';
import {
  verifyV44PredecessorSeals,
} from './writing-ai-requirements-v44-isolated-semantic-protocol.mjs';

const REAL_SPAWN_SYNC = spawnSync;
export const CAPTURED_EXEC_PATH = process.execPath;
export const CAPTURED_RUNTIME_VERSION = process.versions.node;
export const CAPTURED_NORMAL_TEMP_ROOT = await realpath(os.tmpdir());

const REQUEST_PROTOCOL = 'ai-sdlc-v45-controller-request-v1';
const RESPONSE_PROTOCOL = 'ai-sdlc-v45-controller-response-v1';
const REQUEST_KEYS = [
  'protocol',
  'lane',
  'package_root',
  'archive_id',
  'expected_exec_path',
  'reporter',
  'snapshot',
  'failure_point',
];
const RESPONSE_KEYS = [
  'protocol',
  'lane',
  'archive_id',
  'outcome',
  'runtime_version',
  'runtime_exec_path',
  'temporary_root',
  'root_absent_after_return',
  'real_child_returned',
  'child_calls',
  'sequence',
  'tap',
  'semantic_protocol',
  'tree_verifications',
  'error_message',
];
const REPORTER_KEYS = [
  'data_url',
  'source_sha256',
  'source_byte_length',
  'data_url_sha256',
  'data_url_byte_length',
];
const SNAPSHOT_KEYS = ['sha256', 'byte_length', 'protocol_base64'];
const CHILD_CALL_KEYS = ['tap', 'semantic', 'extra_tap'];
const CONTROLLER_ENVIRONMENT_KEYS = [
  'PATH',
  'LANG',
  'LC_ALL',
  'TZ',
  'PWD',
  'TMPDIR',
];
const DIGEST = /^sha256:[0-9a-f]{64}$/;
const MAX_RESPONSE_BYTES = 131_072;
const CONTROLLER_TIMEOUT_MS = 30_000;
const FAILURE_POINTS = new Set([
  'lane_a_tap',
  'lane_b_semantic',
  'lane_b_tap',
]);
const FIXED_FAILURE_EXPECTATIONS = Object.freeze({
  lane_a_tap: Object.freeze({
    lane: 'lane_a',
    error_message:
      'AI_SDLC_V45_FIXED_LANE_A_TAP:selected lane A TAP child failure',
    child_calls: Object.freeze({ tap: 1, semantic: 0, extra_tap: 0 }),
    sequence: Object.freeze([
      'lane_a_controller_started',
      'lane_a_tap_returned',
      'lane_a_root_absent',
    ]),
    tree_phases: Object.freeze([]),
    semantic_protocol: 'absent',
  }),
  lane_b_semantic: Object.freeze({
    lane: 'lane_b',
    error_message:
      'AI_SDLC_V45_FIXED_LANE_B_SEMANTIC:'
      + 'selected lane B semantic child failure',
    child_calls: Object.freeze({ tap: 0, semantic: 1, extra_tap: 0 }),
    sequence: Object.freeze([
      'lane_b_controller_started',
      'tree_before_semantic',
      'semantic_returned',
      'lane_b_root_absent',
    ]),
    tree_phases: Object.freeze(['before_semantic_child']),
    semantic_protocol: 'absent',
  }),
  lane_b_tap: Object.freeze({
    lane: 'lane_b',
    error_message:
      'AI_SDLC_V45_FIXED_LANE_B_TAP:selected lane B TAP child failure',
    child_calls: Object.freeze({ tap: 0, semantic: 1, extra_tap: 1 }),
    sequence: Object.freeze([
      'lane_b_controller_started',
      'tree_before_semantic',
      'semantic_returned',
      'tree_after_semantic',
      'extra_tap_returned',
      'tree_after_extra_tap',
      'lane_b_root_absent',
    ]),
    tree_phases: Object.freeze([
      'before_semantic_child',
      'after_semantic_child',
      'after_extra_tap_child',
    ]),
    semantic_protocol: 'present',
  }),
});

export const V44_FINAL_SEAL_RECORD = Object.freeze({
  path: 'test-results/skills/writing-ai-requirements-v45-v44-final-seal.json',
  sha256:
    'sha256:733a47ac676cf4a66b72eb0c3533d44678e9fdb5865310182e20dbb13b8c2f0f',
  byte_length: 6365,
});

export const CONTROLLER_SOURCE_RECORD = Object.freeze({
  path: 'tests/helpers/writing-ai-requirements-v45-lane-controller.mjs',
  sha256:
    'sha256:05fd8802cc817165ce4280272de32e578c86375ae7837d27c8c20bc51390b96a',
  byte_length: 19901,
});

export const REPORTER_SOURCE_RECORD = Object.freeze({
  path: 'tests/helpers/writing-ai-requirements-v45-semantic-reporter.mjs',
  sha256:
    'sha256:92ad736db1c82f5cca5540b9e00bddec17734c6d7ab07b33d5d5c10961cd9238',
  byte_length: 3135,
});

export const SEMANTIC_SNAPSHOT_RECORDS = Object.freeze([
  Object.freeze({
    archive_id: 'v35-production-red',
    path:
      'test-results/skills/snapshots/'
      + 'writing-ai-requirements-v45-v35-semantic.jsonl',
    sha256:
      'sha256:26a90cc5bd62bad2b9649ce17b5e660607e8541995a2b02b5efecae09ac8b8ea',
    byte_length: 1439,
  }),
  Object.freeze({
    archive_id: 'v36-own-key-red',
    path:
      'test-results/skills/snapshots/'
      + 'writing-ai-requirements-v45-v36-semantic.jsonl',
    sha256:
      'sha256:6a8f6f16645e80ea4460142b451e70d0ae86e02433ab11989ad40209d2d35ead',
    byte_length: 1961,
  }),
  Object.freeze({
    archive_id: 'v37-fixed-error-red',
    path:
      'test-results/skills/snapshots/'
      + 'writing-ai-requirements-v45-v37-semantic.jsonl',
    sha256:
      'sha256:40ac6dbcf4a1085484a31e6e1b0b21641f7a66682100043f62004d1caacb39d7',
    byte_length: 4020,
  }),
]);

function ensure(condition, message) {
  if (!condition) throw new Error(message);
}

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function isPlainData(value) {
  return value !== null
    && typeof value === 'object'
    && !Array.isArray(value)
    && Object.getPrototypeOf(value) === Object.prototype
    && !types.isProxy(value);
}

function exactDataKeys(value, expected, label) {
  ensure(isPlainData(value), `${label} is invalid`);
  const keys = Reflect.ownKeys(value);
  ensure(
    keys.length === expected.length
      && keys.every((key, index) => key === expected[index]),
    `${label} is invalid`,
  );
  const descriptors = Object.getOwnPropertyDescriptors(value);
  ensure(
    expected.every((key) => (
      Object.hasOwn(descriptors[key], 'value')
      && descriptors[key].enumerable === true
    )),
    `${label} is invalid`,
  );
}

function canonicalRelativePath(value, label) {
  ensure(
    typeof value === 'string'
      && value.length > 0
      && !value.includes('\\')
      && !path.posix.isAbsolute(value),
    `${label} identity is invalid`,
  );
  const segments = value.split('/');
  ensure(
    segments.every(
      (segment) => segment.length > 0 && segment !== '.' && segment !== '..',
    ) && path.posix.normalize(value) === value,
    `${label} identity is invalid`,
  );
  return segments;
}

function contained(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative === ''
    || (
      relative !== '..'
      && !relative.startsWith(`..${path.sep}`)
      && !path.isAbsolute(relative)
    );
}

function strictDescendant(root, candidate) {
  return root !== candidate && contained(root, candidate);
}

function sameStableIdentity(left, right) {
  return left.dev === right.dev
    && left.ino === right.ino
    && left.size === right.size;
}

export async function stableReadV45Record(
  root,
  record,
  label = record.path,
) {
  try {
    const segments = canonicalRelativePath(record.path, label);
    ensure(
      DIGEST.test(record.sha256)
        && Number.isSafeInteger(record.byte_length)
        && record.byte_length >= 0
        && typeof root === 'string'
        && path.isAbsolute(root)
        && Number.isInteger(FS_CONSTANTS.O_NOFOLLOW),
      `${label} identity is invalid`,
    );
    const rootMetadata = await lstat(root);
    ensure(
      rootMetadata.isDirectory() && !rootMetadata.isSymbolicLink(),
      `${label} identity is invalid`,
    );
    const rootReal = await realpath(root);
    ensure(rootReal === root, `${label} identity is invalid`);
    const target = path.resolve(rootReal, ...segments);
    ensure(contained(rootReal, target), `${label} identity is invalid`);
    const parent = path.dirname(target);
    ensure(
      await realpath(parent) === parent && contained(rootReal, parent),
      `${label} identity is invalid`,
    );

    let handle;
    try {
      const before = await lstat(target);
      ensure(
        before.isFile() && !before.isSymbolicLink(),
        `${label} identity is invalid`,
      );
      handle = await open(
        target,
        FS_CONSTANTS.O_RDONLY | FS_CONSTANTS.O_NOFOLLOW,
      );
      const opened = await handle.stat();
      ensure(
        opened.isFile() && sameStableIdentity(before, opened),
        `${label} identity is invalid`,
      );
      const bytes = await handle.readFile();
      const after = await handle.stat();
      const finalPath = await lstat(target);
      ensure(
        sameStableIdentity(opened, after)
          && sameStableIdentity(after, finalPath)
          && await realpath(parent) === parent
          && bytes.length === record.byte_length
          && sha256(bytes) === record.sha256,
        `${label} identity is invalid`,
      );
      await handle.close();
      handle = undefined;
      return bytes;
    } finally {
      await handle?.close().catch(() => {});
    }
  } catch {
    throw new Error(`${label} identity is invalid`);
  }
}

function fatalText(bytes, label) {
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new Error(`${label} identity is invalid`);
  }
  ensure(
    Buffer.from(text, 'utf8').equals(bytes),
    `${label} identity is invalid`,
  );
  return text;
}

function snapshotRecord(archiveId) {
  const record = SEMANTIC_SNAPSHOT_RECORDS.find(
    ({ archive_id: candidate }) => candidate === archiveId,
  );
  ensure(record !== undefined, 'archive id is invalid');
  return record;
}

function descriptorFor(archiveId) {
  const descriptor = ARCHIVED_RED_DESCRIPTORS.find(
    ({ id }) => id === archiveId,
  );
  ensure(descriptor !== undefined, 'archive id is invalid');
  return descriptor;
}

function sealedRuntimeEnvironment(cwd) {
  return {
    PATH: path.dirname(CAPTURED_EXEC_PATH),
    LANG: 'C',
    LC_ALL: 'C',
    TZ: 'UTC',
    PWD: cwd,
  };
}

export function attestV45CapturedRuntime(cwd) {
  let result;
  try {
    result = REAL_SPAWN_SYNC(
      CAPTURED_EXEC_PATH,
      ['--version'],
      {
        cwd,
        encoding: 'utf8',
        env: sealedRuntimeEnvironment(cwd),
        timeout: 10_000,
        maxBuffer: 1024 * 1024,
        windowsHide: true,
      },
    );
  } catch {
    throw new Error('runtime attestation failed');
  }
  ensure(
    isPlainData(result)
      && result.error === undefined
      && result.signal === null
      && result.status === 0
      && result.stderr === ''
      && result.stdout === `v${CAPTURED_RUNTIME_VERSION}\n`,
    'runtime attestation failed',
  );
  return {
    runtime_version: CAPTURED_RUNTIME_VERSION,
    runtime_exec_path: CAPTURED_EXEC_PATH,
  };
}

function closedOptions(value, packageRoot) {
  if (value === undefined) return { snapshotRoot: packageRoot };
  try {
    exactDataKeys(value, ['snapshotRoot'], 'replay options');
    ensure(
      typeof value.snapshotRoot === 'string'
        && path.isAbsolute(value.snapshotRoot),
      'replay options are invalid',
    );
    return { snapshotRoot: value.snapshotRoot };
  } catch {
    throw new Error('replay options are invalid');
  }
}

export async function verifyV45PredecessorSeal(packageRoot) {
  const bytes = await stableReadV45Record(
    packageRoot,
    V44_FINAL_SEAL_RECORD,
    'v44 final seal',
  );
  const seal = JSON.parse(fatalText(bytes, 'v44 final seal'));
  ensure(
    seal.evidence_version === 45
      && seal.status === 'v44_final_seal_before_append_only_v45'
      && seal.selection?.unique_files === 25
      && Array.isArray(seal.files)
      && seal.files.length === 25
      && seal.authority === 'content_hash_and_length_only',
    'v44 final seal is invalid',
  );
  const paths = seal.files.map(({ path: recordPath }) => recordPath);
  ensure(
    new Set(paths).size === paths.length
      && JSON.stringify(paths) === JSON.stringify([...paths].sort()),
    'v44 final seal is invalid',
  );
  await Promise.all(seal.files.map((record) => (
    stableReadV45Record(packageRoot, record, record.path)
  )));
  const predecessors = await verifyV44PredecessorSeals(packageRoot);
  return {
    v44: {
      files: seal.files.length,
      sha256: sha256(bytes),
      byte_length: bytes.length,
    },
    ...predecessors,
  };
}

async function loadAuthorities(packageRoot, archiveId, snapshotRoot) {
  const [controllerBytes, reporterBytes, snapshotBytes] = await Promise.all([
    stableReadV45Record(
      packageRoot,
      CONTROLLER_SOURCE_RECORD,
      'controller source',
    ),
    stableReadV45Record(
      packageRoot,
      REPORTER_SOURCE_RECORD,
      'reporter source',
    ),
    stableReadV45Record(
      snapshotRoot,
      snapshotRecord(archiveId),
      'semantic snapshot',
    ),
  ]);
  const controllerText = fatalText(controllerBytes, 'controller source');
  const reporterText = fatalText(reporterBytes, 'reporter source');
  const dataUrl =
    `data:text/javascript;charset=utf-8,${encodeURIComponent(reporterText)}`;
  return {
    controllerText,
    reporter: {
      data_url: dataUrl,
      source_sha256: sha256(reporterBytes),
      source_byte_length: reporterBytes.length,
      data_url_sha256: sha256(dataUrl),
      data_url_byte_length: Buffer.byteLength(dataUrl),
    },
    snapshot: {
      sha256: sha256(snapshotBytes),
      byte_length: snapshotBytes.length,
      protocol_base64: snapshotBytes.toString('base64'),
    },
  };
}

export function buildV45ControllerRequestForContract({
  lane,
  packageRoot,
  archiveId,
  reporter,
  snapshot,
  failurePoint = null,
}) {
  const request = {
    protocol: REQUEST_PROTOCOL,
    lane,
    package_root: packageRoot,
    archive_id: archiveId,
    expected_exec_path: CAPTURED_EXEC_PATH,
    reporter,
    snapshot,
    failure_point: failurePoint,
  };
  exactDataKeys(request, REQUEST_KEYS, 'controller request');
  return `${JSON.stringify(request)}\n`;
}

function parseCanonicalRecord(bytes, maximum, label) {
  ensure(
    Buffer.isBuffer(bytes)
      && bytes.length <= maximum
      && bytes.length > 1,
    `${label} is invalid`,
  );
  const text = fatalText(bytes, label);
  ensure(
    text.endsWith('\n')
      && text.indexOf('\n') === text.length - 1
      && !text.includes('\r')
      && !text.includes('\0'),
    `${label} is invalid`,
  );
  let value;
  try {
    value = JSON.parse(text.slice(0, -1));
  } catch {
    throw new Error(`${label} is invalid`);
  }
  ensure(`${JSON.stringify(value)}\n` === text, `${label} is invalid`);
  return value;
}

function validateTapReceipt(tap, descriptor, label) {
  exactDataKeys(
    tap,
    [
      'actual_exec_path',
      'counts',
      'passing_subtests',
      'failing_subtests',
    ],
    label,
  );
  ensure(
    tap.actual_exec_path === CAPTURED_EXEC_PATH
      && JSON.stringify(tap.counts) === JSON.stringify(descriptor.counts)
      && JSON.stringify(tap.passing_subtests)
        === JSON.stringify(descriptor.passing_subtests)
      && JSON.stringify(tap.failing_subtests)
        === JSON.stringify(descriptor.failing_subtests),
    `${label} is invalid`,
  );
}

function validateSemanticReceipt(receipt, descriptor, archiveId) {
  exactDataKeys(receipt, [
    'actual_exec_path',
    'tests',
    'pass',
    'fail',
    'skipped',
    'todo',
    'stdout_events',
    'stderr_events',
    'user_diagnostic_events',
    'unsupported_events',
    'byte_length',
    'sha256',
  ], 'semantic receipt');
  const snapshot = snapshotRecord(archiveId);
  ensure(
    receipt.actual_exec_path === CAPTURED_EXEC_PATH
      && receipt.tests === descriptor.counts.tests
      && receipt.pass === descriptor.counts.pass
      && receipt.fail === descriptor.counts.fail
      && receipt.skipped === descriptor.counts.skipped
      && receipt.todo === descriptor.counts.todo
      && receipt.stdout_events === 0
      && receipt.stderr_events === 0
      && receipt.user_diagnostic_events === 0
      && receipt.unsupported_events === 0
      && receipt.byte_length === snapshot.byte_length
      && receipt.sha256 === snapshot.sha256,
    'semantic receipt is invalid',
  );
}

function validateTreeReceipts(receipts, phases, descriptor) {
  ensure(
    Array.isArray(receipts)
      && receipts.length === phases.length,
    'tree receipts are invalid',
  );
  for (let index = 0; index < receipts.length; index += 1) {
    const receipt = receipts[index];
    exactDataKeys(receipt, [
      'phase',
      'manifest_sha256',
      'manifest_byte_length',
      'file_count',
    ], 'tree receipt');
    ensure(
      receipt.phase === phases[index]
        && receipt.manifest_sha256 === descriptor.manifest.sha256
        && receipt.manifest_byte_length === descriptor.manifest.byte_length
        && receipt.file_count === descriptor.file_count,
      'tree receipt is invalid',
    );
  }
}

export function inspectV45ControllerResponseForContract(
  bytes,
  expected,
) {
  const response = parseCanonicalRecord(
    bytes,
    MAX_RESPONSE_BYTES,
    'controller response',
  );
  exactDataKeys(response, RESPONSE_KEYS, 'controller response');
  exactDataKeys(response.child_calls, CHILD_CALL_KEYS, 'child calls');
  const descriptor = descriptorFor(expected.archiveId);
  ensure(
    response.protocol === RESPONSE_PROTOCOL
      && response.lane === expected.lane
      && response.archive_id === expected.archiveId
      && response.outcome === expected.outcome
      && response.runtime_version === CAPTURED_RUNTIME_VERSION
      && response.runtime_exec_path === CAPTURED_EXEC_PATH
      && typeof response.temporary_root === 'string'
      && path.isAbsolute(response.temporary_root)
      && response.root_absent_after_return === true
      && response.real_child_returned === true
      && Array.isArray(response.sequence)
      && response.sequence.every((value) => typeof value === 'string')
      && Array.isArray(response.tree_verifications),
    'controller response is invalid',
  );
  if (response.outcome === 'success') {
    ensure(response.error_message === null, 'controller response is invalid');
    validateTapReceipt(response.tap, descriptor, 'tap receipt');
    if (response.lane === 'lane_a') {
      ensure(
        JSON.stringify(response.child_calls)
          === JSON.stringify({ tap: 1, semantic: 0, extra_tap: 0 })
          && response.semantic_protocol === null
          && response.tree_verifications.length === 0
          && JSON.stringify(response.sequence) === JSON.stringify([
            'lane_a_controller_started',
            'lane_a_tap_returned',
            'lane_a_root_absent',
          ]),
        'controller response is invalid',
      );
      validateTreeReceipts(response.tree_verifications, [], descriptor);
    } else {
      ensure(
        JSON.stringify(response.child_calls)
          === JSON.stringify({ tap: 0, semantic: 1, extra_tap: 1 })
          && isPlainData(response.semantic_protocol)
          && JSON.stringify(response.sequence) === JSON.stringify([
            'lane_b_controller_started',
            'tree_before_semantic',
            'semantic_returned',
            'tree_after_semantic',
            'extra_tap_returned',
            'tree_after_extra_tap',
            'lane_b_root_absent',
        ]),
        'controller response is invalid',
      );
      validateSemanticReceipt(
        response.semantic_protocol,
        descriptor,
        expected.archiveId,
      );
      validateTreeReceipts(response.tree_verifications, [
        'before_semantic_child',
        'after_semantic_child',
        'after_extra_tap_child',
      ], descriptor);
    }
  } else {
    const fixed = FIXED_FAILURE_EXPECTATIONS[expected.failurePoint];
    ensure(
      response.outcome === 'fixed_failure'
        && fixed !== undefined
        && response.lane === fixed.lane
        && response.tap === null
        && response.error_message === fixed.error_message
        && JSON.stringify(response.child_calls)
          === JSON.stringify(fixed.child_calls)
        && JSON.stringify(response.sequence)
          === JSON.stringify(fixed.sequence),
      'controller response is invalid',
    );
    validateTreeReceipts(
      response.tree_verifications,
      fixed.tree_phases,
      descriptor,
    );
    if (fixed.semantic_protocol === 'present') {
      validateSemanticReceipt(
        response.semantic_protocol,
        descriptor,
        expected.archiveId,
      );
    } else {
      ensure(
        response.semantic_protocol === null,
        'controller response is invalid',
      );
    }
  }
  return response;
}

function controllerEnvironment(packageRoot, invocationParent) {
  const environment = {
    PATH: path.dirname(CAPTURED_EXEC_PATH),
    LANG: 'C',
    LC_ALL: 'C',
    TZ: 'UTC',
    PWD: packageRoot,
    TMPDIR: invocationParent,
  };
  ensure(
    JSON.stringify(Object.keys(environment))
      === JSON.stringify(CONTROLLER_ENVIRONMENT_KEYS),
    'controller environment is invalid',
  );
  return environment;
}

export function runV45ControllerBytesForContract({
  packageRoot,
  invocationParent,
  controllerText,
  requestBytes,
}) {
  return REAL_SPAWN_SYNC(
    CAPTURED_EXEC_PATH,
    ['--input-type=module', '--eval', controllerText],
    {
      cwd: packageRoot,
      encoding: null,
      env: controllerEnvironment(packageRoot, invocationParent),
      input: requestBytes,
      timeout: CONTROLLER_TIMEOUT_MS,
      maxBuffer: MAX_RESPONSE_BYTES,
      windowsHide: true,
    },
  );
}

function assertControllerProcess(result) {
  ensure(
    isPlainData(result)
      && result.error === undefined
      && result.signal === null
      && result.status === 0
      && Buffer.isBuffer(result.stdout)
      && Buffer.isBuffer(result.stderr)
      && result.stderr.length === 0,
    'controller process is invalid',
  );
}

async function pathIsAbsent(target) {
  return stat(target).then(
    () => false,
    (error) => {
      if (error?.code === 'ENOENT') return true;
      throw error;
    },
  );
}

async function invokeController({
  packageRoot,
  invocationParent,
  controllerText,
  archiveId,
  lane,
  reporter,
  snapshot,
  failurePoint,
  outcome,
}) {
  const request = buildV45ControllerRequestForContract({
    lane,
    packageRoot,
    archiveId,
    reporter: lane === 'lane_a' ? null : reporter,
    snapshot: lane === 'lane_a' ? null : snapshot,
    failurePoint,
  });
  const processResult = runV45ControllerBytesForContract({
    packageRoot,
    invocationParent,
    controllerText,
    requestBytes: request,
  });
  assertControllerProcess(processResult);
  const response = inspectV45ControllerResponseForContract(
    processResult.stdout,
    {
      archiveId,
      lane,
      outcome,
      failurePoint,
    },
  );
  ensure(
    strictDescendant(invocationParent, response.temporary_root)
      && await pathIsAbsent(response.temporary_root),
    'controller root cleanup is invalid',
  );
  return response;
}

async function replayPrepared(packageRoot, archiveId, options, failurePoint) {
  ensure(
    typeof packageRoot === 'string' && path.isAbsolute(packageRoot),
    'package root is invalid',
  );
  const physicalPackageRoot = await realpath(packageRoot);
  ensure(physicalPackageRoot === packageRoot, 'package root is invalid');
  descriptorFor(archiveId);
  const { snapshotRoot } = closedOptions(options, physicalPackageRoot);
  const physicalSnapshotRoot = await realpath(snapshotRoot);
  ensure(physicalSnapshotRoot === snapshotRoot, 'replay options are invalid');
  ensure(
    failurePoint === null || FAILURE_POINTS.has(failurePoint),
    'fixed controller failure point is invalid',
  );

  attestV45CapturedRuntime(physicalPackageRoot);
  const predecessorSeals = await verifyV45PredecessorSeal(physicalPackageRoot);
  const authorities = await loadAuthorities(
    physicalPackageRoot,
    archiveId,
    physicalSnapshotRoot,
  );
  const invocationParent = await mkdtemp(path.join(
    CAPTURED_NORMAL_TEMP_ROOT,
    `ai-sdlc-v45-invocation-${archiveId}-`,
  ));
  ensure(
    strictDescendant(CAPTURED_NORMAL_TEMP_ROOT, invocationParent)
      && !contained(physicalPackageRoot, invocationParent),
    'invocation parent is invalid',
  );

  let result;
  try {
    const sequence = ['invocation_parent_created', 'lane_a_started'];
    const laneAOutcome = failurePoint === 'lane_a_tap'
      ? 'fixed_failure'
      : 'success';
    const laneA = await invokeController({
      packageRoot: physicalPackageRoot,
      invocationParent,
      controllerText: authorities.controllerText,
      archiveId,
      lane: 'lane_a',
      reporter: null,
      snapshot: null,
      failurePoint: failurePoint === 'lane_a_tap' ? failurePoint : null,
      outcome: laneAOutcome,
    });
    sequence.push('lane_a_returned', 'lane_a_root_absent');
    if (laneAOutcome === 'fixed_failure') {
      result = {
        archive_id: archiveId,
        outcome: 'fixed_failure',
        failure_point: failurePoint,
        runtime_version: CAPTURED_RUNTIME_VERSION,
        runtime_exec_path: CAPTURED_EXEC_PATH,
        sequence,
        lane_a: laneA,
        lane_b: null,
        predecessor_seals: predecessorSeals,
      };
    } else {
      sequence.push('lane_b_started');
      const laneBOutcome = failurePoint === null ? 'success' : 'fixed_failure';
      const laneB = await invokeController({
        packageRoot: physicalPackageRoot,
        invocationParent,
        controllerText: authorities.controllerText,
        archiveId,
        lane: 'lane_b',
        reporter: authorities.reporter,
        snapshot: authorities.snapshot,
        failurePoint,
        outcome: laneBOutcome,
      });
      sequence.push('lane_b_returned', 'lane_b_root_absent');
      result = {
        archive_id: archiveId,
        outcome: laneBOutcome,
        failure_point: failurePoint,
        runtime_version: CAPTURED_RUNTIME_VERSION,
        runtime_exec_path: CAPTURED_EXEC_PATH,
        sequence,
        lane_a: laneA,
        lane_b: laneB,
        predecessor_seals: predecessorSeals,
      };
    }
  } finally {
    await rm(invocationParent, { recursive: true, force: true });
  }
  ensure(await pathIsAbsent(invocationParent), 'invocation parent cleanup failed');
  result.sequence.push('invocation_parent_absent');
  result.invocation_parent = {
    temporary_root: invocationParent,
    root_absent_after_return: true,
  };
  result.controller_controls = {
    environment_keys: [...CONTROLLER_ENVIRONMENT_KEYS],
    request_max_bytes: 65_536,
    response_max_bytes: MAX_RESPONSE_BYTES,
    timeout_ms: CONTROLLER_TIMEOUT_MS,
    controller_source: { ...CONTROLLER_SOURCE_RECORD },
    reporter_source: { ...REPORTER_SOURCE_RECORD },
    snapshot: { ...snapshotRecord(archiveId) },
  };
  return result;
}

export async function replayVerifiedArchivedRedWithControllerIsolation(
  packageRoot,
  archiveId,
  options,
) {
  const result = await replayPrepared(
    packageRoot,
    archiveId,
    options,
    null,
  );
  ensure(result.outcome === 'success', 'controller replay failed');
  return result;
}

export async function exerciseV45FixedControllerFailureForContract(
  packageRoot,
  archiveId,
  failurePoint,
) {
  ensure(
    typeof failurePoint === 'string' && FAILURE_POINTS.has(failurePoint),
    'fixed controller failure point is invalid',
  );
  const result = await replayPrepared(
    packageRoot,
    archiveId,
    undefined,
    failurePoint,
  );
  ensure(
    result.outcome === 'fixed_failure',
    'fixed controller failure did not occur',
  );
  return result;
}

export async function replayAllVerifiedArchivedRedsWithControllerIsolation(
  packageRoot,
  options,
) {
  const results = [];
  for (const descriptor of ARCHIVED_RED_DESCRIPTORS) {
    results.push(await replayVerifiedArchivedRedWithControllerIsolation(
      packageRoot,
      descriptor.id,
      options,
    ));
  }
  return results;
}

export async function loadV45AuthoritiesForContract(
  packageRoot,
  archiveId,
  snapshotRoot = packageRoot,
) {
  return loadAuthorities(packageRoot, archiveId, snapshotRoot);
}
