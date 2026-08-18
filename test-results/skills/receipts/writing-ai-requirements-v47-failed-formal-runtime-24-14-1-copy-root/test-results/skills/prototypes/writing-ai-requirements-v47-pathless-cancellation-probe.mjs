import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  closeSync,
  constants as fsConstants,
  fstatSync,
  lstatSync,
  openSync,
  readFileSync,
  realpathSync,
} from 'node:fs';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const VERSIONS = [
  '20.0.0',
  '20.10.0',
  '20.20.2',
  '21.0.0',
  '21.7.3',
  '22.0.0',
  '22.23.2',
  '23.0.0',
  '23.11.1',
  '24.0.0',
  '24.14.1',
  '25.0.0',
  '25.9.0',
];
const CANCELLED_FAILURE_TYPES = [
  'cancelledByParent',
  'testTimeoutFailure',
];
const FIXTURE_PATH =
  'test-results/skills/prototypes/'
  + 'writing-ai-requirements-v46-cancellation.test.mjs';
const REPORTER_PATH =
  'tests/helpers/writing-ai-requirements-v46-semantic-reporter.mjs';
const SUMMARY_FIELDS = [
  'tests',
  'suites',
  'pass',
  'fail',
  'cancelled',
  'skipped',
  'todo',
];

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function run(version, args, environment) {
  const command = [environment.executable, ...args];
  const result = spawnSync(environment.executable, args, {
    cwd: environment.cwd,
    encoding: 'utf8',
    env: {
      LANG: 'C',
      LC_ALL: 'C',
      TZ: 'UTC',
      AI_SDLC_V46_REQUESTED_VERSION: version,
    },
    timeout: 30_000,
    maxBuffer: 4 * 1024 * 1024,
    windowsHide: true,
  });
  assert.equal(result.error, undefined, `${version} failed to start`);
  assert.equal(result.signal, null, `${version} received a signal`);
  return {
    command: command.join(' '),
    status: result.status,
    stdout: result.stdout,
    stderr: result.stderr,
  };
}

function sameStableFile(left, right) {
  return left.isFile()
    && right.isFile()
    && !left.isSymbolicLink()
    && !right.isSymbolicLink()
    && left.dev === right.dev
    && left.ino === right.ino
    && left.mode === right.mode
    && left.size === right.size
    && left.mtimeNs === right.mtimeNs
    && left.ctimeNs === right.ctimeNs;
}

function stableDescriptorBytes(absolute, injections) {
  let descriptor;
  try {
    const pathBefore = lstatSync(absolute, { bigint: true });
    assert.equal(pathBefore.isFile(), true);
    assert.equal(pathBefore.isSymbolicLink(), false);
    assert.equal(realpathSync(absolute), absolute);
    descriptor = openSync(
      absolute,
      fsConstants.O_RDONLY | fsConstants.O_NOFOLLOW,
    );
    injections?.afterDescriptorOpen?.();
    const descriptorBefore = fstatSync(descriptor, { bigint: true });
    assert.equal(sameStableFile(pathBefore, descriptorBefore), true);
    const bytes = readFileSync(descriptor);
    const descriptorAfter = fstatSync(descriptor, { bigint: true });
    assert.equal(sameStableFile(descriptorBefore, descriptorAfter), true);
    assert.equal(descriptorAfter.size, BigInt(bytes.length));
    assert.equal(realpathSync(absolute), absolute);
    const pathAfter = lstatSync(absolute, { bigint: true });
    assert.equal(sameStableFile(descriptorAfter, pathAfter), true);
    return { bytes, identity: descriptorAfter };
  } finally {
    if (descriptor !== undefined) closeSync(descriptor);
  }
}

