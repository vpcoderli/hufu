import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import {
  lstatSync,
  realpathSync,
} from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const FORMAL_PIPELINE =
  'test-results/skills/receipts/writing-ai-requirements-v47-pipeline-request.json';
const FORMAL_RECEIPT_PREFIX =
  'test-results/skills/receipts/writing-ai-requirements-v47-';
const AGGREGATE_CONTRACT =
  'tests/contracts/writing-ai-requirements-v47-aggregate-evidence.test.mjs';
const AGGREGATE_FIXTURE_TEST =
  'v47 aggregate VALIDATOR independently accepts the refresher derivation '
  + 'and returns a detached frozen receipt';
const AGGREGATE_REFRESHER_TEST =
  'v47 aggregate REFRESHER derives a frozen aggregate from all exact ordered categories';
const OUTPUT_LIMIT_BYTES = 8 * 1024 * 1024;
const MATRIX_CONCURRENCY = 4;

async function completedRuntimeMatrix() {
  const pipeline = JSON.parse(await readFile(
    path.join(PACKAGE_ROOT, FORMAL_PIPELINE),
    'utf8',
  ));
  const requests = pipeline.category_requests.filter(
    ({ category }) => /^runtime_node_[0-9]+(?:_[0-9]+){2}$/.test(category),
  );
  assert.equal(requests.length > 0, true);
  assert.deepEqual(
    [...new Set(requests.map(({ requested_runtime }) => (
      Number.parseInt(requested_runtime.split('.')[0], 10)
    )))],
    [20, 21, 22, 23, 24, 25],
  );
  assert.equal(new Set(requests.map(({ category }) => category)).size, requests.length);
  assert.equal(
    new Set(requests.map(({ captured_executable }) => captured_executable)).size,
    requests.length,
  );

  return Promise.all(requests.map(async (request) => {
    assert.equal(
      request.category,
      `runtime_node_${request.requested_runtime.replaceAll('.', '_')}`,
    );
    assert.equal(path.isAbsolute(request.captured_executable), true);
    assert.equal(realpathSync(request.captured_executable), request.captured_executable);
    const receipt = JSON.parse(await readFile(
      path.join(PACKAGE_ROOT, `${FORMAL_RECEIPT_PREFIX}${request.category}.json`),
      'utf8',
    ));
    assert.equal(receipt.category, request.category);
    assert.equal(receipt.requested_runtime, request.requested_runtime);
    assert.equal(receipt.reported_runtime, request.requested_runtime);
    assert.equal(receipt.captured_executable, request.captured_executable);
    return { request, receipt };
  }));
}

function runAggregateFixtureTest({ request }) {
  return new Promise((resolve, reject) => {
    const child = spawn(request.captured_executable, [
      '--test',
      '--test-reporter=tap',
      `--test-name-pattern=(?:${AGGREGATE_FIXTURE_TEST}|${AGGREGATE_REFRESHER_TEST})`,
      AGGREGATE_CONTRACT,
    ], {
      cwd: PACKAGE_ROOT,
      env: {
        LANG: 'C',
        LC_ALL: 'C',
        TZ: 'UTC',
        PATH: [
          path.dirname(request.captured_executable),
          '/usr/bin',
          '/bin',
        ].join(path.delimiter),
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const stdout = [];
    const stderr = [];
    let stdoutLength = 0;
    let stderrLength = 0;
    let overflow = false;
    const capture = (chunks, key) => (chunk) => {
      if (overflow) return;
      if (key === 'stdout') stdoutLength += chunk.length;
      else stderrLength += chunk.length;
      if (stdoutLength > OUTPUT_LIMIT_BYTES || stderrLength > OUTPUT_LIMIT_BYTES) {
        overflow = true;
        child.kill('SIGKILL');
        return;
      }
      chunks.push(chunk);
    };
    child.stdout.on('data', capture(stdout, 'stdout'));
    child.stderr.on('data', capture(stderr, 'stderr'));
    child.once('error', reject);
    child.once('close', (status, signal) => resolve({
      category: request.category,
      status,
      signal,
      overflow,
      stdout: Buffer.concat(stdout).toString('utf8'),
      stderr: Buffer.concat(stderr).toString('utf8'),
    }));
  });
}

async function runRuntimeMatrix(matrix) {
  const results = new Array(matrix.length);
  let next = 0;
  async function worker() {
    while (next < matrix.length) {
      const index = next;
      next += 1;
      results[index] = await runAggregateFixtureTest(matrix[index]);
    }
  }
  await Promise.all(Array.from(
    { length: Math.min(MATRIX_CONCURRENCY, matrix.length) },
    () => worker(),
  ));
  return results;
}

test('v47 aggregate fixture derives sealed launcher authority outside every captured runtime', async () => {
  const matrix = await completedRuntimeMatrix();
  for (const { request, receipt } of matrix) {
    const launcher = receipt.launcher_authority.before;
    const capturedRuntimeDirectory = path.dirname(request.captured_executable);
    assert.deepEqual(receipt.launcher_authority.after, launcher);
    assert.equal(receipt.launcher_authority.command, 'npx');
    assert.equal(receipt.launcher_authority.package, `node@${request.requested_runtime}`);
    assert.notEqual(path.dirname(launcher.lexical_path), capturedRuntimeDirectory);
    assert.throws(
      () => lstatSync(path.join(capturedRuntimeDirectory, 'npx')),
      { code: 'ENOENT' },
    );
  }
});

test('v47 aggregate fixture validates under every exact captured runtime with a closed PATH', async () => {
  const results = await runRuntimeMatrix(await completedRuntimeMatrix());
  for (const result of results) {
    assert.equal(result.overflow, false, `${result.category} exceeded output limit`);
    assert.equal(
      result.status,
      0,
      `${result.category}\nstdout:\n${result.stdout}\nstderr:\n${result.stderr}`,
    );
    assert.equal(result.signal, null, result.category);
    assert.equal(result.stderr, '', result.category);
    assert.equal(
      result.stdout.includes(`# Subtest: ${AGGREGATE_FIXTURE_TEST}`),
      true,
      result.category,
    );
    assert.equal(
      result.stdout.includes(`# Subtest: ${AGGREGATE_REFRESHER_TEST}`),
      true,
      result.category,
    );
    assert.match(result.stdout, /# pass 2(?:\r?\n|$)/, result.category);
    assert.match(result.stdout, /# fail 0(?:\r?\n|$)/, result.category);
  }
});
