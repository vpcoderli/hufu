import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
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
import path from 'node:path';
import test from 'node:test';

import semanticReporter, {
  CANCELLED_FAILURE_TYPES,
  RUNNER_SUFFIX_LABELS,
} from '../helpers/writing-ai-requirements-v46-semantic-reporter.mjs';
import {
  ARCHIVED_RED_DESCRIPTORS,
  AUTHORITY_ENTRYPOINTS,
  AUTHORITY_GRAPH_SHA256,
  AUTHORITY_MODULES,
  CAPTURED_EXEC_PATH,
  CAPTURED_NORMAL_TEMP_ROOT,
  CAPTURED_RUNTIME_VERSION,
  CONTROLLER_SOURCE_RECORD,
  REPORTER_SOURCE_RECORD,
  SEMANTIC_SNAPSHOT_RECORDS,
  V45_FINAL_SEAL_RECORD,
  buildV46ControllerRequestForContract,
  createV46AuthorityForContract,
  exerciseV46FixedControllerFailureForContract,
  inspectV46ControllerResponseForContract,
  loadV46AuthoritiesForContract,
  removeV46AuthorityForContract,
  replayAllVerifiedArchivedRedsWithPrivateAuthority,
  replayVerifiedArchivedRedWithPrivateAuthority,
  replayVerifiedArchivedRedWithPrivateAuthorityForContract,
  runV46ControllerBytesForContract,
  stableReadV46Record,
  verifyV46PredecessorSeal,
} from '../helpers/writing-ai-requirements-v46-private-authority.mjs';

const PACKAGE_ROOT = await realpath(process.cwd());
const CONTRACT_PATH =
  'tests/contracts/'
  + 'writing-ai-requirements-v46-quality-corrections.test.mjs';
const AGGREGATE_PATH =
  'test-results/skills/writing-ai-requirements-v46.json';
const PROBE_PATH =
  'test-results/skills/writing-ai-requirements-v46-cancellation-prototype.json';
const RED_PATH = 'test-results/skills/writing-ai-requirements-v46-red.json';
const COPY_CHILD = process.env.AI_SDLC_V46_MTIME_COPY_CHILD === '1';
const EXACT_VERSIONS = [
  '20.0.0',
  '20.10.0',
  '20.20.2',
  '21.0.0',
  '21.7.3',
  '22.0.0',
  '22.23.2',
  '23.0.0',
  '23.11.1',
  '24.0.0',
  '24.14.1',
  '25.0.0',
  '25.9.0',
];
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
const AUTHORITY_MUTATION_LABELS = Object.freeze([
  'request.top.missing_protocol',
  'request.top.extra_key',
  'request.top.reordered_keys',
  'request.authority.wrong_lane',
  'request.authority.wrong_nonce',
  'request.authority.live_package_root',
  'request.authority.wrong_graph_sha256',
  'request.authority.wrong_manifest_byte_length',
  'request.authority.duplicate_module',
  'request.authority.missing_root',
  'request.authority.extra_key',
  'request.authority.reordered_keys',
  'request.raw.duplicate_authority_snapshot',
  'request.authority.wrong_manifest_sha256',
  'request.authority.module[0].wrong_sha256',
  'request.authority.module[1].wrong_sha256',
  'request.authority.module[2].wrong_sha256',
  'request.authority.module[3].wrong_sha256',
  'request.authority.module[4].wrong_sha256',
  'request.authority.module[5].wrong_sha256',
  'request.authority.module[6].wrong_sha256',
  'request.authority.module[0].wrong_byte_length',
  'request.authority.module[1].wrong_byte_length',
  'request.authority.module[2].wrong_byte_length',
  'request.authority.module[3].wrong_byte_length',
  'request.authority.module[4].wrong_byte_length',
  'request.authority.module[5].wrong_byte_length',
  'request.authority.module[6].wrong_byte_length',
  'response.authority.wrong_root',
  'response.authority.wrong_nonce',
  'response.authority.missing_first_module',
  'response.top.reordered_keys',
  'response.top.missing_protocol',
  'response.top.extra_key',
  'response.authority.missing_mode',
  'response.authority.extra_key',
  'response.authority.reordered_keys',
  'response.raw.duplicate_authority_execution',
  'response.authority.wrong_lane',
  'response.authority.wrong_graph_sha256',
  'response.authority.wrong_manifest_sha256',
  'response.authority.wrong_manifest_byte_length',
  'response.authority.module[0].wrong_sha256',
  'response.authority.module[0].wrong_byte_length',
  'response.authority.wrong_imported_entrypoint',
  'response.runtime.wrong_exec_path',
  'response.tap.wrong_exec_path',
  'response.authority.same_shaped_collision',
  'filesystem.authority.post_write_replacement',
  'filesystem.authority.symlink',
  'filesystem.authority.nonregular',
]);
const PROXY_CASES = Object.freeze([
  Object.freeze({
    label: 'proxy.single.getPrototypeOf',
    handler_keys: Object.freeze(['getPrototypeOf']),
  }),
  Object.freeze({
    label: 'proxy.single.ownKeys',
    handler_keys: Object.freeze(['ownKeys']),
  }),
  Object.freeze({
    label: 'proxy.single.getOwnPropertyDescriptor',
    handler_keys: Object.freeze(['getOwnPropertyDescriptor']),
  }),
  Object.freeze({
    label: 'proxy.single.get',
    handler_keys: Object.freeze(['get']),
  }),
  Object.freeze({
    label: 'proxy.combined.all',
    handler_keys: Object.freeze(['getPrototypeOf', 'ownKeys', 'getOwnPropertyDescriptor', 'get']),
  }),
]);

let sharedSuccessPromise;

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function sharedSuccess() {
  sharedSuccessPromise ??=
    replayVerifiedArchivedRedWithPrivateAuthority(
      PACKAGE_ROOT,
      'v35-production-red',
    );
  return sharedSuccessPromise;
}

async function readJson(relativePath) {
  return JSON.parse(await readFile(path.join(PACKAGE_ROOT, relativePath)));
}

