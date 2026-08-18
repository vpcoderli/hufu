import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { constants as FS_CONSTANTS } from 'node:fs';
import {
  lstat,
  open,
  realpath,
} from 'node:fs/promises';
import path from 'node:path';
import { types } from 'node:util';

import {
  ARCHIVED_RED_DESCRIPTORS,
  replayVerifiedArchivedRed,
} from './writing-ai-requirements-v39-sealed-child-environment.mjs';
import {
  verifyV42PredecessorSeals,
} from './writing-ai-requirements-v42-node-transcript-family.mjs';

const REAL_SPAWN_SYNC = spawnSync;
const DIGEST_PATTERN = /^sha256:[0-9a-f]{64}$/;
const SPAWN_TIMEOUT_MS = 10_000;
const SPAWN_MAX_BUFFER = 3 * 1024 * 1024;
const OPTIONS_ERROR = 'replay options are invalid';
const SPAWN_IMPL_ERROR = 'spawnImpl is invalid';
const SEMVER_PATTERN =
  /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/;

export const CAPTURED_RUNTIME_VERSION = process.versions.node;
export const CAPTURED_EXEC_PATH = process.execPath;

export const V42_FINAL_SEAL_RECORD = Object.freeze({
  path: 'test-results/skills/writing-ai-requirements-v43-v42-final-seal.json',
  sha256:
    'sha256:0c5dfdbd43667548616e2f58d0dbd412c808d65c733f4c748600751123ed7f02',
  byte_length: 5854,
});

export const SEMANTIC_REPORTER_SOURCE = [
  'export default async function* semanticReporter(events) {',
  '  for await (const event of events) {',
  "    if (event.type === 'test:pass' || event.type === 'test:fail') {",
  '      yield JSON.stringify({',
  '        type: event.type,',
  '        name: event.data.name,',
  '        skip: Boolean(event.data.skip),',
  '        todo: Boolean(event.data.todo),',
  "      }) + '\\n';",
  "    } else if (event.type === 'test:stdout' || event.type === 'test:stderr') {",
  '      yield JSON.stringify({',
  '        type: event.type,',
  '        message: String(event.data.message),',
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
    'sha256:5715a47a608245877b90fc6de419b1699232fdbb469a4cccf9982837d7aca907',
  source_byte_length: 555,
  data_url_sha256:
    'sha256:a9d18156cba34cd93d57b065fad09f5479b386f875a075c801614ea0ae65d0b9',
  data_url_byte_length: 982,
});

export const SEMANTIC_SNAPSHOT_RECORDS = Object.freeze([
  Object.freeze({
    archive_id: 'v35-production-red',
    path:
      'test-results/skills/snapshots/'
      + 'writing-ai-requirements-v43-v35-semantic.jsonl',
    sha256:
      'sha256:7242e2067d5274c9c547fa81ee77d3088c1317980508df4e12bca5aefcd9af22',
    byte_length: 883,
    tests: 8,
    pass: 5,
    fail: 3,
    skipped: 0,
    todo: 0,
    stdout_events: 0,
    stderr_events: 0,
  }),
  Object.freeze({
    archive_id: 'v36-own-key-red',
    path:
      'test-results/skills/snapshots/'
      + 'writing-ai-requirements-v43-v36-semantic.jsonl',
    sha256:
      'sha256:d749256e9c8d8ffbc210607efd20772bf5135e9ca8b60d24ddaf26b940ebf0da',
    byte_length: 1077,
    tests: 10,
    pass: 1,
    fail: 9,
    skipped: 0,
    todo: 0,
    stdout_events: 0,
    stderr_events: 0,
  }),
  Object.freeze({
    archive_id: 'v37-fixed-error-red',
    path:
      'test-results/skills/snapshots/'
      + 'writing-ai-requirements-v43-v37-semantic.jsonl',
    sha256:
      'sha256:5762494d56e6126ada72434037d6506776583d449da95acd0c43b8553c6aa7ba',
    byte_length: 2216,
    tests: 20,
    pass: 1,
    fail: 19,
    skipped: 0,
    todo: 0,
    stdout_events: 0,
    stderr_events: 0,
  }),
]);

