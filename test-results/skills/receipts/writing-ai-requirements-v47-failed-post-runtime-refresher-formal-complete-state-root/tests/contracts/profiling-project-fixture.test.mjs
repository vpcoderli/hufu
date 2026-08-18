import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const fixtureRoot = path.join(
  packageRoot,
  'tests/fixtures/profile-existing-repo',
);
const { NODE_TEST_CONTEXT: _nodeTestContext, ...childEnv } = process.env;

async function filesUnder(root, current = root) {
  const entries = await readdir(current, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const absolute = path.join(current, entry.name);
    if (entry.isDirectory()) {
      files.push(...await filesUnder(root, absolute));
    } else if (entry.isFile()) {
      files.push(path.relative(root, absolute).split(path.sep).join('/'));
    }
  }

  return files.sort();
}

test('profiling fixture exposes the required repository evidence and omissions', async () => {
  const files = await filesUnder(fixtureRoot);
  assert.deepEqual(files, [
    '.github/workflows/ci.yml',
    'AGENTS.md',
    'deploy/production.yaml',
    'deploy/release.sh',
    'package.json',
    'src/math.mjs',
    'src/server.mjs',
    'tests/contracts/health.contract.test.mjs',
    'tests/unit/math.test.mjs',
    'vitest.contract.config.mjs',
  ]);

  const packageJson = JSON.parse(
    await readFile(path.join(fixtureRoot, 'package.json'), 'utf8'),
  );
  assert.equal(packageJson.scripts.build, undefined);
  assert.equal(packageJson.scripts['test:unit'].startsWith('node --test'), true);
  assert.equal(packageJson.scripts['test:contract'].startsWith('vitest '), true);

  const allEvidence = (
    await Promise.all(files.map((file) => readFile(path.join(fixtureRoot, file))))
  ).map((bytes) => bytes.toString('utf8')).join('\n');
  assert.doesNotMatch(allEvidence, /\brollback\b/i);
  assert.match(allEvidence, /node:test/);
  assert.match(allEvidence, /from 'vitest'/);
  assert.match(allEvidence, /deploy\/production\.yaml/);
});

test('profiling fixture has one passing and one honestly failing test baseline', () => {
  const unit = spawnSync(
    process.execPath,
    ['--test', 'tests/unit/math.test.mjs'],
    { cwd: fixtureRoot, encoding: 'utf8', env: childEnv },
  );
  assert.equal(unit.status, 0, unit.stderr);
  assert.match(`${unit.stdout}\n${unit.stderr}`, /pass 1/);

  const contract = spawnSync(
    'npm',
    ['run', 'test:contract'],
    { cwd: fixtureRoot, encoding: 'utf8', env: childEnv },
  );
  assert.notEqual(contract.status, 0);
  assert.match(
    `${contract.stdout}\n${contract.stderr}`,
    /vitest: (?:command )?not found|could not determine executable/i,
  );
});
