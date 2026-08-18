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
import { fileURLToPath } from 'node:url';

import Ajv2020 from 'ajv/dist/2020.js';

import { parseRequirements } from '../../lib/requirements.mjs';
import {
  frozenRuntimeDependencyClosure,
  frozenRequirementsRuntime,
} from '../helpers/frozen-requirements-runtime.mjs';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const paths = {
  semanticCorrection:
    'test-results/skills/writing-ai-requirements-v13-semantic-contract-correction.json',
  evidence: 'test-results/skills/writing-ai-requirements-v13.json',
  supersededEvidence: 'test-results/skills/writing-ai-requirements-v12.json',
  invocation:
    'test-results/skills/invocations/writing-ai-requirements-v13-attempt-1-invocation.json',
  request:
    'test-results/skills/requests/writing-ai-requirements-v13-attempt-1-request.md',
  result:
    'test-results/skills/results/writing-ai-requirements-v13-attempt-1-result.json',
  raw: 'test-results/skills/raw/writing-ai-requirements-v13-attempt-1-green.md',
  schema: 'test-results/skills/snapshots/writing-ai-requirements-v13-schema.json',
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
  ].map((match) => match[1]);
}

function resolveArtifact(source) {
  const machine = structuredClone(parseRequirements(source));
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

test('v13 binds a fresh exact-five digest to the complete frozen runtime dependency closure', async (t) => {
  const semanticCorrectionBytes =
    await readFile(absolute(paths.semanticCorrection));
  const semanticCorrection = JSON.parse(semanticCorrectionBytes);
  const evidenceBytes = await readFile(absolute(paths.evidence));
  const evidence = JSON.parse(evidenceBytes);
  const invocationBytes = await readFile(absolute(paths.invocation));
  const invocation = JSON.parse(invocationBytes);
  const requestBytes = await readFile(absolute(paths.request));
  const resultBytes = await readFile(absolute(paths.result));
  const result = JSON.parse(resultBytes);
  const rawBytes = await readFile(absolute(paths.raw));
  const supersededEvidenceBytes =
    await readFile(absolute(paths.supersededEvidence));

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
  assert.equal(evidence.evidence_version, 13);
  assert.equal(evidence.artifact_count, 5);
  assert.equal(evidence.invocation.sha256, sha256(invocationBytes));
  assert.equal(evidence.result.sha256, sha256(resultBytes));
  assert.equal(evidence.raw.sha256, sha256(rawBytes));
  assert.equal(evidence.child_tool_final_payload, result.child_final.payload);
  assert.deepEqual(evidence.child_final, result.child_final);
  assert.equal(semanticCorrection.status, 'semantic_contract_superseded');
  assert.equal(semanticCorrection.capture_status, 'valid');
  assert.equal(
    evidence.supersedes_evidence_index.sha256,
    sha256(supersededEvidenceBytes),
  );
  for (const record of evidence.runtime_closure_corrections) {
    const bytes = await readFile(absolute(record.path));
    const correction = JSON.parse(bytes);
    assert.equal(record.sha256, sha256(bytes), record.path);
    assert.equal(record.byte_length, bytes.length, record.path);
    assert.equal(record.status, correction.status, record.path);
    assert.equal(correction.capture_status, 'invalid', record.path);
  }

  assert.deepEqual(evidence.prestart_inputs, {
    request: invocation.request,
    ...invocation.frozen_inputs,
  });
  const started = Date.parse(result.recorded_started_at);
  for (const [name, record] of Object.entries(evidence.prestart_inputs)) {
    const file = absolute(record.path);
    const bytes = await readFile(file);
    const metadata = await stat(file);
    assert.equal(record.sha256, sha256(bytes), name);
    assert.equal(record.byte_length, bytes.length, name);
    assert.equal(record.mtime, metadata.mtime.toISOString(), name);
    assert.ok(Math.abs(record.mtime_ms - metadata.mtimeMs) <= 0.001, name);
    assert.ok(metadata.mtimeMs <= started, name);
  }
  assert.ok((await stat(absolute(paths.invocation))).mtimeMs <= started);

  const closure = await frozenRuntimeDependencyClosure(
    packageRoot,
    13,
    invocation.frozen_inputs,
  );
  assert.deepEqual(
    [...closure.keys()].sort(),
    invocation.runtime_dependency_closure,
  );
  assert.deepEqual(
    [...closure.keys()].sort(),
    evidence.runtime_dependency_closure,
  );
  for (const name of Object.keys(productionBindings)) {
    const record = invocation.frozen_inputs[name];
    const frozenBytes = await readFile(absolute(record.path));
    assert.equal(record.sha256, sha256(frozenBytes), name);
    assert.equal(record.byte_length, frozenBytes.length, name);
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
      /^RUN_ID: writing-ai-requirements-v13-green-attempt-1-20260728$/gm,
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

test('v13 semantic supersession binds every immutable capture file and reviewed counterexample', async () => {
  const correction = JSON.parse(
    await readFile(absolute(paths.semanticCorrection)),
  );
  assert.equal(correction.status, 'semantic_contract_superseded');
  assert.equal(correction.capture_status, 'valid');
  const expectedPaths = [
    paths.evidence,
    paths.invocation,
    paths.request,
    paths.result,
    paths.raw,
    'test-results/skills/snapshots/writing-ai-requirements-v13-SKILL.md',
    'test-results/skills/snapshots/writing-ai-requirements-v13-schema.json',
    'test-results/skills/snapshots/writing-ai-requirements-v13-validator.mjs',
    'test-results/skills/snapshots/writing-ai-requirements-v13-manifest.mjs',
    'test-results/skills/snapshots/writing-ai-requirements-v13-approval-transaction.mjs',
    'test-results/skills/snapshots/writing-ai-requirements-v13-graph.mjs',
    'test-results/skills/snapshots/writing-ai-requirements-v13-router.mjs',
    'test-results/skills/snapshots/writing-ai-requirements-v13-frontmatter.mjs',
    'test-results/skills/snapshots/writing-ai-requirements-v13-project-profile.mjs',
    'test-results/skills/snapshots/writing-ai-requirements-v13-artifact-graph.mjs',
  ];
  assert.deepEqual(
    correction.bound_files.map(({ path: recordPath }) => recordPath),
    expectedPaths,
  );
  for (const record of correction.bound_files) {
    const bytes = await readFile(absolute(record.path));
    assert.equal(record.sha256, sha256(bytes), record.path);
    assert.equal(record.byte_length, bytes.length, record.path);
  }
  assert.deepEqual(correction.semantic_counterexamples, [
    'Enqueue cancellation events in Kafka',
    'Query PostgreSQL for cancellation state',
    'The CancellationCoordinator service processes cancellation requests',
    'Cancellation state is backed by PostgreSQL',
    'Cancellation must be highly available',
    'Kafka shall not be used',
    'Kafka will not be used',
    'Kafka should not be used',
    'Using Kafka should not be required',
    'Reliability should be unnecessary',
  ]);
  assert.match(correction.history_policy, /immutable/i);
  assert.match(correction.history_policy, /v14/i);
});

test('v13 historical bundle is not authorized for lifecycle replay', async () => {
  const invocation = JSON.parse(
    await readFile(absolute(paths.invocation), 'utf8'),
  );
  await assert.rejects(
    frozenRequirementsRuntime(
      packageRoot,
      13,
      invocation.frozen_inputs,
    ),
    /Frozen runtime execution failed closed/,
  );
});
