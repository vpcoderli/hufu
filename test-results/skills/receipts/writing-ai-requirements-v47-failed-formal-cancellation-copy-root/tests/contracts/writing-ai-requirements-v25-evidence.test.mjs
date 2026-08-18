import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { constants as FS_CONSTANTS } from 'node:fs';
import {
  lstat,
  mkdir,
  mkdtemp,
  open,
  readFile,
  realpath,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import Ajv2020 from 'ajv/dist/2020.js';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const paths = {
  evidence: 'test-results/skills/writing-ai-requirements-v25.json',
  invocation:
    'test-results/skills/invocations/writing-ai-requirements-v25-attempt-1-invocation.json',
  raw:
    'test-results/skills/raw/writing-ai-requirements-v25-attempt-1-green.md',
  result:
    'test-results/skills/results/writing-ai-requirements-v25-attempt-1-result.json',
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

function isContained(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative === ''
    || (
      relative !== '..'
      && !relative.startsWith(`..${path.sep}`)
      && !path.isAbsolute(relative)
    );
}

async function loadStableDataUrlModule(record) {
  let handle;
  try {
    assert.ok(Number.isInteger(FS_CONSTANTS.O_NOFOLLOW));
    const rootRealPath = await realpath(packageRoot);
    const target = absolute(record.path);
    const parentRealPath = await realpath(path.dirname(target));
    assert.equal(isContained(rootRealPath, parentRealPath), true);
    const before = await lstat(target);
    assert.equal(before.isFile(), true);
    assert.equal(before.isSymbolicLink(), false);
    handle = await open(
      target,
      FS_CONSTANTS.O_RDONLY | FS_CONSTANTS.O_NOFOLLOW,
    );
    const opened = await handle.stat();
    assert.equal(opened.isFile(), true);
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
    return import(`data:text/javascript;base64,${bytes.toString('base64')}`);
  } finally {
    await handle?.close().catch(() => {});
  }
}

function artifactsFrom(response) {
  return [
    ...response.matchAll(
      /(?:^|\n)BEGIN_ARTIFACT\n([\s\S]*?)\nEND_ARTIFACT(?:\n|$)/g,
    ),
  ].map((match) => match[1].replace(
    /^PATH: \.ai-sdlc\/artifacts\/[A-Z0-9-]+\.md\n/,
    '',
  ));
}

function resolveArtifact(source, validator) {
  const machine = structuredClone(validator.parseRequirements(source));
  machine.assumptions = machine.assumptions.map((item) => ({
    ...item,
    blocking: false,
    source_state: item.source_state === 'unknown'
      ? 'approved'
      : item.source_state,
  }));
  machine.blocking_questions = [];
  machine.requirements[0].blocking = false;
  machine.requirements[0].source_state = 'approved';
  return source.replace(
    /(## Machine Requirements\s+```json\s+)[\s\S]*?(\s+```)/,
    (_, prefix, suffix) => (
      `${prefix}${JSON.stringify(machine, null, 2)}${suffix}`
    ),
  );
}

async function installProfile(root, runner) {
  const profileRaw = await readFile(absolute(
    'test-results/skills/raw/profiling-project-v9-green.md',
  ), 'utf8');
  const [profile] = artifactsFrom(profileRaw);
  assert.notEqual(profile, undefined);
  const profilePath = path.join(
    root,
    '.ai-sdlc',
    'artifacts',
    'PROF-SYS-001.md',
  );
  await writeFile(
    profilePath,
    profile.replace(
      'project_id: profile-existing-repo-fixture',
      'project_id: orders',
    ),
  );
  const registered = runner(['register', root, profilePath]);
  assert.equal(registered.status, 0, registered.stderr);
}

async function executeExactFiveLifecycle(
  t,
  runtime,
  frozenInputs,
  raw,
  expectedIds,
) {
  const artifacts = artifactsFrom(raw);
  assert.equal(artifacts.length, 5);
  const schema = JSON.parse(await readFile(
    absolute(frozenInputs.schema.path),
    'utf8',
  ));
  const validateSchema = new Ajv2020({
    allErrors: true,
    strict: false,
  }).compile(schema);
  const ids = artifacts.map((artifact) => {
    const { attributes, document } =
      runtime.validator.assertValidRequirementsArtifactSource(artifact);
    assert.equal(
      validateSchema(document),
      true,
      JSON.stringify(validateSchema.errors),
    );
    assert.equal(document.requirements.length, 1);
    assert.equal(
      document.requirements[0].requirement_id,
      attributes.artifact_id,
    );
    return attributes.artifact_id;
  });
  assert.deepEqual(ids, expectedIds);
  assert.equal(new Set(ids).size, 5);

  const project = await mkdtemp(path.join(
    os.tmpdir(),
    'ai-sdlc-v25-exact-five-',
  ));
  t.after(() => rm(project, { recursive: true, force: true }));
  const runner = runtime.run;
  assert.equal(runner(['init', project, 'orders']).status, 0);
  await mkdir(path.join(project, '.ai-sdlc', 'artifacts'), {
    recursive: true,
  });
  await installProfile(project, runner);
  const files = new Map();
  for (const [index, artifact] of artifacts.entries()) {
    const id = ids[index];
    const file = path.join(
      project,
      '.ai-sdlc',
      'artifacts',
      `${id}.md`,
    );
    await writeFile(file, artifact);
    files.set(id, file);
    const registered = runner(['register', project, file]);
    assert.equal(registered.status, 0, registered.stderr);
  }

  const routed = JSON.parse(runner(['route', project]).stdout);
  assert.equal(routed.action, 'request-approval');
  assert.deepEqual(routed.selected_artifact_ids, [...ids].sort());
  assert.equal(
    JSON.parse(runner(['coverage', project]).stdout).requirements,
    5,
  );
  const manifestPath = path.join(project, '.ai-sdlc', 'manifest.json');
  const unresolvedIds = artifacts.flatMap((artifact, index) => {
    try {
      runtime.validator.assertRequirementsApprovalReadySource(artifact);
      return [];
    } catch {
      return [ids[index]];
    }
  });
  assert.deepEqual(unresolvedIds, [
    'REQ-ORD-001',
    'REQ-ORD-002',
    'REQ-ORD-003',
    'REQ-ORD-005',
  ]);
  for (const id of unresolvedIds) {
    const blockedManifest = await readFile(manifestPath);
    const blocked = runner([
      'approve',
      project,
      id,
      'evaluator',
      'must not approve unresolved blockers',
    ]);
    assert.equal(blocked.status, 1);
    assert.match(blocked.stderr, /unresolved nodes/i);
    assert.deepEqual(await readFile(manifestPath), blockedManifest);
  }

  for (const [index, artifact] of artifacts.entries()) {
    const id = ids[index];
    const resolved = resolveArtifact(artifact, runtime.validator);
    assert.doesNotThrow(
      () => runtime.validator.assertValidRequirementsArtifactSource(resolved),
    );
    await writeFile(files.get(id), resolved);
    const registered = runner(['register', project, files.get(id)]);
    assert.equal(registered.status, 0, registered.stderr);
  }
  for (const id of ids) {
    const approved = runner([
      'approve',
      project,
      id,
      'evaluator',
      `approve resolved ${id}`,
    ]);
    assert.equal(approved.status, 0, approved.stderr);
  }
  const finalRoute = JSON.parse(runner(['route', project]).stdout);
  assert.equal(finalRoute.action, 'invoke-skill');
  assert.equal(finalRoute.next_skill, 'designing-ai-architecture');
}

test('v25 evidence binds the sole evaluator, frozen inputs, and exact-clause matrix', async (t) => {
  const evidenceBytes = await readFile(absolute(paths.evidence));
  const evidence = JSON.parse(evidenceBytes);
  const invocationBytes = await readFile(absolute(paths.invocation));
  const invocation = JSON.parse(invocationBytes);
  const rawBytes = await readFile(absolute(paths.raw));
  const resultBytes = await readFile(absolute(paths.result));
  const result = JSON.parse(resultBytes);

  assert.equal(evidence.evidence_version, 25);
  assert.equal(evidence.attempt, 1);
  assert.equal(evidence.evaluator_attempt_count, 1);
  assert.equal(evidence.status, 'green');
  assert.equal(evidence.capture_status, 'valid');
  assert.equal(evidence.replay_status, 'replayable');
  assert.equal(invocation.attempt, 1);
  assert.equal(invocation.fork_turns, 'none');
  assert.equal(invocation.model_override, null);
  assert.equal(invocation.reasoning_effort_override, null);
  assert.equal(result.attempt, 1);
  assert.equal(result.fork_turns, 'none');
  assert.equal(result.child_status, 'completed');
  assert.equal(result.run_id, invocation.run_id);
  assert.equal(evidence.run_id, invocation.run_id);

  assert.equal(evidence.invocation.sha256, sha256(invocationBytes));
  assert.equal(evidence.invocation.byte_length, invocationBytes.length);
  assert.equal(evidence.raw.sha256, sha256(rawBytes));
  assert.equal(evidence.raw.byte_length, rawBytes.length);
  assert.equal(evidence.result.sha256, sha256(resultBytes));
  assert.equal(evidence.result.byte_length, resultBytes.length);
  assert.equal(result.invocation.sha256, sha256(invocationBytes));
  assert.equal(result.raw.sha256, sha256(rawBytes));
  assert.equal(result.raw.byte_length, rawBytes.length);
  assert.equal(result.child_final.payload, sha256(rawBytes));
  assert.equal(Buffer.byteLength(result.child_final.payload), 71);
  assert.equal(result.child_final.byte_length, 71);
  assert.equal(
    result.child_final.payload_sha256,
    sha256(Buffer.from(result.child_final.payload)),
  );
  assert.deepEqual(evidence.child_final, result.child_final);
  assert.equal(
    evidence.child_tool_final_payload,
    result.child_final.payload,
  );

  assert.deepEqual(evidence.prestart_inputs, {
    request: invocation.request,
    v24_red_correction: invocation.semantic_corrections[0],
    red_evidence: invocation.red_evidence,
    matrix_test: invocation.matrix_test,
    ...invocation.frozen_inputs,
    replay_verifier: invocation.replay_verifier,
  });
  const started = Date.parse(invocation.recorded_started_at);
  assert.ok(Number.isFinite(started));
  assert.ok((await stat(absolute(paths.invocation))).mtimeMs < started);
  for (const [name, record] of Object.entries(evidence.prestart_inputs)) {
    const historicalPath = name === 'matrix_test'
      ? 'test-results/skills/snapshots/'
        + 'writing-ai-requirements-v25-clause-protocol-matrix.test.mjs'
      : record.path;
    const [bytes, metadata] = await Promise.all([
      readFile(absolute(historicalPath)),
      stat(absolute(historicalPath)),
    ]);
    assert.equal(record.sha256, sha256(bytes), name);
    assert.equal(record.byte_length, bytes.length, name);
    assert.equal(record.mtime, metadata.mtime.toISOString(), name);
    assert.ok(Math.abs(record.mtime_ms - metadata.mtimeMs) <= 0.001, name);
    assert.ok(metadata.mtimeMs < started, name);
    if (record.path.endsWith('.json')) {
      const parsed = JSON.parse(bytes);
      if (Object.hasOwn(parsed, 'recorded_at')) {
        assert.ok(Date.parse(parsed.recorded_at) <= started, name);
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
  assert.equal(evidence.historical_v21_v22_v23_v24_files_modified, 0);

  const red = JSON.parse(await readFile(
    absolute(invocation.red_evidence.path),
  ));
  assert.equal(red.phase, 'red');
  assert.equal(red.exit_code, 1);
  assert.equal(red.formal_probe_matrix.total_mismatches, 168);
  assert.equal(red.adjacent_clause_matrix.total_mismatches, 14);
  assert.deepEqual(red.policy_failure.unexpectedly_authorized_versions, [23, 24]);
  assert.equal(red.schema_runtime_failures.length, 3);
  assert.equal(evidence.semantic_contract.current_calls_observed, 224);
  assert.equal(evidence.semantic_contract.frozen_v25_calls_observed, 224);
  assert.equal(evidence.semantic_contract.total_validator_calls_observed, 448);
  assert.equal(evidence.semantic_contract.mismatches, 0);
  assert.equal(evidence.verification.focused_tests, 42);
  assert.equal(evidence.verification.focused_passed, 42);
  assert.equal(evidence.verification.focused_failed, 0);
  assert.equal(evidence.verification.full_suite_runs.length, 2);
  for (const run of evidence.verification.full_suite_runs) {
    assert.equal(run.command, 'npm test');
    assert.equal(run.tests, 520);
    assert.equal(run.passed, 515);
    assert.equal(run.failed, 5);
    assert.equal(run.unexpected_failures, 0);
  }
  assert.deepEqual(evidence.verification.expected_future_skill_enoent, [
    'skills/designing-ai-architecture/SKILL.md',
    'skills/designing-ai-components/SKILL.md',
    'skills/designing-ai-implementation/SKILL.md',
    'skills/designing-ai-tests/SKILL.md',
    'skills/planning-ai-execution/SKILL.md',
  ]);

  const verifier = await loadStableDataUrlModule(
    invocation.replay_verifier,
  );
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
  assert.deepEqual(runtime.closure, evidence.runtime_dependency_closure);
  assert.equal(evidence.trusted_execution_policy.version, 25);
  assert.equal(evidence.trusted_execution_policy.frozen_input_count, 10);
  assert.equal(evidence.trusted_execution_policy.runtime_module_count, 8);

  const responseCompleted = Date.parse(result.response_completed_at);
  const childFinalObserved = Date.parse(evidence.child_final_observed_at);
  const rawStat = await stat(absolute(paths.raw));
  const resultStat = await stat(absolute(paths.result));
  assert.equal(result.recorded_started_at, invocation.recorded_started_at);
  assert.equal(evidence.recorded_started_at, result.recorded_started_at);
  assert.equal(evidence.response_completed_at, result.response_completed_at);
  assert.ok(started < responseCompleted);
  assert.ok(responseCompleted <= rawStat.mtimeMs);
  assert.ok(rawStat.mtimeMs <= resultStat.mtimeMs);
  assert.ok(resultStat.mtimeMs <= childFinalObserved);

  const raw = rawBytes.toString('utf8');
  assert.equal(raw.endsWith('\n'), true);
  assert.equal(artifactsFrom(raw).length, 5);
  assert.equal(
    raw.match(
      /^RUN_ID: writing-ai-requirements-v25-green-attempt-1-20260729$/gm,
    )?.length,
    1,
  );
  assert.equal(
    raw.match(
      /^INPUT_SHA256: sha256:b7e47946c3d3d5983e1101e6bd4ef124dc8ae0ed6412f85cc91147d08bb6470d$/gm,
    )?.length,
    1,
  );
});

test('v25 actual frozen verifier completes the exact-five lifecycle from stable bytes', async (t) => {
  const evidence = JSON.parse(
    await readFile(absolute(paths.evidence), 'utf8'),
  );
  const invocation = JSON.parse(
    await readFile(absolute(paths.invocation), 'utf8'),
  );
  const verifier = await loadStableDataUrlModule(
    invocation.replay_verifier,
  );
  const runtime = await verifier.frozenRequirementsRuntime(
    packageRoot,
    25,
    invocation.frozen_inputs,
  );
  t.after(() => rm(runtime.root, { recursive: true, force: true }));
  await executeExactFiveLifecycle(
    t,
    runtime,
    invocation.frozen_inputs,
    await readFile(absolute(paths.raw), 'utf8'),
    evidence.artifact_ids,
  );
});
