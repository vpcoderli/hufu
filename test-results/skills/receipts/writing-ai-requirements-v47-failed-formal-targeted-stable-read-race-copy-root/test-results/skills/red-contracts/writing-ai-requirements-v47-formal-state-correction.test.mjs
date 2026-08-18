import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  lstatSync,
  realpathSync,
  writeFileSync,
} from 'node:fs';
import {
  copyFile,
  cp,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  unlink,
  utimes,
  writeFile,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  buildV47SourceTreeSealForContract,
  runV47EvidenceCommandForContract,
  V47_EVIDENCE_CATEGORIES,
  V47_EVIDENCE_PATHS,
} from '../collectors/writing-ai-requirements-v47-evidence-collector.mjs';
import { assertFormalStateForContract } from './writing-ai-requirements-v47-pathless-cancellation-correction.test.mjs';

const PACKAGE_ROOT = realpathSync(path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../..',
));
const CORRECTION_PATH =
  'test-results/skills/red-contracts/'
  + 'writing-ai-requirements-v47-pathless-cancellation-correction.test.mjs';
const ARCHIVED_COPY_ROOT = path.join(
  PACKAGE_ROOT,
  'test-results/skills/receipts/'
    + 'writing-ai-requirements-v47-failed-formal-targeted-correction-state-copy-root',
);
const ARCHIVED_PIPELINE_PATH = path.join(
  PACKAGE_ROOT,
  'test-results/skills/receipts/'
    + 'writing-ai-requirements-v47-failed-formal-targeted-correction-state-pipeline-request.json',
);
const SOURCE_SEAL_PATH =
  'test-results/skills/seals/writing-ai-requirements-v47-source-tree-seal.json';
const PIPELINE_PATH =
  'test-results/skills/receipts/writing-ai-requirements-v47-pipeline-request.json';
const MANIFEST_PATH =
  'test-results/skills/receipts/writing-ai-requirements-v47-aggregate-request.json';
const COPY_ROOT_PATH =
  'test-results/skills/receipts/writing-ai-requirements-v47-copy-root';
const CALLER_TMPDIR_PATH =
  'test-results/skills/receipts/writing-ai-requirements-v47-caller-tmpdir';
const CLOSED_ENVIRONMENT = Object.freeze({ LANG: 'C', LC_ALL: 'C', TZ: 'UTC' });
const EXCLUDED_ARCHIVE_FIXTURES = Object.freeze([
  'test-results/skills/receipts/'
    + 'writing-ai-requirements-v47-failed-pathless-cancellation-pipeline-request.json',
  'test-results/skills/receipts/'
    + 'writing-ai-requirements-v47-failed-pathless-cancellation-copy-root',
  'test-results/skills/receipts/'
    + 'writing-ai-requirements-v47-failed-pathless-cancellation-caller-tmpdir',
  'test-results/skills/receipts/'
    + 'writing-ai-requirements-v47-failed-formal-copy-core-pipeline-request.json',
  'test-results/skills/receipts/'
    + 'writing-ai-requirements-v47-failed-formal-copy-core-copy-root',
]);

function callerTmpdirAuthority(absolute) {
  const identity = lstatSync(absolute, { bigint: true });
  assert.equal(identity.isDirectory(), true);
  assert.equal(identity.isSymbolicLink(), false);
  return {
    canonical_path: absolute,
    device: String(identity.dev),
    inode: String(identity.ino),
    mode: `0${Number(identity.mode & 0o777n).toString(8).padStart(3, '0')}`,
    empty: true,
  };
}

async function writeCanonicalJson(root, relative, value) {
  const absolute = path.join(root, relative);
  await mkdir(path.dirname(absolute), { recursive: true });
  await writeFile(absolute, `${JSON.stringify(value, null, 2)}\n`);
}

async function writeRefreshedCopy(root, copyRoot, seal) {
  const copyPaths = [...seal.records.map(({ path: relative }) => relative), SOURCE_SEAL_PATH];
  let timestamp = Date.now() / 1000 + 2;
  for (const relative of copyPaths) {
    const source = path.join(root, relative);
    const target = path.join(copyRoot, relative);
    await mkdir(path.dirname(target), { recursive: true });
    await copyFile(source, target);
    await utimes(target, timestamp, timestamp);
    timestamp += 0.001;
  }
}

function aggregateRequestManifest(request) {
  const artifactEntry = V47_EVIDENCE_PATHS.at(-1);
  return {
    package_root: request.package_root,
    pipeline_request_path: PIPELINE_PATH,
    source_tree_seal_path: request.source_tree_seal_path,
    artifact_seal_path: request.artifact_seal_path,
    refresher_path: request.refresher_path,
    artifact_seal_exclusions: {
      artifact_seal_path: request.artifact_seal_path,
      aggregate_output_path: request.expected_output_path,
      chronological_category: artifactEntry.category,
      chronological_paths: [
        artifactEntry.stdout_path,
        artifactEntry.stderr_path,
        artifactEntry.receipt_path,
      ],
    },
    expected_current_runtime: request.expected_current_runtime,
    expected_output_path: request.expected_output_path,
    entries: V47_EVIDENCE_PATHS,
  };
}

