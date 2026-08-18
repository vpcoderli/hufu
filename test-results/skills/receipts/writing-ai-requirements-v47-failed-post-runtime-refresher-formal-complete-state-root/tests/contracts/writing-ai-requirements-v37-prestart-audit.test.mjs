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
  + 'writing-ai-requirements-v37-attempt-1-invocation.json';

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
  return left.dev === right.dev
    && left.ino === right.ino
    && left.size === right.size
    && Math.abs(left.mtimeMs - right.mtimeMs) <= 0.001;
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
    const value = JSON.parse(bytes);
    if (Object.hasOwn(value, 'recorded_at')) {
      assert.ok(Date.parse(value.recorded_at) <= started, name);
    }
  }
}

test('v37 prestart binds exact authority before its sole evaluator', async (t) => {
  const invocationBytes = await readFile(absolute(invocationPath));
  const invocation = JSON.parse(invocationBytes);
  const started = Date.parse(invocation.recorded_started_at);
  assert.equal(invocation.evidence_version, 37);
  assert.equal(invocation.attempt, 1);
  assert.equal(invocation.fork_turns, 'none');
  assert.equal(invocation.tool, 'collaboration.spawn_agent');
  assert.equal(invocation.expected_evaluator_attempt_count, 1);
  assert.deepEqual(invocation.expected_focused, {
    tests: 114,
    pass: 114,
    fail: 0,
    skipped: 0,
    todo: 0,
  });
  assert.deepEqual(invocation.expected_full, {
    tests: 910,
    pass: 905,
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
    (name) => /^writing-ai-requirements-v37-attempt-\d+-invocation\.json$/
      .test(name),
  );
  assert.deepEqual(attempts, [
    'writing-ai-requirements-v37-attempt-1-invocation.json',
  ]);

  assert.equal(Object.keys(invocation.prestart_inputs).length, 35);
  assert.equal(Object.keys(invocation.frozen_inputs).length, 10);
  const inputs = {
    ...invocation.prestart_inputs,
    ...invocation.frozen_inputs,
    replay_verifier: invocation.replay_verifier,
  };
  assert.equal(Object.keys(inputs).length, 46);
  assert.equal(
    new Set(Object.values(inputs).map((record) => record.path)).size,
    46,
  );
  await Promise.all(
    Object.entries(inputs).map(
      ([name, record]) => assertIdentity(name, record, started),
    ),
  );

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
  assert.deepEqual(
    invocation.generation_sources.policy,
    invocation.prestart_inputs.policy,
  );
  assert.deepEqual(
    invocation.generation_sources.generator,
    invocation.prestart_inputs.generator,
  );

  const verifier = await stableDataUrlModule(invocation.replay_verifier);
  const policy = verifier.frozenRequirementsExecutionPolicy(37);
  assert.equal(policy.version, 37);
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
  for (let version = 2; version <= 36; version += 1) {
    assert.equal(verifier.frozenRequirementsExecutionPolicy(version), undefined);
  }
  const runtime = await verifier.frozenRequirementsRuntime(
    packageRoot,
    37,
    invocation.frozen_inputs,
  );
  t.after(() => rm(runtime.root, { recursive: true, force: true }));
  assert.deepEqual(runtime.closure, invocation.runtime_dependency_closure);

  const redArchive = JSON.parse(await readFile(absolute(
    invocation.prestart_inputs.red_archive_manifest.path,
  )));
  assert.deepEqual(
    {
      tests: redArchive.expected.tests,
      pass: redArchive.expected.pass,
      fail: redArchive.expected.fail,
      skipped: redArchive.expected.skipped,
      todo: redArchive.expected.todo,
      failing_subtests: redArchive.expected.failing_subtests,
    },
    {
      tests: 20,
      pass: 1,
      fail: 19,
      skipped: 0,
      todo: 0,
      failing_subtests: redArchive.expected.failing_subtests,
    },
  );
  assert.equal(redArchive.expected.failing_subtests.length, 19);
  assert.deepEqual(redArchive.expected.passing_subtests, [
    'the ordinary current policy remains a valid control',
  ]);

  for (let version = 31; version <= 36; version += 1) {
    const correction = JSON.parse(await readFile(absolute(
      invocation.prestart_inputs[`v${version}_history_correction`].path,
    )));
    assert.equal(correction.subject_version, version);
    assert.equal(correction.successor.version, 37);
    assert.equal(correction.successor.current_replay_authority, 37);
    assert.equal(correction.successor.historical_replay_authority, version);
  }

  for (const output of [
    invocation.raw_output_path,
    invocation.result_output_path,
    'test-results/skills/writing-ai-requirements-v37.json',
  ]) {
    const metadata = await stat(absolute(output)).catch((error) => {
      assert.equal(error?.code, 'ENOENT', output);
      return undefined;
    });
    if (metadata !== undefined) assert.ok(metadata.mtimeMs > started);
  }
});
