import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  access,
  mkdtemp,
  mkdir,
  readFile,
  readdir,
  rm,
  writeFile,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  CAPTURED_EXEC_PATH,
  CAPTURED_RUNTIME_VERSION,
  SEMANTIC_REPORTER_DATA_URL,
  SEMANTIC_REPORTER_RECORD,
  SEMANTIC_REPORTER_SOURCE,
  SEMANTIC_SNAPSHOT_RECORDS,
  attestCapturedRuntime,
  loadSealedSemanticSnapshot,
  replayAllVerifiedArchivedRedsWithSemanticProtocol,
  replayVerifiedArchivedRedWithSemanticProtocol,
  strictNodeSemVer,
  verifyV43PredecessorSeals,
} from '../helpers/writing-ai-requirements-v43-semantic-protocol.mjs';
import {
  ARCHIVED_RED_DESCRIPTORS,
  pathIsAbsent,
} from '../helpers/writing-ai-requirements-v39-sealed-child-environment.mjs';

const packageRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
);
const archiveIds = ARCHIVED_RED_DESCRIPTORS.map(({ id }) => id);
const reporterArgument = `--test-reporter=${SEMANTIC_REPORTER_DATA_URL}`;
const expectedEnvironmentKeys = ['PATH', 'LANG', 'LC_ALL', 'TZ', 'PWD'];

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

async function exists(target) {
  return access(target).then(
    () => true,
    (error) => {
      if (error?.code === 'ENOENT') return false;
      throw error;
    },
  );
}

function laneFor(args) {
  if (args[1] === '--test-reporter=tap') return 'tap';
  if (args[1] === reporterArgument) return 'protocol';
  throw new Error('unexpected child arguments');
}

function cloneSpawnResult(result) {
  return {
    error: result.error,
    signal: result.signal,
    status: result.status,
    stderr: result.stderr,
    stdout: result.stdout,
  };
}

const fixturePromises = new Map();
function laneFixtures(archiveId) {
  if (!fixturePromises.has(archiveId)) {
    fixturePromises.set(archiveId, (async () => {
      const fixtures = {};
      await replayVerifiedArchivedRedWithSemanticProtocol(
        packageRoot,
        archiveId,
        {
          spawnImpl(executable, args, options) {
            const result = spawnSync(executable, args, options);
            fixtures[laneFor(args)] = cloneSpawnResult(result);
            return result;
          },
        },
      );
      assert.deepEqual(Object.keys(fixtures).sort(), ['protocol', 'tap']);
      return fixtures;
    })());
  }
  return fixturePromises.get(archiveId);
}

function fixtureDispatcher(fixtures, mutate, seenCwds) {
  return (_executable, args, options) => {
    const lane = laneFor(args);
    seenCwds?.add(options.cwd);
    const result = cloneSpawnResult(fixtures[lane]);
    return mutate(lane, result, options);
  };
}

async function assertCleanup(cwds) {
  for (const cwd of cwds) {
    assert.equal(await pathIsAbsent(cwd), true, cwd);
  }
}

async function snapshotCopy(root, record, bytes) {
  const target = path.join(root, ...record.path.split('/'));
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, bytes, { flag: 'wx' });
}

test('v43 seals all v42 files and preserves the v41 through v37 chain', async () => {
  assert.deepEqual(await verifyV43PredecessorSeals(packageRoot), {
    v42: {
      files: 21,
      sha256:
        'sha256:0c5dfdbd43667548616e2f58d0dbd412c808d65c733f4c748600751123ed7f02',
    },
    v41: {
      files: 11,
      sha256:
        'sha256:22d5f772b7d0f911172ff4e615151707d2276418c67bc86a7bfe4323ee41ee0a',
    },
    v40: {
      files: 11,
      sha256:
        'sha256:1f9e8234809314d5c010c428205120112327b645c07309c63bafe4b2a7cf0c0d',
    },
    v39: {
      files: 8,
      sha256:
        'sha256:2ff7e4f9077bcf494d298f7dd5f3c3c95d0fd1fdfefc8a4cae4df9b88f111aac',
    },
    v38: {
      files: 8,
      sha256:
        'sha256:8f9a7008ff4af50886f9bfe9d48cec7e354e5bb531534a3b5c030f8f2f17741b',
    },
    v37: {
      files: 62,
      sha256:
        'sha256:096c81ee1f2bdb10ce5fb542d28c6b86142b89ea322fc65abb5a0294375ee383',
    },
  });
});