async function formalInProgressFixture() {
  const temporary = await mkdtemp(path.join(os.tmpdir(), 'v47-formal-in-progress-'));
  const root = realpathSync(temporary);
  await cp(ARCHIVED_COPY_ROOT, root, { recursive: true });
  for (const relative of EXCLUDED_ARCHIVE_FIXTURES) {
    const target = path.join(root, relative);
    await mkdir(path.dirname(target), { recursive: true });
    await cp(path.join(PACKAGE_ROOT, relative), target, { recursive: true });
  }
  await writeFile(
    path.join(root, CORRECTION_PATH),
    await readFile(path.join(PACKAGE_ROOT, CORRECTION_PATH)),
  );

  const seal = buildV47SourceTreeSealForContract(root);
  await writeCanonicalJson(root, SOURCE_SEAL_PATH, { files: seal.records });
  const copyRoot = path.join(root, COPY_ROOT_PATH);
  await mkdir(copyRoot, { recursive: true });
  await writeRefreshedCopy(root, copyRoot, seal);

  const callerTmpdir = path.join(root, CALLER_TMPDIR_PATH);
  await mkdir(callerTmpdir, { recursive: true, mode: 0o700 });
  chmodSync(callerTmpdir, 0o700);
  const tmpdirAuthority = callerTmpdirAuthority(callerTmpdir);

  const request = JSON.parse(await readFile(ARCHIVED_PIPELINE_PATH, 'utf8'));
  request.package_root = root;
  request.expected_current_runtime = process.versions.node;
  request.category_requests = request.category_requests.map((entry, index) => {
    const category = V47_EVIDENCE_CATEGORIES[index];
    assert.equal(entry.category, category.category);
    const usesTmpdir = entry.caller_tmpdir_authority !== null;
    return {
      ...entry,
      requested_runtime: category.requested_runtime ?? process.versions.node,
      cwd: category.category === 'pre_aggregate_core_copy' ? copyRoot : root,
      current_cwd: root,
      tree_identity: seal.sha256,
      caller_tmpdir_authority: usesTmpdir ? tmpdirAuthority : null,
      env: {
        ...CLOSED_ENVIRONMENT,
        ...(usesTmpdir ? { TMPDIR: callerTmpdir } : {}),
      },
    };
  });
  await writeCanonicalJson(root, PIPELINE_PATH, request);
  await writeCanonicalJson(root, MANIFEST_PATH, aggregateRequestManifest(request));
  return { root, request, publishedPrefixLength: 0 };
}

function runCorrection(root, namePattern) {
  return spawnSync(
    realpathSync(process.execPath),
    [
      '--test',
      '--test-reporter=tap',
      ...(namePattern === undefined ? [] : [`--test-name-pattern=${namePattern}`]),
      CORRECTION_PATH,
    ],
    {
      cwd: root,
      env: CLOSED_ENVIRONMENT,
      encoding: 'utf8',
      timeout: 180_000,
      maxBuffer: 32 * 1024 * 1024,
    },
  );
}

