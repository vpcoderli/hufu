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
  frozenRequirementsRuntime,
} from '../helpers/frozen-requirements-runtime.mjs';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const paths = {
  correction:
    'test-results/skills/writing-ai-requirements-v11-semantic-contract-correction.json',
  runtimeClosureCorrection:
    'test-results/skills/writing-ai-requirements-v12-runtime-dependency-closure-correction.json',
  evidence: 'test-results/skills/writing-ai-requirements-v12.json',
  supersededEvidence: 'test-results/skills/writing-ai-requirements-v11.json',
  invocation:
    'test-results/skills/invocations/writing-ai-requirements-v12-attempt-1-invocation.json',
  request:
    'test-results/skills/requests/writing-ai-requirements-v12-attempt-1-request.md',
  result:
    'test-results/skills/results/writing-ai-requirements-v12-attempt-1-result.json',
  raw: 'test-results/skills/raw/writing-ai-requirements-v12-attempt-1-green.md',
  schema: 'test-results/skills/snapshots/writing-ai-requirements-v12-schema.json',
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

test('v12 binds a fresh exact-five digest-only final to production frozen at capture time', async () => {
  const evidenceBytes = await readFile(absolute(paths.evidence));
  const evidence = JSON.parse(evidenceBytes);
  const invocationBytes = await readFile(absolute(paths.invocation));
  const invocation = JSON.parse(invocationBytes);
  const requestBytes = await readFile(absolute(paths.request));
  const resultBytes = await readFile(absolute(paths.result));
  const result = JSON.parse(resultBytes);
  const rawBytes = await readFile(absolute(paths.raw));
  const correctionBytes = await readFile(absolute(paths.correction));
  const correction = JSON.parse(correctionBytes);
  const runtimeClosureCorrection = JSON.parse(
    await readFile(absolute(paths.runtimeClosureCorrection)),
  );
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
  assert.equal(evidence.evidence_version, 12);
  assert.equal(evidence.artifact_count, 5);
  assert.equal(evidence.invocation.sha256, sha256(invocationBytes));
  assert.equal(evidence.result.sha256, sha256(resultBytes));
  assert.equal(evidence.raw.sha256, sha256(rawBytes));
  assert.equal(evidence.child_tool_final_payload, result.child_final.payload);
  assert.deepEqual(evidence.child_final, result.child_final);
  assert.equal(
    evidence.supersedes_evidence_index.sha256,
    sha256(supersededEvidenceBytes),
  );
  assert.equal(correction.status, 'semantic_contract_superseded');
  assert.equal(
    evidence.semantic_contract_correction.sha256,
    sha256(correctionBytes),
  );
  assert.equal(
    correction.superseded_evidence.sha256,
    sha256(supersededEvidenceBytes),
  );
  assert.equal(
    runtimeClosureCorrection.status,
    'runtime_dependency_closure_incomplete',
  );
  assert.equal(runtimeClosureCorrection.capture_status, 'invalid');
  assert.deepEqual(
    runtimeClosureCorrection.missing_runtime_dependencies.map(
      ({ runtime_path: runtimePath }) => runtimePath,
    ),
    ['lib/frontmatter.mjs', 'lib/project-profile.mjs'],
  );
  for (const record of runtimeClosureCorrection.bound_files) {
    const bytes = await readFile(absolute(record.path));
    assert.equal(record.sha256, sha256(bytes), record.path);
    assert.equal(record.byte_length, bytes.length, record.path);
  }

  const frozen = {
    request: invocation.request,
    ...invocation.frozen_inputs,
  };
  for (const [name, record] of Object.entries(frozen)) {
    const bytes = await readFile(absolute(record.path));
    assert.equal(record.sha256, sha256(bytes), name);
    assert.equal(record.byte_length, bytes.length, name);
  }
  const started = Date.parse(result.recorded_started_at);
  const responseCompleted = Date.parse(result.response_completed_at);
  const childFinalObserved = Date.parse(evidence.child_final_observed_at);
  assert.equal(result.recorded_started_at, invocation.recorded_started_at);
  assert.equal(evidence.response_completed_at, result.response_completed_at);
  assert.ok(Number.isFinite(started));
  assert.ok(Number.isFinite(responseCompleted));
  assert.ok(Number.isFinite(childFinalObserved));
  for (const record of Object.values(frozen)) {
    assert.ok((await stat(absolute(record.path))).mtimeMs <= started);
  }
  assert.ok((await stat(absolute(paths.invocation))).mtimeMs <= started);
  assert.ok(started < responseCompleted);
  assert.ok(responseCompleted <= (await stat(absolute(paths.raw))).mtimeMs);
  assert.ok(
    (await stat(absolute(paths.raw))).mtimeMs
      <= (await stat(absolute(paths.result))).mtimeMs,
  );
  assert.ok((await stat(absolute(paths.raw))).mtimeMs <= childFinalObserved);
  assert.ok((await stat(absolute(paths.result))).mtimeMs <= childFinalObserved);
  assert.equal(
    rawBytes.toString('utf8').match(
      /^RUN_ID: writing-ai-requirements-v12-green-attempt-1-20260728$/gm,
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

test('v12 historical runtime replay fails closed without a trusted execution policy', async (t) => {
  const historicalInvocation = JSON.parse(
    await readFile(absolute(paths.invocation), 'utf8'),
  );
  await assert.rejects(
    frozenRequirementsRuntime(
      packageRoot,
      12,
      historicalInvocation.frozen_inputs,
    ),
    /Frozen runtime execution failed closed/,
  );
});