async function assertRecord(root, record) {
  const bytes = await readFile(path.join(root, record.path));
  assert.equal(bytes.length, record.byte_length, record.path);
  assert.equal(sha256(bytes), record.sha256, record.path);
}

async function assertAbsent(target) {
  await assert.rejects(stat(target), { code: 'ENOENT' });
}

function envDescriptor() {
  return Object.getOwnPropertyDescriptor(process.env, 'TMPDIR') ?? null;
}

function diagnostic(message) {
  return { type: 'test:diagnostic', data: { message } };
}

function cancellationOutcomes() {
  return [
    {
      type: 'test:pass',
      data: { name: 'pass', details: {} },
    },
    {
      type: 'test:fail',
      data: {
        name: 'cancelled child',
        details: {
          error: {
            failureType: 'cancelledByParent',
            code: 'ERR_TEST_FAILURE',
            name: 'Error',
          },
        },
      },
    },
    {
      type: 'test:fail',
      data: {
        name: 'timed parent',
        details: {
          error: {
            failureType: 'testTimeoutFailure',
            code: 'ERR_TEST_FAILURE',
            name: 'Error',
          },
        },
      },
    },
    {
      type: 'test:fail',
      data: {
        name: 'skip',
        skip: '',
        details: {
          error: {
            failureType: 'cancelledByParent',
            code: 'ERR_TEST_FAILURE',
            name: 'Error',
          },
        },
      },
    },
    {
      type: 'test:fail',
      data: {
        name: 'todo',
        todo: '',
        details: {
          error: {
            failureType: 'cancelledByParent',
            code: 'ERR_TEST_FAILURE',
            name: 'Error',
          },
        },
      },
    },
  ];
}

function validSuffix() {
  return [
    'tests 5',
    'suites 0',
    'pass 1',
    'fail 0',
    'cancelled 2',
    'skipped 1',
    'todo 1',
    'duration_ms 20.5',
  ].map(diagnostic);
}

async function reporterRecords(events) {
  async function* source() {
    yield* events;
  }
  const records = [];
  for await (const chunk of semanticReporter(source())) {
    for (const line of chunk.trimEnd().split('\n')) {
      if (line !== '') records.push(JSON.parse(line));
    }
  }
  return records;
}

async function refreshRegularFileMtimes(root, current = '') {
  for (const entry of await readdir(path.join(root, current), {
    withFileTypes: true,
  })) {
    const relative = current === ''
      ? entry.name
      : `${current}/${entry.name}`;
    if (entry.isDirectory()) {
      await refreshRegularFileMtimes(root, relative);
    } else if (entry.isFile()) {
      const refreshed = new Date('2046-05-06T07:08:09.000Z');
      await utimes(path.join(root, relative), refreshed, refreshed);
    }
  }
}

test('v46 seals every final v45 authority file', async () => {
  await assertRecord(PACKAGE_ROOT, V45_FINAL_SEAL_RECORD);
  const seal = await readJson(V45_FINAL_SEAL_RECORD.path);
  assert.equal(seal.evidence_version, 46);
  assert.equal(seal.status, 'v45_final_seal_before_append_only_v46');
  assert.equal(seal.authority, 'content_hash_and_length_only');
  assert.equal(seal.selection.unique_files, 19);
  assert.equal(seal.files.length, 19);
  for (const record of seal.files) await assertRecord(PACKAGE_ROOT, record);
  assert.deepEqual(await verifyV46PredecessorSeal(PACKAGE_ROOT), {
    v45: {
      files: 19,
      sha256: V45_FINAL_SEAL_RECORD.sha256,
      byte_length: V45_FINAL_SEAL_RECORD.byte_length,
    },
  });
});

test('v46 binds three genuine v45 quality failures', async () => {
  const red = await readJson(RED_PATH);
  assert.deepEqual(red.counts, {
    tests: 3,
    pass: 0,
    fail: 3,
    cancelled: 0,
    skipped: 0,
    todo: 0,
  });
  assert.deepEqual(red.failures.map(({ reason }) => reason), [
    'all three old helper entry modules are imported from request.package_root',
    'a cancelledByParent test:fail is projected as fail and the valid cancelled suffix remains visible',
    'getPrototypeOf trap is invoked once before types.isProxy rejects the value',
  ]);
  for (const record of Object.values(red.records)) {
    await assertRecord(PACKAGE_ROOT, record);
  }
});

test('v46 dependency graph is complete and content-bound', async () => {
  assert.equal(AUTHORITY_MODULES.length, 7);
  assert.equal(new Set(AUTHORITY_MODULES.map(({ path: value }) => value)).size, 7);
  assert.equal(sha256(JSON.stringify(AUTHORITY_MODULES)), AUTHORITY_GRAPH_SHA256);
  assert.deepEqual(AUTHORITY_ENTRYPOINTS, [
    AUTHORITY_MODULES[0].path,
    AUTHORITY_MODULES[5].path,
    AUTHORITY_MODULES[6].path,
  ]);
  for (const record of AUTHORITY_MODULES) {
    await assertRecord(PACKAGE_ROOT, record);
  }
});

