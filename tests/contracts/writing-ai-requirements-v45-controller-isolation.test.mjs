import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  cp,
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  realpath,
  rm,
  stat,
  symlink,
  unlink,
  utimes,
  writeFile,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import semanticReporter, {
  LIFECYCLE_EVENT_TYPES,
  RUNNER_SUFFIX_LABELS,
} from '../helpers/writing-ai-requirements-v45-semantic-reporter.mjs';
import {
  CAPTURED_EXEC_PATH,
  CAPTURED_NORMAL_TEMP_ROOT,
  CAPTURED_RUNTIME_VERSION,
  CONTROLLER_SOURCE_RECORD,
  REPORTER_SOURCE_RECORD,
  SEMANTIC_SNAPSHOT_RECORDS,
  V44_FINAL_SEAL_RECORD,
  buildV45ControllerRequestForContract,
  exerciseV45FixedControllerFailureForContract,
  inspectV45ControllerResponseForContract,
  loadV45AuthoritiesForContract,
  replayVerifiedArchivedRedWithControllerIsolation,
  runV45ControllerBytesForContract,
  stableReadV45Record,
  verifyV45PredecessorSeal,
} from '../helpers/writing-ai-requirements-v45-controller-isolation.mjs';

const PACKAGE_ROOT = await realpath(process.cwd());
const AGGREGATE_PATH =
  'test-results/skills/writing-ai-requirements-v45.json';
const CONTRACT_PATH =
  'tests/contracts/'
  + 'writing-ai-requirements-v45-controller-isolation.test.mjs';
const MTIME_COPY_CHILD =
  process.env.AI_SDLC_V45_MTIME_COPY_CHILD === '1';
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
const RUNNER_SUFFIX_MESSAGES = [
  'tests 1',
  'suites 0',
  'pass 1',
  'fail 0',
  'cancelled 0',
  'skipped 0',
  'todo 0',
  'duration_ms 2.5',
];
const FIXED_FAILURE_EXPECTATIONS = Object.freeze({
  lane_a_tap: Object.freeze({
    error_message:
      'AI_SDLC_V45_FIXED_LANE_A_TAP:selected lane A TAP child failure',
    child_calls: Object.freeze({ tap: 1, semantic: 0, extra_tap: 0 }),
    sequence: Object.freeze([
      'lane_a_controller_started',
      'lane_a_tap_returned',
      'lane_a_root_absent',
    ]),
    tree_phases: Object.freeze([]),
  }),
  lane_b_semantic: Object.freeze({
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
  }),
  lane_b_tap: Object.freeze({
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
  }),
});
const EXACT_TRAILING_EVENT_VECTOR = Object.freeze({
  '20.0.0': Object.freeze([]),
  '20.10.0': Object.freeze([]),
  '20.20.2': Object.freeze([]),
  '21.0.0': Object.freeze([]),
  '21.7.3': Object.freeze([]),
  '22.0.0': Object.freeze([]),
  '22.23.2': Object.freeze(['test:summary']),
  '23.0.0': Object.freeze(['test:summary']),
  '23.11.1': Object.freeze(['test:summary']),
  '24.0.0': Object.freeze(['test:summary']),
  '24.14.1': Object.freeze(['test:summary']),
  '25.0.0': Object.freeze(['test:summary']),
  '25.9.0': Object.freeze(['test:summary']),
});
const AGGREGATE_ROOTS = [
  'docs/superpowers/plans',
  'docs/superpowers/specs',
  'test-results/skills',
  'tests/contracts',
  'tests/helpers',
];

let sharedSuccessPromise;

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function reporterRecordFromSource(source) {
  const dataUrl =
    `data:text/javascript;charset=utf-8,${encodeURIComponent(source)}`;
  return {
    data_url: dataUrl,
    source_sha256: sha256(source),
    source_byte_length: Buffer.byteLength(source),
    data_url_sha256: sha256(dataUrl),
    data_url_byte_length: Buffer.byteLength(dataUrl),
  };
}

function reporterWithPresentationMutation(reporter, statement) {
  const prefix = 'data:text/javascript;charset=utf-8,';
  assert.ok(reporter.data_url.startsWith(prefix));
  const source = decodeURIComponent(reporter.data_url.slice(prefix.length));
  const anchor =
    '  const presentation = raw.filter(({ type }) => !LIFECYCLE.has(type));';
  assert.equal(source.split(anchor).length, 2);
  return reporterRecordFromSource(
    source.replace(anchor, `${anchor}\n  ${statement}`),
  );
}

async function readJson(relativePath) {
  return JSON.parse(await readFile(path.join(PACKAGE_ROOT, relativePath), 'utf8'));
}

async function assertFileRecord(root, record) {
  const bytes = await readFile(path.join(root, record.path));
  assert.equal(bytes.length, record.byte_length);
  assert.equal(sha256(bytes), record.sha256);
}

function sharedSuccess() {
  sharedSuccessPromise ??=
    replayVerifiedArchivedRedWithControllerIsolation(
      PACKAGE_ROOT,
      'v35-production-red',
    );
  return sharedSuccessPromise;
}

function envDescriptor() {
  return Object.getOwnPropertyDescriptor(process.env, 'TMPDIR') ?? null;
}

async function assertAbsent(target) {
  await assert.rejects(stat(target), { code: 'ENOENT' });
}

async function collectSpawnedJson(child) {
  let stdout = '';
  let stderr = '';
  child.stdout.setEncoding('utf8');
  child.stderr.setEncoding('utf8');
  child.stdout.on('data', (chunk) => {
    stdout += chunk;
  });
  child.stderr.on('data', (chunk) => {
    stderr += chunk;
  });
  const result = await new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', (code, signal) => resolve({ code, signal }));
  });
  assert.deepEqual(result, { code: 0, signal: null }, stderr);
  assert.equal(stderr, '');
  assert.ok(stdout.endsWith('\n'));
  return JSON.parse(stdout);
}

function strictDescendant(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative !== ''
    && relative !== '..'
    && !relative.startsWith(`..${path.sep}`)
    && !path.isAbsolute(relative);
}

function diagnostic(message) {
  return {
    type: 'test:diagnostic',
    data: { nesting: 0, message },
  };
}

function passingEvent() {
  return {
    type: 'test:pass',
    data: {
      name: 'synthetic passing outcome',
      skip: false,
      todo: false,
      details: {},
    },
  };
}

async function reporterRecords(events) {
  async function* source() {
    for (const event of events) yield event;
  }
  let output = '';
  for await (const chunk of semanticReporter(source())) output += chunk;
  assert.ok(output === '' || output.endsWith('\n'));
  return output === ''
    ? []
    : output.slice(0, -1).split('\n').map(JSON.parse);
}

async function recursivelyListRegularFiles(root, current = '') {
  const files = [];
  const directory = path.join(root, current);
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const relative = current === ''
      ? entry.name
      : `${current}/${entry.name}`;
    if (entry.isDirectory()) {
      files.push(...await recursivelyListRegularFiles(root, relative));
    } else if (entry.isFile()) {
      files.push(relative);
    }
  }
  return files.sort();
}

