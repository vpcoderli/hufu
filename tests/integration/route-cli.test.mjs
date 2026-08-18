import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  cp,
  mkdtemp,
  readFile,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const cli = fileURLToPath(
  new URL('../../scripts/artifact-graph.mjs', import.meta.url),
);
const staleArchitectureFixture = fileURLToPath(
  new URL('../fixtures/route-stale-architecture', import.meta.url),
);

function run(args, cwd = packageRoot) {
  return spawnSync(process.execPath, [cli, ...args], {
    cwd,
    encoding: 'utf8',
  });
}

function runAbsoluteLauncher(args, cwd) {
  return spawnSync(cli, args, {
    cwd,
    encoding: 'utf8',
  });
}

async function currentRouteFixture(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ai-sdlc-route-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await cp(staleArchitectureFixture, root, { recursive: true });
  const manifestPath = path.join(root, '.ai-sdlc', 'manifest.json');
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  manifest.approvals[0].reason = 'fixture approval';
  await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  return root;
}

test('route blocks a legacy current upstream without a Machine projection', async (t) => {
  const fixture = await currentRouteFixture(t);
  const result = run(['route', fixture]);
  assert.equal(result.status, 1, result.stderr);
  assert.equal(result.stderr, '');
  const route = JSON.parse(result.stdout);
  assert.deepEqual(
    {
      ok: route.ok,
      blocked: route.blocked,
      action: route.action,
      next_skill: route.next_skill,
      reason_code: route.reason_code,
      selected_artifact_ids: route.selected_artifact_ids,
    },
    {
      ok: false,
      blocked: true,
      action: 'blocked',
      next_skill: null,
      reason_code: 'ARTIFACT_CATALOG_INVALID',
      selected_artifact_ids: ['ARCH-ROUTE-001'],
    },
  );
  assert.equal(
    route.diagnostics.some(
      (item) => (
        item.code === 'ARTIFACT_CATALOG_INVALID'
        && item.blocking === true
      ),
    ),
    true,
  );
});

test('route usage errors exit 2 without a stack', () => {
  const result = run(['route']);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /^Usage:\n/);
  assert.doesNotMatch(result.stderr, /\n\s+at\s/);
});

test('route returns blocked JSON and nonzero for a missing project root', () => {
  const result = run([
    'route',
    '/definitely/missing/ai-sdlc-route-project',
  ]);
  assert.equal(result.status, 1);
  assert.equal(result.stderr, '');
  const route = JSON.parse(result.stdout);
  assert.equal(route.ok, false);
  assert.equal(route.blocked, true);
  assert.equal(route.action, 'blocked');
  assert.equal(route.reason_code, 'PROJECT_ROOT_UNAVAILABLE');
  assert.equal(
    route.diagnostics.some(
      (item) => item.code === 'PROJECT_ROOT_UNAVAILABLE',
    ),
    true,
  );
  const diagnostic = route.diagnostics.find(
    (item) => item.code === route.reason_code && item.blocking,
  );
  assert.notEqual(diagnostic, undefined);
});

test('package exposes an executable artifact-graph bin', async () => {
  const packageJson = JSON.parse(
    await readFile(`${packageRoot}/package.json`, 'utf8'),
  );
  const packageLock = JSON.parse(
    await readFile(`${packageRoot}/package-lock.json`, 'utf8'),
  );
  assert.deepEqual(packageJson.bin, {
    'artifact-graph': 'scripts/artifact-graph.mjs',
  });
  assert.deepEqual(packageLock.packages[''].bin, packageJson.bin);
  const launcher = await stat(cli);
  assert.notEqual(launcher.mode & 0o111, 0);
});

test('absolute package launcher routes dot from the target project cwd', async (t) => {
  const fixture = await currentRouteFixture(t);
  const result = runAbsoluteLauncher(['route', '.'], fixture);
  assert.equal(result.status, 1, result.stderr);
  assert.equal(result.stderr, '');
  const route = JSON.parse(result.stdout);
  assert.equal(route.next_skill, null);
  assert.equal(route.reason_code, 'ARTIFACT_CATALOG_INVALID');
  assert.deepEqual(route.selected_artifact_ids, ['ARCH-ROUTE-001']);
});