test('v43 binds the pre-GREEN prototype and genuine v42 RED', async () => {
  const [prototype, red] = await Promise.all([
    readFile(path.join(
      packageRoot,
      'test-results/skills/'
        + 'writing-ai-requirements-v43-semantic-reporter-prototype.json',
    )).then(JSON.parse),
    readFile(path.join(
      packageRoot,
      'test-results/skills/writing-ai-requirements-v43-red.json',
    )).then(JSON.parse),
  ]);
  assert.equal(
    prototype.status,
    'three_archives_semantically_stable_across_thirteen_node_boundaries',
  );
  assert.equal(prototype.capture_protocol.captures_total, 156);
  assert.equal(
    prototype.result.all_protocol_bytes_identical_per_archive,
    true,
  );
  assert.deepEqual(
    prototype.runtime_matrix.map(({ reported_version }) => reported_version),
    [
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
    ],
  );
  assert.equal(
    red.status,
    'genuine_v42_patch_identity_proxy_and_semver_red_before_v43_helper',
  );
  assert.deepEqual(
    red.portability_runs.map(({ reported_version, counts }) => ({
      reported_version,
      counts,
    })),
    ['20.0.0', '20.10.0', '22.0.0'].map((reportedVersion) => ({
      reported_version: reportedVersion,
      counts: {
        tests: 2,
        pass: 0,
        fail: 2,
        skipped: 0,
        todo: 0,
      },
    })),
  );
  assert.deepEqual(red.boundary_run.counts, {
    tests: 4,
    pass: 0,
    fail: 4,
    skipped: 0,
    todo: 0,
  });
  assert.equal(
    red.boundary_run.observations.spoofed_returned_runtime_version,
    '99.1.2',
  );
  assert.equal(
    red.boundary_run.observations.options_proxy_get_prototype_of_traps,
    1,
  );
  assert.equal(
    red.boundary_run.observations.spawn_function_proxy_apply_traps,
    1,
  );
  assert.equal(
    red.boundary_run.observations.malformed_semver_accepted,
    '20.0.0-..',
  );
  assert.equal(red.evaluator.attempts, 0);
  assert.equal(red.task5_started, false);
});

test('v43 reporter source and data URL emit only canonical semantic JSONL', async () => {
  assert.equal(Buffer.byteLength(SEMANTIC_REPORTER_SOURCE), 555);
  assert.equal(
    sha256(SEMANTIC_REPORTER_SOURCE),
    'sha256:5715a47a608245877b90fc6de419b1699232fdbb469a4cccf9982837d7aca907',
  );
  assert.equal(Buffer.byteLength(SEMANTIC_REPORTER_DATA_URL), 982);
  assert.equal(
    sha256(SEMANTIC_REPORTER_DATA_URL),
    'sha256:a9d18156cba34cd93d57b065fad09f5479b386f875a075c801614ea0ae65d0b9',
  );
  assert.deepEqual(SEMANTIC_REPORTER_RECORD, {
    source_sha256:
      'sha256:5715a47a608245877b90fc6de419b1699232fdbb469a4cccf9982837d7aca907',
    source_byte_length: 555,
    data_url_sha256:
      'sha256:a9d18156cba34cd93d57b065fad09f5479b386f875a075c801614ea0ae65d0b9',
    data_url_byte_length: 982,
  });
  assert.equal(
    decodeURIComponent(
      SEMANTIC_REPORTER_DATA_URL.split(',', 2)[1],
    ),
    SEMANTIC_REPORTER_SOURCE,
  );
  assert.doesNotMatch(
    SEMANTIC_REPORTER_SOURCE,
    /\b(?:import|duration|location|stack|failureType|error|code)\b/,
  );

  const reporter = (await import(SEMANTIC_REPORTER_DATA_URL)).default;
  async function* events() {
    yield { type: 'test:enqueue', data: { name: 'ignored' } };
    yield {
      type: 'test:pass',
      data: { name: 'pass exact', skip: 0, todo: undefined, duration_ms: 99 },
    };
    yield { type: 'test:stdout', data: { message: 'stdout exact\n' } };
    yield {
      type: 'test:fail',
      data: { name: 'fail exact', skip: true, todo: 1, stack: 'ignored' },
    };
    yield { type: 'test:stderr', data: { message: 'stderr exact\n' } };
  }
  let output = '';
  for await (const chunk of reporter(events())) output += chunk;
  assert.equal(
    output,
    [
      '{"type":"test:pass","name":"pass exact","skip":false,"todo":false}',
      '{"type":"test:stdout","message":"stdout exact\\n"}',
      '{"type":"test:fail","name":"fail exact","skip":true,"todo":true}',
      '{"type":"test:stderr","message":"stderr exact\\n"}',
      '',
    ].join('\n'),
  );
});

