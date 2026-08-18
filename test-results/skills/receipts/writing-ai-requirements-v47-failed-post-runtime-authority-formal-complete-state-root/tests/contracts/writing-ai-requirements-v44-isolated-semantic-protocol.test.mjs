import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFile,
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  stat,
  symlink,
  unlink,
  writeFile,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import {
  ARCHIVED_RED_DESCRIPTORS,
} from '../helpers/writing-ai-requirements-v39-sealed-child-environment.mjs';
import {
  loadV44ArchiveManifest,
  verifyV44CopiedTree,
} from '../helpers/writing-ai-requirements-v44-copied-tree.mjs';
import {
  CAPTURED_EXEC_PATH,
  CAPTURED_RUNTIME_VERSION,
  LIFECYCLE_EVENT_TYPES,
  SEMANTIC_REPORTER_DATA_URL,
  SEMANTIC_REPORTER_RECORD,
  SEMANTIC_REPORTER_SOURCE,
  SEMANTIC_SNAPSHOT_RECORDS,
  attestCapturedRuntime,
  exerciseV44FixedLaneFailureForContract,
  inspectV44SemanticProtocol,
  loadSealedV44SemanticSnapshot,
  replayAllVerifiedArchivedRedsWithIsolatedSemanticProtocol,
  replayVerifiedArchivedRedWithIsolatedSemanticProtocol,
  strictNodeSemVer,
  verifyV44PredecessorSeals,
} from '../helpers/writing-ai-requirements-v44-isolated-semantic-protocol.mjs';

const packageRoot = process.cwd();
const v44SealPath =
  'test-results/skills/writing-ai-requirements-v44-v43-final-seal.json';
const v44RedPath =
  'test-results/skills/writing-ai-requirements-v44-red.json';
const v44PrototypePath =
  'test-results/skills/writing-ai-requirements-v44-reporter-prototype.json';
const v44AggregatePath =
  'test-results/skills/writing-ai-requirements-v44.json';
const helperPath =
  'tests/helpers/writing-ai-requirements-v44-isolated-semantic-protocol.mjs';
const treeHelperPath =
  'tests/helpers/writing-ai-requirements-v44-copied-tree.mjs';
const probePath =
  'test-results/skills/prototypes/'
  + 'writing-ai-requirements-v44-reporter-probe.mjs';
const aggregateRefreshPath =
  'test-results/skills/prototypes/'
  + 'writing-ai-requirements-v44-aggregate-refresh.mjs';
const EXPECTED_RAW_FAILURE_FIELDS = [
  {
    path: 'data.details.error.failureType',
    value: 'testCodeFailure',
  },
  {
    path: 'data.details.error.code',
    value: 'ERR_TEST_FAILURE',
  },
  {
    path: 'data.details.error.name',
    value: 'Error',
  },
  {
    path: 'data.details.error.cause.code',
    value: 'ERR_ASSERTION',
  },
  {
    path: 'data.details.error.cause.name',
    value: 'AssertionError',
  },
];

function sha256(value) {
  return `sha256:${createHash('sha256').update(value).digest('hex')}`;
}

async function readJson(relativePath) {
  return JSON.parse(await readFile(relativePath, 'utf8'));
}

async function collectReporter(events) {
  const { default: reporter } = await import(SEMANTIC_REPORTER_DATA_URL);
  async function* stream() {
    for (const event of events) yield event;
  }
  let output = '';
  for await (const chunk of reporter(stream())) output += chunk;
  return output;
}

function assertionFailure(name = 'fixture') {
  const cause = Object.assign(new Error('assertion fixture'), {
    code: 'ERR_ASSERTION',
    name: 'AssertionError',
  });
  return {
    type: 'test:fail',
    data: {
      name,
      skip: false,
      todo: false,
      details: {
        error: {
          failureType: 'testCodeFailure',
          cause,
        },
      },
    },
  };
}

function descriptorFor(archiveId) {
  return ARCHIVED_RED_DESCRIPTORS.find(({ id }) => id === archiveId);
}

async function materializeArchive(archiveId) {
  const descriptor = descriptorFor(archiveId);
  const loaded = await loadV44ArchiveManifest(packageRoot, archiveId);
  const root = await mkdtemp(path.join(os.tmpdir(), 'ai-sdlc-v44-tree-'));
  for (const record of loaded.records) {
    const source = path.join(
      packageRoot,
      ...descriptor.archive_root.split('/'),
      ...record.path.split('/'),
    );
    const target = path.join(root, ...record.path.split('/'));
    await mkdir(path.dirname(target), { recursive: true });
    await copyFile(source, target);
  }
  return { root, descriptor, loaded };
}

async function listV39TemporaryRoots() {
  const tmp = os.tmpdir();
  return (await readdir(tmp))
    .filter((entry) => entry.startsWith('ai-sdlc-v39-'))
    .sort();
}

function mutateProtocol(original, mutator) {
  const lines = original.toString('utf8').trimEnd().split('\n');
  const objects = lines.map(JSON.parse);
  mutator(objects);
  return Buffer.from(`${objects.map(JSON.stringify).join('\n')}\n`);
}

function strictDescendant(parent, candidate) {
  const relative = path.relative(parent, candidate);
  return relative !== ''
    && relative !== '..'
    && !relative.startsWith(`..${path.sep}`)
    && !path.isAbsolute(relative);
}

