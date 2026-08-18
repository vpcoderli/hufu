import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { realpathSync } from 'node:fs';
import {
  access,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  fileURLToPath,
  pathToFileURL,
} from 'node:url';

import {
  TRANSCRIPT_SNAPSHOT_RECORDS,
  loadSealedTranscriptSnapshot,
  normalizeTranscript,
  replayAllVerifiedArchivedRedsWithPortableTranscripts,
  replayVerifiedArchivedRedWithPortableTranscript,
  verifyV41PredecessorSeals,
} from '../helpers/writing-ai-requirements-v41-portable-transcript.mjs';
import {
  pathIsAbsent,
} from '../helpers/writing-ai-requirements-v39-sealed-child-environment.mjs';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const redTapRecord = Object.freeze({
  path:
    'test-results/skills/snapshots/'
    + 'writing-ai-requirements-v41-portability-red.tap',
  sha256:
    'sha256:fde5b0d7d7b06edea8b45863ad75c8e02f30423932af64c6f1fa5cc6cee36506',
  byte_length: 4208,
});

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

async function exists(target) {
  return access(target).then(
    () => true,
    () => false,
  );
}

function rawTranscript(
  normalizedTemplate,
  copiedRoot,
  {
    rootSpelling = 'physical',
    line = 1125,
    column = 7,
  } = {},
) {
  const physicalRoot = realpathSync(copiedRoot);
  const selectedRoot = rootSpelling === 'logical'
    ? copiedRoot
    : physicalRoot;
  return normalizedTemplate
    .split('<COPIED_ROOT_PATH>').join(selectedRoot)
    .split('<COPIED_ROOT_URL>').join(pathToFileURL(selectedRoot).href)
    .split('<DURATION_MS>').join('1')
    .split('<LINE>').join(String(line))
    .split('<COLUMN>').join(String(column));
}

function resultWithStdout(stdout) {
  return {
    error: undefined,
    signal: null,
    status: 1,
    stdout,
    stderr: '',
  };
}

function rewriteResultNumbers(stdout, replacements) {
  let index = 0;
  return stdout.replace(
    /^(ok|not ok) \d+ -/gm,
    (match, marker) => {
      const replacement = replacements[index];
      index += 1;
      return replacement === undefined
        ? match
        : `${marker} ${replacement} -`;
    },
  );
}

function expectedArchiveCounts() {
  return [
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
  ];
}

async function assertPortableResults(results) {
  assert.deepEqual(
    results.map(({ archive_id, counts }) => ({ archive_id, counts })),
    expectedArchiveCounts(),
  );
  assert.deepEqual(
    results.map((result) => result.transcript.sha256),
    TRANSCRIPT_SNAPSHOT_RECORDS.map((record) => record.sha256),
  );
  for (const result of results) {
    assert.deepEqual(result.environment_keys, [
      'PATH',
      'LANG',
      'LC_ALL',
      'TZ',
      'PWD',
    ]);
    assert.equal(result.timeout_ms, 10_000);
    assert.equal(result.max_buffer, 3 * 1024 * 1024);
    assert.equal(await pathIsAbsent(result.temporaryRoot), true);
  }
}