test('v43 strictly parses and attests the module-captured Node identity', () => {
  assert.deepEqual(strictNodeSemVer('20.0.0'), {
    version: '20.0.0',
    major: 20,
    minor: 0,
    patch: 0,
    prerelease: null,
    build: null,
  });
  assert.deepEqual(strictNodeSemVer('22.0.0-rc.1+build.5'), {
    version: '22.0.0-rc.1+build.5',
    major: 22,
    minor: 0,
    patch: 0,
    prerelease: 'rc.1',
    build: 'build.5',
  });
  for (const invalid of [
    '19.99.99',
    'v20.0.0',
    '20',
    '20.0',
    '20.00.0',
    '20.0.0-',
    '20.0.0-..',
    '20.0.0-a..b',
    '20.0.0-01',
    '20.0.0+',
    '20.0.0+a..b',
    '',
  ]) {
    assert.throws(() => strictNodeSemVer(invalid), /Node version is invalid/);
  }
  const attested = attestCapturedRuntime(packageRoot);
  assert.equal(CAPTURED_RUNTIME_VERSION, process.versions.node);
  assert.equal(CAPTURED_EXEC_PATH, process.execPath);
  assert.deepEqual(attested, {
    runtime_version: CAPTURED_RUNTIME_VERSION,
    exec_path: CAPTURED_EXEC_PATH,
    command: [CAPTURED_EXEC_PATH, '--version'],
    environment_keys: expectedEnvironmentKeys,
    timeout_ms: 10_000,
    max_buffer: 3 * 1024 * 1024,
  });
});

test('v43 stable-loads one complete semantic snapshot per archive', async () => {
  assert.deepEqual(
    SEMANTIC_SNAPSHOT_RECORDS.map(({ archive_id }) => archive_id),
    archiveIds,
  );
  assert.equal(
    new Set(SEMANTIC_SNAPSHOT_RECORDS.map(({ path: value }) => value)).size,
    3,
  );
  const expected = [
    {
      tests: 8,
      pass: 5,
      fail: 3,
      skipped: 0,
      todo: 0,
      stdout_events: 0,
      stderr_events: 0,
      byte_length: 883,
      sha256:
        'sha256:7242e2067d5274c9c547fa81ee77d3088c1317980508df4e12bca5aefcd9af22',
    },
    {
      tests: 10,
      pass: 1,
      fail: 9,
      skipped: 0,
      todo: 0,
      stdout_events: 0,
      stderr_events: 0,
      byte_length: 1077,
      sha256:
        'sha256:d749256e9c8d8ffbc210607efd20772bf5135e9ca8b60d24ddaf26b940ebf0da',
    },
    {
      tests: 20,
      pass: 1,
      fail: 19,
      skipped: 0,
      todo: 0,
      stdout_events: 0,
      stderr_events: 0,
      byte_length: 2216,
      sha256:
        'sha256:5762494d56e6126ada72434037d6506776583d449da95acd0c43b8553c6aa7ba',
    },
  ];
  for (let index = 0; index < archiveIds.length; index += 1) {
    const sealed = await loadSealedSemanticSnapshot(
      packageRoot,
      archiveIds[index],
    );
    assert.equal(sealed.bytes.length, expected[index].byte_length);
    assert.equal(sha256(sealed.bytes), expected[index].sha256);
    assert.deepEqual(sealed.summary, expected[index]);
  }
});

test('v43 has no runtime-family selector, fallback, or narrowed engine range', async () => {
  const [source, packageRecord] = await Promise.all([
    readFile(path.join(
      packageRoot,
      'tests/helpers/writing-ai-requirements-v43-semantic-protocol.mjs',
    ), 'utf8'),
    readFile(path.join(packageRoot, 'package.json')).then(JSON.parse),
  ]);
  assert.doesNotMatch(
    source,
    /\b(?:runtimeFamilyForVersion|NODE_20_FAMILY|NODE_21_FAMILY|MODERN_FAMILY|normalizeTranscript|fallback)\b/,
  );
  assert.equal(SEMANTIC_SNAPSHOT_RECORDS.length, 3);
  assert.equal(
    new Set(SEMANTIC_SNAPSHOT_RECORDS.map(({ archive_id }) => archive_id)).size,
    3,
  );
  assert.equal(packageRecord.engines.node, '>=20');
});