function validateCaptureFailureProjection(capture) {
  assert.equal(Array.isArray(capture.event_sequence), true);
  assert.equal(Array.isArray(capture.observed_failures), true);
  const failEvents = [];
  for (const [eventIndex, event] of capture.event_sequence.entries()) {
    assert.deepEqual(Object.keys(event), ['type', 'name']);
    assert.equal(typeof event.type, 'string');
    assert.equal(event.name === null || typeof event.name === 'string', true);
    if (event.type === 'test:fail') {
      assert.equal(typeof event.name, 'string');
      assert.equal(event.name.length > 0, true);
      failEvents.push({
        event_index: eventIndex,
        name: event.name,
      });
    }
  }
  assert.deepEqual(
    capture.observed_failures.map(({ event_index: eventIndex }) => eventIndex),
    failEvents.map(({ event_index: eventIndex }) => eventIndex),
  );
  assert.equal(capture.observed_failures.length, failEvents.length);
  for (const [failureIndex, failure] of (
    capture.observed_failures.entries()
  )) {
    const failEvent = failEvents[failureIndex];
    assert.deepEqual(Object.keys(failure), [
      'event_index',
      'name',
      'raw_fields',
    ]);
    assert.equal(failure.event_index, failEvent.event_index);
    assert.equal(failure.name, failEvent.name);
    assert.deepEqual(failure.raw_fields, EXPECTED_RAW_FAILURE_FIELDS);
  }
}

function cloneJson(value) {
  return JSON.parse(JSON.stringify(value));
}

test('v44 seals every v43 file and preserves the v42 through v37 chain', async () => {
  const sealBytes = await readFile(v44SealPath);
  const seal = JSON.parse(sealBytes);
  assert.equal(seal.evidence_version, 44);
  assert.equal(seal.status, 'v43_final_seal_before_append_only_v44');
  assert.equal(seal.selection.unique_files, 18);
  assert.equal(seal.files.length, 18);
  assert.deepEqual(
    seal.files.map(({ path: filePath }) => filePath),
    [...seal.files.map(({ path: filePath }) => filePath)].sort(),
  );
  for (const record of seal.files) {
    const bytes = await readFile(record.path);
    assert.equal(bytes.length, record.byte_length);
    assert.equal(sha256(bytes), record.sha256);
  }
  const verified = await verifyV44PredecessorSeals(packageRoot);
  assert.deepEqual(
    Object.fromEntries(
      Object.entries(verified).map(([version, value]) => [
        version,
        value.files,
      ]),
    ),
    { v43: 18, v42: 21, v41: 11, v40: 11, v39: 8, v38: 8, v37: 62 },
  );
  assert.equal(
    verified.v43.sha256,
    'sha256:9d817f5c4d01fe0b3d004bd1c5d770f804ec74cc37c321aaba9ecf7fc777684e',
  );
});

