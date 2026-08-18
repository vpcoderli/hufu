import assert from 'node:assert/strict';
import {
  mkdtemp,
  readFile,
  readdir,
  rm,
  symlink,
  unlink,
  writeFile,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  V37_ARCHIVE_ROOT,
  loadSealedV37Manifest,
  materializeValidatedArchive,
  pathIsAbsent,
  readManifestForMutation,
  replayArchivedRedInIsolation,
  validateArchivedRedClosure,
  verifyV37FinalSeal,
} from '../helpers/writing-ai-requirements-v38-isolated-red-replay.mjs';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const archiveRoot = path.join(
  packageRoot,
  ...V37_ARCHIVE_ROOT.split('/'),
);
const redEvidencePath = path.join(
  packageRoot,
  'test-results/skills/writing-ai-requirements-v38-red.json',
);
const redTapPath = path.join(
  packageRoot,
  'test-results/skills/snapshots/'
    + 'writing-ai-requirements-v38-successor-red.tap',
);
const aggregatePath = path.join(
  packageRoot,
  'test-results/skills/writing-ai-requirements-v38.json',
);

test('v38 revalidates the complete immutable v37 final seal', async () => {
  const verified = await verifyV37FinalSeal(packageRoot);
  assert.equal(verified.files, 62);
  assert.equal(
    verified.seal_sha256,
    'sha256:096c81ee1f2bdb10ce5fb542d28c6b86142b89ea322fc65abb5a0294375ee383',
  );
  assert.equal(new Set(verified.paths).size, 62);
  assert.equal(
    verified.paths.includes(
      'tests/contracts/'
        + 'writing-ai-requirements-v37-archived-red-replay.test.mjs',
    ),
    true,
  );
  assert.equal(
    verified.paths.filter(
      (recordedPath) => recordedPath.includes(
        'writing-ai-requirements-v37-production-red-closure/',
      ),
    ).length,
    7,
  );
});

test('v38 binds its genuine 4/0/4 RED and validates the exact import graph', async () => {
  const [redEvidence, redTap, loaded] = await Promise.all([
    readFile(redEvidencePath).then(JSON.parse),
    readFile(redTapPath, 'utf8'),
    loadSealedV37Manifest(packageRoot),
  ]);
  assert.deepEqual(redEvidence.observed, {
    tests: 4,
    pass: 0,
    fail: 4,
    skipped: 0,
    todo: 0,
    module_resolution_failures: 0,
    failed_capabilities: [
      'fresh temporary replay root',
      'relative_import_closure validation',
      'manifest-bound byte copy',
      'copied-root cwd',
    ],
  });
  for (const [field, value] of Object.entries({
    tests: 4,
    pass: 0,
    fail: 4,
    skipped: 0,
    todo: 0,
  })) {
    assert.match(redTap, new RegExp(`^# ${field} ${value}$`, 'm'));
  }
  const validated = await validateArchivedRedClosure({
    archiveRoot,
    manifest: loaded.manifest,
  });
  assert.equal(validated.recordedPaths.length, 7);
  assert.equal(validated.buffers.size, 7);
  assert.deepEqual(
    Object.keys(loaded.manifest.relative_import_closure).sort(),
    validated.recordedPaths
      .filter((recordedPath) => recordedPath.endsWith('.mjs'))
      .sort(),
  );
  assert.deepEqual(
    loaded.manifest.relative_import_closure[
      'lib/requirements.mjs'
    ],
    [
      'lib/frontmatter.mjs',
      'lib/project-profile.mjs',
    ],
  );
});

test('v38 copies only seven bound files, replays 20/1/19, and cleans up', async () => {
  const replay = await replayArchivedRedInIsolation(packageRoot);
  assert.deepEqual(replay.counts, {
    tests: 20,
    pass: 1,
    fail: 19,
    skipped: 0,
    todo: 0,
  });
  assert.equal(replay.copied_paths.length, 7);
  assert.equal(replay.workspace_archive_cwd, false);
  assert.equal(replay.spawn_cwd, replay.temporaryRoot);
  assert.equal(replay.current_v37_policy_copied, false);
  assert.deepEqual(replay.passing_subtests, [
    'the ordinary current policy remains a valid control',
  ]);
  assert.equal(replay.failing_subtests.length, 19);
  assert.equal(new Set(replay.failing_subtests).size, 19);
  assert.equal(await pathIsAbsent(replay.temporaryRoot), true);
});