async function collectV45Files(root) {
  const files = [];
  for (const relativeRoot of AGGREGATE_ROOTS) {
    const absoluteRoot = path.join(root, relativeRoot);
    for (const relative of await recursivelyListRegularFiles(absoluteRoot)) {
      const recordPath = `${relativeRoot}/${relative}`;
      if (
        path.basename(recordPath).includes('writing-ai-requirements-v45')
        && recordPath !== AGGREGATE_PATH
      ) {
        files.push(recordPath);
      }
    }
  }
  return [...new Set(files)].sort();
}

async function refreshRegularFileMtimes(root) {
  const refreshed = new Date('2040-01-02T03:04:05.000Z');
  for (const relative of await recursivelyListRegularFiles(root)) {
    await utimes(path.join(root, relative), refreshed, refreshed);
  }
}

test('v45 seals every v44 authority and evidence file', async () => {
  const verified = await verifyV45PredecessorSeal(PACKAGE_ROOT);
  assert.deepEqual(verified.v44, {
    files: 25,
    sha256: V44_FINAL_SEAL_RECORD.sha256,
    byte_length: V44_FINAL_SEAL_RECORD.byte_length,
  });
  const seal = await readJson(V44_FINAL_SEAL_RECORD.path);
  assert.equal(seal.authority, 'content_hash_and_length_only');
  assert.equal(seal.files.length, 25);
  assert.deepEqual(
    seal.files.map(({ path: recordPath }) => recordPath),
    [...seal.files.map(({ path: recordPath }) => recordPath)].sort(),
  );
  for (const record of seal.files) await assertFileRecord(PACKAGE_ROOT, record);
});

test('v45 binds genuine quality RED and thirteen-version raw probe', async () => {
  const red = await readJson(
    'test-results/skills/writing-ai-requirements-v45-red.json',
  );
  assert.equal(
    red.status,
    'genuine_v44_quality_expectations_red_before_v45_authority',
  );
  assert.deepEqual(red.aggregate_counts, {
    tests: 4,
    pass: 0,
    fail: 4,
    skipped: 0,
    todo: 0,
  });
  assert.equal(red.failures.length, 4);
  await assertFileRecord(PACKAGE_ROOT, red.red_contract);
  await assertFileRecord(PACKAGE_ROOT, red.complete_tap);
  const prototype = await readJson(
    'test-results/skills/writing-ai-requirements-v45-diagnostic-prototype.json',
  );
  assert.equal(prototype.runtime_matrix.length, 13);
  assert.equal(prototype.archive_traces.length, 39);
  assert.equal(prototype.collision_traces.length, 13);
  assert.equal(prototype.result.unique_archive_roots, 39);
  assert.equal(prototype.result.all_archive_roots_absent, true);
  assert.equal(
    prototype.terminal_suffix_rule.position,
    'last_eight_presentation_events_at_eof_after_fixed_lifecycle_elision',
  );
  assert.deepEqual(
    prototype.terminal_suffix_rule.raw_trailing_event_vector,
    EXACT_TRAILING_EVENT_VECTOR,
  );
  assert.ok(prototype.archive_traces.every(({ terminal_suffix: suffix }) => (
    suffix.messages.length === 8
      && suffix.trailing_lifecycle_events.every(
        (type) => type === 'test:summary',
      )
  )));
  assert.ok(prototype.collision_traces.every((trace) => (
    JSON.stringify(trace.user_diagnostic_messages)
      === JSON.stringify(['tests 999', 'duration_ms 1'])
  )));
  for (const [version, expectedTrailing] of Object.entries(
    EXACT_TRAILING_EVENT_VECTOR,
  )) {
    const archives = prototype.archive_traces.filter(
      ({ requested_version: requested }) => requested === version,
    );
    assert.equal(archives.length, 3);
    assert.ok(archives.every(({ terminal_suffix: suffix }) => (
      JSON.stringify(suffix.trailing_lifecycle_events)
        === JSON.stringify(expectedTrailing)
    )));
    const collision = prototype.collision_traces.find(
      ({ requested_version: requested }) => requested === version,
    );
    assert.deepEqual(
      collision.terminal_suffix.trailing_lifecycle_events,
      expectedTrailing,
    );
  }
  await assertFileRecord(PACKAGE_ROOT, prototype.probe);
  await assertFileRecord(PACKAGE_ROOT, prototype.collision_fixture);
});

test('v45 reporter removes only the complete terminal runner suffix', async () => {
  assert.deepEqual(LIFECYCLE_EVENT_TYPES, [
    'test:enqueue',
    'test:dequeue',
    'test:start',
    'test:plan',
    'test:complete',
    'test:summary',
  ]);
  assert.deepEqual(RUNNER_SUFFIX_LABELS, [
    'tests',
    'suites',
    'pass',
    'fail',
    'cancelled',
    'skipped',
    'todo',
    'duration_ms',
  ]);
  const userSequence = RUNNER_SUFFIX_MESSAGES.map(diagnostic);
  const events = [
    { type: 'test:start', data: {} },
    passingEvent(),
    diagnostic('tests 999'),
    diagnostic('duration_ms 1'),
    ...userSequence,
    ...RUNNER_SUFFIX_MESSAGES.map(diagnostic),
    { type: 'test:summary', data: {} },
  ];
  const records = await reporterRecords(events);
  assert.equal(records[0].type, 'test:pass');
  assert.deepEqual(
    records.slice(1).map(({ message }) => message),
    ['tests 999', 'duration_ms 1', ...RUNNER_SUFFIX_MESSAGES],
  );

  for (let missing = 0; missing < 8; missing += 1) {
    const suffix = RUNNER_SUFFIX_MESSAGES.filter((_, index) => index !== missing);
    const visible = await reporterRecords([
      passingEvent(),
      ...suffix.map(diagnostic),
    ]);
    assert.equal(visible.filter(({ type }) => (
      type === 'test:diagnostic'
    )).length, 7);
  }
  for (let index = 0; index < 7; index += 1) {
    const reordered = [...RUNNER_SUFFIX_MESSAGES];
    [reordered[index], reordered[index + 1]] = [
      reordered[index + 1],
      reordered[index],
    ];
    const visible = await reporterRecords([
      passingEvent(),
      ...reordered.map(diagnostic),
    ]);
    assert.equal(visible.at(-1).type, 'test:diagnostic');
  }
  const passthrough = await reporterRecords([
    passingEvent(),
    { type: 'test:stdout', data: { message: 'stdout remains' } },
    { type: 'test:stderr', data: { message: 'stderr remains' } },
    { type: 'test:future', data: {} },
  ]);
  assert.deepEqual(passthrough.slice(1), [
    { type: 'test:stdout', message: 'stdout remains' },
    { type: 'test:stderr', message: 'stderr remains' },
    { type: 'test:unsupported', event_type: 'test:future' },
  ]);
});

test('v45 stable-loads controller reporter and snapshots by content', async () => {
  const authorities = await loadV45AuthoritiesForContract(
    PACKAGE_ROOT,
    'v35-production-red',
  );
  assert.equal(
    sha256(authorities.controllerText),
    CONTROLLER_SOURCE_RECORD.sha256,
  );
  assert.equal(
    Buffer.byteLength(authorities.controllerText),
    CONTROLLER_SOURCE_RECORD.byte_length,
  );
  assert.equal(
    authorities.reporter.source_sha256,
    REPORTER_SOURCE_RECORD.sha256,
  );
  assert.equal(
    authorities.snapshot.sha256,
    SEMANTIC_SNAPSHOT_RECORDS[0].sha256,
  );
  for (const record of [
    CONTROLLER_SOURCE_RECORD,
    REPORTER_SOURCE_RECORD,
    ...SEMANTIC_SNAPSHOT_RECORDS,
  ]) {
    const root = record.path.includes('/snapshots/') ? PACKAGE_ROOT : PACKAGE_ROOT;
    const bytes = await stableReadV45Record(root, record);
    assert.equal(bytes.length, record.byte_length);
  }
});