function ensure(condition, message) {
  if (!condition) throw new Error(message);
}

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function canonicalRelativePath(value, label = 'path') {
  ensure(typeof value === 'string' && value.length > 0, `${label} is empty`);
  ensure(!value.includes('\\'), `${label} contains a backslash`);
  ensure(!path.posix.isAbsolute(value), `${label} is absolute`);
  const segments = value.split('/');
  ensure(
    segments.every(
      (segment) => segment.length > 0 && segment !== '.' && segment !== '..',
    ),
    `${label} contains an unsafe segment`,
  );
  ensure(path.posix.normalize(value) === value, `${label} is not canonical`);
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
  ensure(DIGEST_PATTERN.test(record.sha256), `${label} digest is invalid`);
  ensure(
    Number.isSafeInteger(record.byte_length) && record.byte_length >= 0,
    `${label} byte length is invalid`,
  );
  ensure(Number.isInteger(FS_CONSTANTS.O_NOFOLLOW), 'O_NOFOLLOW unavailable');

  const rootMetadata = await lstat(root);
  ensure(rootMetadata.isDirectory(), `${label} root is not a directory`);
  ensure(!rootMetadata.isSymbolicLink(), `${label} root is a symlink`);
  const rootReal = await realpath(root);
  const target = path.resolve(rootReal, ...record.path.split('/'));
  ensure(contained(rootReal, target), `${label} escapes its root`);
  const parent = path.dirname(target);
  const parentReal = await realpath(parent);
  ensure(parentReal === parent, `${label} has a symlinked parent`);
  ensure(contained(rootReal, parentReal), `${label} parent escapes its root`);

  let handle;
  try {
    const before = await lstat(target);
    ensure(before.isFile(), `${label} is not a regular file`);
    ensure(!before.isSymbolicLink(), `${label} is a symlink`);
    handle = await open(
      target,
      FS_CONSTANTS.O_RDONLY | FS_CONSTANTS.O_NOFOLLOW,
    );
    const opened = await handle.stat();
    ensure(sameStableMetadata(before, opened), `${label} changed while opening`);
    const bytes = await handle.readFile();
    const afterRead = await handle.stat();
    const finalPath = await lstat(target);
    ensure(
      sameStableMetadata(opened, afterRead),
      `${label} changed while reading`,
    );
    ensure(
      sameStableMetadata(afterRead, finalPath),
      `${label} path changed after reading`,
    );
    ensure(await realpath(parent) === parentReal, `${label} parent changed`);
    ensure(bytes.length === record.byte_length, `${label} length mismatch`);
    ensure(sha256(bytes) === record.sha256, `${label} digest mismatch`);
    await handle.close();
    handle = undefined;
    return bytes;
  } finally {
    await handle?.close().catch(() => {});
  }
}

export function strictNodeSemVer(version) {
  ensure(
    typeof version === 'string',
    'Node version is invalid',
  );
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
    [major, minor, patch].every(Number.isSafeInteger),
    'Node version is invalid',
  );
  ensure(major >= 20, 'Node version is invalid');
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
    'runtime attestation cwd is invalid',
  );
  return {
    PATH: path.dirname(CAPTURED_EXEC_PATH),
    LANG: 'C',
    LC_ALL: 'C',
    TZ: 'UTC',
    PWD: cwd,
  };
}

