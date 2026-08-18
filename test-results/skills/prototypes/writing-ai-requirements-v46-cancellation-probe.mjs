import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile, realpath, writeFile } from 'node:fs/promises';
import path from 'node:path';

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
  const command = [
    'npx',
    '--yes',
    '--package',
    `node@${version}`,
    'node',
    ...args,
  ];
  const result = spawnSync(command[0], command.slice(1), {
    cwd: environment.cwd,
    encoding: 'utf8',
    env: {
      ...process.env,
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

const packageRoot = await realpath(process.cwd());
const reporterBytes = await readFile(path.join(packageRoot, REPORTER_PATH));
const reporterSource = reporterBytes.toString('utf8');
assert.ok(Buffer.from(reporterSource, 'utf8').equals(reporterBytes));
const reporterDataUrl =
  `data:text/javascript;charset=utf-8,${encodeURIComponent(reporterSource)}`;
const rows = [];
for (const requestedVersion of VERSIONS) {
  const versionRun = run(requestedVersion, ['--version'], {
    cwd: packageRoot,
  });
  assert.equal(versionRun.status, 0);
  assert.equal(versionRun.stderr, '');
  const reportedVersion = versionRun.stdout.trim().replace(/^v/, '');
  assert.equal(reportedVersion, requestedVersion);

  const tap = run(requestedVersion, [
    '--test',
    '--test-reporter=tap',
    FIXTURE_PATH,
  ], { cwd: packageRoot });
  assert.equal(tap.status, 1, tap.stderr);
  assert.equal(tap.stderr, '');
  assert.ok(!tap.stdout.includes('cancelled body executed'));
  const runnerSummary = tapSummary(tap.stdout);

  const semantic = run(requestedVersion, [
    '--test',
    `--test-reporter=${reporterDataUrl}`,
    FIXTURE_PATH,
  ], { cwd: packageRoot });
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
  rows.push({
    requested_version: requestedVersion,
    reported_version: reportedVersion,
    test_process_attested_version: requestedVersion,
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
    sha256: sha256(await readFile(path.join(packageRoot, FIXTURE_PATH))),
    byte_length: (await readFile(path.join(packageRoot, FIXTURE_PATH))).length,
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