test('v45 controller request protocol is exact and bounded', async () => {
  const authorities = await loadV45AuthoritiesForContract(
    PACKAGE_ROOT,
    'v35-production-red',
  );
  const laneA = buildV45ControllerRequestForContract({
    lane: 'lane_a',
    packageRoot: PACKAGE_ROOT,
    archiveId: 'v35-production-red',
    reporter: null,
    snapshot: null,
  });
  const laneB = buildV45ControllerRequestForContract({
    lane: 'lane_b',
    packageRoot: PACKAGE_ROOT,
    archiveId: 'v35-production-red',
    reporter: authorities.reporter,
    snapshot: authorities.snapshot,
  });
  for (const requestText of [laneA, laneB]) {
    assert.ok(Buffer.byteLength(requestText) <= 65_536);
    assert.ok(requestText.endsWith('\n'));
    assert.equal(requestText.indexOf('\n'), requestText.length - 1);
    const request = JSON.parse(requestText);
    assert.deepEqual(Object.keys(request), REQUEST_KEYS);
    assert.equal(`${JSON.stringify(request)}\n`, requestText);
    assert.equal(request.expected_exec_path, CAPTURED_EXEC_PATH);
  }
  assert.equal(JSON.parse(laneA).reporter, null);
  assert.deepEqual(
    Object.keys(JSON.parse(laneB).reporter),
    [
      'data_url',
      'source_sha256',
      'source_byte_length',
      'data_url_sha256',
      'data_url_byte_length',
    ],
  );
});

test('v45 controller response protocol is exact and bounded', async () => {
  const result = await sharedSuccess();
  for (const [lane, response] of [
    ['lane_a', result.lane_a],
    ['lane_b', result.lane_b],
  ]) {
    const bytes = Buffer.from(`${JSON.stringify(response)}\n`);
    assert.ok(bytes.length <= 131_072);
    assert.deepEqual(Object.keys(response), RESPONSE_KEYS);
    const inspected = inspectV45ControllerResponseForContract(bytes, {
      archiveId: 'v35-production-red',
      lane,
      outcome: 'success',
      failurePoint: null,
    });
    assert.deepEqual(inspected, response);
    assert.equal(inspected.runtime_exec_path, CAPTURED_EXEC_PATH);
    assert.equal(inspected.tap.actual_exec_path, CAPTURED_EXEC_PATH);
  }
  assert.equal(
    result.lane_b.semantic_protocol.actual_exec_path,
    CAPTURED_EXEC_PATH,
  );

  const expectedSuccessMutationLabels = [
    'lane A wrong runtime_exec_path',
    'lane A wrong tap actual_exec_path',
    'lane A nonnull semantic_protocol',
    'lane B wrong runtime_exec_path',
    'lane B wrong tap actual_exec_path',
    'lane B missing semantic_protocol',
    'lane B null semantic_protocol',
    'lane B array semantic_protocol',
    'lane B extra semantic field',
    'lane B reordered semantic fields',
    ...Object.keys(result.lane_b.semantic_protocol).map(
      (key) => `lane B missing semantic field ${key}`,
    ),
    'lane B wrong semantic field type',
    'lane B wrong semantic sha256',
    'lane B wrong semantic byte_length',
    'lane B wrong semantic actual_exec_path',
    'lane B wrong semantic outcome projection',
  ];
  const wrongExecPath = path.join(
    CAPTURED_NORMAL_TEMP_ROOT,
    'wrong-success-response-node',
  );
  const laneA = result.lane_a;
  const laneB = result.lane_b;
  const semantic = laneB.semantic_protocol;
  const withoutKey = (value, missing) => Object.fromEntries(
    Object.entries(value).filter(([key]) => key !== missing),
  );
  const successResponseMutations = [
    {
      label: 'lane A wrong runtime_exec_path',
      lane: 'lane_a',
      response: { ...laneA, runtime_exec_path: wrongExecPath },
    },
    {
      label: 'lane A wrong tap actual_exec_path',
      lane: 'lane_a',
      response: {
        ...laneA,
        tap: { ...laneA.tap, actual_exec_path: wrongExecPath },
      },
    },
    {
      label: 'lane A nonnull semantic_protocol',
      lane: 'lane_a',
      response: { ...laneA, semantic_protocol: semantic },
    },
    {
      label: 'lane B wrong runtime_exec_path',
      lane: 'lane_b',
      response: { ...laneB, runtime_exec_path: wrongExecPath },
    },
    {
      label: 'lane B wrong tap actual_exec_path',
      lane: 'lane_b',
      response: {
        ...laneB,
        tap: { ...laneB.tap, actual_exec_path: wrongExecPath },
      },
    },
    {
      label: 'lane B missing semantic_protocol',
      lane: 'lane_b',
      response: withoutKey(laneB, 'semantic_protocol'),
    },
    {
      label: 'lane B null semantic_protocol',
      lane: 'lane_b',
      response: { ...laneB, semantic_protocol: null },
    },
    {
      label: 'lane B array semantic_protocol',
      lane: 'lane_b',
      response: { ...laneB, semantic_protocol: [] },
    },
    {
      label: 'lane B extra semantic field',
      lane: 'lane_b',
      response: {
        ...laneB,
        semantic_protocol: { ...semantic, extra: true },
      },
    },
    {
      label: 'lane B reordered semantic fields',
      lane: 'lane_b',
      response: {
        ...laneB,
        semantic_protocol: Object.fromEntries(
          Object.entries(semantic).reverse(),
        ),
      },
    },
    ...Object.keys(semantic).map((missing) => ({
      label: `lane B missing semantic field ${missing}`,
      lane: 'lane_b',
      response: {
        ...laneB,
        semantic_protocol: withoutKey(semantic, missing),
      },
    })),
    {
      label: 'lane B wrong semantic field type',
      lane: 'lane_b',
      response: {
        ...laneB,
        semantic_protocol: {
          ...semantic,
          tests: `${semantic.tests}`,
        },
      },
    },
    {
      label: 'lane B wrong semantic sha256',
      lane: 'lane_b',
      response: {
        ...laneB,
        semantic_protocol: {
          ...semantic,
          sha256: `sha256:${'0'.repeat(64)}`,
        },
      },
    },
    {
      label: 'lane B wrong semantic byte_length',
      lane: 'lane_b',
      response: {
        ...laneB,
        semantic_protocol: {
          ...semantic,
          byte_length: semantic.byte_length + 1,
        },
      },
    },
    {
      label: 'lane B wrong semantic actual_exec_path',
      lane: 'lane_b',
      response: {
        ...laneB,
        semantic_protocol: {
          ...semantic,
          actual_exec_path: wrongExecPath,
        },
      },
    },
    {
      label: 'lane B wrong semantic outcome projection',
      lane: 'lane_b',
      response: {
        ...laneB,
        semantic_protocol: {
          ...semantic,
          pass: semantic.pass + 1,
          fail: semantic.fail - 1,
        },
      },
    },
  ];
  assert.deepEqual(
    successResponseMutations.map(({ label }) => label),
    expectedSuccessMutationLabels,
    'success response mutation matrix is incomplete',
  );
  for (const { label, lane, response } of successResponseMutations) {
    assert.throws(
      () => inspectV45ControllerResponseForContract(
        Buffer.from(`${JSON.stringify(response)}\n`),
        {
          archiveId: 'v35-production-red',
          lane,
          outcome: 'success',
          failurePoint: null,
        },
      ),
      /(?:controller response|tap receipt|semantic receipt) is invalid/,
      label,
    );
  }
});

