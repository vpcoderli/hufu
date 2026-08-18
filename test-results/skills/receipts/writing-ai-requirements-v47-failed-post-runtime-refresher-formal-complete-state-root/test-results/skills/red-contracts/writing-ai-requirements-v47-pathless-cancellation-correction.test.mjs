import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  closeSync,
  constants as fsConstants,
  fstatSync,
  lstatSync,
  openSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  writeFileSync,
} from 'node:fs';
import {
  cp,
  mkdir,
  mkdtemp,
  rm,
  writeFile,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  V47_EVIDENCE_CATEGORIES,
  V47_EVIDENCE_PATHS,
  verifyV47EvidencePipelineForContract,
  verifyV47EvidenceResultForContract,
  verifyV47SourceTreeSealForContract,
} from '../collectors/writing-ai-requirements-v47-evidence-collector.mjs';
import {
  validateV47AggregateEvidenceForContract,
} from '../validators/writing-ai-requirements-v47-aggregate-validator.mjs';
import * as pathlessProbe from '../prototypes/writing-ai-requirements-v47-pathless-cancellation-probe.mjs';

const PACKAGE_ROOT = realpathSync(path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../..',
));
const PROBE_PATH =
  'test-results/skills/prototypes/'
  + 'writing-ai-requirements-v47-pathless-cancellation-probe.mjs';
const SEALED_V46_PROBE_PATH =
  'test-results/skills/prototypes/'
  + 'writing-ai-requirements-v46-cancellation-probe.mjs';
const PREDECESSOR_SEAL_PATH =
  'test-results/skills/writing-ai-requirements-v47-v46-final-seal.json';
const FAILED_RECEIPT_PATH =
  'test-results/skills/writing-ai-requirements-v47-failed-formal-run.json';
const ARCHIVED_SEAL_PATH =
  'test-results/skills/seals/'
  + 'writing-ai-requirements-v47-failed-pathless-cancellation-source-tree-seal.json';
const ARCHIVED_PIPELINE_PATH =
  'test-results/skills/receipts/'
  + 'writing-ai-requirements-v47-failed-pathless-cancellation-pipeline-request.json';
const ARCHIVED_COPY_ROOT = path.join(
  PACKAGE_ROOT,
  'test-results/skills/receipts/'
    + 'writing-ai-requirements-v47-failed-pathless-cancellation-copy-root',
);
const ARCHIVED_TMPDIR = path.join(
  PACKAGE_ROOT,
  'test-results/skills/receipts/'
    + 'writing-ai-requirements-v47-failed-pathless-cancellation-caller-tmpdir',
);
const COPY_CORE_ARCHIVED_PIPELINE = path.join(
  PACKAGE_ROOT,
  'test-results/skills/receipts/'
    + 'writing-ai-requirements-v47-failed-formal-copy-core-pipeline-request.json',
);
const COPY_CORE_ARCHIVED_COPY_ROOT = path.join(
  PACKAGE_ROOT,
  'test-results/skills/receipts/'
    + 'writing-ai-requirements-v47-failed-formal-copy-core-copy-root',
);
const MEMORY_TEST_PATH =
  'tests/contracts/writing-ai-requirements-v47-memory-evidence.test.mjs';
const FORMAL_PATHS = Object.freeze([
  'test-results/skills/seals/writing-ai-requirements-v47-source-tree-seal.json',
  'test-results/skills/seals/writing-ai-requirements-v47-artifact-seal.json',
  'test-results/skills/receipts/writing-ai-requirements-v47-pipeline-request.json',
  'test-results/skills/receipts/writing-ai-requirements-v47-aggregate-request.json',
  'test-results/skills/writing-ai-requirements-v47.json',
]);
const SOURCE_TREE_SEAL_PATH = FORMAL_PATHS[0];
const ARTIFACT_SEAL_PATH = FORMAL_PATHS[1];
const PIPELINE_REQUEST_PATH = FORMAL_PATHS[2];
const AGGREGATE_REQUEST_PATH = FORMAL_PATHS[3];
const AGGREGATE_OUTPUT_PATH = FORMAL_PATHS[4];
const REFRESHER_PATH =
  'test-results/skills/refreshers/writing-ai-requirements-v47-aggregate-refresh.mjs';
const COPY_ROOT_PATH =
  'test-results/skills/receipts/writing-ai-requirements-v47-copy-root';
const CALLER_TMPDIR_PATH =
  'test-results/skills/receipts/writing-ai-requirements-v47-caller-tmpdir';
const CLOSED_ENVIRONMENT = Object.freeze({
  LANG: 'C',
  LC_ALL: 'C',
  TZ: 'UTC',
});
const HERMETIC_NESTED_TIMEOUT_MS = 120_000;
const VERSIONS = Object.freeze([
  '20.0.0', '20.10.0', '20.20.2', '21.0.0', '21.7.3', '22.0.0',
  '22.23.2', '23.0.0', '23.11.1', '24.0.0', '24.14.1', '25.0.0',
  '25.9.0',
]);
const SUMMARY = Object.freeze({
  tests: 5,
  suites: 0,
  pass: 1,
  fail: 0,
  cancelled: 2,
  skipped: 1,
  todo: 1,
});
const FAILURE_TYPES = Object.freeze([
  'cancelledByParent',
  'testTimeoutFailure',
]);

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function canonicalJson(relative) {
  const bytes = readFileSync(path.join(PACKAGE_ROOT, relative));
  const text = bytes.toString('utf8');
  assert.equal(Buffer.from(text).equals(bytes), true);
  const value = JSON.parse(text);
  assert.equal(text, `${JSON.stringify(value, null, 2)}\n`);
  return { bytes, value };
}

function ordinaryFileSnapshot(absolute) {
  const before = lstatSync(absolute, { bigint: true });
  assert.equal(before.isFile(), true);
  assert.equal(before.isSymbolicLink(), false);
  const bytes = readFileSync(absolute);
  const after = lstatSync(absolute, { bigint: true });
  assert.equal(after.isFile(), true);
  assert.equal(after.isSymbolicLink(), false);
  assert.equal(after.dev, before.dev);
  assert.equal(after.ino, before.ino);
  assert.equal(after.size, BigInt(bytes.length));
  return {
    dev: String(after.dev),
    ino: String(after.ino),
    mode: Number(after.mode),
    sha256: sha256(bytes),
    byte_length: bytes.length,
  };
}