export function readStablePipelineRequestForContract(packageRoot, relative, injections) {
  assert.equal(realpathSync(packageRoot), packageRoot);
  const rootBefore = lstatSync(packageRoot, { bigint: true });
  assert.equal(rootBefore.isDirectory(), true);
  assert.equal(rootBefore.isSymbolicLink(), false);
  let rootDescriptor;
  try {
    rootDescriptor = openSync(
      packageRoot,
      fsConstants.O_RDONLY
        | (fsConstants.O_DIRECTORY ?? 0)
        | fsConstants.O_NOFOLLOW,
    );
    const rootOpened = fstatSync(rootDescriptor, { bigint: true });
    assert.equal(rootOpened.isDirectory(), true);
    assert.equal(rootOpened.dev, rootBefore.dev);
    assert.equal(rootOpened.ino, rootBefore.ino);
    assert.equal(typeof relative, 'string');
    assert.equal(path.isAbsolute(relative), false);
    assert.equal(path.normalize(relative), relative);
    assert.ok(relative.length > 0 && !relative.startsWith('..'));
    const absolute = path.join(packageRoot, relative);
    assert.equal(path.relative(packageRoot, absolute).startsWith('..'), false);
    const { bytes } = stableDescriptorBytes(absolute, injections);
    const rootAfter = lstatSync(packageRoot, { bigint: true });
    const rootOpenedAfter = fstatSync(rootDescriptor, { bigint: true });
    assert.equal(rootAfter.isDirectory(), true);
    assert.equal(rootAfter.isSymbolicLink(), false);
    for (const observed of [rootAfter, rootOpenedAfter]) {
      assert.equal(observed.dev, rootBefore.dev);
      assert.equal(observed.ino, rootBefore.ino);
      assert.equal(observed.mode, rootBefore.mode);
      assert.equal(observed.mtimeNs, rootBefore.mtimeNs);
      assert.equal(observed.ctimeNs, rootBefore.ctimeNs);
    }
    const source = bytes.toString('utf8');
    assert.equal(Buffer.from(source).equals(bytes), true);
    const request = JSON.parse(source);
    assert.equal(source, `${JSON.stringify(request, null, 2)}\n`);
    assert.deepEqual(Reflect.ownKeys(request), [
      'package_root',
      'source_tree_seal_path',
      'artifact_seal_path',
      'request_manifest_path',
      'refresher_path',
      'expected_current_runtime',
      'expected_output_path',
      'category_requests',
    ]);
    assert.equal(request.package_root, packageRoot);
    assert.ok(Array.isArray(request.category_requests));
    return request;
  } finally {
    if (rootDescriptor !== undefined) closeSync(rootDescriptor);
  }
}

function canonicalPipelineRequest(packageRoot) {
  assert.ok(process.argv.length === 4 || process.argv.length === 6);
  assert.equal(process.argv[2], '--pipeline-request');
  if (process.argv.length === 6) {
    assert.equal(process.argv[4], '--write-prototype');
    assert.equal(typeof process.argv[5], 'string');
    assert.ok(process.argv[5].length > 0);
  }
  return readStablePipelineRequestForContract(packageRoot, process.argv[3]);
}