test('v44 binds genuine consistency RED and the 156-capture probe', async () => {
  const red = await readJson(v44RedPath);
  const prototype = await readJson(v44PrototypePath);
  const probeSource = await readFile(probePath, 'utf8');
  assert.equal(red.pre_green, true);
  assert.equal(
    red.accepted_regression_witness.classification,
    'passing_v43_vulnerability_reproduction_witness_not_tdd_red',
  );
  assert.deepEqual(
    red.genuine_safety_expectation_red.aggregate_counts,
    { tests: 3, pass: 0, fail: 3, skipped: 0, todo: 0 },
  );
  assert.deepEqual(red.failure_semantics_witness.assertion, {
    failure_type: 'testCodeFailure',
    error_code: 'ERR_ASSERTION',
    error_name: 'AssertionError',
  });
  assert.equal(
    red.failure_semantics_witness.parent_cancel.failure_type,
    'cancelledByParent',
  );
  assert.equal(red.failure_semantics_witness.v43_bytes_identical, true);
  assert.equal(prototype.capture_protocol.captures_total, 156);
  assert.equal(prototype.capture_protocol.captures_per_archive, 52);
  assert.equal(
    prototype.capture_protocol.all_temporary_roots_absent_after_replay,
    true,
  );
  assert.equal(
    prototype.failure_classification.stable_across_all_13_versions,
    true,
  );
  assert.deepEqual(
    prototype.reporter.lifecycle_and_presentation_allowlist,
    LIFECYCLE_EVENT_TYPES,
  );
  assert.equal(prototype.captures.length, 156);
  assert.match(
    probeSource,
    /event_sequence:\s*inspectionRecords\.map\(/,
  );
  assert.doesNotMatch(
    probeSource,
    /event_sequence:[^\n]*\.sort\(/,
  );

  const versions = [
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
  const archiveRecords = new Map();
  for (const record of SEMANTIC_SNAPSHOT_RECORDS) {
    archiveRecords.set(record.archive_id, {
      ...record,
      bytes: await readFile(record.path),
    });
  }
  const captureKeys = [
    'command',
    'root_kind',
    'requested_version',
    'reported_version',
    'captured_version',
    'attested_version',
    'archive_id',
    'capture_number',
    'archive_capture_number',
    'repeat',
    'temporary_root',
    'temporary_root_absent_after_replay',
    'protocol_encoding',
    'protocol_byte_length',
    'protocol_sha256',
    'protocol_base64',
    'event_sequence',
    'observed_failures',
  ];
  const identitySet = new Set();
  const temporaryRootSet = new Set();
  const rootPolicies = new Map(
    prototype.capture_protocol.roots.map((record) => [
      record.id,
      record,
    ]),
  );
  assert.deepEqual(
    [...rootPolicies.keys()],
    ['default', 'private_tmp'],
  );
  assert.equal(rootPolicies.get('default').tmpdir, '/tmp');
  assert.equal(rootPolicies.get('private_tmp').tmpdir, '/private/tmp');
  const archiveCaptureNumbers = new Map(
    [...archiveRecords.keys()].map((archiveId) => [archiveId, []]),
  );
  const archiveBuffers = new Map(
    [...archiveRecords.keys()].map((archiveId) => [archiveId, []]),
  );

  for (const [index, capture] of prototype.captures.entries()) {
    assert.deepEqual(Object.keys(capture), captureKeys);
    assert.equal(capture.capture_number, index + 1);
    assert.equal(versions.includes(capture.requested_version), true);
    assert.equal(capture.reported_version, capture.requested_version);
    assert.equal(capture.captured_version, capture.requested_version);
    assert.equal(capture.attested_version, capture.requested_version);
    assert.equal(
      capture.root_kind === 'default'
        || capture.root_kind === 'private_tmp',
      true,
    );
    assert.equal(capture.repeat === 1 || capture.repeat === 2, true);
    assert.equal(path.isAbsolute(capture.temporary_root), true);
    assert.equal(temporaryRootSet.has(capture.temporary_root), false);
    temporaryRootSet.add(capture.temporary_root);
    assert.equal(capture.temporary_root_absent_after_replay, true);
    assert.equal(
      await stat(capture.temporary_root).then(
        () => false,
        (error) => error.code === 'ENOENT',
      ),
      true,
    );
    assert.equal(capture.protocol_encoding, 'base64');
    assert.equal(Array.isArray(capture.event_sequence), true);
    assert.equal(capture.event_sequence.length > 0, true);
    const eventTypes = capture.event_sequence.map(({ type }) => type);
    assert.notDeepEqual(
      eventTypes,
      [...eventTypes].sort(),
    );
    validateCaptureFailureProjection(capture);

    const archive = archiveRecords.get(capture.archive_id);
    assert.notEqual(archive, undefined);
    const protocol = Buffer.from(capture.protocol_base64, 'base64');
    assert.equal(protocol.length, capture.protocol_byte_length);
    assert.equal(sha256(protocol), capture.protocol_sha256);
    assert.equal(protocol.equals(archive.bytes), true);
    assert.equal(capture.protocol_byte_length, archive.byte_length);
    assert.equal(capture.protocol_sha256, archive.sha256);

    const identity = [
      capture.requested_version,
      capture.root_kind,
      capture.repeat,
      capture.archive_id,
    ].join('|');
    assert.equal(identitySet.has(identity), false);
    identitySet.add(identity);
    archiveCaptureNumbers.get(capture.archive_id).push(
      capture.archive_capture_number,
    );
    archiveBuffers.get(capture.archive_id).push(protocol);

    const rootPrefix = capture.root_kind === 'default'
      ? 'env -u TMPDIR'
      : 'env TMPDIR=/private/tmp';
    const rootPolicy = rootPolicies.get(capture.root_kind);
    assert.notEqual(rootPolicy, undefined);
    assert.equal(
      strictDescendant(rootPolicy.tmpdir, capture.temporary_root),
      true,
    );
    assert.equal(
      capture.command,
      `${rootPrefix} npx --yes --package node@${
        capture.requested_version
      } node ${probePath} --capture --requested-version=${
        capture.requested_version
      } --root-kind=${capture.root_kind}`,
    );
  }

  assert.equal(identitySet.size, 156);
  assert.equal(temporaryRootSet.size, 156);
  for (const [archiveId, numbers] of archiveCaptureNumbers) {
    assert.deepEqual(
      [...numbers].sort((left, right) => left - right),
      Array.from({ length: 52 }, (_, index) => index + 1),
      archiveId,
    );
    assert.equal(archiveBuffers.get(archiveId).length, 52);
    assert.equal(
      archiveBuffers.get(archiveId).every((bytes) => (
        bytes.equals(archiveRecords.get(archiveId).bytes)
      )),
      true,
    );
  }

  const mutationBaseline = prototype.captures.find(
    ({ observed_failures: failures }) => failures.length > 0,
  );
  assert.notEqual(mutationBaseline, undefined);
  const mutationCases = [];
  mutationCases.push((capture) => {
    capture.observed_failures.splice(0, 1);
  });
  mutationCases.push((capture) => {
    capture.observed_failures[0].event_index += 1;
  });
  mutationCases.push((capture) => {
    capture.observed_failures[0].name += ' changed';
  });
  for (
    let fieldIndex = 0;
    fieldIndex < EXPECTED_RAW_FAILURE_FIELDS.length;
    fieldIndex += 1
  ) {
    mutationCases.push((capture) => {
      capture.observed_failures[0].raw_fields.splice(fieldIndex, 1);
    });
    mutationCases.push((capture) => {
      capture.observed_failures[0].raw_fields[fieldIndex].path += '.changed';
    });
    mutationCases.push((capture) => {
      capture.observed_failures[0].raw_fields[fieldIndex].value += '_CHANGED';
    });
  }
  mutationCases.push((capture) => {
    const fields = capture.observed_failures[0].raw_fields;
    [fields[0], fields[1]] = [fields[1], fields[0]];
  });
  for (const mutate of mutationCases) {
    const mutated = cloneJson(mutationBaseline);
    mutate(mutated);
    assert.throws(() => validateCaptureFailureProjection(mutated));
  }
});

test('v44 reporter fixes failure fields and makes non-allowlisted events visible', async () => {
  assert.equal(
    Buffer.byteLength(SEMANTIC_REPORTER_SOURCE),
    SEMANTIC_REPORTER_RECORD.source_byte_length,
  );
  assert.equal(
    sha256(SEMANTIC_REPORTER_SOURCE),
    SEMANTIC_REPORTER_RECORD.source_sha256,
  );
  assert.equal(
    Buffer.byteLength(SEMANTIC_REPORTER_DATA_URL),
    SEMANTIC_REPORTER_RECORD.data_url_byte_length,
  );
  assert.equal(
    sha256(SEMANTIC_REPORTER_DATA_URL),
    SEMANTIC_REPORTER_RECORD.data_url_sha256,
  );

  const output = await collectReporter([
    { type: 'test:start', data: {} },
    {
      type: 'test:pass',
      data: { name: 'pass', skip: false, todo: false },
    },
    assertionFailure('assertion'),
    {
      type: 'test:fail',
      data: {
        name: 'cancelled',
        details: {
          error: {
            failureType: 'cancelledByParent',
            code: 'ERR_TEST_FAILURE',
            name: 'Error',
          },
        },
      },
    },
    { type: 'test:diagnostic', data: { message: 'tests 3' } },
    {
      type: 'test:diagnostic',
      data: { message: 'user\n\u202e diagnostic' },
    },
    { type: 'test:stdout', data: { message: 'out\n\u2603' } },
    { type: 'test:stderr', data: { message: 'err\t\u0000' } },
    { type: 'test:future', data: {} },
  ]);
  assert.equal(
    output,
    [
      '{"type":"test:pass","name":"pass","skip":false,"todo":false,'
        + '"failure_type":null,"error_code":null,"error_name":null}',
      '{"type":"test:fail","name":"assertion","skip":false,"todo":false,'
        + '"failure_type":"testCodeFailure","error_code":"ERR_ASSERTION",'
        + '"error_name":"AssertionError"}',
      '{"type":"test:fail","name":"cancelled","skip":false,"todo":false,'
        + '"failure_type":"cancelledByParent",'
        + '"error_code":"ERR_TEST_FAILURE","error_name":"Error"}',
      '{"type":"test:diagnostic","message":"user\\n\u202e diagnostic"}',
      '{"type":"test:stdout","message":"out\\n\u2603"}',
      '{"type":"test:stderr","message":"err\\t\\u0000"}',
      '{"type":"test:unsupported","event_type":"test:future"}',
      '',
    ].join('\n'),
  );
});

test('v44 strictly parses and attests its module-captured Node identity', () => {
  const parsed = strictNodeSemVer(CAPTURED_RUNTIME_VERSION);
  assert.equal(parsed.version, CAPTURED_RUNTIME_VERSION);
  for (const invalid of [
    '20.0',
    '20.0.0-..',
    '020.0.0',
    '20.00.0',
    '20.0.00',
    '19.99.99',
    '99.1.2 junk',
  ]) {
    assert.throws(() => strictNodeSemVer(invalid), /Node version is invalid/);
  }
  const attested = attestCapturedRuntime(packageRoot);
  assert.equal(attested.runtime_version, CAPTURED_RUNTIME_VERSION);
  assert.equal(attested.exec_path, CAPTURED_EXEC_PATH);
  assert.deepEqual(
    attested.environment_keys,
    ['PATH', 'LANG', 'LC_ALL', 'TZ', 'PWD'],
  );
});

test('v44 stable-loads one complete failure-semantic snapshot per archive', async () => {
  const expected = {
    'v35-production-red': [
      1439,
      'sha256:26a90cc5bd62bad2b9649ce17b5e660607e8541995a2b02b5efecae09ac8b8ea',
    ],
    'v36-own-key-red': [
      1961,
      'sha256:6a8f6f16645e80ea4460142b451e70d0ae86e02433ab11989ad40209d2d35ead',
    ],
    'v37-fixed-error-red': [
      4020,
      'sha256:40ac6dbcf4a1085484a31e6e1b0b21641f7a66682100043f62004d1caacb39d7',
    ],
  };
  for (const record of SEMANTIC_SNAPSHOT_RECORDS) {
    const loaded = await loadSealedV44SemanticSnapshot(
      packageRoot,
      record.archive_id,
    );
    assert.deepEqual(
      [loaded.bytes.length, sha256(loaded.bytes)],
      expected[record.archive_id],
    );
    assert.equal(loaded.summary.user_diagnostic_events, 0);
    assert.equal(loaded.summary.unsupported_events, 0);
    assert.equal(loaded.summary.stdout_events, 0);
    assert.equal(loaded.summary.stderr_events, 0);
  }
});

test('v44 has no version selector, fallback, normalization, or narrowed engine range', async () => {
  const source = await readFile(helperPath, 'utf8');
  const packageJson = await readJson('package.json');
  assert.equal(packageJson.engines.node, '>=20');
  assert.doesNotMatch(
    source,
    /runtimeFamily|snapshotSelector|snapshotFallback|normalizeProtocol/,
  );
  assert.equal(SEMANTIC_SNAPSHOT_RECORDS.length, 3);
});

test('v44 replays every archive through sequential isolated lanes under the default root', async () => {
  const results =
    await replayAllVerifiedArchivedRedsWithIsolatedSemanticProtocol(
      packageRoot,
    );
  assert.equal(results.length, 3);
  for (const result of results) {
    assert.equal(result.invocation_parent.root_absent_after_return, true);
    assert.equal(await stat(result.invocation_parent.temporary_root).then(
      () => false,
      (error) => error.code === 'ENOENT',
    ), true);
    assert.equal(
      result.lane_a.temporary_root.startsWith(
        `${result.invocation_parent.temporary_root}${path.sep}`,
      ),
      true,
    );
    assert.equal(
      result.lane_b.temporary_root.startsWith(
        `${result.invocation_parent.temporary_root}${path.sep}`,
      ),
      true,
    );
    assert.equal(result.lane_a.root_absent_after_return, true);
    assert.equal(result.lane_b.root_absent_after_return, true);
    assert.notEqual(result.lane_a.temporary_root, result.lane_b.temporary_root);
    assert.equal(result.lane_b_observed_after_lane_a_absent, true);
    assert.equal(result.tree_verifications.length, 3);
    assert.equal(result.semantic_child_calls, 1);
    assert.equal(result.lane_a_tap_child_calls, 1);
    assert.equal(result.lane_b_tap_child_calls, 1);
  }
});

test('v44 replays every archive through the same isolated authority under private tmp', async () => {
  const previous = process.env.TMPDIR;
  process.env.TMPDIR = '/private/tmp';
  try {
    const results =
      await replayAllVerifiedArchivedRedsWithIsolatedSemanticProtocol(
        packageRoot,
      );
    for (const result of results) {
      assert.match(
        result.invocation_parent.temporary_root,
        /^\/private\/tmp\//,
      );
      assert.equal(
        result.invocation_parent.root_absent_after_return,
        true,
      );
      assert.match(result.lane_a.temporary_root, /^\/private\/tmp\//);
      assert.match(result.lane_b.temporary_root, /^\/private\/tmp\//);
      assert.equal(result.lane_a.root_absent_after_return, true);
      assert.equal(result.lane_b.root_absent_after_return, true);
      assert.equal(
        result.semantic_protocol.sha256,
        SEMANTIC_SNAPSHOT_RECORDS.find(
          ({ archive_id: id }) => id === result.archive_id,
        ).sha256,
      );
    }
  } finally {
    if (previous === undefined) delete process.env.TMPDIR;
    else process.env.TMPDIR = previous;
  }
});

test('v44 creates lane B only after lane A returned and was removed', async () => {
  const result =
    await replayVerifiedArchivedRedWithIsolatedSemanticProtocol(
      packageRoot,
      'v35-production-red',
    );
  assert.deepEqual(result.sequence, [
    'lane_a_started',
    'lane_a_returned',
    'lane_a_root_absent',
    'lane_b_started',
    'lane_b_returned',
    'lane_b_root_absent',
  ]);
  assert.equal(await stat(result.lane_a.temporary_root).then(
    () => false,
    (error) => error.code === 'ENOENT',
  ), true);
  assert.equal(await stat(result.lane_b.temporary_root).then(
    () => false,
    (error) => error.code === 'ENOENT',
  ), true);
  assert.equal(await stat(result.invocation_parent.temporary_root).then(
    () => false,
    (error) => error.code === 'ENOENT',
  ), true);

  const concurrent = await Promise.all([
    replayVerifiedArchivedRedWithIsolatedSemanticProtocol(
      packageRoot,
      'v35-production-red',
    ),
    replayVerifiedArchivedRedWithIsolatedSemanticProtocol(
      packageRoot,
      'v36-own-key-red',
    ),
  ]);
  assert.notEqual(
    concurrent[0].invocation_parent.temporary_root,
    concurrent[1].invocation_parent.temporary_root,
  );
  for (const replay of concurrent) {
    assert.equal(
      replay.lane_a.temporary_root.startsWith(
        `${replay.invocation_parent.temporary_root}${path.sep}`,
      ),
      true,
    );
    assert.equal(
      replay.lane_b.temporary_root.startsWith(
        `${replay.invocation_parent.temporary_root}${path.sep}`,
      ),
      true,
    );
    assert.equal(await stat(replay.invocation_parent.temporary_root).then(
      () => false,
      (error) => error.code === 'ENOENT',
    ), true);
  }
});

test('v44 public options are closed data and never accept a caller function', async () => {
  await assert.rejects(
    replayVerifiedArchivedRedWithIsolatedSemanticProtocol(
      packageRoot,
      'unknown-archive',
      {},
    ),
    /unknown archive id/,
  );

  let called = 0;
  await assert.rejects(
    replayVerifiedArchivedRedWithIsolatedSemanticProtocol(
      packageRoot,
      'v35-production-red',
      { spawnImpl() { called += 1; } },
    ),
    /replay options are invalid/,
  );
  assert.equal(called, 0);

  let traps = 0;
  const proxy = new Proxy({}, {
    getPrototypeOf() {
      traps += 1;
      throw new Error('hidden');
    },
  });
  await assert.rejects(
    replayVerifiedArchivedRedWithIsolatedSemanticProtocol(
      packageRoot,
      'v35-production-red',
      proxy,
    ),
    /replay options are invalid/,
  );
  assert.equal(traps, 0);

  let getters = 0;
  const accessor = {};
  Object.defineProperty(accessor, 'snapshotRoot', {
    enumerable: true,
    get() {
      getters += 1;
      return packageRoot;
    },
  });
  const symbol = { snapshotRoot: packageRoot };
  symbol[Symbol('hidden')] = true;
  const nonEnumerable = {};
  Object.defineProperty(nonEnumerable, 'snapshotRoot', {
    value: packageRoot,
    enumerable: false,
  });
  for (const value of [
    accessor,
    symbol,
    nonEnumerable,
    { snapshotRoot: packageRoot, unknown: true },
    { failurePoint: 'lane_a_tap' },
    Object.create({ snapshotRoot: packageRoot }),
    [],
    null,
    'invalid',
  ]) {
    await assert.rejects(
      replayVerifiedArchivedRedWithIsolatedSemanticProtocol(
        packageRoot,
        'v35-production-red',
        value,
      ),
      /replay options are invalid/,
    );
  }
  assert.equal(getters, 0);
});

test('v44 fixes the executable arguments environment and process limits for all children', async () => {
  const result =
    await replayVerifiedArchivedRedWithIsolatedSemanticProtocol(
      packageRoot,
      'v35-production-red',
    );
  assert.equal(result.runtime_exec_path, CAPTURED_EXEC_PATH);
  assert.equal(result.runtime_version, CAPTURED_RUNTIME_VERSION);
  assert.equal(
    result.attested_runtime_version,
    CAPTURED_RUNTIME_VERSION,
  );
  assert.deepEqual(
    result.child_controls.environment_keys,
    ['PATH', 'LANG', 'LC_ALL', 'TZ', 'PWD'],
  );
  assert.equal(result.child_controls.timeout_ms, 10_000);
  assert.equal(result.child_controls.max_buffer, 3 * 1024 * 1024);
  assert.equal(result.child_controls.host_node_options_inherited, false);
  assert.deepEqual(result.child_controls.invocations, [
    'lane_a_tap',
    'lane_b_semantic',
    'lane_b_tap',
  ]);
});

test('v44 rejects every wrong missing extra or reordered failure field', async () => {
  const original = await readFile(
    'test-results/skills/snapshots/'
      + 'writing-ai-requirements-v44-v35-semantic.jsonl',
  );
  const cases = [
    (events) => {
      events.find(({ type }) => type === 'test:fail').failure_type =
        'cancelledByParent';
    },
    (events) => {
      events.find(({ type }) => type === 'test:fail').error_code =
        'ERR_TEST_FAILURE';
    },
    (events) => {
      events.find(({ type }) => type === 'test:fail').error_name = 'TypeError';
    },
    (events) => {
      delete events.find(({ type }) => type === 'test:fail').failure_type;
    },
    (events) => {
      events.find(({ type }) => type === 'test:fail').extra = true;
    },
    (events) => {
      const event = events.find(({ type }) => type === 'test:fail');
      const reordered = {
        type: event.type,
        failure_type: event.failure_type,
        name: event.name,
        skip: event.skip,
        todo: event.todo,
        error_code: event.error_code,
        error_name: event.error_name,
      };
      events[events.indexOf(event)] = reordered;
    },
    (events) => {
      events.find(({ type }) => type === 'test:pass').failure_type =
        'testCodeFailure';
    },
  ];
  for (const mutate of cases) {
    assert.throws(
      () => inspectV44SemanticProtocol(
        mutateProtocol(original, mutate),
        'v35-production-red',
      ),
      /semantic protocol/,
    );
  }
});

test('v44 rejects cancellation TypeError diagnostic unknown and output negative cases', async () => {
  const original = await readFile(
    'test-results/skills/snapshots/'
      + 'writing-ai-requirements-v44-v35-semantic.jsonl',
  );
  const additions = [
    {
      type: 'test:diagnostic',
      message: 'user diagnostic',
    },
    {
      type: 'test:unsupported',
      event_type: 'test:future',
    },
    {
      type: 'test:stdout',
      message: 'output',
    },
    {
      type: 'test:stderr',
      message: 'error output',
    },
  ];
  for (const addition of additions) {
    assert.throws(
      () => inspectV44SemanticProtocol(
        Buffer.concat([
          original,
          Buffer.from(`${JSON.stringify(addition)}\n`),
        ]),
        'v35-production-red',
      ),
      /semantic protocol/,
    );
  }
  for (const triple of [
    ['cancelledByParent', 'ERR_TEST_FAILURE', 'Error'],
    ['testCodeFailure', null, 'TypeError'],
  ]) {
    assert.throws(
      () => inspectV44SemanticProtocol(
        mutateProtocol(original, (events) => {
          const failure = events.find(({ type }) => type === 'test:fail');
          [
            failure.failure_type,
            failure.error_code,
            failure.error_name,
          ] = triple;
        }),
        'v35-production-red',
      ),
      /semantic protocol/,
    );
  }
});

test('v44 rejects all prior outcome order name prefix suffix and whitespace mutations', async () => {
  const original = await readFile(
    'test-results/skills/snapshots/'
      + 'writing-ai-requirements-v44-v35-semantic.jsonl',
  );
  const text = original.toString('utf8');
  const mutations = [
    Buffer.from(` ${text}`),
    Buffer.from(`${text} `),
    Buffer.from(text.replace('\n', '\r\n')),
    Buffer.from(text.replace('"skip":false', '"skip": false')),
    mutateProtocol(original, (events) => events.reverse()),
    mutateProtocol(original, (events) => {
      events[0].name = `${events[0].name} changed`;
    }),
    Buffer.from(text.slice(0, -1)),
    Buffer.concat([original, original.subarray(0, original.indexOf(10) + 1)]),
  ];
  for (const mutation of mutations) {
    assert.throws(
      () => inspectV44SemanticProtocol(
        mutation,
        'v35-production-red',
      ),
      /semantic protocol/,
    );
  }
});

test('v44 rejects a changed sealed snapshot before creating either replay lane', async () => {
  const snapshotRoot = await mkdtemp(
    path.join(os.tmpdir(), 'ai-sdlc-v44-snapshot-'),
  );
  try {
    for (const record of SEMANTIC_SNAPSHOT_RECORDS) {
      const target = path.join(snapshotRoot, ...record.path.split('/'));
      await mkdir(path.dirname(target), { recursive: true });
      await copyFile(record.path, target);
    }
    await writeFile(
      path.join(
        snapshotRoot,
        ...SEMANTIC_SNAPSHOT_RECORDS[0].path.split('/'),
      ),
      '\n',
      { flag: 'a' },
    );
    const before = await listV39TemporaryRoots();
    await assert.rejects(
      replayVerifiedArchivedRedWithIsolatedSemanticProtocol(
        packageRoot,
        'v35-production-red',
        { snapshotRoot },
      ),
      /semantic snapshot/,
    );
    assert.deepEqual(await listV39TemporaryRoots(), before);
  } finally {
    await rm(snapshotRoot, { recursive: true, force: true });
  }
});

test('v44 copied-tree verifier rejects every manifest identity mutation fixture', async () => {
  const ordinary = await materializeArchive('v35-production-red');
  try {
    const verified = await verifyV44CopiedTree(
      packageRoot,
      'v35-production-red',
      ordinary.root,
    );
    assert.equal(verified.file_count, 21);
  } finally {
    await rm(ordinary.root, { recursive: true, force: true });
  }

  const fixtures = [
    async ({ root, loaded }) => {
      await writeFile(
        path.join(root, ...loaded.records[0].path.split('/')),
        '\n// comment\n',
        { flag: 'a' },
      );
    },
    async ({ root, loaded }) => {
      const target = path.join(root, ...loaded.records[0].path.split('/'));
      const bytes = await readFile(target);
      bytes[0] ^= 1;
      await writeFile(target, bytes);
    },
    async ({ root }) => {
      await writeFile(path.join(root, 'extra.mjs'), 'export default 1;\n');
    },
    async ({ root, loaded }) => {
      await unlink(path.join(root, ...loaded.records[0].path.split('/')));
    },
    async ({ root, loaded }) => {
      const target = path.join(root, ...loaded.records[0].path.split('/'));
      await unlink(target);
      await symlink('/dev/null', target);
    },
    async ({ root, loaded }) => {
      const directory = path.dirname(
        path.join(root, ...loaded.records[0].path.split('/')),
      );
      await rm(directory, { recursive: true, force: true });
      await writeFile(directory, 'directory replaced by file\n');
    },
  ];
  for (const mutate of fixtures) {
    const fixture = await materializeArchive('v35-production-red');
    try {
      await mutate(fixture);
      await assert.rejects(
        verifyV44CopiedTree(
          packageRoot,
          'v35-production-red',
          fixture.root,
        ),
        /copied tree identity is invalid/,
      );
    } finally {
      await rm(fixture.root, { recursive: true, force: true });
    }
    assert.equal(await stat(fixture.root).then(
      () => false,
      (error) => error.code === 'ENOENT',
    ), true);
  }
});

test('v44 detects runtime identity drift and fixed lane failures leave no replay roots', async () => {
  const script = [
    `import { replayVerifiedArchivedRedWithIsolatedSemanticProtocol as replay }`,
    `  from './${helperPath}';`,
    `const original = Object.getOwnPropertyDescriptor(process.versions, 'node');`,
    `Object.defineProperty(process.versions, 'node', { ...original, value: '99.1.2' });`,
    `try {`,
    `  await replay(process.cwd(), 'v35-production-red');`,
    `  console.log('accepted');`,
    `} catch (error) {`,
    `  console.log(error.message);`,
    `}`,
    '',
  ].join('\n');
  const result = spawnSync(
    process.execPath,
    ['--input-type=module', '--eval', script],
    {
      cwd: packageRoot,
      encoding: 'utf8',
      env: {
        PATH: path.dirname(process.execPath),
        LANG: 'C',
        LC_ALL: 'C',
        TZ: 'UTC',
        PWD: packageRoot,
      },
      timeout: 10_000,
      maxBuffer: 3 * 1024 * 1024,
      windowsHide: true,
    },
  );
  assert.equal(result.status, 0);
  assert.equal(result.stderr, '');
  assert.equal(result.stdout, 'runtime attestation failed\n');

  const expected = new Map([
    ['lane_a_tap', {
      error_message: 'nested RED exit was 0',
      lanes: ['lane_a'],
    }],
    ['lane_b_semantic', {
      error_message: 'semantic child wrote stderr',
      lanes: ['lane_a', 'lane_b'],
    }],
    ['lane_b_tap', {
      error_message: 'lane B TAP child wrote stderr',
      lanes: ['lane_a', 'lane_b'],
    }],
  ]);
  for (const [failurePoint, expectation] of expected) {
    const tmpdirBefore = process.env.TMPDIR ?? null;
    const receiptPromise = exerciseV44FixedLaneFailureForContract(
      packageRoot,
      'v35-production-red',
      failurePoint,
    );
    const queuedSuccessPromise =
      replayVerifiedArchivedRedWithIsolatedSemanticProtocol(
        packageRoot,
        'v35-production-red',
      );
    const [receipt, queuedSuccess] = await Promise.all([
      receiptPromise,
      queuedSuccessPromise,
    ]);
    assert.deepEqual(Object.keys(receipt), [
      'failure_point',
      'error_message',
      'real_child_returned',
      'invocation_parent',
      'lane_roots',
      'tmpdir',
    ]);
    assert.equal(receipt.failure_point, failurePoint);
    assert.equal(receipt.error_message, expectation.error_message);
    assert.equal(receipt.real_child_returned, true);
    assert.deepEqual(Object.keys(receipt.invocation_parent), [
      'temporary_root',
      'root_absent_after_return',
    ]);
    assert.equal(path.isAbsolute(
      receipt.invocation_parent.temporary_root,
    ), true);
    assert.equal(
      receipt.invocation_parent.root_absent_after_return,
      true,
    );
    assert.equal(await stat(
      receipt.invocation_parent.temporary_root,
    ).then(
      () => false,
      (error) => error.code === 'ENOENT',
    ), true);
    assert.deepEqual(
      receipt.lane_roots.map(({ lane }) => lane),
      expectation.lanes,
    );
    for (const lane of receipt.lane_roots) {
      assert.deepEqual(Object.keys(lane), [
        'lane',
        'temporary_root',
        'root_absent_after_return',
      ]);
      assert.equal(path.isAbsolute(lane.temporary_root), true);
      assert.equal(
        strictDescendant(
          receipt.invocation_parent.temporary_root,
          lane.temporary_root,
        ),
        true,
      );
      assert.equal(lane.root_absent_after_return, true);
      assert.equal(await stat(lane.temporary_root).then(
        () => false,
        (error) => error.code === 'ENOENT',
      ), true);
    }
    assert.deepEqual(receipt.tmpdir, {
      before: tmpdirBefore,
      after: tmpdirBefore,
      restored: true,
    });
    assert.equal(process.env.TMPDIR ?? null, tmpdirBefore);
    assert.equal(
      queuedSuccess.invocation_parent.root_absent_after_return,
      true,
    );
    assert.equal(await stat(
      queuedSuccess.invocation_parent.temporary_root,
    ).then(
      () => false,
      (error) => error.code === 'ENOENT',
    ), true);
  }

  await assert.rejects(
    exerciseV44FixedLaneFailureForContract(
      packageRoot,
      'v35-production-red',
      'unknown',
    ),
    /fixed lane failure point is invalid/,
  );
});

test('v44 aggregate binds all implementation and repository verification evidence', async () => {
  const aggregate = await readJson(v44AggregatePath);
  const aggregateRefreshSource = await readFile(
    aggregateRefreshPath,
    'utf8',
  );
  assert.equal(
    aggregate.status,
    'sequential_isolated_lanes_failure_semantics_green',
  );
  assert.equal(aggregate.predecessor_seal.sealed_v43_files, 18);
  assert.equal(aggregate.reporter_probe.captures_total, 156);
  assert.equal(aggregate.reporter_probe.capture_records_bound, 156);
  assert.equal(
    aggregate.reporter_probe.complete_protocol_bytes_per_capture,
    true,
  );
  assert.equal(
    aggregate.reporter_probe.original_event_order_per_capture,
    true,
  );
  assert.equal(
    aggregate.reporter_probe.raw_failure_source_paths_per_failure,
    true,
  );
  assert.deepEqual(
    aggregate.lane_failure_cleanup.failure_points,
    ['lane_a_tap', 'lane_b_semantic', 'lane_b_tap'],
  );
  assert.deepEqual(aggregate.lane_failure_cleanup.collector, {
    path: aggregateRefreshPath,
    mode: 'current_authority_dynamic_recollection',
  });
  assert.match(
    aggregateRefreshSource,
    /exerciseV44FixedLaneFailureForContract/,
  );
  assert.match(
    aggregateRefreshSource,
    /await collectCleanupReceipts\(/,
  );
  assert.doesNotMatch(
    aggregateRefreshSource,
    /ai-sdlc-v44-invocation-v35-production-red-[A-Za-z0-9]{6}/,
  );
  assert.equal(aggregate.lane_failure_cleanup.receipts.length, 3);
  assert.equal(
    Number.isFinite(Date.parse(
      aggregate.lane_failure_cleanup.collected_at,
    )),
    true,
  );
  for (const receipt of aggregate.lane_failure_cleanup.receipts) {
    assert.equal(receipt.real_child_returned, true);
    assert.equal(path.isAbsolute(
      receipt.invocation_parent.temporary_root,
    ), true);
    assert.equal(
      receipt.invocation_parent.root_absent_after_return,
      true,
    );
    assert.equal(await stat(
      receipt.invocation_parent.temporary_root,
    ).then(
      () => false,
      (error) => error.code === 'ENOENT',
    ), true);
    for (const lane of receipt.lane_roots) {
      assert.equal(
        strictDescendant(
          receipt.invocation_parent.temporary_root,
          lane.temporary_root,
        ),
        true,
      );
      assert.equal(lane.root_absent_after_return, true);
      assert.equal(await stat(lane.temporary_root).then(
        () => false,
        (error) => error.code === 'ENOENT',
      ), true);
    }
    assert.equal(receipt.tmpdir.restored, true);
    assert.equal(receipt.tmpdir.before, receipt.tmpdir.after);
    assert.equal(receipt.queued_success, true);
    assert.equal(
      receipt.queued_invocation_parent.root_absent_after_return,
      true,
    );
    assert.equal(await stat(
      receipt.queued_invocation_parent.temporary_root,
    ).then(
      () => false,
      (error) => error.code === 'ENOENT',
    ), true);
  }
  assert.equal(aggregate.runtime_matrix.length, 13);
  assert.equal(aggregate.verification.v44_contract.tests, 18);
  assert.equal(aggregate.verification.v44_contract.pass, 18);
  assert.equal(aggregate.verification.v44_contract.fail, 0);
  assert.equal(aggregate.verification.targeted.fail, 0);
  assert.equal(aggregate.verification.full.unexpected_failures, 0);
  assert.equal(aggregate.verification.full.expected_future_skill_enoent, 5);
  assert.equal(aggregate.evaluator.required, false);
  assert.equal(aggregate.evaluator.attempts, 0);
  assert.equal(aggregate.evaluator_artifacts_created, 0);
  assert.equal(aggregate.task5_started, false);
  assert.equal(aggregate.artifacts.length, 24);

  let latestBoundMtimeMs = 0;
  for (const record of aggregate.artifacts) {
    const bytes = await readFile(record.path);
    assert.equal(bytes.length, record.byte_length);
    assert.equal(sha256(bytes), record.sha256);
    latestBoundMtimeMs = Math.max(
      latestBoundMtimeMs,
      (await stat(record.path)).mtimeMs,
    );
  }
  assert.equal(
    new Date(aggregate.recorded_at).toISOString(),
    aggregate.recorded_at,
  );
  assert.equal(Date.parse(aggregate.recorded_at) > latestBoundMtimeMs, true);
  assert.equal(
    Date.parse(aggregate.recorded_at)
      >= Date.parse(aggregate.lane_failure_cleanup.collected_at),
    true,
  );
  assert.equal(
    aggregate.artifacts.some(({ path: artifactPath }) => (
      artifactPath === v44AggregatePath
    )),
    false,
  );
  assert.equal(
    aggregate.artifacts.some(({ path: artifactPath }) => (
      artifactPath === treeHelperPath
    )),
    true,
  );
  assert.equal(
    aggregate.artifacts.some(({ path: artifactPath }) => (
      artifactPath === aggregateRefreshPath
    )),
    true,
  );
  assert.equal(
    aggregate.artifacts.some(({ path: artifactPath }) => (
      artifactPath
        === 'test-results/skills/'
          + 'writing-ai-requirements-v44-spec-rereview-red.json'
    )),
    true,
  );
});
