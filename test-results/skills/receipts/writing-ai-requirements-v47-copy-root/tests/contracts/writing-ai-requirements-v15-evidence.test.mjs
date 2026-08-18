import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  mkdir,
  mkdtemp,
  readFile,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  fileURLToPath,
  pathToFileURL,
} from 'node:url';

import Ajv2020 from 'ajv/dist/2020.js';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const paths = {
  correction:
    'test-results/skills/writing-ai-requirements-v14-replay-verifier-correction.json',
  evidence: 'test-results/skills/writing-ai-requirements-v15.json',
  invocation:
    'test-results/skills/invocations/writing-ai-requirements-v15-attempt-1-invocation.json',
  request:
    'test-results/skills/requests/writing-ai-requirements-v15-attempt-1-request.md',
  result:
    'test-results/skills/results/writing-ai-requirements-v15-attempt-1-result.json',
  raw: 'test-results/skills/raw/writing-ai-requirements-v15-attempt-1-green.md',
};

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

async function loadFrozenVerifier(invocation) {
  const record = invocation.replay_verifier;
  const bytes = await readFile(absolute(record.path));
  assert.equal(record.sha256, sha256(bytes));
  assert.equal(record.byte_length, bytes.length);
  const url = pathToFileURL(absolute(record.path));
  return import(`${url.href}?identity=${record.sha256.slice(7)}`);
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

test('v15 binds the fresh capture and executable policy to its frozen replay verifier', async (t) => {
  const correctionBytes = await readFile(absolute(paths.correction));
  const correction = JSON.parse(correctionBytes);
  const evidenceBytes = await readFile(absolute(paths.evidence));
  const evidence = JSON.parse(evidenceBytes);
  const invocationBytes = await readFile(absolute(paths.invocation));
  const invocation = JSON.parse(invocationBytes);
  const requestBytes = await readFile(absolute(paths.request));
  const resultBytes = await readFile(absolute(paths.result));
  const result = JSON.parse(resultBytes);
  const rawBytes = await readFile(absolute(paths.raw));

  assert.equal(invocation.fork_turns, 'none');
  assert.equal(result.fork_turns, 'none');
  assert.equal(result.child_status, 'completed');
  assert.equal(result.run_id, invocation.run_id);
  assert.equal(invocation.request.sha256, sha256(requestBytes));
  assert.equal(invocation.request.byte_length, requestBytes.length);
  assert.equal(result.invocation.sha256, sha256(invocationBytes));
  assert.equal(result.raw.sha256, sha256(rawBytes));
  assert.equal(result.raw.byte_length, rawBytes.length);
  assert.equal(result.child_final.payload, sha256(rawBytes));
  assert.equal(result.child_final.byte_length, 71);
  assert.equal(
    result.child_final.byte_length,
    Buffer.byteLength(result.child_final.payload),
  );
  assert.equal(
    result.child_final.payload_sha256,
    sha256(Buffer.from(result.child_final.payload)),
  );

  assert.equal(evidence.status, 'green');
  assert.equal(evidence.capture_status, 'valid');
  assert.equal(evidence.replay_status, 'replayable');
  assert.equal(evidence.evidence_version, 15);
  assert.equal(evidence.artifact_count, 5);
  assert.equal(evidence.invocation.sha256, sha256(invocationBytes));
  assert.equal(evidence.result.sha256, sha256(resultBytes));
  assert.equal(evidence.raw.sha256, sha256(rawBytes));
  assert.deepEqual(evidence.child_final, result.child_final);
  assert.equal(evidence.child_tool_final_payload, result.child_final.payload);
  assert.deepEqual(evidence.replay_verifier, invocation.replay_verifier);
  assert.equal(correction.replay_status, 'verifier_snapshot_unavailable');
  assert.equal(correction.status, 'semantic_contract_superseded');
  assert.equal(
    evidence.v14_replay_correction.sha256,
    sha256(correctionBytes),
  );
  assert.equal(
    evidence.v14_replay_correction.byte_length,
    correctionBytes.length,
  );

  assert.deepEqual(evidence.prestart_inputs, {
    request: invocation.request,
    ...invocation.frozen_inputs,
    replay_verifier: invocation.replay_verifier,
  });
  const started = Date.parse(result.recorded_started_at);
  for (const [name, record] of Object.entries(evidence.prestart_inputs)) {
    const bytes = await readFile(absolute(record.path));
    const metadata = await stat(absolute(record.path));
    assert.equal(record.sha256, sha256(bytes), name);
    assert.equal(record.byte_length, bytes.length, name);
    assert.equal(record.mtime, metadata.mtime.toISOString(), name);
    assert.ok(Math.abs(record.mtime_ms - metadata.mtimeMs) <= 0.001, name);
    assert.ok(metadata.mtimeMs <= started, name);
  }
  assert.ok((await stat(absolute(paths.invocation))).mtimeMs <= started);

  const verifier = await loadFrozenVerifier(invocation);
  const policy = verifier.frozenRequirementsExecutionPolicy(15);
  assert.deepEqual(policy, invocation.trusted_execution_policy);
  assert.deepEqual(policy, evidence.trusted_execution_policy);
  assert.equal(Object.hasOwn(policy.inputs, 'replay_verifier'), false);
  const runtime = await verifier.frozenRequirementsRuntime(
    packageRoot,
    15,
    invocation.frozen_inputs,
  );
  t.after(() => rm(runtime.root, { recursive: true, force: true }));
  assert.deepEqual(runtime.closure, invocation.runtime_dependency_closure);
  assert.deepEqual(runtime.closure, evidence.runtime_dependency_closure);
  for (const name of Object.keys(productionBindings)) {
    const record = invocation.frozen_inputs[name];
    const frozenBytes = await readFile(
      absolute(record.path),
    );
    assert.equal(sha256(frozenBytes), record.sha256, name);
    assert.equal(frozenBytes.length, record.byte_length, name);
  }

  const responseCompleted = Date.parse(result.response_completed_at);
  const childFinalObserved = Date.parse(evidence.child_final_observed_at);
  assert.equal(result.recorded_started_at, invocation.recorded_started_at);
  assert.equal(evidence.response_completed_at, result.response_completed_at);
  assert.ok(Number.isFinite(started));
  assert.ok(Number.isFinite(responseCompleted));
  assert.ok(Number.isFinite(childFinalObserved));
  assert.ok(started < responseCompleted);
  assert.ok(responseCompleted <= (await stat(absolute(paths.raw))).mtimeMs);
  assert.ok(
    (await stat(absolute(paths.raw))).mtimeMs
      <= (await stat(absolute(paths.result))).mtimeMs,
  );
  assert.ok((await stat(absolute(paths.result))).mtimeMs <= childFinalObserved);
  assert.equal(
    rawBytes.toString('utf8').match(
      /^RUN_ID: writing-ai-requirements-v15-green-attempt-1-20260728$/gm,
    )?.length,
    1,
  );
  assert.equal(
    rawBytes.toString('utf8').match(
      /^INPUT_SHA256: sha256:b7e47946c3d3d5983e1101e6bd4ef124dc8ae0ed6412f85cc91147d08bb6470d$/gm,
    )?.length,
    1,
  );
});

test('v15 replay ignores a hostile mutable-helper copy', async (t) => {
  const invocation = JSON.parse(
    await readFile(absolute(paths.invocation), 'utf8'),
  );
  const decoyRoot = await mkdtemp(path.join(
    os.tmpdir(),
    'ai-sdlc-v15-hostile-current-helper-',
  ));
  t.after(() => rm(decoyRoot, { recursive: true, force: true }));
  const decoy = path.join(
    decoyRoot,
    'tests',
    'helpers',
    'frozen-requirements-runtime.mjs',
  );
  await mkdir(path.dirname(decoy), { recursive: true });
  await writeFile(decoy, [
    'globalThis.__V15_HOSTILE_CURRENT_HELPER_LOADED__ = true;',
    'throw new Error("mutable helper copy must never execute");',
    '',
  ].join('\n'));

  delete globalThis.__V15_HOSTILE_CURRENT_HELPER_LOADED__;
  t.after(() => {
    delete globalThis.__V15_HOSTILE_CURRENT_HELPER_LOADED__;
  });
  const verifier = await loadFrozenVerifier(invocation);
  const runtime = await verifier.frozenRequirementsRuntime(
    packageRoot,
    15,
    invocation.frozen_inputs,
  );
  t.after(() => rm(runtime.root, { recursive: true, force: true }));
  assert.equal(globalThis.__V15_HOSTILE_CURRENT_HELPER_LOADED__, undefined);
  assert.deepEqual(runtime.closure, invocation.runtime_dependency_closure);
});

test('v15 executes the exact-five lifecycle only through the frozen verifier snapshot', async (t) => {
  const invocation = JSON.parse(
    await readFile(absolute(paths.invocation), 'utf8'),
  );
  const verifier = await loadFrozenVerifier(invocation);
  const runtime = await verifier.frozenRequirementsRuntime(
    packageRoot,
    15,
    invocation.frozen_inputs,
  );
  t.after(() => rm(runtime.root, { recursive: true, force: true }));
  const runner = runtime.run;
  const evidence = JSON.parse(await readFile(absolute(paths.evidence), 'utf8'));
  const raw = await readFile(absolute(paths.raw), 'utf8');
  const artifacts = artifactsFrom(raw);
  assert.equal(artifacts.length, 5);
  assert.equal(artifacts.length, evidence.artifact_count);

  const schema = JSON.parse(await readFile(
    absolute(invocation.frozen_inputs.schema.path),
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
  assert.equal(new Set(ids).size, 5);
  assert.deepEqual(ids, evidence.artifact_ids);

  const root = await mkdtemp(path.join(os.tmpdir(), 'ai-sdlc-v15-evidence-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  assert.equal(runner(['init', root, 'orders']).status, 0);
  await mkdir(path.join(root, '.ai-sdlc', 'artifacts'), { recursive: true });
  await installProfile(root, runner);
  const artifactFiles = new Map();
  for (const [index, artifact] of artifacts.entries()) {
    const id = ids[index];
    const file = path.join(root, '.ai-sdlc', 'artifacts', `${id}.md`);
    await writeFile(file, artifact);
    artifactFiles.set(id, file);
    const registered = runner(['register', root, file]);
    assert.equal(registered.status, 0, registered.stderr);
  }

  const routed = JSON.parse(runner(['route', root]).stdout);
  assert.equal(routed.action, 'request-approval');
  assert.deepEqual(
    routed.selected_artifact_ids,
    [...evidence.artifact_ids].sort(),
  );
  assert.equal(
    JSON.parse(runner(['coverage', root]).stdout).requirements,
    5,
  );

  const manifestFile = path.join(root, '.ai-sdlc', 'manifest.json');
  const blockedBefore = await readFile(manifestFile);
  for (const id of ids) {
    const blocked = runner([
      'approve',
      root,
      id,
      'evaluator',
      'must not approve unresolved blockers',
    ]);
    assert.equal(blocked.status, 1);
    assert.match(blocked.stderr, /unresolved nodes/i);
  }
  assert.deepEqual(await readFile(manifestFile), blockedBefore);

  for (const [index, artifact] of artifacts.entries()) {
    const id = ids[index];
    const resolved = resolveArtifact(artifact, runtime.validator);
    assert.doesNotThrow(
      () => runtime.validator.assertValidRequirementsArtifactSource(resolved),
    );
    await writeFile(artifactFiles.get(id), resolved);
    const registered = runner(['register', root, artifactFiles.get(id)]);
    assert.equal(registered.status, 0, registered.stderr);
  }
  for (const id of ids) {
    const approved = runner([
      'approve',
      root,
      id,
      'evaluator',
      `approve resolved ${id}`,
    ]);
    assert.equal(approved.status, 0, approved.stderr);
  }
  const finalRoute = JSON.parse(runner(['route', root]).stdout);
  assert.equal(finalRoute.action, 'invoke-skill');
  assert.equal(finalRoute.next_skill, 'designing-ai-architecture');
});
