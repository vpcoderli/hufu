import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  lstat,
  readFile,
  readdir,
} from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const closurePath =
  'test-results/skills/snapshots/'
  + 'writing-ai-requirements-v37-production-red-closure';
const manifestPath =
  'test-results/skills/'
  + 'writing-ai-requirements-v37-production-red-replay-manifest.json';
const { NODE_TEST_CONTEXT: _nodeTestContext, ...childEnv } = process.env;

function absolute(relative) {
  return path.join(packageRoot, relative);
}

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

async function filesBelow(root, current = '') {
  const directory = path.join(root, current);
  const found = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const relative = path.join(current, entry.name);
    if (entry.isDirectory()) {
      found.push(...await filesBelow(root, relative));
    } else if (entry.isFile()) {
      found.push(relative);
    } else {
      assert.fail(`Archive closure contains a non-regular entry: ${relative}`);
    }
  }
  return found.sort();
}

test('v37 manifest binds the complete fixed-error RED closure', async () => {
  const manifest = JSON.parse(await readFile(absolute(manifestPath)));
  const closureRoot = absolute(closurePath);
  assert.equal(manifest.evidence_version, 37);
  assert.equal(
    manifest.status,
    'immutable_preproduction_fixed_error_red_closure',
  );
  assert.deepEqual(
    {
      tests: manifest.expected.tests,
      pass: manifest.expected.pass,
      fail: manifest.expected.fail,
      skipped: manifest.expected.skipped,
      todo: manifest.expected.todo,
    },
    { tests: 20, pass: 1, fail: 19, skipped: 0, todo: 0 },
  );
  assert.deepEqual(manifest.expected.passing_subtests, [
    'the ordinary current policy remains a valid control',
  ]);
  assert.equal(manifest.expected.failing_subtests.length, 19);

  const recordedPaths = manifest.files.map((record) => record.path);
  assert.equal(new Set(recordedPaths).size, manifest.files.length);
  assert.deepEqual(recordedPaths, await filesBelow(closureRoot));
  for (const record of manifest.files) {
    assert.equal(path.isAbsolute(record.path), false);
    assert.equal(record.path.includes('..'), false);
    const target = path.join(closureRoot, record.path);
    const metadata = await lstat(target);
    assert.equal(metadata.isFile(), true);
    assert.equal(metadata.isSymbolicLink(), false);
    const bytes = await readFile(target);
    assert.equal(sha256(bytes), record.sha256, record.path);
    assert.equal(bytes.length, record.byte_length, record.path);
  }

  const tapBytes = await readFile(absolute(
    manifest.capture_bindings.tap_path,
  ));
  assert.equal(sha256(tapBytes), manifest.capture_bindings.tap_sha256);
  assert.equal(
    tapBytes.length,
    manifest.capture_bindings.tap_byte_length,
  );
  for (const field of ['tests', 'pass', 'fail', 'skipped', 'todo']) {
    assert.match(
      tapBytes.toString('utf8'),
      new RegExp(`^# ${field} ${manifest.expected[field]}$`, 'm'),
    );
  }

  const byPath = new Map(
    manifest.files.map((record) => [record.path, record]),
  );
  assert.equal(
    byPath.get(manifest.entrypoint).sha256,
    manifest.capture_bindings.preproduction_test_sha256,
  );
  assert.equal(
    byPath.get('scripts/generate-requirements-label-policy.mjs').sha256,
    manifest.capture_bindings.preproduction_generator_sha256,
  );
  assert.equal(
    byPath.get('policies/requirements-label-policy-v36.json').sha256,
    manifest.capture_bindings.preproduction_policy_sha256,
  );
  assert.equal(
    byPath.get(
      'docs/superpowers/specs/'
        + '2026-07-30-writing-ai-requirements-v37-fixed-policy-errors-design.md',
    ).sha256,
    manifest.capture_bindings.design_sha256,
  );
  assert.equal(
    byPath.has('policies/requirements-label-policy-v37.json'),
    false,
  );
});

test('v37 RED imports only its archived v36 production closure', async () => {
  const closureRoot = absolute(closurePath);
  const [testSource, generatorSource, validatorSource] = await Promise.all([
    readFile(path.join(
      closureRoot,
      'tests/contracts/writing-ai-requirements-v37-fixed-policy-errors.test.mjs',
    ), 'utf8'),
    readFile(path.join(
      closureRoot,
      'scripts/generate-requirements-label-policy.mjs',
    ), 'utf8'),
    readFile(path.join(closureRoot, 'lib/requirements.mjs'), 'utf8'),
  ]);
  assert.match(
    testSource,
    /from '\.\.\/\.\.\/scripts\/generate-requirements-label-policy\.mjs'/,
  );
  assert.match(
    generatorSource,
    /from '\.\.\/lib\/requirements\.mjs'/,
  );
  assert.match(
    generatorSource,
    /requirements-label-policy-v36\.json/,
  );
  assert.doesNotMatch(
    `${testSource}\n${generatorSource}\n${validatorSource}`,
    /requirements-label-policy-v37\.json/,
  );
  assert.doesNotMatch(
    `${testSource}\n${generatorSource}\n${validatorSource}`,
    /(?:^|[/\\])work[/\\]ai-sdlc(?:[/\\]|$)/m,
  );
});

test('v37 independently replays fixed-error RED as exact 20/1/19', async () => {
  const manifest = JSON.parse(await readFile(absolute(manifestPath)));
  const replay = spawnSync(
    process.execPath,
    ['--test', '--test-reporter=tap', manifest.entrypoint],
    {
      cwd: absolute(closurePath),
      encoding: 'utf8',
      env: childEnv,
      maxBuffer: 3 * 1024 * 1024,
    },
  );
  assert.equal(replay.status, 1, replay.stderr);
  assert.equal(replay.signal, null);
  assert.equal(replay.stderr, '');
  assert.doesNotMatch(replay.stdout, /ERR_MODULE_NOT_FOUND/);
  for (const [field, value] of Object.entries({
    tests: manifest.expected.tests,
    pass: manifest.expected.pass,
    fail: manifest.expected.fail,
    skipped: manifest.expected.skipped,
    todo: manifest.expected.todo,
  })) {
    assert.match(replay.stdout, new RegExp(`^# ${field} ${value}$`, 'm'));
  }
  const passing = [
    ...replay.stdout.matchAll(/^ok \d+ - (.+)$/gm),
  ].map((match) => match[1]);
  const failing = [
    ...replay.stdout.matchAll(/^not ok \d+ - (.+)$/gm),
  ].map((match) => match[1]);
  assert.deepEqual(passing, manifest.expected.passing_subtests);
  assert.deepEqual(failing, manifest.expected.failing_subtests);
  assert.equal(
    (replay.stdout.match(/ERR_ASSERTION/g) ?? []).length >= 19,
    true,
  );
});
