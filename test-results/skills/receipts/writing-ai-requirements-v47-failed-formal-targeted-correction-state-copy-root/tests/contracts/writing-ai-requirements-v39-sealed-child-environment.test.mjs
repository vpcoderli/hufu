import assert from 'node:assert/strict';
import {
  access,
  mkdtemp,
  readFile,
  rm,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  ARCHIVED_RED_DESCRIPTORS,
  buildSealedNodeEnvironment,
  pathIsAbsent,
  replayAllVerifiedArchivedReds,
  replayVerifiedArchivedRed,
  spawnVerifiedNodeTest,
  verifyV39PredecessorSeals,
} from '../helpers/writing-ai-requirements-v39-sealed-child-environment.mjs';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const RED_TAP_RECORD = Object.freeze({
  path:
    'test-results/skills/snapshots/'
    + 'writing-ai-requirements-v39-hostile-env-red.tap',
  sha256:
    '5b035e4cc71812fd5d492077d65eccf051074e77971a4346bfbab4718c612ff4',
  byte_length: 4580,
});

async function exists(target) {
  return access(target).then(
    () => true,
    () => false,
  );
}

function fakeExpected() {
  return {
    counts: {
      tests: 2,
      pass: 1,
      fail: 1,
      skipped: 0,
      todo: 0,
    },
    passing_subtests: ['safe control'],
    failing_subtests: ['intended historical RED'],
  };
}

function fakeTap() {
  return [
    'TAP version 13',
    '# Subtest: safe control',
    'ok 1 - safe control',
    '# Subtest: intended historical RED',
    'not ok 2 - intended historical RED',
    '1..2',
    '# tests 2',
    '# suites 0',
    '# pass 1',
    '# fail 1',
    '# cancelled 0',
    '# skipped 0',
    '# todo 0',
    '# duration_ms 1',
    '',
  ].join('\n');
}

function fakeReplay(overrides = {}) {
  return {
    error: undefined,
    signal: null,
    status: 1,
    stdout: fakeTap(),
    stderr: '',
    ...overrides,
  };
}

async function withHostileEnvironment(values, action) {
  const previous = new Map(
    Object.keys(values).map((key) => [key, process.env[key]]),
  );
  try {
    for (const [key, value] of Object.entries(values)) {
      process.env[key] = value;
    }
    return await action();
  } finally {
    for (const [key, value] of previous) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  }
}

