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
  + 'writing-ai-requirements-v36-v35-red-closure';
const manifestPath =
  'test-results/skills/'
  + 'writing-ai-requirements-v36-v35-red-replay-manifest.json';
const productionRedClosurePath =
  'test-results/skills/snapshots/'
  + 'writing-ai-requirements-v36-production-red-closure';
const productionRedManifestPath =
  'test-results/skills/'
  + 'writing-ai-requirements-v36-production-red-replay-manifest.json';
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

test('v36 archive manifest binds the complete self-contained v35 RED closure', async () => {
  const manifest = JSON.parse(await readFile(absolute(manifestPath)));
  const closureRoot = absolute(closurePath);
  assert.equal(manifest.evidence_version, 36);
  assert.equal(manifest.subject_version, 35);
  assert.equal(
    manifest.status,
    'independently_replayable_archived_red_closure',
  );
  assert.deepEqual(manifest.expected, {
    tests: 8,
    pass: 5,
    fail: 3,
    skipped: 0,
    todo: 0,
    failing_subtests: [
      'stop without a complete explicit override is rejected',
      'run without a complete explicit override is rejected',
      'plan without a complete explicit override is rejected',
    ],
  });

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

  const originalBindings = [
    [
      'test-results/skills/snapshots/'
        + 'writing-ai-requirements-v35-production-red.test.mjs',
      manifest.capture_bindings.original_test_sha256,
    ],
    [
      'test-results/skills/snapshots/'
        + 'writing-ai-requirements-v35-production-red.tap',
      manifest.capture_bindings.original_tap_sha256,
    ],
    [
      'test-results/skills/writing-ai-requirements-v35-red.json',
      manifest.capture_bindings.original_red_record_sha256,
    ],
    [
      'test-results/skills/snapshots/'
        + 'writing-ai-requirements-v35-preproduction-v34-generator.mjs',
      manifest.capture_bindings.preproduction_generator_sha256,
    ],
    [
      'test-results/skills/snapshots/'
        + 'writing-ai-requirements-v35-preproduction-v34-policy.json',
      manifest.capture_bindings.preproduction_policy_sha256,
    ],
  ];
  for (const [source, digest] of originalBindings) {
    assert.equal(sha256(await readFile(absolute(source))), digest, source);
  }

  const byPath = new Map(
    manifest.files.map((record) => [record.path, record]),
  );
  assert.equal(
    byPath.get(manifest.entrypoint).sha256,
    manifest.capture_bindings.original_test_sha256,
  );
  assert.equal(
    byPath.get('scripts/generate-requirements-label-policy.mjs').sha256,
    manifest.capture_bindings.preproduction_generator_sha256,
  );
  assert.equal(
    byPath.get('policies/requirements-label-policy-v34.json').sha256,
    manifest.capture_bindings.preproduction_policy_sha256,
  );
  assert.equal(
    byPath.has('policies/requirements-label-policy-v35.json'),
    false,
  );
});

test('v36 archive imports only its frozen v34 preproduction closure', async () => {
  const closureRoot = absolute(closurePath);
  const [testSource, generatorSource] = await Promise.all([
    readFile(path.join(closureRoot,
      'tests/contracts/writing-ai-requirements-v35-production-red.test.mjs',
    ), 'utf8'),
    readFile(path.join(closureRoot,
      'scripts/generate-requirements-label-policy.mjs',
    ), 'utf8'),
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
    /requirements-label-policy-v34\.json/,
  );
  assert.doesNotMatch(generatorSource, /requirements-label-policy-v35\.json/);
  assert.doesNotMatch(
    `${testSource}\n${generatorSource}`,
    /(?:^|[/\\])work[/\\]ai-sdlc(?:[/\\]|$)/m,
  );
});

test('v36 independently replays the archived v35 RED as exact 8/5/3', async () => {
  const manifest = JSON.parse(await readFile(absolute(manifestPath)));
  const closureRoot = absolute(closurePath);
  const replay = spawnSync(
    process.execPath,
    ['--test', '--test-reporter=tap', manifest.entrypoint],
    {
      cwd: closureRoot,
      encoding: 'utf8',
      env: childEnv,
      maxBuffer: 2 * 1024 * 1024,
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
  const failing = [
    ...replay.stdout.matchAll(/^not ok \d+ - (.+)$/gm),
  ].map((match) => match[1]);
  assert.deepEqual(failing, manifest.expected.failing_subtests);
  assert.equal(
    (replay.stdout.match(/Missing expected exception\./g) ?? []).length,
    3,
  );
});

test('v36 archive manifest binds the complete hostile own-key RED closure', async () => {
  const manifest = JSON.parse(await readFile(
    absolute(productionRedManifestPath),
  ));
  const closureRoot = absolute(productionRedClosurePath);
  assert.equal(manifest.evidence_version, 36);
  assert.equal(
    manifest.status,
    'immutable_preproduction_own_key_red_closure',
  );
  assert.deepEqual(
    {
      tests: manifest.expected.tests,
      pass: manifest.expected.pass,
      fail: manifest.expected.fail,
      skipped: manifest.expected.skipped,
      todo: manifest.expected.todo,
    },
    { tests: 10, pass: 1, fail: 9, skipped: 0, todo: 0 },
  );
  assert.deepEqual(manifest.expected.passing_subtests, [
    'the ordinary current policy remains a valid control',
  ]);
  assert.equal(manifest.expected.failing_subtests.length, 9);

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
    byPath.get('policies/requirements-label-policy-v35.json').sha256,
    manifest.capture_bindings.preproduction_policy_sha256,
  );
  assert.equal(
    sha256(await readFile(absolute(
      'docs/superpowers/specs/'
        + '2026-07-30-writing-ai-requirements-v36-'
        + 'archived-red-own-key-design.md',
    ))),
    manifest.capture_bindings.design_sha256,
  );
  assert.equal(
    byPath.has('policies/requirements-label-policy-v36.json'),
    false,
  );
});

test('v36 hostile RED imports only its frozen v35 preproduction closure', async () => {
  const closureRoot = absolute(productionRedClosurePath);
  const [testSource, generatorSource] = await Promise.all([
    readFile(path.join(closureRoot,
      'tests/contracts/writing-ai-requirements-v36-own-key-policy.test.mjs',
    ), 'utf8'),
    readFile(path.join(closureRoot,
      'scripts/generate-requirements-label-policy.mjs',
    ), 'utf8'),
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
    /requirements-label-policy-v35\.json/,
  );
  assert.doesNotMatch(generatorSource, /requirements-label-policy-v36\.json/);
});

test('v36 independently replays hostile own-key RED as exact 10/1/9', async () => {
  const manifest = JSON.parse(await readFile(
    absolute(productionRedManifestPath),
  ));
  const replay = spawnSync(
    process.execPath,
    ['--test', '--test-reporter=tap', manifest.entrypoint],
    {
      cwd: absolute(productionRedClosurePath),
      encoding: 'utf8',
      env: childEnv,
      maxBuffer: 2 * 1024 * 1024,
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
    (replay.stdout.match(/Missing expected exception\./g) ?? []).length,
    9,
  );
});
