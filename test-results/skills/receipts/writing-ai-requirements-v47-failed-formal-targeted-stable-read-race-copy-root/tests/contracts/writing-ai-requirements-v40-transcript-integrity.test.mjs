import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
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
import { fileURLToPath } from 'node:url';

import {
  TRANSCRIPT_SNAPSHOT_RECORDS,
  loadSealedTranscriptSnapshot,
  normalizeTranscript,
  replayAllVerifiedArchivedRedsWithTranscripts,
  replayVerifiedArchivedRedWithTranscript,
  verifyV40PredecessorSeals,
} from '../helpers/writing-ai-requirements-v40-transcript-integrity.mjs';
import {
  pathIsAbsent,
} from '../helpers/writing-ai-requirements-v39-sealed-child-environment.mjs';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const redTapRecord = Object.freeze({
  path:
    'test-results/skills/snapshots/'
    + 'writing-ai-requirements-v40-transcript-red.tap',
  sha256:
    'sha256:a9d107925109cdd8f0ae48da045805df43b8fa9c255c50bcf0efd8ea534ffcb6',
  byte_length: 4317,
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

function rawTranscript(normalizedTemplate, copiedRoot) {
  return normalizedTemplate
    .split('<COPIED_TEMP_ROOT>').join(copiedRoot)
    .split('<DURATION_MS>').join('1');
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

test('v40 reverifies the immutable v39, v38, and v37 seal chain', async () => {
  assert.deepEqual(await verifyV40PredecessorSeals(packageRoot), {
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

test('v40 binds the genuine fake-TAP transcript-integrity 4/0/4 RED', async () => {
  const [record, tap] = await Promise.all([
    readFile(path.join(
      packageRoot,
      'test-results/skills/writing-ai-requirements-v40-red.json',
    )).then(JSON.parse),
    readFile(path.join(packageRoot, ...redTapRecord.path.split('/'))),
  ]);
  assert.deepEqual(record.observed, {
    tests: 4,
    pass: 0,
    fail: 4,
    skipped: 0,
    todo: 0,
    v39_accepted_cases: [
      'extra indented line',
      'extra summary line',
      'extra plan line',
      'wrong and duplicate result numbers',
    ],
  });
  assert.equal(tap.length, redTapRecord.byte_length);
  assert.equal(sha256(tap), redTapRecord.sha256);
});

test('v40 stable-loads three independent normalized transcript identities', async () => {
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
      text.split('<COPIED_TEMP_ROOT>').length - 1,
      record.copied_root_occurrences,
    );
    assert.equal(
      text.split('<DURATION_MS>').length - 1,
      record.duration_lines,
    );
  }
});

test('v40 is current authority for all three complete archived transcripts', async () => {
  const results = await replayAllVerifiedArchivedRedsWithTranscripts(
    packageRoot,
  );
  assert.deepEqual(
    results.map(({ archive_id, counts }) => ({ archive_id, counts })),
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
});

test('v40 normalization changes only exact root and duration values', () => {
  const copiedRoot = path.resolve(os.tmpdir(), 'v40-normalization-root');
  const input = [
    `location: '${copiedRoot}/test.mjs:1:1'`,
    '  duration_ms: 1.25',
    '# duration_ms 9',
    'duration_ms: not-a-number',
    `unchanged ${copiedRoot} suffix`,
    '',
  ].join('\n');
  const result = normalizeTranscript(input, copiedRoot);
  assert.equal(result.copied_root_occurrences, 2);
  assert.equal(result.duration_lines, 2);
  assert.equal(
    result.normalized,
    [
      "location: '<COPIED_TEMP_ROOT>/test.mjs:1:1'",
      '  duration_ms: <DURATION_MS>',
      '# duration_ms <DURATION_MS>',
      'duration_ms: not-a-number',
      'unchanged <COPIED_TEMP_ROOT> suffix',
      '',
    ].join('\n'),
  );
  assert.equal(
    result.normalized.split('\n').length,
    input.split('\n').length,
  );
});

test('v40 rejects every transcript-structure difference in full', async () => {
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
  ];

  for (const candidate of cases) {
    await assert.rejects(
      () => replayVerifiedArchivedRedWithTranscript(
        packageRoot,
        record.archive_id,
        {
          spawnImpl(_executable, _args, options) {
            return resultWithStdout(candidate.mutate(
              rawTranscript(normalizedTemplate, options.cwd),
            ));
          },
        },
      ),
      /normalized transcript/,
      candidate.name,
    );
  }
});

test('v40 rejects a changed snapshot before starting the replay child', async () => {
  const record = TRANSCRIPT_SNAPSHOT_RECORDS[0];
  const temporaryRoot = await mkdtemp(path.join(
    os.tmpdir(),
    'ai-sdlc-v40-changed-snapshot-',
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
      () => replayVerifiedArchivedRedWithTranscript(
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
      /normalized transcript digest mismatch/,
    );
    assert.equal(spawnCalls, 0);
  } finally {
    await rm(temporaryRoot, { recursive: true, force: true });
  }
});

test('v40 aggregate binds final transcript evidence with no evaluator', async () => {
  const aggregatePath = path.join(
    packageRoot,
    'test-results/skills/writing-ai-requirements-v40.json',
  );
  assert.equal(await exists(aggregatePath), true);
  const aggregate = JSON.parse(await readFile(aggregatePath));
  assert.equal(aggregate.evidence_version, 40);
  assert.equal(
    aggregate.status,
    'deterministic_transcript_integrity_successor_green',
  );
  assert.deepEqual(aggregate.red.counts, {
    tests: 4,
    pass: 0,
    fail: 4,
    skipped: 0,
    todo: 0,
  });
  assert.deepEqual(
    aggregate.green.archived_replays.map(({ id, tests, pass, fail }) => ({
      id,
      tests,
      pass,
      fail,
    })),
    [
      { id: 'v35-production-red', tests: 8, pass: 5, fail: 3 },
      { id: 'v36-own-key-red', tests: 10, pass: 1, fail: 9 },
      { id: 'v37-fixed-error-red', tests: 20, pass: 1, fail: 19 },
    ],
  );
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
    tests: 141,
    pass: 141,
    fail: 0,
    skipped: 0,
    todo: 0,
  });
  assert.deepEqual(aggregate.verification.full, {
    tests: 936,
    pass: 931,
    fail: 5,
    expected_future_skill_enoent: 5,
    unexpected_failures: 0,
    skipped: 0,
    todo: 0,
  });
});
