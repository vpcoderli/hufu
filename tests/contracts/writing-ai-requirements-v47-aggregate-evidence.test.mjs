import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import {
  linkSync,
  lstatSync,
  readFileSync,
  readlinkSync,
  realpathSync,
} from 'node:fs';
import {
  chmod,
  cp,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  realpath,
  rename,
  rm,
  stat,
  symlink,
  utimes,
  writeFile,
} from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

import {
  V47_EVIDENCE_CATEGORIES,
  V47_EVIDENCE_PATHS,
  V47_POST_AGGREGATE_COMPLETE_DESCRIPTORS,
  V47_POST_AGGREGATE_RUNTIME_DESCRIPTORS,
} from '../../test-results/skills/collectors/writing-ai-requirements-v47-evidence-collector.mjs';

const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const REFRESHER_URL = new URL(
  '../../test-results/skills/refreshers/writing-ai-requirements-v47-aggregate-refresh.mjs',
  import.meta.url,
);
const VALIDATOR_URL = new URL(
  '../../test-results/skills/validators/writing-ai-requirements-v47-aggregate-validator.mjs',
  import.meta.url,
);
const ERROR = 'v47 aggregate evidence fixture is invalid';
const PROTOCOL = 'ai-sdlc-v47-evidence-collector-receipt-v1';
const SCOPE = 'snapshot_scoped_pre_aggregate_historical_results';
const OUTPUT_LIMIT_BYTES = 8 * 1024 * 1024;
const FIXTURE_SOURCE_SEAL_PATH =
  'test-results/skills/seals/writing-ai-requirements-v47-source-tree-seal.json';
const FIXTURE_ARTIFACT_SEAL_PATH =
  'test-results/skills/seals/writing-ai-requirements-v47-artifact-seal.json';
const REFRESHER_PATH =
  'test-results/skills/refreshers/writing-ai-requirements-v47-aggregate-refresh.mjs';
const AGGREGATE_OUTPUT_PATH =
  'test-results/skills/writing-ai-requirements-v47.json';
const CLI_MANIFEST_PATH =
  'test-results/skills/receipts/writing-ai-requirements-v47-aggregate-request.json';
const PIPELINE_REQUEST_PATH =
  'test-results/skills/receipts/writing-ai-requirements-v47-pipeline-request.json';
const CANCELLATION_REPORTER_PATH =
  'tests/helpers/writing-ai-requirements-v46-semantic-reporter.mjs';
const CANCELLATION_FIXTURE_PATH =
  'test-results/skills/prototypes/writing-ai-requirements-v46-cancellation.test.mjs';
const WRITE_RECEIPT_PROTOCOL = 'ai-sdlc-v47-aggregate-write-receipt-v1';
const PREDECESSOR_IDENTITY = Object.freeze({
  seal_path: 'test-results/skills/writing-ai-requirements-v47-v46-final-seal.json',
  seal_sha256: 'sha256:dac7b20226b7ddc1e5899a0ae67b94904d9c8d695fb72aa325d614858777daaa',
  seal_byte_length: 4546,
  record_count: 18,
});
const FORMAL_PATHS = Object.freeze([
  FIXTURE_SOURCE_SEAL_PATH,
  FIXTURE_ARTIFACT_SEAL_PATH,
  PIPELINE_REQUEST_PATH,
  CLI_MANIFEST_PATH,
  AGGREGATE_OUTPUT_PATH,
]);
const FULL_FAILURES = Object.freeze([
  'designing-ai-architecture has valid discovery metadata and its required contract',
  'designing-ai-components has valid discovery metadata and its required contract',
  'designing-ai-implementation has valid discovery metadata and its required contract',
  'designing-ai-tests has valid discovery metadata and its required contract',
  'planning-ai-execution has valid discovery metadata and its required contract',
]);

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function tapBytes({ pass = 1, failures = [] } = {}) {
  const names = [
    ...Array.from({ length: pass }, (_, index) => `fixture pass ${index + 1}`),
    ...failures,
  ];
  const lines = ['TAP version 13'];
  names.forEach((name, index) => {
    lines.push(`${index < pass ? 'ok' : 'not ok'} ${index + 1} - ${name}`);
  });
  lines.push(
    `1..${names.length}`,
    `# tests ${names.length}`,
    '# suites 0',
    `# pass ${pass}`,
    `# fail ${failures.length}`,
    '# cancelled 0',
    '# skipped 0',
    '# todo 0',
    '# duration_ms 1',
    '',
  );
  return Buffer.from(lines.join('\n'));
}

function parsedTap({ pass = 1, failures = [] } = {}) {
  return {
    tests: pass + failures.length,
    suites: 0,
    pass,
    fail: failures.length,
    cancelled: 0,
    skipped: 0,
    todo: 0,
    failures: [...failures],
  };
}

function nestedTapBytes() {
  return Buffer.from([
    'TAP version 13',
    '# Subtest: fixture parent',
    '    # Subtest: fixture child',
    '    ok 1 - fixture child',
    '    1..1',
    'ok 1 - fixture parent',
    '1..1',
    '# tests 2',
    '# suites 0',
    '# pass 2',
    '# fail 0',
    '# cancelled 0',
    '# skipped 0',
    '# todo 0',
    '# duration_ms 17',
    '',
  ].join('\n'));
}

function nestedScopeTapBytes(nestedLines, tests) {
  return Buffer.from([
    'TAP version 13',
    '# Subtest: fixture parent',
    ...nestedLines,
    'ok 1 - fixture parent',
    '1..1',
    `# tests ${tests}`,
    '# suites 0',
    `# pass ${tests}`,
    '# fail 0',
    '# cancelled 0',
    '# skipped 0',
    '# todo 0',
    '# duration_ms 17',
    '',
  ].join('\n'));
}

function yamlDiagnosticTapBytes({ beforeResult = [], afterResult = [] } = {}) {
  return Buffer.from([
    'TAP version 13',
    ...beforeResult,
    'ok 1 - fixture result',
    ...afterResult,
    '1..1',
    '# tests 1',
    '# suites 0',
    '# pass 1',
    '# fail 0',
    '# cancelled 0',
    '# skipped 0',
    '# todo 0',
    '# duration_ms 17',
    '',
  ].join('\n'));
}

function tapPhasePollutionCases() {
  const unsafe = '9007199254740993';
  const expected = parsedTap({ pass: 1 });
  const emit = (lines, tap = expected) => ({
    stdout: Buffer.from(`${lines.join('\n')}\n`),
    tap,
  });
  const body = ['TAP version 13', 'ok 1 - fixture pass 1'];
  const plan = '1..1';
  const summary = [
    '# tests 1',
    '# suites 0',
    '# pass 1',
    '# fail 0',
    '# cancelled 0',
    '# skipped 0',
    '# todo 0',
  ];
  const duration = '# duration_ms 17';
  return [
    ['unsafe suites silently rounds', emit([
      ...body,
      plan,
      summary[0],
      `# suites ${unsafe}`,
      ...summary.slice(2),
      duration,
    ], { ...expected, suites: Number(unsafe) })],
    ['unsafe duration silently rounds', emit([
      ...body, plan, ...summary, `# duration_ms ${unsafe}`,
    ])],
    ['unsafe result number', emit([
      'TAP version 13', `ok ${unsafe} - fixture pass 1`, plan, ...summary, duration,
    ])],
    ['unsafe plan number', emit([
      ...body, `1..${unsafe}`, ...summary, duration,
    ])],
    ['late version after body', emit([
      ...body, 'TAP version 13', plan, ...summary, duration,
    ])],
    ['late version after trailer', emit([
      ...body, plan, ...summary, duration, 'TAP version 13',
    ])],
    ['summary before root plan', emit([
      ...body, summary[0], plan, ...summary.slice(1), duration,
    ])],
    ['swapped summary order', emit([
      ...body, plan, summary[1], summary[0], ...summary.slice(2), duration,
    ])],
    ['duration before root plan', emit([
      ...body, duration, plan, ...summary,
    ])],
    ['duration before summary', emit([
      ...body, plan, duration, ...summary,
    ])],
    ['indented summary pollution after root plan', emit([
      ...body, plan, '    # tests 999', ...summary, duration,
    ])],
    ['indented version pollution in body', emit([
      ...body, '    TAP version 13', plan, ...summary, duration,
    ])],
    ['indented duration pollution in body', emit([
      ...body, '    # duration_ms 999', plan, ...summary, duration,
    ])],
    ['tab-separated result pollution in body', emit([
      ...body, '    not ok\t99 - hidden failure', plan, ...summary, duration,
    ])],
    ['tab-separated summary pollution in body', emit([
      ...body, '    # tests\t999', plan, ...summary, duration,
    ])],
    ['tab-separated version pollution in body', emit([
      ...body, '    TAP\tversion 13', plan, ...summary, duration,
    ])],
    ['indented text after duration', emit([
      ...body, plan, ...summary, duration, '    trailing pollution',
    ])],
    ['indented structural pollution after duration', emit([
      ...body, plan, ...summary, duration, '    # tests 999',
    ])],
    ['blank line after duration', emit([
      ...body, plan, ...summary, duration, '',
    ])],
    ['noncanonical root plan', emit([
      ...body, '1..01', ...summary, duration,
    ])],
    ['noncanonical summary integer', emit([
      ...body, plan, '# tests 01', ...summary.slice(1), duration,
    ])],
    ['noncanonical duration', emit([
      ...body, plan, ...summary, '# duration_ms 017',
    ])],
    ['redundant fractional duration', emit([
      ...body, plan, ...summary, '# duration_ms 17.0',
    ])],
    ['non-round-trip fractional duration', emit([
      ...body, plan, ...summary, '# duration_ms 0.100000000000000005',
    ])],
  ];
}

function semanticTapBytes({
  results,
  pass,
  fail,
  cancelled = 0,
  skipped = 0,
  todo = 0,
}) {
  const lines = ['TAP version 13'];
  results.forEach(({ ok, name }, index) => {
    lines.push(`${ok ? 'ok' : 'not ok'} ${index + 1} - ${name}`);
  });
  lines.push(
    `1..${results.length}`,
    `# tests ${results.length}`,
    '# suites 0',
    `# pass ${pass}`,
    `# fail ${fail}`,
    `# cancelled ${cancelled}`,
    `# skipped ${skipped}`,
    `# todo ${todo}`,
    '# duration_ms 17',
    '',
  );
  return Buffer.from(lines.join('\n'));
}

function environmentReceipt(environment) {
  const bytes = Buffer.from(`${JSON.stringify(environment)}\n`);
  return {
    keys: Object.keys(environment),
    sha256: sha256(bytes),
    byte_length: bytes.length,
  };
}

function launcherObservation(environment) {
  let lexicalPath;
  let lexicalStats;
  for (const directory of environment.PATH.split(path.delimiter)) {
    const candidate = path.join(directory, 'npx');
    try {
      lexicalStats = lstatSync(candidate, { bigint: true });
      lexicalPath = candidate;
      break;
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error;
    }
  }
  assert.notEqual(lexicalPath, undefined);
  const target = realpathSync(lexicalPath);
  const targetBytes = readFileSync(target);
  return {
    lexical_path: lexicalPath,
    lexical_type: lexicalStats.isSymbolicLink() ? 'symbolic_link' : 'regular_file',
    lexical_mode: `0${Number(lexicalStats.mode & 0o777n).toString(8).padStart(3, '0')}`,
    lexical_device: String(lexicalStats.dev),
    lexical_inode: String(lexicalStats.ino),
    lexical_byte_length: Number(lexicalStats.size),
    readlink_target: lexicalStats.isSymbolicLink() ? readlinkSync(lexicalPath) : null,
    realpath_target: target,
    target_sha256: sha256(targetBytes),
    target_byte_length: targetBytes.length,
  };
}

function completedFormalRuntimeAuthority() {
  const entryFor = (category) => {
    const entry = V47_EVIDENCE_PATHS.find(({ category: value }) => value === category);
    assert.notEqual(entry, undefined);
    return entry;
  };
  const readFormalReceipt = (entry) => {
    const bytes = readFileSync(path.join(PACKAGE_ROOT, entry.receipt_path));
    const text = bytes.toString('utf8');
    const receipt = JSON.parse(text);
    assert.equal(text, `${JSON.stringify(receipt, null, 2)}\n`);
    assert.equal(receipt.category, entry.category);
    return receipt;
  };
  const runtimeEntry = entryFor('runtime_node_20_0_0');
  let bytes;
  try {
    bytes = readFileSync(path.join(PACKAGE_ROOT, runtimeEntry.receipt_path));
  } catch (error) {
    if (error?.code === 'ENOENT') return null;
    throw error;
  }
  const runtimeText = bytes.toString('utf8');
  const runtimeReceipt = JSON.parse(runtimeText);
  assert.equal(runtimeText, `${JSON.stringify(runtimeReceipt, null, 2)}\n`);
  assert.equal(runtimeReceipt.category, runtimeEntry.category);
  assert.equal(runtimeReceipt.launcher_authority.command, 'npx');
  assert.equal(runtimeReceipt.launcher_authority.package, 'node@20.0.0');
  assert.deepEqual(
    runtimeReceipt.launcher_authority.after,
    runtimeReceipt.launcher_authority.before,
  );
  const observation = launcherObservation({
    PATH: path.dirname(runtimeReceipt.launcher_authority.before.lexical_path),
  });
  assert.deepEqual(observation, runtimeReceipt.launcher_authority.before);
  assert.deepEqual(
    runtimeReceipt.executable_authority.resolver_node.after,
    runtimeReceipt.executable_authority.resolver_node.before,
  );
  const currentReceipt = readFormalReceipt(entryFor('pre_aggregate_core_current'));
  const currentExecutable =
    runtimeReceipt.executable_authority.resolver_node.before.canonical_path;
  assert.equal(path.dirname(observation.lexical_path), path.dirname(currentExecutable));
  assert.equal(currentReceipt.captured_executable, currentExecutable);
  assert.equal(currentReceipt.requested_runtime, currentReceipt.reported_runtime);
  assert.equal(currentReceipt.executable_authority.mode, 'current_process');
  assert.equal(currentReceipt.executable_authority.resolved_path, currentExecutable);
  return {
    current_executable: currentExecutable,
    current_runtime: currentReceipt.reported_runtime,
    launcher: observation,
  };
}

function executableObservation(value) {
  const lexical = lstatSync(value, { bigint: true });
  const canonical = realpathSync(value);
  const target = lstatSync(canonical, { bigint: true });
  const bytes = readFileSync(canonical);
  return {
    lexical_path: value,
    lexical_type: lexical.isSymbolicLink() ? 'symbolic_link' : 'regular_file',
    readlink_target: lexical.isSymbolicLink() ? readlinkSync(value) : null,
    canonical_path: canonical,
    device: String(target.dev),
    inode: String(target.ino),
    mode: `0${Number(target.mode & 0o777n).toString(8).padStart(3, '0')}`,
    sha256: sha256(bytes),
    byte_length: bytes.length,
  };
}