function expectedRuntimeExecutableAuthority(absolute) {
  assert.equal(realpathSync(absolute), absolute);
  const identity = lstatSync(absolute, { bigint: true });
  assert.equal(identity.isFile(), true);
  assert.equal(identity.isSymbolicLink(), false);
  const bytes = readFileSync(absolute);
  return {
    observation_model: 'node_descriptor_two_snapshot_not_atomic_exec',
    canonical_path: absolute,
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

function treeSnapshot(root) {
  const records = [];
  function visit(absolute, relative) {
    const identity = lstatSync(absolute, { bigint: true });
    assert.equal(identity.isSymbolicLink(), false);
    if (identity.isDirectory()) {
      records.push({
        path: relative,
        type: 'directory',
        dev: String(identity.dev),
        ino: String(identity.ino),
        mode: Number(identity.mode),
      });
      for (const name of readdirSync(absolute).sort()) {
        visit(path.join(absolute, name), relative === '' ? name : `${relative}/${name}`);
      }
      return;
    }
    assert.equal(identity.isFile(), true);
    records.push({
      path: relative,
      type: 'file',
      ...ordinaryFileSnapshot(absolute),
    });
  }
  visit(root, '');
  return records;
}

function archiveSnapshot() {
  return {
    failed_receipt: ordinaryFileSnapshot(path.join(PACKAGE_ROOT, FAILED_RECEIPT_PATH)),
    archived_seal: ordinaryFileSnapshot(path.join(PACKAGE_ROOT, ARCHIVED_SEAL_PATH)),
    archived_pipeline: ordinaryFileSnapshot(
      path.join(PACKAGE_ROOT, ARCHIVED_PIPELINE_PATH),
    ),
    archived_copy: treeSnapshot(ARCHIVED_COPY_ROOT),
    archived_tmpdir: treeSnapshot(ARCHIVED_TMPDIR),
  };
}

function assertArchiveUnchanged() {
  assert.deepEqual(archiveSnapshot(), ARCHIVE_BASELINE);
}

function assertAbsent(absolute) {
  assert.throws(
    () => lstatSync(absolute),
    (error) => error?.code === 'ENOENT',
  );
}

function exactKeys(value, expected) {
  assert.equal(value !== null && typeof value === 'object', true);
  assert.deepEqual(Reflect.ownKeys(value), expected);
}

function sameIdentity(left, right) {
  return left.dev === right.dev
    && left.ino === right.ino
    && left.mode === right.mode
    && left.size === right.size
    && left.mtimeNs === right.mtimeNs
    && left.ctimeNs === right.ctimeNs;
}

function stableOrdinaryFile(absolute) {
  let descriptor;
  try {
    const before = lstatSync(absolute, { bigint: true });
    assert.equal(before.isFile(), true);
    assert.equal(before.isSymbolicLink(), false);
    descriptor = openSync(absolute, fsConstants.O_RDONLY | fsConstants.O_NOFOLLOW);
    const opened = fstatSync(descriptor, { bigint: true });
    assert.equal(sameIdentity(before, opened), true);
    const bytes = readFileSync(descriptor);
    const descriptorAfter = fstatSync(descriptor, { bigint: true });
    const pathAfter = lstatSync(absolute, { bigint: true });
    assert.equal(sameIdentity(opened, descriptorAfter), true);
    assert.equal(sameIdentity(descriptorAfter, pathAfter), true);
    assert.equal(pathAfter.size, BigInt(bytes.length));
    return { bytes, identity: pathAfter };
  } finally {
    if (descriptor !== undefined) closeSync(descriptor);
  }
}

function canonicalJsonAtRoot(root, relative) {
  const opened = stableOrdinaryFile(path.join(root, relative));
  const text = new TextDecoder('utf-8', { fatal: true }).decode(opened.bytes);
  assert.equal(Buffer.from(text).equals(opened.bytes), true);
  const value = JSON.parse(text);
  assert.equal(text, `${JSON.stringify(value, null, 2)}\n`);
  return { ...opened, value };
}

function assertOrdinaryCanonicalDirectory(absolute) {
  const before = lstatSync(absolute, { bigint: true });
  assert.equal(before.isDirectory(), true);
  assert.equal(before.isSymbolicLink(), false);
  assert.equal(realpathSync(absolute), absolute);
  return before;
}

function assertCallerTmpdir(canonicalRoot, authority) {
  const absolute = path.join(canonicalRoot, CALLER_TMPDIR_PATH);
  exactKeys(authority, ['canonical_path', 'device', 'inode', 'mode', 'empty']);
  let descriptor;
  try {
    const before = assertOrdinaryCanonicalDirectory(absolute);
    assert.equal(before.mode & 0o777n, 0o700n);
    assert.deepEqual(authority, {
      canonical_path: absolute,
      device: String(before.dev),
      inode: String(before.ino),
      mode: '0700',
      empty: true,
    });
    descriptor = openSync(
      absolute,
      fsConstants.O_RDONLY
        | (fsConstants.O_DIRECTORY ?? 0)
        | fsConstants.O_NOFOLLOW,
    );
    const opened = fstatSync(descriptor, { bigint: true });
    assert.equal(opened.isDirectory(), true);
    assert.equal(opened.isSymbolicLink(), false);
    assert.equal(opened.dev, before.dev);
    assert.equal(opened.ino, before.ino);
    assert.deepEqual(readdirSync(absolute), []);
    const after = lstatSync(absolute, { bigint: true });
    assert.equal(after.dev, before.dev);
    assert.equal(after.ino, before.ino);
    assert.equal(after.mode & 0o777n, 0o700n);
    assert.equal(realpathSync(absolute), absolute);
  } finally {
    if (descriptor !== undefined) closeSync(descriptor);
  }
  return absolute;
}

function expectedAggregateRequest(request) {
  const artifactEntry = V47_EVIDENCE_PATHS.at(-1);
  return {
    package_root: request.package_root,
    pipeline_request_path: PIPELINE_REQUEST_PATH,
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

function assertPreparedCopy(canonicalRoot, sealOpened, verifiedSeal) {
  const copyRoot = path.join(canonicalRoot, COPY_ROOT_PATH);
  assertOrdinaryCanonicalDirectory(copyRoot);
  const copiedSeal = stableOrdinaryFile(path.join(copyRoot, SOURCE_TREE_SEAL_PATH));
  assert.equal(copiedSeal.bytes.equals(sealOpened.bytes), true);
  const replayed = verifyV47SourceTreeSealForContract(copyRoot, sealOpened.value);
  assert.equal(replayed.sha256, verifiedSeal.sha256);
  assert.equal(replayed.byte_length, verifiedSeal.byte_length);
  for (const relative of [
    ...verifiedSeal.records.map(({ path: value }) => value),
    SOURCE_TREE_SEAL_PATH,
  ]) {
    const current = lstatSync(path.join(canonicalRoot, relative), { bigint: true });
    const copied = lstatSync(path.join(copyRoot, relative), { bigint: true });
    assert.equal(current.isFile() && !current.isSymbolicLink(), true);
    assert.equal(copied.isFile() && !copied.isSymbolicLink(), true);
    assert.equal(copied.mtimeNs > current.mtimeNs, true);
  }
  return copyRoot;
}

function assertPipelineRequest(canonicalRoot, request, treeIdentity, copyRoot) {
  exactKeys(request, [
    'package_root',
    'source_tree_seal_path',
    'artifact_seal_path',
    'request_manifest_path',
    'refresher_path',
    'expected_current_runtime',
    'expected_output_path',
    'category_requests',
  ]);
  assert.equal(request.package_root, canonicalRoot);
  assert.equal(request.source_tree_seal_path, SOURCE_TREE_SEAL_PATH);
  assert.equal(request.artifact_seal_path, ARTIFACT_SEAL_PATH);
  assert.equal(request.request_manifest_path, AGGREGATE_REQUEST_PATH);
  assert.equal(request.refresher_path, REFRESHER_PATH);
  assert.equal(request.expected_current_runtime, process.versions.node);
  assert.equal(request.expected_output_path, AGGREGATE_OUTPUT_PATH);
  assert.equal(request.category_requests.length, V47_EVIDENCE_CATEGORIES.length);
  let callerTmpdirAuthority = null;
  const tmpdirCategories = new Set(['caller_tmpdir_descriptor', 'residue_check']);
  for (let index = 0; index < V47_EVIDENCE_CATEGORIES.length; index += 1) {
    const category = V47_EVIDENCE_CATEGORIES[index];
    const entry = request.category_requests[index];
    exactKeys(entry, [
      'category',
      'captured_executable',
      'requested_runtime',
      'cwd',
      'current_cwd',
      'tree_identity',
      'caller_tmpdir_authority',
      'env',
    ]);
    assert.equal(entry.category, category.category);
    assert.equal(entry.current_cwd, canonicalRoot);
    assert.equal(
      entry.cwd,
      category.category === 'pre_aggregate_core_copy' ? copyRoot : canonicalRoot,
    );
    assert.equal(entry.tree_identity, treeIdentity);
    assert.equal(
      entry.requested_runtime,
      category.requested_runtime ?? request.expected_current_runtime,
    );
    assert.equal(path.isAbsolute(entry.captured_executable), true);
    assert.equal(realpathSync(entry.captured_executable), entry.captured_executable);
    const executable = lstatSync(entry.captured_executable, { bigint: true });
    assert.equal(executable.isFile() && !executable.isSymbolicLink(), true);
    assert.notEqual(executable.mode & 0o111n, 0n);
    if (category.requested_runtime === null) {
      assert.equal(entry.captured_executable, realpathSync(process.execPath));
    }
    const usesTmpdir = tmpdirCategories.has(category.category);
    assert.deepEqual(
      entry.env,
      usesTmpdir
        ? { ...CLOSED_ENVIRONMENT, TMPDIR: path.join(canonicalRoot, CALLER_TMPDIR_PATH) }
        : CLOSED_ENVIRONMENT,
    );
    if (usesTmpdir) {
      if (callerTmpdirAuthority === null) {
        callerTmpdirAuthority = structuredClone(entry.caller_tmpdir_authority);
      } else {
        assert.deepEqual(entry.caller_tmpdir_authority, callerTmpdirAuthority);
      }
    } else {
      assert.equal(entry.caller_tmpdir_authority, null);
    }
  }
  assert.notEqual(callerTmpdirAuthority, null);
  assertCallerTmpdir(canonicalRoot, callerTmpdirAuthority);
}

function formalEntryPresence(canonicalRoot, entry) {
  return [entry.stdout_path, entry.stderr_path, entry.receipt_path].map((relative) => {
    try {
      const identity = lstatSync(path.join(canonicalRoot, relative), { bigint: true });
      assert.equal(identity.isFile(), true);
      assert.equal(identity.isSymbolicLink(), false);
      return true;
    } catch (error) {
      if (error?.code === 'ENOENT') return false;
      throw error;
    }
  });
}

function assertContinuousPublishedPrefix(
  canonicalRoot,
  request,
  afterPublishedPrefixFirstPass,
) {
  let prefixLength = 0;
  let prefixEnded = false;
  let previousEnd = null;
  const observations = [];
  for (let index = 0; index < V47_EVIDENCE_PATHS.length; index += 1) {
    const entry = V47_EVIDENCE_PATHS[index];
    const presence = formalEntryPresence(canonicalRoot, entry);
    assert.equal(new Set(presence).size, 1, `incomplete formal triplet: ${entry.category}`);
    if (!presence[0]) {
      prefixEnded = true;
      continue;
    }
    assert.equal(prefixEnded, false, `non-contiguous formal prefix: ${entry.category}`);
    assert.notEqual(index, V47_EVIDENCE_PATHS.length - 1);
    const stdout = stableOrdinaryFile(path.join(canonicalRoot, entry.stdout_path)).bytes;
    const stderr = stableOrdinaryFile(path.join(canonicalRoot, entry.stderr_path)).bytes;
    const receiptOpened = canonicalJsonAtRoot(canonicalRoot, entry.receipt_path);
    const receipt = receiptOpened.value;
    verifyV47EvidenceResultForContract(
      {
        raw_stdout_base64: stdout.toString('base64'),
        raw_stderr_base64: stderr.toString('base64'),
        receipt,
      },
      request.category_requests[index],
    );
    const started = Date.parse(receipt.started_at);
    const ended = Date.parse(receipt.ended_at);
    assert.equal(Number.isFinite(started) && Number.isFinite(ended), true);
    if (previousEnd !== null) assert.equal(started > previousEnd, true);
    previousEnd = ended;
    observations.push({
      entry,
      stdout: Buffer.from(stdout),
      stderr: Buffer.from(stderr),
      receipt: Buffer.from(receiptOpened.bytes),
    });
    prefixLength += 1;
  }
  afterPublishedPrefixFirstPass?.();
  for (const observation of observations) {
    assert.equal(
      stableOrdinaryFile(
        path.join(canonicalRoot, observation.entry.stdout_path),
      ).bytes.equals(observation.stdout),
      true,
    );
    assert.equal(
      stableOrdinaryFile(
        path.join(canonicalRoot, observation.entry.stderr_path),
      ).bytes.equals(observation.stderr),
      true,
    );
    assert.equal(
      canonicalJsonAtRoot(
        canonicalRoot,
        observation.entry.receipt_path,
      ).bytes.equals(observation.receipt),
      true,
    );
  }
  return prefixLength;
}

function formalFilePresent(canonicalRoot, relative) {
  try {
    const identity = lstatSync(path.join(canonicalRoot, relative), { bigint: true });
    assert.equal(identity.isFile(), true);
    assert.equal(identity.isSymbolicLink(), false);
    return true;
  } catch (error) {
    if (error?.code === 'ENOENT') return false;
    throw error;
  }
}

function assertStableObservations(canonicalRoot, observations) {
  for (const observation of observations) {
    assert.equal(
      stableOrdinaryFile(path.join(canonicalRoot, observation.relative)).bytes.equals(
        observation.bytes,
      ),
      true,
    );
  }
}

function assertFormalCompleteState(root, afterPublishedPrefixFirstPass) {
  const canonicalRoot = realpathSync(root);
  assert.equal(canonicalRoot, root);
  const sourceSeal = canonicalJsonAtRoot(canonicalRoot, SOURCE_TREE_SEAL_PATH);
  const verifiedSeal = verifyV47SourceTreeSealForContract(
    canonicalRoot,
    sourceSeal.value,
  );
  assert.equal(verifiedSeal.sha256, sha256(sourceSeal.bytes));
  assert.equal(verifiedSeal.byte_length, sourceSeal.bytes.length);
  const copyRoot = assertPreparedCopy(canonicalRoot, sourceSeal, verifiedSeal);
  const pipeline = canonicalJsonAtRoot(canonicalRoot, PIPELINE_REQUEST_PATH);
  assertPipelineRequest(canonicalRoot, pipeline.value, verifiedSeal.sha256, copyRoot);
  const manifest = canonicalJsonAtRoot(canonicalRoot, AGGREGATE_REQUEST_PATH);
  assert.deepEqual(manifest.value, expectedAggregateRequest(pipeline.value));
  const artifactSeal = canonicalJsonAtRoot(canonicalRoot, ARTIFACT_SEAL_PATH);
  exactKeys(artifactSeal.value, ['files']);
  assert.equal(Array.isArray(artifactSeal.value.files), true);
  const aggregate = canonicalJsonAtRoot(canonicalRoot, AGGREGATE_OUTPUT_PATH);
  const entries = [];
  const observations = [
    { relative: SOURCE_TREE_SEAL_PATH, bytes: Buffer.from(sourceSeal.bytes) },
    { relative: PIPELINE_REQUEST_PATH, bytes: Buffer.from(pipeline.bytes) },
    { relative: AGGREGATE_REQUEST_PATH, bytes: Buffer.from(manifest.bytes) },
    { relative: ARTIFACT_SEAL_PATH, bytes: Buffer.from(artifactSeal.bytes) },
    { relative: AGGREGATE_OUTPUT_PATH, bytes: Buffer.from(aggregate.bytes) },
  ];
  let previousEnd = 0;
  for (let index = 0; index < V47_EVIDENCE_PATHS.length; index += 1) {
    const paths = V47_EVIDENCE_PATHS[index];
    const presence = formalEntryPresence(canonicalRoot, paths);
    assert.equal(new Set(presence).size, 1, `incomplete formal triplet: ${paths.category}`);
    assert.equal(presence[0], true, `missing formal triplet: ${paths.category}`);
    const stdout = stableOrdinaryFile(path.join(canonicalRoot, paths.stdout_path));
    const stderr = stableOrdinaryFile(path.join(canonicalRoot, paths.stderr_path));
    const receipt = canonicalJsonAtRoot(canonicalRoot, paths.receipt_path);
    verifyV47EvidenceResultForContract(
      {
        raw_stdout_base64: stdout.bytes.toString('base64'),
        raw_stderr_base64: stderr.bytes.toString('base64'),
        receipt: receipt.value,
      },
      pipeline.value.category_requests[index],
    );
    const started = Date.parse(receipt.value.started_at);
    const ended = Date.parse(receipt.value.ended_at);
    assert.equal(Number.isFinite(started) && Number.isFinite(ended), true);
    assert.equal(started > previousEnd, true);
    previousEnd = ended;
    entries.push({
      ...paths,
      started_at: receipt.value.started_at,
      ended_at: receipt.value.ended_at,
    });
    observations.push(
      { relative: paths.stdout_path, bytes: Buffer.from(stdout.bytes) },
      { relative: paths.stderr_path, bytes: Buffer.from(stderr.bytes) },
      { relative: paths.receipt_path, bytes: Buffer.from(receipt.bytes) },
    );
  }
  const pipelineClosure = {
    protocol: 'ai-sdlc-v47-evidence-pipeline-v1',
    package_root: canonicalRoot,
    category_order: V47_EVIDENCE_CATEGORIES.map(({ category }) => category),
    entries,
    request_manifest: {
      path: AGGREGATE_REQUEST_PATH,
      sha256: sha256(manifest.bytes),
      byte_length: manifest.bytes.length,
    },
    artifact_seal: {
      path: ARTIFACT_SEAL_PATH,
      sha256: sha256(artifactSeal.bytes),
      byte_length: artifactSeal.bytes.length,
      record_count: artifactSeal.value.files.length,
      records: artifactSeal.value.files,
      mtime_ms: Number(artifactSeal.identity.mtimeNs) / 1_000_000,
    },
    exclusions: manifest.value.artifact_seal_exclusions,
  };
  verifyV47EvidencePipelineForContract(pipelineClosure);
  const aggregateRequest = {
    package_root: canonicalRoot,
    source_tree_seal_path: SOURCE_TREE_SEAL_PATH,
    expected_current_runtime: pipeline.value.expected_current_runtime,
    entries: V47_EVIDENCE_PATHS,
  };
  validateV47AggregateEvidenceForContract(aggregateRequest, aggregate.value);
  afterPublishedPrefixFirstPass?.();
  assertStableObservations(canonicalRoot, observations);
  const finalVerifiedSeal = verifyV47SourceTreeSealForContract(
    canonicalRoot,
    sourceSeal.value,
  );
  assert.equal(finalVerifiedSeal.sha256, verifiedSeal.sha256);
  assert.equal(finalVerifiedSeal.byte_length, verifiedSeal.byte_length);
  verifyV47EvidencePipelineForContract(pipelineClosure);
  validateV47AggregateEvidenceForContract(aggregateRequest, aggregate.value);
}

function assertFormalInProgressState(root, afterPublishedPrefixFirstPass) {
  const canonicalRoot = realpathSync(root);
  assert.equal(canonicalRoot, root);
  const sourceSeal = canonicalJsonAtRoot(canonicalRoot, SOURCE_TREE_SEAL_PATH);
  const verifiedSeal = verifyV47SourceTreeSealForContract(
    canonicalRoot,
    sourceSeal.value,
  );
  assert.equal(verifiedSeal.sha256, sha256(sourceSeal.bytes));
  assert.equal(verifiedSeal.byte_length, sourceSeal.bytes.length);
  const copyRoot = assertPreparedCopy(canonicalRoot, sourceSeal, verifiedSeal);
  const pipeline = canonicalJsonAtRoot(canonicalRoot, PIPELINE_REQUEST_PATH);
  assertPipelineRequest(canonicalRoot, pipeline.value, verifiedSeal.sha256, copyRoot);
  const manifest = canonicalJsonAtRoot(canonicalRoot, AGGREGATE_REQUEST_PATH);
  assert.deepEqual(manifest.value, expectedAggregateRequest(pipeline.value));
  assertAbsent(path.join(canonicalRoot, ARTIFACT_SEAL_PATH));
  assertAbsent(path.join(canonicalRoot, AGGREGATE_OUTPUT_PATH));
  assertContinuousPublishedPrefix(
    canonicalRoot,
    pipeline.value,
    afterPublishedPrefixFirstPass,
  );
  assert.equal(
    stableOrdinaryFile(path.join(canonicalRoot, SOURCE_TREE_SEAL_PATH)).bytes.equals(
      sourceSeal.bytes,
    ),
    true,
  );
  assert.equal(
    stableOrdinaryFile(path.join(canonicalRoot, PIPELINE_REQUEST_PATH)).bytes.equals(
      pipeline.bytes,
    ),
    true,
  );
  assert.equal(
    stableOrdinaryFile(path.join(canonicalRoot, AGGREGATE_REQUEST_PATH)).bytes.equals(
      manifest.bytes,
    ),
    true,
  );
}

function assertRolledBackFormalState(root = PACKAGE_ROOT) {
  const canonicalRoot = realpathSync(root);
  for (const relative of FORMAL_PATHS) {
    assertAbsent(path.join(canonicalRoot, relative));
  }
  for (const entry of V47_EVIDENCE_PATHS) {
    assertAbsent(path.join(canonicalRoot, entry.stdout_path));
    assertAbsent(path.join(canonicalRoot, entry.stderr_path));
    assertAbsent(path.join(canonicalRoot, entry.receipt_path));
  }
  assertAbsent(path.join(canonicalRoot, COPY_ROOT_PATH));
  assertAbsent(path.join(canonicalRoot, CALLER_TMPDIR_PATH));
}

function formalStateInjections(value) {
  if (value === undefined) return { afterPublishedPrefixFirstPass: undefined };
  assert.equal(
    value !== null
      && typeof value === 'object'
      && Reflect.getPrototypeOf(value) === Object.prototype,
    true,
  );
  exactKeys(value, ['afterPublishedPrefixFirstPass']);
  const descriptor = Reflect.getOwnPropertyDescriptor(
    value,
    'afterPublishedPrefixFirstPass',
  );
  assert.equal(
    descriptor !== undefined
      && Object.hasOwn(descriptor, 'value')
      && typeof descriptor.value === 'function',
    true,
  );
  return { afterPublishedPrefixFirstPass: descriptor.value };
}

export function assertFormalStateForContract(root = PACKAGE_ROOT, injections) {
  const canonicalRoot = realpathSync(root);
  const injected = formalStateInjections(injections);
  try {
    lstatSync(path.join(canonicalRoot, PIPELINE_REQUEST_PATH));
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
    assertRolledBackFormalState(canonicalRoot);
    return 'rolled_back';
  }
  const artifactPresent = formalFilePresent(canonicalRoot, ARTIFACT_SEAL_PATH);
  const aggregatePresent = formalFilePresent(canonicalRoot, AGGREGATE_OUTPUT_PATH);
  if (artifactPresent || aggregatePresent) {
    assertFormalCompleteState(
      canonicalRoot,
      injected.afterPublishedPrefixFirstPass,
    );
    return 'formal_complete';
  }
  assertFormalInProgressState(
    canonicalRoot,
    injected.afterPublishedPrefixFirstPass,
  );
  return 'formal_in_progress';
}

function assertFailedRunArchive() {
  const receipt = canonicalJson(FAILED_RECEIPT_PATH).value;
  const archivedTmpdirIdentity = lstatSync(ARCHIVED_TMPDIR, { bigint: true });
  assert.equal(archivedTmpdirIdentity.isDirectory(), true);
  assert.equal(archivedTmpdirIdentity.isSymbolicLink(), false);
  assert.equal(archivedTmpdirIdentity.mode & 0o777n, 0o700n);
  assert.deepEqual(readdirSync(ARCHIVED_TMPDIR), []);
  assert.deepEqual(receipt, {
    protocol: 'ai-sdlc-v47-failed-formal-run-v1',
    status: 'rolled_back_before_artifact_seal',
    failed_stage: 'cancellation_probe',
    diagnosis: {
      kind: 'sealed_child_environment_missing_npx_path',
      collector_child_environment: CLOSED_ENVIRONMENT,
      probe_command_authority: 'bare_npx_command_name',
      direct_reproduction_status: 1,
      direct_reproduction_error: 'spawnSync npx ENOENT',
      runtime_matrix_semantics_failed: false,
    },
    archived_source_tree_seal: {
      path: ARCHIVED_SEAL_PATH,
      sha256: 'sha256:867c26a8b40a3e0e2007ee28074501d31d3867f281e440cfd13de0d7ca46eaad',
      byte_length: 257310,
      record_count: 1174,
    },
    archived_pipeline_request: {
      path: ARCHIVED_PIPELINE_PATH,
      sha256: 'sha256:e7409c938635183df2eb968f69ed982b84ace33c712fd77cf1251b74c81eafdf',
      byte_length: 22391,
      category_count: 34,
    },
    archived_copy_root: {
      path: path.relative(PACKAGE_ROOT, ARCHIVED_COPY_ROOT),
      source_tree_seal_verified: true,
      verified_seal_sha256:
        'sha256:867c26a8b40a3e0e2007ee28074501d31d3867f281e440cfd13de0d7ca46eaad',
    },
    archived_caller_tmpdir: {
      path: path.relative(PACKAGE_ROOT, ARCHIVED_TMPDIR),
      mode: '0700',
      empty: true,
    },
    rollback_state: {
      aggregate_request_absent: true,
      artifact_seal_absent: true,
      aggregate_absent: true,
      formal_transcripts_absent: true,
      formal_category_receipts_absent: true,
    },
    successor_source_seal_required: true,
  });

  const archivedSeal = canonicalJson(ARCHIVED_SEAL_PATH);
  assert.equal(sha256(archivedSeal.bytes), receipt.archived_source_tree_seal.sha256);
  assert.equal(archivedSeal.bytes.length, receipt.archived_source_tree_seal.byte_length);
  assert.equal(
    archivedSeal.value.files.length,
    receipt.archived_source_tree_seal.record_count,
  );
  const archivedPipeline = canonicalJson(ARCHIVED_PIPELINE_PATH);
  assert.equal(
    sha256(archivedPipeline.bytes),
    receipt.archived_pipeline_request.sha256,
  );
  assert.equal(
    archivedPipeline.bytes.length,
    receipt.archived_pipeline_request.byte_length,
  );
  assert.equal(
    archivedPipeline.value.category_requests.length,
    receipt.archived_pipeline_request.category_count,
  );
  assert.equal(archivedPipeline.value.category_requests.every(({ env }) => (
    JSON.stringify(env) === JSON.stringify(CLOSED_ENVIRONMENT)
    || Object.keys(env).includes('TMPDIR')
  )), true);

  const copiedSealBytes = readFileSync(path.join(
    ARCHIVED_COPY_ROOT,
    'test-results/skills/seals/writing-ai-requirements-v47-source-tree-seal.json',
  ));
  assert.equal(copiedSealBytes.equals(archivedSeal.bytes), true);
  const verification = verifyV47SourceTreeSealForContract(
    ARCHIVED_COPY_ROOT,
    archivedSeal.value,
  );
  assert.equal(verification.sha256, receipt.archived_copy_root.verified_seal_sha256);
  assert.equal(verification.record_count, receipt.archived_source_tree_seal.record_count);
}

function activePipelineRequestPath() {
  try {
    const identity = lstatSync(path.join(PACKAGE_ROOT, PIPELINE_REQUEST_PATH));
    assert.equal(identity.isFile(), true);
    assert.equal(identity.isSymbolicLink(), false);
    return PIPELINE_REQUEST_PATH;
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
    return ARCHIVED_PIPELINE_PATH;
  }
}

function executeProbe(probePath, args) {
  const effectiveArgs = args ?? [
    '--pipeline-request',
    activePipelineRequestPath(),
  ];
  return spawnSync(process.execPath, [probePath, ...effectiveArgs], {
    cwd: PACKAGE_ROOT,
    env: CLOSED_ENVIRONMENT,
    encoding: 'utf8',
    timeout: 5 * 60 * 1000,
    maxBuffer: 8 * 1024 * 1024,
    windowsHide: true,
  });
}

function expectedSemanticRecords(version) {
  const modern = VERSIONS.indexOf(version) >= 9;
  const cancelled = (name, failureType) => ({
    type: 'test:fail',
    name,
    skip: false,
    todo: false,
    failure_type: failureType,
    error_code: 'ERR_TEST_FAILURE',
    error_name: 'Error',
  });
  const control = (name, kind) => ({
    type: modern ? 'test:pass' : 'test:fail',
    name,
    skip: kind === 'skip',
    todo: kind === 'todo',
    failure_type: modern ? null : 'cancelledByParent',
    error_code: modern ? null : 'ERR_TEST_FAILURE',
    error_name: modern ? null : 'Error',
  });
  return [
    {
      type: 'test:pass',
      name: 'passing runtime control',
      skip: false,
      todo: false,
      failure_type: null,
      error_code: null,
      error_name: null,
    },
    cancelled('cancelled child', 'cancelledByParent'),
    cancelled(
      'timed parent cancels child',
      modern ? 'testTimeoutFailure' : 'cancelledByParent',
    ),
    control('skipped control', 'skip'),
    control('todo control', 'todo'),
  ];
}

function assertProbeEvidence(stdout, pipelineRequest) {
  assert.equal(stdout.endsWith('\n'), true);
  const value = JSON.parse(stdout);
  assert.equal(stdout, `${JSON.stringify(value, null, 2)}\n`);
  assert.deepEqual(Reflect.ownKeys(value), [
    'evidence_version',
    'status',
    'exact_versions',
    'reporter',
    'fixture',
    'cancellation_failure_types',
    'rows',
  ]);
  assert.equal(value.evidence_version, 46);
  assert.equal(value.status, 'thirteen_runtime_cancellation_probe_green');
  assert.deepEqual(value.exact_versions, VERSIONS);
  assert.deepEqual(value.cancellation_failure_types, FAILURE_TYPES);
  assert.equal(value.rows.length, VERSIONS.length);
  const runtimeRequests = pipelineRequest.category_requests.filter(({ category }) => (
    category.startsWith('runtime_node_')
  ));
  for (let index = 0; index < VERSIONS.length; index += 1) {
    const version = VERSIONS[index];
    const row = value.rows[index];
    assert.deepEqual(Reflect.ownKeys(row), [
      'requested_version',
      'reported_version',
      'test_process_attested_version',
      'executable_authority',
      'version_command',
      'tap_command',
      'semantic_command',
      'tap_status',
      'semantic_status',
      'runner_summary',
      'cancellation_failure_types',
      'semantic_records',
      'semantic_summary',
      'cancelled_body_executed',
    ]);
    assert.equal(row.requested_version, version);
    assert.equal(row.reported_version, version);
    assert.equal(row.test_process_attested_version, version);
    const executable = runtimeRequests[index].captured_executable;
    assert.deepEqual(
      row.executable_authority,
      expectedRuntimeExecutableAuthority(executable),
    );
    assert.equal(row.version_command, `${executable} --version`);
    assert.equal(
      row.tap_command,
      `${executable} --test --test-reporter=tap `
        + 'test-results/skills/prototypes/'
        + 'writing-ai-requirements-v46-cancellation.test.mjs',
    );
    assert.equal(row.semantic_command.startsWith(`${executable} --test --test-reporter=data:`), true);
    assert.equal(row.tap_status, 1);
    assert.equal(row.semantic_status, 1);
    assert.deepEqual(
      Object.fromEntries(Object.keys(SUMMARY).map((key) => [key, row.runner_summary[key]])),
      SUMMARY,
    );
    assert.equal(Number.isFinite(row.runner_summary.duration_ms), true);
    assert.deepEqual(row.semantic_summary, SUMMARY);
    assert.deepEqual(
      row.cancellation_failure_types,
      index < 9
        ? ['cancelledByParent', 'cancelledByParent']
        : ['cancelledByParent', 'testTimeoutFailure'],
    );
    assert.deepEqual(row.semantic_records, expectedSemanticRecords(version));
    assert.equal(row.cancelled_body_executed, false);
  }
}

const ARCHIVE_BASELINE = archiveSnapshot();

test('v47 pathless correction preserves the sealed v46 probe and rejects mutated candidate bytes', () => {
  const predecessor = canonicalJson(PREDECESSOR_SEAL_PATH).value;
  const records = predecessor.files.filter(({ path: relative }) => (
    relative === SEALED_V46_PROBE_PATH
  ));
  assert.equal(records.length, 1);
  const record = records[0];
  assert.deepEqual(Reflect.ownKeys(record), ['path', 'sha256', 'byte_length']);

  const verifyCandidate = (bytes) => {
    assert.equal(sha256(bytes), record.sha256);
    assert.equal(bytes.length, record.byte_length);
  };
  const sealedBytes = readFileSync(path.join(PACKAGE_ROOT, SEALED_V46_PROBE_PATH));
  verifyCandidate(sealedBytes);
  const mutated = Buffer.from(sealedBytes);
  mutated[0] ^= 0x01;
  assert.throws(() => verifyCandidate(mutated), assert.AssertionError);
});

async function assertPipelineDescriptorRace() {
  const root = await mkdtemp(path.join(os.tmpdir(), 'v47-pipeline-descriptor-race-'));
  try {
    const canonicalRoot = realpathSync(root);
    const relative = 'pipeline.json';
    const absolute = path.join(canonicalRoot, relative);
    const preserved = path.join(canonicalRoot, 'pipeline.original.json');
    const request = {
      package_root: canonicalRoot,
      source_tree_seal_path: 'source.json',
      artifact_seal_path: 'artifact.json',
      request_manifest_path: 'manifest.json',
      refresher_path: 'refresher.mjs',
      expected_current_runtime: process.version.slice(1),
      expected_output_path: 'aggregate.json',
      category_requests: [],
    };
    const originalBytes = Buffer.from(`${JSON.stringify(request, null, 2)}\n`);
    const foreign = { ...request, expected_output_path: 'foreign.json' };
    const foreignBytes = Buffer.from(`${JSON.stringify(foreign, null, 2)}\n`);
    writeFileSync(absolute, originalBytes);
    let replacementCalls = 0;
    assert.throws(() => pathlessProbe.readStablePipelineRequestForContract(
      canonicalRoot,
      relative,
      {
        afterDescriptorOpen() {
          replacementCalls += 1;
          renameSync(absolute, preserved);
          writeFileSync(absolute, foreignBytes);
        },
      },
    ), assert.AssertionError);
    assert.equal(replacementCalls, 1);
    assert.deepEqual(readFileSync(absolute), foreignBytes);
    assert.deepEqual(readFileSync(preserved), originalBytes);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function assertExecutableObservationRaces() {
  const root = await mkdtemp(path.join(os.tmpdir(), 'v47-executable-observation-race-'));
  try {
    const executable = path.join(realpathSync(root), 'runtime-node');
    const preserved = path.join(realpathSync(root), 'runtime-node.original');
    const originalBytes = readFileSync(realpathSync(process.execPath));
    const foreignBytes = Buffer.from('#!/bin/sh\nexit 91\n');
    writeFileSync(executable, originalBytes, { mode: 0o755 });
    chmodSync(executable, 0o755);
    const first = pathlessProbe.observeRuntimeExecutableForContract(executable);
    assert.equal(
      typeof pathlessProbe.verifyRuntimeExecutableStabilityForContract,
      'function',
    );
    let replacementCalls = 0;
    assert.throws(() => pathlessProbe.verifyRuntimeExecutableStabilityForContract(
      executable,
      first,
      {
        afterFirstObservation() {
          replacementCalls += 1;
          renameSync(executable, preserved);
          writeFileSync(executable, foreignBytes, { mode: 0o755 });
          chmodSync(executable, 0o755);
        },
      },
    ), assert.AssertionError);
    assert.equal(replacementCalls, 1);
    assert.deepEqual(readFileSync(executable), foreignBytes);
    assert.deepEqual(readFileSync(preserved), originalBytes);

    const mutationExecutable = path.join(realpathSync(root), 'runtime-node-mutation');
    const mutatedBytes = Buffer.from(originalBytes);
    mutatedBytes[0] ^= 0x01;
    writeFileSync(mutationExecutable, originalBytes, { mode: 0o755 });
    chmodSync(mutationExecutable, 0o755);
    const mutationAuthority = pathlessProbe.observeRuntimeExecutableForContract(
      mutationExecutable,
    );
    let mutationCalls = 0;
    assert.throws(() => pathlessProbe.verifyRuntimeExecutableStabilityForContract(
      mutationExecutable,
      mutationAuthority,
      {
        afterFirstObservation() {
          mutationCalls += 1;
          writeFileSync(mutationExecutable, mutatedBytes, { mode: 0o755 });
          chmodSync(mutationExecutable, 0o755);
        },
      },
    ), assert.AssertionError);
    assert.equal(mutationCalls, 1);
    assert.deepEqual(readFileSync(mutationExecutable), mutatedBytes);
    assert.deepEqual(readFileSync(executable), foreignBytes);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

test('v47 pathless cancellation correction preserves the failed archive and runs the exact matrix in a closed environment', async () => {
  await assertPipelineDescriptorRace();
  await assertExecutableObservationRaces();
  assertFailedRunArchive();
  assertFormalStateForContract();
  assertArchiveUnchanged();
  assert.deepEqual(
    V47_EVIDENCE_CATEGORIES.find(({ category }) => category === 'cancellation_probe').argv,
    [PROBE_PATH, '--pipeline-request',
      'test-results/skills/receipts/writing-ai-requirements-v47-pipeline-request.json'],
  );

  const activePipeline = activePipelineRequestPath();
  const probe = executeProbe(path.join(PACKAGE_ROOT, PROBE_PATH));
  assert.equal(probe.error, undefined);
  assert.equal(probe.signal, null);
  assert.equal(probe.status, 0, probe.stderr);
  assert.equal(probe.stderr, '');
  assertProbeEvidence(
    probe.stdout,
    canonicalJson(activePipeline).value,
  );
  assertArchiveUnchanged();
  assertFormalStateForContract();

  const missingPipeline = executeProbe(path.join(PACKAGE_ROOT, PROBE_PATH), []);
  assert.notEqual(missingPipeline.status, 0);
  assert.match(missingPipeline.stderr, /canonicalPipelineRequest/);

  const source = readFileSync(path.join(PACKAGE_ROOT, PROBE_PATH), 'utf8');
  const executableAnchor = 'const result = spawnSync(environment.executable, args, {';
  assert.equal(source.split(executableAnchor).length, 2);
  const mutatedSource = source.replace(
    executableAnchor,
    "const result = spawnSync('npx', args, {",
  );
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'v47-pathless-probe-'));
  try {
    const mutatedProbe = path.join(tempRoot, 'pathless-cancellation-probe.mjs');
    await writeFile(mutatedProbe, mutatedSource);
    const pathless = executeProbe(mutatedProbe);
    assert.notEqual(pathless.status, 0);
    assert.match(pathless.stderr, /20\.0\.0 failed to start/);
    assert.match(pathless.stderr, /spawnSync npx ENOENT/);
  } finally {
    await rm(tempRoot, { recursive: true, force: true });
  }
  assertArchiveUnchanged();
  assertFormalStateForContract();
});

test('v47 memory cancellation and FIFO fixtures are hermetic under formal state without PATH', async () => {
  assert.equal(Number.isSafeInteger(HERMETIC_NESTED_TIMEOUT_MS), true);
  assert.equal(HERMETIC_NESTED_TIMEOUT_MS, 120_000);
  const root = await mkdtemp(path.join(os.tmpdir(), 'v47-memory-hermetic-red-'));
  try {
    await cp(COPY_CORE_ARCHIVED_COPY_ROOT, root, { recursive: true });
    await writeFile(
      path.join(root, MEMORY_TEST_PATH),
      readFileSync(path.join(PACKAGE_ROOT, MEMORY_TEST_PATH)),
    );
    assertAbsent(path.join(root, ARCHIVED_PIPELINE_PATH));
    const pipeline = JSON.parse(readFileSync(COPY_CORE_ARCHIVED_PIPELINE, 'utf8'));
    pipeline.package_root = realpathSync(root);
    const pipelinePath = path.join(
      root,
      'test-results/skills/receipts/writing-ai-requirements-v47-pipeline-request.json',
    );
    await mkdir(path.dirname(pipelinePath), { recursive: true });
    await writeFile(pipelinePath, `${JSON.stringify(pipeline, null, 2)}\n`);
    assertAbsent(path.join(root, ARCHIVED_PIPELINE_PATH));

    const names = [
      'v47 collector SPEC binds the exact thirteen-runtime cancellation matrix',
      'v47 collector cancellation authority rejects every structural and semantic mutation',
      'v47 collector cancellation payload keeps the closed child environment without launcher authority',
      'v47 collector cancellation receipt rejects fabricated launcher authority',
      'v47 source-tree seal rejects an included FIFO without opening or hanging on it',
    ];
    const result = spawnSync(
      realpathSync(process.execPath),
      [
        '--test',
        '--test-reporter=tap',
        `--test-name-pattern=${names.join('|')}`,
        MEMORY_TEST_PATH,
      ],
      {
        cwd: realpathSync(root),
        env: CLOSED_ENVIRONMENT,
        encoding: 'utf8',
        maxBuffer: 16 * 1024 * 1024,
        timeout: HERMETIC_NESTED_TIMEOUT_MS,
      },
    );
    assert.equal(result.error, undefined, result.error?.message);
    assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
    assert.match(result.stdout, /# tests 5\n/);
    assert.match(result.stdout, /# pass 5\n/);
    assert.match(result.stdout, /# fail 0\n/);

    const memorySource = readFileSync(path.join(PACKAGE_ROOT, MEMORY_TEST_PATH), 'utf8');
    assert.doesNotMatch(
      memorySource,
      /writing-ai-requirements-v47-failed-pathless-cancellation-pipeline-request/,
    );
    assert.match(memorySource, /function trustedMkfifoCandidates\(/);
    assert.match(
      memorySource,
      /path\.dirname\(realpathSync\(process\.execPath\)\)/,
    );
    for (const directory of [
      '/run/current-system/sw/bin',
      '/nix/var/nix/profiles/default/bin',
      '/run/current-system/profile/bin',
      '/var/guix/profiles/system/profile/bin',
    ]) {
      assert.match(memorySource, new RegExp(directory.replaceAll('/', '\\/')));
    }
    assert.match(memorySource, /\[\.\.\.new Set\(directories\)\]/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
