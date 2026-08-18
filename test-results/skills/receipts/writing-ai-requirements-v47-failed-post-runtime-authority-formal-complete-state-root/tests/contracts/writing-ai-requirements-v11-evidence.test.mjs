import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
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

import {
  assertValidRequirementsArtifactSource,
  parseRequirements,
} from '../../lib/requirements.mjs';
import {
  frozenRequirementsRuntime,
} from '../helpers/frozen-requirements-runtime.mjs';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const cli = path.join(packageRoot, 'scripts/artifact-graph.mjs');
const paths = {
  productionCorrection:
    'test-results/skills/writing-ai-requirements-v10-production-supersession-correction.json',
  semanticSuccessorCorrection:
    'test-results/skills/writing-ai-requirements-v8-semantic-successor-correction.json',
  semanticContractCorrection:
    'test-results/skills/writing-ai-requirements-v11-semantic-contract-correction.json',
  runtimeClosureCorrection:
    'test-results/skills/writing-ai-requirements-v11-runtime-dependency-closure-correction.json',
  evidence: 'test-results/skills/writing-ai-requirements-v11.json',
  supersededEvidence: 'test-results/skills/writing-ai-requirements-v10.json',
  invocation:
    'test-results/skills/invocations/writing-ai-requirements-v11-attempt-1-invocation.json',
  request:
    'test-results/skills/requests/writing-ai-requirements-v11-attempt-1-request.md',
  result:
    'test-results/skills/results/writing-ai-requirements-v11-attempt-1-result.json',
  raw: 'test-results/skills/raw/writing-ai-requirements-v11-attempt-1-green.md',
  scenario: 'tests/scenarios/writing-ai-requirements.md',
  skill: 'test-results/skills/snapshots/writing-ai-requirements-v11-SKILL.md',
  schema: 'test-results/skills/snapshots/writing-ai-requirements-v11-schema.json',
  validator:
    'test-results/skills/snapshots/writing-ai-requirements-v11-validator.mjs',
};

const immutableSemanticContractBindings = {
  skill: 'test-results/skills/snapshots/writing-ai-requirements-v13-SKILL.md',
  schema: 'test-results/skills/snapshots/writing-ai-requirements-v13-schema.json',
  validator:
    'test-results/skills/snapshots/writing-ai-requirements-v13-validator.mjs',
};

function absolute(relative) {
  return path.join(packageRoot, relative);
}

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function run(args) {
  return spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' });
}

function artifactsFrom(response) {
  return [
    ...response.matchAll(
      /(?:^|\n)BEGIN_ARTIFACT\n([\s\S]*?)\nEND_ARTIFACT(?:\n|$)/g,
    ),
  ].map((match) => match[1]);
}