test('v41 reverifies the immutable v40 through v37 seal chain', async () => {
  assert.deepEqual(await verifyV41PredecessorSeals(packageRoot), {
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

test('v41 binds the genuine runtime-portability 2/0/2 RED', async () => {
  const [record, tap] = await Promise.all([
    readFile(path.join(
      packageRoot,
      'test-results/skills/writing-ai-requirements-v41-red.json',
    )).then(JSON.parse),
    readFile(path.join(packageRoot, ...redTapRecord.path.split('/'))),
  ]);
  assert.deepEqual(record.observed, {
    tests: 2,
    pass: 0,
    fail: 2,
    skipped: 0,
    todo: 0,
    v40_rejected_correct_cases: [
      'genuine v35 replay with actual TMPDIR=/private/tmp',
      'genuine v35 replay with one Node internal line/column-only change',
    ],
    failure: 'normalized transcript byte length mismatch',
  });
  assert.equal(tap.length, redTapRecord.byte_length);
  assert.equal(sha256(tap), redTapRecord.sha256);
});

test('v41 stable-loads three portable transcript identities', async () => {
  assert.equal(TRANSCRIPT_SNAPSHOT_RECORDS.length, 3);
  assert.equal(
    new Set(TRANSCRIPT_SNAPSHOT_RECORDS.map((record) => record.path)).size,
    3,
  );
  assert.equal(
    new Set(TRANSCRIPT_SNAPSHOT_RECORDS.map((record) => record.sha256)).size,
    3,
  );
  for (const record of TRANSCRIPT_SNAPSHOT_RECORDS) {
    const sealed = await loadSealedTranscriptSnapshot(
      packageRoot,
      record.archive_id,
    );
    assert.equal(sealed.bytes.length, record.byte_length);
    assert.equal(sha256(sealed.bytes), record.sha256);
    const text = sealed.bytes.toString('utf8');
    assert.equal(
      text.split('<COPIED_ROOT_PATH>').length - 1,
      record.path_occurrences,
    );
    assert.equal(
      text.split('<COPIED_ROOT_URL>').length - 1,
      record.url_occurrences,
    );
    assert.equal(
      text.split('<DURATION_MS>').length - 1,
      record.duration_lines,
    );
    assert.equal(
      text.split(':<LINE>:<COLUMN>').length - 1,
      record.node_internal_positions,
    );
  }
});

test('v41 normalization is narrow, longest-first, and separator-safe', async () => {
  const copiedRoot = await mkdtemp(path.join(
    os.tmpdir(),
    'ai-sdlc-v41-normalization-',
  ));
  try {
    const physicalRoot = realpathSync(copiedRoot);
    const logicalUrl = pathToFileURL(copiedRoot).href;
    const physicalUrl = pathToFileURL(physicalRoot).href;
    const input = [
      `${copiedRoot}${path.sep}child`,
      `${physicalRoot})`,
      `${copiedRoot}\\tail`,
      `${logicalUrl}/child`,
      `${physicalUrl}:tail`,
      '  duration_ms: 1.25',
      '# duration_ms 9',
      'at Test.run (node:internal/test_runner/test:1125:7)',
      'node:events:44:5',
      'node:events:44:5 suffix',
      '/tmp/not-node.mjs:44:5',
      String.raw`C:\unrelated\backslashes`,
      '',
    ].join('\n');
    const result = normalizeTranscript(input, copiedRoot);
    assert.equal(result.logical_root, copiedRoot);
    assert.equal(result.physical_root, physicalRoot);
    assert.equal(result.path_occurrences, 3);
    assert.equal(result.url_occurrences, 2);
    assert.equal(result.duration_lines, 2);
    assert.equal(result.node_internal_positions, 2);
    assert.equal(
      result.normalized,
      [
        `<COPIED_ROOT_PATH>${path.sep}child`,
        '<COPIED_ROOT_PATH>)',
        '<COPIED_ROOT_PATH>\\tail',
        '<COPIED_ROOT_URL>/child',
        '<COPIED_ROOT_URL>:tail',
        '  duration_ms: <DURATION_MS>',
        '# duration_ms <DURATION_MS>',
        'at Test.run (node:internal/test_runner/test:<LINE>:<COLUMN>)',
        'node:events:<LINE>:<COLUMN>',
        'node:events:44:5 suffix',
        '/tmp/not-node.mjs:44:5',
        String.raw`C:\unrelated\backslashes`,
        '',
      ].join('\n'),
    );
    assert.equal(
      result.normalized.split('\n').length,
      input.split('\n').length,
    );
  } finally {
    await rm(copiedRoot, { recursive: true, force: true });
  }
});

test('v41 is current authority for all archives under the default root', async () => {
  await assertPortableResults(
    await replayAllVerifiedArchivedRedsWithPortableTranscripts(packageRoot),
  );
});

test('v41 matches all archives under /private/tmp when supported', async () => {
  if (!await exists('/private/tmp')) {
    assert.notEqual(process.platform, 'darwin');
    return;
  }
  const previous = process.env.TMPDIR;
  process.env.TMPDIR = '/private/tmp';
  try {
    await assertPortableResults(
      await replayAllVerifiedArchivedRedsWithPortableTranscripts(packageRoot),
    );
  } finally {
    if (previous === undefined) {
      delete process.env.TMPDIR;
    } else {
      process.env.TMPDIR = previous;
    }
  }
});

test('v41 accepts logical or physical aliases and internal positions', async () => {
  const record = TRANSCRIPT_SNAPSHOT_RECORDS[0];
  const normalizedTemplate = await readFile(path.join(
    packageRoot,
    ...record.path.split('/'),
  ), 'utf8');
  for (const candidate of [
    { rootSpelling: 'logical', line: 20, column: 1 },
    { rootSpelling: 'physical', line: 99999, column: 777 },
  ]) {
    const replay = await replayVerifiedArchivedRedWithPortableTranscript(
      packageRoot,
      record.archive_id,
      {
        spawnImpl(_executable, _args, options) {
          return resultWithStdout(rawTranscript(
            normalizedTemplate,
            options.cwd,
            candidate,
          ));
        },
      },
    );
    assert.equal(replay.transcript.sha256, record.sha256);
    assert.equal(replay.transcript.node_internal_positions, 6);
    assert.equal(await pathIsAbsent(replay.temporaryRoot), true);
  }
});

test('v41 rejects every preserved structure or frame difference', async () => {
  const record = TRANSCRIPT_SNAPSHOT_RECORDS[0];
  const normalizedTemplate = await readFile(path.join(
    packageRoot,
    ...record.path.split('/'),
  ), 'utf8');
  const cases = [
    {
      name: 'prefix',
      mutate: (stdout) => `TRANSCRIPT PREFIX\n${stdout}`,
    },
    {
      name: 'suffix',
      mutate: (stdout) => `${stdout}TRANSCRIPT SUFFIX\n`,
    },
    {
      name: 'indented line',
      mutate: (stdout) => stdout.replace(
        '# Subtest:',
        '  transcript addition\n# Subtest:',
      ),
    },
    {
      name: 'extra summary',
      mutate: (stdout) => stdout.replace(
        '\n1..8\n',
        '\n# pass 5\n1..8\n',
      ),
    },
    {
      name: 'extra plan',
      mutate: (stdout) => stdout.replace(
        '\n1..8\n',
        '\n1..8\n1..8\n',
      ),
    },
    {
      name: 'wrong result number',
      mutate: (stdout) => rewriteResultNumbers(stdout, [9]),
    },
    {
      name: 'duplicate result number',
      mutate: (stdout) => rewriteResultNumbers(stdout, [1, 1]),
    },
    {
      name: 'reordered result numbers',
      mutate: (stdout) => rewriteResultNumbers(stdout, [2, 1]),
    },
    {
      name: 'additional duration line',
      mutate: (stdout) => stdout.replace(
        '# duration_ms 1',
        '# duration_ms 2\n# duration_ms 1',
      ),
    },
    {
      name: 'arbitrary extra line',
      mutate: (stdout) => stdout.replace(
        '\n1..8\n',
        '\nARBITRARY EXTRA LINE\n1..8\n',
      ),
    },
    {
      name: 'changed frame name',
      mutate: (stdout) => stdout.replace(
        'node:internal/test_runner/test',
        'node:internal/test_runner/changed',
      ),
    },
    {
      name: 'extra frame',
      mutate: (stdout) => stdout.replace(
        '    async Test.run',
        '    at Extra.frame (node:events:1:1)\n    async Test.run',
      ),
    },
    {
      name: 'reordered frames',
      mutate: (stdout) => stdout.replace(
        /(\s+async Test\.run [^\n]+\n)(\s+async Test\.processPendingSubtests [^\n]+\n)/,
        '$2$1',
      ),
    },
  ];

  for (const candidate of cases) {
    await assert.rejects(
      () => replayVerifiedArchivedRedWithPortableTranscript(
        packageRoot,
        record.archive_id,
        {
          spawnImpl(_executable, _args, options) {
            return resultWithStdout(candidate.mutate(rawTranscript(
              normalizedTemplate,
              options.cwd,
            )));
          },
        },
      ),
      /portable transcript/,
      candidate.name,
    );
  }
});

test('v41 rejects a changed snapshot before starting the replay child', async () => {
  const record = TRANSCRIPT_SNAPSHOT_RECORDS[0];
  const temporaryRoot = await mkdtemp(path.join(
    os.tmpdir(),
    'ai-sdlc-v41-changed-snapshot-',
  ));
  let spawnCalls = 0;
  try {
    const source = await readFile(path.join(
      packageRoot,
      ...record.path.split('/'),
    ));
    const changed = Buffer.from(source);
    changed[0] ^= 1;
    const target = path.join(temporaryRoot, ...record.path.split('/'));
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, changed, { flag: 'wx' });
    await assert.rejects(
      () => replayVerifiedArchivedRedWithPortableTranscript(
        packageRoot,
        record.archive_id,
        {
          snapshotRoot: temporaryRoot,
          spawnImpl() {
            spawnCalls += 1;
            return resultWithStdout('');
          },
        },
      ),
      /portable transcript digest mismatch/,
    );
    assert.equal(spawnCalls, 0);
  } finally {
    await rm(temporaryRoot, { recursive: true, force: true });
  }
});

test('v41 aggregate binds portable evidence with no evaluator', async () => {
  const aggregatePath = path.join(
    packageRoot,
    'test-results/skills/writing-ai-requirements-v41.json',
  );
  assert.equal(await exists(aggregatePath), true);
  const aggregate = JSON.parse(await readFile(aggregatePath));
  assert.equal(aggregate.evidence_version, 41);
  assert.equal(
    aggregate.status,
    'deterministic_runtime_portable_transcript_successor_green',
  );
  assert.deepEqual(aggregate.red.counts, {
    tests: 2,
    pass: 0,
    fail: 2,
    skipped: 0,
    todo: 0,
  });
  assert.deepEqual(
    aggregate.green.archived_replays.map(
      ({ id, tests, pass, fail, node_internal_positions }) => ({
        id,
        tests,
        pass,
        fail,
        node_internal_positions,
      }),
    ),
    [
      {
        id: 'v35-production-red',
        tests: 8,
        pass: 5,
        fail: 3,
        node_internal_positions: 6,
      },
      {
        id: 'v36-own-key-red',
        tests: 10,
        pass: 1,
        fail: 9,
        node_internal_positions: 18,
      },
      {
        id: 'v37-fixed-error-red',
        tests: 20,
        pass: 1,
        fail: 19,
        node_internal_positions: 42,
      },
    ],
  );
  assert.deepEqual(aggregate.green.temporary_roots, {
    default_captures_per_archive: 2,
    private_tmp_captures_per_archive: 2,
    normalized_identity_equal: true,
  });
  assert.equal(aggregate.green.synthetic_position_identity_equal, true);
  assert.equal(aggregate.evaluator.required, false);
  assert.equal(aggregate.evaluator.attempts, 0);
  for (const artifact of [
    aggregate.green.helper,
    aggregate.green.contract,
    ...aggregate.green.transcript_snapshots,
  ]) {
    const bytes = await readFile(path.join(
      packageRoot,
      ...artifact.path.split('/'),
    ));
    assert.equal(bytes.length, artifact.byte_length, artifact.path);
    assert.equal(sha256(bytes), artifact.sha256, artifact.path);
  }
  assert.deepEqual(aggregate.verification.targeted, {
    tests: 151,
    pass: 151,
    fail: 0,
    skipped: 0,
    todo: 0,
  });
  assert.deepEqual(aggregate.verification.full, {
    tests: 946,
    pass: 941,
    fail: 5,
    expected_future_skill_enoent: 5,
    unexpected_failures: 0,
    skipped: 0,
    todo: 0,
  });
});