export function attestCapturedRuntime(cwd) {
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

function exactKeys(value, expected) {
  return value.length === expected.length
    && value.every((key, index) => key === expected[index]);
}

function parseSemanticProtocol(bytes, descriptor, record) {
  const text = bytes.toString('utf8');
  ensure(
    Buffer.from(text, 'utf8').equals(bytes),
    'semantic snapshot is not canonical UTF-8',
  );
  ensure(text.endsWith('\n'), 'semantic snapshot lacks final LF');
  ensure(!text.includes('\r'), 'semantic snapshot contains CR');
  ensure(!text.includes('\0'), 'semantic snapshot contains a null byte');
  const lines = text.slice(0, -1).split('\n');
  const passNames = [];
  const failNames = [];
  let skipped = 0;
  let todo = 0;
  let stdoutEvents = 0;
  let stderrEvents = 0;
  for (const line of lines) {
    let event;
    try {
      event = JSON.parse(line);
    } catch {
      throw new Error('semantic snapshot contains invalid JSONL');
    }
    ensure(
      event !== null
        && typeof event === 'object'
        && !Array.isArray(event)
        && Object.getPrototypeOf(event) === Object.prototype,
      'semantic snapshot event is invalid',
    );
    const keys = Object.keys(event);
    if (event.type === 'test:pass' || event.type === 'test:fail') {
      ensure(
        exactKeys(keys, ['type', 'name', 'skip', 'todo'])
          && typeof event.name === 'string'
          && typeof event.skip === 'boolean'
          && typeof event.todo === 'boolean',
        'semantic snapshot outcome is invalid',
      );
      ensure(
        line === JSON.stringify({
          type: event.type,
          name: event.name,
          skip: event.skip,
          todo: event.todo,
        }),
        'semantic snapshot outcome is not canonical',
      );
      if (event.type === 'test:pass') {
        passNames.push(event.name);
      } else {
        failNames.push(event.name);
      }
      if (event.skip) skipped += 1;
      if (event.todo) todo += 1;
    } else if (event.type === 'test:stdout' || event.type === 'test:stderr') {
      ensure(
        exactKeys(keys, ['type', 'message'])
          && typeof event.message === 'string',
        'semantic snapshot output event is invalid',
      );
      ensure(
        line === JSON.stringify({
          type: event.type,
          message: event.message,
        }),
        'semantic snapshot output event is not canonical',
      );
      if (event.type === 'test:stdout') {
        stdoutEvents += 1;
      } else {
        stderrEvents += 1;
      }
    } else {
      throw new Error('semantic snapshot event type is invalid');
    }
  }
  ensure(
    JSON.stringify(passNames)
      === JSON.stringify(descriptor.passing_subtests),
    'semantic snapshot passing names mismatch',
  );
  ensure(
    JSON.stringify(failNames)
      === JSON.stringify(descriptor.failing_subtests),
    'semantic snapshot failing names mismatch',
  );
  const summary = {
    tests: passNames.length + failNames.length,
    pass: passNames.length,
    fail: failNames.length,
    skipped,
    todo,
    stdout_events: stdoutEvents,
    stderr_events: stderrEvents,
    byte_length: bytes.length,
    sha256: sha256(bytes),
  };
  for (const field of [
    'tests',
    'pass',
    'fail',
    'skipped',
    'todo',
    'stdout_events',
    'stderr_events',
    'byte_length',
    'sha256',
  ]) {
    ensure(
      summary[field] === record[field],
      `semantic snapshot ${field.replaceAll('_', '-')} mismatch`,
    );
  }
  return summary;
}

export async function loadSealedSemanticSnapshot(snapshotRoot, archiveId) {
  const record = recordFor(archiveId);
  const descriptor = descriptorFor(archiveId);
  const bytes = await stableReadBelow(
    snapshotRoot,
    record,
    `${archiveId} semantic snapshot`,
  );
  return {
    record,
    bytes,
    summary: parseSemanticProtocol(bytes, descriptor, record),
  };
}

export async function verifyV43PredecessorSeals(packageRoot) {
  const sealBytes = await stableReadBelow(
    packageRoot,
    V42_FINAL_SEAL_RECORD,
    'v42 final seal',
  );
  const seal = JSON.parse(sealBytes.toString('utf8'));
  ensure(seal.evidence_version === 43, 'v42 seal version is invalid');
  ensure(
    seal.status === 'v42_final_seal_before_append_only_v43',
    'v42 seal status is invalid',
  );
  ensure(seal.selection?.unique_files === 21, 'v42 seal count is invalid');
  ensure(
    Array.isArray(seal.files) && seal.files.length === 21,
    'v42 seal files are invalid',
  );
  const paths = seal.files.map((record) => record.path);
  ensure(new Set(paths).size === paths.length, 'v42 seal has duplicate paths');
  ensure(
    JSON.stringify(paths) === JSON.stringify([...paths].sort()),
    'v42 seal paths are not sorted',
  );
  await Promise.all(
    seal.files.map((record) => stableReadBelow(
      packageRoot,
      record,
      record.path,
    )),
  );
  const predecessors = await verifyV42PredecessorSeals(packageRoot);
  for (const version of ['v41', 'v40', 'v39', 'v38', 'v37']) {
    ensure(
      seal.predecessor_chain?.[`${version}_final_seal_sha256`]
        === predecessors[version].sha256,
      `v42 seal ${version} link is invalid`,
    );
  }
  return {
    v42: {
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
  if (types.isProxy(value)) invalidOptions();
  let descriptors;
  let keys;
  try {
    if (
      value === null
      || typeof value !== 'object'
      || Array.isArray(value)
      || Object.getPrototypeOf(value) !== Object.prototype
    ) {
      invalidOptions();
    }
    keys = Reflect.ownKeys(value);
    const allowed = new Set(['spawnImpl', 'snapshotRoot']);
    if (
      keys.some((key) => typeof key !== 'string' || !allowed.has(key))
    ) {
      invalidOptions();
    }
    descriptors = Object.getOwnPropertyDescriptors(value);
    if (
      keys.some((key) => (
        !Object.hasOwn(descriptors[key], 'value')
        || descriptors[key].enumerable !== true
      ))
    ) {
      invalidOptions();
    }
  } catch {
    invalidOptions();
  }
  const spawnImpl = descriptors.spawnImpl?.value ?? REAL_SPAWN_SYNC;
  const snapshotRoot = descriptors.snapshotRoot?.value ?? packageRoot;
  if (types.isProxy(spawnImpl) || typeof spawnImpl !== 'function') {
    throw new Error(SPAWN_IMPL_ERROR);
  }
  ensure(
    typeof snapshotRoot === 'string' && path.isAbsolute(snapshotRoot),
    'snapshotRoot is invalid',
  );
  return { spawnImpl, snapshotRoot };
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
  let descriptors;
  try {
    descriptors = Object.getOwnPropertyDescriptors(args);
  } catch {
    throw new Error('child arguments are invalid');
  }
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
  ensure(values.cwd === cwd, 'child options cwd mismatch');
  ensure(values.encoding === 'utf8', 'child options encoding mismatch');
  ensure(values.timeout === SPAWN_TIMEOUT_MS, 'child options timeout mismatch');
  ensure(
    values.maxBuffer === SPAWN_MAX_BUFFER,
    'child options maxBuffer mismatch',
  );
  ensure(values.windowsHide === true, 'child options windowsHide mismatch');
  const environment = safeDataObject(
    values.env,
    ['PATH', 'LANG', 'LC_ALL', 'TZ', 'PWD'],
    'child environment',
  );
  ensure(
    JSON.stringify(Object.keys(environment))
      === JSON.stringify(['PATH', 'LANG', 'LC_ALL', 'TZ', 'PWD']),
    'child environment keys mismatch',
  );
  ensure(
    environment.PATH === path.dirname(CAPTURED_EXEC_PATH),
    'child environment PATH mismatch',
  );
  ensure(environment.LANG === 'C', 'child environment LANG mismatch');
  ensure(environment.LC_ALL === 'C', 'child environment LC_ALL mismatch');
  ensure(environment.TZ === 'UTC', 'child environment TZ mismatch');
  ensure(environment.PWD === cwd, 'child environment PWD mismatch');
}

function validateV39Invocation(
  executable,
  args,
  options,
  descriptor,
) {
  ensure(
    executable === CAPTURED_EXEC_PATH,
    'v39 child does not use the attested executable',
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
    'child options cwd mismatch',
  );
  assertChildOptions(options, cwdDescriptor.value);
  return cwdDescriptor.value;
}

function safeChildResult(result, lane) {
  ensure(
    result !== null
      && typeof result === 'object'
      && !types.isProxy(result)
      && !Array.isArray(result)
      && Object.getPrototypeOf(result) === Object.prototype,
    `${lane} child result is invalid`,
  );
  let descriptors;
  try {
    descriptors = Object.getOwnPropertyDescriptors(result);
  } catch {
    throw new Error(`${lane} child result is invalid`);
  }
  const value = (key, required = true) => {
    const descriptor = descriptors[key];
    if (!required && descriptor === undefined) return undefined;
    ensure(
      descriptor !== undefined && Object.hasOwn(descriptor, 'value'),
      `${lane} child result is invalid`,
    );
    return descriptor.value;
  };
  const safe = {
    error: value('error', false),
    signal: value('signal'),
    status: value('status'),
    stderr: value('stderr'),
    stdout: value('stdout'),
  };
  ensure(safe.error === undefined, `${lane} child spawn failed`);
  ensure(safe.signal === null, `${lane} child terminated by signal`);
  ensure(safe.status === 1, `${lane} child exit status mismatch`);
  ensure(safe.stderr === '', `${lane} child wrote stderr`);
  ensure(typeof safe.stdout === 'string', `${lane} child stdout is invalid`);
  return safe;
}

function invokeChild(spawnImpl, executable, args, options, lane) {
  let result;
  try {
    result = spawnImpl(executable, args, options);
  } catch {
    throw new Error(`${lane} child invocation failed`);
  }
  return safeChildResult(result, lane);
}

function assertSemanticResult(result, sealed) {
  const actual = Buffer.from(result.stdout, 'utf8');
  ensure(
    actual.length === sealed.record.byte_length,
    'semantic protocol byte length mismatch',
  );
  ensure(
    sha256(actual) === sealed.record.sha256,
    'semantic protocol digest mismatch',
  );
  ensure(
    actual.equals(sealed.bytes),
    'semantic protocol byte mismatch',
  );
  return {
    snapshot_path: sealed.record.path,
    sha256: sha256(actual),
    byte_length: actual.length,
    tests: sealed.record.tests,
    pass: sealed.record.pass,
    fail: sealed.record.fail,
    skipped: sealed.record.skipped,
    todo: sealed.record.todo,
    stdout_events: sealed.record.stdout_events,
    stderr_events: sealed.record.stderr_events,
  };
}

export async function replayVerifiedArchivedRedWithSemanticProtocol(
  packageRoot,
  archiveId,
  options = {},
) {
  const attestation = attestCapturedRuntime(packageRoot);
  const { spawnImpl, snapshotRoot } = closedReplayOptions(
    options,
    packageRoot,
  );
  const descriptor = descriptorFor(archiveId);
  const sealed = await loadSealedSemanticSnapshot(
    snapshotRoot,
    archiveId,
  );
  let semanticProtocol;
  let tapChildCalls = 0;
  let protocolChildCalls = 0;
  const replay = await replayVerifiedArchivedRed(
    packageRoot,
    archiveId,
    {
      spawnImpl(executable, args, spawnOptions) {
        const copiedRoot = validateV39Invocation(
          executable,
          args,
          spawnOptions,
          descriptor,
        );
        tapChildCalls += 1;
        ensure(tapChildCalls === 1, 'TAP child call count mismatch');
        const tapResult = invokeChild(
          spawnImpl,
          executable,
          args,
          spawnOptions,
          'TAP',
        );
        validateV39Invocation(
          executable,
          args,
          spawnOptions,
          descriptor,
        );

        const protocolArgs = [
          '--test',
          `--test-reporter=${SEMANTIC_REPORTER_DATA_URL}`,
          descriptor.entrypoint,
        ];
        safeArgs(protocolArgs, protocolArgs);
        assertChildOptions(spawnOptions, copiedRoot);
        protocolChildCalls += 1;
        ensure(protocolChildCalls === 1, 'protocol child call count mismatch');
        const protocolResult = invokeChild(
          spawnImpl,
          executable,
          protocolArgs,
          spawnOptions,
          'protocol',
        );
        safeArgs(protocolArgs, [
          '--test',
          `--test-reporter=${SEMANTIC_REPORTER_DATA_URL}`,
          descriptor.entrypoint,
        ]);
        assertChildOptions(spawnOptions, copiedRoot);
        semanticProtocol = assertSemanticResult(protocolResult, sealed);
        return tapResult;
      },
    },
  );
  ensure(tapChildCalls === 1, 'TAP child comparison did not run');
  ensure(protocolChildCalls === 1, 'protocol child comparison did not run');
  ensure(
    semanticProtocol !== undefined,
    'semantic protocol comparison did not run',
  );
  return {
    ...replay,
    runtime_version: CAPTURED_RUNTIME_VERSION,
    attested_runtime_version: attestation.runtime_version,
    runtime_exec_path: CAPTURED_EXEC_PATH,
    runtime_attestation: attestation,
    tap_child_calls: tapChildCalls,
    protocol_child_calls: protocolChildCalls,
    semantic_protocol: semanticProtocol,
  };
}

export async function replayAllVerifiedArchivedRedsWithSemanticProtocol(
  packageRoot,
  options = {},
) {
  const results = [];
  for (const record of SEMANTIC_SNAPSHOT_RECORDS) {
    results.push(await replayVerifiedArchivedRedWithSemanticProtocol(
      packageRoot,
      record.archive_id,
      options,
    ));
  }
  return results;
}
