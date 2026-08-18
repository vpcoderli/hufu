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
  + 'writing-ai-requirements-v33-attempt-1-invocation.json';
const successorCorrectionPath =
  'test-results/skills/'
  + 'writing-ai-requirements-v34-v33-prestart-successor-correction.json';
const newestCorrectionPath =
  'test-results/skills/'
  + 'writing-ai-requirements-v35-v33-prestart-successor-correction.json';
const v36CorrectionPath =
  'test-results/skills/'
  + 'writing-ai-requirements-v36-v33-prestart-successor-correction.json';
const v37CorrectionPath =
  'test-results/skills/'
  + 'writing-ai-requirements-v37-v33-prestart-successor-correction.json';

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

test('v33 prestart binds exact authority before its sole evaluator', async (t) => {
  const invocationBytes = await readFile(absolute(invocationPath));
  const invocation = JSON.parse(invocationBytes);
  const successorCorrection = JSON.parse(await readFile(
    absolute(successorCorrectionPath),
  ));
  const newestCorrection = JSON.parse(await readFile(
    absolute(newestCorrectionPath),
  ));
  const v36Correction = JSON.parse(await readFile(
    absolute(v36CorrectionPath),
  ));
  const v37Correction = JSON.parse(await readFile(
    absolute(v37CorrectionPath),
  ));
  const started = Date.parse(invocation.recorded_started_at);
  assert.equal(invocation.evidence_version, 33);
  assert.equal(invocation.attempt, 1);
  assert.equal(invocation.fork_turns, 'none');
  assert.equal(invocation.tool, 'collaboration.spawn_agent');
  assert.equal(invocation.expected_evaluator_attempt_count, 1);
  assert.deepEqual(invocation.expected_focused, {
    tests: 72,
    pass: 72,
    fail: 0,
    skipped: 0,
    todo: 0,
  });
  assert.deepEqual(invocation.expected_full, {
    tests: 741,
    pass: 736,
    fail: 5,
    expected_future_skill_enoent: 5,
    unexpected_failures: 0,
    skipped: 0,
    todo: 0,
  });
  assert.ok(Number.isFinite(started));
  assert.ok((await stat(absolute(invocationPath))).mtimeMs < started);

  const attempts = (await readdir(absolute(
    'test-results/skills/invocations',
  ))).filter(
    (name) => /^writing-ai-requirements-v33-attempt-\d+-invocation\.json$/
      .test(name),
  );
  assert.deepEqual(attempts, [
    'writing-ai-requirements-v33-attempt-1-invocation.json',
  ]);

  const inputs = {
    ...invocation.prestart_inputs,
    ...invocation.frozen_inputs,
    replay_verifier: invocation.replay_verifier,
  };
  assert.equal(Object.keys(invocation.prestart_inputs).length, 21);
  assert.equal(Object.keys(invocation.frozen_inputs).length, 10);
  assert.equal(Object.keys(inputs).length, 32);
  assert.equal(
    new Set(Object.values(inputs).map((record) => record.path)).size,
    32,
  );
  const advancedKeys = new Set([
    'generator',
    'generated_policy_test',
    'matrix_test',
    'dead_export_test',
    'skill_examples_test',
    'artifact_helper_test',
    'prestart_test',
  ]);
  for (const [name, record] of Object.entries(inputs)) {
    if (advancedKeys.has(name)) continue;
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
  assert.equal(successorCorrection.subject_version, 33);
  assert.equal(successorCorrection.successor.version, 34);
  assert.equal(
    successorCorrection.status,
    'historical_prestart_capture_valid_current_contract_advanced',
  );
  assert.ok(Date.parse(successorCorrection.recorded_at) > started);
  assert.deepEqual(
    Object.keys(successorCorrection.original_invocation_records).sort(),
    [...advancedKeys].sort(),
  );
  assert.equal(newestCorrection.subject_version, 33);
  assert.equal(newestCorrection.successor.version, 35);
  assert.equal(
    newestCorrection.status,
    'historical_prestart_capture_valid_current_contract_advanced_again',
  );
  const previousCorrectionBytes = await readFile(absolute(
    newestCorrection.previous_successor_correction.path,
  ));
  assert.equal(
    sha256(previousCorrectionBytes),
    newestCorrection.previous_successor_correction.sha256,
  );
  assert.equal(
    previousCorrectionBytes.length,
    newestCorrection.previous_successor_correction.byte_length,
  );
  assert.equal(
    newestCorrection.previous_successor_records_sha256,
    sha256(Buffer.from(JSON.stringify(
      successorCorrection.successor_advanced_contracts,
    ))),
  );
  assert.equal(v36Correction.subject_version, 33);
  assert.equal(v36Correction.successor.version, 36);
  assert.equal(v36Correction.successor.current_replay_authority, 36);
  const previousV36Bytes = await readFile(absolute(
    v36Correction.previous_successor_correction.path,
  ));
  assert.equal(
    sha256(previousV36Bytes),
    v36Correction.previous_successor_correction.sha256,
  );
  assert.equal(
    previousV36Bytes.length,
    v36Correction.previous_successor_correction.byte_length,
  );
  assert.equal(
    v36Correction.previous_successor_records_sha256,
    sha256(Buffer.from(JSON.stringify(
      newestCorrection.successor_advanced_contracts,
    ))),
  );
  assert.equal(v37Correction.subject_version, 33);
  assert.equal(v37Correction.successor.version, 37);
  assert.equal(v37Correction.successor.current_replay_authority, 37);
  const previousV37Bytes = await readFile(absolute(
    v37Correction.previous_successor_correction.path,
  ));
  assert.equal(
    sha256(previousV37Bytes),
    v37Correction.previous_successor_correction.sha256,
  );
  assert.equal(
    previousV37Bytes.length,
    v37Correction.previous_successor_correction.byte_length,
  );
  assert.equal(
    v37Correction.previous_successor_records_sha256,
    sha256(Buffer.from(JSON.stringify(
      v36Correction.successor_advanced_contracts,
    ))),
  );
  for (const key of advancedKeys) {
    assert.deepEqual(
      successorCorrection.original_invocation_records[key],
      invocation.prestart_inputs[key],
      `original:${key}`,
    );
    const record = v37Correction.successor_advanced_contracts[key];
    const [bytes, metadata] = await Promise.all([
      readFile(absolute(record.path)),
      stat(absolute(record.path)),
    ]);
    assert.equal(sha256(bytes), record.sha256, `successor:${key}`);
    assert.equal(bytes.length, record.byte_length, `successor:${key}`);
    assert.equal(metadata.mtime.toISOString(), record.mtime, `successor:${key}`);
    assert.ok(metadata.mtimeMs > started, `successor:${key}`);
  }

  const verifier = await stableDataUrlModule(invocation.replay_verifier);
  const policy = verifier.frozenRequirementsExecutionPolicy(33);
  assert.equal(policy.version, 33);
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
  for (let version = 2; version <= 32; version += 1) {
    assert.equal(verifier.frozenRequirementsExecutionPolicy(version), undefined);
  }
  const runtime = await verifier.frozenRequirementsRuntime(
    packageRoot,
    33,
    invocation.frozen_inputs,
  );
  t.after(() => rm(runtime.root, { recursive: true, force: true }));
  assert.deepEqual(runtime.closure, invocation.runtime_dependency_closure);
  assert.equal(runtime.closure.length, 8);

  for (const output of [
    invocation.raw_output_path,
    invocation.result_output_path,
    'test-results/skills/writing-ai-requirements-v33.json',
  ]) {
    const metadata = await stat(absolute(output)).catch((error) => {
      assert.equal(error?.code, 'ENOENT', output);
      return undefined;
    });
    if (metadata !== undefined) assert.ok(metadata.mtimeMs > started);
  }
});
