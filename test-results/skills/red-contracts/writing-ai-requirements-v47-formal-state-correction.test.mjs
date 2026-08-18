import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  lstatSync,
  readFileSync,
  realpathSync,
  utimesSync,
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
  prepareV47EvidencePipelineForContract,
  runV47EvidenceCommandForContract,
  runV47EvidencePipelineForContract,
  verifyV47EvidencePipelineForContract,
  V47_EVIDENCE_CATEGORIES,
  V47_EVIDENCE_PATHS,
  V47_POST_AGGREGATE_COMPLETE_DESCRIPTORS,
} from '../collectors/writing-ai-requirements-v47-evidence-collector.mjs';
import {
  refreshV47AggregateFromEvidenceForContract,
} from '../refreshers/writing-ai-requirements-v47-aggregate-refresh.mjs';
import {
  validateV47AggregateEvidenceForContract,
} from '../validators/writing-ai-requirements-v47-aggregate-validator.mjs';
import { assertFormalStateForContract } from './writing-ai-requirements-v47-pathless-cancellation-correction.test.mjs';

const PACKAGE_ROOT = realpathSync(path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../..',
));
const CORRECTION_PATH =
  'test-results/skills/red-contracts/'
  + 'writing-ai-requirements-v47-pathless-cancellation-correction.test.mjs';
const FORMAL_STATE_CORRECTION_PATH =
  'test-results/skills/red-contracts/'
  + 'writing-ai-requirements-v47-formal-state-correction.test.mjs';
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
const COMPLETE_ARCHIVED_ROOT = path.join(
  PACKAGE_ROOT,
  'test-results/skills/receipts/'
    + 'writing-ai-requirements-v47-failed-post-targeted-formal-complete-state-root',
);
const SOURCE_SEAL_PATH =
  'test-results/skills/seals/writing-ai-requirements-v47-source-tree-seal.json';
const ARTIFACT_SEAL_PATH =
  'test-results/skills/seals/writing-ai-requirements-v47-artifact-seal.json';
const PIPELINE_PATH =
  'test-results/skills/receipts/writing-ai-requirements-v47-pipeline-request.json';
const MANIFEST_PATH =
  'test-results/skills/receipts/writing-ai-requirements-v47-aggregate-request.json';
const COPY_ROOT_PATH =
  'test-results/skills/receipts/writing-ai-requirements-v47-copy-root';
const CALLER_TMPDIR_PATH =
  'test-results/skills/receipts/writing-ai-requirements-v47-caller-tmpdir';