test('v45 public options are closed data and parent TMPDIR never changes', async () => {
  const before = envDescriptor();
  const pending = replayVerifiedArchivedRedWithControllerIsolation(
    PACKAGE_ROOT,
    'v36-own-key-red',
  );
  assert.deepEqual(envDescriptor(), before);
  await Promise.resolve();
  assert.deepEqual(envDescriptor(), before);
  const result = await pending;
  assert.equal(result.outcome, 'success');
  assert.deepEqual(envDescriptor(), before);

  const invalid = [
    {},
    { snapshotRoot: PACKAGE_ROOT, extra: true },
    Object.create({ snapshotRoot: PACKAGE_ROOT }),
    new Proxy({ snapshotRoot: PACKAGE_ROOT }, {}),
  ];
  const accessor = {};
  Object.defineProperty(accessor, 'snapshotRoot', {
    enumerable: true,
    get() {
      throw new Error('accessor must not run');
    },
  });
  invalid.push(accessor);
  const symbol = { snapshotRoot: PACKAGE_ROOT };
  symbol[Symbol('hostile')] = true;
  invalid.push(symbol);
  for (const options of invalid) {
    await assert.rejects(
      replayVerifiedArchivedRedWithControllerIsolation(
        PACKAGE_ROOT,
        'v35-production-red',
        options,
      ),
      /replay options are invalid/,
    );
  }

  const privateParent = await mkdtemp(path.join(
    CAPTURED_NORMAL_TEMP_ROOT,
    'ai-sdlc-v45-private-contract-',
  ));
  const childSource = [
    "const before=Object.getOwnPropertyDescriptor(process.env,'TMPDIR')??null;",
    "const m=await import('./tests/helpers/",
    "writing-ai-requirements-v45-controller-isolation.mjs');",
    'const r=await m.replayVerifiedArchivedRedWithControllerIsolation(',
    "process.cwd(),'v35-production-red');",
    "const after=Object.getOwnPropertyDescriptor(process.env,'TMPDIR')??null;",
    'console.log(JSON.stringify({before,after,',
    'parent:r.invocation_parent.temporary_root}));',
  ].join('');
  try {
    for (const privateValue of [null, privateParent]) {
      const environment = { ...process.env };
      if (privateValue === null) delete environment.TMPDIR;
      else environment.TMPDIR = privateValue;
      const child = spawnSync(
        CAPTURED_EXEC_PATH,
        ['--input-type=module', '--eval', childSource],
        {
          cwd: PACKAGE_ROOT,
          encoding: 'utf8',
          env: environment,
          timeout: 30_000,
          maxBuffer: 10 * 1024 * 1024,
          windowsHide: true,
        },
      );
      assert.equal(child.status, 0, child.stderr);
      assert.equal(child.stderr, '');
      const receipt = JSON.parse(child.stdout);
      assert.deepEqual(receipt.after, receipt.before);
      if (privateValue === null) assert.equal(receipt.before, null);
      else assert.ok(strictDescendant(privateParent, receipt.parent));
    }
  } finally {
    await rm(privateParent, { recursive: true, force: true });
  }
});

test('v45 lane A always uses a captured-exec controller wrapper', async () => {
  const result = await sharedSuccess();
  assert.deepEqual(result.lane_a.child_calls, {
    tap: 1,
    semantic: 0,
    extra_tap: 0,
  });
  assert.equal(result.runtime_exec_path, CAPTURED_EXEC_PATH);
  assert.equal(result.lane_a.runtime_exec_path, CAPTURED_EXEC_PATH);
  assert.equal(result.lane_a.tap.actual_exec_path, CAPTURED_EXEC_PATH);
  assert.deepEqual(result.lane_a.sequence, [
    'lane_a_controller_started',
    'lane_a_tap_returned',
    'lane_a_root_absent',
  ]);
});

test('v45 lane B owns semantic TAP and three tree verifications', async () => {
  const result = await sharedSuccess();
  assert.deepEqual(result.lane_b.child_calls, {
    tap: 0,
    semantic: 1,
    extra_tap: 1,
  });
  assert.equal(result.lane_b.runtime_exec_path, CAPTURED_EXEC_PATH);
  assert.equal(
    result.lane_b.semantic_protocol.actual_exec_path,
    CAPTURED_EXEC_PATH,
  );
  assert.equal(result.lane_b.tap.actual_exec_path, CAPTURED_EXEC_PATH);
  assert.deepEqual(
    result.lane_b.tree_verifications.map(({ phase }) => phase),
    [
      'before_semantic_child',
      'after_semantic_child',
      'after_extra_tap_child',
    ],
  );
  assert.ok(result.lane_b.tree_verifications.every(
    ({ file_count: count }) => count === 21,
  ));
});

test('v45 starts lane B only after lane A returned and was absent', async () => {
  const result = await sharedSuccess();
  assert.deepEqual(result.sequence, [
    'invocation_parent_created',
    'lane_a_started',
    'lane_a_returned',
    'lane_a_root_absent',
    'lane_b_started',
    'lane_b_returned',
    'lane_b_root_absent',
    'invocation_parent_absent',
  ]);
  assert.ok(strictDescendant(
    result.invocation_parent.temporary_root,
    result.lane_a.temporary_root,
  ));
  assert.ok(strictDescendant(
    result.invocation_parent.temporary_root,
    result.lane_b.temporary_root,
  ));
  await Promise.all([
    assertAbsent(result.lane_a.temporary_root),
    assertAbsent(result.lane_b.temporary_root),
    assertAbsent(result.invocation_parent.temporary_root),
  ]);
});

