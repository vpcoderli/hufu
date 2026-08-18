import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { constants as FS_CONSTANTS } from 'node:fs';
import {
  lstat,
  open,
  readFile,
  readdir,
  realpath,
  rm,
  stat,
} from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const invocationPath =
  'test-results/skills/invocations/'
  + 'writing-ai-requirements-v30-attempt-1-invocation.json';
const successorCorrectionPath =
  'test-results/skills/'
  + 'writing-ai-requirements-v31-v30-prestart-successor-correction.json';

function absolute(relative) {
  return path.join(packageRoot, relative);
}

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function contained(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative === ''
    || (
      relative !== '..'
      && !relative.startsWith(`..${path.sep}`)
      && !path.isAbsolute(relative)
    );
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
    const target = absolute(record.path);
    const parentRealPath = await realpath(path.dirname(target));
    assert.equal(contained(rootRealPath, parentRealPath), true);
    const before = await lstat(target);
    assert.equal(before.isFile(), true);
    assert.equal(before.isSymbolicLink(), false);
    handle = await open(
      target,
      FS_CONSTANTS.O_RDONLY | FS_CONSTANTS.O_NOFOLLOW,
    );
    const opened = await handle.stat();
    assert.equal(sameStableMetadata(before, opened), true);
    const bytes = await handle.readFile();
    const afterRead = await handle.stat();
    const finalPath = await lstat(target);
    assert.equal(sameStableMetadata(opened, afterRead), true);
    assert.equal(sameStableMetadata(afterRead, finalPath), true);
    assert.equal(await realpath(path.dirname(target)), parentRealPath);
    assert.equal(sha256(bytes), record.sha256);
    assert.equal(bytes.length, record.byte_length);
    assert.equal(afterRead.mtime.toISOString(), record.mtime);
    assert.ok(Math.abs(afterRead.mtimeMs - record.mtime_ms) <= 0.001);
    await handle.close();
    handle = undefined;
    return import(
      `data:text/javascript;base64,${bytes.toString('base64')}`
    );
  } finally {
    await handle?.close().catch(() => {});
  }
}

test('v30 prestart retains exact immutable authority after its v31 successor', async (t) => {
  const invocationBytes = await readFile(absolute(invocationPath));
  const invocation = JSON.parse(invocationBytes);
  const successorCorrection = JSON.parse(
    await readFile(absolute(successorCorrectionPath)),
  );
  const started = Date.parse(invocation.recorded_started_at);
  assert.equal(invocation.evidence_version, 30);
  assert.equal(invocation.attempt, 1);
  assert.equal(invocation.fork_turns, 'none');
  assert.equal(invocation.tool, 'collaboration.spawn_agent');
  assert.equal(invocation.expected_evaluator_attempt_count, 1);
  assert.ok(Number.isFinite(started));
  assert.ok((await stat(absolute(invocationPath))).mtimeMs < started);

  const attempts = (await readdir(absolute(
    'test-results/skills/invocations',
  ))).filter(
    (name) => /^writing-ai-requirements-v30-attempt-\d+-invocation\.json$/
      .test(name),
  );
  assert.deepEqual(attempts, [
    'writing-ai-requirements-v30-attempt-1-invocation.json',
  ]);

  const immutablePrestartInputs = {
    request: invocation.request,
    scenario: invocation.scenario,
    red_stability_correction: invocation.red_stability_correction,
    red_rebound: invocation.red_rebound,
    red_evidence: invocation.red_evidence,
    pre_evaluator_green: invocation.pre_evaluator_green,
    frozen_runtime_record: invocation.frozen_runtime_record,
    matrix_test: invocation.matrix_test,
    security_test: invocation.security_test,
    history_correction: invocation.history_correction,
    ...invocation.frozen_inputs,
    replay_verifier: invocation.replay_verifier,
  };
  assert.equal(Object.keys(immutablePrestartInputs).length, 21);
  for (const [name, record] of Object.entries(immutablePrestartInputs)) {
    const [bytes, metadata] = await Promise.all([
      readFile(absolute(record.path)),
      stat(absolute(record.path)),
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
  assert.equal(Object.keys(invocation.frozen_inputs).length, 10);
  assert.equal(successorCorrection.evidence_version, 31);
  assert.equal(successorCorrection.subject_version, 30);
  assert.equal(
    successorCorrection.status,
    'historical_prestart_capture_valid_current_contract_advanced',
  );
  assert.equal(
    successorCorrection.original_invocation.path,
    invocationPath,
  );
  assert.equal(
    successorCorrection.original_invocation.recorded_started_at,
    invocation.recorded_started_at,
  );
  for (const name of [
    'dead_export_test',
    'skill_examples_test',
    'artifact_helper_test',
    'prestart_test',
  ]) {
    assert.deepEqual(
      invocation[name],
      successorCorrection.successor_advanced_contracts[name],
      name,
    );
    assert.ok(
      (await stat(absolute(invocation[name].path))).mtimeMs > started,
      name,
    );
  }

  const verifier = await stableDataUrlModule(invocation.replay_verifier);
  const policy = verifier.frozenRequirementsExecutionPolicy(30);
  assert.equal(policy.version, 30);
  assert.equal(Object.keys(policy.inputs).length, 10);
  assert.equal(Object.keys(policy.runtime_bundle).length, 8);
  const policyBytes = Buffer.from(JSON.stringify(policy));
  assert.equal(
    sha256(policyBytes),
    invocation.trusted_execution_policy.json_sha256,
  );
  assert.equal(
    policyBytes.length,
    invocation.trusted_execution_policy.json_byte_length,
  );
  for (let version = 2; version <= 29; version += 1) {
    assert.equal(verifier.frozenRequirementsExecutionPolicy(version), undefined);
  }
  const runtime = await verifier.frozenRequirementsRuntime(
    packageRoot,
    30,
    invocation.frozen_inputs,
  );
  t.after(() => rm(runtime.root, { recursive: true, force: true }));
  assert.deepEqual(runtime.closure, invocation.runtime_dependency_closure);
  assert.equal(runtime.closure.length, 8);

  for (const output of [
    'test-results/skills/raw/'
      + 'writing-ai-requirements-v30-attempt-1-green.md',
    'test-results/skills/results/'
      + 'writing-ai-requirements-v30-attempt-1-result.json',
    'test-results/skills/writing-ai-requirements-v30.json',
  ]) {
    const metadata = await stat(absolute(output)).catch((error) => {
      assert.equal(error?.code, 'ENOENT', output);
      return undefined;
    });
    if (metadata !== undefined) assert.ok(metadata.mtimeMs > started);
  }
});
