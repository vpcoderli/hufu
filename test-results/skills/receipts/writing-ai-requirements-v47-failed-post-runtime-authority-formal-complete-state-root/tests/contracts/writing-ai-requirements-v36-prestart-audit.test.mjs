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
  + 'writing-ai-requirements-v36-attempt-1-invocation.json';
const successorCorrectionPath =
  'test-results/skills/'
  + 'writing-ai-requirements-v37-v36-prestart-successor-correction.json';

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

async function assertIdentity(name, record, started) {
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

test('v36 prestart binds exact authority before its sole evaluator', async (t) => {
  const invocationBytes = await readFile(absolute(invocationPath));
  const invocation = JSON.parse(invocationBytes);
  const successorCorrection = JSON.parse(await readFile(
    absolute(successorCorrectionPath),
  ));
  const started = Date.parse(invocation.recorded_started_at);
  assert.equal(invocation.evidence_version, 36);
  assert.equal(invocation.attempt, 1);
  assert.equal(invocation.fork_turns, 'none');
  assert.equal(invocation.tool, 'collaboration.spawn_agent');
  assert.equal(invocation.expected_evaluator_attempt_count, 1);
  assert.deepEqual(invocation.expected_focused, {
    tests: 86,
    pass: 86,
    fail: 0,
    skipped: 0,
    todo: 0,
  });
  assert.deepEqual(invocation.expected_full, {
    tests: 860,
    pass: 855,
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
    (name) => /^writing-ai-requirements-v36-attempt-\d+-invocation\.json$/
      .test(name),
  );
  assert.deepEqual(attempts, [
    'writing-ai-requirements-v36-attempt-1-invocation.json',
  ]);

  assert.equal(Object.keys(invocation.prestart_inputs).length, 28);
  assert.equal(Object.keys(invocation.frozen_inputs).length, 10);
  const inputs = {
    ...invocation.prestart_inputs,
    ...invocation.frozen_inputs,
    replay_verifier: invocation.replay_verifier,
  };
  assert.equal(Object.keys(inputs).length, 39);
  assert.equal(
    new Set(Object.values(inputs).map((record) => record.path)).size,
    39,
  );
  const advancedKeys = new Set([
    'generator',
    'own_key_test',
    'morphology_test',
    'quality_test',
    'matrix_test',
    'dead_export_test',
    'prestart_test',
  ]);
  await Promise.all(Object.entries(inputs)
    .filter(([name]) => !advancedKeys.has(name))
    .map(([name, record]) => assertIdentity(name, record, started)));
  assert.equal(successorCorrection.subject_version, 36);
  assert.equal(successorCorrection.successor.version, 37);
  assert.equal(successorCorrection.successor.current_replay_authority, 37);
  assert.deepEqual(
    Object.keys(successorCorrection.original_invocation_records).sort(),
    [...advancedKeys].sort(),
  );
  for (const key of advancedKeys) {
    assert.deepEqual(
      successorCorrection.original_invocation_records[key],
      invocation.prestart_inputs[key],
      `original:${key}`,
    );
    const record = successorCorrection.successor_advanced_contracts[key];
    const [bytes, metadata] = await Promise.all([
      readFile(absolute(record.path)),
      stat(absolute(record.path)),
    ]);
    assert.equal(sha256(bytes), record.sha256, `successor:${key}`);
    assert.equal(bytes.length, record.byte_length, `successor:${key}`);
    assert.equal(metadata.mtime.toISOString(), record.mtime, `successor:${key}`);
    assert.ok(
      Math.abs(metadata.mtimeMs - record.mtime_ms) <= 0.001,
      `successor:${key}`,
    );
    assert.ok(metadata.mtimeMs > started, `successor:${key}`);
  }

  assert.deepEqual(
    invocation.runtime_dependency_closure,
    [
      'lib/approval-transaction.mjs',
      'lib/frontmatter.mjs',
      'lib/graph.mjs',
      'lib/manifest.mjs',
      'lib/project-profile.mjs',
      'lib/requirements.mjs',
      'lib/router.mjs',
      'scripts/artifact-graph.mjs',
    ],
  );
  assert.equal(Object.keys(invocation.generation_sources).length, 2);
  assert.deepEqual(
    invocation.generation_sources.policy,
    invocation.prestart_inputs.policy,
  );
  assert.deepEqual(
    invocation.generation_sources.generator,
    invocation.prestart_inputs.generator,
  );

  const verifier = await stableDataUrlModule(invocation.replay_verifier);
  const policy = verifier.frozenRequirementsExecutionPolicy(36);
  assert.equal(policy.version, 36);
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
  for (let version = 2; version <= 35; version += 1) {
    assert.equal(verifier.frozenRequirementsExecutionPolicy(version), undefined);
  }
  const runtime = await verifier.frozenRequirementsRuntime(
    packageRoot,
    36,
    invocation.frozen_inputs,
  );
  t.after(() => rm(runtime.root, { recursive: true, force: true }));
  assert.deepEqual(runtime.closure, invocation.runtime_dependency_closure);

  const v35Archive = JSON.parse(await readFile(absolute(
    invocation.prestart_inputs.v35_red_archive_manifest.path,
  )));
  const ownKeyArchive = JSON.parse(await readFile(absolute(
    invocation.prestart_inputs.own_key_red_archive_manifest.path,
  )));
  assert.deepEqual(v35Archive.expected, {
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
  assert.equal(ownKeyArchive.expected.tests, 10);
  assert.equal(ownKeyArchive.expected.pass, 1);
  assert.equal(ownKeyArchive.expected.fail, 9);
  assert.equal(ownKeyArchive.expected.skipped, 0);
  assert.equal(ownKeyArchive.expected.todo, 0);

  const correction = JSON.parse(await readFile(absolute(
    invocation.prestart_inputs.v35_red_successor_correction.path,
  )));
  for (const record of Object.values(correction.immutable_v35)) {
    const bytes = await readFile(absolute(record.path));
    assert.equal(sha256(bytes), record.sha256, record.path);
    assert.equal(bytes.length, record.byte_length, record.path);
  }
  for (let version = 31; version <= 35; version += 1) {
    const key = `v${version}_history_correction`;
    const historical = JSON.parse(await readFile(absolute(
      invocation.prestart_inputs[key].path,
    )));
    assert.equal(historical.subject_version, version);
    assert.equal(historical.successor.version, 36);
    assert.equal(historical.successor.current_replay_authority, 36);
    assert.equal(historical.successor.historical_replay_authority, version);
  }

  for (const output of [
    invocation.raw_output_path,
    invocation.result_output_path,
    'test-results/skills/writing-ai-requirements-v36.json',
  ]) {
    const metadata = await stat(absolute(output)).catch((error) => {
      assert.equal(error?.code, 'ENOENT', output);
      return undefined;
    });
    if (metadata !== undefined) assert.ok(metadata.mtimeMs > started);
  }
});