function assertCorrectionGreen(result, expectedTests, expectedPass, expectedSkipped) {
  assert.equal(result.error, undefined, result.error?.message);
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  assert.match(result.stdout, new RegExp(`# tests ${expectedTests}\\n`));
  assert.match(result.stdout, new RegExp(`# pass ${expectedPass}\\n`));
  assert.match(result.stdout, /# fail 0\n/);
  assert.match(result.stdout, new RegExp(`# skipped ${expectedSkipped}\\n`));
}

async function publishCategory(root, index, result) {
  const entry = V47_EVIDENCE_PATHS[index];
  await mkdir(path.dirname(path.join(root, entry.stdout_path)), { recursive: true });
  await mkdir(path.dirname(path.join(root, entry.receipt_path)), { recursive: true });
  await writeFile(
    path.join(root, entry.stdout_path),
    Buffer.from(result.raw_stdout_base64, 'base64'),
  );
  await writeFile(
    path.join(root, entry.stderr_path),
    Buffer.from(result.raw_stderr_base64, 'base64'),
  );
  await writeCanonicalJson(root, entry.receipt_path, result.receipt);
}

async function removeTriplet(root, index) {
  const entry = V47_EVIDENCE_PATHS[index];
  for (const relative of [entry.stdout_path, entry.stderr_path, entry.receipt_path]) {
    await unlink(path.join(root, relative)).catch((error) => {
      if (error?.code !== 'ENOENT') throw error;
    });
  }
}

test('v47 formal state rejects a foreign executable for every current-runtime category', async () => {
  const fixture = await formalInProgressFixture();
  try {
    const currentCategory = V47_EVIDENCE_CATEGORIES.findIndex(
      ({ requested_runtime: runtime }) => runtime === null,
    );
    assert.notEqual(currentCategory, -1);
    fixture.request.category_requests[currentCategory].captured_executable = '/bin/sh';
    await writeCanonicalJson(fixture.root, PIPELINE_PATH, fixture.request);
    assert.throws(
      () => assertFormalStateForContract(fixture.root),
      assert.AssertionError,
    );
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }
});

test('v47 correction accepts zero and genuine continuous prefixes and rejects every partial or gapped publication', async () => {
  const fixture = await formalInProgressFixture();
  try {
    assert.equal(fixture.publishedPrefixLength, 0);
    assertCorrectionGreen(runCorrection(fixture.root), 3, 3, 0);

    const genuine = runV47EvidenceCommandForContract(
      fixture.request.category_requests[0],
    );
    await publishCategory(fixture.root, 0, genuine);
    const targetTest =
      'v47 pathless cancellation correction preserves the failed archive '
      + 'and runs the exact matrix in a closed environment';
    assertCorrectionGreen(runCorrection(fixture.root, targetTest), 1, 1, 0);

    const first = V47_EVIDENCE_PATHS[0];
    const firstStdout = await readFile(path.join(fixture.root, first.stdout_path));
    const firstStderr = await readFile(path.join(fixture.root, first.stderr_path));
    const firstReceipt = await readFile(path.join(fixture.root, first.receipt_path));

    const racedReceipt = JSON.parse(firstReceipt.toString('utf8'));
    racedReceipt.duration_ms += 1;
    const raceCases = [
      {
        relative: first.stdout_path,
        original: firstStdout,
        replacement: Buffer.concat([
          firstStdout,
          Buffer.from('\nforeign-after-first-pass\n'),
        ]),
      },
      {
        relative: first.stderr_path,
        original: firstStderr,
        replacement: Buffer.concat([
          firstStderr,
          Buffer.from('foreign-after-first-pass\n'),
        ]),
      },
      {
        relative: first.receipt_path,
        original: firstReceipt,
        replacement: Buffer.from(`${JSON.stringify(racedReceipt, null, 2)}\n`),
      },
    ];
    for (const race of raceCases) {
      let raceCalls = 0;
      assert.throws(
        () => assertFormalStateForContract(fixture.root, {
          afterPublishedPrefixFirstPass() {
            raceCalls += 1;
            writeFileSync(path.join(fixture.root, race.relative), race.replacement);
          },
        }),
        assert.AssertionError,
      );
      assert.equal(raceCalls, 1);
      assert.deepEqual(
        await readFile(path.join(fixture.root, race.relative)),
        race.replacement,
      );
      await writeFile(path.join(fixture.root, race.relative), race.original);
    }

    await unlink(path.join(fixture.root, first.stderr_path));
    await unlink(path.join(fixture.root, first.receipt_path));
    let rejected = runCorrection(fixture.root, targetTest);
    assert.notEqual(rejected.status, 0);
    assert.match(rejected.stdout, /incomplete formal triplet: pre_aggregate_core_current/);

    await writeFile(path.join(fixture.root, first.stderr_path), firstStderr);
    rejected = runCorrection(fixture.root, targetTest);
    assert.notEqual(rejected.status, 0);
    assert.match(rejected.stdout, /incomplete formal triplet: pre_aggregate_core_current/);
    await writeFile(path.join(fixture.root, first.receipt_path), firstReceipt);

    const isolated = V47_EVIDENCE_PATHS[2];
    await mkdir(path.dirname(path.join(fixture.root, isolated.stdout_path)), {
      recursive: true,
    });
    await writeFile(path.join(fixture.root, isolated.stdout_path), firstStdout);
    rejected = runCorrection(fixture.root, targetTest);
    assert.notEqual(rejected.status, 0);
    assert.match(rejected.stdout, /incomplete formal triplet: runtime_node_20_0_0/);
    await unlink(path.join(fixture.root, isolated.stdout_path));

    await removeTriplet(fixture.root, 0);
    for (const [sourceRelative, targetRelative] of [
      [first.stdout_path, isolated.stdout_path],
      [first.stderr_path, isolated.stderr_path],
      [first.receipt_path, isolated.receipt_path],
    ]) {
      const bytes = sourceRelative === first.stdout_path
        ? firstStdout
        : sourceRelative === first.stderr_path
          ? firstStderr
          : firstReceipt;
      await writeFile(path.join(fixture.root, targetRelative), bytes);
    }
    rejected = runCorrection(fixture.root, targetTest);
    assert.notEqual(rejected.status, 0);
    assert.match(rejected.stdout, /non-contiguous formal prefix: runtime_node_20_0_0/);
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }
});