function cancellationExecutableAuthority(executable) {
  assert.equal(realpathSync(executable), executable);
  const identity = lstatSync(executable, { bigint: true });
  assert.equal(identity.isFile(), true);
  assert.equal(identity.isSymbolicLink(), false);
  assert.notEqual(identity.mode & 0o111n, 0n);
  const bytes = readFileSync(executable);
  return {
    observation_model: 'node_descriptor_two_snapshot_not_atomic_exec',
    canonical_path: executable,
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

function streamReceipt(bytes) {
  return {
    sha256: sha256(bytes),
    byte_length: bytes.length,
    truncated: false,
  };
}

function cancellationCategoryEvidence(prototype) {
  return {
    kind: 'cancellation_matrix',
    exact_versions: [...prototype.exact_versions],
    rows: prototype.rows.map((row) => ({
      requested_runtime: row.requested_version,
      reported_runtime: row.reported_version,
      test_process_attested_runtime: row.test_process_attested_version,
      counts: {
        tests: row.semantic_summary.tests,
        pass: row.semantic_summary.pass,
        fail: row.semantic_summary.fail,
        cancelled: row.semantic_summary.cancelled,
        skipped: row.semantic_summary.skipped,
        todo: row.semantic_summary.todo,
      },
    })),
  };
}

async function waitForObservedTimeAfter(value) {
  while (Date.now() <= value) {
    await new Promise((resolve) => setTimeout(resolve, 1));
  }
}

async function writeFixtureEvidence() {
  const root = await mkdtemp(path.join(os.tmpdir(), 'v47-aggregate-fixture-'));
  const canonicalRoot = await realpath(root);
  const inputPath = 'fixture/frozen-input.txt';
  const inputBytes = Buffer.from('v47 aggregate fixture source\n');
  const sealedSources = [
    [inputPath, inputBytes],
    [
      'docs/superpowers/specs/2026-08-03-writing-ai-requirements-v47-memory-module-graph-evidence-design.md',
      await readFile(path.join(
        PACKAGE_ROOT,
        'docs/superpowers/specs/2026-08-03-writing-ai-requirements-v47-memory-module-graph-evidence-design.md',
      )),
    ],
    [
      'docs/superpowers/plans/2026-08-03-writing-ai-requirements-v47.md',
      await readFile(path.join(PACKAGE_ROOT, 'docs/superpowers/plans/2026-08-03-writing-ai-requirements-v47.md')),
    ],
    [
      'tests/contracts/writing-ai-requirements-v47-memory-evidence.test.mjs',
      await readFile(path.join(PACKAGE_ROOT, 'tests/contracts/writing-ai-requirements-v47-memory-evidence.test.mjs')),
    ],
    [
      'tests/contracts/writing-ai-requirements-v47-aggregate-evidence.test.mjs',
      await readFile(fileURLToPath(import.meta.url)),
    ],
    [
      'test-results/skills/collectors/writing-ai-requirements-v47-evidence-collector.mjs',
      await readFile(path.join(
        PACKAGE_ROOT,
        'test-results/skills/collectors/writing-ai-requirements-v47-evidence-collector.mjs',
      )),
    ],
    [
      CANCELLATION_REPORTER_PATH,
      await readFile(path.join(PACKAGE_ROOT, CANCELLATION_REPORTER_PATH)),
    ],
    [
      CANCELLATION_FIXTURE_PATH,
      await readFile(path.join(PACKAGE_ROOT, CANCELLATION_FIXTURE_PATH)),
    ],
    [REFRESHER_PATH, await readFile(fileURLToPath(REFRESHER_URL))],
    [
      'test-results/skills/validators/writing-ai-requirements-v47-aggregate-validator.mjs',
      Buffer.from("export const fixtureValidatorSource = 'not-production';\n"),
    ],
  ].sort(([left], [right]) => left.localeCompare(right));
  const oldInputTime = new Date(Date.now() - 10_000);
  for (const [relative, bytes] of sealedSources) {
    await mkdir(path.dirname(path.join(root, relative)), { recursive: true });
    await writeFile(path.join(root, relative), bytes);
    await utimes(path.join(root, relative), oldInputTime, oldInputTime);
  }
  const seal = {
    files: sealedSources.map(([relative, bytes]) => ({
      path: relative,
      sha256: sha256(bytes),
      byte_length: bytes.length,
    })),
  };
  const sealBytes = Buffer.from(`${JSON.stringify(seal, null, 2)}\n`);
  await mkdir(path.dirname(path.join(root, FIXTURE_SOURCE_SEAL_PATH)), { recursive: true });
  await writeFile(path.join(root, FIXTURE_SOURCE_SEAL_PATH), sealBytes);
  const sealStats = await stat(path.join(root, FIXTURE_SOURCE_SEAL_PATH));
  const treeIdentity = sha256(sealBytes);
  const copyRoot = path.join(canonicalRoot, 'fixture-copy-root');
  for (const [relative, bytes] of sealedSources) {
    await mkdir(path.dirname(path.join(copyRoot, relative)), { recursive: true });
    await writeFile(path.join(copyRoot, relative), bytes);
  }
  await mkdir(path.dirname(path.join(copyRoot, FIXTURE_SOURCE_SEAL_PATH)), { recursive: true });
  await writeFile(path.join(copyRoot, FIXTURE_SOURCE_SEAL_PATH), sealBytes);
  const tmpdir = path.join(canonicalRoot, 'fixture-caller-tmpdir');
  await mkdir(tmpdir, { mode: 0o700 });
  const canonicalTmpdir = await realpath(tmpdir);
  const tmpdirStats = await stat(canonicalTmpdir);
  const tmpdirIdentity = lstatSync(canonicalTmpdir, { bigint: true });
  const callerTmpdirAuthority = {
    canonical_path: canonicalTmpdir,
    device: String(tmpdirIdentity.dev),
    inode: String(tmpdirIdentity.ino),
    mode: '0700',
    empty: true,
  };
  const executable = await realpath(process.execPath);
  const capturedExecutable = path.join(canonicalRoot, 'fixture-node');
  await cp(executable, capturedExecutable);
  await chmod(capturedExecutable, 0o755);
  const formalRuntime = completedFormalRuntimeAuthority();
  const evidenceExecutable = formalRuntime?.current_executable ?? executable;
  const evidenceRuntime = formalRuntime?.current_runtime ?? process.version.slice(1);
  const derivedPath = [...new Set([
    path.dirname(evidenceExecutable),
    '/usr/bin',
    '/bin',
  ])].join(path.delimiter);
  const baseEnvironment = { LANG: 'C', LC_ALL: 'C', TZ: 'UTC' };
  const cancellationBytes = await readFile(path.join(
    PACKAGE_ROOT,
    'test-results/skills/writing-ai-requirements-v46-cancellation-prototype.json',
  ));
  const cancellationPrototype = JSON.parse(cancellationBytes);
  const entries = [];
  let previousEnd = sealStats.mtimeMs;
  for (let index = 0; index < V47_EVIDENCE_CATEGORIES.length; index += 1) {
    const category = V47_EVIDENCE_CATEGORIES[index];
    let chronologyBarrier = previousEnd;
    if (category.category === 'artifact_seal_verification') {
      await waitForObservedTimeAfter(previousEnd);
      await writeFile(path.join(root, FIXTURE_ARTIFACT_SEAL_PATH), sealBytes);
      chronologyBarrier = (await stat(path.join(root, FIXTURE_ARTIFACT_SEAL_PATH))).mtimeMs;
    }
    await waitForObservedTimeAfter(chronologyBarrier);
    const started = Date.now();
    await waitForObservedTimeAfter(started);
    const ended = Date.now();
    const copied = category.category === 'pre_aggregate_core_copy';
    const canonicalCwd = copied ? copyRoot : canonicalRoot;
    const treeSnapshot = {
      tree_identity: treeIdentity,
      canonical_cwd: canonicalCwd,
      current_canonical_cwd: canonicalRoot,
      copied_root_distinct: copied,
      copy_mtimes_refreshed: copied,
      source_tree_seal: {
        path: FIXTURE_SOURCE_SEAL_PATH,
        sha256: treeIdentity,
        byte_length: sealBytes.length,
        record_count: seal.files.length,
        records: clone(seal.files),
      },
    };
    let stdout;
    let tap = null;
    let categoryEvidence = null;
    if (category.tap) {
      const failures = category.category === 'pre_aggregate_core_full' ? FULL_FAILURES : [];
      stdout = tapBytes({ failures });
      tap = parsedTap({ failures });
    } else if (category.evidence_kind === 'cancellation_matrix') {
      stdout = cancellationBytes;
      categoryEvidence = cancellationCategoryEvidence(cancellationPrototype);
    } else if (category.evidence_kind === 'silent_success') {
      stdout = Buffer.alloc(0);
      categoryEvidence = { kind: 'silent_success' };
    } else {
      let evidence;
      if (category.evidence_kind === 'predecessor_seal') {
        evidence = clone(PREDECESSOR_IDENTITY);
      } else if (category.evidence_kind === 'source_tree_seal') {
        evidence = {
          seal_path: FIXTURE_SOURCE_SEAL_PATH,
          seal_sha256: treeIdentity,
          seal_byte_length: sealBytes.length,
          record_count: seal.files.length,
        };
      } else if (category.evidence_kind === 'artifact_seal') {
        evidence = {
          seal_path: FIXTURE_ARTIFACT_SEAL_PATH,
          seal_sha256: sha256(sealBytes),
          seal_byte_length: sealBytes.length,
          record_count: seal.files.length,
        };
      } else if (category.evidence_kind === 'caller_tmpdir') {
        evidence = {
          declared: canonicalTmpdir,
          canonical_path: canonicalTmpdir,
          actual_mode: `0${(tmpdirStats.mode & 0o777).toString(8).padStart(3, '0')}`,
        };
      } else if (category.evidence_kind === 'residue') {
        evidence = {
          canonical_root: canonicalTmpdir,
          matching_paths: [],
        };
      } else {
        throw new Error(`unhandled fixture evidence kind ${category.evidence_kind}`);
      }
      categoryEvidence = {
        kind: category.evidence_kind,
        verified: true,
        evidence,
      };
      stdout = Buffer.from(`${JSON.stringify(categoryEvidence)}\n`);
    }
    const stderr = Buffer.alloc(0);
    const requestedRuntime = category.requested_runtime ?? evidenceRuntime;
    const environment = {
      ...baseEnvironment,
      ...(
        category.category === 'caller_tmpdir_descriptor'
        || category.category === 'residue_check'
          ? { TMPDIR: canonicalTmpdir }
          : {}
      ),
      PATH: derivedPath,
    };
    const launcher = category.requested_runtime !== null
      ? launcherObservation(environment)
      : null;
    const runtimeResolver = category.requested_runtime !== null;
    const categoryExecutable = runtimeResolver ? capturedExecutable : evidenceExecutable;
    const targetAuthority = executableObservation(categoryExecutable);
    const resolverNodeAuthority = executableObservation(evidenceExecutable);
    const receipt = {
      protocol: PROTOCOL,
      scope: SCOPE,
      category: category.category,
      argv: [...category.argv],
      captured_executable: categoryExecutable,
      requested_runtime: requestedRuntime,
      reported_runtime: requestedRuntime,
      canonical_cwd: canonicalCwd,
      tree_identity: treeIdentity,
      tree_authority: {
        pre_tree: clone(treeSnapshot),
        post_tree: clone(treeSnapshot),
        agreement: true,
      },
      environment: environmentReceipt(environment),
      executable_authority: {
        mode: runtimeResolver ? 'npx_resolved_runtime' : 'current_process',
        resolver_argv: runtimeResolver
          ? [
              launcher.realpath_target,
              '--yes',
              '--package',
              `node@${requestedRuntime}`,
              '--',
              'node',
              '-p',
              'process.execPath',
            ]
          : null,
        resolved_path: categoryExecutable,
        resolver_node: runtimeResolver
          ? {
              before: clone(resolverNodeAuthority),
              after: clone(resolverNodeAuthority),
            }
          : null,
        before_version: clone(targetAuthority),
        before_payload: clone(targetAuthority),
        after_payload: clone(targetAuthority),
      },
      launcher_authority: launcher === null
        ? null
        : {
            command: 'npx',
            package: runtimeResolver ? `node@${requestedRuntime}` : null,
            before: launcher,
            after: clone(launcher),
          },
      started_at: new Date(started).toISOString(),
      ended_at: new Date(ended).toISOString(),
      duration_ms: ended - started,
      status: category.expected_status,
      signal: category.expected_signal,
      output_limit_bytes: OUTPUT_LIMIT_BYTES,
      stdout: streamReceipt(stdout),
      stderr: streamReceipt(stderr),
      tap,
      category_evidence: categoryEvidence,
    };
    const prefix = `evidence/${String(index).padStart(2, '0')}-${category.category}`;
    const stdoutPath = `${prefix}.stdout`;
    const stderrPath = `${prefix}.stderr`;
    const receiptPath = `${prefix}.receipt.json`;
    await mkdir(path.dirname(path.join(root, prefix)), { recursive: true });
    await writeFile(path.join(root, stdoutPath), stdout);
    await writeFile(path.join(root, stderrPath), stderr);
    await writeFile(path.join(root, receiptPath), `${JSON.stringify(receipt, null, 2)}\n`);
    entries.push({
      category: category.category,
      stdout_path: stdoutPath,
      stderr_path: stderrPath,
      receipt_path: receiptPath,
    });
    previousEnd = ended;
  }
  return {
    root,
    authority: {
      canonical_root: canonicalRoot,
      copy_root: copyRoot,
      tmpdir: canonicalTmpdir,
      caller_tmpdir_authority: callerTmpdirAuthority,
      captured_executable: capturedExecutable,
      executable: evidenceExecutable,
    },
    request: {
      package_root: root,
      source_tree_seal_path: FIXTURE_SOURCE_SEAL_PATH,
      expected_current_runtime: evidenceRuntime,
      entries,
    },
  };
}

async function writeCliFixtureEvidence() {
  const fixture = await writeFixtureEvidence();
  for (let index = 0; index < fixture.request.entries.length; index += 1) {
    const current = fixture.request.entries[index];
    const fixed = V47_EVIDENCE_PATHS[index];
    for (const key of ['stdout_path', 'stderr_path', 'receipt_path']) {
      const destination = path.join(fixture.root, fixed[key]);
      await mkdir(path.dirname(destination), { recursive: true });
      await rename(path.join(fixture.root, current[key]), destination);
    }
  }
  fixture.request.entries = clone(V47_EVIDENCE_PATHS);
  fixture.request.package_root = fixture.authority.canonical_root;
  const manifestPath = path.join(fixture.authority.canonical_root, CLI_MANIFEST_PATH);
  const pipelineRequestPath = path.join(
    fixture.authority.canonical_root,
    PIPELINE_REQUEST_PATH,
  );
  const outputPath = path.join(fixture.authority.canonical_root, AGGREGATE_OUTPUT_PATH);
  const refresherCopyPath = path.join(fixture.authority.canonical_root, REFRESHER_PATH);
  assert.equal(
    sha256(await readFile(refresherCopyPath)),
    sha256(await readFile(fileURLToPath(REFRESHER_URL))),
  );
  const sourceSealBytes = await readFile(path.join(
    fixture.authority.canonical_root,
    FIXTURE_SOURCE_SEAL_PATH,
  ));
  const pipelineRequest = {
    package_root: fixture.authority.canonical_root,
    source_tree_seal_path: FIXTURE_SOURCE_SEAL_PATH,
    artifact_seal_path: FIXTURE_ARTIFACT_SEAL_PATH,
    request_manifest_path: CLI_MANIFEST_PATH,
    refresher_path: REFRESHER_PATH,
    expected_current_runtime: fixture.request.expected_current_runtime,
    expected_output_path: AGGREGATE_OUTPUT_PATH,
    category_requests: V47_EVIDENCE_CATEGORIES.map((category) => ({
      category: category.category,
      captured_executable: category.requested_runtime === null
        ? fixture.authority.executable
        : fixture.authority.captured_executable,
      requested_runtime: category.requested_runtime ?? fixture.request.expected_current_runtime,
      cwd: category.category === 'pre_aggregate_core_copy'
        ? fixture.authority.copy_root
        : fixture.authority.canonical_root,
      current_cwd: fixture.authority.canonical_root,
      tree_identity: sha256(sourceSealBytes),
      caller_tmpdir_authority: (
        category.category === 'caller_tmpdir_descriptor'
        || category.category === 'residue_check'
      ) ? clone(fixture.authority.caller_tmpdir_authority) : null,
      env: {
        LANG: 'C',
        LC_ALL: 'C',
        TZ: 'UTC',
        ...(
          category.category === 'caller_tmpdir_descriptor'
          || category.category === 'residue_check'
            ? { TMPDIR: fixture.authority.tmpdir }
            : {}
        ),
      },
    })),
  };
  await mkdir(path.dirname(pipelineRequestPath), { recursive: true });
  await writeFile(pipelineRequestPath, `${JSON.stringify(pipelineRequest, null, 2)}\n`);
  const cancellationEntry = fixture.request.entries.find(
    ({ category }) => category === 'cancellation_probe',
  );
  assert.notEqual(cancellationEntry, undefined);
  const cancellationStdoutPath = path.join(
    fixture.authority.canonical_root,
    cancellationEntry.stdout_path,
  );
  const cancellationReceiptPath = path.join(
    fixture.authority.canonical_root,
    cancellationEntry.receipt_path,
  );
  const pipelineCancellation = JSON.parse(await readFile(cancellationStdoutPath));
  for (let index = 0; index < pipelineCancellation.rows.length; index += 1) {
    const runtime = pipelineCancellation.exact_versions[index];
    const legacy = `npx --yes --package node@${runtime} node`;
    const executable = pipelineRequest.category_requests.find(
      ({ category }) => category === `runtime_node_${runtime.replaceAll('.', '_')}`,
    ).captured_executable;
    pipelineCancellation.rows[index] = Object.fromEntries(
      Object.entries(pipelineCancellation.rows[index]).flatMap(([key, value]) => (
        key === 'version_command'
          ? [
              ['executable_authority', cancellationExecutableAuthority(executable)],
              [key, value],
            ]
          : [[key, value]]
      )),
    );
    for (const key of ['version_command', 'tap_command', 'semantic_command']) {
      pipelineCancellation.rows[index][key] = pipelineCancellation.rows[index][key].replace(
        legacy,
        executable,
      );
    }
  }
  const pipelineCancellationBytes = Buffer.from(
    `${JSON.stringify(pipelineCancellation, null, 2)}\n`,
  );
  const pipelineCancellationReceipt = JSON.parse(
    await readFile(cancellationReceiptPath),
  );
  pipelineCancellationReceipt.stdout = streamReceipt(pipelineCancellationBytes);
  pipelineCancellationReceipt.category_evidence = cancellationCategoryEvidence(
    pipelineCancellation,
  );
  pipelineCancellationReceipt.launcher_authority = null;
  await writeFile(cancellationStdoutPath, pipelineCancellationBytes);
  await writeFile(
    cancellationReceiptPath,
    `${JSON.stringify(pipelineCancellationReceipt, null, 2)}\n`,
  );
  const artifactEntry = fixture.request.entries.find(
    ({ category }) => category === 'artifact_seal_verification',
  );
  assert.notEqual(artifactEntry, undefined);
  const exclusions = {
    artifact_seal_path: FIXTURE_ARTIFACT_SEAL_PATH,
    aggregate_output_path: AGGREGATE_OUTPUT_PATH,
    chronological_category: artifactEntry.category,
    chronological_paths: [
      artifactEntry.stdout_path,
      artifactEntry.stderr_path,
      artifactEntry.receipt_path,
    ],
  };
  const manifest = {
    package_root: fixture.authority.canonical_root,
    pipeline_request_path: PIPELINE_REQUEST_PATH,
    source_tree_seal_path: FIXTURE_SOURCE_SEAL_PATH,
    artifact_seal_path: FIXTURE_ARTIFACT_SEAL_PATH,
    refresher_path: REFRESHER_PATH,
    artifact_seal_exclusions: exclusions,
    expected_current_runtime: fixture.request.expected_current_runtime,
    expected_output_path: AGGREGATE_OUTPUT_PATH,
    entries: clone(fixture.request.entries),
  };
  await mkdir(path.dirname(manifestPath), { recursive: true });
  await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

  const sourceSeal = JSON.parse(await readFile(path.join(
    fixture.authority.canonical_root,
    FIXTURE_SOURCE_SEAL_PATH,
  )));
  const closurePaths = [...new Set([
    CLI_MANIFEST_PATH,
    PIPELINE_REQUEST_PATH,
    REFRESHER_PATH,
    FIXTURE_SOURCE_SEAL_PATH,
    ...sourceSeal.files.map(({ path: value }) => value),
    ...fixture.request.entries.flatMap((entry) => (
      entry.category === artifactEntry.category
        ? []
        : [entry.stdout_path, entry.stderr_path, entry.receipt_path]
    )),
  ])].sort();
  const artifactRecords = [];
  for (const relative of closurePaths) {
    const bytes = await readFile(path.join(fixture.authority.canonical_root, relative));
    artifactRecords.push({ path: relative, sha256: sha256(bytes), byte_length: bytes.length });
  }
  const artifactSeal = { files: artifactRecords };
  const artifactBytes = Buffer.from(`${JSON.stringify(artifactSeal, null, 2)}\n`);
  await writeFile(
    path.join(fixture.authority.canonical_root, FIXTURE_ARTIFACT_SEAL_PATH),
    artifactBytes,
  );
  const artifactMtime = (await stat(path.join(
    fixture.authority.canonical_root,
    FIXTURE_ARTIFACT_SEAL_PATH,
  ))).mtimeMs;
  await mutateStructuredEvidence(
    fixture,
    artifactEntry.category,
    (value) => {
      value.evidence = {
        seal_path: FIXTURE_ARTIFACT_SEAL_PATH,
        seal_sha256: sha256(artifactBytes),
        seal_byte_length: artifactBytes.length,
        record_count: artifactRecords.length,
      };
    },
  );
  await waitForObservedTimeAfter(artifactMtime);
  const started = Date.now();
  await waitForObservedTimeAfter(started);
  const ended = Date.now();
  await mutateReceipt(fixture, artifactEntry.category, (value) => {
    value.started_at = new Date(started).toISOString();
    value.ended_at = new Date(ended).toISOString();
    value.duration_ms = ended - started;
  });
  return {
    ...fixture,
    cli: {
      manifest,
      manifest_path: manifestPath,
      pipeline_request_path: pipelineRequestPath,
      output_path: outputPath,
      artifact_closure_paths: closurePaths,
      temp_prefix: `.${path.basename(AGGREGATE_OUTPUT_PATH)}.tmp-`,
    },
  };
}

function runRefresherCli(args) {
  return spawnSync(process.execPath, [fileURLToPath(REFRESHER_URL), ...args], {
    cwd: PACKAGE_ROOT,
    encoding: null,
  });
}

async function assertNoCliTempResidue(fixture) {
  const names = await readdir(path.dirname(fixture.cli.output_path));
  assert.deepEqual(names.filter((name) => name.startsWith(fixture.cli.temp_prefix)), []);
}

async function withCleanupReplacementRace(foreignPath, operation) {
  const originalRenameSync = fs.renameSync;
  const originalUnlinkSync = fs.unlinkSync;
  const race = {
    target_path: null,
    replacement_injected: false,
  };
  const replaceTarget = (candidate) => {
    if (race.replacement_injected || candidate !== race.target_path) return;
    originalUnlinkSync(candidate);
    originalRenameSync(foreignPath, candidate);
    race.replacement_injected = true;
  };
  fs.renameSync = (source, destination) => {
    replaceTarget(source);
    return originalRenameSync(source, destination);
  };
  fs.unlinkSync = (candidate) => {
    replaceTarget(candidate);
    return originalUnlinkSync(candidate);
  };
  syncBuiltinESMExports();
  try {
    return await operation({
      race,
      target(candidate) {
        race.target_path = candidate;
      },
    });
  } finally {
    fs.renameSync = originalRenameSync;
    fs.unlinkSync = originalUnlinkSync;
    syncBuiltinESMExports();
  }
}

async function assertForeignCleanupRecovery(fixture, foreignPath, race) {
  assert.equal(race.replacement_injected, true);
  await assert.rejects(stat(foreignPath), { code: 'ENOENT' });
  assert.equal(await readFile(race.target_path, 'utf8'), 'foreign cleanup inode\n');
  const parent = path.dirname(race.target_path);
  const quarantineNames = (await readdir(parent)).filter((name) => (
    name.includes('.v47-quarantine-')
  ));
  assert.equal(quarantineNames.length, 1);
  const quarantinePath = path.join(parent, quarantineNames[0]);
  assert.equal(await readFile(quarantinePath, 'utf8'), 'foreign cleanup inode\n');
  const originalIdentity = await stat(race.target_path);
  const quarantineIdentity = await stat(quarantinePath);
  assert.equal(quarantineIdentity.dev, originalIdentity.dev);
  assert.equal(quarantineIdentity.ino, originalIdentity.ino);
  assert.equal(
    quarantinePath.startsWith(path.dirname(fixture.cli.output_path)),
    true,
  );
  return quarantinePath;
}

function classifyFormalArtifactPresenceForContract(presence) {
  if (
    !Array.isArray(presence)
    || presence.length !== FORMAL_PATHS.length
    || presence.some((value) => typeof value !== 'boolean')
  ) throw new Error(ERROR);
  const present = presence.filter(Boolean).length;
  if (present === 0) return 'pre_formal';
  if (present === FORMAL_PATHS.length) return 'formal_complete';
  throw new Error(ERROR);
}

function captureFormalArtifactsForContract(root) {
  try {
    if (typeof root !== 'string' || !path.isAbsolute(root)) throw new Error(ERROR);
    const canonicalRoot = realpathSync(root);
    if (canonicalRoot !== root) throw new Error(ERROR);
    const rootIdentity = lstatSync(canonicalRoot, { bigint: true });
    if (!rootIdentity.isDirectory() || rootIdentity.isSymbolicLink()) {
      throw new Error(ERROR);
    }
    const entries = FORMAL_PATHS.map((relative) => {
      const absolute = path.join(canonicalRoot, relative);
      let before;
      try {
        before = lstatSync(absolute, { bigint: true });
      } catch (error) {
        if (error?.code === 'ENOENT') {
          return Object.freeze({ path: relative, present: false });
        }
        throw error;
      }
      if (!before.isFile() || before.isSymbolicLink()) throw new Error(ERROR);
      const bytes = readFileSync(absolute);
      const after = lstatSync(absolute, { bigint: true });
      if (
        !after.isFile()
        || after.isSymbolicLink()
        || before.dev !== after.dev
        || before.ino !== after.ino
        || after.size !== BigInt(bytes.length)
      ) throw new Error(ERROR);
      return Object.freeze({
        path: relative,
        present: true,
        dev: String(after.dev),
        ino: String(after.ino),
        sha256: sha256(bytes),
        byte_length: bytes.length,
        bytes_base64: bytes.toString('base64'),
      });
    });
    return Object.freeze({
      state: classifyFormalArtifactPresenceForContract(
        entries.map(({ present }) => present),
      ),
      entries: Object.freeze(entries),
    });
  } catch (error) {
    if (error?.message === ERROR) throw error;
    throw new Error(ERROR);
  }
}

function assertFormalArtifactsUnchanged(root, baseline) {
  try {
    assert.deepEqual(captureFormalArtifactsForContract(root), baseline);
  } catch (error) {
    if (error?.message === ERROR) throw error;
    throw new Error(ERROR);
  }
}

function parseCanonicalFormalJsonForContract(snapshot, relative) {
  try {
    const entry = snapshot.entries.find(({ path: value }) => value === relative);
    if (!entry?.present || typeof entry.bytes_base64 !== 'string') {
      throw new Error(ERROR);
    }
    const text = Buffer.from(entry.bytes_base64, 'base64').toString('utf8');
    const value = JSON.parse(text);
    if (text !== `${JSON.stringify(value, null, 2)}\n`) throw new Error(ERROR);
    return value;
  } catch (error) {
    if (error?.message === ERROR) throw error;
    throw new Error(ERROR);
  }
}

function verifyFormalArtifactsForContract(root, validator) {
  try {
    const snapshot = captureFormalArtifactsForContract(root);
    if (snapshot.state === 'pre_formal') {
      return Object.freeze({ state: 'pre_formal', validation_receipt: null });
    }
    if (typeof validator?.validateV47AggregateEvidenceForContract !== 'function') {
      throw new Error(ERROR);
    }
    const requestManifest = parseCanonicalFormalJsonForContract(
      snapshot,
      CLI_MANIFEST_PATH,
    );
    const aggregate = parseCanonicalFormalJsonForContract(
      snapshot,
      AGGREGATE_OUTPUT_PATH,
    );
    const canonicalRoot = realpathSync(root);
    if (
      requestManifest?.package_root !== canonicalRoot
      || requestManifest.pipeline_request_path !== PIPELINE_REQUEST_PATH
      || requestManifest.source_tree_seal_path !== FIXTURE_SOURCE_SEAL_PATH
      || requestManifest.artifact_seal_path !== FIXTURE_ARTIFACT_SEAL_PATH
      || requestManifest.expected_output_path !== AGGREGATE_OUTPUT_PATH
    ) throw new Error(ERROR);
    const request = {
      package_root: requestManifest.package_root,
      source_tree_seal_path: requestManifest.source_tree_seal_path,
      expected_current_runtime: requestManifest.expected_current_runtime,
      entries: requestManifest.entries,
    };
    const validationReceipt = validator.validateV47AggregateEvidenceForContract(
      request,
      aggregate,
    );
    assertFormalArtifactsUnchanged(root, snapshot);
    return Object.freeze({
      state: 'formal_complete',
      validation_receipt: validationReceipt,
    });
  } catch (error) {
    if (error?.message === ERROR) throw error;
    throw new Error(ERROR);
  }
}

const FORMAL_BASELINE = captureFormalArtifactsForContract(PACKAGE_ROOT);

function assertDeepFrozen(value, seen = new Set()) {
  if (value === null || typeof value !== 'object' || seen.has(value)) return;
  seen.add(value);
  assert.equal(Object.isFrozen(value), true);
  for (const key of Reflect.ownKeys(value)) {
    const descriptor = Reflect.getOwnPropertyDescriptor(value, key);
    if (descriptor && Object.hasOwn(descriptor, 'value')) {
      assertDeepFrozen(descriptor.value, seen);
    }
  }
}

async function readReceipt(fixture, category) {
  const entry = fixture.request.entries.find(({ category: value }) => value === category);
  const absolute = path.join(fixture.root, entry.receipt_path);
  return {
    entry,
    absolute,
    value: JSON.parse(await readFile(absolute)),
  };
}

async function mutateReceipt(fixture, category, mutate) {
  const receipt = await readReceipt(fixture, category);
  mutate(receipt.value);
  await writeFile(receipt.absolute, `${JSON.stringify(receipt.value, null, 2)}\n`);
}

async function mutateStructuredEvidence(fixture, category, mutate) {
  const receipt = await readReceipt(fixture, category);
  const stdoutAbsolute = path.join(fixture.root, receipt.entry.stdout_path);
  const evidence = JSON.parse(await readFile(stdoutAbsolute));
  mutate(evidence);
  const stdout = Buffer.from(`${JSON.stringify(evidence)}\n`);
  await writeFile(stdoutAbsolute, stdout);
  receipt.value.stdout = streamReceipt(stdout);
  receipt.value.category_evidence = evidence;
  await writeFile(receipt.absolute, `${JSON.stringify(receipt.value, null, 2)}\n`);
}

async function coherentlyResealArtifact(fixture) {
  const artifactPath = path.join(fixture.root, FIXTURE_ARTIFACT_SEAL_PATH);
  const artifact = JSON.parse(await readFile(artifactPath));
  for (const record of artifact.files) {
    const bytes = await readFile(path.join(fixture.root, record.path));
    record.sha256 = sha256(bytes);
    record.byte_length = bytes.length;
  }
  const artifactBytes = Buffer.from(`${JSON.stringify(artifact, null, 2)}\n`);
  await writeFile(artifactPath, artifactBytes);
  const artifactMtime = (await stat(artifactPath)).mtimeMs;
  await mutateStructuredEvidence(
    fixture,
    'artifact_seal_verification',
    (value) => {
      value.evidence.seal_sha256 = sha256(artifactBytes);
      value.evidence.seal_byte_length = artifactBytes.length;
      value.evidence.record_count = artifact.files.length;
    },
  );
  await waitForObservedTimeAfter(artifactMtime);
  const started = Date.now();
  await waitForObservedTimeAfter(started);
  const ended = Date.now();
  await mutateReceipt(fixture, 'artifact_seal_verification', (value) => {
    value.started_at = new Date(started).toISOString();
    value.ended_at = new Date(ended).toISOString();
    value.duration_ms = ended - started;
  });
}

async function rewriteCoordinatedTmpdirAuthority(fixture, mutateAuthority) {
  const pipeline = JSON.parse(await readFile(fixture.cli.pipeline_request_path));
  let mutatedCount = 0;
  for (const categoryRequest of pipeline.category_requests) {
    if (categoryRequest.caller_tmpdir_authority !== null) {
      mutateAuthority(categoryRequest.caller_tmpdir_authority);
      mutatedCount += 1;
    }
  }
  assert.equal(mutatedCount, 2);
  await writeFile(
    fixture.cli.pipeline_request_path,
    `${JSON.stringify(pipeline, null, 2)}\n`,
  );
  await writeFile(
    fixture.cli.manifest_path,
    `${JSON.stringify(fixture.cli.manifest, null, 2)}\n`,
  );
  for (const category of ['caller_tmpdir_descriptor', 'residue_check']) {
    const receipt = await readReceipt(fixture, category);
    await writeFile(receipt.absolute, `${JSON.stringify(receipt.value, null, 2)}\n`);
  }
}

async function claimAggregateFromDeclaredEvidence(fixture, aggregate, sourceSealPath) {
  const claimed = clone(aggregate);
  const sourceSealBytes = await readFile(path.join(fixture.root, sourceSealPath));
  const sourceSeal = JSON.parse(sourceSealBytes);
  claimed.source_tree_seal = {
    path: sourceSealPath,
    sha256: sha256(sourceSealBytes),
    byte_length: sourceSealBytes.length,
    record_count: sourceSeal.files.length,
    records: clone(sourceSeal.files),
  };
  for (let index = 0; index < fixture.request.entries.length; index += 1) {
    const entry = fixture.request.entries[index];
    const stdout = await readFile(path.join(fixture.root, entry.stdout_path));
    const stderr = await readFile(path.join(fixture.root, entry.stderr_path));
    const receiptBytes = await readFile(path.join(fixture.root, entry.receipt_path));
    const receipt = JSON.parse(receiptBytes);
    claimed.evidence[index] = {
      category: entry.category,
      stdout: { path: entry.stdout_path, sha256: sha256(stdout), byte_length: stdout.length },
      stderr: { path: entry.stderr_path, sha256: sha256(stderr), byte_length: stderr.length },
      receipt: {
        path: entry.receipt_path,
        sha256: sha256(receiptBytes),
        byte_length: receiptBytes.length,
      },
      started_at: receipt.started_at,
      ended_at: receipt.ended_at,
    };
    claimed.verification.categories[entry.category] = {
      tap: clone(receipt.tap),
      category_evidence: clone(receipt.category_evidence),
    };
  }
  return claimed;
}

async function installDeclaredCategoryClaim(
  fixture,
  aggregate,
  category,
  stdout,
  { tap, categoryEvidence },
) {
  const receipt = await readReceipt(fixture, category);
  await writeFile(path.join(fixture.root, receipt.entry.stdout_path), stdout);
  receipt.value.stdout = streamReceipt(stdout);
  receipt.value.tap = clone(tap);
  receipt.value.category_evidence = clone(categoryEvidence);
  await writeFile(receipt.absolute, `${JSON.stringify(receipt.value, null, 2)}\n`);
  await coherentlyResealArtifact(fixture);
  return claimAggregateFromDeclaredEvidence(
    fixture,
    aggregate,
    FIXTURE_SOURCE_SEAL_PATH,
  );
}

async function loadRefresher() {
  return import(REFRESHER_URL.href);
}

function replaceExactlyOnce(source, needle, replacement) {
  const first = source.indexOf(needle);
  assert.notEqual(first, -1);
  assert.equal(source.indexOf(needle, first + needle.length), -1);
  return `${source.slice(0, first)}${replacement}${source.slice(first + needle.length)}`;
}

async function loadSyntheticAuthorityRefresherProbe() {
  const probeRoot = await mkdtemp(path.join(os.tmpdir(), 'v47-synthetic-authority-probe-'));
  const probeRefresherPath = path.join(probeRoot, REFRESHER_PATH);
  const collectorPath =
    'test-results/skills/collectors/writing-ai-requirements-v47-evidence-collector.mjs';
  const probeCollectorPath = path.join(probeRoot, collectorPath);
  await mkdir(path.dirname(probeRefresherPath), { recursive: true });
  await mkdir(path.dirname(probeCollectorPath), { recursive: true });
  await cp(path.join(PACKAGE_ROOT, collectorPath), probeCollectorPath);

  let source = await readFile(REFRESHER_URL, 'utf8');
  source = replaceExactlyOnce(
    source,
    `    if (evidenceCurrentExecutable === null) {
      evidenceCurrentExecutable = executable;
    } else if (executable !== evidenceCurrentExecutable) {
      fail();
    }
  }
  if (evidenceCurrentExecutable === null) fail();
  return evidenceCurrentExecutable;`,
    `    if (evidenceCurrentExecutable === null) {
      evidenceCurrentExecutable = executable;
    } else if (executable !== evidenceCurrentExecutable) {
      throw new Error('v47 synthetic split current authority reached');
    }
  }
  if (evidenceCurrentExecutable === null) fail();
  return evidenceCurrentExecutable;`,
  );
  source = replaceExactlyOnce(
    source,
    '  exactJson(receipt.environment, environment.receipt);',
    `  try {
    exactJson(receipt.environment, environment.receipt);
  } catch {
    throw new Error('v47 synthetic executable environment reached');
  }`,
  );
  source = replaceExactlyOnce(
    source,
    `export function refreshV47AggregateFromEvidenceForContract(request) {
  try {
    return deriveAggregate(request);
  } catch {
    fail();
  }
}`,
    `export function refreshV47AggregateFromEvidenceForContract(request) {
  return deriveAggregate(request);
}`,
  );
  await writeFile(probeRefresherPath, source);
  return {
    module: await import(pathToFileURL(probeRefresherPath).href),
    root: probeRoot,
  };
}

async function loadValidator() {
  return import(VALIDATOR_URL.href);
}

function assertRefreshRejects(refresher, request) {
  assert.throws(
    () => refresher.refreshV47AggregateFromEvidenceForContract(request),
    new Error(ERROR),
  );
}

function assertValidationRejects(validator, request, aggregate) {
  assert.throws(
    () => validator.validateV47AggregateEvidenceForContract(request, aggregate),
    new Error(ERROR),
  );
}

test('v47 aggregate evidence contract reserves its nonrecursive final location', () => {
  assert.equal(
    path.basename(fileURLToPath(import.meta.url)),
    'writing-ai-requirements-v47-aggregate-evidence.test.mjs',
  );
});

test('v47 aggregate RED requires the parse-only refresher fixture API', async () => {
  const fixture = await writeFixtureEvidence();
  try {
    const refresher = await import(REFRESHER_URL.href);
    assert.equal(typeof refresher.refreshV47AggregateFromEvidenceForContract, 'function');
    assert.equal(typeof refresher.verifyV47AggregateRefreshRequestForContract, 'function');
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
    assertFormalArtifactsUnchanged(PACKAGE_ROOT, FORMAL_BASELINE);
  }
});

test('v47 aggregate RED requires the independent validator fixture API', async () => {
  const fixture = await writeFixtureEvidence();
  try {
    const validator = await import(VALIDATOR_URL.href);
    assert.equal(typeof validator.validateV47AggregateEvidenceForContract, 'function');
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
    assertFormalArtifactsUnchanged(PACKAGE_ROOT, FORMAL_BASELINE);
  }
});

test('v47 aggregate formal-state gate accepts only absent or independently validated complete closure', async () => {
  const validator = await loadValidator();
  const selfPath = path.relative(PACKAGE_ROOT, fileURLToPath(import.meta.url))
    .split(path.sep)
    .join('/');
  const memoryPath =
    'tests/contracts/writing-ai-requirements-v47-memory-evidence.test.mjs';
  assert.equal(
    selfPath,
    'tests/contracts/writing-ai-requirements-v47-aggregate-evidence.test.mjs',
  );
  assert.deepEqual(
    V47_POST_AGGREGATE_COMPLETE_DESCRIPTORS.map(({ category }) => category),
    [
      'post_aggregate_complete_current',
      'post_aggregate_complete_copy',
      'post_aggregate_complete_targeted',
      'post_aggregate_complete_full',
    ],
  );
  assert.deepEqual(
    V47_POST_AGGREGATE_RUNTIME_DESCRIPTORS.map(({ category }) => category),
    [
      '20_0_0', '20_10_0', '20_20_2', '21_0_0', '21_7_3', '22_0_0',
      '22_23_2', '23_0_0', '23_11_1', '24_0_0', '24_14_1', '25_0_0',
      '25_9_0',
    ].map((version) => `post_aggregate_runtime_node_${version}`),
  );
  const postDescriptors = [
    ...V47_POST_AGGREGATE_COMPLETE_DESCRIPTORS,
    ...V47_POST_AGGREGATE_RUNTIME_DESCRIPTORS,
  ];
  for (const descriptor of postDescriptors) {
    assert.equal(descriptor.argv.filter((value) => value === selfPath).length, 1);
    assert.equal(descriptor.argv.filter((value) => value === memoryPath).length, 1);
    assert.equal(descriptor.argv.some((value) => /[*?]/.test(value)), false);
  }
  assert.deepEqual(
    V47_POST_AGGREGATE_COMPLETE_DESCRIPTORS.slice(0, 2).map(({ argv }) => argv),
    Array(2).fill(['--test', '--test-reporter=tap', memoryPath, selfPath]),
  );
  for (const descriptor of V47_POST_AGGREGATE_COMPLETE_DESCRIPTORS.slice(2)) {
    const sources = descriptor.argv.slice(2);
    assert.deepEqual(sources, [...new Set(sources)].sort());
  }
  assertDeepFrozen(V47_POST_AGGREGATE_COMPLETE_DESCRIPTORS);
  assertDeepFrozen(V47_POST_AGGREGATE_RUNTIME_DESCRIPTORS);
  assert.equal(V47_EVIDENCE_CATEGORIES.length, 34);
  assert.equal(
    classifyFormalArtifactPresenceForContract(Array(5).fill(false)),
    'pre_formal',
  );
  assert.equal(
    classifyFormalArtifactPresenceForContract(Array(5).fill(true)),
    'formal_complete',
  );
  for (let present = 1; present < 5; present += 1) {
    assert.throws(
      () => classifyFormalArtifactPresenceForContract([
        ...Array(present).fill(true),
        ...Array(5 - present).fill(false),
      ]),
      new Error(ERROR),
    );
  }

  assertFormalArtifactsUnchanged(PACKAGE_ROOT, FORMAL_BASELINE);
  const actual = verifyFormalArtifactsForContract(PACKAGE_ROOT, validator);
  assert.equal(actual.state, FORMAL_BASELINE.state);
  if (actual.state === 'pre_formal') {
    assert.equal(actual.validation_receipt, null);
  } else {
    assert.equal(
      actual.validation_receipt.protocol,
      'ai-sdlc-v47-aggregate-validation-receipt-v1',
    );
  }

  const fixture = await writeCliFixtureEvidence();
  let foreignRoot;
  try {
    assert.throws(
      () => captureFormalArtifactsForContract(fixture.authority.canonical_root),
      new Error(ERROR),
    );

    const refresher = await loadRefresher();
    const aggregate = refresher.refreshV47AggregateFromEvidenceForContract(
      fixture.request,
    );
    const aggregateBytes = Buffer.from(`${JSON.stringify(aggregate, null, 2)}\n`);
    await writeFile(fixture.cli.output_path, aggregateBytes);
    const completeBaseline = captureFormalArtifactsForContract(
      fixture.authority.canonical_root,
    );
    assert.equal(completeBaseline.state, 'formal_complete');
    assert.equal(completeBaseline.entries.length, 5);
    assert.equal(completeBaseline.entries.every(({ present }) => present), true);
    const complete = verifyFormalArtifactsForContract(
      fixture.authority.canonical_root,
      validator,
    );
    assert.deepEqual(Reflect.ownKeys(complete), [
      'state',
      'validation_receipt',
    ]);
    assert.equal(complete.state, 'formal_complete');
    assert.equal(
      complete.validation_receipt.aggregate_sha256,
      sha256(aggregateBytes),
    );
    assertFormalArtifactsUnchanged(
      fixture.authority.canonical_root,
      completeBaseline,
    );

    await writeFile(fixture.cli.output_path, Buffer.concat([
      aggregateBytes,
      Buffer.from(' '),
    ]));
    assert.throws(
      () => assertFormalArtifactsUnchanged(
        fixture.authority.canonical_root,
        completeBaseline,
      ),
      new Error(ERROR),
    );
    await writeFile(fixture.cli.output_path, aggregateBytes);
    assertFormalArtifactsUnchanged(
      fixture.authority.canonical_root,
      completeBaseline,
    );

    foreignRoot = await mkdtemp(path.join(os.tmpdir(), 'v47-formal-foreign-'));
    const canonicalForeignRoot = await realpath(foreignRoot);
    const manifestBytes = await readFile(fixture.cli.manifest_path);
    const manifest = JSON.parse(manifestBytes);
    manifest.package_root = canonicalForeignRoot;
    await writeFile(
      fixture.cli.manifest_path,
      `${JSON.stringify(manifest, null, 2)}\n`,
    );
    let validatorCalls = 0;
    assert.throws(
      () => verifyFormalArtifactsForContract(
        fixture.authority.canonical_root,
        {
          validateV47AggregateEvidenceForContract() {
            validatorCalls += 1;
          },
        },
      ),
      new Error(ERROR),
    );
    assert.equal(validatorCalls, 0);
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
    if (foreignRoot) await rm(foreignRoot, { recursive: true, force: true });
    assertFormalArtifactsUnchanged(PACKAGE_ROOT, FORMAL_BASELINE);
  }
});

test('v47 aggregate VALIDATOR independently accepts the refresher derivation and returns a detached frozen receipt', async () => {
  const fixture = await writeCliFixtureEvidence();
  try {
    const refresher = await loadRefresher();
    const validator = await loadValidator();
    const aggregate = refresher.refreshV47AggregateFromEvidenceForContract(fixture.request);
    const receipt = validator.validateV47AggregateEvidenceForContract(
      fixture.request,
      aggregate,
    );
    assert.deepEqual(Reflect.ownKeys(receipt), [
      'protocol',
      'scope',
      'aggregate_sha256',
      'category_count',
      'evidence_count',
    ]);
    assert.deepEqual(receipt, {
      protocol: 'ai-sdlc-v47-aggregate-validation-receipt-v1',
      scope: 'snapshot_scoped_historical_evidence',
      aggregate_sha256: sha256(Buffer.from(`${JSON.stringify(aggregate, null, 2)}\n`)),
      category_count: aggregate.category_order.length,
      evidence_count: aggregate.evidence.length,
    });
    assertDeepFrozen(receipt);
    const snapshot = clone(receipt);
    const detachedAggregate = clone(aggregate);
    detachedAggregate.evidence[0].stdout.byte_length += 1;
    fixture.request.entries[0].category = 'detached-input-mutation';
    assert.deepEqual(receipt, snapshot);
    assertFormalArtifactsUnchanged(PACKAGE_ROOT, FORMAL_BASELINE);
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }
});

test('v47 aggregate VALIDATOR rejects aggregate shape order evidence count and failure mutations', async () => {
  const fixture = await writeCliFixtureEvidence();
  try {
    const refresher = await loadRefresher();
    const validator = await loadValidator();
    const aggregate = refresher.refreshV47AggregateFromEvidenceForContract(fixture.request);
    const mutations = [
      ['top level protocol', (value) => { value.protocol = 'wrong'; }],
      ['nested verification', (value) => {
        value.verification.categories.pre_aggregate_core_current.tap.pass += 1;
      }],
      ['category order', (value) => { value.category_order.reverse(); }],
      ['evidence identity', (value) => {
        value.evidence[0].stdout.sha256 = `sha256:${'0'.repeat(64)}`;
      }],
      ['evidence order', (value) => { value.evidence.reverse(); }],
      ['verification count', (value) => {
        value.verification.categories.pre_aggregate_core_current.tap.tests += 1;
      }],
      ['failure order', (value) => {
        value.verification.categories.pre_aggregate_core_full.tap.failures.reverse();
      }],
      ['extra nested field', (value) => {
        value.verification.categories.pre_aggregate_core_current.extra = true;
      }],
    ];
    for (const [label, mutate] of mutations) {
      const candidate = clone(aggregate);
      mutate(candidate);
      assertValidationRejects(validator, fixture.request, candidate, label);
    }
    assertFormalArtifactsUnchanged(PACKAGE_ROOT, FORMAL_BASELINE);
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }
});

test('v47 aggregate VALIDATOR rejects negative zero in JSON numeric authority', async () => {
  const fixture = await writeCliFixtureEvidence();
  try {
    const refresher = await loadRefresher();
    const validator = await loadValidator();
    const aggregate = clone(
      refresher.refreshV47AggregateFromEvidenceForContract(fixture.request),
    );
    aggregate.evidence[0].stderr.byte_length = -0;
    assert.equal(Object.is(aggregate.evidence[0].stderr.byte_length, -0), true);
    assertValidationRejects(validator, fixture.request, aggregate);
    assertFormalArtifactsUnchanged(PACKAGE_ROOT, FORMAL_BASELINE);
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }
});

test('v47 aggregate VALIDATOR rejects raw and coordinated evidence authority mutations', async () => {
  const fixture = await writeCliFixtureEvidence();
  try {
    const refresher = await loadRefresher();
    const validator = await loadValidator();
    const aggregate = refresher.refreshV47AggregateFromEvidenceForContract(fixture.request);
    const receipt = await readReceipt(fixture, 'pre_aggregate_core_current');
    const stdoutPath = path.join(fixture.root, receipt.entry.stdout_path);
    const sourceSealPath = path.join(fixture.root, FIXTURE_SOURCE_SEAL_PATH);
    const originalStdout = await readFile(stdoutPath);
    const originalReceipt = await readFile(receipt.absolute);
    const originalSeal = await readFile(sourceSealPath);

    await writeFile(stdoutPath, Buffer.concat([originalStdout, Buffer.from('\n')]));
    assertValidationRejects(validator, fixture.request, aggregate);
    await writeFile(stdoutPath, originalStdout);

    await writeFile(receipt.absolute, `${JSON.stringify({
      ...receipt.value,
      status: 1,
    }, null, 2)}\n`);
    assertValidationRejects(validator, fixture.request, aggregate);
    await writeFile(receipt.absolute, originalReceipt);

    await writeFile(sourceSealPath, Buffer.concat([originalSeal, Buffer.from('\n')]));
    assertValidationRejects(validator, fixture.request, aggregate);
    await writeFile(sourceSealPath, originalSeal);

    const coordinatedReceiptMutations = [
      ['command', (value) => value.argv.reverse()],
      ['runtime', (value) => { value.reported_runtime = '0.0.0'; }],
      ['tree', (value) => {
        value.tree_identity = `sha256:${'0'.repeat(64)}`;
        value.tree_authority.pre_tree.tree_identity = value.tree_identity;
        value.tree_authority.post_tree.tree_identity = value.tree_identity;
      }],
      ['freshness', (value) => {
        value.started_at = '2000-01-01T00:00:00.000Z';
        value.ended_at = '2000-01-01T00:00:00.001Z';
        value.duration_ms = 1;
      }],
      ['receipt category', (value) => { value.category = 'runtime_node_20_0_0'; }],
    ];
    for (const [, mutate] of coordinatedReceiptMutations) {
      const candidate = clone(receipt.value);
      mutate(candidate);
      await writeFile(receipt.absolute, `${JSON.stringify(candidate, null, 2)}\n`);
      assertValidationRejects(validator, fixture.request, aggregate);
      await writeFile(receipt.absolute, originalReceipt);
    }

    const coordinatedRequest = clone(fixture.request);
    coordinatedRequest.entries[0].category = coordinatedRequest.entries[1].category;
    const coordinatedAggregate = clone(aggregate);
    coordinatedAggregate.category_order[0] = coordinatedRequest.entries[0].category;
    coordinatedAggregate.evidence[0].category = coordinatedRequest.entries[0].category;
    assertValidationRejects(validator, coordinatedRequest, coordinatedAggregate);
    assertFormalArtifactsUnchanged(PACKAGE_ROOT, FORMAL_BASELINE);
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }
});

test('v47 aggregate VALIDATOR rejects a coordinated alternate source-tree seal authority', async () => {
  const fixture = await writeCliFixtureEvidence();
  try {
    const refresher = await loadRefresher();
    const validator = await loadValidator();
    const before = refresher.refreshV47AggregateFromEvidenceForContract(fixture.request);
    const alternatePath = 'fixture/alternate-source-tree-seal.json';
    const alternateAbsolute = path.join(fixture.root, alternatePath);
    const sourceSealBytes = await readFile(path.join(
      fixture.root,
      FIXTURE_SOURCE_SEAL_PATH,
    ));
    await writeFile(alternateAbsolute, sourceSealBytes);
    await mkdir(path.dirname(path.join(fixture.authority.copy_root, alternatePath)), {
      recursive: true,
    });
    await writeFile(
      path.join(fixture.authority.copy_root, alternatePath),
      sourceSealBytes,
    );
    const oldTime = new Date(Date.now() - 60_000);
    await utimes(alternateAbsolute, oldTime, oldTime);

    for (const { category } of fixture.request.entries) {
      await mutateReceipt(fixture, category, (value) => {
        value.tree_authority.pre_tree.source_tree_seal.path = alternatePath;
        value.tree_authority.post_tree.source_tree_seal.path = alternatePath;
      });
    }
    await mutateStructuredEvidence(
      fixture,
      'source_tree_seal_verification',
      (value) => { value.evidence.seal_path = alternatePath; },
    );
    await coherentlyResealArtifact(fixture);
    const request = clone(fixture.request);
    request.source_tree_seal_path = alternatePath;
    const coordinatedClaim = await claimAggregateFromDeclaredEvidence(
      fixture,
      before,
      alternatePath,
    );
    assert.equal(coordinatedClaim.source_tree_seal.path, alternatePath);
    assertValidationRejects(validator, request, coordinatedClaim);
    assertFormalArtifactsUnchanged(PACKAGE_ROOT, FORMAL_BASELINE);
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }
});

test('v47 aggregate VALIDATOR rejects a coherently resealed artifact closure subset', async () => {
  const fixture = await writeCliFixtureEvidence();
  try {
    const refresher = await loadRefresher();
    const validator = await loadValidator();
    const before = refresher.refreshV47AggregateFromEvidenceForContract(fixture.request);
    const artifactPath = path.join(fixture.root, FIXTURE_ARTIFACT_SEAL_PATH);
    const artifact = JSON.parse(await readFile(artifactPath));
    const originalCount = artifact.files.length;
    artifact.files = artifact.files.filter(({ path: value }) => value !== CLI_MANIFEST_PATH);
    assert.equal(artifact.files.length, originalCount - 1);
    const artifactBytes = Buffer.from(`${JSON.stringify(artifact, null, 2)}\n`);
    await writeFile(artifactPath, artifactBytes);
    const artifactMtime = (await stat(artifactPath)).mtimeMs;
    await mutateStructuredEvidence(
      fixture,
      'artifact_seal_verification',
      (value) => {
        value.evidence.seal_sha256 = sha256(artifactBytes);
        value.evidence.seal_byte_length = artifactBytes.length;
        value.evidence.record_count = artifact.files.length;
      },
    );
    await waitForObservedTimeAfter(artifactMtime);
    const started = Date.now();
    await waitForObservedTimeAfter(started);
    const ended = Date.now();
    await mutateReceipt(fixture, 'artifact_seal_verification', (value) => {
      value.started_at = new Date(started).toISOString();
      value.ended_at = new Date(ended).toISOString();
      value.duration_ms = ended - started;
    });
    const coordinatedClaim = await claimAggregateFromDeclaredEvidence(
      fixture,
      before,
      FIXTURE_SOURCE_SEAL_PATH,
    );
    assertValidationRejects(validator, fixture.request, coordinatedClaim);
    assertFormalArtifactsUnchanged(PACKAGE_ROOT, FORMAL_BASELINE);
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }
});

test('v47 aggregate VALIDATOR rejects coherently resealed manifest and pipeline semantic mutations', async () => {
  const fixture = await writeCliFixtureEvidence();
  try {
    const refresher = await loadRefresher();
    const validator = await loadValidator();
    const before = refresher.refreshV47AggregateFromEvidenceForContract(fixture.request);
    const pipelineBytes = await readFile(fixture.cli.pipeline_request_path);
    const manifestBytes = await readFile(fixture.cli.manifest_path);
    const mutations = [
      async () => {
        const pipeline = JSON.parse(pipelineBytes);
        pipeline.category_requests[0].env.LANG = 'POSIX';
        await writeFile(
          fixture.cli.pipeline_request_path,
          `${JSON.stringify(pipeline, null, 2)}\n`,
        );
      },
      async () => {
        await writeFile(fixture.cli.pipeline_request_path, pipelineBytes);
        const manifest = JSON.parse(manifestBytes);
        manifest.entries[0].stdout_path = manifest.entries[1].stdout_path;
        await writeFile(
          fixture.cli.manifest_path,
          `${JSON.stringify(manifest, null, 2)}\n`,
        );
      },
      async () => {
        await writeFile(fixture.cli.manifest_path, manifestBytes);
        const pipeline = JSON.parse(pipelineBytes);
        pipeline.category_requests[1].captured_executable =
          fixture.authority.captured_executable;
        await writeFile(
          fixture.cli.pipeline_request_path,
          `${JSON.stringify(pipeline, null, 2)}\n`,
        );
      },
    ];
    for (const mutate of mutations) {
      await mutate();
      await coherentlyResealArtifact(fixture);
      const coordinatedClaim = await claimAggregateFromDeclaredEvidence(
        fixture,
        before,
        FIXTURE_SOURCE_SEAL_PATH,
      );
      assertRefreshRejects(refresher, fixture.request);
      assertValidationRejects(validator, fixture.request, coordinatedClaim);
    }
    assertFormalArtifactsUnchanged(PACKAGE_ROOT, FORMAL_BASELINE);
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }
});

test('v47 aggregate refresher and validator reject a coherently resealed forged TMPDIR identity', async () => {
  const fixture = await writeCliFixtureEvidence();
  try {
    const refresher = await loadRefresher();
    const validator = await loadValidator();
    const before = refresher.refreshV47AggregateFromEvidenceForContract(fixture.request);
    const pipeline = JSON.parse(await readFile(fixture.cli.pipeline_request_path));
    const forged = clone(fixture.authority.caller_tmpdir_authority);
    forged.inode = String(BigInt(forged.inode) + 1n);
    let forgedCount = 0;
    for (const categoryRequest of pipeline.category_requests) {
      if (categoryRequest.caller_tmpdir_authority !== null) {
        categoryRequest.caller_tmpdir_authority = clone(forged);
        forgedCount += 1;
      }
    }
    assert.equal(forgedCount, 2);
    await writeFile(
      fixture.cli.pipeline_request_path,
      `${JSON.stringify(pipeline, null, 2)}\n`,
    );
    await writeFile(
      fixture.cli.manifest_path,
      `${JSON.stringify(fixture.cli.manifest, null, 2)}\n`,
    );
    for (const category of ['caller_tmpdir_descriptor', 'residue_check']) {
      const receipt = await readReceipt(fixture, category);
      await writeFile(receipt.absolute, `${JSON.stringify(receipt.value, null, 2)}\n`);
    }
    await coherentlyResealArtifact(fixture);
    const coordinatedClaim = await claimAggregateFromDeclaredEvidence(
      fixture,
      before,
      FIXTURE_SOURCE_SEAL_PATH,
    );
    assertRefreshRejects(refresher, fixture.request);
    assertValidationRejects(validator, fixture.request, coordinatedClaim);
    assertFormalArtifactsUnchanged(PACKAGE_ROOT, FORMAL_BASELINE);
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }
});

test('v47 aggregate refresher and validator reject a coherently resealed nonempty TMPDIR claim', async () => {
  const fixture = await writeCliFixtureEvidence();
  try {
    const refresher = await loadRefresher();
    const validator = await loadValidator();
    const before = refresher.refreshV47AggregateFromEvidenceForContract(fixture.request);
    const foreignEntry = path.join(fixture.authority.tmpdir, 'foreign-entry.txt');
    await writeFile(foreignEntry, 'foreign entry must be preserved\n');
    await rewriteCoordinatedTmpdirAuthority(
      fixture,
      (authority) => { authority.empty = false; },
    );
    await coherentlyResealArtifact(fixture);
    const coordinatedClaim = await claimAggregateFromDeclaredEvidence(
      fixture,
      before,
      FIXTURE_SOURCE_SEAL_PATH,
    );
    assertRefreshRejects(refresher, fixture.request);
    assertValidationRejects(validator, fixture.request, coordinatedClaim);
    assert.equal(await readFile(foreignEntry, 'utf8'), 'foreign entry must be preserved\n');
    assertFormalArtifactsUnchanged(PACKAGE_ROOT, FORMAL_BASELINE);
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }
});

test('v47 aggregate validator and refresher reject a coherently resealed 0755 TMPDIR claim', async () => {
  const fixture = await writeCliFixtureEvidence();
  try {
    const refresher = await loadRefresher();
    const validator = await loadValidator();
    const before = refresher.refreshV47AggregateFromEvidenceForContract(fixture.request);
    await chmod(fixture.authority.tmpdir, 0o755);
    await rewriteCoordinatedTmpdirAuthority(
      fixture,
      (authority) => { authority.mode = '0755'; },
    );
    await mutateStructuredEvidence(
      fixture,
      'caller_tmpdir_descriptor',
      (value) => { value.evidence.actual_mode = '0755'; },
    );
    await coherentlyResealArtifact(fixture);
    const coordinatedClaim = await claimAggregateFromDeclaredEvidence(
      fixture,
      before,
      FIXTURE_SOURCE_SEAL_PATH,
    );
    assertValidationRejects(validator, fixture.request, coordinatedClaim);
    assertRefreshRejects(refresher, fixture.request);
    assert.equal((await stat(fixture.authority.tmpdir)).mode & 0o777, 0o755);
    assertFormalArtifactsUnchanged(PACKAGE_ROOT, FORMAL_BASELINE);
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }
});

test('v47 aggregate VALIDATOR accepts only the new aggregate for a genuine jointly content-bound TAP change', async () => {
  const fixture = await writeCliFixtureEvidence();
  try {
    const refresher = await loadRefresher();
    const validator = await loadValidator();
    const before = refresher.refreshV47AggregateFromEvidenceForContract(fixture.request);
    const receipt = await readReceipt(fixture, 'pre_aggregate_core_current');
    const stdout = tapBytes({ pass: 2 });
    await writeFile(path.join(fixture.root, receipt.entry.stdout_path), stdout);
    receipt.value.stdout = streamReceipt(stdout);
    receipt.value.tap = parsedTap({ pass: 2 });
    await writeFile(receipt.absolute, `${JSON.stringify(receipt.value, null, 2)}\n`);
    await coherentlyResealArtifact(fixture);
    const after = refresher.refreshV47AggregateFromEvidenceForContract(fixture.request);
    assert.notDeepEqual(after, before);
    assertValidationRejects(validator, fixture.request, before);
    assert.doesNotThrow(() => (
      validator.validateV47AggregateEvidenceForContract(fixture.request, after)
    ));
    assertFormalArtifactsUnchanged(PACKAGE_ROOT, FORMAL_BASELINE);
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }
});

test('v47 aggregate VALIDATOR directly accepts valid nested TAP and opaque YAML diagnostics', async () => {
  const fixture = await writeCliFixtureEvidence();
  try {
    const refresher = await loadRefresher();
    const validator = await loadValidator();
    const before = refresher.refreshV47AggregateFromEvidenceForContract(fixture.request);
    const candidates = [
      [nestedTapBytes(), {
        tests: 2,
        suites: 0,
        pass: 2,
        fail: 0,
        cancelled: 0,
        skipped: 0,
        todo: 0,
        failures: [],
      }],
      [yamlDiagnosticTapBytes({
        afterResult: [
          '  ---',
          '  message: |-',
          '    TAP version 13',
          '    not ok 99 - opaque text',
          '    # tests 9007199254740993',
          '  ...',
        ],
      }), parsedTap()],
    ];
    for (const [stdout, tap] of candidates) {
      const claim = await installDeclaredCategoryClaim(
        fixture,
        before,
        'pre_aggregate_core_current',
        stdout,
        { tap, categoryEvidence: null },
      );
      assert.doesNotThrow(() => (
        validator.validateV47AggregateEvidenceForContract(fixture.request, claim)
      ));
    }
    assertFormalArtifactsUnchanged(PACKAGE_ROOT, FORMAL_BASELINE);
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }
});

test('v47 aggregate VALIDATOR directly rejects coordinated nested fence numeric phase tab and positive-TAP declarations', async () => {
  const fixture = await writeCliFixtureEvidence();
  try {
    const refresher = await loadRefresher();
    const validator = await loadValidator();
    const before = refresher.refreshV47AggregateFromEvidenceForContract(fixture.request);
    const phaseCases = new Map(tapPhasePollutionCases());
    const candidates = [
      ['nested ambiguity', nestedScopeTapBytes([
        '    # Subtest: duplicate one',
        '    ok 1 - duplicate one',
        '    # Subtest: duplicate two',
        '    ok 1 - duplicate two',
        '    1..2',
      ], 3), { ...parsedTap({ pass: 3 }) }],
      ['invalid YAML fence', yamlDiagnosticTapBytes({
        afterResult: ['  ---', '  message: unclosed'],
      }), parsedTap()],
      ...[
        'unsafe suites silently rounds',
        'noncanonical duration',
        'late version after body',
        'tab-separated result pollution in body',
      ].map((label) => [label, phaseCases.get(label).stdout, phaseCases.get(label).tap]),
      ['positive category semantic failure', semanticTapBytes({
        results: [
          { ok: true, name: 'declared pass' },
          { ok: false, name: 'declared ordinary failure' },
        ],
        pass: 1,
        fail: 1,
      }), parsedTap({ pass: 1, failures: ['declared ordinary failure'] })],
    ];
    for (const [label, stdout, tap] of candidates) {
      const claim = await installDeclaredCategoryClaim(
        fixture,
        before,
        'pre_aggregate_core_current',
        stdout,
        { tap, categoryEvidence: null },
      );
      assertValidationRejects(validator, fixture.request, claim, label);
    }
    assertFormalArtifactsUnchanged(PACKAGE_ROOT, FORMAL_BASELINE);
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }
});

test('v47 aggregate refresher and validator reject coordinated cancellation type record and command forgeries', async () => {
  const fixture = await writeCliFixtureEvidence();
  try {
    const refresher = await loadRefresher();
    const validator = await loadValidator();
    const before = refresher.refreshV47AggregateFromEvidenceForContract(fixture.request);
    const receipt = await readReceipt(fixture, 'cancellation_probe');
    assert.equal(receipt.value.launcher_authority, null);
    const originalEvidence = JSON.parse(await readFile(path.join(
      fixture.root,
      receipt.entry.stdout_path,
    )));
    const mutations = [
      ['coherent failure type', (value) => {
        const retained = new Set(value.cancellation_failure_types);
        value.cancellation_failure_types = ['fabricatedCancellation'];
        for (const row of value.rows) {
          const rowTypes = [];
          for (const record of row.semantic_records) {
            if (
              !record.skip
              && !record.todo
              && record.type === 'test:fail'
              && retained.has(record.failure_type)
            ) {
              record.failure_type = 'fabricatedCancellation';
              rowTypes.push(record.failure_type);
            }
          }
          row.cancellation_failure_types = rowTypes;
        }
      }],
      ['coherent semantic record', (value) => {
        const row = value.rows[0];
        const record = row.semantic_records[0];
        record.type = 'test:fail';
        record.failure_type = 'ordinaryFailure';
        record.error_code = 'ERR_TEST_FAILURE';
        record.error_name = 'Error';
        row.semantic_summary.pass -= 1;
        row.semantic_summary.fail += 1;
        row.runner_summary.pass -= 1;
        row.runner_summary.fail += 1;
      }],
      ['forged commands', (value) => {
        value.rows[0].version_command += ' --fabricated';
        value.rows[0].tap_command += ' --fabricated';
        value.rows[0].semantic_command += ' --fabricated';
      }],
      ['forged executable authority', (value) => {
        value.rows[0].executable_authority.sha256 = `sha256:${'0'.repeat(64)}`;
      }],
    ];
    for (const [label, mutate] of mutations) {
      const evidence = clone(originalEvidence);
      mutate(evidence);
      const stdout = Buffer.from(`${JSON.stringify(evidence, null, 2)}\n`);
      const claim = await installDeclaredCategoryClaim(
        fixture,
        before,
        'cancellation_probe',
        stdout,
        { tap: null, categoryEvidence: cancellationCategoryEvidence(evidence) },
      );
      assertValidationRejects(validator, fixture.request, claim, label);
    }

    const pipeline = JSON.parse(await readFile(fixture.cli.pipeline_request_path));
    const runtimeRequests = pipeline.category_requests.filter(({ category }) => (
      category.startsWith('runtime_node_')
    ));
    const pipelineBound = clone(originalEvidence);
    for (let index = 0; index < pipelineBound.rows.length; index += 1) {
      const runtime = pipelineBound.exact_versions[index];
      const legacy = `npx --yes --package node@${runtime} node`;
      const executable = runtimeRequests[index].captured_executable;
      for (const key of ['version_command', 'tap_command', 'semantic_command']) {
        pipelineBound.rows[index][key] = pipelineBound.rows[index][key].replace(
          legacy,
          executable,
        );
      }
    }
    const pipelineBytes = Buffer.from(`${JSON.stringify(pipelineBound, null, 2)}\n`);
    const pipelineClaim = await installDeclaredCategoryClaim(
      fixture,
      before,
      'cancellation_probe',
      pipelineBytes,
      { tap: null, categoryEvidence: cancellationCategoryEvidence(pipelineBound) },
    );
    assert.deepEqual(
      refresher.refreshV47AggregateFromEvidenceForContract(fixture.request),
      pipelineClaim,
    );
    assert.doesNotThrow(() => validator.validateV47AggregateEvidenceForContract(
      fixture.request,
      pipelineClaim,
    ));

    const legacyBypass = clone(pipelineBound);
    for (let index = 0; index < legacyBypass.rows.length; index += 1) {
      const runtime = legacyBypass.exact_versions[index];
      const executable = runtimeRequests[index].captured_executable;
      const legacy = `npx --yes --package node@${runtime} node`;
      for (const key of ['version_command', 'tap_command', 'semantic_command']) {
        legacyBypass.rows[index][key] = legacyBypass.rows[index][key].replace(
          executable,
          legacy,
        );
      }
    }
    const legacyBytes = Buffer.from(`${JSON.stringify(legacyBypass, null, 2)}\n`);
    const legacyClaim = await installDeclaredCategoryClaim(
      fixture,
      pipelineClaim,
      'cancellation_probe',
      legacyBytes,
      { tap: null, categoryEvidence: cancellationCategoryEvidence(legacyBypass) },
    );
    assertRefreshRejects(refresher, fixture.request);
    assertValidationRejects(validator, fixture.request, legacyClaim);

    const failedPipeline = JSON.parse(await readFile(path.join(
      PACKAGE_ROOT,
      'test-results/skills/receipts/'
        + 'writing-ai-requirements-v47-failed-pathless-cancellation-pipeline-request.json',
    )));
    const foreignRuntime = failedPipeline.category_requests.find(
      ({ category }) => category === 'runtime_node_20_10_0',
    ).captured_executable;
    assert.notEqual(foreignRuntime, runtimeRequests[0].captured_executable);
    const rebound = clone(pipelineBound);
    const expectedRuntime = runtimeRequests[0].captured_executable;
    for (const key of ['version_command', 'tap_command', 'semantic_command']) {
      rebound.rows[0][key] = rebound.rows[0][key].replace(
        expectedRuntime,
        foreignRuntime,
      );
    }
    const reboundBytes = Buffer.from(`${JSON.stringify(rebound, null, 2)}\n`);
    const reboundClaim = await installDeclaredCategoryClaim(
      fixture,
      pipelineClaim,
      'cancellation_probe',
      reboundBytes,
      { tap: null, categoryEvidence: cancellationCategoryEvidence(rebound) },
    );
    assertRefreshRejects(refresher, fixture.request);
    assertValidationRejects(validator, fixture.request, reboundClaim);
    const restoredClaim = await installDeclaredCategoryClaim(
      fixture,
      pipelineClaim,
      'cancellation_probe',
      pipelineBytes,
      { tap: null, categoryEvidence: cancellationCategoryEvidence(pipelineBound) },
    );
    const aggregate = refresher.refreshV47AggregateFromEvidenceForContract(
      fixture.request,
    );
    assert.deepEqual(aggregate, restoredClaim);
    assert.doesNotThrow(() => validator.validateV47AggregateEvidenceForContract(
      fixture.request,
      aggregate,
    ));
    const executable = fixture.authority.captured_executable;
    const preserved = `${executable}.original`;
    const originalBytes = await readFile(executable);
    const foreignBytes = Buffer.from('#!/bin/sh\nexit 73\n');
    await rename(executable, preserved);
    await writeFile(executable, foreignBytes, { mode: 0o755 });
    await chmod(executable, 0o755);
    assertRefreshRejects(refresher, fixture.request);
    assertValidationRejects(validator, fixture.request, aggregate);
    assert.deepEqual(await readFile(executable), foreignBytes);
    assert.deepEqual(await readFile(preserved), originalBytes);
    const preservedForeign = `${executable}.foreign`;
    await rename(executable, preservedForeign);
    await rename(preserved, executable);
    const mutatedBytes = Buffer.from(originalBytes);
    mutatedBytes[0] ^= 0x01;
    await writeFile(executable, mutatedBytes, { mode: 0o755 });
    await chmod(executable, 0o755);
    assertRefreshRejects(refresher, fixture.request);
    assertValidationRejects(validator, fixture.request, aggregate);
    assert.deepEqual(await readFile(executable), mutatedBytes);
    assert.deepEqual(await readFile(preservedForeign), foreignBytes);
    assertFormalArtifactsUnchanged(PACKAGE_ROOT, FORMAL_BASELINE);
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }
});

test('v47 aggregate VALIDATOR rejects coordinated cancellation event name metadata and order forgeries', async () => {
  const fixture = await writeCliFixtureEvidence();
  try {
    const refresher = await loadRefresher();
    const validator = await loadValidator();
    const before = refresher.refreshV47AggregateFromEvidenceForContract(fixture.request);
    const receipt = await readReceipt(fixture, 'cancellation_probe');
    const originalEvidence = JSON.parse(await readFile(path.join(
      fixture.root,
      receipt.entry.stdout_path,
    )));
    const mutations = [
      (value) => {
        for (const row of value.rows) {
          row.semantic_records.forEach((record, index) => {
            record.name = `forged event ${index + 1}`;
          });
        }
      },
      (value) => {
        for (const row of value.rows) {
          const record = row.semantic_records[0];
          record.type = 'test:fail';
          record.failure_type = 'ordinaryFailure';
          record.error_code = 'ERR_TEST_FAILURE';
          record.error_name = 'Error';
          row.semantic_summary.pass -= 1;
          row.semantic_summary.fail += 1;
          row.runner_summary.pass -= 1;
          row.runner_summary.fail += 1;
        }
      },
      (value) => {
        const cancellationTypes = new Set(value.cancellation_failure_types);
        for (const row of value.rows) {
          row.semantic_records.reverse();
          row.cancellation_failure_types = row.semantic_records
            .filter((record) => (
              !record.skip
              && !record.todo
              && record.type === 'test:fail'
              && cancellationTypes.has(record.failure_type)
            ))
            .map(({ failure_type: failureType }) => failureType);
        }
      },
    ];
    for (const mutate of mutations) {
      const evidence = clone(originalEvidence);
      mutate(evidence);
      const stdout = Buffer.from(`${JSON.stringify(evidence, null, 2)}\n`);
      const claim = await installDeclaredCategoryClaim(
        fixture,
        before,
        'cancellation_probe',
        stdout,
        { tap: null, categoryEvidence: cancellationCategoryEvidence(evidence) },
      );
      assertValidationRejects(validator, fixture.request, claim);
    }
    assertFormalArtifactsUnchanged(PACKAGE_ROOT, FORMAL_BASELINE);
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }
});

test('v47 aggregate VALIDATOR rejects Proxy and accessor graphs without observing traps', async () => {
  const fixture = await writeCliFixtureEvidence();
  try {
    const refresher = await loadRefresher();
    const validator = await loadValidator();
    const aggregate = refresher.refreshV47AggregateFromEvidenceForContract(fixture.request);
    const calls = { getPrototypeOf: 0, ownKeys: 0, getOwnPropertyDescriptor: 0, get: 0 };
    const handler = Object.fromEntries(Object.keys(calls).map((trap) => [trap, (...args) => {
      calls[trap] += 1;
      return Reflect[trap](...args);
    }]));
    assertValidationRejects(validator, new Proxy(clone(fixture.request), handler), aggregate);
    assertValidationRejects(validator, fixture.request, new Proxy(clone(aggregate), handler));
    const nested = clone(aggregate);
    nested.evidence = new Proxy(nested.evidence, handler);
    assertValidationRejects(validator, fixture.request, nested);
    let getterCalls = 0;
    const accessor = clone(aggregate);
    Object.defineProperty(accessor, 'protocol', {
      enumerable: true,
      configurable: true,
      get() {
        getterCalls += 1;
        return aggregate.protocol;
      },
    });
    assertValidationRejects(validator, fixture.request, accessor);
    assert.deepEqual(calls, {
      getPrototypeOf: 0,
      ownKeys: 0,
      getOwnPropertyDescriptor: 0,
      get: 0,
    });
    assert.equal(getterCalls, 0);
    assertFormalArtifactsUnchanged(PACKAGE_ROOT, FORMAL_BASELINE);
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }
});

test('v47 aggregate VALIDATOR rejects a root inode replacement before reading replacement bytes', async () => {
  const fixture = await writeCliFixtureEvidence();
  const raceRoot = await mkdtemp(path.join(os.tmpdir(), 'v47-validator-root-race-'));
  const replacement = path.join(raceRoot, 'replacement');
  const backup = path.join(raceRoot, 'original');
  const retired = path.join(raceRoot, 'retired-replacement');
  const originalLstatSync = fs.lstatSync;
  const originalReadFileSync = fs.readFileSync;
  const originalRenameSync = fs.renameSync;
  let swapped = false;
  let replacementBytesRead = false;
  try {
    const refresher = await loadRefresher();
    const validator = await loadValidator();
    const aggregate = refresher.refreshV47AggregateFromEvidenceForContract(fixture.request);
    await cp(fixture.root, replacement, {
      recursive: true,
      preserveTimestamps: true,
      verbatimSymlinks: true,
    });
    fs.lstatSync = (candidate, ...args) => {
      const observed = originalLstatSync(candidate, ...args);
      if (!swapped && candidate === fixture.authority.canonical_root) {
        originalRenameSync(fixture.root, backup);
        originalRenameSync(replacement, fixture.root);
        swapped = true;
      }
      return observed;
    };
    fs.readFileSync = (...args) => {
      if (swapped) replacementBytesRead = true;
      return originalReadFileSync(...args);
    };
    syncBuiltinESMExports();
    let rejected = false;
    try {
      validator.validateV47AggregateEvidenceForContract(fixture.request, aggregate);
    } catch (error) {
      assert.deepEqual(error, new Error(ERROR));
      rejected = true;
    }
    assert.deepEqual(
      { swapped, replacementBytesRead, rejected },
      { swapped: true, replacementBytesRead: false, rejected: true },
    );
  } finally {
    fs.lstatSync = originalLstatSync;
    fs.readFileSync = originalReadFileSync;
    syncBuiltinESMExports();
    if (swapped) {
      originalRenameSync(fixture.root, retired);
      originalRenameSync(backup, fixture.root);
    }
    await rm(fixture.root, { recursive: true, force: true });
    await rm(raceRoot, { recursive: true, force: true });
    assertFormalArtifactsUnchanged(PACKAGE_ROOT, FORMAL_BASELINE);
  }
});

test('v47 aggregate REFRESHER derives a frozen aggregate from all exact ordered categories', async () => {
  const fixture = await writeFixtureEvidence();
  try {
    const refresher = await loadRefresher();
    const aggregate = refresher.refreshV47AggregateFromEvidenceForContract(fixture.request);
    assert.equal(V47_EVIDENCE_CATEGORIES.length, 34);
    assert.equal(aggregate.protocol, 'ai-sdlc-v47-derived-aggregate-v1');
    assert.equal(aggregate.scope, 'snapshot_scoped_historical_evidence');
    assert.equal(aggregate.verification.scope, SCOPE);
    assert.deepEqual(
      aggregate.category_order,
      V47_EVIDENCE_CATEGORIES.map(({ category }) => category),
    );
    assert.equal(aggregate.evidence.length, 34);
    assert.deepEqual(aggregate.verification.categories.pre_aggregate_core_current.tap, parsedTap());
    assert.deepEqual(
      aggregate.verification.categories.pre_aggregate_core_full.tap.failures,
      FULL_FAILURES,
    );
    assert.equal(
      aggregate.verification.categories.cancellation_probe.category_evidence.rows.length,
      13,
    );
    assertDeepFrozen(aggregate);
    assertFormalArtifactsUnchanged(PACKAGE_ROOT, FORMAL_BASELINE);
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }
});

test('v47 aggregate REFRESHER derives synthetic current authority from unique null-runtime receipts', async () => {
  const fixture = await writeFixtureEvidence();
  try {
    const refresher = await loadRefresher();
    const nullRuntimeCategories = V47_EVIDENCE_CATEGORIES.filter(
      ({ requested_runtime: runtime }) => runtime === null,
    );
    const capturedExecutables = new Set();
    for (const { category } of nullRuntimeCategories) {
      const receipt = await readReceipt(fixture, category);
      capturedExecutables.add(receipt.value.captured_executable);
    }
    assert.deepEqual([...capturedExecutables], [fixture.authority.executable]);
    const aggregate = refresher.refreshV47AggregateFromEvidenceForContract(fixture.request);
    assert.equal(aggregate.evidence.length, V47_EVIDENCE_CATEGORIES.length);
    assertFormalArtifactsUnchanged(PACKAGE_ROOT, FORMAL_BASELINE);
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }
});

test('v47 aggregate REFRESHER rejects split and forged synthetic current receipt authorities', async () => {
  const nullRuntimeCategories = V47_EVIDENCE_CATEGORIES.filter(
    ({ requested_runtime: runtime }) => runtime === null,
  );
  assert.equal(nullRuntimeCategories.length > 1, true);
  const probe = await loadSyntheticAuthorityRefresherProbe();
  try {
    const split = await writeFixtureEvidence();
    try {
      const refresher = await loadRefresher();
      assert.notEqual(split.authority.captured_executable, split.authority.executable);
      await mutateReceipt(split, nullRuntimeCategories[1].category, (value) => {
        value.captured_executable = split.authority.captured_executable;
      });
      await coherentlyResealArtifact(split);
      assertRefreshRejects(refresher, split.request);
      assert.throws(
        () => probe.module.refreshV47AggregateFromEvidenceForContract(split.request),
        { message: 'v47 synthetic split current authority reached' },
      );
      assertFormalArtifactsUnchanged(PACKAGE_ROOT, FORMAL_BASELINE);
    } finally {
      await rm(split.root, { recursive: true, force: true });
    }

    const forged = await writeFixtureEvidence();
    try {
      const refresher = await loadRefresher();
      assert.notEqual(forged.authority.captured_executable, forged.authority.executable);
      for (const { category } of nullRuntimeCategories) {
        await mutateReceipt(forged, category, (value) => {
          value.captured_executable = forged.authority.captured_executable;
        });
      }
      await coherentlyResealArtifact(forged);
      assertRefreshRejects(refresher, forged.request);
      assert.throws(
        () => probe.module.refreshV47AggregateFromEvidenceForContract(forged.request),
        { message: 'v47 synthetic executable environment reached' },
      );
      assertFormalArtifactsUnchanged(PACKAGE_ROOT, FORMAL_BASELINE);
    } finally {
      await rm(forged.root, { recursive: true, force: true });
    }
  } finally {
    await rm(probe.root, { recursive: true, force: true });
    assertFormalArtifactsUnchanged(PACKAGE_ROOT, FORMAL_BASELINE);
  }
});

test('v47 aggregate REFRESHER rejects category membership order duplicate and hostile request graphs', async () => {
  const fixture = await writeFixtureEvidence();
  try {
    const refresher = await loadRefresher();
    const entries = fixture.request.entries;
    const requests = [
      { ...fixture.request, entries: entries.slice(1) },
      { ...fixture.request, entries: [...entries, { ...entries[0], category: 'extra' }] },
      { ...fixture.request, entries: [entries[0], ...entries] },
      { ...fixture.request, entries: [entries[1], entries[0], ...entries.slice(2)] },
      {
        ...fixture.request,
        entries: [{ ...entries[0], category: 'wrong-category' }, ...entries.slice(1)],
      },
    ];
    for (const request of requests) assertRefreshRejects(refresher, request);

    const calls = { getPrototypeOf: 0, ownKeys: 0, getOwnPropertyDescriptor: 0, get: 0 };
    const handler = Object.fromEntries(Object.keys(calls).map((trap) => [trap, (...args) => {
      calls[trap] += 1;
      return Reflect[trap](...args);
    }]));
    assertRefreshRejects(refresher, new Proxy(clone(fixture.request), handler));
    const nested = clone(fixture.request);
    nested.entries = new Proxy(nested.entries, handler);
    assertRefreshRejects(refresher, nested);
    let getterCalls = 0;
    const accessor = clone(fixture.request);
    Object.defineProperty(accessor.entries[0], 'category', {
      enumerable: true,
      configurable: true,
      get() {
        getterCalls += 1;
        return V47_EVIDENCE_CATEGORIES[0].category;
      },
    });
    assertRefreshRejects(refresher, accessor);
    assert.deepEqual(calls, {
      getPrototypeOf: 0,
      ownKeys: 0,
      getOwnPropertyDescriptor: 0,
      get: 0,
    });
    assert.equal(getterCalls, 0);
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }
});

test('v47 aggregate REFRESHER rejects stale and contradictory receipt metadata', async () => {
  const mutations = [
    ['category', (value) => { value.category = 'wrong'; }],
    ['argv', (value) => value.argv.reverse()],
    ['runtime', (value) => { value.reported_runtime = '0.0.0'; }],
    ['cwd', (value) => { value.canonical_cwd = '/wrong'; }],
    ['tree', (value) => { value.tree_identity = `sha256:${'0'.repeat(64)}`; }],
    ['pre post', (value) => { value.tree_authority.post_tree.source_tree_seal.records[0].byte_length += 1; }],
    ['agreement', (value) => { value.tree_authority.agreement = false; }],
    ['stale', (value) => {
      value.started_at = '2000-01-01T00:00:00.000Z';
      value.ended_at = '2000-01-01T00:00:00.010Z';
      value.duration_ms = 10;
    }],
    ['status', (value) => { value.status = 1; }],
    ['signal', (value) => { value.signal = 'SIGTERM'; }],
    ['environment', (value) => { value.environment.byte_length += 1; }],
    ['missing', (value) => { delete value.ended_at; }],
    ['extra', (value) => { value.extra = true; }],
  ];
  for (const [, mutate] of mutations) {
    const fixture = await writeFixtureEvidence();
    try {
      const refresher = await loadRefresher();
      await mutateReceipt(fixture, 'pre_aggregate_core_current', mutate);
      assertRefreshRejects(refresher, fixture.request);
    } finally {
      await rm(fixture.root, { recursive: true, force: true });
    }
  }
});

test('v47 aggregate REFRESHER rejects transcript hash length TAP count and failure contradictions', async () => {
  const mutations = [
    async (fixture) => {
      const { entry } = await readReceipt(fixture, 'pre_aggregate_core_current');
      await writeFile(path.join(fixture.root, entry.stdout_path), tapBytes({ pass: 2 }));
    },
    async (fixture) => mutateReceipt(
      fixture,
      'pre_aggregate_core_current',
      (value) => { value.stdout.sha256 = `sha256:${'0'.repeat(64)}`; },
    ),
    async (fixture) => mutateReceipt(
      fixture,
      'pre_aggregate_core_current',
      (value) => { value.stdout.byte_length += 1; },
    ),
    async (fixture) => mutateReceipt(
      fixture,
      'pre_aggregate_core_current',
      (value) => { value.tap.pass += 1; },
    ),
    async (fixture) => mutateReceipt(
      fixture,
      'pre_aggregate_core_full',
      (value) => value.tap.failures.reverse(),
    ),
    async (fixture) => mutateReceipt(
      fixture,
      'cancellation_probe',
      (value) => { value.category_evidence.rows[0].counts.cancelled = 1; },
    ),
  ];
  for (const mutate of mutations) {
    const fixture = await writeFixtureEvidence();
    try {
      const refresher = await loadRefresher();
      await mutate(fixture);
      assertRefreshRejects(refresher, fixture.request);
    } finally {
      await rm(fixture.root, { recursive: true, force: true });
    }
  }
});

test('v47 aggregate REFRESHER independently reconstructs cancellation semantics from sealed sources', async () => {
  const fixture = await writeFixtureEvidence();
  try {
    const refresher = await loadRefresher();
    const receipt = await readReceipt(fixture, 'cancellation_probe');
    const stdoutAbsolute = path.join(fixture.root, receipt.entry.stdout_path);
    const originalEvidence = JSON.parse(await readFile(stdoutAbsolute));
    const originalReceipt = clone(receipt.value);
    const mutations = [
      ['root evidence version', (value) => { delete value.evidence_version; }],
      ['root status', (value) => { value.status = 'fabricated-green'; }],
      ['root key order', (value) => {
        const evidenceVersion = value.evidence_version;
        delete value.evidence_version;
        value.evidence_version = evidenceVersion;
      }],
      ['reporter path', (value) => { value.reporter.path = 'fixture/frozen-input.txt'; }],
      ['reporter hash', (value) => { value.reporter.sha256 = `sha256:${'0'.repeat(64)}`; }],
      ['reporter length', (value) => { value.reporter.byte_length += 1; }],
      ['reporter data URL hash', (value) => {
        value.reporter.data_url_sha256 = `sha256:${'0'.repeat(64)}`;
      }],
      ['reporter data URL length', (value) => { value.reporter.data_url_byte_length += 1; }],
      ['fixture path', (value) => { value.fixture.path = 'fixture/frozen-input.txt'; }],
      ['fixture hash', (value) => { value.fixture.sha256 = `sha256:${'0'.repeat(64)}`; }],
      ['fixture length', (value) => { value.fixture.byte_length += 1; }],
      ['root failure types', (value) => { value.cancellation_failure_types = ['fabricated']; }],
      ['coherent forged failure types', (value) => {
        const retainedTypes = new Set(value.cancellation_failure_types);
        value.cancellation_failure_types = ['fabricatedCancellation'];
        for (const row of value.rows) {
          const rowTypes = [];
          for (const record of row.semantic_records) {
            if (
              !record.skip
              && !record.todo
              && record.type === 'test:fail'
              && retainedTypes.has(record.failure_type)
            ) {
              record.failure_type = 'fabricatedCancellation';
              rowTypes.push(record.failure_type);
            }
          }
          row.cancellation_failure_types = rowTypes;
        }
      }],
      ['row extra key', (value) => { value.rows[0].extra = true; }],
      ['row key order', (value) => {
        const command = value.rows[0].version_command;
        delete value.rows[0].version_command;
        value.rows[0].version_command = command;
      }],
      ['version command', (value) => { value.rows[0].version_command += ' --fabricated'; }],
      ['TAP command', (value) => { value.rows[0].tap_command += ' --fabricated'; }],
      ['semantic command', (value) => { value.rows[0].semantic_command += ' --fabricated'; }],
      ['row failure types', (value) => {
        value.rows[0].cancellation_failure_types = ['fabricated'];
      }],
      ['semantic record schema', (value) => { value.rows[0].semantic_records[0].extra = true; }],
      ['coherent semantic record', (value) => {
        const row = value.rows[0];
        const record = row.semantic_records[0];
        record.type = 'test:fail';
        record.failure_type = 'ordinaryFailure';
        record.error_code = 'ERR_TEST_FAILURE';
        record.error_name = 'Error';
        row.semantic_summary.pass -= 1;
        row.semantic_summary.fail += 1;
        row.runner_summary.pass -= 1;
        row.runner_summary.fail += 1;
      }],
    ];
    const accepted = [];
    for (const [label, mutate] of mutations) {
      const evidence = clone(originalEvidence);
      mutate(evidence);
      const stdout = Buffer.from(`${JSON.stringify(evidence, null, 2)}\n`);
      const candidateReceipt = clone(originalReceipt);
      candidateReceipt.stdout = streamReceipt(stdout);
      candidateReceipt.category_evidence = cancellationCategoryEvidence(evidence);
      await writeFile(stdoutAbsolute, stdout);
      await writeFile(receipt.absolute, `${JSON.stringify(candidateReceipt, null, 2)}\n`);
      try {
        const aggregate = refresher.refreshV47AggregateFromEvidenceForContract(fixture.request);
        assert.deepEqual(
          aggregate.verification.categories.cancellation_probe.category_evidence,
          candidateReceipt.category_evidence,
        );
        accepted.push(label);
      } catch (error) {
        assert.deepEqual(error, new Error(ERROR));
      }
    }
    assert.deepEqual(accepted, []);
    assertFormalArtifactsUnchanged(PACKAGE_ROOT, FORMAL_BASELINE);
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }
});

test('v47 aggregate REFRESHER accepts nested node:test TAP outside the top-level plan', async () => {
  const fixture = await writeFixtureEvidence();
  try {
    const refresher = await loadRefresher();
    const receipt = await readReceipt(fixture, 'pre_aggregate_core_current');
    const stdout = nestedTapBytes();
    const tap = {
      tests: 2,
      suites: 0,
      pass: 2,
      fail: 0,
      cancelled: 0,
      skipped: 0,
      todo: 0,
      failures: [],
    };
    await writeFile(path.join(fixture.root, receipt.entry.stdout_path), stdout);
    receipt.value.stdout = streamReceipt(stdout);
    receipt.value.tap = tap;
    await writeFile(receipt.absolute, `${JSON.stringify(receipt.value, null, 2)}\n`);
    const aggregate = refresher.refreshV47AggregateFromEvidenceForContract(fixture.request);
    assert.deepEqual(
      aggregate.verification.categories.pre_aggregate_core_current.tap,
      tap,
    );
    assertFormalArtifactsUnchanged(PACKAGE_ROOT, FORMAL_BASELINE);
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }
});

test('v47 aggregate REFRESHER rejects ambiguous nested TAP scope structures', async () => {
  const fixture = await writeFixtureEvidence();
  try {
    const refresher = await loadRefresher();
    const receipt = await readReceipt(fixture, 'pre_aggregate_core_current');
    const candidates = [
      ['duplicate number', nestedScopeTapBytes([
        '    # Subtest: fixture child one',
        '    ok 1 - fixture child one',
        '    # Subtest: fixture child duplicate',
        '    ok 1 - fixture child duplicate',
        '    1..2',
      ], 3), 3],
      ['numbering gap', nestedScopeTapBytes([
        '    # Subtest: fixture child one',
        '    ok 1 - fixture child one',
        '    # Subtest: fixture child three',
        '    ok 3 - fixture child three',
        '    1..2',
      ], 3), 3],
      ['missing nested plan', nestedScopeTapBytes([
        '    # Subtest: fixture child',
        '    ok 1 - fixture child',
      ], 2), 2],
      ['mismatched nested plan', nestedScopeTapBytes([
        '    # Subtest: fixture child',
        '    ok 1 - fixture child',
        '    1..2',
      ], 2), 2],
      ['duplicate nested plan', nestedScopeTapBytes([
        '    # Subtest: fixture child',
        '    ok 1 - fixture child',
        '    1..1',
        '    1..1',
      ], 2), 2],
      ['orphan depth jump', nestedScopeTapBytes([
        '        # Subtest: fixture orphan',
        '        ok 1 - fixture orphan',
        '        1..1',
      ], 2), 2],
      ['non-four-space structural indent', nestedScopeTapBytes([
        '  # Subtest: fixture invalid indent',
        '  ok 1 - fixture invalid indent',
        '  1..1',
      ], 1), 1],
    ];
    const accepted = [];
    for (const [label, stdout, tests] of candidates) {
      const tap = {
        tests,
        suites: 0,
        pass: tests,
        fail: 0,
        cancelled: 0,
        skipped: 0,
        todo: 0,
        failures: [],
      };
      const candidateReceipt = clone(receipt.value);
      candidateReceipt.stdout = streamReceipt(stdout);
      candidateReceipt.tap = tap;
      await writeFile(path.join(fixture.root, receipt.entry.stdout_path), stdout);
      await writeFile(receipt.absolute, `${JSON.stringify(candidateReceipt, null, 2)}\n`);
      try {
        const aggregate = refresher.refreshV47AggregateFromEvidenceForContract(fixture.request);
        assert.deepEqual(
          aggregate.verification.categories.pre_aggregate_core_current.tap,
          tap,
        );
        accepted.push(label);
      } catch (error) {
        assert.deepEqual(error, new Error(ERROR));
      }
    }
    assert.deepEqual(accepted, []);
    assertFormalArtifactsUnchanged(PACKAGE_ROOT, FORMAL_BASELINE);
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }
});

test('v47 aggregate REFRESHER accepts fenced YAML diagnostics as opaque content', async () => {
  const fixture = await writeFixtureEvidence();
  try {
    const refresher = await loadRefresher();
    const receipt = await readReceipt(fixture, 'pre_aggregate_core_current');
    const stdout = yamlDiagnosticTapBytes({
      afterResult: [
        '  ---',
        '  duration_ms: 1',
        '  type: test',
        '  error: |-',
        '    not ok 99 - text',
        '    # Subtest: text',
        '    1..1',
        '    TAP version 13',
        '    # tests 9007199254740993',
        '    # duration_ms 9007199254740993',
        '  stack: |-',
        '    not ok 99 - stack text',
        '    # Subtest: stack text',
        '    1..1',
        '  ...',
      ],
    });
    const tap = parsedTap({ pass: 1 });
    receipt.value.stdout = streamReceipt(stdout);
    receipt.value.tap = tap;
    await writeFile(path.join(fixture.root, receipt.entry.stdout_path), stdout);
    await writeFile(receipt.absolute, `${JSON.stringify(receipt.value, null, 2)}\n`);
    const aggregate = refresher.refreshV47AggregateFromEvidenceForContract(fixture.request);
    assert.deepEqual(
      aggregate.verification.categories.pre_aggregate_core_current.tap,
      tap,
    );
    assertFormalArtifactsUnchanged(PACKAGE_ROOT, FORMAL_BASELINE);
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }
});

test('v47 aggregate REFRESHER rejects unsafe numeric and phase pollution', async () => {
  const fixture = await writeFixtureEvidence();
  try {
    const refresher = await loadRefresher();
    const receipt = await readReceipt(fixture, 'pre_aggregate_core_current');
    const unsafe = '9007199254740993';
    assert.equal(Number(unsafe), 9007199254740992);
    assert.notEqual(String(Number(unsafe)), unsafe);
    const accepted = [];
    for (const [label, candidate] of tapPhasePollutionCases()) {
      const candidateReceipt = clone(receipt.value);
      candidateReceipt.stdout = streamReceipt(candidate.stdout);
      candidateReceipt.tap = clone(candidate.tap);
      await writeFile(
        path.join(fixture.root, receipt.entry.stdout_path),
        candidate.stdout,
      );
      await writeFile(
        receipt.absolute,
        `${JSON.stringify(candidateReceipt, null, 2)}\n`,
      );
      try {
        const aggregate = refresher.refreshV47AggregateFromEvidenceForContract(
          fixture.request,
        );
        assert.deepEqual(
          aggregate.verification.categories.pre_aggregate_core_current.tap,
          candidate.tap,
        );
        accepted.push(label);
      } catch (error) {
        assert.deepEqual(error, new Error(ERROR));
      }
    }
    assert.deepEqual(accepted, []);
    assertFormalArtifactsUnchanged(PACKAGE_ROOT, FORMAL_BASELINE);
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }
});

test('v47 aggregate REFRESHER rejects invalid YAML diagnostic fences', async () => {
  const fixture = await writeFixtureEvidence();
  try {
    const refresher = await loadRefresher();
    const receipt = await readReceipt(fixture, 'pre_aggregate_core_current');
    const candidates = [
      ['unclosed fence', yamlDiagnosticTapBytes({
        afterResult: ['  ---', '  message: unclosed'],
      })],
      ['wrong fence indent', yamlDiagnosticTapBytes({
        afterResult: ['   ---', '   message: wrong indent', '   ...'],
      })],
      ['fence without preceding result', yamlDiagnosticTapBytes({
        beforeResult: ['  ---', '  message: orphan', '  ...'],
      })],
    ];
    const tap = parsedTap({ pass: 1 });
    const accepted = [];
    for (const [label, stdout] of candidates) {
      const candidateReceipt = clone(receipt.value);
      candidateReceipt.stdout = streamReceipt(stdout);
      candidateReceipt.tap = tap;
      await writeFile(path.join(fixture.root, receipt.entry.stdout_path), stdout);
      await writeFile(receipt.absolute, `${JSON.stringify(candidateReceipt, null, 2)}\n`);
      try {
        const aggregate = refresher.refreshV47AggregateFromEvidenceForContract(fixture.request);
        assert.deepEqual(
          aggregate.verification.categories.pre_aggregate_core_current.tap,
          tap,
        );
        accepted.push(label);
      } catch (error) {
        assert.deepEqual(error, new Error(ERROR));
      }
    }
    assert.deepEqual(accepted, []);
    assertFormalArtifactsUnchanged(PACKAGE_ROOT, FORMAL_BASELINE);
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }
});

test('v47 aggregate REFRESHER positive TAP categories fail closed on non-passing semantic summaries', async () => {
  const fixture = await writeFixtureEvidence();
  try {
    const refresher = await loadRefresher();
    const ordinary = [
      {
        label: 'coherent not-ok',
        results: [{ ok: false, name: 'coherent ordinary failure' }],
        counts: { pass: 0, fail: 1 },
        failures: ['coherent ordinary failure'],
      },
      {
        label: 'all cancelled',
        results: [{ ok: true, name: 'ordinary cancelled' }],
        counts: { pass: 0, fail: 0, cancelled: 1 },
        failures: [],
      },
      {
        label: 'all skipped',
        results: [{ ok: true, name: 'ordinary skipped' }],
        counts: { pass: 0, fail: 0, skipped: 1 },
        failures: [],
      },
      {
        label: 'all todo',
        results: [{ ok: true, name: 'ordinary todo' }],
        counts: { pass: 0, fail: 0, todo: 1 },
        failures: [],
      },
      {
        label: 'zero tests',
        results: [],
        counts: { pass: 0, fail: 0 },
        failures: [],
      },
    ];
    const fullResults = [
      ...FULL_FAILURES.map((name) => ({ ok: false, name })),
      { ok: true, name: 'full cancelled' },
      { ok: true, name: 'full skipped' },
      { ok: true, name: 'full todo' },
    ];
    const candidates = [
      ...ordinary.map((candidate) => ({
        ...candidate,
        category: 'pre_aggregate_core_current',
      })),
      {
        label: 'full dispositions',
        category: 'pre_aggregate_core_full',
        results: fullResults,
        counts: { pass: 0, fail: 5, cancelled: 1, skipped: 1, todo: 1 },
        failures: [...FULL_FAILURES],
      },
    ];
    const accepted = [];
    for (const candidate of candidates) {
      const receipt = await readReceipt(fixture, candidate.category);
      const originalStdout = await readFile(path.join(fixture.root, receipt.entry.stdout_path));
      const originalReceipt = clone(receipt.value);
      const counts = {
        cancelled: 0,
        skipped: 0,
        todo: 0,
        ...candidate.counts,
      };
      const stdout = semanticTapBytes({ results: candidate.results, ...counts });
      const tap = {
        tests: candidate.results.length,
        suites: 0,
        pass: counts.pass,
        fail: counts.fail,
        cancelled: counts.cancelled,
        skipped: counts.skipped,
        todo: counts.todo,
        failures: candidate.failures,
      };
      await writeFile(path.join(fixture.root, receipt.entry.stdout_path), stdout);
      receipt.value.stdout = streamReceipt(stdout);
      receipt.value.tap = tap;
      await writeFile(receipt.absolute, `${JSON.stringify(receipt.value, null, 2)}\n`);
      try {
        const aggregate = refresher.refreshV47AggregateFromEvidenceForContract(fixture.request);
        assert.deepEqual(
          aggregate.verification.categories[candidate.category].tap,
          tap,
        );
        accepted.push(candidate.label);
      } catch (error) {
        assert.deepEqual(error, new Error(ERROR));
      } finally {
        await writeFile(path.join(fixture.root, receipt.entry.stdout_path), originalStdout);
        await writeFile(receipt.absolute, `${JSON.stringify(originalReceipt, null, 2)}\n`);
      }
    }
    assert.deepEqual(accepted, []);
    assertFormalArtifactsUnchanged(PACKAGE_ROOT, FORMAL_BASELINE);
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }
});

test('v47 aggregate REFRESHER changes derivation only for a coherent content-bound TAP change', async () => {
  const fixture = await writeFixtureEvidence();
  try {
    const refresher = await loadRefresher();
    const before = refresher.refreshV47AggregateFromEvidenceForContract(fixture.request);
    const receipt = await readReceipt(fixture, 'pre_aggregate_core_current');
    const stdout = tapBytes({ pass: 2 });
    await writeFile(path.join(fixture.root, receipt.entry.stdout_path), stdout);
    receipt.value.stdout = streamReceipt(stdout);
    receipt.value.tap = parsedTap({ pass: 2 });
    await writeFile(receipt.absolute, `${JSON.stringify(receipt.value, null, 2)}\n`);
    const after = refresher.refreshV47AggregateFromEvidenceForContract(fixture.request);
    assert.notEqual(sha256(JSON.stringify(before)), sha256(JSON.stringify(after)));
    assert.deepEqual(
      after.verification.categories.pre_aggregate_core_current.tap,
      parsedTap({ pass: 2 }),
    );
    assertFormalArtifactsUnchanged(PACKAGE_ROOT, FORMAL_BASELINE);
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }
});

test('v47 aggregate REFRESHER validates production-shaped copy owned executable TMPDIR and structured probes', async () => {
  const fixture = await writeFixtureEvidence();
  try {
    const refresher = await loadRefresher();
    const aggregate = refresher.refreshV47AggregateFromEvidenceForContract(fixture.request);
    assert.notEqual(fixture.authority.copy_root, fixture.authority.canonical_root);
    assert.notEqual(fixture.authority.tmpdir, fixture.authority.canonical_root);
    assert.notEqual(fixture.authority.captured_executable, fixture.authority.executable);
    assert.equal(
      await realpath(fixture.authority.captured_executable),
      fixture.authority.captured_executable,
    );
    const capturedIdentity = lstatSync(fixture.authority.captured_executable);
    assert.equal(capturedIdentity.isFile(), true);
    assert.equal(capturedIdentity.isSymbolicLink(), false);
    assert.notEqual(capturedIdentity.mode & 0o111, 0);
    const runtimeReceipt = await readReceipt(fixture, 'runtime_node_20_0_0');
    assert.equal(
      runtimeReceipt.value.captured_executable,
      fixture.authority.captured_executable,
    );
    assert.equal(
      runtimeReceipt.value.executable_authority.resolved_path,
      fixture.authority.captured_executable,
    );
    assert.equal(
      runtimeReceipt.value.executable_authority.before_version.canonical_path,
      fixture.authority.captured_executable,
    );
    assert.deepEqual(
      aggregate.verification.categories.source_tree_seal_verification.category_evidence.evidence,
      {
        seal_path: FIXTURE_SOURCE_SEAL_PATH,
        seal_sha256: aggregate.source_tree_seal.sha256,
        seal_byte_length: aggregate.source_tree_seal.byte_length,
        record_count: aggregate.source_tree_seal.record_count,
      },
    );
    assert.equal(
      aggregate.verification.categories.caller_tmpdir_descriptor
        .category_evidence.evidence.canonical_path,
      fixture.authority.tmpdir,
    );
    assert.deepEqual(
      aggregate.verification.categories.residue_check.category_evidence.evidence.matching_paths,
      [],
    );
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }

  const receiptMutations = [
    (value, fixtureValue) => {
      value.canonical_cwd = fixtureValue.authority.canonical_root;
      value.tree_authority.pre_tree.canonical_cwd = fixtureValue.authority.canonical_root;
      value.tree_authority.post_tree.canonical_cwd = fixtureValue.authority.canonical_root;
    },
    (value, fixtureValue) => {
      value.tree_authority.pre_tree.current_canonical_cwd = fixtureValue.authority.copy_root;
      value.tree_authority.post_tree.current_canonical_cwd = fixtureValue.authority.copy_root;
    },
    (value) => {
      value.tree_authority.pre_tree.copied_root_distinct = false;
      value.tree_authority.post_tree.copied_root_distinct = false;
    },
    (value) => {
      value.tree_authority.pre_tree.copy_mtimes_refreshed = false;
      value.tree_authority.post_tree.copy_mtimes_refreshed = false;
    },
  ];
  for (const mutate of receiptMutations) {
    const mutated = await writeFixtureEvidence();
    try {
      const refresher = await loadRefresher();
      await mutateReceipt(
        mutated,
        'pre_aggregate_core_copy',
        (value) => mutate(value, mutated),
      );
      assertRefreshRejects(refresher, mutated.request);
    } finally {
      await rm(mutated.root, { recursive: true, force: true });
    }
  }

  const evidenceMutations = [
    ['predecessor_seal_verification', (value) => { value.evidence.seal_byte_length += 1; }],
    ['source_tree_seal_verification', (value) => {
      value.evidence.seal_sha256 = `sha256:${'0'.repeat(64)}`;
    }],
    ['artifact_seal_verification', (value) => { value.evidence.seal_path = ''; }],
    ['caller_tmpdir_descriptor', (value, fixtureValue) => {
      value.evidence.declared = fixtureValue.authority.canonical_root;
      value.evidence.canonical_path = fixtureValue.authority.canonical_root;
    }],
    ['residue_check', (value) => { value.evidence.matching_paths.push('ai-sdlc-v47-replay-hostile'); }],
  ];
  for (const [category, mutate] of evidenceMutations) {
    const mutated = await writeFixtureEvidence();
    try {
      const refresher = await loadRefresher();
      await mutateStructuredEvidence(
        mutated,
        category,
        (value) => mutate(value, mutated),
      );
      assertRefreshRejects(refresher, mutated.request);
    } finally {
      await rm(mutated.root, { recursive: true, force: true });
    }
  }
});

test('v47 aggregate SPEC derives the exact self-excluded historical shape', async () => {
  const fixture = await writeFixtureEvidence();
  try {
    const refresher = await loadRefresher();
    const aggregate = refresher.refreshV47AggregateFromEvidenceForContract(fixture.request);
    assert.deepEqual(Reflect.ownKeys(aggregate), [
      'protocol',
      'scope',
      'self_excluded',
      'future_append_only_paths_not_claimed',
      'source_tree_seal',
      'category_order',
      'evidence',
      'verification',
    ]);
    assert.equal(aggregate.scope, 'snapshot_scoped_historical_evidence');
    assert.equal(aggregate.self_excluded, true);
    assert.equal(aggregate.future_append_only_paths_not_claimed, true);
    assert.deepEqual(Reflect.ownKeys(aggregate.verification), ['scope', 'categories']);
    assert.equal(aggregate.verification.scope, SCOPE);
    assert.deepEqual(
      Reflect.ownKeys(aggregate.verification.categories),
      V47_EVIDENCE_CATEGORIES.map(({ category }) => category),
    );
    assertDeepFrozen(aggregate);
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }
});

test('v47 aggregate SPEC guarded CLI validates closure and publishes atomically without overwrite', async () => {
  const success = await writeCliFixtureEvidence();
  try {
    const artifactSeal = JSON.parse(await readFile(path.join(
      success.authority.canonical_root,
      FIXTURE_ARTIFACT_SEAL_PATH,
    )));
    assert.deepEqual(
      artifactSeal.files.map(({ path: value }) => value),
      success.cli.artifact_closure_paths,
    );
    assert.equal(success.cli.manifest.pipeline_request_path, PIPELINE_REQUEST_PATH);
    assert.equal(success.cli.artifact_closure_paths.includes(PIPELINE_REQUEST_PATH), true);
    const result = runRefresherCli([
      '--request',
      success.cli.manifest_path,
      '--output',
      success.cli.output_path,
    ]);
    assert.equal(result.error, undefined);
    assert.equal(result.status, 0);
    assert.equal(result.signal, null);
    assert.equal(result.stderr.length, 0);
    const stdout = result.stdout.toString('utf8');
    const writeReceipt = JSON.parse(stdout);
    assert.equal(stdout, `${JSON.stringify(writeReceipt)}\n`);
    assert.deepEqual(Reflect.ownKeys(writeReceipt), [
      'protocol',
      'output_path',
      'sha256',
      'byte_length',
    ]);
    assert.equal(writeReceipt.protocol, WRITE_RECEIPT_PROTOCOL);
    assert.equal(writeReceipt.output_path, AGGREGATE_OUTPUT_PATH);
    const output = await readFile(success.cli.output_path);
    const aggregate = JSON.parse(output);
    assert.equal(output.toString('utf8'), `${JSON.stringify(aggregate, null, 2)}\n`);
    assert.equal(writeReceipt.sha256, sha256(output));
    assert.equal(writeReceipt.byte_length, output.length);
    assert.equal(aggregate.scope, 'snapshot_scoped_historical_evidence');
    assert.equal((await stat(success.cli.output_path)).mode & 0o777, 0o600);
    await assertNoCliTempResidue(success);
  } finally {
    await rm(success.root, { recursive: true, force: true });
  }

  const failureCases = [
    {
      name: 'no args',
      args: () => [],
    },
    {
      name: 'wrong args',
      args: (fixture) => [
        '--request', fixture.cli.manifest_path,
        '--output', fixture.cli.output_path,
        '--unexpected',
      ],
    },
    {
      name: 'manifest mutation',
      prepare: async (fixture) => {
        await writeFile(
          fixture.cli.manifest_path,
          `${JSON.stringify({ ...fixture.cli.manifest, extra: true }, null, 2)}\n`,
        );
      },
    },
    {
      name: 'wrong output path',
      args: (fixture) => [
        '--request', fixture.cli.manifest_path,
        '--output', path.join(fixture.root, 'fixture/wrong-output.json'),
      ],
    },
    {
      name: 'outside output path',
      args: (fixture) => [
        '--request', fixture.cli.manifest_path,
        '--output', `${fixture.root}-outside.json`,
      ],
      verify: async (fixture) => {
        await assert.rejects(stat(`${fixture.root}-outside.json`), { code: 'ENOENT' });
      },
    },
    {
      name: 'output symlink',
      prepare: async (fixture) => {
        const target = path.join(fixture.root, 'fixture/symlink-target.json');
        await writeFile(target, 'sentinel\n');
        await symlink(target, fixture.cli.output_path);
        fixture.cli.sentinel_path = target;
      },
      verify: async (fixture) => {
        assert.equal(await readFile(fixture.cli.sentinel_path, 'utf8'), 'sentinel\n');
      },
    },
    {
      name: 'existing output',
      prepare: async (fixture) => {
        await writeFile(fixture.cli.output_path, 'existing\n');
      },
      verify: async (fixture) => {
        assert.equal(await readFile(fixture.cli.output_path, 'utf8'), 'existing\n');
      },
    },
    {
      name: 'refresher closure mutation',
      prepare: async (fixture) => {
        await writeFile(
          path.join(fixture.root, REFRESHER_PATH),
          `${await readFile(path.join(fixture.root, REFRESHER_PATH), 'utf8')}\n`,
        );
      },
    },
    {
      name: 'pipeline request closure mutation',
      prepare: async (fixture) => {
        await writeFile(
          fixture.cli.pipeline_request_path,
          `${await readFile(fixture.cli.pipeline_request_path, 'utf8')}\n`,
        );
      },
    },
    {
      name: 'coherent invalid pipeline request semantics',
      prepare: async (fixture) => {
        const request = JSON.parse(await readFile(fixture.cli.pipeline_request_path));
        request.category_requests[1].category = request.category_requests[0].category;
        await writeFile(
          fixture.cli.pipeline_request_path,
          `${JSON.stringify(request, null, 2)}\n`,
        );
        await coherentlyResealArtifact(fixture);
      },
    },
    {
      name: 'coherent invalid executable authority semantics',
      prepare: async (fixture) => {
        await mutateReceipt(fixture, 'runtime_node_20_0_0', (value) => {
          value.executable_authority.resolver_argv[3] = 'node@20.10.0';
        });
        await coherentlyResealArtifact(fixture);
      },
    },
    {
      name: 'coherent evidence closure mutation',
      prepare: async (fixture) => {
        const receipt = await readReceipt(fixture, 'pre_aggregate_core_current');
        const stdout = tapBytes({ pass: 2 });
        await writeFile(path.join(fixture.root, receipt.entry.stdout_path), stdout);
        receipt.value.stdout = streamReceipt(stdout);
        receipt.value.tap = parsedTap({ pass: 2 });
        await writeFile(receipt.absolute, `${JSON.stringify(receipt.value, null, 2)}\n`);
      },
    },
    {
      name: 'artifact closure extra record',
      prepare: async (fixture) => {
        const extraPath = 'fixture/unrequested-artifact-input.txt';
        const extra = Buffer.from('extra\n');
        await writeFile(path.join(fixture.root, extraPath), extra);
        const artifactPath = path.join(fixture.root, FIXTURE_ARTIFACT_SEAL_PATH);
        const artifact = JSON.parse(await readFile(artifactPath));
        artifact.files.push({
          path: extraPath,
          sha256: sha256(extra),
          byte_length: extra.length,
        });
        artifact.files.sort((left, right) => left.path.localeCompare(right.path));
        const artifactBytes = Buffer.from(`${JSON.stringify(artifact, null, 2)}\n`);
        await writeFile(artifactPath, artifactBytes);
        await mutateStructuredEvidence(
          fixture,
          'artifact_seal_verification',
          (value) => {
            value.evidence.seal_sha256 = sha256(artifactBytes);
            value.evidence.seal_byte_length = artifactBytes.length;
            value.evidence.record_count = artifact.files.length;
          },
        );
      },
    },
  ];
  for (const failureCase of failureCases) {
    const fixture = await writeCliFixtureEvidence();
    try {
      await failureCase.prepare?.(fixture);
      const args = failureCase.args?.(fixture) ?? [
        '--request', fixture.cli.manifest_path,
        '--output', fixture.cli.output_path,
      ];
      const result = runRefresherCli(args);
      assert.equal(result.error, undefined, failureCase.name);
      assert.equal(result.status, 1, failureCase.name);
      assert.equal(result.signal, null, failureCase.name);
      assert.equal(result.stdout.length, 0, failureCase.name);
      assert.equal(result.stderr.toString('utf8'), `${ERROR}\n`, failureCase.name);
      await failureCase.verify?.(fixture);
      await assertNoCliTempResidue(fixture);
    } finally {
      await rm(fixture.root, { recursive: true, force: true });
      if (failureCase.name === 'outside output path') {
        await rm(`${fixture.root}-outside.json`, { force: true });
      }
    }
  }

  const publishFailure = await writeCliFixtureEvidence();
  try {
    const refresher = await loadRefresher();
    const stdout = [];
    const stderr = [];
    const status = refresher.runV47AggregateRefreshCliForContract(
      [
        '--request', publishFailure.cli.manifest_path,
        '--output', publishFailure.cli.output_path,
      ],
      {
        publish(tempPath, outputPath) {
          linkSync(tempPath, outputPath);
          throw new Error('injected publish failure');
        },
        stdout(bytes) {
          stdout.push(Buffer.from(bytes));
        },
        stderr(bytes) {
          stderr.push(Buffer.from(bytes));
        },
      },
    );
    assert.equal(status, 1);
    assert.equal(Buffer.concat(stdout).length, 0);
    assert.equal(Buffer.concat(stderr).toString('utf8'), `${ERROR}\n`);
    await assert.rejects(stat(publishFailure.cli.output_path), { code: 'ENOENT' });
    await assertNoCliTempResidue(publishFailure);
  } finally {
    await rm(publishFailure.root, { recursive: true, force: true });
  }

  const wrongInode = await writeCliFixtureEvidence();
  try {
    const refresher = await loadRefresher();
    const unrelated = path.join(wrongInode.root, 'fixture/unrelated-output.txt');
    await writeFile(unrelated, 'unrelated\n');
    const stdout = [];
    const stderr = [];
    const status = refresher.runV47AggregateRefreshCliForContract(
      [
        '--request', wrongInode.cli.manifest_path,
        '--output', wrongInode.cli.output_path,
      ],
      {
        publish(_tempPath, outputPath) {
          linkSync(unrelated, outputPath);
        },
        stdout(bytes) {
          stdout.push(Buffer.from(bytes));
        },
        stderr(bytes) {
          stderr.push(Buffer.from(bytes));
        },
      },
    );
    assert.equal(status, 1);
    assert.equal(Buffer.concat(stdout).length, 0);
    assert.equal(Buffer.concat(stderr).toString('utf8'), `${ERROR}\n`);
    assert.equal(await readFile(wrongInode.cli.output_path, 'utf8'), 'unrelated\n');
    assert.equal(await readFile(unrelated, 'utf8'), 'unrelated\n');
    await assertNoCliTempResidue(wrongInode);
  } finally {
    await rm(wrongInode.root, { recursive: true, force: true });
  }
});

test('v47 aggregate cleanup preserves a foreign output replacement during rollback', async () => {
  const fixture = await writeCliFixtureEvidence();
  try {
    const refresher = await loadRefresher();
    const foreignPath = path.join(fixture.root, 'fixture/foreign-output-race.txt');
    await writeFile(foreignPath, 'foreign cleanup inode\n');
    const stdout = [];
    const stderr = [];
    const observed = await withCleanupReplacementRace(
      foreignPath,
      async ({ race, target }) => {
        const status = refresher.runV47AggregateRefreshCliForContract(
          [
            '--request', fixture.cli.manifest_path,
            '--output', fixture.cli.output_path,
          ],
          {
            publish(tempPath, outputPath) {
              target(outputPath);
              linkSync(tempPath, outputPath);
              throw new Error('injected publish rollback');
            },
            stdout(bytes) {
              stdout.push(Buffer.from(bytes));
            },
            stderr(bytes) {
              stderr.push(Buffer.from(bytes));
            },
          },
        );
        return { race, status };
      },
    );
    assert.equal(observed.status, 1);
    assert.equal(Buffer.concat(stdout).length, 0);
    assert.equal(Buffer.concat(stderr).toString('utf8'), `${ERROR}\n`);
    const recoveryPath = await assertForeignCleanupRecovery(
      fixture,
      foreignPath,
      observed.race,
    );
    assert.equal(path.dirname(recoveryPath), path.dirname(fixture.cli.output_path));
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }
});

test('v47 aggregate cleanup preserves a foreign temp replacement during final cleanup', async () => {
  const fixture = await writeCliFixtureEvidence();
  try {
    const refresher = await loadRefresher();
    const foreignPath = path.join(fixture.root, 'fixture/foreign-temp-race.txt');
    await writeFile(foreignPath, 'foreign cleanup inode\n');
    const stdout = [];
    const stderr = [];
    const observed = await withCleanupReplacementRace(
      foreignPath,
      async ({ race, target }) => {
        const status = refresher.runV47AggregateRefreshCliForContract(
          [
            '--request', fixture.cli.manifest_path,
            '--output', fixture.cli.output_path,
          ],
          {
            publish(tempPath) {
              target(tempPath);
              throw new Error('injected temp cleanup');
            },
            stdout(bytes) {
              stdout.push(Buffer.from(bytes));
            },
            stderr(bytes) {
              stderr.push(Buffer.from(bytes));
            },
          },
        );
        return { race, status };
      },
    );
    assert.equal(observed.status, 1);
    assert.equal(Buffer.concat(stdout).length, 0);
    assert.equal(Buffer.concat(stderr).toString('utf8'), `${ERROR}\n`);
    const recoveryPath = await assertForeignCleanupRecovery(
      fixture,
      foreignPath,
      observed.race,
    );
    assert.equal(path.dirname(recoveryPath), path.dirname(fixture.cli.output_path));
    await assert.rejects(stat(fixture.cli.output_path), { code: 'ENOENT' });
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }
});

test('v47 aggregate CHRONOLOGY binds observed first33 seal mtime and final category time', async () => {
  const before = Date.now();
  const fixture = await writeFixtureEvidence();
  try {
    const after = Date.now();
    assert.equal(V47_EVIDENCE_CATEGORIES.at(-1).category, 'artifact_seal_verification');
    const receipts = [];
    for (const { category } of V47_EVIDENCE_CATEGORIES) {
      receipts.push((await readReceipt(fixture, category)).value);
    }
    for (let index = 0; index < receipts.length; index += 1) {
      const start = Date.parse(receipts[index].started_at);
      const end = Date.parse(receipts[index].ended_at);
      assert.ok(start >= before && end <= after);
      if (index > 0) assert.ok(start > Date.parse(receipts[index - 1].ended_at));
    }
    const artifactPath = path.join(fixture.root, FIXTURE_ARTIFACT_SEAL_PATH);
    const artifactMtime = (await stat(artifactPath)).mtimeMs;
    assert.ok(artifactMtime > Date.parse(receipts.at(-2).ended_at));
    assert.ok(Date.parse(receipts.at(-1).started_at) > artifactMtime);
    const refresher = await loadRefresher();
    assert.doesNotThrow(() => (
      refresher.refreshV47AggregateFromEvidenceForContract(fixture.request)
    ));
    const future = new Date(Date.parse(receipts.at(-1).started_at) + 10_000);
    await utimes(artifactPath, future, future);
    assertRefreshRejects(refresher, fixture.request);
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }
});

const REFRESHER_IMPORT_PREAMBLE = `import { createHash, randomBytes } from 'node:crypto';
import {
  closeSync,
  constants as fsConstants,
  fchmodSync,
  fstatSync,
  fsyncSync,
  linkSync,
  lstatSync,
  openSync,
  readFileSync,
  readlinkSync,
  readdirSync,
  realpathSync,
  renameSync,
  unlinkSync,
  writeSync,
} from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { types } from 'node:util';

import {
  V47_EVIDENCE_CATEGORIES,
  V47_PIPELINE_REQUEST_PATH,
} from '../collectors/writing-ai-requirements-v47-evidence-collector.mjs';`;
const REVIEWED_REFRESHER_IDENTITY = Object.freeze({
  sha256: 'sha256:6e0df0e2e5c76ca79be739b486b252b634c6eaf1361c2bca45c99fc6cbab3c74',
  byte_length: 65413,
});

function assertClosedRefresherCapabilities(source) {
  assert.equal(
    source.startsWith(`${REFRESHER_IMPORT_PREAMBLE}\n\nconst ERROR`),
    true,
  );
  const body = source.slice(REFRESHER_IMPORT_PREAMBLE.length);
  assert.doesNotMatch(body.replaceAll('import.meta', ''), /\bimport\b/);
  assert.doesNotMatch(
    body,
    /\b(?:eval|Function|constructor|__proto__|require|createRequire|getBuiltinModule|globalThis|global)\b/,
  );
  const withoutAllowedProcessMembers = body.replace(
    /\bprocess\.(?:execPath|versions|stdout|stderr|pid|argv|exitCode)\b/g,
    '',
  );
  assert.doesNotMatch(withoutAllowedProcessMembers, /\bprocess\b/);
}

function assertReviewedRefresherSource(source) {
  assertClosedRefresherCapabilities(source);
  const bytes = Buffer.from(source);
  assert.deepEqual(
    { sha256: sha256(bytes), byte_length: bytes.length },
    REVIEWED_REFRESHER_IDENTITY,
  );
}

test('v47 aggregate REFRESHER source is parse-only and contains no hard-coded verification counts', async () => {
  const source = await readFile(fileURLToPath(REFRESHER_URL), 'utf8');
  assertReviewedRefresherSource(source);
  assert.doesNotMatch(source, /realpathSync\(process\.execPath\)/);
  assert.doesNotThrow(() => assertClosedRefresherCapabilities(
    `${source}\nconst harmlessRegexResult = /x/.exec('x');\n`,
  ));
  assert.throws(() => assertReviewedRefresherSource(
    `${source}\nconst harmlessButUnreviewedChange = true;\n`,
  ));
  for (const constructedCapability of [
    "await import(['node', 'child_process'].join(':'))",
    "import { createRequire } from 'node:module'",
    "Function(\"return import('node:child_process')\")()",
    "process.getBuiltinModule(['child', 'process'].join('_'))",
    "(async()=>{}).constructor(\"return im\\u0070ort('node:child_process')\")().then((m)=>m.spawnSync('true'))",
  ]) {
    assert.throws(() => assertReviewedRefresherSource(
      `${source}\n${constructedCapability}\n`,
    ));
  }
  assert.doesNotMatch(source, /verifyV47EvidenceResultForContract|validateV47Aggregate/);
  assert.doesNotMatch(source, /\b(?:tests|pass|fail|cancelled|skipped|todo)\s*:\s*[0-9]+\b/);
  assert.doesNotMatch(source, /writeFile|writeFileSync/);
});

const VALIDATOR_IMPORT_PREAMBLE = `import { createHash } from 'node:crypto';
import {
  closeSync,
  constants as fsConstants,
  fstatSync,
  lstatSync,
  openSync,
  readFileSync,
  readlinkSync,
  readdirSync,
  realpathSync,
} from 'node:fs';
import path from 'node:path';
import { types } from 'node:util';

import {
  V47_EVIDENCE_CATEGORIES,
  V47_EVIDENCE_PATHS,
  V47_PIPELINE_REQUEST_PATH,
} from '../collectors/writing-ai-requirements-v47-evidence-collector.mjs';`;
const REVIEWED_VALIDATOR_IDENTITY = Object.freeze({
  sha256: 'sha256:bc535feec697ebeb2634e887fa5085162d245aec67a730082482980527061567',
  byte_length: 60065,
});

function assertClosedValidatorCapabilities(source) {
  assert.equal(
    source.startsWith(`${VALIDATOR_IMPORT_PREAMBLE}\n\nconst ERROR`),
    true,
  );
  const body = source.slice(VALIDATOR_IMPORT_PREAMBLE.length);
  assert.doesNotMatch(body, /\bimport\b/);
  assert.doesNotMatch(
    body,
    /\b(?:eval|Function|constructor|__proto__|require|createRequire|getBuiltinModule|globalThis|global)\b/,
  );
  assert.doesNotMatch(
    source,
    /\b(?:spawn|spawnSync|execFile|fork|child_process|refreshV47|verifyV47AggregateRefresh)\b/,
  );
  assert.doesNotMatch(
    source,
    /\b(?:from|import)\s*\(?['"][^'"]*writing-ai-requirements-v47-aggregate-refresh/,
  );
  assert.doesNotMatch(
    source,
    /\b(?:writeFile|writeFileSync|writeSync|renameSync|unlinkSync|linkSync)\b/,
  );
  const withoutAllowedProcessMembers = body.replace(
    /\bprocess\.(?:execPath|versions)\b/g,
    '',
  );
  assert.doesNotMatch(withoutAllowedProcessMembers, /\bprocess\b/);
}

test('v47 aggregate VALIDATOR source is standalone parse-only with an exact capability closure', async () => {
  const source = await readFile(fileURLToPath(VALIDATOR_URL), 'utf8');
  assertClosedValidatorCapabilities(source);
  const bytes = Buffer.from(source);
  assert.deepEqual(
    { sha256: sha256(bytes), byte_length: bytes.length },
    REVIEWED_VALIDATOR_IDENTITY,
  );
  assert.throws(() => assert.deepEqual(
    {
      sha256: sha256(Buffer.from(`${source}\nconst unreviewedChange = true;\n`)),
      byte_length: Buffer.byteLength(`${source}\nconst unreviewedChange = true;\n`),
    },
    REVIEWED_VALIDATOR_IDENTITY,
  ));
  assert.doesNotMatch(source, /\b(?:tests|pass|fail|cancelled|skipped|todo)\s*:\s*[0-9]+\b/);
  assert.doesNotThrow(() => assertClosedValidatorCapabilities(
    `${source}\nconst harmlessRegexResult = /x/.exec('x');\n`,
  ));
  for (const constructedCapability of [
    "await import(['node', 'child_process'].join(':'))",
    "import { createRequire } from 'node:module'",
    "Function(\"return import('node:child_process')\")()",
    "process.getBuiltinModule(['child', 'process'].join('_'))",
  ]) {
    assert.throws(() => assertClosedValidatorCapabilities(
      `${source}\n${constructedCapability}\n`,
    ));
  }
});

export {
  ERROR as V47_AGGREGATE_FIXTURE_ERROR,
  clone as cloneV47AggregateFixture,
  writeCliFixtureEvidence as writeV47AggregateCliFixtureEvidence,
  writeFixtureEvidence as writeV47AggregateFixtureEvidence,
};
