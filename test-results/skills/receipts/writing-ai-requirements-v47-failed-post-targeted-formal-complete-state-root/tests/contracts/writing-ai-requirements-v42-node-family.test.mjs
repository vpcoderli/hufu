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
  MODERN_FAMILY,
  NODE_20_FAMILY,
  NODE_20_SNAPSHOT_RECORDS,
  NODE_21_FAMILY,
  NODE_21_SNAPSHOT_RECORDS,
  SNAPSHOT_FAMILY_RECORDS,
  currentRuntimeFamily,
  loadSealedFamilySnapshot,
  replayAllVerifiedArchivedRedsWithNodeTranscriptFamily,
  replayVerifiedArchivedRedWithNodeTranscriptFamily,
  runtimeFamilyForVersion,
  verifySealedFamilyRelationships,
  verifyV42PredecessorSeals,
} from '../helpers/writing-ai-requirements-v42-node-transcript-family.mjs';
import {
  pathIsAbsent,
} from '../helpers/writing-ai-requirements-v39-sealed-child-environment.mjs';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const allFamilies = [
  NODE_20_FAMILY,
  NODE_21_FAMILY,
  MODERN_FAMILY,
];
const archiveIds = NODE_20_SNAPSHOT_RECORDS.map(
  (record) => record.archive_id,
);
const redTapRecords = Object.freeze([
  Object.freeze({
    version: '20.20.2',
    path:
      'test-results/skills/snapshots/'
      + 'writing-ai-requirements-v42-node20-red.tap',
    sha256:
      'sha256:2c3c370dd3b359bd07e71441a656850bc11cd5010bf54f2bb0fd8c5e8e3b46df',
    byte_length: 4881,
  }),
  Object.freeze({
    version: '21.7.3',
    path:
      'test-results/skills/snapshots/'
      + 'writing-ai-requirements-v42-node21-red.tap',
    sha256:
      'sha256:c8b0d04993c2bad11e9ed4cddd46736b9034df2dab5bf0041014c005a282658c',
    byte_length: 4854,
  }),
]);

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

async function exists(target) {
  return access(target).then(
    () => true,
    () => false,
  );
}

function selectedRecord(archiveId) {
  const family = currentRuntimeFamily();
  return SNAPSHOT_FAMILY_RECORDS[family].find(
    (record) => record.archive_id === archiveId,
  );
}