async function assertRealResults(results) {
  assert.deepEqual(
    results.map(({ archive_id }) => archive_id),
    archiveIds,
  );
  for (let index = 0; index < results.length; index += 1) {
    const result = results[index];
    const record = SEMANTIC_SNAPSHOT_RECORDS[index];
    assert.equal(result.runtime_version, CAPTURED_RUNTIME_VERSION);
    assert.equal(result.attested_runtime_version, CAPTURED_RUNTIME_VERSION);
    assert.equal(result.runtime_exec_path, CAPTURED_EXEC_PATH);
    assert.equal(result.executable, CAPTURED_EXEC_PATH);
    assert.deepEqual(result.environment_keys, expectedEnvironmentKeys);
    assert.equal(result.timeout_ms, 10_000);
    assert.equal(result.max_buffer, 3 * 1024 * 1024);
    assert.equal(result.tap_child_calls, 1);
    assert.equal(result.protocol_child_calls, 1);
    assert.deepEqual(result.semantic_protocol, {
      snapshot_path: record.path,
      sha256: record.sha256,
      byte_length: record.byte_length,
      tests: record.tests,
      pass: record.pass,
      fail: record.fail,
      skipped: record.skipped,
      todo: record.todo,
      stdout_events: record.stdout_events,
      stderr_events: record.stderr_events,
    });
    assert.equal(await pathIsAbsent(result.temporaryRoot), true);
  }
}

test('v43 is the single current authority under the default root', async () => {
  await assertRealResults(
    await replayAllVerifiedArchivedRedsWithSemanticProtocol(packageRoot),
  );
});

test('v43 is the same single authority under /private/tmp', async () => {
  await access('/private/tmp');
  const previous = process.env.TMPDIR;
  process.env.TMPDIR = '/private/tmp';
  try {
    await assertRealResults(
      await replayAllVerifiedArchivedRedsWithSemanticProtocol(packageRoot),
    );
  } finally {
    if (previous === undefined) {
      delete process.env.TMPDIR;
    } else {
      process.env.TMPDIR = previous;
    }
  }
});

test('v43 rejects every full-protocol outcome and byte mutation', async () => {
  const archiveId = archiveIds[0];
  const fixtures = await laneFixtures(archiveId);
  const lines = fixtures.protocol.stdout.trimEnd().split('\n');
  const first = JSON.parse(lines[0]);
  const second = JSON.parse(lines[1]);
  const cases = [
    ['prefix', (value) => `X${value}`],
    ['suffix', (value) => `${value}X`],
    ['missing outcome', () => `${lines.slice(1).join('\n')}\n`],
    ['duplicate outcome', () => `${[lines[0], ...lines].join('\n')}\n`],
    ['reordered outcomes', () => `${[
      lines[1],
      lines[0],
      ...lines.slice(2),
    ].join('\n')}\n`],
    ['wrong outcome', () => `${[
      JSON.stringify({ ...first, type: 'test:fail' }),
      ...lines.slice(1),
    ].join('\n')}\n`],
    ['wrong name', () => `${[
      JSON.stringify({ ...first, name: `${first.name} changed` }),
      ...lines.slice(1),
    ].join('\n')}\n`],
    ['skip change', () => `${[
      JSON.stringify({ ...first, skip: true }),
      ...lines.slice(1),
    ].join('\n')}\n`],
    ['todo change', () => `${[
      JSON.stringify({ ...second, todo: true }),
      lines[0],
      ...lines.slice(2),
    ].join('\n')}\n`],
    ['stdout event', (value) => (
      `${value}{"type":"test:stdout","message":"pollution"}\n`
    )],
    ['stderr event', (value) => (
      `${value}{"type":"test:stderr","message":"pollution"}\n`
    )],
    ['extra JSONL', (value) => `${value}{"type":"test:pass"}\n`],
    ['extra whitespace', (value) => value.replace('\n', ' \n')],
    ['extra null byte', (value) => `${value}\0`],
  ];
  for (const [name, mutate] of cases) {
    const seenCwds = new Set();
    await assert.rejects(
      () => replayVerifiedArchivedRedWithSemanticProtocol(
        packageRoot,
        archiveId,
        {
          spawnImpl: fixtureDispatcher(
            fixtures,
            (lane, result) => {
              if (lane === 'protocol') result.stdout = mutate(result.stdout);
              return result;
            },
            seenCwds,
          ),
        },
      ),
      /semantic protocol/,
      name,
    );
    await assertCleanup(seenCwds);
  }
});

