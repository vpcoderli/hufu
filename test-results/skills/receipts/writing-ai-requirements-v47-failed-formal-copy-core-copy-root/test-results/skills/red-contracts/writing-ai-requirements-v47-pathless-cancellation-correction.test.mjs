import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  lstatSync,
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
  verifyV47SourceTreeSealForContract,
} from '../collectors/writing-ai-requirements-v47-evidence-collector.mjs';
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
const CURRENT_CORE_ARCHIVED_PIPELINE = path.join(
  PACKAGE_ROOT,
  'test-results/skills/receipts/'
    + 'writing-ai-requirements-v47-failed-formal-current-core-pipeline-request.json',
);
const CURRENT_CORE_ARCHIVED_COPY_ROOT = path.join(
  PACKAGE_ROOT,
  'test-results/skills/receipts/'
    + 'writing-ai-requirements-v47-failed-formal-current-core-copy-root',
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

function assertRolledBackFormalState() {
  for (const relative of FORMAL_PATHS) {
    assertAbsent(path.join(PACKAGE_ROOT, relative));
  }
  for (const entry of V47_EVIDENCE_PATHS) {
    assertAbsent(path.join(PACKAGE_ROOT, entry.stdout_path));
    assertAbsent(path.join(PACKAGE_ROOT, entry.stderr_path));
    assertAbsent(path.join(PACKAGE_ROOT, entry.receipt_path));
  }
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

function executeProbe(probePath, args = [
  '--pipeline-request',
  ARCHIVED_PIPELINE_PATH,
]) {
  return spawnSync(process.execPath, [probePath, ...args], {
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
  assertRolledBackFormalState();
  assertArchiveUnchanged();
  assert.deepEqual(
    V47_EVIDENCE_CATEGORIES.find(({ category }) => category === 'cancellation_probe').argv,
    [PROBE_PATH, '--pipeline-request',
      'test-results/skills/receipts/writing-ai-requirements-v47-pipeline-request.json'],
  );

  const probe = executeProbe(path.join(PACKAGE_ROOT, PROBE_PATH));
  assert.equal(probe.error, undefined);
  assert.equal(probe.signal, null);
  assert.equal(probe.status, 0, probe.stderr);
  assert.equal(probe.stderr, '');
  assertProbeEvidence(
    probe.stdout,
    canonicalJson(ARCHIVED_PIPELINE_PATH).value,
  );
  assertArchiveUnchanged();
  assertRolledBackFormalState();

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
  assertRolledBackFormalState();
});

test('v47 memory cancellation and FIFO fixtures are hermetic under formal state without PATH', async () => {
  assert.equal(Number.isSafeInteger(HERMETIC_NESTED_TIMEOUT_MS), true);
  assert.equal(HERMETIC_NESTED_TIMEOUT_MS, 120_000);
  const root = await mkdtemp(path.join(os.tmpdir(), 'v47-memory-hermetic-red-'));
  try {
    await cp(CURRENT_CORE_ARCHIVED_COPY_ROOT, root, { recursive: true });
    await writeFile(
      path.join(root, MEMORY_TEST_PATH),
      readFileSync(path.join(PACKAGE_ROOT, MEMORY_TEST_PATH)),
    );
    await mkdir(path.dirname(path.join(root, ARCHIVED_PIPELINE_PATH)), {
      recursive: true,
    });
    await writeFile(
      path.join(root, ARCHIVED_PIPELINE_PATH),
      readFileSync(path.join(PACKAGE_ROOT, ARCHIVED_PIPELINE_PATH)),
    );
    const pipeline = JSON.parse(readFileSync(CURRENT_CORE_ARCHIVED_PIPELINE, 'utf8'));
    pipeline.package_root = realpathSync(root);
    const pipelinePath = path.join(
      root,
      'test-results/skills/receipts/writing-ai-requirements-v47-pipeline-request.json',
    );
    await mkdir(path.dirname(pipelinePath), { recursive: true });
    await writeFile(pipelinePath, `${JSON.stringify(pipeline, null, 2)}\n`);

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