test('v45 concurrent calls and unrelated temp data remain independent', async () => {
  const before = envDescriptor();
  const pending = [
    'v35-production-red',
    'v36-own-key-red',
    'v37-fixed-error-red',
  ].map((archiveId) => (
    replayVerifiedArchivedRedWithControllerIsolation(
      PACKAGE_ROOT,
      archiveId,
    )
  ));
  const foreignWorkerSource = [
    "import {mkdtempSync,readdirSync,writeFileSync} from 'node:fs';",
    "import path from 'node:path';",
    'const normal=process.env.V45_NORMAL_TEMP_ROOT;',
    'const deadline=Date.now()+10000;',
    'let observed;',
    'while(Date.now()<deadline){',
    " observed=readdirSync(normal).find((name)=>name.startsWith(",
    "  'ai-sdlc-v45-invocation-'));",
    ' if(observed!==undefined)break;',
    ' await new Promise((resolve)=>setTimeout(resolve,1));',
    '}',
    "if(observed===undefined)throw new Error('active invocation not observed');",
    "const root=mkdtempSync(path.join(normal,'ai-sdlc-v45-foreign-'));",
    "writeFileSync(path.join(root,'sentinel.txt'),'foreign-data',{flag:'wx'});",
    'process.stdout.write(JSON.stringify({root,observed})+"\\n");',
  ].join('');
  const foreignWorker = spawn(
    CAPTURED_EXEC_PATH,
    ['--input-type=module', '--eval', foreignWorkerSource],
    {
      cwd: PACKAGE_ROOT,
      env: {
        PATH: path.dirname(CAPTURED_EXEC_PATH),
        LANG: 'C',
        LC_ALL: 'C',
        TZ: 'UTC',
        PWD: PACKAGE_ROOT,
        TMPDIR: CAPTURED_NORMAL_TEMP_ROOT,
        V45_NORMAL_TEMP_ROOT: CAPTURED_NORMAL_TEMP_ROOT,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    },
  );
  const foreign = await collectSpawnedJson(foreignWorker);
  const foreignRoot = foreign.root;
  const sentinel = path.join(foreignRoot, 'sentinel.txt');
  try {
    assert.match(foreign.observed, /^ai-sdlc-v45-invocation-/);
    assert.deepEqual(envDescriptor(), before);
    const results = await Promise.all(pending);
    assert.deepEqual(envDescriptor(), before);
    assert.equal(await readFile(sentinel, 'utf8'), 'foreign-data');
    const roots = results.flatMap((result) => [
      result.invocation_parent.temporary_root,
      result.lane_a.temporary_root,
      result.lane_b.temporary_root,
    ]);
    assert.equal(new Set(roots).size, 9);
    assert.ok(roots.every((root) => root !== foreignRoot));
    await Promise.all(roots.map(assertAbsent));
  } finally {
    await rm(foreignRoot, { recursive: true, force: true });
  }
});

test('v45 live parent execPath drift cannot affect controllers or children', async () => {
  const descriptor = Object.getOwnPropertyDescriptor(process, 'execPath');
  assert.equal(descriptor.configurable, true);
  try {
    Object.defineProperty(process, 'execPath', {
      ...descriptor,
      value: path.join(CAPTURED_NORMAL_TEMP_ROOT, 'v45-decoy-node'),
    });
    const result = await replayVerifiedArchivedRedWithControllerIsolation(
      PACKAGE_ROOT,
      'v35-production-red',
    );
    assert.deepEqual([
      result.runtime_exec_path,
      result.lane_a.runtime_exec_path,
      result.lane_a.tap.actual_exec_path,
      result.lane_b.runtime_exec_path,
      result.lane_b.semantic_protocol.actual_exec_path,
      result.lane_b.tap.actual_exec_path,
    ], Array(6).fill(CAPTURED_EXEC_PATH));
  } finally {
    Object.defineProperty(process, 'execPath', descriptor);
  }
  assert.equal(process.execPath, CAPTURED_EXEC_PATH);
});

test('v45 fixed controller failures clean roots and allow later success', async () => {
  const [v35Authorities, v36Authorities] = await Promise.all([
    loadV45AuthoritiesForContract(PACKAGE_ROOT, 'v35-production-red'),
    loadV45AuthoritiesForContract(PACKAGE_ROOT, 'v36-own-key-red'),
  ]);
  const hostileParent = await mkdtemp(path.join(
    CAPTURED_NORMAL_TEMP_ROOT,
    'ai-sdlc-v45-fixed-fail-closed-',
  ));
  try {
    const prematureSemanticFailure =
      buildV45ControllerRequestForContract({
        lane: 'lane_b',
        packageRoot: PACKAGE_ROOT,
        archiveId: 'v35-production-red',
        reporter: v35Authorities.reporter,
        snapshot: v36Authorities.snapshot,
        failurePoint: 'lane_b_tap',
      });
    const rejected = runV45ControllerBytesForContract({
      packageRoot: PACKAGE_ROOT,
      invocationParent: hostileParent,
      controllerText: v35Authorities.controllerText,
      requestBytes: prematureSemanticFailure,
    });
    assert.notEqual(
      rejected.status,
      0,
      'a semantic mismatch before lane_b_tap must not be accepted',
    );
    assert.equal(rejected.stdout.length, 0);
  } finally {
    await rm(hostileParent, { recursive: true, force: true });
  }

  for (const failurePoint of [
    'lane_a_tap',
    'lane_b_semantic',
    'lane_b_tap',
  ]) {
    const receipt = await exerciseV45FixedControllerFailureForContract(
      PACKAGE_ROOT,
      'v35-production-red',
      failurePoint,
    );
    assert.equal(receipt.outcome, 'fixed_failure');
    const failedLane = failurePoint === 'lane_a_tap'
      ? receipt.lane_a
      : receipt.lane_b;
    const expected = FIXED_FAILURE_EXPECTATIONS[failurePoint];
    assert.equal(failedLane.outcome, 'fixed_failure');
    assert.equal(failedLane.real_child_returned, true);
    assert.equal(failedLane.error_message, expected.error_message);
    assert.deepEqual(failedLane.child_calls, expected.child_calls);
    assert.deepEqual(failedLane.sequence, expected.sequence);
    assert.deepEqual(
      failedLane.tree_verifications.map(({ phase }) => phase),
      expected.tree_phases,
    );
    assert.equal(failedLane.runtime_exec_path, CAPTURED_EXEC_PATH);
    if (failurePoint === 'lane_b_tap') {
      assert.equal(
        failedLane.semantic_protocol.actual_exec_path,
        CAPTURED_EXEC_PATH,
      );
    } else {
      assert.equal(failedLane.semantic_protocol, null);
    }
    const expectedLane = failurePoint === 'lane_a_tap'
      ? 'lane_a'
      : 'lane_b';
    assert.deepEqual(
      inspectV45ControllerResponseForContract(
        Buffer.from(`${JSON.stringify(failedLane)}\n`),
        {
          archiveId: 'v35-production-red',
          lane: expectedLane,
          outcome: 'fixed_failure',
          failurePoint,
        },
      ),
      failedLane,
    );
    const fixedMutations = [
      {
        ...failedLane,
        error_message: `${failedLane.error_message}:wrong`,
      },
      {
        ...failedLane,
        child_calls: {
          ...failedLane.child_calls,
          extra_tap: failedLane.child_calls.extra_tap + 1,
        },
      },
      {
        ...failedLane,
        sequence: failedLane.sequence.slice(0, -1),
      },
      {
        ...failedLane,
        tree_verifications: failedLane.tree_verifications.length === 0
          ? [{
            phase: 'unexpected',
            manifest_sha256: `sha256:${'0'.repeat(64)}`,
            manifest_byte_length: 0,
            file_count: 0,
          }]
          : failedLane.tree_verifications.slice(0, -1),
      },
      {
        ...failedLane,
        runtime_exec_path: path.join(
          CAPTURED_NORMAL_TEMP_ROOT,
          'wrong-fixed-node',
        ),
      },
    ];
    for (const mutation of fixedMutations) {
      assert.throws(() => inspectV45ControllerResponseForContract(
        Buffer.from(`${JSON.stringify(mutation)}\n`),
        {
          archiveId: 'v35-production-red',
          lane: expectedLane,
          outcome: 'fixed_failure',
          failurePoint,
        },
      ));
    }
    const roots = [
      receipt.invocation_parent.temporary_root,
      receipt.lane_a.temporary_root,
      receipt.lane_b?.temporary_root,
    ].filter(Boolean);
    await Promise.all(roots.map(assertAbsent));
  }
  const later = await replayVerifiedArchivedRedWithControllerIsolation(
    PACKAGE_ROOT,
    'v35-production-red',
  );
  assert.equal(later.outcome, 'success');
});

test('v45 rejects controller request response and environment mutations', async () => {
  const authorities = await loadV45AuthoritiesForContract(
    PACKAGE_ROOT,
    'v35-production-red',
  );
  const invocationParent = await mkdtemp(path.join(
    CAPTURED_NORMAL_TEMP_ROOT,
    'ai-sdlc-v45-protocol-',
  ));
  try {
    const validText = buildV45ControllerRequestForContract({
      lane: 'lane_a',
      packageRoot: PACKAGE_ROOT,
      archiveId: 'v35-production-red',
      reporter: null,
      snapshot: null,
    });
    const validLaneBText = buildV45ControllerRequestForContract({
      lane: 'lane_b',
      packageRoot: PACKAGE_ROOT,
      archiveId: 'v35-production-red',
      reporter: authorities.reporter,
      snapshot: authorities.snapshot,
    });
    const parsed = JSON.parse(validText);
    const wrongExec = {
      ...parsed,
      expected_exec_path: path.join(
        CAPTURED_NORMAL_TEMP_ROOT,
        'wrong-node',
      ),
    };
    const extra = { ...parsed, extra: true };
    const requestMutations = new Map([
      ...REQUEST_KEYS.map((missing) => [
        `missing ${missing}`,
        `${JSON.stringify(Object.fromEntries(
          Object.entries(parsed).filter(([key]) => key !== missing),
        ))}\n`,
      ]),
      ['extra key', `${JSON.stringify(extra)}\n`],
      [
        'reordered keys',
        `${JSON.stringify(Object.fromEntries(
          Object.entries(parsed).reverse(),
        ))}\n`,
      ],
      [
        'duplicate raw key',
        validText.replace(
          '{"protocol":',
          '{"protocol":"duplicate","protocol":',
        ),
      ],
      ['missing LF', validText.slice(0, -1)],
      ['extra LF', `${validText}\n`],
      ['CRLF', validText.replace(/\n$/, '\r\n')],
      ['NUL', `${validText.slice(0, -1)}\0\n`],
      ['noncanonical space', validText.replace('{', '{ ')],
      ['wrong executable', `${JSON.stringify(wrongExec)}\n`],
      [
        'wrong lane',
        `${JSON.stringify({ ...parsed, lane: 'lane_c' })}\n`,
      ],
      [
        'wrong protocol type',
        `${JSON.stringify({ ...parsed, protocol: 1 })}\n`,
      ],
      [
        'wrong package root type',
        `${JSON.stringify({ ...parsed, package_root: {} })}\n`,
      ],
      [
        'wrong archive type',
        `${JSON.stringify({ ...parsed, archive_id: [] })}\n`,
      ],
      [
        'wrong reporter lane A type',
        `${JSON.stringify({ ...parsed, reporter: {} })}\n`,
      ],
      [
        'wrong failure point type',
        `${JSON.stringify({ ...parsed, failure_point: 1 })}\n`,
      ],
      [
        'wrong lane B reporter shape',
        `${JSON.stringify({
          ...JSON.parse(validLaneBText),
          reporter: { ...authorities.reporter, source_byte_length: 'x' },
        })}\n`,
      ],
      [
        'wrong lane B snapshot shape',
        `${JSON.stringify({
          ...JSON.parse(validLaneBText),
          snapshot: [],
        })}\n`,
      ],
      ['oversized', Buffer.alloc(65_537, 0x61)],
    ]);
    for (const [label, requestBytes] of requestMutations) {
      const processResult = runV45ControllerBytesForContract({
        packageRoot: PACKAGE_ROOT,
        invocationParent,
        controllerText: authorities.controllerText,
        requestBytes,
      });
      assert.notEqual(processResult.status, 0, label);
      assert.equal(processResult.stdout.length, 0, label);
    }

    const hostileEnvironment = {
      PATH: path.dirname(CAPTURED_EXEC_PATH),
      LANG: 'C',
      LC_ALL: 'C',
      TZ: 'UTC',
      PWD: PACKAGE_ROOT,
      TMPDIR: invocationParent,
      NODE_OPTIONS: '--trace-warnings',
    };
    const hostile = spawnSync(
      CAPTURED_EXEC_PATH,
      ['--input-type=module', '--eval', authorities.controllerText],
      {
        cwd: PACKAGE_ROOT,
        encoding: null,
        env: hostileEnvironment,
        input: validText,
        timeout: 30_000,
        maxBuffer: 131_072,
        windowsHide: true,
      },
    );
    assert.notEqual(hostile.status, 0);
    assert.equal(hostile.stdout.length, 0);

    const validResponse = (await sharedSuccess()).lane_a;
    const validResponseText = `${JSON.stringify(validResponse)}\n`;
    const responseMutations = new Map([
      ...RESPONSE_KEYS.map((missing) => [
        `missing ${missing}`,
        Buffer.from(`${JSON.stringify(Object.fromEntries(
          Object.entries(validResponse).filter(([key]) => key !== missing),
        ))}\n`),
      ]),
      [
        'extra key',
        Buffer.from(`${JSON.stringify({ ...validResponse, extra: true })}\n`),
      ],
      [
        'reordered keys',
        Buffer.from(`${JSON.stringify(
          Object.fromEntries(Object.entries(validResponse).reverse()),
        )}\n`),
      ],
      [
        'duplicate raw key',
        Buffer.from(validResponseText.replace(
          '{"protocol":',
          '{"protocol":"duplicate","protocol":',
        )),
      ],
      ['missing LF', Buffer.from(JSON.stringify(validResponse))],
      ['extra LF', Buffer.from(`${validResponseText}\n`)],
      ['CRLF', Buffer.from(validResponseText.replace(/\n$/, '\r\n'))],
      ['NUL', Buffer.from(`${validResponseText.slice(0, -1)}\0\n`)],
      ['noncanonical space', Buffer.from(validResponseText.replace('{', '{ '))],
      [
        'wrong lane',
        Buffer.from(`${JSON.stringify({ ...validResponse, lane: 'lane_b' })}\n`),
      ],
      [
        'wrong outcome',
        Buffer.from(`${JSON.stringify({
          ...validResponse,
          outcome: 'fixed_failure',
        })}\n`),
      ],
      [
        'wrong runtime type',
        Buffer.from(`${JSON.stringify({
          ...validResponse,
          runtime_version: 1,
        })}\n`),
      ],
      [
        'wrong child calls shape',
        Buffer.from(`${JSON.stringify({
          ...validResponse,
          child_calls: [],
        })}\n`),
      ],
      [
        'wrong child calls type',
        Buffer.from(`${JSON.stringify({
          ...validResponse,
          child_calls: { tap: '1', semantic: 0, extra_tap: 0 },
        })}\n`),
      ],
      [
        'wrong sequence shape',
        Buffer.from(`${JSON.stringify({
          ...validResponse,
          sequence: {},
        })}\n`),
      ],
      [
        'wrong tap shape',
        Buffer.from(`${JSON.stringify({ ...validResponse, tap: {} })}\n`),
      ],
      [
        'wrong tree shape',
        Buffer.from(`${JSON.stringify({
          ...validResponse,
          tree_verifications: {},
        })}\n`),
      ],
      ['oversized', Buffer.alloc(131_073, 0x61)],
    ]);
    for (const [label, bytes] of responseMutations) {
      assert.throws(() => inspectV45ControllerResponseForContract(bytes, {
        archiveId: 'v35-production-red',
        lane: 'lane_a',
        outcome: 'success',
        failurePoint: null,
      }), /(?:controller response|child calls|tap receipt|tree receipts) is invalid/,
      label);
    }
  } finally {
    await rm(invocationParent, { recursive: true, force: true });
  }
});

test('v45 rejects controller source path type and content mutations', async () => {
  const root = await mkdtemp(path.join(
    CAPTURED_NORMAL_TEMP_ROOT,
    'ai-sdlc-v45-source-',
  ));
  const relativePath = 'nested/controller.mjs';
  const target = path.join(root, relativePath);
  const bytes = Buffer.from('export default 1;\n');
  const record = {
    path: relativePath,
    sha256: sha256(bytes),
    byte_length: bytes.length,
  };
  try {
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, bytes, { flag: 'wx' });
    const refreshed = new Date('2041-02-03T04:05:06.000Z');
    await utimes(target, refreshed, refreshed);
    assert.deepEqual(await stableReadV45Record(root, record), bytes);

    await writeFile(target, Buffer.from('export default 2;\n'));
    await assert.rejects(
      stableReadV45Record(root, record),
      /identity is invalid/,
    );
    await unlink(target);
    await symlink(path.join(PACKAGE_ROOT, REPORTER_SOURCE_RECORD.path), target);
    await assert.rejects(
      stableReadV45Record(root, record),
      /identity is invalid/,
    );
    await unlink(target);
    await mkdir(target);
    await assert.rejects(
      stableReadV45Record(root, record),
      /identity is invalid/,
    );
    await assert.rejects(
      stableReadV45Record(root, {
        ...record,
        path: '../controller.mjs',
      }),
      /identity is invalid/,
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('v45 rejects semantic protocol snapshot and suffix mutations', async () => {
  const snapshotRoot = await mkdtemp(path.join(
    CAPTURED_NORMAL_TEMP_ROOT,
    'ai-sdlc-v45-snapshot-',
  ));
  const snapshotRecord = SEMANTIC_SNAPSHOT_RECORDS[0];
  const snapshotTarget = path.join(snapshotRoot, snapshotRecord.path);
  try {
    await mkdir(path.dirname(snapshotTarget), { recursive: true });
    const original = await readFile(path.join(PACKAGE_ROOT, snapshotRecord.path));
    const mutation = Buffer.from(original);
    mutation[0] ^= 1;
    await writeFile(snapshotTarget, mutation, { flag: 'wx' });
    await assert.rejects(
      replayVerifiedArchivedRedWithControllerIsolation(
        PACKAGE_ROOT,
        'v35-production-red',
        { snapshotRoot },
      ),
      /semantic snapshot identity is invalid/,
    );

    const missing = await reporterRecords([
      passingEvent(),
      ...RUNNER_SUFFIX_MESSAGES.slice(0, -1).map(diagnostic),
    ]);
    assert.equal(
      missing.filter(({ type }) => type === 'test:diagnostic').length,
      7,
    );
    const reorderedMessages = [...RUNNER_SUFFIX_MESSAGES];
    [reorderedMessages[0], reorderedMessages[1]] = [
      reorderedMessages[1],
      reorderedMessages[0],
    ];
    const reordered = await reporterRecords([
      passingEvent(),
      ...reorderedMessages.map(diagnostic),
    ]);
    assert.equal(
      reordered.filter(({ type }) => type === 'test:diagnostic').length,
      8,
    );

    const authorities = await loadV45AuthoritiesForContract(
      PACKAGE_ROOT,
      'v35-production-red',
    );
    const invocationParent = await mkdtemp(path.join(
      CAPTURED_NORMAL_TEMP_ROOT,
      'ai-sdlc-v45-semantic-protocol-',
    ));
    try {
      const runReporter = (reporter) => {
        const request = buildV45ControllerRequestForContract({
          lane: 'lane_b',
          packageRoot: PACKAGE_ROOT,
          archiveId: 'v35-production-red',
          reporter,
          snapshot: authorities.snapshot,
        });
        return runV45ControllerBytesForContract({
          packageRoot: PACKAGE_ROOT,
          invocationParent,
          controllerText: authorities.controllerText,
          requestBytes: request,
        });
      };
      const baseline = runReporter(authorities.reporter);
      assert.equal(baseline.status, 0, baseline.stderr.toString());
      assert.equal(baseline.stderr.length, 0);
      const baselineResponse = inspectV45ControllerResponseForContract(
        baseline.stdout,
        {
          archiveId: 'v35-production-red',
          lane: 'lane_b',
          outcome: 'success',
          failurePoint: null,
        },
      );
      await assertAbsent(baselineResponse.temporary_root);

      const suffixMutations = new Map();
      for (let index = 0; index < 8; index += 1) {
        suffixMutations.set(
          `missing suffix index ${index}`,
          `presentation.splice(presentation.length - 8 + ${index}, 1);`,
        );
      }
      for (let index = 0; index < 7; index += 1) {
        suffixMutations.set(
          `reordered suffix indices ${index}/${index + 1}`,
          [
            `[presentation[presentation.length - 8 + ${index}],`,
            ` presentation[presentation.length - 8 + ${index + 1}]] =`,
            `[presentation[presentation.length - 8 + ${index + 1}],`,
            ` presentation[presentation.length - 8 + ${index}]];`,
          ].join(''),
        );
      }
      suffixMutations.set(
        'extra terminal diagnostic',
        "presentation.push({type:'test:diagnostic',"
          + "data:{message:'extra terminal diagnostic'}});",
      );
      suffixMutations.set(
        'nonterminal suffix',
        "presentation.push({type:'test:future',data:{}});",
      );
      suffixMutations.set(
        'same-shaped user collision before terminal suffix',
        [
          'presentation.splice(presentation.length - 8, 0,',
          ' ...presentation.slice(-8).map(({type,data}) =>',
          ' ({type,data:{...data}})));',
        ].join(''),
      );
      for (const [label, statement] of suffixMutations) {
        const rejected = runReporter(reporterWithPresentationMutation(
          authorities.reporter,
          statement,
        ));
        assert.notEqual(rejected.status, 0, label);
        assert.equal(rejected.stdout.length, 0, label);
      }

      const hostileReporter = {
        ...authorities.reporter,
        source_sha256: `sha256:${'0'.repeat(64)}`,
      };
      const request = buildV45ControllerRequestForContract({
        lane: 'lane_b',
        packageRoot: PACKAGE_ROOT,
        archiveId: 'v35-production-red',
        reporter: hostileReporter,
        snapshot: authorities.snapshot,
      });
      const controller = runV45ControllerBytesForContract({
        packageRoot: PACKAGE_ROOT,
        invocationParent,
        controllerText: authorities.controllerText,
        requestBytes: request,
      });
      assert.notEqual(controller.status, 0);
      assert.equal(controller.stdout.length, 0);
    } finally {
      await rm(invocationParent, { recursive: true, force: true });
    }
  } finally {
    await rm(snapshotRoot, { recursive: true, force: true });
  }
});

test('v45 copied package with refreshed mtimes remains eighteen of eighteen', async () => {
  if (MTIME_COPY_CHILD) {
    assert.equal(PACKAGE_ROOT, await realpath(process.cwd()));
    assert.equal(CAPTURED_RUNTIME_VERSION, process.versions.node);
    return;
  }
  const copyParent = await mkdtemp(path.join(
    CAPTURED_NORMAL_TEMP_ROOT,
    'ai-sdlc-v45-mtime-copy-',
  ));
  const copiedRoot = path.join(copyParent, 'package');
  try {
    await cp(PACKAGE_ROOT, copiedRoot, {
      recursive: true,
      verbatimSymlinks: true,
    });
    await refreshRegularFileMtimes(copiedRoot);
    const childEnvironment = {
      PATH: path.dirname(CAPTURED_EXEC_PATH),
      LANG: 'C',
      LC_ALL: 'C',
      TZ: 'UTC',
      PWD: copiedRoot,
      TMPDIR: CAPTURED_NORMAL_TEMP_ROOT,
      AI_SDLC_V45_MTIME_COPY_CHILD: '1',
    };
    const child = spawnSync(
      CAPTURED_EXEC_PATH,
      ['--test', '--test-reporter=tap', CONTRACT_PATH],
      {
        cwd: copiedRoot,
        encoding: 'utf8',
        env: childEnvironment,
        timeout: 120_000,
        maxBuffer: 20 * 1024 * 1024,
        windowsHide: true,
      },
    );
    assert.equal(child.status, 0, child.stderr || child.stdout);
    assert.equal(child.signal, null);
    assert.equal(child.stderr, '');
    for (const [field, expected] of Object.entries({
      tests: 18,
      pass: 18,
      fail: 0,
      skipped: 0,
      todo: 0,
    })) {
      assert.match(child.stdout, new RegExp(`^# ${field} ${expected}$`, 'm'));
    }
  } finally {
    await rm(copyParent, { recursive: true, force: true });
  }
});

test('v45 aggregate binds final evidence without live mtime authority', async () => {
  const aggregate = await readJson(AGGREGATE_PATH);
  assert.equal(aggregate.evidence_version, 45);
  assert.equal(aggregate.status, 'controller_isolation_verified');
  assert.equal(aggregate.authority, 'content_hash_and_length_only');
  assert.deepEqual(aggregate.verification.current_contract, {
    tests: 18,
    pass: 18,
    fail: 0,
    skipped: 0,
    todo: 0,
  });
  assert.deepEqual(
    aggregate.diagnostic_probe.raw_trailing_event_vector,
    EXACT_TRAILING_EVENT_VECTOR,
  );
  assert.equal(
    aggregate.controller_protocol.fixed_failure_classification,
    'exact_marker_observed_calls_sequence_tree_and_semantic_state',
  );
  assert.deepEqual(
    Object.keys(aggregate.fixed_failure_cleanup),
    ['collector', 'collected_at', 'receipts'],
  );
  await assertFileRecord(
    PACKAGE_ROOT,
    aggregate.fixed_failure_cleanup.collector,
  );
  const collectorSource = await readFile(
    path.join(
      PACKAGE_ROOT,
      aggregate.fixed_failure_cleanup.collector.path,
    ),
    'utf8',
  );
  assert.match(
    collectorSource,
    /exerciseV45FixedControllerFailureForContract/,
  );
  assert.match(
    collectorSource,
    /replayVerifiedArchivedRedWithControllerIsolation/,
  );
  assert.equal(aggregate.fixed_failure_cleanup.receipts.length, 3);
  for (const receipt of aggregate.fixed_failure_cleanup.receipts) {
    const expected = FIXED_FAILURE_EXPECTATIONS[receipt.failure_point];
    assert.ok(expected);
    assert.deepEqual(Object.keys(receipt), [
      'failure_point',
      'error_marker',
      'error_message',
      'controller_response',
      'invocation_parent',
      'caller_tmpdir',
      'queued_success',
    ]);
    assert.equal(
      receipt.error_marker,
      expected.error_message.split(':', 1)[0],
    );
    assert.equal(receipt.error_message, expected.error_message);
    const response = receipt.controller_response;
    assert.deepEqual(Object.keys(response), RESPONSE_KEYS);
    assert.equal(response.error_message, expected.error_message);
    assert.deepEqual(response.child_calls, expected.child_calls);
    assert.deepEqual(response.sequence, expected.sequence);
    assert.deepEqual(
      response.tree_verifications.map(({ phase }) => phase),
      expected.tree_phases,
    );
    assert.ok(path.isAbsolute(response.runtime_exec_path));
    assert.equal(response.root_absent_after_return, true);
    await assertAbsent(response.temporary_root);
    if (response.semantic_protocol !== null) {
      assert.equal(
        response.semantic_protocol.actual_exec_path,
        response.runtime_exec_path,
      );
    }
    assert.equal(receipt.invocation_parent.root_absent_after_return, true);
    await assertAbsent(receipt.invocation_parent.temporary_root);
    assert.deepEqual(
      Object.keys(receipt.caller_tmpdir),
      ['before', 'after', 'unchanged'],
    );
    assert.equal(receipt.caller_tmpdir.unchanged, true);
    assert.deepEqual(
      receipt.caller_tmpdir.after,
      receipt.caller_tmpdir.before,
    );

    const queued = receipt.queued_success;
    assert.equal(queued.queued, true);
    assert.equal(queued.outcome, 'success');
    assert.deepEqual(queued.sequence, [
      'invocation_parent_created',
      'lane_a_started',
      'lane_a_returned',
      'lane_a_root_absent',
      'lane_b_started',
      'lane_b_returned',
      'lane_b_root_absent',
      'invocation_parent_absent',
    ]);
    assert.ok(path.isAbsolute(queued.runtime_exec_path));
    assert.equal(queued.lane_a.runtime_exec_path, queued.runtime_exec_path);
    assert.equal(
      queued.lane_a.tap.actual_exec_path,
      queued.runtime_exec_path,
    );
    assert.equal(queued.lane_b.runtime_exec_path, queued.runtime_exec_path);
    assert.equal(
      queued.lane_b.semantic_protocol.actual_exec_path,
      queued.runtime_exec_path,
    );
    assert.equal(
      queued.lane_b.tap.actual_exec_path,
      queued.runtime_exec_path,
    );
    for (const rootReceipt of [
      queued.lane_a,
      queued.lane_b,
      queued.invocation_parent,
    ]) {
      assert.equal(rootReceipt.root_absent_after_return, true);
      await assertAbsent(rootReceipt.temporary_root);
    }
  }
  const selected = await collectV45Files(PACKAGE_ROOT);
  assert.deepEqual(
    aggregate.files.map(({ path: recordPath }) => recordPath),
    selected,
  );
  for (const record of aggregate.files) {
    assert.deepEqual(Object.keys(record), ['path', 'sha256', 'byte_length']);
    await assertFileRecord(PACKAGE_ROOT, record);
  }
  const serialized = JSON.stringify(aggregate);
  assert.equal(serialized.includes('mtime'), false);
  assert.equal(serialized.includes('birthtime'), false);
});