export function observeRuntimeExecutableForContract(executable) {
  assert.equal(typeof executable, 'string');
  assert.equal(path.isAbsolute(executable), true);
  assert.equal(path.normalize(executable), executable);
  assert.doesNotMatch(executable, /\s/);
  assert.equal(realpathSync(executable), executable);
  const { bytes, identity } = stableDescriptorBytes(executable);
  assert.notEqual(identity.mode & 0o111n, 0n);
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

export function verifyRuntimeExecutableStabilityForContract(
  executable,
  expectedAuthority,
  injections,
) {
  assert.deepEqual(
    observeRuntimeExecutableForContract(executable),
    expectedAuthority,
  );
  injections?.afterFirstObservation?.();
  assert.deepEqual(
    observeRuntimeExecutableForContract(executable),
    expectedAuthority,
  );
  return { ...expectedAuthority };
}

function verifiedRuntimeRequests(request) {
  const rows = request.category_requests.filter(({ category }) => (
    typeof category === 'string' && category.startsWith('runtime_node_')
  ));
  assert.deepEqual(
    rows.map(({ category }) => category),
    VERSIONS.map((version) => `runtime_node_${version.replaceAll('.', '_')}`),
  );
  assert.deepEqual(rows.map(({ requested_runtime: value }) => value), VERSIONS);
  const verified = [];
  for (const row of rows) {
    assert.deepEqual(Reflect.ownKeys(row), [
      'category',
      'captured_executable',
      'requested_runtime',
      'cwd',
      'current_cwd',
      'tree_identity',
      'caller_tmpdir_authority',
      'env',
    ]);
    assert.equal(row.cwd, request.package_root);
    assert.equal(row.current_cwd, request.package_root);
    assert.equal(row.caller_tmpdir_authority, null);
    assert.deepEqual(row.env, { LANG: 'C', LC_ALL: 'C', TZ: 'UTC' });
    verified.push({
      executable: row.captured_executable,
      authority: observeRuntimeExecutableForContract(row.captured_executable),
    });
  }
  return verified;
}

function assertExecutableUnchanged(runtimeRequest) {
  verifyRuntimeExecutableStabilityForContract(
    runtimeRequest.executable,
    runtimeRequest.authority,
  );
}

function tapSummary(output) {
  const summary = {};
  for (const field of SUMMARY_FIELDS) {
    const matches = [
      ...output.matchAll(new RegExp(`^# ${field} ([0-9]+)$`, 'gm')),
    ];
    assert.ok(matches.length >= 1, `missing TAP ${field}`);
    summary[field] = Number(matches.at(-1)[1]);
  }
  const duration = [
    ...output.matchAll(/^# duration_ms ([0-9]+(?:\.[0-9]+)?)$/gm),
  ];
  assert.ok(duration.length >= 1, 'missing TAP duration');
  return {
    ...summary,
    duration_ms: Number(duration.at(-1)[1]),
  };
}

function semanticProtocol(output) {
  assert.ok(output.endsWith('\n'), 'semantic output lacks LF');
  const records = output.slice(0, -1).split('\n').map((line) => {
    const record = JSON.parse(line);
    assert.equal(line, JSON.stringify(record));
    return record;
  });
  const outcomes = records.filter(({ type }) => (
    type === 'test:pass' || type === 'test:fail'
  ));
  const cancellationTypes = new Set(CANCELLED_FAILURE_TYPES);
  const kinds = outcomes.map((record) => {
    if (record.skip) return 'skipped';
    if (record.todo) return 'todo';
    if (record.type === 'test:pass') return 'pass';
    return cancellationTypes.has(record.failure_type)
      ? 'cancelled'
      : 'fail';
  });
  const summary = {
    tests: outcomes.length,
    suites: 0,
    pass: kinds.filter((kind) => kind === 'pass').length,
    fail: kinds.filter((kind) => kind === 'fail').length,
    cancelled: kinds.filter((kind) => kind === 'cancelled').length,
    skipped: kinds.filter((kind) => kind === 'skipped').length,
    todo: kinds.filter((kind) => kind === 'todo').length,
  };
  return {
    records,
    summary,
    cancellation_failure_types: outcomes.filter(
      (record, index) => kinds[index] === 'cancelled',
    ).map(({ failure_type: value }) => value),
  };
}

async function main() {
  const packageRoot = realpathSync(process.cwd());
  const pipelineRequest = canonicalPipelineRequest(packageRoot);
  const runtimeRequests = verifiedRuntimeRequests(pipelineRequest);
  const reporterBytes = readFileSync(path.join(packageRoot, REPORTER_PATH));
  const reporterSource = reporterBytes.toString('utf8');
  assert.ok(Buffer.from(reporterSource, 'utf8').equals(reporterBytes));
  const reporterDataUrl =
    `data:text/javascript;charset=utf-8,${encodeURIComponent(reporterSource)}`;
  const rows = [];
  for (let index = 0; index < VERSIONS.length; index += 1) {
    const requestedVersion = VERSIONS[index];
    const runtimeRequest = runtimeRequests[index];
    assertExecutableUnchanged(runtimeRequest);
    const versionRun = run(requestedVersion, ['--version'], {
      cwd: packageRoot,
      executable: runtimeRequest.executable,
    });
    assert.equal(versionRun.status, 0);
    assert.equal(versionRun.stderr, '');
    const reportedVersion = versionRun.stdout.trim().replace(/^v/, '');
    assert.equal(reportedVersion, requestedVersion);
    assertExecutableUnchanged(runtimeRequest);

    const tap = run(requestedVersion, [
      '--test',
      '--test-reporter=tap',
      FIXTURE_PATH,
    ], { cwd: packageRoot, executable: runtimeRequest.executable });
    assert.equal(tap.status, 1, tap.stderr);
    assert.equal(tap.stderr, '');
    assert.ok(!tap.stdout.includes('cancelled body executed'));
    const runnerSummary = tapSummary(tap.stdout);
    assertExecutableUnchanged(runtimeRequest);

    const semantic = run(requestedVersion, [
      '--test',
      `--test-reporter=${reporterDataUrl}`,
      FIXTURE_PATH,
    ], { cwd: packageRoot, executable: runtimeRequest.executable });
    assert.equal(semantic.status, 1, semantic.stderr);
    assert.equal(semantic.stderr, '');
    assert.ok(!semantic.stdout.includes('cancelled body executed'));
    const protocol = semanticProtocol(semantic.stdout);
    assert.deepEqual(protocol.summary, {
      tests: runnerSummary.tests,
      suites: runnerSummary.suites,
      pass: runnerSummary.pass,
      fail: runnerSummary.fail,
      cancelled: runnerSummary.cancelled,
      skipped: runnerSummary.skipped,
      todo: runnerSummary.todo,
    });
    assert.ok(protocol.cancellation_failure_types.length >= 1);
    assert.ok(protocol.cancellation_failure_types.every(
      (value) => CANCELLED_FAILURE_TYPES.includes(value),
    ));
    assertExecutableUnchanged(runtimeRequest);
    rows.push({
      requested_version: requestedVersion,
      reported_version: reportedVersion,
      test_process_attested_version: requestedVersion,
      executable_authority: { ...runtimeRequest.authority },
      version_command: versionRun.command,
      tap_command: tap.command,
      semantic_command: semantic.command,
      tap_status: tap.status,
      semantic_status: semantic.status,
      runner_summary: runnerSummary,
      cancellation_failure_types: protocol.cancellation_failure_types,
      semantic_records: protocol.records,
      semantic_summary: protocol.summary,
      cancelled_body_executed: false,
    });
  }
  assert.deepEqual(
    [...new Set(rows.flatMap(
      ({ cancellation_failure_types: values }) => values,
    ))].sort(),
    [...CANCELLED_FAILURE_TYPES].sort(),
  );

  const fixtureBytes = readFileSync(path.join(packageRoot, FIXTURE_PATH));
  const prototype = {
    evidence_version: 46,
    status: 'thirteen_runtime_cancellation_probe_green',
    exact_versions: VERSIONS,
    reporter: {
      path: REPORTER_PATH,
      sha256: sha256(reporterBytes),
      byte_length: reporterBytes.length,
      data_url_sha256: sha256(reporterDataUrl),
      data_url_byte_length: Buffer.byteLength(reporterDataUrl),
    },
    fixture: {
      path: FIXTURE_PATH,
      sha256: sha256(fixtureBytes),
      byte_length: fixtureBytes.length,
    },
    cancellation_failure_types: CANCELLED_FAILURE_TYPES,
    rows,
  };

  const writeIndex = process.argv.indexOf('--write-prototype');
  if (writeIndex === -1) {
    process.stdout.write(`${JSON.stringify(prototype, null, 2)}\n`);
  } else {
    assert.equal(process.argv.length, writeIndex + 2);
    await writeFile(
      path.resolve(process.argv[writeIndex + 1]),
      `${JSON.stringify(prototype, null, 2)}\n`,
    );
  }
}

const invokedPath = process.argv[1] === undefined
  ? null
  : realpathSync(process.argv[1]);
if (invokedPath === fileURLToPath(import.meta.url)) await main();
