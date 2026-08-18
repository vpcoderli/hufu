import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { constants as FS_CONSTANTS } from 'node:fs';
import {
  lstat,
  open,
  readFile,
  realpath,
  rm,
  stat,
} from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const invocationPath =
  'test-results/skills/invocations/writing-ai-requirements-v25-attempt-1-invocation.json';
const productionBindings = {
  skill: 'skills/writing-ai-requirements/SKILL.md',
  schema: 'schemas/requirements.schema.json',
  validator: 'lib/requirements.mjs',
  manifest: 'lib/manifest.mjs',
  approval_transaction: 'lib/approval-transaction.mjs',
  graph: 'lib/graph.mjs',
  router: 'lib/router.mjs',
  frontmatter: 'lib/frontmatter.mjs',
  project_profile: 'lib/project-profile.mjs',
  cli: 'scripts/artifact-graph.mjs',
};

function absolute(relative) {
  return path.join(packageRoot, relative);
}

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function sameStableMetadata(left, right) {
  return (
    left.dev === right.dev
    && left.ino === right.ino
    && left.size === right.size
    && Math.abs(left.mtimeMs - right.mtimeMs) <= 0.001
  );
}

async function stableDataUrlModule(record) {
  let handle;
  try {
    assert.ok(Number.isInteger(FS_CONSTANTS.O_NOFOLLOW));
    const rootRealPath = await realpath(packageRoot);
    const parentRealPath = await realpath(path.dirname(absolute(record.path)));
    const relativeParent = path.relative(rootRealPath, parentRealPath);
    assert.equal(
      relativeParent === ''
      || (
        relativeParent !== '..'
        && !relativeParent.startsWith(`..${path.sep}`)
        && !path.isAbsolute(relativeParent)
      ),
      true,
    );
    const before = await lstat(absolute(record.path));
    assert.equal(before.isFile(), true);
    assert.equal(before.isSymbolicLink(), false);
    handle = await open(
      absolute(record.path),
      FS_CONSTANTS.O_RDONLY | FS_CONSTANTS.O_NOFOLLOW,
    );
    const opened = await handle.stat();
    assert.equal(sameStableMetadata(before, opened), true);
    const bytes = await handle.readFile();
    const afterRead = await handle.stat();
    const finalPath = await lstat(absolute(record.path));
    assert.equal(sameStableMetadata(opened, afterRead), true);
    assert.equal(sameStableMetadata(afterRead, finalPath), true);
    assert.equal(await realpath(path.dirname(absolute(record.path))), parentRealPath);
    assert.equal(sha256(bytes), record.sha256);
    assert.equal(bytes.length, record.byte_length);
    assert.equal(afterRead.mtime.toISOString(), record.mtime);
    assert.ok(Math.abs(afterRead.mtimeMs - record.mtime_ms) <= 0.001);
    await handle.close();
    handle = undefined;
    return import(`data:text/javascript;base64,${bytes.toString('base64')}`);
  } finally {
    await handle?.close().catch(() => {});
  }
}

test('v25 prestart audit freezes exact inputs before the sole fresh evaluator', async (t) => {
  const invocationBytes = await readFile(absolute(invocationPath));
  const invocation = JSON.parse(invocationBytes);
  const started = Date.parse(invocation.recorded_started_at);
  assert.equal(invocation.evidence_version, 25);
  assert.equal(invocation.attempt, 1);
  assert.equal(invocation.fork_turns, 'none');
  assert.equal(invocation.tool, 'collaboration.spawn_agent');
  assert.ok(Number.isFinite(started));
  assert.ok((await stat(absolute(invocationPath))).mtimeMs < started);

  const prestartInputs = {
    request: invocation.request,
    correction: invocation.semantic_corrections[0],
    red_evidence: invocation.red_evidence,
    matrix_test: invocation.matrix_test,
    ...invocation.frozen_inputs,
    replay_verifier: invocation.replay_verifier,
  };
  for (const [name, record] of Object.entries(prestartInputs)) {
    const historicalPath = name === 'matrix_test'
      ? 'test-results/skills/snapshots/'
        + 'writing-ai-requirements-v25-clause-protocol-matrix.test.mjs'
      : record.path;
    const [bytes, metadata] = await Promise.all([
      readFile(absolute(historicalPath)),
      stat(absolute(historicalPath)),
    ]);
    assert.equal(sha256(bytes), record.sha256, name);
    assert.equal(bytes.length, record.byte_length, name);
    assert.equal(metadata.mtime.toISOString(), record.mtime, name);
    assert.ok(Math.abs(metadata.mtimeMs - record.mtime_ms) <= 0.001, name);
    assert.ok(metadata.mtimeMs < started, name);
    if (record.path.endsWith('.json')) {
      const json = JSON.parse(bytes);
      if (Object.hasOwn(json, 'recorded_at')) {
        assert.ok(Date.parse(json.recorded_at) <= started, name);
      }
    }
  }

  for (const [key, record] of Object.entries(invocation.frozen_inputs)) {
    if (key === 'scenario') continue;
    assert.match(
      record.path,
      /^test-results\/skills\/snapshots\/writing-ai-requirements-v25-/,
      key,
    );
  }

  const correction = JSON.parse(await readFile(
    absolute(invocation.semantic_corrections[0].path),
  ));
  assert.equal(
    correction.capture_status,
    'historical_observation_preserved',
  );
  assert.equal(correction.replay_status, 'nonreplayable_original_red');
  assert.equal(correction.historical_files_modified, 0);
  assert.equal(correction.corrected_evidence_version, 24);

  const verifier = await stableDataUrlModule(invocation.replay_verifier);
  assert.deepEqual(
    verifier.frozenRequirementsExecutionPolicy(25),
    invocation.trusted_execution_policy,
  );
  for (let version = 2; version <= 24; version += 1) {
    assert.equal(verifier.frozenRequirementsExecutionPolicy(version), undefined);
  }
  const runtime = await verifier.frozenRequirementsRuntime(
    packageRoot,
    25,
    invocation.frozen_inputs,
  );
  t.after(() => rm(runtime.root, { recursive: true, force: true }));
  assert.deepEqual(runtime.closure, invocation.runtime_dependency_closure);

  for (const absentOutput of [
    'test-results/skills/raw/writing-ai-requirements-v25-attempt-1-green.md',
    'test-results/skills/results/writing-ai-requirements-v25-attempt-1-result.json',
    'test-results/skills/writing-ai-requirements-v25.json',
  ]) {
    const metadata = await stat(absolute(absentOutput)).catch((error) => {
      assert.equal(error?.code, 'ENOENT', absentOutput);
      return undefined;
    });
    if (metadata !== undefined) assert.ok(metadata.mtimeMs > started);
  }
});
