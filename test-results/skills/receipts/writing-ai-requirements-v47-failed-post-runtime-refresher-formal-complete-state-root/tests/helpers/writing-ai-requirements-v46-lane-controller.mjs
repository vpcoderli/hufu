import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  closeSync,
  constants as FS_CONSTANTS,
  existsSync,
  fstatSync,
  lstatSync,
  openSync,
  readFileSync,
  readSync,
  realpathSync,
} from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const REAL_SPAWN_SYNC = spawnSync;
const CONTROLLER_EXEC_PATH = process.execPath;
const CONTROLLER_RUNTIME_VERSION = process.versions.node;
const REQUEST_PROTOCOL = 'ai-sdlc-v46-controller-request-v1';
const RESPONSE_PROTOCOL = 'ai-sdlc-v46-controller-response-v1';
const MAX_REQUEST_BYTES = 65_536;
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
const ARCHIVE_IDS = new Set([
  'v35-production-red',
  'v36-own-key-red',
  'v37-fixed-error-red',
]);
const FAILURE_POINTS = new Set([
  'lane_a_tap',
  'lane_b_semantic',
  'lane_b_tap',
]);
const FIXED_FAILURES = Object.freeze({
  lane_a_tap: Object.freeze({
    message:
      'AI_SDLC_V46_FIXED_LANE_A_TAP:selected lane A TAP child failure',
    lane: 'lane_a',
    child_calls: Object.freeze({ tap: 1, semantic: 0, extra_tap: 0 }),
    sequence: Object.freeze([
      'lane_a_controller_started',
      'lane_a_tap_returned',
    ]),
    tree_phases: Object.freeze([]),
    semantic_protocol: 'absent',
  }),
  lane_b_semantic: Object.freeze({
    message:
      'AI_SDLC_V46_FIXED_LANE_B_SEMANTIC:'
      + 'selected lane B semantic child failure',
    lane: 'lane_b',
    child_calls: Object.freeze({ tap: 0, semantic: 1, extra_tap: 0 }),
    sequence: Object.freeze([
      'lane_b_controller_started',
      'tree_before_semantic',
      'semantic_returned',
    ]),
    tree_phases: Object.freeze(['before_semantic_child']),
    semantic_protocol: 'absent',
  }),
  lane_b_tap: Object.freeze({
    message:
      'AI_SDLC_V46_FIXED_LANE_B_TAP:selected lane B TAP child failure',
    lane: 'lane_b',
    child_calls: Object.freeze({ tap: 0, semantic: 1, extra_tap: 1 }),
    sequence: Object.freeze([
      'lane_b_controller_started',
      'tree_before_semantic',
      'semantic_returned',
      'tree_after_semantic',
      'extra_tap_returned',
      'tree_after_extra_tap',
    ]),
    tree_phases: Object.freeze([
      'before_semantic_child',
      'after_semantic_child',
      'after_extra_tap_child',
    ]),
    semantic_protocol: 'present',
  }),
});
const CONTROLLER_ENVIRONMENT_KEYS = [
  'PATH',
  'LANG',
  'LC_ALL',
  'TZ',
  'PWD',
  'TMPDIR',
];
const NESTED_ENVIRONMENT_KEYS = ['PATH', 'LANG', 'LC_ALL', 'TZ', 'PWD'];
const CHILD_OPTION_KEYS = [
  'cwd',
  'encoding',
  'env',
  'timeout',
  'maxBuffer',
  'windowsHide',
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
const AUTHORITY_MODULES = Object.freeze([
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
const AUTHORITY_GRAPH_SHA256 =
  'sha256:74f14109ae4655a1bd0af21d43e1c79abbe1a5308407ff67f25621bcbca792d9';
const AUTHORITY_ENTRYPOINTS = Object.freeze([
  AUTHORITY_MODULES[0].path,
  AUTHORITY_MODULES[5].path,
  AUTHORITY_MODULES[6].path,
]);
const DIGEST = /^sha256:[0-9a-f]{64}$/;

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

function strictDescendant(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative !== ''
    && relative !== '..'
    && !relative.startsWith(`..${path.sep}`)
    && !path.isAbsolute(relative);
}

function sameStableIdentity(left, right) {
  return left.dev === right.dev
    && left.ino === right.ino
    && left.size === right.size;
}

function fatalText(bytes, label) {
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new Error(`${label} is invalid`);
  }
  ensure(Buffer.from(text, 'utf8').equals(bytes), `${label} is invalid`);
  return text;
}

function stableReadAuthorityFile(root, record, label) {
  const target = path.join(root, ...record.path.split('/'));
  const physicalParent = realpathSync(path.dirname(target));
  ensure(
    strictDescendant(root, target)
      && (
        physicalParent === root
        || physicalParent.startsWith(`${root}${path.sep}`)
      ),
    `${label} is invalid`,
  );
  let descriptor;
  try {
    const before = lstatSync(target);
    ensure(before.isFile() && !before.isSymbolicLink(), `${label} is invalid`);
    descriptor = openSync(
      target,
      FS_CONSTANTS.O_RDONLY | FS_CONSTANTS.O_NOFOLLOW,
    );
    const opened = fstatSync(descriptor);
    ensure(
      opened.isFile() && sameStableIdentity(before, opened),
      `${label} is invalid`,
    );
    const bytes = readFileSync(descriptor);
    const after = fstatSync(descriptor);
    const finalPath = lstatSync(target);
    ensure(
      sameStableIdentity(opened, after)
        && sameStableIdentity(after, finalPath)
        && realpathSync(target) === target
        && bytes.length === record.byte_length
        && sha256(bytes) === record.sha256,
      `${label} is invalid`,
    );
    return bytes;
  } catch {
    throw new Error(`${label} is invalid`);
  } finally {
    if (descriptor !== undefined) closeSync(descriptor);
  }
}

function validateAuthoritySnapshot(authority, lane, invocationParent) {
  exactDataKeys(authority, AUTHORITY_KEYS, 'authority snapshot');
  ensure(
    authority.lane === lane
      && typeof authority.nonce === 'string'
      && /^[0-9a-f]{32}$/.test(authority.nonce)
      && authority.graph_sha256 === AUTHORITY_GRAPH_SHA256
      && authority.manifest_sha256 !== undefined
      && DIGEST.test(authority.manifest_sha256)
      && Number.isSafeInteger(authority.manifest_byte_length)
      && authority.manifest_byte_length > 0
      && typeof authority.root === 'string'
      && path.isAbsolute(authority.root)
      && strictDescendant(invocationParent, authority.root)
      && path.basename(authority.root)
        === `ai-sdlc-v46-authority-${lane}-${authority.nonce}`
      && realpathSync(authority.root) === authority.root
      && lstatSync(authority.root).isDirectory()
      && !lstatSync(authority.root).isSymbolicLink()
      && Array.isArray(authority.modules)
      && authority.modules.length === AUTHORITY_MODULES.length,
    'authority snapshot is invalid',
  );
  for (let index = 0; index < AUTHORITY_MODULES.length; index += 1) {
    exactDataKeys(
      authority.modules[index],
      MODULE_KEYS,
      'authority module record',
    );
  }
  ensure(
    JSON.stringify(authority.modules) === JSON.stringify(AUTHORITY_MODULES),
    'authority snapshot is invalid',
  );
  const manifestRecord = {
    path: 'authority-manifest.json',
    sha256: authority.manifest_sha256,
    byte_length: authority.manifest_byte_length,
  };
  const manifestBytes = stableReadAuthorityFile(
    authority.root,
    manifestRecord,
    'authority manifest',
  );
  const manifestText = fatalText(manifestBytes, 'authority manifest');
  ensure(
    manifestText.endsWith('\n')
      && manifestText.indexOf('\n') === manifestText.length - 1,
    'authority manifest is invalid',
  );
  const manifest = JSON.parse(manifestText.slice(0, -1));
  exactDataKeys(manifest, [
    'protocol',
    'lane',
    'nonce',
    'graph_sha256',
    'modules',
  ], 'authority manifest');
  ensure(
    `${JSON.stringify(manifest)}\n` === manifestText
      && manifest.protocol === 'ai-sdlc-v46-authority-manifest-v1'
      && manifest.lane === lane
      && manifest.nonce === authority.nonce
      && manifest.graph_sha256 === AUTHORITY_GRAPH_SHA256
      && JSON.stringify(manifest.modules) === JSON.stringify(AUTHORITY_MODULES),
    'authority manifest is invalid',
  );
  for (const record of AUTHORITY_MODULES) {
    fatalText(
      stableReadAuthorityFile(authority.root, record, 'authority module'),
      'authority module',
    );
  }
  return {
    mode: 'private_materialized_module_graph',
    root: authority.root,
    lane,
    nonce: authority.nonce,
    graph_sha256: AUTHORITY_GRAPH_SHA256,
    manifest_sha256: authority.manifest_sha256,
    manifest_byte_length: authority.manifest_byte_length,
    module_count: AUTHORITY_MODULES.length,
    modules: AUTHORITY_MODULES.map((record) => ({ ...record })),
    imported_entrypoints: [...AUTHORITY_ENTRYPOINTS],
  };
}

function readRequest() {
  const storage = Buffer.alloc(MAX_REQUEST_BYTES + 1);
  let used = 0;
  while (used < storage.length) {
    const count = readSync(0, storage, used, storage.length - used, null);
    if (count === 0) break;
    used += count;
  }
  ensure(used <= MAX_REQUEST_BYTES, 'controller request is invalid');
  const eofProbe = Buffer.alloc(1);
  ensure(readSync(0, eofProbe, 0, 1, null) === 0, 'controller request is invalid');
  const bytes = storage.subarray(0, used);
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new Error('controller request is invalid');
  }
  ensure(
    Buffer.from(text, 'utf8').equals(bytes)
      && text.endsWith('\n')
      && text.indexOf('\n') === text.length - 1
      && !text.includes('\r')
      && !text.includes('\0'),
    'controller request is invalid',
  );
  let request;
  try {
    request = JSON.parse(text.slice(0, -1));
  } catch {
    throw new Error('controller request is invalid');
  }
  exactDataKeys(request, REQUEST_KEYS, 'controller request');
  ensure(
    `${JSON.stringify(request)}\n` === text,
    'controller request is invalid',
  );
  const authorityExecution = validateAuthoritySnapshot(
    request.authority_snapshot,
    request.lane,
    process.env.TMPDIR,
  );
  exactDataKeys(
    authorityExecution,
    AUTHORITY_EXECUTION_KEYS,
    'authority execution',
  );
  return { request, authorityExecution };
}

function validateIdentity(record, label) {
  ensure(
    DIGEST.test(record.sha256)
      && Number.isSafeInteger(record.byte_length)
      && record.byte_length >= 0,
    `${label} is invalid`,
  );
}

function decodeReporter(reporter) {
  exactDataKeys(reporter, REPORTER_KEYS, 'reporter request');
  ensure(
    typeof reporter.data_url === 'string'
      && typeof reporter.source_sha256 === 'string'
      && Number.isSafeInteger(reporter.source_byte_length)
      && reporter.source_byte_length >= 0
      && typeof reporter.data_url_sha256 === 'string'
      && Number.isSafeInteger(reporter.data_url_byte_length)
      && reporter.data_url_byte_length >= 0,
    'reporter request is invalid',
  );
  validateIdentity({
    sha256: reporter.source_sha256,
    byte_length: reporter.source_byte_length,
  }, 'reporter source identity');
  validateIdentity({
    sha256: reporter.data_url_sha256,
    byte_length: reporter.data_url_byte_length,
  }, 'reporter data URL identity');
  ensure(
    reporter.data_url.startsWith('data:text/javascript;charset=utf-8,')
      && Buffer.byteLength(reporter.data_url) === reporter.data_url_byte_length
      && sha256(reporter.data_url) === reporter.data_url_sha256,
    'reporter request is invalid',
  );
  let source;
  try {
    source = decodeURIComponent(
      reporter.data_url.slice('data:text/javascript;charset=utf-8,'.length),
    );
  } catch {
    throw new Error('reporter request is invalid');
  }
  ensure(
    Buffer.byteLength(source) === reporter.source_byte_length
      && sha256(source) === reporter.source_sha256,
    'reporter request is invalid',
  );
  return reporter;
}

function decodeSnapshot(snapshot) {
  exactDataKeys(snapshot, SNAPSHOT_KEYS, 'snapshot request');
  ensure(
    typeof snapshot.sha256 === 'string'
      && Number.isSafeInteger(snapshot.byte_length)
      && snapshot.byte_length >= 0
      && typeof snapshot.protocol_base64 === 'string'
      && /^[A-Za-z0-9+/]*={0,2}$/.test(snapshot.protocol_base64),
    'snapshot request is invalid',
  );
  validateIdentity(snapshot, 'snapshot identity');
  const bytes = Buffer.from(snapshot.protocol_base64, 'base64');
  ensure(
    bytes.toString('base64') === snapshot.protocol_base64
      && bytes.length === snapshot.byte_length
      && sha256(bytes) === snapshot.sha256,
    'snapshot request is invalid',
  );
  return bytes;
}

function validateRequest(request) {
  ensure(request.protocol === REQUEST_PROTOCOL, 'controller request is invalid');
  ensure(
    request.lane === 'lane_a' || request.lane === 'lane_b',
    'controller request is invalid',
  );
  ensure(
    typeof request.package_root === 'string'
      && path.isAbsolute(request.package_root)
      && realpathSync(request.package_root) === request.package_root
      && lstatSync(request.package_root).isDirectory()
      && !lstatSync(request.package_root).isSymbolicLink(),
    'controller request is invalid',
  );
  ensure(ARCHIVE_IDS.has(request.archive_id), 'controller request is invalid');
  ensure(
    request.expected_exec_path === CONTROLLER_EXEC_PATH
      && path.isAbsolute(request.expected_exec_path),
    'controller request is invalid',
  );
  ensure(
    request.failure_point === null
      || FAILURE_POINTS.has(request.failure_point),
    'controller request is invalid',
  );
  if (request.lane === 'lane_a') {
    ensure(
      request.reporter === null
        && request.snapshot === null
        && (
          request.failure_point === null
          || request.failure_point === 'lane_a_tap'
        ),
      'controller request is invalid',
    );
  } else {
    ensure(
      request.reporter !== null
        && request.snapshot !== null
        && request.failure_point !== 'lane_a_tap',
      'controller request is invalid',
    );
    decodeReporter(request.reporter);
    decodeSnapshot(request.snapshot);
  }
  ensure(
    JSON.stringify(Object.keys(process.env).filter(
      (key) => key !== '__CF_USER_TEXT_ENCODING',
    ))
      === JSON.stringify(CONTROLLER_ENVIRONMENT_KEYS)
      && process.env.PATH === path.dirname(CONTROLLER_EXEC_PATH)
      && process.env.LANG === 'C'
      && process.env.LC_ALL === 'C'
      && process.env.TZ === 'UTC'
      && process.env.PWD === request.package_root
      && typeof process.env.TMPDIR === 'string'
      && path.isAbsolute(process.env.TMPDIR)
      && realpathSync(process.env.TMPDIR) === process.env.TMPDIR,
    'controller environment is invalid',
  );
  return request;
}

function validateNestedInvocation(
  executable,
  args,
  options,
  descriptor,
  invocationParent,
) {
  ensure(executable === CONTROLLER_EXEC_PATH, 'nested invocation is invalid');
  ensure(
    Array.isArray(args)
      && JSON.stringify(args) === JSON.stringify([
        '--test',
        '--test-reporter=tap',
        descriptor.entrypoint,
      ]),
    'nested invocation is invalid',
  );
  exactDataKeys(options, CHILD_OPTION_KEYS, 'nested options');
  ensure(
    typeof options.cwd === 'string'
      && path.isAbsolute(options.cwd)
      && strictDescendant(invocationParent, options.cwd)
      && options.encoding === 'utf8'
      && options.timeout === 10_000
      && options.maxBuffer === 3 * 1024 * 1024
      && options.windowsHide === true,
    'nested invocation is invalid',
  );
  exactDataKeys(options.env, NESTED_ENVIRONMENT_KEYS, 'nested environment');
  ensure(
    options.env.PATH === path.dirname(CONTROLLER_EXEC_PATH)
      && options.env.LANG === 'C'
      && options.env.LC_ALL === 'C'
      && options.env.TZ === 'UTC'
      && options.env.PWD === options.cwd,
    'nested invocation is invalid',
  );
  return options.cwd;
}

function assertSemanticResult(result, snapshotBytes, inspectProtocol, archiveId) {
  ensure(
    isPlainData(result)
      && result.error === undefined
      && result.signal === null
      && result.status === 1
      && result.stderr === ''
      && typeof result.stdout === 'string',
    'semantic child is invalid',
  );
  const bytes = Buffer.from(result.stdout, 'utf8');
  ensure(bytes.equals(snapshotBytes), 'semantic child is invalid');
  return inspectProtocol(bytes, archiveId);
}

function tapNames(output, marker) {
  return [
    ...output.matchAll(new RegExp(`^${marker} \\d+ - (.+)$`, 'gm')),
  ].map((match) => match[1]);
}

function assertRealTapResult(result, descriptor) {
  ensure(
    isPlainData(result)
      && result.error === undefined
      && result.signal === null
      && result.status === 1
      && result.stderr === ''
      && typeof result.stdout === 'string'
      && result.stdout.startsWith('TAP version 13\n')
      && result.stdout.endsWith('\n'),
    'real TAP child is invalid',
  );
  for (const [field, value] of Object.entries(descriptor.counts)) {
    ensure(
      new RegExp(`^# ${field} ${value}$`, 'm').test(result.stdout),
      'real TAP child is invalid',
    );
  }
  ensure(
    JSON.stringify(tapNames(result.stdout, 'ok'))
      === JSON.stringify(descriptor.passing_subtests)
      && JSON.stringify(tapNames(result.stdout, 'not ok'))
        === JSON.stringify(descriptor.failing_subtests),
    'real TAP child is invalid',
  );
}

function treeReceipt(phase, verification) {
  return {
    phase,
    manifest_sha256: verification.manifest_sha256,
    manifest_byte_length: verification.manifest_byte_length,
    file_count: verification.file_count,
  };
}

function tapReceipt(replay) {
  return {
    actual_exec_path: CONTROLLER_EXEC_PATH,
    counts: replay.counts,
    passing_subtests: replay.passing_subtests,
    failing_subtests: replay.failing_subtests,
  };
}

function observedFixedStateMatches(
  expected,
  childCalls,
  sequence,
  treeVerifications,
  semanticProtocol,
) {
  return JSON.stringify(childCalls) === JSON.stringify(expected.child_calls)
    && JSON.stringify(sequence) === JSON.stringify(expected.sequence)
    && JSON.stringify(treeVerifications.map(({ phase }) => phase))
      === JSON.stringify(expected.tree_phases)
    && (
      expected.semantic_protocol === 'present'
        ? semanticProtocol !== null
        : semanticProtocol === null
    );
}

async function runLane(request, authorityExecution) {
  const v39Url = pathToFileURL(path.join(
    request.authority_snapshot.root,
    'tests/helpers/writing-ai-requirements-v39-sealed-child-environment.mjs',
  )).href;
  const v44TreeUrl = pathToFileURL(path.join(
    request.authority_snapshot.root,
    'tests/helpers/writing-ai-requirements-v44-copied-tree.mjs',
  )).href;
  const v44SemanticUrl = pathToFileURL(path.join(
    request.authority_snapshot.root,
    'tests/helpers/writing-ai-requirements-v44-isolated-semantic-protocol.mjs',
  )).href;
  const {
    ARCHIVED_RED_DESCRIPTORS,
    pathIsAbsent,
    replayVerifiedArchivedRed,
  } = await import(v39Url);
  const { verifyV44CopiedTreeSync } = await import(v44TreeUrl);
  const { inspectV44SemanticProtocol } = await import(v44SemanticUrl);
  const descriptor = ARCHIVED_RED_DESCRIPTORS.find(
    ({ id }) => id === request.archive_id,
  );
  ensure(descriptor !== undefined, 'controller request is invalid');

  const invocationParent = process.env.TMPDIR;
  let temporaryRoot;
  let realChildReturned = false;
  let semanticProtocol = null;
  const treeVerifications = [];
  const sequence = [`${request.lane}_controller_started`];
  const childCalls = {
    tap: 0,
    semantic: 0,
    extra_tap: 0,
  };
  let replay;
  let fixedFailure;
  try {
    replay = await replayVerifiedArchivedRed(
      request.package_root,
      request.archive_id,
      {
        spawnImpl(executable, args, options) {
          temporaryRoot = validateNestedInvocation(
            executable,
            args,
            options,
            descriptor,
            invocationParent,
          );
          if (request.lane === 'lane_a') {
            const result = REAL_SPAWN_SYNC(
              CONTROLLER_EXEC_PATH,
              args,
              options,
            );
            realChildReturned = true;
            childCalls.tap += 1;
            sequence.push('lane_a_tap_returned');
            if (request.failure_point === 'lane_a_tap') {
              assertRealTapResult(result, descriptor);
              throw new Error(FIXED_FAILURES.lane_a_tap.message);
            }
            return result;
          }

          treeVerifications.push(treeReceipt(
            'before_semantic_child',
            verifyV44CopiedTreeSync(
              request.package_root,
              request.archive_id,
              temporaryRoot,
            ),
          ));
          sequence.push('tree_before_semantic');
          const semanticArgs = [
            '--test',
            `--test-reporter=${request.reporter.data_url}`,
            descriptor.entrypoint,
          ];
          let semanticResult = REAL_SPAWN_SYNC(
            CONTROLLER_EXEC_PATH,
            semanticArgs,
            options,
          );
          realChildReturned = true;
          childCalls.semantic += 1;
          sequence.push('semantic_returned');
          if (request.failure_point === 'lane_b_semantic') {
            assertSemanticResult(
              semanticResult,
              decodeSnapshot(request.snapshot),
              inspectV44SemanticProtocol,
              request.archive_id,
            );
            throw new Error(FIXED_FAILURES.lane_b_semantic.message);
          }
          semanticProtocol = {
            actual_exec_path: CONTROLLER_EXEC_PATH,
            ...assertSemanticResult(
              semanticResult,
              decodeSnapshot(request.snapshot),
              inspectV44SemanticProtocol,
              request.archive_id,
            ),
          };
          treeVerifications.push(treeReceipt(
            'after_semantic_child',
            verifyV44CopiedTreeSync(
              request.package_root,
              request.archive_id,
              temporaryRoot,
            ),
          ));
          sequence.push('tree_after_semantic');
          let tapResult = REAL_SPAWN_SYNC(
            CONTROLLER_EXEC_PATH,
            args,
            options,
          );
          realChildReturned = true;
          childCalls.extra_tap += 1;
          sequence.push('extra_tap_returned');
          treeVerifications.push(treeReceipt(
            'after_extra_tap_child',
            verifyV44CopiedTreeSync(
              request.package_root,
              request.archive_id,
              temporaryRoot,
            ),
          ));
          sequence.push('tree_after_extra_tap');
          if (request.failure_point === 'lane_b_tap') {
            assertRealTapResult(tapResult, descriptor);
            throw new Error(FIXED_FAILURES.lane_b_tap.message);
          }
          return tapResult;
        },
      },
    );
  } catch (error) {
    const expected = request.failure_point === null
      ? undefined
      : FIXED_FAILURES[request.failure_point];
    if (
      expected !== undefined
      && expected.lane === request.lane
      && realChildReturned
      && error instanceof Error
      && error.message === expected.message
      && observedFixedStateMatches(
        expected,
        childCalls,
        sequence,
        treeVerifications,
        semanticProtocol,
      )
    ) {
      fixedFailure = error;
    } else {
      throw error;
    }
  }
  ensure(
    typeof temporaryRoot === 'string'
      && strictDescendant(invocationParent, temporaryRoot)
      && await pathIsAbsent(temporaryRoot),
    'controller root cleanup is invalid',
  );
  sequence.push(`${request.lane}_root_absent`);

  const response = {
    protocol: RESPONSE_PROTOCOL,
    lane: request.lane,
    archive_id: request.archive_id,
    outcome: fixedFailure === undefined ? 'success' : 'fixed_failure',
    runtime_version: CONTROLLER_RUNTIME_VERSION,
    runtime_exec_path: CONTROLLER_EXEC_PATH,
    temporary_root: temporaryRoot,
    root_absent_after_return: true,
    real_child_returned: realChildReturned,
    child_calls: childCalls,
    sequence,
    tap: replay === undefined ? null : tapReceipt(replay),
    semantic_protocol: semanticProtocol,
    tree_verifications: treeVerifications,
    authority_execution: authorityExecution,
    error_message: fixedFailure === undefined
      ? null
      : fixedFailure.message,
  };
  exactDataKeys(response, RESPONSE_KEYS, 'controller response');
  return response;
}

const validated = readRequest();
validateRequest(validated.request);
const response = await runLane(
  validated.request,
  validated.authorityExecution,
);
process.stdout.write(`${JSON.stringify(response)}\n`);
