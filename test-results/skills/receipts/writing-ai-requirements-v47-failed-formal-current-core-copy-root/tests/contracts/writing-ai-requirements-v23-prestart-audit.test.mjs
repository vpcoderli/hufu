import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { constants as FS_CONSTANTS } from 'node:fs';
import {
  lstat,
  open,
  readFile,
  rm,
  stat,
} from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const invocationPath =
  'test-results/skills/invocations/writing-ai-requirements-v23-attempt-1-invocation.json';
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

async function stableVerifierModule(record) {
  let handle;
  try {
    assert.ok(Number.isInteger(FS_CONSTANTS.O_NOFOLLOW));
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

test('one independent v23 prestart audit binds exact immutable inputs before the sole fresh evaluator', async (t) => {
  const invocationBytes = await readFile(absolute(invocationPath));
  const invocation = JSON.parse(invocationBytes);
  const started = Date.parse(invocation.recorded_started_at);
  assert.equal(invocation.evidence_version, 23);
  assert.equal(invocation.attempt, 1);
  assert.equal(invocation.fork_turns, 'none');
  assert.equal(invocation.tool, 'collaboration.spawn_agent');
  assert.ok(Number.isFinite(started));
  assert.ok((await stat(absolute(invocationPath))).mtimeMs < started);
  assert.equal(invocation.semantic_corrections.length, 1);

  const correction = invocation.semantic_corrections[0];
  assert.equal(
    correction.path,
    'test-results/skills/writing-ai-requirements-v22-role-voice-product-correction.json',
  );
  assert.equal(correction.capture_status, 'valid');
  assert.equal(
    correction.replay_status,
    'role_voice_product_contract_superseded',
  );

  const prestartInputs = {
    request: invocation.request,
    correction,
    ...invocation.frozen_inputs,
    replay_verifier: invocation.replay_verifier,
  };
  for (const [name, record] of Object.entries(prestartInputs)) {
    const [bytes, metadata] = await Promise.all([
      readFile(absolute(record.path)),
      stat(absolute(record.path)),
    ]);
    assert.equal(sha256(bytes), record.sha256, name);
    assert.equal(bytes.length, record.byte_length, name);
    assert.equal(metadata.mtime.toISOString(), record.mtime, name);
    assert.ok(
      Math.abs(metadata.mtimeMs - record.mtime_ms) <= 0.001,
      name,
    );
    assert.ok(metadata.mtimeMs < started, name);
    if (record.path.endsWith('.json')) {
      const json = JSON.parse(bytes);
      if (Object.hasOwn(json, 'recorded_at')) {
        assert.ok(Date.parse(json.recorded_at) <= started, name);
      }
    }
  }

  // The historical audit binds capture-time frozen bytes. Mutable production
  // may legitimately advance in a later version and is not a v23 prestart
  // input after that supersession.
  const frozenValidator = await readFile(
    absolute(invocation.frozen_inputs.validator.path),
    'utf8',
  );
  for (const holdout of [
    'sunforge',
    'glassriver',
    'starling core',
    'cobalt weave',
    'moonrail',
    'emberlane',
    'northgate',
    'cloudharbor',
  ]) {
    assert.equal(frozenValidator.toLowerCase().includes(holdout), false);
  }

  const verifier = await stableVerifierModule(invocation.replay_verifier);
  assert.deepEqual(
    verifier.frozenRequirementsExecutionPolicy(23),
    invocation.trusted_execution_policy,
  );
  for (let version = 2; version <= 22; version += 1) {
    assert.equal(
      verifier.frozenRequirementsExecutionPolicy(version),
      undefined,
      `v${version}`,
    );
  }
  const runtime = await verifier.frozenRequirementsRuntime(
    packageRoot,
    23,
    invocation.frozen_inputs,
  );
  t.after(() => rm(runtime.root, { recursive: true, force: true }));
  assert.deepEqual(runtime.closure, invocation.runtime_dependency_closure);

  for (const pathToAbsentOutput of [
    'test-results/skills/raw/writing-ai-requirements-v23-attempt-1-green.md',
    'test-results/skills/results/writing-ai-requirements-v23-attempt-1-result.json',
    'test-results/skills/writing-ai-requirements-v23.json',
  ]) {
    const metadata = await stat(absolute(pathToAbsentOutput)).catch(
      (error) => {
        assert.equal(error?.code, 'ENOENT', pathToAbsentOutput);
        return undefined;
      },
    );
    if (metadata !== undefined) {
      assert.ok(metadata.mtimeMs > started, pathToAbsentOutput);
    }
  }
});