function resolveArtifact(source, artifactId) {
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
  if (artifactId.endsWith('-004')) {
    machine.requirements[0].constraints = [{
      kind: 'quality',
      attribute: 'cancellation latency',
      operator: '<=',
      threshold: 250,
      unit: 'ms',
      measurement_start: 'Cancellation attempt accepted',
      measurement_end: 'Cancellation result observable',
      load_value: 100,
      load_unit: 'attempts/s',
      population: 'Cancellation attempts',
      percentile: 95,
    }];
  }
  if (artifactId.endsWith('-005')) {
    machine.requirements[0].constraints = [{
      kind: 'quality',
      attribute: 'cancellation reliability',
      operator: '>=',
      threshold: 99.9,
      unit: 'percent successful outcomes',
      measurement_start: 'Measurement window begins',
      measurement_end: 'Measurement window ends',
      load_value: 100,
      load_unit: 'attempts/s',
      population: 'Cancellation attempts',
      percentile: 99,
    }];
  }
  return source.replace(
    /(## Machine Requirements\s+```json\s+)[\s\S]*?(\s+```)/,
    (_, prefix, suffix) => (
      `${prefix}${JSON.stringify(machine, null, 2)}${suffix}`
    ),
  );
}

async function installProfile(root, runner = run) {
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
  assert.equal(runner(['register', root, profilePath]).status, 0);
}

test('v11 preserves its exact-five final under its frozen contract and records semantic supersession', async () => {
  const evidenceBytes = await readFile(absolute(paths.evidence));
  const evidence = JSON.parse(evidenceBytes);
  const invocationBytes = await readFile(absolute(paths.invocation));
  const invocation = JSON.parse(invocationBytes);
  const resultBytes = await readFile(absolute(paths.result));
  const result = JSON.parse(resultBytes);
  const rawBytes = await readFile(absolute(paths.raw));
  const productionCorrectionBytes =
    await readFile(absolute(paths.productionCorrection));
  const productionCorrection = JSON.parse(productionCorrectionBytes);
  const semanticSuccessorCorrectionBytes =
    await readFile(absolute(paths.semanticSuccessorCorrection));
  const semanticSuccessorCorrection =
    JSON.parse(semanticSuccessorCorrectionBytes);
  const semanticContractCorrectionBytes =
    await readFile(absolute(paths.semanticContractCorrection));
  const semanticContractCorrection =
    JSON.parse(semanticContractCorrectionBytes);
  const runtimeClosureCorrection = JSON.parse(
    await readFile(absolute(paths.runtimeClosureCorrection)),
  );

  assert.equal(invocation.fork_turns, 'none');
  assert.equal(result.fork_turns, 'none');
  assert.equal(result.child_status, 'completed');
  assert.equal(result.run_id, invocation.run_id);
  assert.equal(result.invocation.sha256, sha256(invocationBytes));
  assert.equal(result.raw.sha256, sha256(rawBytes));
  assert.equal(result.raw.byte_length, rawBytes.length);
  assert.equal(result.child_final.payload, sha256(rawBytes));
  assert.equal(
    result.child_final.byte_length,
    Buffer.byteLength(result.child_final.payload),
  );
  assert.equal(result.child_final.byte_length, 71);
  assert.equal(
    result.child_final.payload_sha256,
    sha256(Buffer.from(result.child_final.payload)),
  );
  assert.equal(evidence.status, 'green');
  assert.equal(evidence.capture_status, 'valid');
  assert.equal(evidence.evidence_version, 11);
  assert.equal(result.evidence_version, 11);
  assert.equal(result.attempt, 1);
  assert.equal(evidence.invocation.sha256, sha256(invocationBytes));
  assert.equal(evidence.result.sha256, sha256(resultBytes));
  assert.equal(evidence.raw.sha256, sha256(rawBytes));
  assert.equal(evidence.child_tool_final_payload, result.child_final.payload);
  assert.deepEqual(evidence.child_final, result.child_final);
  assert.equal(productionCorrection.status, 'production_bindings_superseded');
  assert.equal(
    productionCorrection.evidence.sha256,
    sha256(await readFile(absolute(paths.supersededEvidence))),
  );
  assert.equal(
    evidence.production_bindings_correction.sha256,
    sha256(productionCorrectionBytes),
  );
  assert.equal(
    semanticSuccessorCorrection.status,
    'semantic_validator_successor_advanced',
  );
  assert.equal(
    evidence.semantic_successor_correction.sha256,
    sha256(semanticSuccessorCorrectionBytes),
  );
  assert.equal(
    evidence.supersedes_evidence_index.sha256,
    sha256(await readFile(absolute(paths.supersededEvidence))),
  );
  assert.deepEqual(
    evidence.superseded_attempts.slice(-2).map(({ path, status }) => ({
      path,
      status,
    })),
    [
      {
        path: paths.semanticSuccessorCorrection,
        status: 'semantic_validator_successor_advanced',
      },
      {
        path: paths.productionCorrection,
        status: 'production_bindings_superseded',
      },
    ],
  );
  assert.equal(
    semanticContractCorrection.status,
    'semantic_contract_superseded',
  );
  assert.equal(
    runtimeClosureCorrection.status,
    'runtime_dependency_closure_incomplete',
  );
  assert.equal(runtimeClosureCorrection.capture_status, 'invalid');
  assert.equal(
    runtimeClosureCorrection.supersedes_correction.sha256,
    sha256(semanticContractCorrectionBytes),
  );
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
  assert.equal(
    semanticContractCorrection.superseded_evidence.sha256,
    sha256(evidenceBytes),
  );
  assert.equal(
    semanticContractCorrection.invocation.sha256,
    sha256(invocationBytes),
  );
  assert.equal(
    semanticContractCorrection.request.sha256,
    sha256(await readFile(absolute(paths.request))),
  );
  assert.equal(
    semanticContractCorrection.result.sha256,
    sha256(resultBytes),
  );
  assert.equal(
    semanticContractCorrection.raw.sha256,
    sha256(rawBytes),
  );
  assert.equal(
    semanticContractCorrection.superseded_corrections
      .semantic_successor.sha256,
    sha256(semanticSuccessorCorrectionBytes),
  );
  assert.equal(
    semanticContractCorrection.superseded_corrections
      .production_bindings.sha256,
    sha256(productionCorrectionBytes),
  );
  for (const attempt of evidence.superseded_attempts) {
    const attemptBytes = await readFile(absolute(attempt.path));
    const attemptDocument = JSON.parse(attemptBytes);
    assert.equal(attempt.sha256, sha256(attemptBytes));
    assert.equal(attempt.status, attemptDocument.status);
    for (const record of Object.values(attemptDocument)) {
      if (
        record !== null
        && typeof record === 'object'
        && typeof record.path === 'string'
        && typeof record.sha256 === 'string'
        && record.path.startsWith('test-results/')
      ) {
        assert.equal(
          record.sha256,
          sha256(await readFile(absolute(record.path))),
          record.path,
        );
      }
    }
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
  for (const [name, record] of Object.entries(
    semanticContractCorrection.frozen_inputs,
  )) {
    const bytes = await readFile(absolute(record.path));
    assert.equal(record.sha256, sha256(bytes), name);
    assert.equal(record.byte_length, bytes.length, name);
    assert.equal(record.sha256, invocation.frozen_inputs[name].sha256, name);
  }
  for (const [name, record] of Object.entries(
    semanticContractCorrection.current_contract,
  )) {
    const bytes = await readFile(
      absolute(immutableSemanticContractBindings[name]),
    );
    assert.equal(record.sha256, sha256(bytes), name);
    assert.equal(record.byte_length, bytes.length, name);
  }
  assert.deepEqual(
    semanticContractCorrection.semantic_categories,
    [
      'architecture_action_target_pair_local_negation',
      'architecture_product_file_and_queue_exceptions',
      'quality_morphology_clause_local_polarity',
      'canonical_quality_attribute_enum',
      'exact_quality_claim_attribute_compatibility',
      'authorized_measurable_blocker_questions',
    ],
  );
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
  assert.ok(responseCompleted <= (await stat(absolute(paths.result))).mtimeMs);
  assert.ok((await stat(absolute(paths.raw))).mtimeMs <= childFinalObserved);
  assert.ok((await stat(absolute(paths.result))).mtimeMs <= childFinalObserved);
});

test('v11 historical runtime replay fails closed without a trusted execution policy', async (t) => {
  const historicalInvocation = JSON.parse(
    await readFile(absolute(paths.invocation), 'utf8'),
  );
  await assert.rejects(
    frozenRequirementsRuntime(
      packageRoot,
      11,
      historicalInvocation.frozen_inputs,
    ),
    /Frozen runtime execution failed closed/,
  );
});