function familyRecord(family, archiveId) {
  return SNAPSHOT_FAMILY_RECORDS[family].find(
    (record) => record.archive_id === archiveId,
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

async function assertSelectedResults(results) {
  const family = currentRuntimeFamily();
  assert.deepEqual(
    results.map(({ archive_id, counts }) => ({ archive_id, counts })),
    expectedArchiveCounts(),
  );
  assert.deepEqual(
    results.map((result) => result.runtime_family),
    [family, family, family],
  );
  assert.deepEqual(
    results.map((result) => result.runtime_version),
    [
      process.versions.node,
      process.versions.node,
      process.versions.node,
    ],
  );
  assert.deepEqual(
    results.map((result) => result.transcript.sha256),
    SNAPSHOT_FAMILY_RECORDS[family].map((record) => record.sha256),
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

async function writeSnapshot(root, record, bytes) {
  const target = path.join(root, ...record.path.split('/'));
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, bytes, { flag: 'wx' });
}

test('v42 reverifies the immutable v41 through v37 seal chain', async () => {
  assert.deepEqual(await verifyV42PredecessorSeals(packageRoot), {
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

test('v42 binds real Node20/21 RED and both empirical corrections', async () => {
  const [red, firstCorrection, secondCorrection] = await Promise.all([
    readFile(path.join(
      packageRoot,
      'test-results/skills/writing-ai-requirements-v42-red.json',
    )).then(JSON.parse),
    readFile(path.join(
      packageRoot,
      'test-results/skills/'
        + 'writing-ai-requirements-v42-three-family-red-correction.json',
    )).then(JSON.parse),
    readFile(path.join(
      packageRoot,
      'test-results/skills/'
        + 'writing-ai-requirements-v42-modern-assertion-separator-correction.json',
    )).then(JSON.parse),
  ]);
  assert.equal(red.status, 'genuine_node20_node21_family_red_before_v42_helper');
  assert.deepEqual(
    red.runs.map(({ reported_version, counts, archive_rejections }) => ({
      reported_version,
      counts,
      archive_rejections,
    })),
    [
      {
        reported_version: '20.20.2',
        counts: {
          tests: 2,
          pass: 0,
          fail: 2,
          skipped: 0,
          todo: 0,
        },
        archive_rejections: 6,
      },
      {
        reported_version: '21.7.3',
        counts: {
          tests: 2,
          pass: 0,
          fail: 2,
          skipped: 0,
          todo: 0,
        },
        archive_rejections: 6,
      },
    ],
  );
  for (const record of redTapRecords) {
    const bytes = await readFile(path.join(
      packageRoot,
      ...record.path.split('/'),
    ));
    assert.equal(bytes.length, record.byte_length);
    assert.equal(sha256(bytes), record.sha256);
  }
  assert.deepEqual(
    firstCorrection.observed_default_root_captures.map(
      ({ different_lines }) => different_lines,
    ),
    [3, 9, 19],
  );
  assert.equal(firstCorrection.supersession.normalization_changed, false);
  assert.deepEqual(
    secondCorrection.corrected_modern_to_node20_differences,
    [
      {
        archive_id: 'v35-production-red',
        exact_type_lines: 8,
        exact_four_space_assertion_lines: 0,
      },
      {
        archive_id: 'v36-own-key-red',
        exact_type_lines: 10,
        exact_four_space_assertion_lines: 0,
      },
      {
        archive_id: 'v37-fixed-error-red',
        exact_type_lines: 20,
        exact_four_space_assertion_lines: 19,
      },
    ],
  );
  assert.equal(secondCorrection.state_at_discovery.final_contract_existed, false);
  assert.equal(secondCorrection.state_at_discovery.final_aggregate_existed, false);
});

test('v42 selector is strict and replay runtime family cannot be forged', async () => {
  assert.equal(runtimeFamilyForVersion('20.0.0'), NODE_20_FAMILY);
  assert.equal(runtimeFamilyForVersion('20.20.2'), NODE_20_FAMILY);
  assert.equal(runtimeFamilyForVersion('21.7.3'), NODE_21_FAMILY);
  assert.equal(runtimeFamilyForVersion('22.0.0'), MODERN_FAMILY);
  assert.equal(runtimeFamilyForVersion('99.1.2'), MODERN_FAMILY);
  assert.equal(
    runtimeFamilyForVersion('22.0.0-rc.1'),
    MODERN_FAMILY,
  );
  for (const invalid of [
    '19.9.9',
    'v20.20.2',
    '20',
    '20.1',
    '20.01.0',
    '',
  ]) {
    assert.throws(() => runtimeFamilyForVersion(invalid), /Node/);
  }
  assert.equal(
    currentRuntimeFamily(),
    runtimeFamilyForVersion(process.versions.node),
  );
  await assert.rejects(
    () => replayVerifiedArchivedRedWithNodeTranscriptFamily(
      packageRoot,
      archiveIds[0],
      { runtimeVersion: '20.20.2' },
    ),
    /unsupported key/,
  );
  const packageRecord = JSON.parse(await readFile(path.join(
    packageRoot,
    'package.json',
  )));
  assert.equal(packageRecord.engines.node, '>=20');
});

test('v42 stable-loads nine distinct sealed family identities', async () => {
  assert.deepEqual(Object.keys(SNAPSHOT_FAMILY_RECORDS).sort(), [
    MODERN_FAMILY,
    NODE_20_FAMILY,
    NODE_21_FAMILY,
  ].sort());
  const paths = [];
  for (const family of allFamilies) {
    assert.equal(SNAPSHOT_FAMILY_RECORDS[family].length, 3);
    for (const record of SNAPSHOT_FAMILY_RECORDS[family]) {
      const sealed = await loadSealedFamilySnapshot(
        packageRoot,
        family,
        record.archive_id,
      );
      paths.push(record.path);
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
  }
  assert.equal(new Set(paths).size, 9);
});

test('v42 proves every exact sealed-family structural relationship', async () => {
  assert.deepEqual(
    await Promise.all(archiveIds.map((archiveId) => (
      verifySealedFamilyRelationships(packageRoot, archiveId)
    ))),
    [
      {
        archive_id: 'v35-production-red',
        subtests: 8,
        modern_type_lines: 8,
        modern_assertion_separator_lines: 0,
        failed_subtests: 3,
        location_token_differences: 3,
        node20_sha256:
          'sha256:ec7f8737261b449f84adb528ccbcda71fe83d88f6ca912dfab94713c320de507',
        node21_sha256:
          'sha256:eabe05ef9e94fcc4060db2a54cf8269475080ba204063e9ce5d21199e5a70e50',
        modern_sha256:
          'sha256:da9bb285c1534e77cf0c62f3ad4497af510ac84593e344fa0e05cfc6cb645bdc',
      },
      {
        archive_id: 'v36-own-key-red',
        subtests: 10,
        modern_type_lines: 10,
        modern_assertion_separator_lines: 0,
        failed_subtests: 9,
        location_token_differences: 9,
        node20_sha256:
          'sha256:8a245827027a2fb11cc82b2c1314a88609d2134a9ee9d8be0788a9c4a1369e71',
        node21_sha256:
          'sha256:7d54536d1295c7b171bbb1dadab076b47b2690facb284f9e119a4d937efdaa1c',
        modern_sha256:
          'sha256:b30675b4cc871728a9c02357da8d333e445ad35ea42365c9e3eb63d976eb9ae6',
      },
      {
        archive_id: 'v37-fixed-error-red',
        subtests: 20,
        modern_type_lines: 20,
        modern_assertion_separator_lines: 19,
        failed_subtests: 19,
        location_token_differences: 19,
        node20_sha256:
          'sha256:1b2a36f7d7a9327b3ac03a277547058478dce1d7e6d29b48f169d091991edf25',
        node21_sha256:
          'sha256:13a80033332adadfbba7db375f18584c64c60e5cf04495a5456183d553ef7a56',
        modern_sha256:
          'sha256:0d4fbedfc5f4c058ac531c6397af21df35f45c6786c91f69ce27ba2a43f318e6',
      },
    ],
  );
});

test('v42 is current authority for all archives under the default root', async () => {
  await assertSelectedResults(
    await replayAllVerifiedArchivedRedsWithNodeTranscriptFamily(packageRoot),
  );
});

test('v42 matches all archives under /private/tmp when supported', async () => {
  if (!await exists('/private/tmp')) {
    assert.notEqual(process.platform, 'darwin');
    return;
  }
  const previous = process.env.TMPDIR;
  process.env.TMPDIR = '/private/tmp';
  try {
    await assertSelectedResults(
      await replayAllVerifiedArchivedRedsWithNodeTranscriptFamily(packageRoot),
    );
  } finally {
    if (previous === undefined) {
      delete process.env.TMPDIR;
    } else {
      process.env.TMPDIR = previous;
    }
  }
});

test('v42 accepts root aliases and Node internal position changes', async () => {
  const record = selectedRecord(archiveIds[0]);
  const template = await readFile(path.join(
    packageRoot,
    ...record.path.split('/'),
  ), 'utf8');
  for (const candidate of [
    { rootSpelling: 'logical', line: 20, column: 1 },
    { rootSpelling: 'physical', line: 99999, column: 777 },
  ]) {
    const replay = await replayVerifiedArchivedRedWithNodeTranscriptFamily(
      packageRoot,
      record.archive_id,
      {
        spawnImpl(_executable, _args, options) {
          return resultWithStdout(rawTranscript(
            template,
            options.cwd,
            candidate,
          ));
        },
      },
    );
    assert.equal(replay.transcript.sha256, record.sha256);
    assert.equal(replay.runtime_family, currentRuntimeFamily());
    assert.equal(await pathIsAbsent(replay.temporaryRoot), true);
  }
});

test('v42 rejects both wrong families without fallback and snapshot tampering', async () => {
  const archiveId = archiveIds[0];
  const selectedFamily = currentRuntimeFamily();
  const selected = selectedRecord(archiveId);
  for (const wrongFamily of allFamilies.filter(
    (family) => family !== selectedFamily,
  )) {
    const wrong = familyRecord(wrongFamily, archiveId);
    const temporaryRoot = await mkdtemp(path.join(
      os.tmpdir(),
      'ai-sdlc-v42-wrong-family-',
    ));
    let spawnCalls = 0;
    try {
      const wrongBytes = await readFile(path.join(
        packageRoot,
        ...wrong.path.split('/'),
      ));
      await writeSnapshot(temporaryRoot, selected, wrongBytes);
      if (wrong.path !== selected.path) {
        await writeSnapshot(temporaryRoot, wrong, wrongBytes);
      }
      await assert.rejects(
        () => replayVerifiedArchivedRedWithNodeTranscriptFamily(
          packageRoot,
          archiveId,
          {
            snapshotRoot: temporaryRoot,
            spawnImpl() {
              spawnCalls += 1;
              return resultWithStdout('');
            },
          },
        ),
        /transcript.*(?:length|digest) mismatch/,
        `${selectedFamily} must not fall back to ${wrongFamily}`,
      );
      assert.equal(spawnCalls, 0);
    } finally {
      await rm(temporaryRoot, { recursive: true, force: true });
    }
  }

  const source = await readFile(path.join(
    packageRoot,
    ...selected.path.split('/'),
  ));
  for (const candidate of [
    {
      name: 'changed byte and hash',
      mutate(bytes) {
        const changed = Buffer.from(bytes);
        changed[0] ^= 1;
        return changed;
      },
    },
    {
      name: 'changed length',
      mutate(bytes) {
        return Buffer.concat([bytes, Buffer.from('x')]);
      },
    },
  ]) {
    const temporaryRoot = await mkdtemp(path.join(
      os.tmpdir(),
      'ai-sdlc-v42-tampered-snapshot-',
    ));
    let spawnCalls = 0;
    try {
      await writeSnapshot(
        temporaryRoot,
        selected,
        candidate.mutate(source),
      );
      await assert.rejects(
        () => replayVerifiedArchivedRedWithNodeTranscriptFamily(
          packageRoot,
          archiveId,
          {
            snapshotRoot: temporaryRoot,
            spawnImpl() {
              spawnCalls += 1;
              return resultWithStdout('');
            },
          },
        ),
        /transcript.*(?:length|digest) mismatch/,
        candidate.name,
      );
      assert.equal(spawnCalls, 0);
    } finally {
      await rm(temporaryRoot, { recursive: true, force: true });
    }
  }
});

test('v42 rejects extra, missing, reordered, duplicate, or wrong type lines', async () => {
  const archiveId = archiveIds[0];
  const selected = selectedRecord(archiveId);
  const selectedTemplate = await readFile(path.join(
    packageRoot,
    ...selected.path.split('/'),
  ), 'utf8');
  const modernRecord = familyRecord(MODERN_FAMILY, archiveId);
  const modernTemplate = await readFile(path.join(
    packageRoot,
    ...modernRecord.path.split('/'),
  ), 'utf8');
  const typeLine = "  type: 'test'";
  const cases = [
    {
      name: 'extra type line',
      source: selectedTemplate,
      mutate: (stdout) => stdout.replace(
        '  duration_ms: 1',
        `  duration_ms: 1\n${typeLine}`,
      ),
    },
    {
      name: 'missing type line',
      source: modernTemplate,
      mutate: (stdout) => stdout.replace(`${typeLine}\n`, ''),
    },
    {
      name: 'reordered type line',
      source: modernTemplate,
      mutate: (stdout) => stdout
        .replace(`${typeLine}\n`, '')
        .replace('  ---\n', `  ---\n${typeLine}\n`),
    },
    {
      name: 'duplicated type line',
      source: modernTemplate,
      mutate: (stdout) => stdout.replace(
        `${typeLine}\n`,
        `${typeLine}\n${typeLine}\n`,
      ),
    },
    {
      name: 'wrong type line',
      source: selectedTemplate.includes(typeLine)
        ? selectedTemplate
        : selectedTemplate.replace(
          '  duration_ms: <DURATION_MS>',
          "  duration_ms: <DURATION_MS>\n  type: 'suite'",
        ),
      mutate: (stdout) => stdout.replace(
        "  type: 'test'",
        "  type: 'suite'",
      ),
    },
  ];
  for (const candidate of cases) {
    await assert.rejects(
      () => replayVerifiedArchivedRedWithNodeTranscriptFamily(
        packageRoot,
        archiveId,
        {
          spawnImpl(_executable, _args, options) {
            return resultWithStdout(candidate.mutate(rawTranscript(
              candidate.source,
              options.cwd,
            )));
          },
        },
      ),
      /node-family transcript/,
      candidate.name,
    );
  }
});

test('v42 preserves every prior transcript and frame rejection', async () => {
  const archiveId = archiveIds[0];
  const record = selectedRecord(archiveId);
  const template = await readFile(path.join(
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
      mutate: (stdout) => stdout.replace('\n1..8\n', '\n# pass 5\n1..8\n'),
    },
    {
      name: 'extra plan',
      mutate: (stdout) => stdout.replace('\n1..8\n', '\n1..8\n1..8\n'),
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
      name: 'missing frame',
      mutate: (stdout) => stdout.replace(
        /\s+async Test\.run \(node:[^\n]+\)\n/,
        '\n',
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
      () => replayVerifiedArchivedRedWithNodeTranscriptFamily(
        packageRoot,
        archiveId,
        {
          spawnImpl(_executable, _args, options) {
            return resultWithStdout(candidate.mutate(rawTranscript(
              template,
              options.cwd,
            )));
          },
        },
      ),
      /node-family transcript/,
      candidate.name,
    );
  }
});

test('v42 aggregate binds the six-runtime matrix with no evaluator', async () => {
  const aggregatePath = path.join(
    packageRoot,
    'test-results/skills/writing-ai-requirements-v42.json',
  );
  assert.equal(await exists(aggregatePath), true);
  const aggregate = JSON.parse(await readFile(aggregatePath));
  assert.equal(aggregate.evidence_version, 42);
  assert.equal(
    aggregate.status,
    'deterministic_three_node_transcript_families_green',
  );
  assert.equal(aggregate.evaluator.required, false);
  assert.equal(aggregate.evaluator.attempts, 0);
  assert.equal(aggregate.task5_started, false);
  assert.deepEqual(
    aggregate.runtime_matrix.map(
      ({ reported_version, family, tests, pass, fail, skipped, todo }) => ({
        reported_version,
        family,
        tests,
        pass,
        fail,
        skipped,
        todo,
      }),
    ),
    [
      {
        reported_version: '20.20.2',
        family: NODE_20_FAMILY,
        tests: 12,
        pass: 12,
        fail: 0,
        skipped: 0,
        todo: 0,
      },
      {
        reported_version: '21.7.3',
        family: NODE_21_FAMILY,
        tests: 12,
        pass: 12,
        fail: 0,
        skipped: 0,
        todo: 0,
      },
      ...['22.23.2', '23.11.1', '24.14.1', '25.9.0'].map(
        (reportedVersion) => ({
          reported_version: reportedVersion,
          family: MODERN_FAMILY,
          tests: 12,
          pass: 12,
          fail: 0,
          skipped: 0,
          todo: 0,
        }),
      ),
    ],
  );
  for (const run of aggregate.runtime_matrix) {
    assert.deepEqual(
      run.transcript_sha256,
      SNAPSHOT_FAMILY_RECORDS[run.family].map((record) => record.sha256),
    );
  }
  for (const artifact of [
    aggregate.green.helper,
    aggregate.green.contract,
    ...aggregate.green.node20_snapshots,
    ...aggregate.green.node21_snapshots,
  ]) {
    const bytes = await readFile(path.join(
      packageRoot,
      ...artifact.path.split('/'),
    ));
    assert.equal(bytes.length, artifact.byte_length, artifact.path);
    assert.equal(sha256(bytes), artifact.sha256, artifact.path);
  }
  assert.deepEqual(aggregate.verification.targeted, {
    tests: 163,
    pass: 163,
    fail: 0,
    skipped: 0,
    todo: 0,
  });
  assert.deepEqual(aggregate.verification.full, {
    tests: 958,
    pass: 953,
    fail: 5,
    expected_future_skill_enoent: 5,
    unexpected_failures: 0,
    skipped: 0,
    todo: 0,
  });
});