test('v38 rejects unsafe records and false import graphs before replay', async () => {
  const cases = [
    {
      name: 'missing import edge',
      mutate(manifest) {
        manifest.relative_import_closure[
          'lib/requirements.mjs'
        ].pop();
      },
      pattern: /relative import closure mismatch/,
    },
    {
      name: 'extra import edge',
      mutate(manifest) {
        manifest.relative_import_closure[
          'scripts/generate-requirements-label-policy.mjs'
        ].push('lib/frontmatter.mjs');
      },
      pattern: /relative import closure mismatch/,
    },
    {
      name: 'missing importer',
      mutate(manifest) {
        delete manifest.relative_import_closure['lib/frontmatter.mjs'];
      },
      pattern: /keys do not equal recorded modules/,
    },
    {
      name: 'unrecorded import target',
      mutate(manifest) {
        manifest.relative_import_closure[
          'lib/requirements.mjs'
        ][0] = 'lib/not-recorded.mjs';
      },
      pattern: /unrecorded import target/,
    },
    {
      name: 'absolute file path',
      mutate(manifest) {
        manifest.files[0].path = '/tmp/escape.md';
      },
      pattern: /absolute/,
    },
    {
      name: 'traversal file path',
      mutate(manifest) {
        manifest.files[0].path = '../escape.md';
      },
      pattern: /unsafe segment/,
    },
    {
      name: 'duplicate file path',
      mutate(manifest) {
        manifest.files[1].path = manifest.files[0].path;
      },
      pattern: /not sorted|duplicate/,
    },
  ];
  for (const attack of cases) {
    const manifest = await readManifestForMutation(packageRoot);
    attack.mutate(manifest);
    await assert.rejects(
      validateArchivedRedClosure({ archiveRoot, manifest }),
      attack.pattern,
      attack.name,
    );
  }
});

test('v38 rejects current-production decoys and symlinks in copied trees', async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'v38-red-attacks-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const destination = path.join(root, 'archive');
  const manifest = await readManifestForMutation(packageRoot);
  await materializeValidatedArchive({
    archiveRoot,
    manifest,
    destination,
  });

  const currentPolicyDecoy = path.join(
    destination,
    'policies/requirements-label-policy-v37.json',
  );
  await writeFile(currentPolicyDecoy, '{}\n');
  await assert.rejects(
    validateArchivedRedClosure({
      archiveRoot: destination,
      manifest,
    }),
    /tree does not equal manifest files/,
  );
  await unlink(currentPolicyDecoy);

  const replaced = path.join(destination, 'lib/frontmatter.mjs');
  await unlink(replaced);
  await symlink('project-profile.mjs', replaced);
  await assert.rejects(
    validateArchivedRedClosure({
      archiveRoot: destination,
      manifest,
    }),
    /contains a symlink/,
  );
});

test('v38 aggregate records deterministic proof with no behavior evaluator', async () => {
  const evidence = JSON.parse(await readFile(aggregatePath));
  assert.equal(evidence.evidence_version, 38);
  assert.equal(evidence.status, 'deterministic_isolated_replay_successor_green');
  assert.equal(evidence.v37_final_seal.files, 62);
  assert.deepEqual(evidence.red.counts, {
    tests: 4,
    pass: 0,
    fail: 4,
    skipped: 0,
    todo: 0,
  });
  assert.deepEqual(evidence.green.nested_replay, {
    tests: 20,
    pass: 1,
    fail: 19,
    skipped: 0,
    todo: 0,
  });
  assert.equal(evidence.green.archive_files_copied, 7);
  assert.equal(evidence.green.archive_modules_validated, 5);
  assert.equal(evidence.green.temporary_root_removed, true);
  assert.equal(evidence.green.current_production_inputs_copied, 0);
  assert.equal(evidence.evaluator.required, false);
  assert.equal(evidence.evaluator.attempts, 0);
  assert.match(
    evidence.evaluator.reason,
    /controller-side filesystem provenance and process isolation/,
  );
  for (const [directory, pattern] of [
    [
      'test-results/skills/invocations',
      /^writing-ai-requirements-v38-attempt-\d+-invocation\.json$/,
    ],
    [
      'test-results/skills/raw',
      /^writing-ai-requirements-v38-attempt-\d+-green\.md$/,
    ],
    [
      'test-results/skills/results',
      /^writing-ai-requirements-v38-attempt-\d+-result\.json$/,
    ],
  ]) {
    const names = (await readdir(path.join(packageRoot, directory)))
      .filter((name) => pattern.test(name));
    assert.deepEqual(names, []);
  }
  assert.deepEqual(evidence.verification.expected_final_full, {
    tests: 920,
    pass: 915,
    fail: 5,
    expected_future_skill_enoent: 5,
    unexpected_failures: 0,
    skipped: 0,
    todo: 0,
  });
});