const AGGREGATE_PATH = 'test-results/skills/writing-ai-requirements-v47.json';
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
const SUCCESSOR_ARCHIVE_FIXTURES = Object.freeze([
  'test-results/skills/receipts/'
    + 'writing-ai-requirements-v47-failed-formal-targeted-stable-read-race-pipeline-request.json',
  'test-results/skills/receipts/'
    + 'writing-ai-requirements-v47-failed-formal-targeted-stable-read-race-copy-root',
  'test-results/skills/receipts/'
    + 'writing-ai-requirements-v47-failed-formal-targeted-stable-read-race-caller-tmpdir',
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
  for (const relative of [CORRECTION_PATH, FORMAL_STATE_CORRECTION_PATH]) {
    await writeFile(
      path.join(root, relative),
      await readFile(path.join(PACKAGE_ROOT, relative)),
    );
  }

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
      timeout: 360_000,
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

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

async function restoreMatchingPackageTimestamps(root, records) {
  let restored = 0;
  for (const record of records) {
    const source = path.join(PACKAGE_ROOT, record.path);
    const identity = lstatSync(source, { bigint: true });
    assert.equal(identity.isFile(), true);
    assert.equal(identity.isSymbolicLink(), false);
    const bytes = readFileSync(source);
    assert.equal(sha256(bytes), record.sha256, record.path);
    assert.equal(bytes.length, record.byte_length, record.path);
    const target = path.join(root, record.path);
    const sourceTimestamp = lstatSync(source);
    const expectedMtimeMs = sourceTimestamp.mtimeMs;
    const expectedMtime = sourceTimestamp.mtime.toISOString();
    let requestedMtime = Number(identity.mtimeNs) / 1_000_000_000;
    let restoredIdentity;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      await utimes(
        target,
        Number(identity.atimeNs) / 1_000_000_000,
        requestedMtime,
      );
      restoredIdentity = lstatSync(target);
      const errorMs = expectedMtimeMs - restoredIdentity.mtimeMs;
      if (
        Math.abs(errorMs) <= 0.001
        && restoredIdentity.mtime.toISOString() === expectedMtime
      ) break;
      requestedMtime += errorMs / 1_000;
    }
    assert.ok(
      Math.abs(restoredIdentity.mtimeMs - expectedMtimeMs) <= 0.001,
      record.path,
    );
    assert.equal(
      restoredIdentity.mtime.toISOString(),
      expectedMtime,
      record.path,
    );
    restored += 1;
  }
  assert.equal(restored, records.length);
}

function executableObservation(absolute) {
  const canonical = realpathSync(absolute);
  const identity = lstatSync(canonical, { bigint: true });
  const bytes = readFileSync(canonical);
  return {
    lexical_path: absolute,
    lexical_type: 'regular_file',
    readlink_target: null,
    canonical_path: canonical,
    device: String(identity.dev),
    inode: String(identity.ino),
    mode: `0${Number(identity.mode & 0o777n).toString(8).padStart(3, '0')}`,
    sha256: sha256(bytes),
    byte_length: bytes.length,
  };
}

function cancellationExecutableObservation(absolute) {
  const canonical = realpathSync(absolute);
  const identity = lstatSync(canonical, { bigint: true });
  const bytes = readFileSync(canonical);
  return {
    observation_model: 'node_descriptor_two_snapshot_not_atomic_exec',
    canonical_path: canonical,
    device: String(identity.dev),
    inode: String(identity.ino),
    mode: `0${Number(identity.mode & 0o777n).toString(8).padStart(3, '0')}`,
    size: String(identity.size),
    mtime_ns: String(identity.mtimeNs),
    ctime_ns: String(identity.ctimeNs),
    sha256: sha256(bytes),
    byte_length: bytes.length,
  };
}

function treeObservation(root, request, category, sourceSealBytes, sourceSeal) {
  const copied = category.category === 'pre_aggregate_core_copy';
  return {
    tree_identity: sha256(sourceSealBytes),
    canonical_cwd: realpathSync(request.cwd),
    current_canonical_cwd: root,
    copied_root_distinct: copied,
    copy_mtimes_refreshed: copied,
    source_tree_seal: {
      path: SOURCE_SEAL_PATH,
      sha256: sha256(sourceSealBytes),
      byte_length: sourceSealBytes.length,
      record_count: sourceSeal.files.length,
      records: structuredClone(sourceSeal.files),
    },
  };
}

async function formalCompleteFixture() {
  const temporary = await mkdtemp(path.join(os.tmpdir(), 'v47-formal-complete-'));
  const root = realpathSync(temporary);
  await cp(COMPLETE_ARCHIVED_ROOT, root, {
    recursive: true,
    preserveTimestamps: true,
  });
  for (const relative of [
    ...EXCLUDED_ARCHIVE_FIXTURES,
    ...SUCCESSOR_ARCHIVE_FIXTURES,
  ]) {
    const target = path.join(root, relative);
    await mkdir(path.dirname(target), { recursive: true });
    await cp(path.join(PACKAGE_ROOT, relative), target, {
      recursive: true,
      preserveTimestamps: true,
    });
  }
  await cp(path.join(PACKAGE_ROOT, 'node_modules'), path.join(root, 'node_modules'), {
    recursive: true,
    preserveTimestamps: true,
  });
  const archivedRequest = JSON.parse(await readFile(path.join(root, PIPELINE_PATH), 'utf8'));
  const oldRoot = archivedRequest.package_root;
  const archivedRuntimeExecutables = new Map(
    archivedRequest.category_requests
      .filter((_, index) => V47_EVIDENCE_CATEGORIES[index].requested_runtime !== null)
      .map((entry) => [entry.requested_runtime, entry.captured_executable]),
  );
  const seeds = [];
  for (const entry of V47_EVIDENCE_PATHS) {
    seeds.push({
      stdout: await readFile(path.join(root, entry.stdout_path)),
      stderr: await readFile(path.join(root, entry.stderr_path)),
      receipt: JSON.parse(await readFile(path.join(root, entry.receipt_path), 'utf8')),
    });
  }
  for (const relative of [
    ARTIFACT_SEAL_PATH,
    PIPELINE_PATH,
    MANIFEST_PATH,
    AGGREGATE_PATH,
    COPY_ROOT_PATH,
    CALLER_TMPDIR_PATH,
    ...V47_EVIDENCE_PATHS.flatMap((entry) => [
      entry.stdout_path,
      entry.stderr_path,
      entry.receipt_path,
    ]),
  ]) await rm(path.join(root, relative), { recursive: true, force: true });
  for (const relative of [CORRECTION_PATH, FORMAL_STATE_CORRECTION_PATH]) {
    await writeFile(
      path.join(root, relative),
      await readFile(path.join(PACKAGE_ROOT, relative)),
    );
  }
  const rebuiltSeal = buildV47SourceTreeSealForContract(root);
  await restoreMatchingPackageTimestamps(root, rebuiltSeal.records);
  await writeCanonicalJson(root, SOURCE_SEAL_PATH, { files: rebuiltSeal.records });

  prepareV47EvidencePipelineForContract(root, {
    resolveRuntime(version) {
      return archivedRuntimeExecutables.get(version);
    },
  });
  const request = JSON.parse(await readFile(path.join(root, PIPELINE_PATH), 'utf8'));
  const sourceSealBytes = await readFile(path.join(root, SOURCE_SEAL_PATH));
  const sourceSeal = JSON.parse(sourceSealBytes);
  let previousEnd = 0;
  let activeCategory = 'none';
  let pipeline;
  try {
    pipeline = await runV47EvidencePipelineForContract(request, {
    async collectCategory(category, context, categoryRequest) {
      activeCategory = category.category;
      while (Date.now() <= previousEnd || Date.now() <= context.after_mtime_ms) {
        await new Promise((resolve) => setTimeout(resolve, 1));
      }
      const start = Date.now();
      while (Date.now() <= start) await new Promise((resolve) => setTimeout(resolve, 1));
      const end = Date.now();
      previousEnd = end;
      const index = V47_EVIDENCE_CATEGORIES.indexOf(category);
      const seed = seeds[index];
      const rewriteRoot = (bytes) => Buffer.from(
        bytes.toString('utf8').split(oldRoot).join(root),
      );
      let stdout = category.category === 'artifact_seal_verification'
        ? Buffer.from(`${JSON.stringify({
            kind: 'artifact_seal',
            verified: true,
            evidence: {
              seal_path: context.artifact_seal.path,
              seal_sha256: context.artifact_seal.sha256,
              seal_byte_length: context.artifact_seal.byte_length,
              record_count: context.artifact_seal.record_count,
            },
          })}\n`)
        : rewriteRoot(seed.stdout);
      if (category.category === 'source_tree_seal_verification') {
        stdout = Buffer.from(`${JSON.stringify({
          kind: 'source_tree_seal',
          verified: true,
          evidence: {
            seal_path: SOURCE_SEAL_PATH,
            seal_sha256: sha256(sourceSealBytes),
            seal_byte_length: sourceSealBytes.length,
            record_count: sourceSeal.files.length,
          },
        })}\n`);
      }
      if (category.category === 'cancellation_probe') {
        const evidence = JSON.parse(stdout);
        const runtimeRequests = request.category_requests.filter(({ category: name }) => (
          name.startsWith('runtime_node_')
        ));
        for (let rowIndex = 0; rowIndex < evidence.rows.length; rowIndex += 1) {
          const row = evidence.rows[rowIndex];
          const executable = runtimeRequests[rowIndex].captured_executable;
          const previous = row.executable_authority.canonical_path;
          row.executable_authority = cancellationExecutableObservation(executable);
          row.version_command = row.version_command.replace(previous, executable);
          row.tap_command = row.tap_command.replace(previous, executable);
          row.semantic_command = row.semantic_command.replace(previous, executable);
        }
        stdout = Buffer.from(`${JSON.stringify(evidence, null, 2)}\n`);
      }
      const stderr = rewriteRoot(seed.stderr);
      const spawnResults = [
        ...(category.requested_runtime === null ? [] : [{
          stdout: Buffer.from(`${categoryRequest.captured_executable}\n`),
          stderr: Buffer.alloc(0),
          status: 0,
          signal: null,
        }]),
        {
          stdout: Buffer.from(`v${categoryRequest.requested_runtime}\n`),
          stderr: Buffer.alloc(0),
          status: 0,
          signal: null,
        },
        {
          stdout,
          stderr,
          status: seed.receipt.status,
          signal: seed.receipt.signal,
        },
      ];
      const times = [start, end];
      return runV47EvidenceCommandForContract(categoryRequest, {
        now: () => times.shift(),
        observeTree: () => treeObservation(
          root,
          categoryRequest,
          category,
          sourceSealBytes,
          sourceSeal,
        ),
        spawnSync: () => spawnResults.shift(),
        observeExecutable: executableObservation,
        observeLauncher: () => structuredClone(seed.receipt.launcher_authority?.before),
      });
    },
    });
  } catch (error) {
    throw new Error(`complete fixture failed in ${activeCategory}`, { cause: error });
  }
  assert.deepEqual(
    verifyV47EvidencePipelineForContract(structuredClone(pipeline)),
    pipeline,
  );
  const manifest = JSON.parse(await readFile(path.join(root, MANIFEST_PATH), 'utf8'));
  const aggregateRequest = {
    package_root: manifest.package_root,
    source_tree_seal_path: manifest.source_tree_seal_path,
    expected_current_runtime: manifest.expected_current_runtime,
    entries: manifest.entries,
  };
  const aggregate = refreshV47AggregateFromEvidenceForContract(aggregateRequest);
  await writeCanonicalJson(root, AGGREGATE_PATH, aggregate);
  const validation = validateV47AggregateEvidenceForContract(aggregateRequest, aggregate);
  assert.equal(validation.category_count, 34);
  assert.equal(validation.evidence_count, 34);
  return { root, request, pipeline, aggregate };
}

test('v47 formal state accepts a production-verified complete closure', async () => {
  const fixture = await formalCompleteFixture();
  try {
    assert.equal(assertFormalStateForContract(fixture.root), 'formal_complete');
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }
});

test('v47 pathless correction is fully green under production formal complete state', async () => {
  const fixture = await formalCompleteFixture();
  try {
    assertCorrectionGreen(runCorrection(fixture.root), 3, 3, 0);
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }
});

test('v47 exact post-targeted descriptor is fully green under production formal complete state', async () => {
  const fixture = await formalCompleteFixture();
  try {
    const descriptor = V47_POST_AGGREGATE_COMPLETE_DESCRIPTORS.find(
      ({ category }) => category === 'post_aggregate_complete_targeted',
    );
    assert.notEqual(descriptor, undefined);
    const result = spawnSync(realpathSync(process.execPath), descriptor.argv, {
      cwd: fixture.root,
      env: CLOSED_ENVIRONMENT,
      encoding: 'utf8',
      timeout: 1_800_000,
      maxBuffer: 64 * 1024 * 1024,
    });
    assert.equal(result.error, undefined, result.error?.message);
    const lines = `${result.stdout}\n${result.stderr}`.split('\n');
    const failures = lines.flatMap((line, index) => (
      line.trimStart().startsWith('not ok ')
        ? lines.slice(index, index + 30)
        : []
    ));
    assert.equal(result.status, 0, failures.join('\n'));
    assert.match(result.stdout, /# tests 383\n/);
    assert.match(result.stdout, /# pass 383\n/);
    assert.match(result.stdout, /# fail 0\n/);
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }
});

function mutableFileSnapshot(root, relative) {
  const absolute = path.join(root, relative);
  const identity = lstatSync(absolute, { bigint: true });
  return {
    absolute,
    bytes: readFileSync(absolute),
    mode: Number(identity.mode & 0o777n),
    atime: Number(identity.atimeNs) / 1_000_000_000,
    mtime: Number(identity.mtimeNs) / 1_000_000_000,
  };
}

function restoreMutableFile(snapshot) {
  writeFileSync(snapshot.absolute, snapshot.bytes, { mode: snapshot.mode });
  chmodSync(snapshot.absolute, snapshot.mode);
  utimesSync(snapshot.absolute, snapshot.atime, snapshot.mtime);
}

test('v47 formal complete rejects partial, mismatched, missing, foreign, and raced closure state', async () => {
  const fixture = await formalCompleteFixture();
  try {
    const artifact = mutableFileSnapshot(fixture.root, ARTIFACT_SEAL_PATH);
    const aggregate = mutableFileSnapshot(fixture.root, AGGREGATE_PATH);
    await unlink(artifact.absolute);
    assert.throws(() => assertFormalStateForContract(fixture.root));
    restoreMutableFile(artifact);
    await unlink(aggregate.absolute);
    assert.throws(() => assertFormalStateForContract(fixture.root));
    restoreMutableFile(aggregate);

    const firstReceipt = mutableFileSnapshot(
      fixture.root,
      V47_EVIDENCE_PATHS[0].receipt_path,
    );
    await unlink(firstReceipt.absolute);
    assert.throws(() => assertFormalStateForContract(fixture.root));
    restoreMutableFile(firstReceipt);

    const pipeline = mutableFileSnapshot(fixture.root, PIPELINE_PATH);
    const foreignRoot = JSON.parse(pipeline.bytes);
    foreignRoot.package_root = PACKAGE_ROOT;
    writeFileSync(pipeline.absolute, `${JSON.stringify(foreignRoot, null, 2)}\n`);
    assert.throws(() => assertFormalStateForContract(fixture.root));
    restoreMutableFile(pipeline);
    const foreignRuntime = JSON.parse(pipeline.bytes);
    foreignRuntime.expected_current_runtime = '0.0.0';
    writeFileSync(pipeline.absolute, `${JSON.stringify(foreignRuntime, null, 2)}\n`);
    assert.throws(() => assertFormalStateForContract(fixture.root));
    restoreMutableFile(pipeline);

    const mismatchedAggregate = JSON.parse(aggregate.bytes);
    mismatchedAggregate.future_append_only_paths_not_claimed = false;
    writeFileSync(
      aggregate.absolute,
      `${JSON.stringify(mismatchedAggregate, null, 2)}\n`,
    );
    assert.throws(() => assertFormalStateForContract(fixture.root));
    restoreMutableFile(aggregate);

    const raced = [
      SOURCE_SEAL_PATH,
      PIPELINE_PATH,
      MANIFEST_PATH,
      ARTIFACT_SEAL_PATH,
      AGGREGATE_PATH,
      V47_EVIDENCE_PATHS[0].stdout_path,
      V47_EVIDENCE_PATHS[0].stderr_path,
      V47_EVIDENCE_PATHS[0].receipt_path,
    ];
    for (const relative of raced) {
      const snapshot = mutableFileSnapshot(fixture.root, relative);
      let injectionCalls = 0;
      assert.throws(
        () => assertFormalStateForContract(fixture.root, {
          afterPublishedPrefixFirstPass() {
            injectionCalls += 1;
            writeFileSync(
              snapshot.absolute,
              Buffer.concat([snapshot.bytes, Buffer.from('foreign-after-first-pass\n')]),
            );
          },
        }),
        assert.AssertionError,
      );
      assert.equal(injectionCalls, 1);
      restoreMutableFile(snapshot);
    }
    assert.equal(assertFormalStateForContract(fixture.root), 'formal_complete');
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }
});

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