test('v46 controller has no live package helper import', async () => {
  await assertRecord(PACKAGE_ROOT, CONTROLLER_SOURCE_RECORD);
  await assertRecord(PACKAGE_ROOT, REPORTER_SOURCE_RECORD);
  const source = await readFile(
    path.join(PACKAGE_ROOT, CONTROLLER_SOURCE_RECORD.path),
    'utf8',
  );
  assert.doesNotMatch(
    source,
    /path\.join\(\s*request\.package_root,\s*['"]tests\/helpers\//,
  );
  assert.doesNotMatch(
    source,
    /from ['"]\.\/writing-ai-requirements-v(?:39|4[0-4])/,
  );
  assert.match(source, /request\.authority_snapshot\.root/);
  assert.equal(
    [...source.matchAll(/await import\((v(?:39|44Tree|44Semantic)Url)\)/g)]
      .length,
    3,
  );
});

test('v46 lane A executes one private verified authority graph', async () => {
  const result = await sharedSuccess();
  const lane = result.lane_a;
  assert.equal(lane.outcome, 'success');
  assert.equal(lane.child_calls.tap, 1);
  assert.equal(lane.authority_execution.mode, 'private_materialized_module_graph');
  assert.equal(lane.authority_execution.module_count, 7);
  assert.deepEqual(lane.authority_execution.modules, AUTHORITY_MODULES);
  assert.deepEqual(lane.authority_execution.imported_entrypoints, AUTHORITY_ENTRYPOINTS);
  assert.deepEqual(
    lane.authority_execution,
    result.authority_snapshots.lane_a.execution,
  );
  assert.equal(
    result.authority_snapshots.lane_a.cleanup.root_absent_after_return,
    true,
  );
  await assertAbsent(lane.temporary_root);
  await assertAbsent(lane.authority_execution.root);
});

test('v46 creates lane B authority only after lane A authority is absent', async () => {
  let observation;
  const result = await replayVerifiedArchivedRedWithPrivateAuthorityForContract(
    PACKAGE_ROOT,
    'v35-production-red',
    {
      afterLaneAStableRead: null,
      beforeLaneBNonce(value) {
        observation = value;
        assert.equal(value.lane_a_cleanup.root_absent_after_return, true);
        assert.equal(
          value.entries.some((entry) => (
            entry.startsWith('ai-sdlc-v46-authority-lane_b-')
          )),
          false,
        );
      },
    },
  );
  assert.ok(observation);
  const laneA = result.authority_snapshots.lane_a;
  const laneB = result.authority_snapshots.lane_b;
  assert.notEqual(laneA.execution.root, laneB.execution.root);
  assert.notEqual(laneA.execution.nonce, laneB.execution.nonce);
  assert.notEqual(
    laneA.execution.manifest_sha256,
    laneB.execution.manifest_sha256,
  );
  for (let index = 0; index < 7; index += 1) {
    assert.notDeepEqual(
      laneA.cleanup.module_identities[index],
      laneB.cleanup.module_identities[index],
    );
  }
  assert.deepEqual(result.pre_b_observation.lane_b_authority_entries, []);
  assert.ok(
    result.sequence.indexOf('lane_a_authority_root_absent')
      < result.sequence.indexOf('pre_b_boundary_observed'),
  );
  assert.ok(
    result.sequence.indexOf('pre_b_boundary_observed')
      < result.sequence.indexOf('lane_b_authority_materialized'),
  );
});

test('v46 gap dependency mutation fails before changed code executes', async () => {
  const copyParent = await mkdtemp(path.join(
    CAPTURED_NORMAL_TEMP_ROOT,
    'ai-sdlc-v46-gap-copy-',
  ));
  const copiedRoot = path.join(copyParent, 'package');
  const sentinel = path.join(copyParent, 'sentinel');
  let invocationParent;
  try {
    await cp(PACKAGE_ROOT, copiedRoot, {
      recursive: true,
      verbatimSymlinks: true,
    });
    const target = path.join(copiedRoot, AUTHORITY_MODULES[0].path);
    const hostile = [
      "import { writeFileSync } from 'node:fs';",
      `writeFileSync(${JSON.stringify(sentinel)}, 'executed');`,
      'export const ARCHIVED_RED_DESCRIPTORS = [];',
      'export async function replayVerifiedArchivedRed() {}',
      'export async function pathIsAbsent() { return true; }',
      '',
    ].join('\n');
    await assert.rejects(
      replayVerifiedArchivedRedWithPrivateAuthorityForContract(
        copiedRoot,
        'v35-production-red',
        {
          async afterLaneAStableRead(value) {
            invocationParent = value.invocation_parent;
            await writeFile(target, hostile);
          },
          beforeLaneBNonce: null,
        },
      ),
      /dependency .* identity is invalid/,
    );
    await assertAbsent(sentinel);
    assert.ok(invocationParent);
    await assertAbsent(invocationParent);
    assert.equal(
      (await readdir(CAPTURED_NORMAL_TEMP_ROOT)).some((entry) => (
        entry.startsWith('ai-sdlc-v46-authority-')
      )),
      false,
    );
  } finally {
    await rm(copyParent, { recursive: true, force: true });
  }
});

test('v46 cancellation evidence agrees on all thirteen runtimes', async () => {
  const probe = await readJson(PROBE_PATH);
  assert.equal(probe.evidence_version, 46);
  assert.equal(probe.status, 'thirteen_runtime_cancellation_probe_green');
  assert.deepEqual(probe.exact_versions, EXACT_VERSIONS);
  assert.deepEqual(probe.cancellation_failure_types, CANCELLED_FAILURE_TYPES);
  assert.equal(probe.rows.length, 13);
  for (const row of probe.rows) {
    assert.equal(row.requested_version, row.reported_version);
    assert.equal(row.reported_version, row.test_process_attested_version);
    assert.deepEqual(row.runner_summary, {
      ...row.semantic_summary,
      duration_ms: row.runner_summary.duration_ms,
    });
    assert.deepEqual(row.semantic_summary, {
      tests: 5,
      suites: 0,
      pass: 1,
      fail: 0,
      cancelled: 2,
      skipped: 1,
      todo: 1,
    });
    assert.equal(row.cancelled_body_executed, false);
    assert.ok(row.cancellation_failure_types.every(
      (value) => CANCELLED_FAILURE_TYPES.includes(value),
    ));
  }
});

test('v46 reporter preserves cancelled events and removes only a valid suffix', async () => {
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
  const outcomes = cancellationOutcomes();
  const suffix = validSuffix();
  const valid = await reporterRecords([...outcomes, ...suffix]);
  assert.equal(valid.length, 5);
  assert.equal(valid.filter(({ failure_type }) => (
    CANCELLED_FAILURE_TYPES.includes(failure_type)
  )).length, 4);
  assert.equal(valid.some(({ type }) => type === 'test:diagnostic'), false);

  const mutations = [];
  for (let index = 0; index < suffix.length; index += 1) {
    mutations.push([
      `missing ${index}`,
      [...outcomes, ...suffix.filter((_, candidate) => candidate !== index)],
    ]);
  }
  for (let index = 0; index < suffix.length - 1; index += 1) {
    const reordered = [...suffix];
    [reordered[index], reordered[index + 1]] = [
      reordered[index + 1],
      reordered[index],
    ];
    mutations.push([`reordered ${index}`, [...outcomes, ...reordered]]);
  }
  mutations.push([
    'extra terminal',
    [...outcomes, ...suffix, diagnostic('extra terminal')],
  ]);
  mutations.push([
    'nonterminal unknown',
    [...outcomes, ...suffix, { type: 'test:future', data: {} }],
  ]);
  mutations.push([
    'same-shaped collision',
    [
      ...outcomes,
      ...suffix.map(({ type, data }) => ({ type, data: { ...data } })),
      ...suffix,
    ],
  ]);
  for (const [label, events] of mutations) {
    const records = await reporterRecords(events);
    if (label === 'same-shaped collision') {
      assert.equal(
        records.filter(({ type }) => type === 'test:diagnostic').length,
        8,
        label,
      );
    } else {
      assert.ok(
        records.some(({ type }) => (
          type === 'test:diagnostic' || type === 'test:unsupported'
        )),
        label,
      );
    }
  }
});

test('v46 public Proxy rejection invokes zero traps', async () => {
  assert.deepEqual(PROXY_CASES.map(({ label }) => label), [
    'proxy.single.getPrototypeOf',
    'proxy.single.ownKeys',
    'proxy.single.getOwnPropertyDescriptor',
    'proxy.single.get',
    'proxy.combined.all',
  ]);
  assert.deepEqual(PROXY_CASES.map(({ handler_keys }) => handler_keys), [
    ['getPrototypeOf'],
    ['ownKeys'],
    ['getOwnPropertyDescriptor'],
    ['get'],
    ['getPrototypeOf', 'ownKeys', 'getOwnPropertyDescriptor', 'get'],
  ]);
  for (const fixture of PROXY_CASES) {
    const calls = {
      getPrototypeOf: 0,
      ownKeys: 0,
      getOwnPropertyDescriptor: 0,
      get: 0,
    };
    const handler = Object.fromEntries(fixture.handler_keys.map((name) => [
      name,
      () => {
        calls[name] += 1;
        throw new Error(`${fixture.label}:${name} trap executed`);
      },
    ]));
    assert.deepEqual(Object.keys(handler), fixture.handler_keys, fixture.label);
    const proxy = new Proxy({ snapshotRoot: PACKAGE_ROOT }, handler);
    await assert.rejects(
      replayVerifiedArchivedRedWithPrivateAuthority(
        PACKAGE_ROOT,
        'v35-production-red',
        proxy,
      ),
      { message: 'replay options are invalid' },
      fixture.label,
    );
    assert.deepEqual(calls, {
      getPrototypeOf: 0,
      ownKeys: 0,
      getOwnPropertyDescriptor: 0,
      get: 0,
    }, fixture.label);
  }
});

test('v46 rejects authority request response and source mutations', async () => {
  const invocationParent = await mkdtemp(path.join(
    CAPTURED_NORMAL_TEMP_ROOT,
    'ai-sdlc-v46-mutations-',
  ));
  const authorities = await loadV46AuthoritiesForContract(
    PACKAGE_ROOT,
    'v35-production-red',
  );
  const productionCalls = {
    request_controller_rejections: 0,
    response_inspector_rejections: 0,
    filesystem_controller_rejections: 0,
    successful_controller_calls: 0,
    successful_inspector_calls: 0,
    stable_read_successes: 0,
    stable_read_rejections: 0,
  };
  const withoutKey = (value, missing) => Object.fromEntries(
    Object.entries(value).filter(([key]) => key !== missing),
  );
  const reversed = (value) => Object.fromEntries(
    Object.entries(value).reverse(),
  );
  const wrongDigest = `sha256:${'0'.repeat(64)}`;
  const assertControllerRejected = async (
    result,
    label,
    expectedError,
    stableEntries,
    marker,
  ) => {
    assert.notEqual(result.status, 0, label);
    assert.equal(result.stdout.length, 0, label);
    const stderr = result.stderr.toString('utf8');
    assert.deepEqual(
      [...stderr.matchAll(/^Error: (.+)$/gm)].map((match) => match[1]),
      [expectedError],
      label,
    );
    assert.deepEqual(await readdir(invocationParent), stableEntries, label);
    await assertAbsent(marker);
  };
  let materialized;
  let collisionAuthority;
  try {
    materialized = await createV46AuthorityForContract(
      PACKAGE_ROOT,
      invocationParent,
      'lane_a',
    );
    const valid = buildV46ControllerRequestForContract({
      lane: 'lane_a',
      packageRoot: PACKAGE_ROOT,
      archiveId: 'v35-production-red',
      reporter: null,
      snapshot: null,
      authoritySnapshot: materialized.request,
    });
    const parsed = JSON.parse(valid);
    assert.deepEqual(Object.keys(parsed), REQUEST_KEYS);
    const requestMutations = [
      {
        label: 'request.top.missing_protocol',
        mutation: withoutKey(parsed, 'protocol'),
        expected_error: 'controller request is invalid',
      },
      {
        label: 'request.top.extra_key',
        mutation: { ...parsed, extra: true },
        expected_error: 'controller request is invalid',
      },
      {
        label: 'request.top.reordered_keys',
        mutation: reversed(parsed),
        expected_error: 'controller request is invalid',
      },
      {
        label: 'request.authority.wrong_lane',
        mutation: {
          ...parsed,
          authority_snapshot: {
            ...parsed.authority_snapshot,
            lane: 'lane_b',
          },
        },
        expected_error: 'authority snapshot is invalid',
      },
      {
        label: 'request.authority.wrong_nonce',
        mutation: {
          ...parsed,
          authority_snapshot: {
            ...parsed.authority_snapshot,
            nonce: parsed.authority_snapshot.nonce === '0'.repeat(32)
              ? 'f'.repeat(32)
              : '0'.repeat(32),
          },
        },
        expected_error: 'authority snapshot is invalid',
      },
      {
        label: 'request.authority.live_package_root',
        mutation: {
          ...parsed,
          authority_snapshot: {
            ...parsed.authority_snapshot,
            root: PACKAGE_ROOT,
          },
        },
        expected_error: 'authority snapshot is invalid',
      },
      {
        label: 'request.authority.wrong_graph_sha256',
        mutation: {
          ...parsed,
          authority_snapshot: {
            ...parsed.authority_snapshot,
            graph_sha256: wrongDigest,
          },
        },
        expected_error: 'authority snapshot is invalid',
      },
      {
        label: 'request.authority.wrong_manifest_byte_length',
        mutation: {
          ...parsed,
          authority_snapshot: {
            ...parsed.authority_snapshot,
            manifest_byte_length:
              parsed.authority_snapshot.manifest_byte_length + 1,
          },
        },
        expected_error: 'authority manifest is invalid',
      },
      {
        label: 'request.authority.duplicate_module',
        mutation: {
          ...parsed,
          authority_snapshot: {
            ...parsed.authority_snapshot,
            modules: [
              ...parsed.authority_snapshot.modules,
              parsed.authority_snapshot.modules[0],
            ],
          },
        },
        expected_error: 'authority snapshot is invalid',
      },
      {
        label: 'request.authority.missing_root',
        mutation: {
          ...parsed,
          authority_snapshot: withoutKey(parsed.authority_snapshot, 'root'),
        },
        expected_error: 'authority snapshot is invalid',
      },
      {
        label: 'request.authority.extra_key',
        mutation: {
          ...parsed,
          authority_snapshot: {
            ...parsed.authority_snapshot,
            extra: true,
          },
        },
        expected_error: 'authority snapshot is invalid',
      },
      {
        label: 'request.authority.reordered_keys',
        mutation: {
          ...parsed,
          authority_snapshot: reversed(parsed.authority_snapshot),
        },
        expected_error: 'authority snapshot is invalid',
      },
      {
        label: 'request.raw.duplicate_authority_snapshot',
        request_bytes: valid.replace(
          '"authority_snapshot":',
          '"authority_snapshot":null,"authority_snapshot":',
        ),
        expected_error: 'controller request is invalid',
      },
      {
        label: 'request.authority.wrong_manifest_sha256',
        mutation: {
          ...parsed,
          authority_snapshot: {
            ...parsed.authority_snapshot,
            manifest_sha256: wrongDigest,
          },
        },
        expected_error: 'authority manifest is invalid',
      },
    ];
    for (let index = 0; index < AUTHORITY_MODULES.length; index += 1) {
      const modules = parsed.authority_snapshot.modules.map(
        (record, candidate) => candidate === index
          ? { ...record, sha256: wrongDigest }
          : record,
      );
      requestMutations.push({
        label: `request.authority.module[${index}].wrong_sha256`,
        mutation: {
          ...parsed,
          authority_snapshot: {
            ...parsed.authority_snapshot,
            modules,
          },
        },
        expected_error: 'authority snapshot is invalid',
      });
    }
    for (let index = 0; index < AUTHORITY_MODULES.length; index += 1) {
      const modules = parsed.authority_snapshot.modules.map(
        (record, candidate) => candidate === index
          ? { ...record, byte_length: record.byte_length + 1 }
          : record,
      );
      requestMutations.push({
        label: `request.authority.module[${index}].wrong_byte_length`,
        mutation: {
          ...parsed,
          authority_snapshot: {
            ...parsed.authority_snapshot,
            modules,
          },
        },
        expected_error: 'authority snapshot is invalid',
      });
    }
    const requestLabels = AUTHORITY_MUTATION_LABELS.filter(
      (label) => label.startsWith('request.'),
    );
    assert.equal(requestLabels.length, 28);
    assert.deepEqual(
      requestMutations.map(({ label }) => label),
      requestLabels,
    );
    const evaluationMarker = path.join(
      invocationParent,
      'request-module-evaluation-marker',
    );
    const stableRequestEntries = await readdir(invocationParent);
    for (const fixture of requestMutations) {
      const result = runV46ControllerBytesForContract({
        packageRoot: PACKAGE_ROOT,
        invocationParent,
        controllerText: authorities.controllerText,
        requestBytes: fixture.request_bytes
          ?? `${JSON.stringify(fixture.mutation)}\n`,
      });
      productionCalls.request_controller_rejections += 1;
      await assertControllerRejected(
        result,
        fixture.label,
        fixture.expected_error,
        stableRequestEntries,
        evaluationMarker,
      );
    }

    const validResult = runV46ControllerBytesForContract({
      packageRoot: PACKAGE_ROOT,
      invocationParent,
      controllerText: authorities.controllerText,
      requestBytes: valid,
    });
    productionCalls.successful_controller_calls += 1;
    assert.equal(validResult.status, 0, validResult.stderr.toString());
    const response = inspectV46ControllerResponseForContract(
      validResult.stdout,
      {
        archiveId: 'v35-production-red',
        lane: 'lane_a',
        outcome: 'success',
        failurePoint: null,
        authoritySnapshot: materialized.request,
      },
    );
    productionCalls.successful_inspector_calls += 1;
    assert.deepEqual(Object.keys(response), RESPONSE_KEYS);
    collisionAuthority = await createV46AuthorityForContract(
      PACKAGE_ROOT,
      invocationParent,
      'lane_a',
    );
    const collisionRequest = buildV46ControllerRequestForContract({
      lane: 'lane_a',
      packageRoot: PACKAGE_ROOT,
      archiveId: 'v35-production-red',
      reporter: null,
      snapshot: null,
      authoritySnapshot: collisionAuthority.request,
    });
    const collisionResult = runV46ControllerBytesForContract({
      packageRoot: PACKAGE_ROOT,
      invocationParent,
      controllerText: authorities.controllerText,
      requestBytes: collisionRequest,
    });
    productionCalls.successful_controller_calls += 1;
    assert.equal(collisionResult.status, 0, collisionResult.stderr.toString());
    const collisionResponse = inspectV46ControllerResponseForContract(
      collisionResult.stdout,
      {
        archiveId: 'v35-production-red',
        lane: 'lane_a',
        outcome: 'success',
        failurePoint: null,
        authoritySnapshot: collisionAuthority.request,
      },
    );
    productionCalls.successful_inspector_calls += 1;
    assert.notEqual(
      response.authority_execution.root,
      collisionResponse.authority_execution.root,
    );
    assert.deepEqual(
      Object.keys(response.authority_execution),
      Object.keys(collisionResponse.authority_execution),
    );
    assert.equal(
      response.authority_execution.module_count,
      collisionResponse.authority_execution.module_count,
    );
    const responseMutations = [
      {
        label: 'response.authority.wrong_root',
        mutation: {
          ...response,
          authority_execution: {
            ...response.authority_execution,
            root: PACKAGE_ROOT,
          },
        },
      },
      {
        label: 'response.authority.wrong_nonce',
        mutation: {
          ...response,
          authority_execution: {
            ...response.authority_execution,
            nonce: response.authority_execution.nonce === 'f'.repeat(32)
              ? '0'.repeat(32)
              : 'f'.repeat(32),
          },
        },
      },
      {
        label: 'response.authority.missing_first_module',
        mutation: {
          ...response,
          authority_execution: {
            ...response.authority_execution,
            modules: response.authority_execution.modules.slice(1),
          },
        },
      },
      {
        label: 'response.top.reordered_keys',
        mutation: reversed(response),
      },
      {
        label: 'response.top.missing_protocol',
        mutation: withoutKey(response, 'protocol'),
      },
      {
        label: 'response.top.extra_key',
        mutation: { ...response, extra: true },
      },
      {
        label: 'response.authority.missing_mode',
        mutation: {
          ...response,
          authority_execution: withoutKey(
            response.authority_execution,
            'mode',
          ),
        },
      },
      {
        label: 'response.authority.extra_key',
        mutation: {
          ...response,
          authority_execution: {
            ...response.authority_execution,
            extra: true,
          },
        },
      },
      {
        label: 'response.authority.reordered_keys',
        mutation: {
          ...response,
          authority_execution: reversed(response.authority_execution),
        },
      },
      {
        label: 'response.raw.duplicate_authority_execution',
        response_bytes: Buffer.from(
          `${JSON.stringify(response)}\n`.replace(
            '"authority_execution":',
            '"authority_execution":null,"authority_execution":',
          ),
        ),
      },
      {
        label: 'response.authority.wrong_lane',
        mutation: {
          ...response,
          authority_execution: {
            ...response.authority_execution,
            lane: 'lane_b',
          },
        },
      },
      {
        label: 'response.authority.wrong_graph_sha256',
        mutation: {
          ...response,
          authority_execution: {
            ...response.authority_execution,
            graph_sha256: wrongDigest,
          },
        },
      },
      {
        label: 'response.authority.wrong_manifest_sha256',
        mutation: {
          ...response,
          authority_execution: {
            ...response.authority_execution,
            manifest_sha256: wrongDigest,
          },
        },
      },
      {
        label: 'response.authority.wrong_manifest_byte_length',
        mutation: {
          ...response,
          authority_execution: {
            ...response.authority_execution,
            manifest_byte_length:
              response.authority_execution.manifest_byte_length + 1,
          },
        },
      },
      {
        label: 'response.authority.module[0].wrong_sha256',
        mutation: {
          ...response,
          authority_execution: {
            ...response.authority_execution,
            modules: response.authority_execution.modules.map(
              (record, index) => index === 0
                ? { ...record, sha256: wrongDigest }
                : record,
            ),
          },
        },
      },
      {
        label: 'response.authority.module[0].wrong_byte_length',
        mutation: {
          ...response,
          authority_execution: {
            ...response.authority_execution,
            modules: response.authority_execution.modules.map(
              (record, index) => index === 0
                ? { ...record, byte_length: record.byte_length + 1 }
                : record,
            ),
          },
        },
      },
      {
        label: 'response.authority.wrong_imported_entrypoint',
        mutation: {
          ...response,
          authority_execution: {
            ...response.authority_execution,
            imported_entrypoints: [
              AUTHORITY_MODULES[1].path,
              ...response.authority_execution.imported_entrypoints.slice(1),
            ],
          },
        },
      },
      {
        label: 'response.runtime.wrong_exec_path',
        mutation: {
          ...response,
          runtime_exec_path: path.join(invocationParent, 'wrong-node'),
        },
      },
      {
        label: 'response.tap.wrong_exec_path',
        mutation: {
          ...response,
          tap: {
            ...response.tap,
            actual_exec_path: path.join(invocationParent, 'wrong-tap-node'),
          },
        },
      },
      {
        label: 'response.authority.same_shaped_collision',
        mutation: {
          ...response,
          authority_execution: collisionResponse.authority_execution,
        },
      },
    ];
    const responseLabels = AUTHORITY_MUTATION_LABELS.filter(
      (label) => label.startsWith('response.'),
    );
    assert.equal(responseLabels.length, 20);
    assert.deepEqual(
      responseMutations.map(({ label }) => label),
      responseLabels,
    );
    for (const fixture of responseMutations) {
      productionCalls.response_inspector_rejections += 1;
      assert.throws(() => inspectV46ControllerResponseForContract(
        fixture.response_bytes
          ?? Buffer.from(`${JSON.stringify(fixture.mutation)}\n`),
        {
          archiveId: 'v35-production-red',
          lane: 'lane_a',
          outcome: 'success',
          failurePoint: null,
          authoritySnapshot: materialized.request,
        },
      ), /invalid/, fixture.label);
    }
    await assertAbsent(response.temporary_root);
    await assertAbsent(collisionResponse.temporary_root);

    const filesystemFixtures = [
      {
        label: 'filesystem.authority.post_write_replacement',
        kind: 'replacement',
      },
      {
        label: 'filesystem.authority.symlink',
        kind: 'symlink',
      },
      {
        label: 'filesystem.authority.nonregular',
        kind: 'nonregular',
      },
    ];
    const filesystemLabels = AUTHORITY_MUTATION_LABELS.filter(
      (label) => label.startsWith('filesystem.'),
    );
    assert.equal(filesystemLabels.length, 3);
    assert.deepEqual(
      filesystemFixtures.map(({ label }) => label),
      filesystemLabels,
    );
    assert.deepEqual([
      ...requestMutations.map(({ label }) => label),
      ...responseMutations.map(({ label }) => label),
      ...filesystemFixtures.map(({ label }) => label),
    ], AUTHORITY_MUTATION_LABELS);
    assert.equal(AUTHORITY_MUTATION_LABELS.length, 51);
    for (const fixture of filesystemFixtures) {
      const hostile = await createV46AuthorityForContract(
        PACKAGE_ROOT,
        invocationParent,
        'lane_a',
      );
      const target = path.join(hostile.request.root, AUTHORITY_MODULES[0].path);
      const marker = path.join(
        invocationParent,
        `${fixture.kind}-module-evaluation-marker`,
      );
      try {
        await unlink(target);
        if (fixture.kind === 'replacement') {
          await writeFile(target, [
            "import { writeFileSync } from 'node:fs';",
            `writeFileSync(${JSON.stringify(marker)}, 'executed');`,
            'export default 1;',
            '',
          ].join('\n'));
        } else if (fixture.kind === 'symlink') {
          await symlink(
            path.join(PACKAGE_ROOT, AUTHORITY_MODULES[0].path),
            target,
          );
        } else {
          await mkdir(target);
        }
        const hostileRequest = buildV46ControllerRequestForContract({
          lane: 'lane_a',
          packageRoot: PACKAGE_ROOT,
          archiveId: 'v35-production-red',
          reporter: null,
          snapshot: null,
          authoritySnapshot: hostile.request,
        });
        const stableEntries = await readdir(invocationParent);
        const rejected = runV46ControllerBytesForContract({
          packageRoot: PACKAGE_ROOT,
          invocationParent,
          controllerText: authorities.controllerText,
          requestBytes: hostileRequest,
        });
        productionCalls.filesystem_controller_rejections += 1;
        await assertControllerRejected(
          rejected,
          fixture.label,
          'authority module is invalid',
          stableEntries,
          marker,
        );
      } finally {
        await removeV46AuthorityForContract(hostile);
      }
    }

    const sourceRoot = await mkdtemp(path.join(
      CAPTURED_NORMAL_TEMP_ROOT,
      'ai-sdlc-v46-source-',
    ));
    try {
      const bytes = Buffer.from('export default 1;\n');
      const record = {
        path: 'nested/module.mjs',
        sha256: sha256(bytes),
        byte_length: bytes.length,
      };
      const target = path.join(sourceRoot, record.path);
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(target, bytes);
      assert.deepEqual(await stableReadV46Record(sourceRoot, record), bytes);
      productionCalls.stable_read_successes += 1;
      await writeFile(target, 'export default 2;\n');
      await assert.rejects(stableReadV46Record(sourceRoot, record));
      productionCalls.stable_read_rejections += 1;
      await unlink(target);
      await symlink(path.join(PACKAGE_ROOT, REPORTER_SOURCE_RECORD.path), target);
      await assert.rejects(stableReadV46Record(sourceRoot, record));
      productionCalls.stable_read_rejections += 1;
      await unlink(target);
      await mkdir(target);
      await assert.rejects(stableReadV46Record(sourceRoot, record));
      productionCalls.stable_read_rejections += 1;
      await assert.rejects(stableReadV46Record(sourceRoot, {
        ...record,
        path: '../module.mjs',
      }));
      productionCalls.stable_read_rejections += 1;
    } finally {
      await rm(sourceRoot, { recursive: true, force: true });
    }
    assert.deepEqual(productionCalls, {
      request_controller_rejections: 28,
      response_inspector_rejections: 20,
      filesystem_controller_rejections: 3,
      successful_controller_calls: 2,
      successful_inspector_calls: 2,
      stable_read_successes: 1,
      stable_read_rejections: 4,
    });
  } finally {
    if (collisionAuthority !== undefined) {
      await removeV46AuthorityForContract(collisionAuthority);
    }
    if (materialized !== undefined) {
      await removeV46AuthorityForContract(materialized);
    }
    await rm(invocationParent, { recursive: true, force: true });
  }
});

test('v46 replays all archives without caller TMPDIR mutation', async () => {
  const before = envDescriptor();
  for (const failurePoint of [
    'lane_a_tap',
    'lane_b_semantic',
    'lane_b_tap',
  ]) {
    const failure = await exerciseV46FixedControllerFailureForContract(
      PACKAGE_ROOT,
      'v35-production-red',
      failurePoint,
    );
    assert.equal(failure.outcome, 'fixed_failure');
    const failedLane = failurePoint === 'lane_a_tap'
      ? failure.lane_a
      : failure.lane_b;
    assert.equal(failedLane.outcome, 'fixed_failure');
    assert.match(failedLane.error_message, /^AI_SDLC_V46_FIXED_/);
    await assertAbsent(failure.invocation_parent.temporary_root);
    await assertAbsent(failure.authority_snapshots.lane_a.execution.root);
    if (failure.authority_snapshots.lane_b !== null) {
      await assertAbsent(failure.authority_snapshots.lane_b.execution.root);
    }
  }
  const results = await replayAllVerifiedArchivedRedsWithPrivateAuthority(
    PACKAGE_ROOT,
  );
  const after = envDescriptor();
  assert.deepEqual(after, before);
  assert.deepEqual(
    results.map(({ archive_id }) => archive_id),
    ARCHIVED_RED_DESCRIPTORS.map(({ id }) => id),
  );
  assert.ok(results.every(({ outcome }) => outcome === 'success'));
  for (const result of results) {
    await assertAbsent(result.invocation_parent.temporary_root);
    await assertAbsent(result.lane_a.temporary_root);
    await assertAbsent(result.lane_b.temporary_root);
    await assertAbsent(result.authority_snapshots.lane_a.execution.root);
    await assertAbsent(result.authority_snapshots.lane_b.execution.root);
  }
});

test('v46 copied package with refreshed mtimes remains fourteen of fourteen', async () => {
  if (COPY_CHILD) {
    assert.equal(PACKAGE_ROOT, await realpath(process.cwd()));
    assert.equal(CAPTURED_RUNTIME_VERSION, process.versions.node);
    return;
  }
  const copyParent = await mkdtemp(path.join(
    CAPTURED_NORMAL_TEMP_ROOT,
    'ai-sdlc-v46-mtime-copy-',
  ));
  const copiedRoot = path.join(copyParent, 'package');
  try {
    await cp(PACKAGE_ROOT, copiedRoot, {
      recursive: true,
      verbatimSymlinks: true,
    });
    await refreshRegularFileMtimes(copiedRoot);
    const child = spawnSync(
      CAPTURED_EXEC_PATH,
      ['--test', '--test-reporter=tap', CONTRACT_PATH],
      {
        cwd: copiedRoot,
        encoding: 'utf8',
        env: {
          PATH: path.dirname(CAPTURED_EXEC_PATH),
          LANG: 'C',
          LC_ALL: 'C',
          TZ: 'UTC',
          PWD: copiedRoot,
          TMPDIR: CAPTURED_NORMAL_TEMP_ROOT,
          AI_SDLC_V46_MTIME_COPY_CHILD: '1',
        },
        timeout: 180_000,
        maxBuffer: 20 * 1024 * 1024,
        windowsHide: true,
      },
    );
    assert.equal(child.status, 0, child.stderr || child.stdout);
    assert.equal(child.signal, null);
    assert.equal(child.stderr, '');
    for (const [field, expected] of Object.entries({
      tests: 14,
      pass: 14,
      fail: 0,
      cancelled: 0,
      skipped: 0,
      todo: 0,
    })) {
      assert.match(child.stdout, new RegExp(`^# ${field} ${expected}$`, 'm'));
    }
  } finally {
    await rm(copyParent, { recursive: true, force: true });
  }
});

test('v46 aggregate binds final evidence without live mtime authority', async () => {
  const aggregate = await readJson(AGGREGATE_PATH);
  assert.equal(aggregate.evidence_version, 46);
  assert.equal(aggregate.status, 'quality_corrections_verified');
  assert.equal(aggregate.authority, 'content_hash_and_length_only');
  assert.equal(aggregate.next_skill_started, false);
  assert.deepEqual(aggregate.verification.current_contract, {
    tests: 14,
    pass: 14,
    fail: 0,
    cancelled: 0,
    skipped: 0,
    todo: 0,
  });
  assert.deepEqual(aggregate.contract_completeness.categories, {
    request: 28,
    response: 20,
    filesystem: 3,
  });
  assert.equal(aggregate.contract_completeness.authority_cases, 51);
  assert.equal(aggregate.contract_completeness.module_hash_cases, 7);
  assert.equal(aggregate.contract_completeness.module_byte_length_cases, 7);
  assert.deepEqual(
    aggregate.contract_completeness.labels,
    AUTHORITY_MUTATION_LABELS,
  );
  assert.deepEqual(
    aggregate.contract_completeness.production_call_counts,
    {
      request_controller_rejections: 28,
      response_inspector_rejections: 20,
      filesystem_controller_rejections: 3,
      successful_controller_calls: 2,
      successful_inspector_calls: 2,
      stable_read_successes: 1,
      stable_read_rejections: 4,
    },
  );
  assert.equal(aggregate.contract_completeness.proxy_cases, 5);
  assert.deepEqual(
    aggregate.contract_completeness.proxy_fixtures,
    PROXY_CASES,
  );
  await assertRecord(
    PACKAGE_ROOT,
    aggregate.contract_completeness.meta_red,
  );
  const contractMetaRed = await readJson(
    aggregate.contract_completeness.meta_red.path,
  );
  assert.deepEqual(contractMetaRed.counts, {
    tests: 2,
    pass: 0,
    fail: 2,
    cancelled: 0,
    skipped: 0,
    todo: 0,
  });
  await assertRecord(PACKAGE_ROOT, contractMetaRed.records.contract);
  await assertRecord(PACKAGE_ROOT, contractMetaRed.records.tap);
  assert.equal(aggregate.cancellation_probe.runtime_versions, 13);
  assert.equal(aggregate.private_authority.module_count, 7);
  assert.equal(aggregate.private_authority.graph_sha256, AUTHORITY_GRAPH_SHA256);
  assert.equal(aggregate.private_authority.lanes, 2);
  assert.equal(aggregate.private_authority.strict_a_then_b, true);
  assert.equal(
    aggregate.private_authority.caller_tmpdir.unchanged,
    true,
  );
  assert.deepEqual(
    aggregate.private_authority.caller_tmpdir.before,
    aggregate.private_authority.caller_tmpdir.after,
  );
  assert.deepEqual(aggregate.private_authority.gap_mutation, {
    error_message:
      'dependency tests/helpers/'
      + 'writing-ai-requirements-v39-sealed-child-environment.mjs '
      + 'identity is invalid',
    changed_source_executed: false,
    controller_started: false,
    authority_started: false,
    invocation_parent_absent: true,
  });
  assert.equal(aggregate.proxy_boundary.zero_traps, true);
  assert.equal(
    aggregate.proxy_boundary.error_message,
    'replay options are invalid',
  );
  assert.deepEqual(aggregate.proxy_boundary.calls, {
    getPrototypeOf: 0,
    ownKeys: 0,
    getOwnPropertyDescriptor: 0,
    get: 0,
  });
  assert.equal(aggregate.files.some(({ mtime }) => mtime !== undefined), false);
  const paths = aggregate.files.map(({ path: value }) => value);
  assert.equal(new Set(paths).size, paths.length);
  assert.deepEqual(paths, [...paths].sort());
  for (const record of aggregate.files) await assertRecord(PACKAGE_ROOT, record);
  for (const record of SEMANTIC_SNAPSHOT_RECORDS) {
    await assertRecord(PACKAGE_ROOT, record);
  }
  const contractRecord = aggregate.files.find(({ path: value }) => (
    value === CONTRACT_PATH
  ));
  assert.ok(contractRecord);
});
