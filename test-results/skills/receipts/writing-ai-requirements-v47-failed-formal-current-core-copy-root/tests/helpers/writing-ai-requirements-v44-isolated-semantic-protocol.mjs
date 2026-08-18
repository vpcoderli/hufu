import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { constants as FS_CONSTANTS } from 'node:fs';
import {
  lstat,
  mkdtemp,
  open,
  realpath,
  rm,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { types } from 'node:util';

import {
  ARCHIVED_RED_DESCRIPTORS,
  pathIsAbsent,
  replayVerifiedArchivedRed,
} from './writing-ai-requirements-v39-sealed-child-environment.mjs';
import {
  verifyV43PredecessorSeals,
} from './writing-ai-requirements-v43-semantic-protocol.mjs';
import {
  verifyV44CopiedTreeSync,
} from './writing-ai-requirements-v44-copied-tree.mjs';

const REAL_SPAWN_SYNC = spawnSync;
const DIGEST_PATTERN = /^sha256:[0-9a-f]{64}$/;
const SPAWN_TIMEOUT_MS = 10_000;
const SPAWN_MAX_BUFFER = 3 * 1024 * 1024;
const OPTIONS_ERROR = 'replay options are invalid';
const FIXED_LANE_FAILURE_POINTS = new Set([
  'lane_a_tap',
  'lane_b_semantic',
  'lane_b_tap',
]);
const SEMVER_PATTERN =
  /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/;
let invocationQueue = Promise.resolve();

export const CAPTURED_RUNTIME_VERSION = process.versions.node;
export const CAPTURED_EXEC_PATH = process.execPath;

export const V43_FINAL_SEAL_RECORD = Object.freeze({
  path: 'test-results/skills/writing-ai-requirements-v44-v43-final-seal.json',
  sha256:
    'sha256:9d817f5c4d01fe0b3d004bd1c5d770f804ec74cc37c321aaba9ecf7fc777684e',
  byte_length: 5199,
});

export const LIFECYCLE_EVENT_TYPES = Object.freeze([
  'test:enqueue',
  'test:dequeue',
  'test:start',
  'test:plan',
  'test:complete',
  'test:summary',
]);

export const SEMANTIC_REPORTER_SOURCE = [
  'const LIFECYCLE_EVENT_TYPES = new Set([',
  "  'test:enqueue',",
  "  'test:dequeue',",
  "  'test:start',",
  "  'test:plan',",
  "  'test:complete',",
  "  'test:summary',",
  ']);',
  'const SUMMARY_DIAGNOSTIC =',
  "  /^(?:tests|suites|pass|fail|cancelled|skipped|todo) [0-9]+$/;",
  'const DURATION_DIAGNOSTIC =',
  "  /^duration_ms [0-9]+(?:\\.[0-9]+)?$/;",
  'export default async function* semanticReporter(events) {',
  '  for await (const event of events) {',
  "    if (event.type === 'test:pass' || event.type === 'test:fail') {",
  '      const failure = event.data.details?.error;',
  '      const cause = failure?.cause;',
  "      const failed = event.type === 'test:fail';",
  '      yield JSON.stringify({',
  '        type: event.type,',
  '        name: event.data.name,',
  '        skip: Boolean(event.data.skip),',
  '        todo: Boolean(event.data.todo),',
  '        failure_type: failed ? failure?.failureType ?? null : null,',
  '        error_code: failed',
  '          ? cause?.code ?? failure?.code ?? null',
  '          : null,',
  '        error_name: failed',
  '          ? cause?.name ?? failure?.name ?? null',
  '          : null,',
  "      }) + '\\n';",
  "    } else if (event.type === 'test:stdout' || event.type === 'test:stderr') {",
  '      yield JSON.stringify({',
  '        type: event.type,',
  '        message: String(event.data.message),',
  "      }) + '\\n';",
  "    } else if (event.type === 'test:diagnostic') {",
  '      const message = String(event.data.message);',
  '      if (!SUMMARY_DIAGNOSTIC.test(message)',
  '          && !DURATION_DIAGNOSTIC.test(message)) {',
  '        yield JSON.stringify({',
  '          type: event.type,',
  '          message,',
  "        }) + '\\n';",
  '      }',
  '    } else if (!LIFECYCLE_EVENT_TYPES.has(event.type)) {',
  '      yield JSON.stringify({',
  "        type: 'test:unsupported',",
  '        event_type: String(event.type),',
  "      }) + '\\n';",
  '    }',
  '  }',
  '}',
  '',
].join('\n');

export const SEMANTIC_REPORTER_DATA_URL =
  `data:text/javascript;charset=utf-8,${
    encodeURIComponent(SEMANTIC_REPORTER_SOURCE)
  }`;

export const SEMANTIC_REPORTER_RECORD = Object.freeze({
  source_sha256:
    'sha256:43ff613f525e1d4414f7f8dbca9a1a2318b2fe647c3dae326c28e60b40acd6db',
  source_byte_length: 1729,
  data_url_sha256:
    'sha256:3d15cf13f7dbe30723a862f5dcc5a4de2fa70cd9406402df6b01ae634a480e30',
  data_url_byte_length: 2998,
});

export const SEMANTIC_SNAPSHOT_RECORDS = Object.freeze([
  Object.freeze({
    archive_id: 'v35-production-red',
    path:
      'test-results/skills/snapshots/'
      + 'writing-ai-requirements-v44-v35-semantic.jsonl',
    sha256:
      'sha256:26a90cc5bd62bad2b9649ce17b5e660607e8541995a2b02b5efecae09ac8b8ea',
    byte_length: 1439,
    tests: 8,
    pass: 5,
    fail: 3,
    skipped: 0,
    todo: 0,
    stdout_events: 0,
    stderr_events: 0,
    user_diagnostic_events: 0,
    unsupported_events: 0,
  }),
  Object.freeze({
    archive_id: 'v36-own-key-red',
    path:
      'test-results/skills/snapshots/'
      + 'writing-ai-requirements-v44-v36-semantic.jsonl',
    sha256:
      'sha256:6a8f6f16645e80ea4460142b451e70d0ae86e02433ab11989ad40209d2d35ead',
    byte_length: 1961,
    tests: 10,
    pass: 1,
    fail: 9,
    skipped: 0,
    todo: 0,
    stdout_events: 0,
    stderr_events: 0,
    user_diagnostic_events: 0,
    unsupported_events: 0,
  }),
  Object.freeze({
    archive_id: 'v37-fixed-error-red',
    path:
      'test-results/skills/snapshots/'
      + 'writing-ai-requirements-v44-v37-semantic.jsonl',
    sha256:
      'sha256:40ac6dbcf4a1085484a31e6e1b0b21641f7a66682100043f62004d1caacb39d7',
    byte_length: 4020,
    tests: 20,
    pass: 1,
    fail: 19,
    skipped: 0,
    todo: 0,
    stdout_events: 0,
    stderr_events: 0,
    user_diagnostic_events: 0,
    unsupported_events: 0,
  }),
]);

function ensure(condition, message) {
  if (!condition) throw new Error(message);
}

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function canonicalRelativePath(value, label = 'path') {
  ensure(typeof value === 'string' && value.length > 0, `${label} is invalid`);
  ensure(
    !value.includes('\\') && !path.posix.isAbsolute(value),
    `${label} is invalid`,
  );
  const segments = value.split('/');
  ensure(
    segments.every(
      (segment) => segment.length > 0 && segment !== '.' && segment !== '..',
    ),
    `${label} is invalid`,
  );
  ensure(path.posix.normalize(value) === value, `${label} is invalid`);
  return value;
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

function sameStableMetadata(left, right) {
  return left.dev === right.dev
    && left.ino === right.ino
    && left.size === right.size
    && Math.abs(left.mtimeMs - right.mtimeMs) <= 0.001;
}

async function stableReadBelow(root, record, label = record.path) {
  canonicalRelativePath(record.path, label);
  ensure(DIGEST_PATTERN.test(record.sha256), `${label} identity is invalid`);
  ensure(
    Number.isSafeInteger(record.byte_length) && record.byte_length >= 0,
    `${label} identity is invalid`,
  );
  ensure(
    typeof root === 'string' && path.isAbsolute(root),
    `${label} root is invalid`,
  );
  ensure(
    Number.isInteger(FS_CONSTANTS.O_NOFOLLOW),
    `${label} identity is invalid`,
  );
  const rootMetadata = await lstat(root);
  ensure(
    rootMetadata.isDirectory() && !rootMetadata.isSymbolicLink(),
    `${label} root is invalid`,
  );
  const rootReal = await realpath(root);
  const target = path.resolve(rootReal, ...record.path.split('/'));
  ensure(contained(rootReal, target), `${label} identity is invalid`);
  const parent = path.dirname(target);
  const parentReal = await realpath(parent);
  ensure(
    parentReal === parent && contained(rootReal, parentReal),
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
      sameStableMetadata(before, opened),
      `${label} identity is invalid`,
    );
    const bytes = await handle.readFile();
    const afterRead = await handle.stat();
    const finalPath = await lstat(target);
    ensure(
      sameStableMetadata(opened, afterRead)
        && sameStableMetadata(afterRead, finalPath)
        && await realpath(parent) === parentReal,
      `${label} identity is invalid`,
    );
    ensure(
      bytes.length === record.byte_length && sha256(bytes) === record.sha256,
      `${label} identity is invalid`,
    );
    await handle.close();
    handle = undefined;
    return bytes;
  } finally {
    await handle?.close().catch(() => {});
  }
}

export function strictNodeSemVer(version) {
  ensure(typeof version === 'string', 'Node version is invalid');
  const match = SEMVER_PATTERN.exec(version);
  ensure(match !== null, 'Node version is invalid');
  const [, majorText, minorText, patchText, prerelease, build] = match;
  if (prerelease !== undefined) {
    for (const identifier of prerelease.split('.')) {
      ensure(
        !/^[0-9]+$/.test(identifier)
          || /^(?:0|[1-9][0-9]*)$/.test(identifier),
        'Node version is invalid',
      );
    }
  }
  const major = Number(majorText);
  const minor = Number(minorText);
  const patch = Number(patchText);
  ensure(
    [major, minor, patch].every(Number.isSafeInteger) && major >= 20,
    'Node version is invalid',
  );
  return {
    version,
    major,
    minor,
    patch,
    prerelease: prerelease ?? null,
    build: build ?? null,
  };
}

strictNodeSemVer(CAPTURED_RUNTIME_VERSION);
ensure(path.isAbsolute(CAPTURED_EXEC_PATH), 'captured Node executable is invalid');
ensure(
  Buffer.byteLength(SEMANTIC_REPORTER_SOURCE)
    === SEMANTIC_REPORTER_RECORD.source_byte_length
    && sha256(SEMANTIC_REPORTER_SOURCE)
      === SEMANTIC_REPORTER_RECORD.source_sha256,
  'semantic reporter source identity mismatch',
);
ensure(
  Buffer.byteLength(SEMANTIC_REPORTER_DATA_URL)
    === SEMANTIC_REPORTER_RECORD.data_url_byte_length
    && sha256(SEMANTIC_REPORTER_DATA_URL)
      === SEMANTIC_REPORTER_RECORD.data_url_sha256,
  'semantic reporter data URL identity mismatch',
);

function sealedEnvironment(cwd) {
  ensure(
    typeof cwd === 'string' && path.isAbsolute(cwd),
    'runtime attestation failed',
  );
  return {
    PATH: path.dirname(CAPTURED_EXEC_PATH),
    LANG: 'C',
    LC_ALL: 'C',
    TZ: 'UTC',
    PWD: cwd,
  };
}

function assertCurrentRuntimeIdentity() {
  ensure(
    process.versions.node === CAPTURED_RUNTIME_VERSION
      && process.execPath === CAPTURED_EXEC_PATH,
    'runtime attestation failed',
  );
}

export function attestCapturedRuntime(cwd) {
  assertCurrentRuntimeIdentity();
  const environment = sealedEnvironment(cwd);
  let result;
  try {
    result = REAL_SPAWN_SYNC(
      CAPTURED_EXEC_PATH,
      ['--version'],
      {
        cwd,
        encoding: 'utf8',
        env: environment,
        timeout: SPAWN_TIMEOUT_MS,
        maxBuffer: SPAWN_MAX_BUFFER,
        windowsHide: true,
      },
    );
  } catch {
    throw new Error('runtime attestation failed');
  }
  ensure(
    result !== null && typeof result === 'object' && !types.isProxy(result),
    'runtime attestation failed',
  );
  ensure(result.error === undefined, 'runtime attestation failed');
  ensure(result.signal === null, 'runtime attestation failed');
  ensure(result.status === 0, 'runtime attestation failed');
  ensure(result.stderr === '', 'runtime attestation failed');
  ensure(
    result.stdout === `v${CAPTURED_RUNTIME_VERSION}\n`,
    'runtime attestation failed',
  );
  strictNodeSemVer(result.stdout.slice(1, -1));
  assertCurrentRuntimeIdentity();
  return {
    runtime_version: CAPTURED_RUNTIME_VERSION,
    exec_path: CAPTURED_EXEC_PATH,
    command: [CAPTURED_EXEC_PATH, '--version'],
    environment_keys: Object.keys(environment),
    timeout_ms: SPAWN_TIMEOUT_MS,
    max_buffer: SPAWN_MAX_BUFFER,
  };
}

function descriptorFor(archiveId) {
  const descriptor = ARCHIVED_RED_DESCRIPTORS.find(
    ({ id }) => id === archiveId,
  );
  ensure(descriptor !== undefined, `unknown archive id: ${archiveId}`);
  return descriptor;
}

function recordFor(archiveId) {
  const record = SEMANTIC_SNAPSHOT_RECORDS.find(
    ({ archive_id: id }) => id === archiveId,
  );
  ensure(record !== undefined, `unknown semantic archive: ${archiveId}`);
  return record;
}

function exactKeys(actual, expected) {
  return actual.length === expected.length
    && actual.every((key, index) => key === expected[index]);
}

function protocolError() {
  throw new Error('semantic protocol is invalid');
}

export function inspectV44SemanticProtocol(bytes, archiveId) {
  try {
    ensure(Buffer.isBuffer(bytes), 'semantic protocol is invalid');
    const descriptor = descriptorFor(archiveId);
    const text = bytes.toString('utf8');
    ensure(
      Buffer.from(text, 'utf8').equals(bytes),
      'semantic protocol is invalid',
    );
    ensure(
      text.endsWith('\n') && !text.includes('\r') && !text.includes('\0'),
      'semantic protocol is invalid',
    );
    const lines = text.slice(0, -1).split('\n');
    const passing = [];
    const failing = [];
    let skipped = 0;
    let todo = 0;
    let stdoutEvents = 0;
    let stderrEvents = 0;
    let userDiagnosticEvents = 0;
    let unsupportedEvents = 0;
    for (const line of lines) {
      const event = JSON.parse(line);
      ensure(
        event !== null
          && typeof event === 'object'
          && !Array.isArray(event)
          && Object.getPrototypeOf(event) === Object.prototype,
        'semantic protocol is invalid',
      );
      const keys = Object.keys(event);
      if (event.type === 'test:pass' || event.type === 'test:fail') {
        ensure(
          exactKeys(keys, [
            'type',
            'name',
            'skip',
            'todo',
            'failure_type',
            'error_code',
            'error_name',
          ])
            && typeof event.name === 'string'
            && typeof event.skip === 'boolean'
            && typeof event.todo === 'boolean',
          'semantic protocol is invalid',
        );
        ensure(line === JSON.stringify(event), 'semantic protocol is invalid');
        if (event.type === 'test:pass') {
          ensure(
            event.failure_type === null
              && event.error_code === null
              && event.error_name === null,
            'semantic protocol is invalid',
          );
          passing.push(event.name);
        } else {
          ensure(
            event.failure_type === 'testCodeFailure'
              && event.error_code === 'ERR_ASSERTION'
              && event.error_name === 'AssertionError',
            'semantic protocol is invalid',
          );
          failing.push(event.name);
        }
        if (event.skip) skipped += 1;
        if (event.todo) todo += 1;
      } else if (
        event.type === 'test:stdout'
        || event.type === 'test:stderr'
        || event.type === 'test:diagnostic'
      ) {
        ensure(
          exactKeys(keys, ['type', 'message'])
            && typeof event.message === 'string'
            && line === JSON.stringify(event),
          'semantic protocol is invalid',
        );
        if (event.type === 'test:stdout') stdoutEvents += 1;
        else if (event.type === 'test:stderr') stderrEvents += 1;
        else userDiagnosticEvents += 1;
      } else if (event.type === 'test:unsupported') {
        ensure(
          exactKeys(keys, ['type', 'event_type'])
            && typeof event.event_type === 'string'
            && line === JSON.stringify(event),
          'semantic protocol is invalid',
        );
        unsupportedEvents += 1;
      } else {
        protocolError();
      }
    }
    ensure(
      JSON.stringify(passing)
        === JSON.stringify(descriptor.passing_subtests)
        && JSON.stringify(failing)
          === JSON.stringify(descriptor.failing_subtests),
      'semantic protocol is invalid',
    );
    const summary = {
      tests: passing.length + failing.length,
      pass: passing.length,
      fail: failing.length,
      skipped,
      todo,
      stdout_events: stdoutEvents,
      stderr_events: stderrEvents,
      user_diagnostic_events: userDiagnosticEvents,
      unsupported_events: unsupportedEvents,
      byte_length: bytes.length,
      sha256: sha256(bytes),
    };
    const record = recordFor(archiveId);
    for (const field of [
      'tests',
      'pass',
      'fail',
      'skipped',
      'todo',
      'stdout_events',
      'stderr_events',
      'user_diagnostic_events',
      'unsupported_events',
    ]) {
      ensure(summary[field] === record[field], 'semantic protocol is invalid');
    }
    return summary;
  } catch {
    protocolError();
  }
}

export async function loadSealedV44SemanticSnapshot(
  snapshotRoot,
  archiveId,
) {
  const record = recordFor(archiveId);
  let bytes;
  try {
    bytes = await stableReadBelow(
      snapshotRoot,
      record,
      `${archiveId} semantic snapshot`,
    );
  } catch {
    throw new Error('semantic snapshot identity is invalid');
  }
  const summary = inspectV44SemanticProtocol(bytes, archiveId);
  ensure(
    summary.byte_length === record.byte_length
      && summary.sha256 === record.sha256,
    'semantic snapshot identity is invalid',
  );
  return { record, bytes, summary };
}

export async function verifyV44PredecessorSeals(packageRoot) {
  const sealBytes = await stableReadBelow(
    packageRoot,
    V43_FINAL_SEAL_RECORD,
    'v43 final seal',
  );
  const seal = JSON.parse(sealBytes.toString('utf8'));
  ensure(seal.evidence_version === 44, 'v43 final seal is invalid');
  ensure(
    seal.status === 'v43_final_seal_before_append_only_v44',
    'v43 final seal is invalid',
  );
  ensure(
    seal.selection?.unique_files === 18
      && Array.isArray(seal.files)
      && seal.files.length === 18,
    'v43 final seal is invalid',
  );
  const paths = seal.files.map(({ path: filePath }) => filePath);
  ensure(
    new Set(paths).size === paths.length
      && JSON.stringify(paths) === JSON.stringify([...paths].sort()),
    'v43 final seal is invalid',
  );
  await Promise.all(
    seal.files.map((record) => stableReadBelow(
      packageRoot,
      record,
      record.path,
    )),
  );
  const predecessors = await verifyV43PredecessorSeals(packageRoot);
  for (const version of ['v42', 'v41', 'v40', 'v39', 'v38', 'v37']) {
    ensure(
      seal.predecessor_chain?.[`${version}_final_seal_sha256`]
        === predecessors[version].sha256,
      `v43 final seal ${version} link is invalid`,
    );
  }
  return {
    v43: {
      files: seal.files.length,
      sha256: sha256(sealBytes),
    },
    ...predecessors,
  };
}

function invalidOptions() {
  throw new Error(OPTIONS_ERROR);
}

function closedReplayOptions(value, packageRoot) {
  if (value === undefined) return { snapshotRoot: packageRoot };
  if (types.isProxy(value)) invalidOptions();
  try {
    if (
      value === null
      || typeof value !== 'object'
      || Array.isArray(value)
      || Object.getPrototypeOf(value) !== Object.prototype
    ) {
      invalidOptions();
    }
    const keys = Reflect.ownKeys(value);
    if (keys.length === 0) return { snapshotRoot: packageRoot };
    if (
      keys.length !== 1
      || keys[0] !== 'snapshotRoot'
      || typeof keys[0] !== 'string'
    ) {
      invalidOptions();
    }
    const descriptors = Object.getOwnPropertyDescriptors(value);
    const descriptor = descriptors.snapshotRoot;
    if (
      descriptor === undefined
      || !Object.hasOwn(descriptor, 'value')
      || descriptor.enumerable !== true
      || typeof descriptor.value !== 'string'
      || !path.isAbsolute(descriptor.value)
    ) {
      invalidOptions();
    }
    return { snapshotRoot: descriptor.value };
  } catch {
    invalidOptions();
  }
}

function safeDataObject(value, expectedKeys, label) {
  ensure(
    value !== null
      && typeof value === 'object'
      && !types.isProxy(value)
      && !Array.isArray(value)
      && Object.getPrototypeOf(value) === Object.prototype,
    `${label} is invalid`,
  );
  let keys;
  let descriptors;
  try {
    keys = Reflect.ownKeys(value);
    descriptors = Object.getOwnPropertyDescriptors(value);
  } catch {
    throw new Error(`${label} is invalid`);
  }
  ensure(
    keys.length === expectedKeys.length
      && keys.every(
        (key) => typeof key === 'string' && expectedKeys.includes(key),
      ),
    `${label} is invalid`,
  );
  const result = {};
  for (const key of expectedKeys) {
    const descriptor = descriptors[key];
    ensure(
      descriptor !== undefined
        && Object.hasOwn(descriptor, 'value')
        && descriptor.enumerable === true,
      `${label} is invalid`,
    );
    result[key] = descriptor.value;
  }
  return result;
}

function safeArgs(args, expected) {
  ensure(
    Array.isArray(args) && !types.isProxy(args),
    'child arguments are invalid',
  );
  const descriptors = Object.getOwnPropertyDescriptors(args);
  ensure(
    descriptors.length?.value === expected.length,
    'child arguments are invalid',
  );
  for (let index = 0; index < expected.length; index += 1) {
    ensure(
      descriptors[index] !== undefined
        && Object.hasOwn(descriptors[index], 'value')
        && descriptors[index].value === expected[index],
      'child arguments are invalid',
    );
  }
}

function assertChildOptions(options, cwd) {
  const values = safeDataObject(
    options,
    ['cwd', 'encoding', 'env', 'timeout', 'maxBuffer', 'windowsHide'],
    'child options',
  );
  ensure(values.cwd === cwd, 'child options are invalid');
  ensure(values.encoding === 'utf8', 'child options are invalid');
  ensure(values.timeout === SPAWN_TIMEOUT_MS, 'child options are invalid');
  ensure(values.maxBuffer === SPAWN_MAX_BUFFER, 'child options are invalid');
  ensure(values.windowsHide === true, 'child options are invalid');
  const environment = safeDataObject(
    values.env,
    ['PATH', 'LANG', 'LC_ALL', 'TZ', 'PWD'],
    'child environment',
  );
  ensure(
    JSON.stringify(Object.keys(environment))
      === JSON.stringify(['PATH', 'LANG', 'LC_ALL', 'TZ', 'PWD']),
    'child environment is invalid',
  );
  ensure(
    environment.PATH === path.dirname(CAPTURED_EXEC_PATH)
      && environment.LANG === 'C'
      && environment.LC_ALL === 'C'
      && environment.TZ === 'UTC'
      && environment.PWD === cwd,
    'child environment is invalid',
  );
}

function validateV39Invocation(executable, args, options, descriptor) {
  ensure(
    executable === CAPTURED_EXEC_PATH,
    'v39 child executable is invalid',
  );
  safeArgs(args, [
    '--test',
    '--test-reporter=tap',
    descriptor.entrypoint,
  ]);
  const cwdDescriptor = Object.getOwnPropertyDescriptor(options, 'cwd');
  ensure(
    cwdDescriptor !== undefined
      && Object.hasOwn(cwdDescriptor, 'value')
      && typeof cwdDescriptor.value === 'string'
      && path.isAbsolute(cwdDescriptor.value),
    'child options are invalid',
  );
  assertChildOptions(options, cwdDescriptor.value);
  return cwdDescriptor.value;
}

function safeChildResult(result, label) {
  ensure(
    result !== null
      && typeof result === 'object'
      && !types.isProxy(result)
      && !Array.isArray(result),
    `${label} child result is invalid`,
  );
  ensure(result.error === undefined, `${label} child spawn failed`);
  ensure(result.signal === null, `${label} child terminated by signal`);
  ensure(result.status === 1, `${label} child exit status is invalid`);
  ensure(result.stderr === '', `${label} child wrote stderr`);
  ensure(typeof result.stdout === 'string', `${label} child stdout is invalid`);
  return result;
}

function assertSemanticChild(result, sealed) {
  safeChildResult(result, 'semantic');
  const bytes = Buffer.from(result.stdout, 'utf8');
  const summary = inspectV44SemanticProtocol(
    bytes,
    sealed.record.archive_id,
  );
  ensure(
    bytes.length === sealed.record.byte_length
      && sha256(bytes) === sealed.record.sha256
      && bytes.equals(sealed.bytes),
    'semantic protocol identity is invalid',
  );
  return {
    snapshot_path: sealed.record.path,
    ...summary,
  };
}

function recordFixedLaneRoot(trace, lane, temporaryRoot) {
  if (trace === undefined) return;
  ensure(path.isAbsolute(temporaryRoot), 'fixed lane root is invalid');
  ensure(
    !trace.lane_roots.some((record) => record.lane === lane),
    'fixed lane root was observed twice',
  );
  trace.lane_roots.push({
    lane,
    temporary_root: temporaryRoot,
  });
}

function convertedRealChildResult(result, changes) {
  ensure(
    result !== null && typeof result === 'object' && !types.isProxy(result),
    'fixed real child result is invalid',
  );
  return {
    ...result,
    ...changes,
  };
}

async function replayInsideInvocationParent(
  packageRoot,
  archiveId,
  attestation,
  descriptor,
  sealed,
  fixedFailurePoint,
  trace,
) {
  const sequence = ['lane_a_started'];
  assertCurrentRuntimeIdentity();
  const laneA = await replayVerifiedArchivedRed(
    packageRoot,
    archiveId,
    fixedFailurePoint === 'lane_a_tap'
      ? {
        spawnImpl(executable, args, spawnOptions) {
          const copiedRoot = validateV39Invocation(
            executable,
            args,
            spawnOptions,
            descriptor,
          );
          recordFixedLaneRoot(trace, 'lane_a', copiedRoot);
          const tapResult = REAL_SPAWN_SYNC(
            CAPTURED_EXEC_PATH,
            args,
            spawnOptions,
          );
          trace.real_child_returned = true;
          return convertedRealChildResult(tapResult, { status: 0 });
        },
      }
      : undefined,
  );
  recordFixedLaneRoot(trace, 'lane_a', laneA.temporaryRoot);
  sequence.push('lane_a_returned');
  const laneARootAbsent = await pathIsAbsent(laneA.temporaryRoot);
  ensure(laneARootAbsent, 'lane A replay root cleanup failed');
  sequence.push('lane_a_root_absent');
  assertCurrentRuntimeIdentity();

  let laneBRoot;
  let laneB;
  let semanticProtocol;
  let semanticChildCalls = 0;
  let laneBTapChildCalls = 0;
  const treeVerifications = [];
  sequence.push('lane_b_started');
  try {
    laneB = await replayVerifiedArchivedRed(
      packageRoot,
      archiveId,
      {
        spawnImpl(executable, args, spawnOptions) {
          assertCurrentRuntimeIdentity();
          const copiedRoot = validateV39Invocation(
            executable,
            args,
            spawnOptions,
            descriptor,
          );
          ensure(laneBRoot === undefined, 'lane B child call count is invalid');
          laneBRoot = copiedRoot;
          recordFixedLaneRoot(trace, 'lane_b', copiedRoot);
          ensure(laneARootAbsent, 'lane B started before lane A cleanup');
          treeVerifications.push({
            phase: 'before_semantic_child',
            ...verifyV44CopiedTreeSync(
              packageRoot,
              archiveId,
              copiedRoot,
            ),
          });

          const semanticArgs = [
            '--test',
            `--test-reporter=${SEMANTIC_REPORTER_DATA_URL}`,
            descriptor.entrypoint,
          ];
          safeArgs(semanticArgs, semanticArgs);
          assertChildOptions(spawnOptions, copiedRoot);
          semanticChildCalls += 1;
          ensure(
            semanticChildCalls === 1,
            'semantic child call count is invalid',
          );
          let semanticResult = REAL_SPAWN_SYNC(
            CAPTURED_EXEC_PATH,
            semanticArgs,
            spawnOptions,
          );
          if (fixedFailurePoint === 'lane_b_semantic') {
            trace.real_child_returned = true;
            semanticResult = convertedRealChildResult(
              semanticResult,
              { stderr: 'v44 fixed lane B semantic failure' },
            );
          }
          semanticProtocol = assertSemanticChild(semanticResult, sealed);
          treeVerifications.push({
            phase: 'after_semantic_child',
            ...verifyV44CopiedTreeSync(
              packageRoot,
              archiveId,
              copiedRoot,
            ),
          });

          laneBTapChildCalls += 1;
          ensure(
            laneBTapChildCalls === 1,
            'lane B TAP child call count is invalid',
          );
          let tapResult = REAL_SPAWN_SYNC(
            CAPTURED_EXEC_PATH,
            args,
            spawnOptions,
          );
          if (fixedFailurePoint === 'lane_b_tap') {
            trace.real_child_returned = true;
            tapResult = convertedRealChildResult(
              tapResult,
              { stderr: 'v44 fixed lane B TAP failure' },
            );
          }
          safeChildResult(tapResult, 'lane B TAP');
          treeVerifications.push({
            phase: 'after_lane_b_tap_child',
            ...verifyV44CopiedTreeSync(
              packageRoot,
              archiveId,
              copiedRoot,
            ),
          });
          assertCurrentRuntimeIdentity();
          return tapResult;
        },
      },
    );
  } catch (error) {
    if (laneBRoot !== undefined) {
      ensure(
        await pathIsAbsent(laneBRoot),
        'lane B replay root cleanup failed',
      );
    }
    throw error;
  }
  sequence.push('lane_b_returned');
  ensure(laneBRoot === laneB.temporaryRoot, 'lane B replay root is invalid');
  const laneBRootAbsent = await pathIsAbsent(laneB.temporaryRoot);
  ensure(laneBRootAbsent, 'lane B replay root cleanup failed');
  sequence.push('lane_b_root_absent');
  ensure(
    laneA.temporaryRoot !== laneB.temporaryRoot,
    'replay lane roots are not isolated',
  );
  ensure(
    semanticProtocol !== undefined
      && semanticChildCalls === 1
      && laneBTapChildCalls === 1
      && treeVerifications.length === 3,
    'lane B authority is incomplete',
  );
  assertCurrentRuntimeIdentity();
  return {
    archive_id: archiveId,
    runtime_version: CAPTURED_RUNTIME_VERSION,
    attested_runtime_version: attestation.runtime_version,
    runtime_exec_path: CAPTURED_EXEC_PATH,
    runtime_attestation: attestation,
    sequence,
    lane_b_observed_after_lane_a_absent: true,
    lane_a_tap_child_calls: 1,
    semantic_child_calls: semanticChildCalls,
    lane_b_tap_child_calls: laneBTapChildCalls,
    lane_a: {
      temporary_root: laneA.temporaryRoot,
      root_absent_after_return: laneARootAbsent,
      counts: laneA.counts,
      passing_subtests: laneA.passing_subtests,
      failing_subtests: laneA.failing_subtests,
    },
    lane_b: {
      temporary_root: laneB.temporaryRoot,
      root_absent_after_return: laneBRootAbsent,
      counts: laneB.counts,
      passing_subtests: laneB.passing_subtests,
      failing_subtests: laneB.failing_subtests,
    },
    tree_verifications: treeVerifications,
    semantic_protocol: semanticProtocol,
    child_controls: {
      environment_keys: ['PATH', 'LANG', 'LC_ALL', 'TZ', 'PWD'],
      timeout_ms: SPAWN_TIMEOUT_MS,
      max_buffer: SPAWN_MAX_BUFFER,
      host_node_options_inherited: false,
      invocations: [
        'lane_a_tap',
        'lane_b_semantic',
        'lane_b_tap',
      ],
    },
  };
}

async function withInvocationParent(
  packageRoot,
  archiveId,
  operation,
  trace,
) {
  let release;
  const previous = invocationQueue;
  invocationQueue = new Promise((resolve) => {
    release = resolve;
  });
  await previous;

  const previousTmpdir = process.env.TMPDIR;
  if (trace !== undefined) {
    trace.tmpdir_before = previousTmpdir ?? null;
  }
  let invocationParent;
  try {
    invocationParent = await mkdtemp(path.join(
      os.tmpdir(),
      `ai-sdlc-v44-invocation-${archiveId}-`,
    ));
    ensure(
      !contained(packageRoot, invocationParent),
      'invocation parent is inside the workspace',
    );
    if (trace !== undefined) {
      trace.invocation_parent = invocationParent;
    }
    process.env.TMPDIR = invocationParent;
    const result = await operation();
    ensure(
      contained(invocationParent, result.lane_a.temporary_root)
        && contained(invocationParent, result.lane_b.temporary_root),
      'replay lane root escaped invocation parent',
    );
    return {
      ...result,
      invocation_parent: {
        temporary_root: invocationParent,
        root_absent_after_return: true,
      },
    };
  } finally {
    try {
      if (previousTmpdir === undefined) delete process.env.TMPDIR;
      else process.env.TMPDIR = previousTmpdir;
      if (invocationParent !== undefined) {
        await rm(invocationParent, { recursive: true, force: true });
        const parentAbsent = await pathIsAbsent(invocationParent);
        ensure(parentAbsent, 'invocation parent cleanup failed');
        if (trace !== undefined) {
          trace.invocation_parent_absent = parentAbsent;
        }
      }
      if (trace !== undefined) {
        trace.lane_roots = await Promise.all(
          trace.lane_roots.map(async (record) => ({
            ...record,
            root_absent_after_return:
              await pathIsAbsent(record.temporary_root),
          })),
        );
        trace.tmpdir_after = process.env.TMPDIR ?? null;
        trace.tmpdir_restored =
          trace.tmpdir_after === trace.tmpdir_before;
        trace.cleanup_complete = true;
      }
    } finally {
      release();
    }
  }
}

async function replayPreparedWithIsolatedSemanticProtocol(
  packageRoot,
  archiveId,
  options,
  fixedFailurePoint,
  trace,
) {
  const attestation = attestCapturedRuntime(packageRoot);
  const { snapshotRoot } = closedReplayOptions(options, packageRoot);
  await verifyV44PredecessorSeals(packageRoot);
  const descriptor = descriptorFor(archiveId);
  const sealed = await loadSealedV44SemanticSnapshot(
    snapshotRoot,
    archiveId,
  );
  return withInvocationParent(
    packageRoot,
    archiveId,
    () => replayInsideInvocationParent(
      packageRoot,
      archiveId,
      attestation,
      descriptor,
      sealed,
      fixedFailurePoint,
      trace,
    ),
    trace,
  );
}

export async function replayVerifiedArchivedRedWithIsolatedSemanticProtocol(
  packageRoot,
  archiveId,
  options,
) {
  return replayPreparedWithIsolatedSemanticProtocol(
    packageRoot,
    archiveId,
    options,
    undefined,
    undefined,
  );
}

export async function exerciseV44FixedLaneFailureForContract(
  packageRoot,
  archiveId,
  failurePoint,
) {
  ensure(
    typeof failurePoint === 'string'
      && FIXED_LANE_FAILURE_POINTS.has(failurePoint),
    'fixed lane failure point is invalid',
  );
  const trace = {
    lane_roots: [],
    real_child_returned: false,
    cleanup_complete: false,
  };
  let failure;
  try {
    await replayPreparedWithIsolatedSemanticProtocol(
      packageRoot,
      archiveId,
      undefined,
      failurePoint,
      trace,
    );
  } catch (error) {
    failure = error;
  }
  ensure(failure instanceof Error, 'fixed lane failure did not occur');
  ensure(
    trace.cleanup_complete === true
      && trace.real_child_returned === true
      && trace.invocation_parent_absent === true
      && trace.lane_roots.length > 0
      && trace.lane_roots.every((record) => (
        record.root_absent_after_return === true
      ))
      && trace.tmpdir_restored === true,
    'fixed lane cleanup receipt is incomplete',
  );
  return {
    failure_point: failurePoint,
    error_message: failure.message,
    real_child_returned: trace.real_child_returned,
    invocation_parent: {
      temporary_root: trace.invocation_parent,
      root_absent_after_return: trace.invocation_parent_absent,
    },
    lane_roots: trace.lane_roots,
    tmpdir: {
      before: trace.tmpdir_before,
      after: trace.tmpdir_after,
      restored: trace.tmpdir_restored,
    },
  };
}

export async function replayAllVerifiedArchivedRedsWithIsolatedSemanticProtocol(
  packageRoot,
  options,
) {
  const results = [];
  for (const record of SEMANTIC_SNAPSHOT_RECORDS) {
    results.push(
      await replayVerifiedArchivedRedWithIsolatedSemanticProtocol(
        packageRoot,
        record.archive_id,
        options,
      ),
    );
  }
  return results;
}