test('v43 rejects a tampered sealed semantic snapshot before child spawn', async () => {
  const record = SEMANTIC_SNAPSHOT_RECORDS[0];
  const original = await readFile(path.join(
    packageRoot,
    ...record.path.split('/'),
  ));
  for (const [name, bytes] of [
    ['length', Buffer.concat([original, Buffer.from('x')])],
    ['digest', Buffer.from(original).fill(0x78, 0, 1)],
  ]) {
    const root = await mkdtemp(path.join(os.tmpdir(), 'ai-sdlc-v43-tamper-'));
    let calls = 0;
    try {
      await snapshotCopy(root, record, bytes);
      await assert.rejects(
        () => replayVerifiedArchivedRedWithSemanticProtocol(
          packageRoot,
          record.archive_id,
          {
            snapshotRoot: root,
            spawnImpl() {
              calls += 1;
            },
          },
        ),
        /semantic snapshot.*(?:length|digest) mismatch/,
        name,
      );
      assert.equal(calls, 0);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  }
});

test('v43 fails closed for every TAP and protocol child result failure', async () => {
  const archiveId = archiveIds[0];
  const fixtures = await laneFixtures(archiveId);
  const failures = [
    ['spawn error', (result) => {
      result.error = Object.assign(new Error('spawn'), { code: 'EFAIL' });
    }],
    ['timeout', (result) => {
      result.error = Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' });
    }],
    ['max buffer', (result) => {
      result.error = Object.assign(new Error('buffer'), { code: 'ENOBUFS' });
    }],
    ['signal', (result) => {
      result.signal = 'SIGTERM';
      result.status = null;
    }],
    ['status', (result) => {
      result.status = 0;
    }],
    ['stderr', (result) => {
      result.stderr = 'pollution';
    }],
    ['stdout type', (result) => {
      result.stdout = Buffer.from(result.stdout);
    }],
    ['missing result', () => undefined],
  ];
  for (const laneUnderTest of ['tap', 'protocol']) {
    for (const [name, mutate] of failures) {
      const seenCwds = new Set();
      await assert.rejects(
        () => replayVerifiedArchivedRedWithSemanticProtocol(
          packageRoot,
          archiveId,
          {
            spawnImpl: fixtureDispatcher(
              fixtures,
              (lane, result) => {
                if (lane !== laneUnderTest) return result;
                if (name === 'missing result') return undefined;
                mutate(result);
                return result;
              },
              seenCwds,
            ),
          },
        ),
        new RegExp(`${laneUnderTest} child`, 'i'),
        `${laneUnderTest}: ${name}`,
      );
      await assertCleanup(seenCwds);
    }
  }
});

test('v43 rejects child option drift between the TAP and protocol lanes', async () => {
  const archiveId = archiveIds[0];
  const fixtures = await laneFixtures(archiveId);
  const seenCwds = new Set();
  await assert.rejects(
    () => replayVerifiedArchivedRedWithSemanticProtocol(
      packageRoot,
      archiveId,
      {
        spawnImpl(_executable, args, options) {
          seenCwds.add(options.cwd);
          const lane = laneFor(args);
          if (lane === 'tap') options.timeout = 1;
          return cloneSpawnResult(fixtures[lane]);
        },
      },
    ),
    /child options/,
  );
  await assertCleanup(seenCwds);
});

test('v43 rejects reflection hazards without invoking or disclosing them', async () => {
  const secret = 'V43_REFLECTION_SECRET';
  let optionsProxyTraps = 0;
  const optionsProxy = new Proxy({}, {
    getPrototypeOf() {
      optionsProxyTraps += 1;
      throw new Error(secret);
    },
    ownKeys() {
      optionsProxyTraps += 1;
      return [];
    },
  });
  await assert.rejects(
    () => replayVerifiedArchivedRedWithSemanticProtocol(
      packageRoot,
      archiveIds[0],
      optionsProxy,
    ),
    (error) => {
      assert.equal(error.message, 'replay options are invalid');
      assert.doesNotMatch(error.message, new RegExp(secret));
      return true;
    },
  );
  assert.equal(optionsProxyTraps, 0);

  let functionProxyTraps = 0;
  const functionProxy = new Proxy(spawnSync, {
    apply() {
      functionProxyTraps += 1;
      throw new Error(secret);
    },
  });
  await assert.rejects(
    () => replayVerifiedArchivedRedWithSemanticProtocol(
      packageRoot,
      archiveIds[0],
      { spawnImpl: functionProxy },
    ),
    (error) => {
      assert.equal(error.message, 'spawnImpl is invalid');
      assert.doesNotMatch(error.message, new RegExp(secret));
      return true;
    },
  );
  assert.equal(functionProxyTraps, 0);

  let getterCalls = 0;
  const accessor = {};
  Object.defineProperty(accessor, 'spawnImpl', {
    enumerable: true,
    get() {
      getterCalls += 1;
      throw new Error(secret);
    },
  });
  const symbol = { [Symbol(secret)]: true };
  const nonEnumerable = {};
  Object.defineProperty(nonEnumerable, 'spawnImpl', {
    enumerable: false,
    value: spawnSync,
  });
  for (const candidate of [
    accessor,
    symbol,
    nonEnumerable,
    { hostile_secret_key: true },
    Object.create(null),
    [],
    null,
  ]) {
    await assert.rejects(
      () => replayVerifiedArchivedRedWithSemanticProtocol(
        packageRoot,
        archiveIds[0],
        candidate,
      ),
      (error) => {
        assert.equal(error.message, 'replay options are invalid');
        assert.doesNotMatch(error.message, new RegExp(secret));
        return true;
      },
    );
  }
  assert.equal(getterCalls, 0);
});

test('v43 keeps current-call identity immutable and detects later exec drift', async () => {
  const versionDescriptor = Object.getOwnPropertyDescriptor(
    process.versions,
    'node',
  );
  const execDescriptor = Object.getOwnPropertyDescriptor(process, 'execPath');
  let calls = 0;
  try {
    const replay = await replayVerifiedArchivedRedWithSemanticProtocol(
      packageRoot,
      archiveIds[0],
      {
        spawnImpl(executable, args, options) {
          const result = spawnSync(executable, args, options);
          calls += 1;
          if (calls === 1) {
            Object.defineProperty(process.versions, 'node', {
              ...versionDescriptor,
              value: '99.1.2',
            });
            Object.defineProperty(process, 'execPath', {
              ...execDescriptor,
              value: '/tmp/v43-spoofed-node',
            });
          }
          return result;
        },
      },
    );
    assert.equal(replay.runtime_version, versionDescriptor.value);
    assert.equal(replay.attested_runtime_version, versionDescriptor.value);
    assert.equal(replay.runtime_exec_path, execDescriptor.value);
    assert.equal(replay.executable, execDescriptor.value);
    assert.equal(calls, 2);

    const before = new Set(
      (await readdir(os.tmpdir()))
        .filter((name) => name.startsWith('ai-sdlc-v39-')),
    );
    await assert.rejects(
      () => replayVerifiedArchivedRedWithSemanticProtocol(
        packageRoot,
        archiveIds[0],
      ),
      /attested executable/,
    );
    const after = new Set(
      (await readdir(os.tmpdir()))
        .filter((name) => name.startsWith('ai-sdlc-v39-')),
    );
    assert.deepEqual(after, before);
  } finally {
    Object.defineProperty(process.versions, 'node', versionDescriptor);
    Object.defineProperty(process, 'execPath', execDescriptor);
  }
});

test('v43 gives both children identical sealed controls and no NODE_OPTIONS', async () => {
  const previous = process.env.NODE_OPTIONS;
  process.env.NODE_OPTIONS = '--require=/v43-hostile-parent-option.cjs';
  const calls = [];
  try {
    const replay = await replayVerifiedArchivedRedWithSemanticProtocol(
      packageRoot,
      archiveIds[0],
      {
        spawnImpl(executable, args, options) {
          calls.push({
            executable,
            args: [...args],
            cwd: options.cwd,
            environment: { ...options.env },
            timeout: options.timeout,
            maxBuffer: options.maxBuffer,
            encoding: options.encoding,
            windowsHide: options.windowsHide,
          });
          return spawnSync(executable, args, options);
        },
      },
    );
    assert.equal(calls.length, 2);
    assert.equal(calls[0].cwd, calls[1].cwd);
    assert.equal(calls[0].executable, CAPTURED_EXEC_PATH);
    assert.equal(calls[1].executable, CAPTURED_EXEC_PATH);
    assert.deepEqual(calls[0].args, [
      '--test',
      '--test-reporter=tap',
      ARCHIVED_RED_DESCRIPTORS[0].entrypoint,
    ]);
    assert.deepEqual(calls[1].args, [
      '--test',
      reporterArgument,
      ARCHIVED_RED_DESCRIPTORS[0].entrypoint,
    ]);
    for (const call of calls) {
      assert.deepEqual(Object.keys(call.environment), expectedEnvironmentKeys);
      assert.equal(call.environment.PATH, path.dirname(CAPTURED_EXEC_PATH));
      assert.equal(call.environment.LANG, 'C');
      assert.equal(call.environment.LC_ALL, 'C');
      assert.equal(call.environment.TZ, 'UTC');
      assert.equal(call.environment.PWD, call.cwd);
      assert.equal(Object.hasOwn(call.environment, 'NODE_OPTIONS'), false);
      assert.equal(call.timeout, 10_000);
      assert.equal(call.maxBuffer, 3 * 1024 * 1024);
      assert.equal(call.encoding, 'utf8');
      assert.equal(call.windowsHide, true);
    }
    assert.equal(await pathIsAbsent(replay.temporaryRoot), true);
  } finally {
    if (previous === undefined) {
      delete process.env.NODE_OPTIONS;
    } else {
      process.env.NODE_OPTIONS = previous;
    }
  }
});

test('v43 aggregate binds all runtime and repository verification evidence', async () => {
  const aggregatePath = path.join(
    packageRoot,
    'test-results/skills/writing-ai-requirements-v43.json',
  );
  assert.equal(await exists(aggregatePath), true);
  const aggregate = JSON.parse(await readFile(aggregatePath));
  assert.equal(aggregate.evidence_version, 43);
  assert.equal(
    aggregate.status,
    'single_cross_node_semantic_protocol_authority_green',
  );
  assert.deepEqual(
    aggregate.runtime_matrix.map((run) => ({
      requested_version: run.requested_version,
      reported_version: run.reported_version,
      attested_version: run.attested_version,
      tests: run.tests,
      pass: run.pass,
      fail: run.fail,
      skipped: run.skipped,
      todo: run.todo,
      protocol_sha256: run.protocol_sha256,
    })),
    [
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
    ].map((version) => ({
      requested_version: version,
      reported_version: version,
      attested_version: version,
      tests: aggregate.verification.v43_contract.tests,
      pass: aggregate.verification.v43_contract.pass,
      fail: 0,
      skipped: 0,
      todo: 0,
      protocol_sha256: SEMANTIC_SNAPSHOT_RECORDS.map(
        ({ sha256: digest }) => digest,
      ),
    })),
  );
  for (const artifact of aggregate.artifacts) {
    const bytes = await readFile(path.join(
      packageRoot,
      ...artifact.path.split('/'),
    ));
    assert.equal(bytes.length, artifact.byte_length, artifact.path);
    assert.equal(sha256(bytes), artifact.sha256, artifact.path);
  }
  assert.equal(
    new Set(aggregate.artifacts.map(({ path: value }) => value)).size,
    aggregate.artifacts.length,
  );
  assert.equal(aggregate.evaluator.required, false);
  assert.equal(aggregate.evaluator.attempts, 0);
  assert.equal(aggregate.evaluator_artifacts_created, 0);
  assert.equal(aggregate.task5_started, false);
  assert.equal(aggregate.verification.generator_check.exit_status, 0);
  assert.equal(aggregate.verification.targeted.fail, 0);
  assert.equal(aggregate.verification.targeted.skipped, 0);
  assert.equal(aggregate.verification.targeted.todo, 0);
  assert.equal(aggregate.verification.full.expected_future_skill_enoent, 5);
  assert.equal(aggregate.verification.full.unexpected_failures, 0);
  assert.equal(aggregate.verification.full.skipped, 0);
  assert.equal(aggregate.verification.full.todo, 0);
});
