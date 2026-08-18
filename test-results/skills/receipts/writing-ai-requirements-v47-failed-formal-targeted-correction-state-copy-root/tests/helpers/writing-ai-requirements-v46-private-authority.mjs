import { spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { constants as FS_CONSTANTS } from 'node:fs';
import {
  lstat,
  mkdir,
  mkdtemp,
  open,
  readdir,
  realpath,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { types } from 'node:util';

const REAL_SPAWN_SYNC = spawnSync;
export const CAPTURED_EXEC_PATH = process.execPath;
export const CAPTURED_RUNTIME_VERSION = process.versions.node;
export const CAPTURED_NORMAL_TEMP_ROOT = await realpath(os.tmpdir());

const V35_PASSING = Object.freeze([
  'v34 evaluator evidence and all ten frozen inputs remain byte-bound',
  'the unmodified current reviewed policy is a valid control',
  'stop with audited explicit forms generates safely',
  'run with audited explicit forms generates safely',
  'plan with audited explicit forms generates safely',
]);
export const ARCHIVED_RED_DESCRIPTORS = Object.freeze([
  Object.freeze({
    id: 'v35-production-red',
    manifest: Object.freeze({
      sha256:
        'sha256:6cef9d0e1698d9cde9d7f655c6d7fd9f393dfb59334933f8bbb18b1eb8ab6b70',
      byte_length: 5501,
    }),
    entrypoint:
      'tests/contracts/writing-ai-requirements-v35-production-red.test.mjs',
    file_count: 21,
    counts: Object.freeze({
      tests: 8,
      pass: 5,
      fail: 3,
      skipped: 0,
      todo: 0,
    }),
    passing_subtests: V35_PASSING,
    failing_subtests: Object.freeze([
      'stop without a complete explicit override is rejected',
      'run without a complete explicit override is rejected',
      'plan without a complete explicit override is rejected',
    ]),
  }),
  Object.freeze({
    id: 'v36-own-key-red',
    manifest: Object.freeze({
      sha256:
        'sha256:25a8f66ce22ce45af1afcc24d30b1b2ebb81ac8aff0e664b0fbb357f6f6a6fb1',
      byte_length: 2578,
    }),
    entrypoint:
      'tests/contracts/writing-ai-requirements-v36-own-key-policy.test.mjs',
    file_count: 6,
    counts: Object.freeze({
      tests: 10,
      pass: 1,
      fail: 9,
      skipped: 0,
      todo: 0,
    }),
    passing_subtests: Object.freeze([
      'the ordinary current policy remains a valid control',
    ]),
    failing_subtests: Object.freeze([
      'a non-enumerable unknown policy-root key is rejected',
      'a symbol policy-root key is rejected',
      'an accessor policy-root field is rejected without invocation',
      'a non-enumerable unknown override-map key is rejected',
      'a symbol override-map key is rejected',
      'an accessor reviewed-base override is rejected without invocation',
      'a non-enumerable unknown single-override key is rejected',
      'a symbol single-override key is rejected',
      'an accessor override field is rejected without invocation',
    ]),
  }),
  Object.freeze({
    id: 'v37-fixed-error-red',
    manifest: Object.freeze({
      sha256:
        'sha256:117da9463ced35228cac2b2449a875725f31885f4b5a359af934444e452dd5af',
      byte_length: 4257,
    }),
    entrypoint:
      'tests/contracts/writing-ai-requirements-v37-fixed-policy-errors.test.mjs',
    file_count: 7,
    counts: Object.freeze({
      tests: 20,
      pass: 1,
      fail: 19,
      skipped: 0,
      todo: 0,
    }),
    passing_subtests: Object.freeze([
      'the ordinary current policy remains a valid control',
    ]),
    failing_subtests: Object.freeze([
      'unknown non-enumerable map key is fixed and non-disclosing',
      'map symbol description is fixed and non-disclosing',
      'override map null uses the fixed ordinary-object error',
      'override map array uses the fixed ordinary-object error',
      'override map string primitive uses the fixed ordinary-object error',
      'override map number primitive uses the fixed ordinary-object error',
      'missing map key uses the fixed structural error',
      'extra hostile map key uses the fixed structural error',
      'override-map accessor fails without getter invocation',
      'single override null uses a fixed base-free error',
      'single override array uses a fixed base-free error',
      'single override missing key uses the fixed structural error',
      'single override extra hostile key uses the fixed structural error',
      'single-override accessor fails without getter invocation',
      'root extra hostile key uses the fixed structural error',
      'root missing key uses the fixed structural error',
      'root symbol description is fixed and non-disclosing',
      'root accessor fails without getter invocation',
      'null root uses the fixed ordinary-object error',
    ]),
  }),
]);

const REQUEST_PROTOCOL = 'ai-sdlc-v46-controller-request-v1';
const RESPONSE_PROTOCOL = 'ai-sdlc-v46-controller-response-v1';
const REQUEST_KEYS = [
  'protocol',
  'lane',
  'package_root',
  'archive_id',
  'expected_exec_path',
  'reporter',
  'snapshot',
  'failure_point',
  'authority_snapshot',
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
  'authority_execution',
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
const AUTHORITY_KEYS = [
  'root',
  'lane',
  'nonce',
  'graph_sha256',
  'manifest_sha256',
  'manifest_byte_length',
  'modules',
];
const AUTHORITY_EXECUTION_KEYS = [
  'mode',
  'root',
  'lane',
  'nonce',
  'graph_sha256',
  'manifest_sha256',
  'manifest_byte_length',
  'module_count',
  'modules',
  'imported_entrypoints',
];
const MODULE_KEYS = ['path', 'sha256', 'byte_length'];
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
      'AI_SDLC_V46_FIXED_LANE_A_TAP:selected lane A TAP child failure',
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
      'AI_SDLC_V46_FIXED_LANE_B_SEMANTIC:'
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
      'AI_SDLC_V46_FIXED_LANE_B_TAP:selected lane B TAP child failure',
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

export const V45_FINAL_SEAL_RECORD = Object.freeze({
  path: 'test-results/skills/writing-ai-requirements-v46-v45-final-seal.json',
  sha256:
    'sha256:5806c164e64f0b196eef1a9a978320e1a9cd5cfd4fffaf3bad8592d52edc664e',
  byte_length: 4486,
});

export const CONTROLLER_SOURCE_RECORD = Object.freeze({
  path: 'tests/helpers/writing-ai-requirements-v46-lane-controller.mjs',
  sha256:
    'sha256:71cc29583be46af55c61e5bcc95bfb886b89c0977606e73cbb0ef5fe3feb579e',
  byte_length: 27555,
});

export const REPORTER_SOURCE_RECORD = Object.freeze({
  path: 'tests/helpers/writing-ai-requirements-v46-semantic-reporter.mjs',
  sha256:
    'sha256:d0d4456139902ad294415565998c43d211d4c1e8bc542962488e40955b592817',
  byte_length: 4031,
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

export const AUTHORITY_MODULES = Object.freeze([
  Object.freeze({
    path:
      'tests/helpers/'
      + 'writing-ai-requirements-v39-sealed-child-environment.mjs',
    sha256:
      'sha256:c4852da42126703d5ce70d1e6fc64daf6315d1f2465b00d45f930180eaba40dd',
    byte_length: 27724,
  }),
  Object.freeze({
    path:
      'tests/helpers/writing-ai-requirements-v40-transcript-integrity.mjs',
    sha256:
      'sha256:132391eadf002052f3877a4785ff5d251fb74993e555ff6fe6f2ce6ef1017834',
    byte_length: 10209,
  }),
  Object.freeze({
    path:
      'tests/helpers/writing-ai-requirements-v41-portable-transcript.mjs',
    sha256:
      'sha256:42683d8fe4fc2de72b1beaa7d6e1418be13378bcea93b307ebfb292f776ee1c8',
    byte_length: 12702,
  }),
  Object.freeze({
    path:
      'tests/helpers/writing-ai-requirements-v42-node-transcript-family.mjs',
    sha256:
      'sha256:beadc192c770e232a267fc2945586a5386ea19acf788fea2d2935e06b35e0b6a',
    byte_length: 19398,
  }),
  Object.freeze({
    path: 'tests/helpers/writing-ai-requirements-v43-semantic-protocol.mjs',
    sha256:
      'sha256:07320badeb0169016f2ea533ac93b9248630ebb9edc2a9ac493dc170d995b092',
    byte_length: 25896,
  }),
  Object.freeze({
    path: 'tests/helpers/writing-ai-requirements-v44-copied-tree.mjs',
    sha256:
      'sha256:a98aedb74c22b6a9d9ac71492c57e8ac12ead29968bb163f5fedc1bed1a06afc',
    byte_length: 10133,
  }),
  Object.freeze({
    path:
      'tests/helpers/'
      + 'writing-ai-requirements-v44-isolated-semantic-protocol.mjs',
    sha256:
      'sha256:cd80d55959882d8a9534f5e223385ddc28d18d5518b6cdeb97dc038c631c9dcf',
    byte_length: 36377,
  }),
]);
export const AUTHORITY_GRAPH_SHA256 =
  'sha256:74f14109ae4655a1bd0af21d43e1c79abbe1a5308407ff67f25621bcbca792d9';
export const AUTHORITY_ENTRYPOINTS = Object.freeze([
  AUTHORITY_MODULES[0].path,
  AUTHORITY_MODULES[5].path,
  AUTHORITY_MODULES[6].path,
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
    && !types.isProxy(value)
    && !Array.isArray(value)
    && Object.getPrototypeOf(value) === Object.prototype;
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

export async function stableReadV46Record(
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

export function attestV46CapturedRuntime(cwd) {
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

export async function verifyV46PredecessorSeal(packageRoot) {
  const bytes = await stableReadV46Record(
    packageRoot,
    V45_FINAL_SEAL_RECORD,
    'v45 final seal',
  );
  const seal = JSON.parse(fatalText(bytes, 'v45 final seal'));
  ensure(
    seal.evidence_version === 46
      && seal.status === 'v45_final_seal_before_append_only_v46'
      && seal.selection?.unique_files === 19
      && Array.isArray(seal.files)
      && seal.files.length === 19
      && seal.authority === 'content_hash_and_length_only',
    'v45 final seal is invalid',
  );
  const paths = seal.files.map(({ path: recordPath }) => recordPath);
  ensure(
    new Set(paths).size === paths.length
      && JSON.stringify(paths) === JSON.stringify([...paths].sort()),
    'v45 final seal is invalid',
  );
  await Promise.all(seal.files.map((record) => (
    stableReadV46Record(packageRoot, record, record.path)
  )));
  return {
    v45: {
      files: seal.files.length,
      sha256: sha256(bytes),
      byte_length: bytes.length,
    },
  };
}

async function loadAuthorities(packageRoot, archiveId, snapshotRoot) {
  const [controllerBytes, reporterBytes, snapshotBytes] = await Promise.all([
    stableReadV46Record(
      packageRoot,
      CONTROLLER_SOURCE_RECORD,
      'controller source',
    ),
    stableReadV46Record(
      packageRoot,
      REPORTER_SOURCE_RECORD,
      'reporter source',
    ),
    stableReadV46Record(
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

async function loadDependencyBuffers(packageRoot) {
  const entries = [];
  for (const record of AUTHORITY_MODULES) {
    entries.push({
      record,
      bytes: await stableReadV46Record(
        packageRoot,
        record,
        `dependency ${record.path}`,
      ),
    });
  }
  return entries;
}

async function revalidateDependencySources(packageRoot) {
  for (const record of AUTHORITY_MODULES) {
    await stableReadV46Record(
      packageRoot,
      record,
      `dependency ${record.path}`,
    );
  }
}

async function materializeAuthority(invocationParent, lane, entries) {
  ensure(
    lane === 'lane_a' || lane === 'lane_b',
    'authority lane is invalid',
  );
  ensure(
    Array.isArray(entries)
      && entries.length === AUTHORITY_MODULES.length
      && entries.every(({ record, bytes }, index) => (
        record === AUTHORITY_MODULES[index]
          && Buffer.isBuffer(bytes)
          && bytes.length === record.byte_length
          && sha256(bytes) === record.sha256
      )),
    'authority buffers are invalid',
  );
  const nonce = randomBytes(16).toString('hex');
  const root = path.join(
    invocationParent,
    `ai-sdlc-v46-authority-${lane}-${nonce}`,
  );
  ensure(strictDescendant(invocationParent, root), 'authority root is invalid');
  await mkdir(root, { mode: 0o700 });
  let complete = false;
  try {
    for (const { record, bytes } of entries) {
      const target = path.join(root, ...record.path.split('/'));
      ensure(strictDescendant(root, target), 'authority path is invalid');
      await mkdir(path.dirname(target), { recursive: true, mode: 0o700 });
      await writeFile(target, bytes, { flag: 'wx', mode: 0o600 });
    }
    const manifest = {
      protocol: 'ai-sdlc-v46-authority-manifest-v1',
      lane,
      nonce,
      graph_sha256: AUTHORITY_GRAPH_SHA256,
      modules: AUTHORITY_MODULES.map((record) => ({ ...record })),
    };
    const manifestBytes = Buffer.from(`${JSON.stringify(manifest)}\n`);
    const manifestRecord = {
      path: 'authority-manifest.json',
      sha256: sha256(manifestBytes),
      byte_length: manifestBytes.length,
    };
    await writeFile(
      path.join(root, manifestRecord.path),
      manifestBytes,
      { flag: 'wx', mode: 0o600 },
    );
    for (const record of AUTHORITY_MODULES) {
      await stableReadV46Record(root, record, `authority ${record.path}`);
    }
    await stableReadV46Record(root, manifestRecord, 'authority manifest');
    const moduleIdentities = [];
    for (const record of AUTHORITY_MODULES) {
      const metadata = await stat(path.join(root, ...record.path.split('/')));
      moduleIdentities.push({
        path: record.path,
        dev: String(metadata.dev),
        ino: String(metadata.ino),
      });
    }
    complete = true;
    return {
      request: {
        root,
        lane,
        nonce,
        graph_sha256: AUTHORITY_GRAPH_SHA256,
        manifest_sha256: manifestRecord.sha256,
        manifest_byte_length: manifestRecord.byte_length,
        modules: AUTHORITY_MODULES.map((record) => ({ ...record })),
      },
      module_identities: moduleIdentities,
    };
  } finally {
    if (!complete) {
      await rm(root, { recursive: true, force: true });
    }
  }
}

async function removeAuthority(materialized) {
  await rm(materialized.request.root, { recursive: true, force: true });
  ensure(
    await pathIsAbsent(materialized.request.root),
    'authority root cleanup failed',
  );
  return {
    root: materialized.request.root,
    lane: materialized.request.lane,
    nonce: materialized.request.nonce,
    manifest_sha256: materialized.request.manifest_sha256,
    root_absent_after_return: true,
    module_identities: materialized.module_identities,
  };
}

export function buildV46ControllerRequestForContract({
  lane,
  packageRoot,
  archiveId,
  reporter,
  snapshot,
  failurePoint = null,
  authoritySnapshot,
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
    authority_snapshot: authoritySnapshot,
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

function validateAuthorityExecution(receipt, expected) {
  exactDataKeys(
    receipt,
    AUTHORITY_EXECUTION_KEYS,
    'authority execution',
  );
  ensure(
    isPlainData(expected)
      && receipt.mode === 'private_materialized_module_graph'
      && receipt.root === expected.root
      && receipt.lane === expected.lane
      && receipt.nonce === expected.nonce
      && receipt.graph_sha256 === expected.graph_sha256
      && receipt.manifest_sha256 === expected.manifest_sha256
      && receipt.manifest_byte_length === expected.manifest_byte_length
      && receipt.module_count === AUTHORITY_MODULES.length
      && JSON.stringify(receipt.modules)
        === JSON.stringify(AUTHORITY_MODULES)
      && JSON.stringify(receipt.imported_entrypoints)
        === JSON.stringify(AUTHORITY_ENTRYPOINTS),
    'authority execution is invalid',
  );
}

export function inspectV46ControllerResponseForContract(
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
  validateAuthorityExecution(
    response.authority_execution,
    expected.authoritySnapshot,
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

export function runV46ControllerBytesForContract({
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
  authoritySnapshot,
  failurePoint,
  outcome,
}) {
  const request = buildV46ControllerRequestForContract({
    lane,
    packageRoot,
    archiveId,
    reporter: lane === 'lane_a' ? null : reporter,
    snapshot: lane === 'lane_a' ? null : snapshot,
    failurePoint,
    authoritySnapshot,
  });
  const processResult = runV46ControllerBytesForContract({
    packageRoot,
    invocationParent,
    controllerText,
    requestBytes: request,
  });
  assertControllerProcess(processResult);
  const response = inspectV46ControllerResponseForContract(
    processResult.stdout,
    {
      archiveId,
      lane,
      outcome,
      failurePoint,
      authoritySnapshot,
    },
  );
  ensure(
    strictDescendant(invocationParent, response.temporary_root)
      && await pathIsAbsent(response.temporary_root),
    'controller root cleanup is invalid',
  );
  return response;
}

function closedContractHooks(value) {
  if (value === undefined) {
    return {
      afterLaneAStableRead: null,
      beforeLaneBNonce: null,
    };
  }
  exactDataKeys(value, [
    'afterLaneAStableRead',
    'beforeLaneBNonce',
  ], 'contract hooks');
  ensure(
    (value.afterLaneAStableRead === null
      || typeof value.afterLaneAStableRead === 'function')
      && (value.beforeLaneBNonce === null
        || typeof value.beforeLaneBNonce === 'function'),
    'contract hooks are invalid',
  );
  return value;
}

async function replayPrepared(
  packageRoot,
  archiveId,
  options,
  failurePoint,
  hooksValue,
) {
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
  const hooks = closedContractHooks(hooksValue);

  attestV46CapturedRuntime(physicalPackageRoot);
  const predecessorSeals = await verifyV46PredecessorSeal(physicalPackageRoot);
  const authorities = await loadAuthorities(
    physicalPackageRoot,
    archiveId,
    physicalSnapshotRoot,
  );
  const invocationParent = await mkdtemp(path.join(
    CAPTURED_NORMAL_TEMP_ROOT,
    `ai-sdlc-v46-invocation-${archiveId}-`,
  ));
  ensure(
    strictDescendant(CAPTURED_NORMAL_TEMP_ROOT, invocationParent)
      && !contained(physicalPackageRoot, invocationParent),
    'invocation parent is invalid',
  );

  let result;
  let laneAMaterialized;
  let laneACleanup;
  let laneBMaterialized;
  let laneBCleanup;
  try {
    const sequence = [
      'invocation_parent_created',
      'lane_a_dependencies_stable_read_started',
    ];
    const laneABuffers = await loadDependencyBuffers(physicalPackageRoot);
    sequence.push('lane_a_dependencies_stable_read_returned');
    if (hooks.afterLaneAStableRead !== null) {
      await hooks.afterLaneAStableRead({
        package_root: physicalPackageRoot,
        invocation_parent: invocationParent,
        lane: 'lane_a',
      });
      sequence.push('lane_a_gap_hook_returned');
    }
    await revalidateDependencySources(physicalPackageRoot);
    sequence.push('lane_a_dependencies_revalidated');
    laneAMaterialized = await materializeAuthority(
      invocationParent,
      'lane_a',
      laneABuffers,
    );
    sequence.push('lane_a_authority_materialized', 'lane_a_started');
    const laneAOutcome = failurePoint === 'lane_a_tap'
      ? 'fixed_failure'
      : 'success';
    let laneA;
    try {
      laneA = await invokeController({
        packageRoot: physicalPackageRoot,
        invocationParent,
        controllerText: authorities.controllerText,
        archiveId,
        lane: 'lane_a',
        reporter: null,
        snapshot: null,
        authoritySnapshot: laneAMaterialized.request,
        failurePoint: failurePoint === 'lane_a_tap' ? failurePoint : null,
        outcome: laneAOutcome,
      });
      sequence.push('lane_a_returned', 'lane_a_controller_root_absent');
    } finally {
      laneACleanup = await removeAuthority(laneAMaterialized);
      sequence.push('lane_a_authority_root_absent');
    }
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
        authority_snapshots: {
          lane_a: {
            execution: laneA.authority_execution,
            cleanup: laneACleanup,
          },
          lane_b: null,
        },
        pre_b_observation: null,
        predecessor_seals: predecessorSeals,
      };
    } else {
      ensure(
        await pathIsAbsent(laneAMaterialized.request.root),
        'lane A authority cleanup is invalid',
      );
      const entriesBeforeB = await readdir(invocationParent);
      ensure(
        !entriesBeforeB.some((entry) => (
          entry.startsWith('ai-sdlc-v46-authority-lane_b-')
        )),
        'lane B authority existed before nonce generation',
      );
      const preBObservation = {
        lane_a_authority_root: laneAMaterialized.request.root,
        lane_a_authority_absent: true,
        lane_b_authority_entries: [],
      };
      if (hooks.beforeLaneBNonce !== null) {
        await hooks.beforeLaneBNonce({
          invocation_parent: invocationParent,
          lane_a_cleanup: laneACleanup,
          entries: [...entriesBeforeB],
        });
      }
      sequence.push('pre_b_boundary_observed');
      const laneBBuffers = await loadDependencyBuffers(physicalPackageRoot);
      sequence.push('lane_b_dependencies_stable_read_returned');
      await revalidateDependencySources(physicalPackageRoot);
      sequence.push('lane_b_dependencies_revalidated');
      laneBMaterialized = await materializeAuthority(
        invocationParent,
        'lane_b',
        laneBBuffers,
      );
      ensure(
        laneBMaterialized.request.root !== laneAMaterialized.request.root
          && laneBMaterialized.request.nonce
            !== laneAMaterialized.request.nonce
          && laneBMaterialized.request.manifest_sha256
            !== laneAMaterialized.request.manifest_sha256
          && laneBMaterialized.module_identities.every((identity, index) => (
            identity.dev !== laneAMaterialized.module_identities[index].dev
              || identity.ino
                !== laneAMaterialized.module_identities[index].ino
          )),
        'lane authorities are not independent',
      );
      sequence.push('lane_b_authority_materialized', 'lane_b_started');
      const laneBOutcome = failurePoint === null ? 'success' : 'fixed_failure';
      let laneB;
      try {
        laneB = await invokeController({
          packageRoot: physicalPackageRoot,
          invocationParent,
          controllerText: authorities.controllerText,
          archiveId,
          lane: 'lane_b',
          reporter: authorities.reporter,
          snapshot: authorities.snapshot,
          authoritySnapshot: laneBMaterialized.request,
          failurePoint,
          outcome: laneBOutcome,
        });
        sequence.push('lane_b_returned', 'lane_b_controller_root_absent');
      } finally {
        laneBCleanup = await removeAuthority(laneBMaterialized);
        sequence.push('lane_b_authority_root_absent');
      }
      result = {
        archive_id: archiveId,
        outcome: laneBOutcome,
        failure_point: failurePoint,
        runtime_version: CAPTURED_RUNTIME_VERSION,
        runtime_exec_path: CAPTURED_EXEC_PATH,
        sequence,
        lane_a: laneA,
        lane_b: laneB,
        authority_snapshots: {
          lane_a: {
            execution: laneA.authority_execution,
            cleanup: laneACleanup,
          },
          lane_b: {
            execution: laneB.authority_execution,
            cleanup: laneBCleanup,
          },
        },
        pre_b_observation: preBObservation,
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

export async function replayVerifiedArchivedRedWithPrivateAuthority(
  packageRoot,
  archiveId,
  options,
) {
  const result = await replayPrepared(
    packageRoot,
    archiveId,
    options,
    null,
    undefined,
  );
  ensure(result.outcome === 'success', 'controller replay failed');
  return result;
}

export async function exerciseV46FixedControllerFailureForContract(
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
    undefined,
  );
  ensure(
    result.outcome === 'fixed_failure',
    'fixed controller failure did not occur',
  );
  return result;
}

export async function replayAllVerifiedArchivedRedsWithPrivateAuthority(
  packageRoot,
  options,
) {
  const results = [];
  for (const descriptor of ARCHIVED_RED_DESCRIPTORS) {
    results.push(await replayVerifiedArchivedRedWithPrivateAuthority(
      packageRoot,
      descriptor.id,
      options,
    ));
  }
  return results;
}

export async function replayVerifiedArchivedRedWithPrivateAuthorityForContract(
  packageRoot,
  archiveId,
  hooks,
  options,
) {
  const result = await replayPrepared(
    packageRoot,
    archiveId,
    options,
    null,
    hooks,
  );
  ensure(result.outcome === 'success', 'controller replay failed');
  return result;
}

export async function loadV46AuthoritiesForContract(
  packageRoot,
  archiveId,
  snapshotRoot = packageRoot,
) {
  return loadAuthorities(packageRoot, archiveId, snapshotRoot);
}

export async function createV46AuthorityForContract(
  packageRoot,
  invocationParent,
  lane,
) {
  const entries = await loadDependencyBuffers(packageRoot);
  await revalidateDependencySources(packageRoot);
  return materializeAuthority(invocationParent, lane, entries);
}

export async function removeV46AuthorityForContract(materialized) {
  return removeAuthority(materialized);
}