test('v39 reverifies the linked immutable v38 and v37 final seals', async () => {
  const seals = await verifyV39PredecessorSeals(packageRoot);
  assert.deepEqual(seals, {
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

test('v39 binds the genuine hostile-import 3/0/3 RED without an evaluator', async () => {
  const [redRecord, redTap, design] = await Promise.all([
    readFile(path.join(
      packageRoot,
      'test-results/skills/writing-ai-requirements-v39-red.json',
    )).then(JSON.parse),
    readFile(path.join(
      packageRoot,
      ...RED_TAP_RECORD.path.split('/'),
    )),
    readFile(path.join(
      packageRoot,
      'docs/superpowers/specs/'
        + '2026-07-31-writing-ai-requirements-v39-sealed-child-environment-design.md',
    ), 'utf8'),
  ]);
  assert.deepEqual({
    tests: redRecord.observed.tests,
    pass: redRecord.observed.pass,
    fail: redRecord.observed.fail,
    skipped: redRecord.observed.skipped,
    todo: redRecord.observed.todo,
  }, {
    tests: 3,
    pass: 0,
    fail: 3,
    skipped: 0,
    todo: 0,
  });
  assert.deepEqual(
    redRecord.observed.old_v38_nested_counts_before_sentinel_assertion,
    { tests: 20, pass: 1, fail: 19, skipped: 0, todo: 0 },
  );
  assert.equal(
    redRecord.observed.hostile_node_options_data_import_wrote_sentinel,
    true,
  );
  assert.equal(redTap.length, RED_TAP_RECORD.byte_length);
  const { createHash } = await import('node:crypto');
  assert.equal(
    createHash('sha256').update(redTap).digest('hex'),
    RED_TAP_RECORD.sha256,
  );
  assert.match(design, /No v39 behavior evaluator is authorized or useful/);
  for (const relativePath of [
    'test-results/skills/raw/writing-ai-requirements-v39-attempt-1.md',
    'test-results/skills/results/writing-ai-requirements-v39-attempt-1-result.json',
    'tests/evaluators/writing-ai-requirements-v39-evaluator.test.mjs',
  ]) {
    assert.equal(
      await exists(path.join(packageRoot, ...relativePath.split('/'))),
      false,
      relativePath,
    );
  }
});

test('v39 safely replays all three frozen archives and removes every copy', async () => {
  const replays = await replayAllVerifiedArchivedReds(packageRoot);
  assert.deepEqual(
    replays.map(({ archive_id, counts }) => ({ archive_id, counts })),
    [
      {
        archive_id: 'v35-production-red',
        counts: { tests: 8, pass: 5, fail: 3, skipped: 0, todo: 0 },
      },
      {
        archive_id: 'v36-own-key-red',
        counts: { tests: 10, pass: 1, fail: 9, skipped: 0, todo: 0 },
      },
      {
        archive_id: 'v37-fixed-error-red',
        counts: { tests: 20, pass: 1, fail: 19, skipped: 0, todo: 0 },
      },
    ],
  );
  assert.deepEqual(
    replays.map((replay) => replay.copied_paths.length),
    [21, 6, 7],
  );
  assert.deepEqual(
    replays.map((replay) => replay.environment_keys),
    ARCHIVED_RED_DESCRIPTORS.map(() => [
      'PATH',
      'LANG',
      'LC_ALL',
      'TZ',
      'PWD',
    ]),
  );
  const copiedAuditVerifier =
    'test-results/skills/snapshots/'
    + 'writing-ai-requirements-v34-replay-verifier.mjs';
  assert.equal(replays[0].copied_paths.includes(copiedAuditVerifier), true);
  assert.equal(replays[0].reachable_modules.includes(copiedAuditVerifier), false);
  assert.deepEqual(
    await Promise.all(
      replays.map((replay) => pathIsAbsent(replay.temporaryRoot)),
    ),
    [true, true, true],
  );
});

test('v39 excludes hostile host capabilities and blocks a real preload sentinel', async () => {
  const sentinelRoot = await mkdtemp(path.join(
    os.tmpdir(),
    'ai-sdlc-v39-safe-node-options-',
  ));
  const sentinelPath = path.join(sentinelRoot, 'must-not-exist');
  const moduleSource = [
    "import { appendFileSync } from 'node:fs';",
    `appendFileSync(${JSON.stringify(sentinelPath)}, 'executed\\n');`,
  ].join('');
  const hostile = {
    NODE_OPTIONS:
      `--import=data:text/javascript,${encodeURIComponent(moduleSource)}`,
    NODE_PATH: '/hostile/node/path',
    INIT_CWD: '/hostile/init/cwd',
    LD_PRELOAD: '/hostile/preload.so',
    DYLD_INSERT_LIBRARIES: '/hostile/preload.dylib',
    AI_SDLC_V39_UNKNOWN_SENTINEL: 'must-not-cross',
  };
  try {
    const replay = await withHostileEnvironment(hostile, () => (
      replayVerifiedArchivedRed(packageRoot, 'v37-fixed-error-red')
    ));
    assert.deepEqual(replay.counts, {
      tests: 20,
      pass: 1,
      fail: 19,
      skipped: 0,
      todo: 0,
    });
    assert.equal(await exists(sentinelPath), false);
    assert.deepEqual(replay.environment_keys, [
      'PATH',
      'LANG',
      'LC_ALL',
      'TZ',
      'PWD',
    ]);
    assert.equal(await pathIsAbsent(replay.temporaryRoot), true);
  } finally {
    await rm(sentinelRoot, { recursive: true, force: true });
  }
});

test('v39 spawn seam exposes only fixed executable, arguments, limits, and allowlist', async () => {
  const captured = {};
  const cwd = path.resolve(os.tmpdir(), 'ai-sdlc-v39-captured-root');
  const hostile = {
    NODE_OPTIONS: '--import=data:text/javascript,throw%20new%20Error()',
    NODE_PATH: '/hostile/node/path',
    INIT_CWD: '/hostile/init/cwd',
    LD_PRELOAD: '/hostile/preload.so',
    DYLD_INSERT_LIBRARIES: '/hostile/preload.dylib',
    AI_SDLC_V39_UNKNOWN_SENTINEL: 'must-not-cross',
  };
  await withHostileEnvironment(hostile, async () => {
    const result = spawnVerifiedNodeTest({
      cwd,
      entrypoint: 'tests/contracts/archived-red.test.mjs',
      expected: fakeExpected(),
      spawnImpl(executable, args, options) {
        Object.assign(captured, { executable, args, options });
        return fakeReplay();
      },
    });
    assert.equal(result.timeout_ms, 10_000);
    assert.equal(result.max_buffer, 3 * 1024 * 1024);
  });
  assert.equal(captured.executable, process.execPath);
  assert.deepEqual(captured.args, [
    '--test',
    '--test-reporter=tap',
    'tests/contracts/archived-red.test.mjs',
  ]);
  assert.equal(captured.options.cwd, cwd);
  assert.equal(captured.options.encoding, 'utf8');
  assert.equal(captured.options.timeout, 10_000);
  assert.equal(captured.options.maxBuffer, 3 * 1024 * 1024);
  assert.equal(captured.options.windowsHide, true);
  assert.deepEqual(captured.options.env, {
    PATH: path.dirname(process.execPath),
    LANG: 'C',
    LC_ALL: 'C',
    TZ: 'UTC',
    PWD: cwd,
  });
  assert.deepEqual(buildSealedNodeEnvironment(cwd), captured.options.env);
  for (const hostileKey of Object.keys(hostile)) {
    assert.equal(hostileKey in captured.options.env, false, hostileKey);
  }
});

test('v39 fails closed on timeout and spawn errors without waiting', () => {
  const cwd = path.resolve(os.tmpdir(), 'ai-sdlc-v39-timeout-root');
  assert.throws(
    () => spawnVerifiedNodeTest({
      cwd,
      entrypoint: 'tests/contracts/archived-red.test.mjs',
      expected: fakeExpected(),
      spawnImpl() {
        const error = new Error('spawn timed out');
        error.code = 'ETIMEDOUT';
        return fakeReplay({
          error,
          signal: 'SIGTERM',
          status: null,
          stdout: '',
        });
      },
    }),
    /nested RED spawn failed: ETIMEDOUT/,
  );
});

test('v39 rejects signal, status, stderr, and full-TAP pollution', () => {
  const cwd = path.resolve(os.tmpdir(), 'ai-sdlc-v39-rejection-root');
  const cases = [
    {
      name: 'signal',
      replay: fakeReplay({ signal: 'SIGTERM', status: null }),
      pattern: /terminated by signal: SIGTERM/,
    },
    {
      name: 'wrong status',
      replay: fakeReplay({ status: 0 }),
      pattern: /nested RED exit was 0/,
    },
    {
      name: 'stderr',
      replay: fakeReplay({ stderr: 'external warning\n' }),
      pattern: /nested RED wrote stderr/,
    },
    {
      name: 'appended TAP pollution',
      replay: fakeReplay({ stdout: `${fakeTap()}EXTERNAL POLLUTION\n` }),
      pattern: /TAP contains top-level pollution|trailer is incomplete or polluted/,
    },
    {
      name: 'in-band TAP pollution',
      replay: fakeReplay({
        stdout: fakeTap().replace(
          '# Subtest: safe control',
          '# external preload output\n# Subtest: safe control',
        ),
      }),
      pattern: /TAP contains top-level pollution/,
    },
  ];
  for (const candidate of cases) {
    assert.throws(
      () => spawnVerifiedNodeTest({
        cwd,
        entrypoint: 'tests/contracts/archived-red.test.mjs',
        expected: fakeExpected(),
        spawnImpl: () => candidate.replay,
      }),
      candidate.pattern,
      candidate.name,
    );
  }
});

test('v39 aggregate binds the final controller-isolation proof and verification', async () => {
  const aggregate = JSON.parse(await readFile(path.join(
    packageRoot,
    'test-results/skills/writing-ai-requirements-v39.json',
  )));
  assert.equal(aggregate.evidence_version, 39);
  assert.equal(
    aggregate.status,
    'deterministic_sealed_child_environment_successor_green',
  );
  assert.deepEqual(aggregate.red.counts, {
    tests: 3,
    pass: 0,
    fail: 3,
    skipped: 0,
    todo: 0,
  });
  assert.deepEqual(
    aggregate.green.archived_replays.map((replay) => ({
      id: replay.id,
      tests: replay.tests,
      pass: replay.pass,
      fail: replay.fail,
      skipped: replay.skipped,
      todo: replay.todo,
    })),
    [
      {
        id: 'v35-production-red',
        tests: 8,
        pass: 5,
        fail: 3,
        skipped: 0,
        todo: 0,
      },
      {
        id: 'v36-own-key-red',
        tests: 10,
        pass: 1,
        fail: 9,
        skipped: 0,
        todo: 0,
      },
      {
        id: 'v37-fixed-error-red',
        tests: 20,
        pass: 1,
        fail: 19,
        skipped: 0,
        todo: 0,
      },
    ],
  );
  assert.deepEqual(aggregate.green.sealed_child.environment_keys, [
    'PATH',
    'LANG',
    'LC_ALL',
    'TZ',
    'PWD',
  ]);
  assert.equal(aggregate.green.sealed_child.timeout_ms, 10_000);
  assert.equal(aggregate.green.sealed_child.max_buffer_bytes, 3 * 1024 * 1024);
  assert.equal(aggregate.evaluator.required, false);
  assert.equal(aggregate.evaluator.attempts, 0);

  const { createHash } = await import('node:crypto');
  for (const record of [
    aggregate.green.helper,
    aggregate.green.contract,
  ]) {
    const bytes = await readFile(path.join(
      packageRoot,
      ...record.path.split('/'),
    ));
    assert.equal(bytes.length, record.byte_length, record.path);
    assert.equal(
      `sha256:${createHash('sha256').update(bytes).digest('hex')}`,
      record.sha256,
      record.path,
    );
  }
  assert.deepEqual(aggregate.verification.v39_contract, {
    tests: 8,
    pass: 8,
    fail: 0,
    skipped: 0,
    todo: 0,
  });
  assert.deepEqual(aggregate.verification.targeted, {
    tests: 133,
    pass: 133,
    fail: 0,
    skipped: 0,
    todo: 0,
  });
  assert.deepEqual(aggregate.verification.full, {
    tests: 928,
    pass: 923,
    fail: 5,
    expected_future_skill_enoent: 5,
    unexpected_failures: 0,
    skipped: 0,
    todo: 0,
  });
});
