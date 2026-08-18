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
  correction:
    'test-results/skills/writing-ai-requirements-v7-child-payload-correction.json',
  evidence: 'test-results/skills/writing-ai-requirements-v7.json',
  invocation:
    'test-results/skills/invocations/writing-ai-requirements-v7-invocation.json',
  request:
    'test-results/skills/requests/writing-ai-requirements-v7-request.md',
  result:
    'test-results/skills/results/writing-ai-requirements-v7-result.json',
  raw: 'test-results/skills/raw/writing-ai-requirements-v7-green.md',
  scenario: 'tests/scenarios/writing-ai-requirements.md',
  skill: 'test-results/skills/snapshots/writing-ai-requirements-v7-SKILL.md',
  schema: 'test-results/skills/snapshots/writing-ai-requirements-v7-schema.json',
  validator:
    'test-results/skills/snapshots/writing-ai-requirements-v7-validator.mjs',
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

test('v7 preserves its frozen capture and appends the child-payload correction', async () => {
  const evidenceBytes = await readFile(absolute(paths.evidence));
  const evidence = JSON.parse(evidenceBytes);
  const invocationBytes = await readFile(absolute(paths.invocation));
  const invocation = JSON.parse(invocationBytes);
  const resultBytes = await readFile(absolute(paths.result));
  const result = JSON.parse(resultBytes);
  const rawBytes = await readFile(absolute(paths.raw));
  const correctionBytes = await readFile(absolute(paths.correction));
  const correction = JSON.parse(correctionBytes);

  assert.equal(invocation.fork_turns, 'none');
  assert.equal(result.fork_turns, 'none');
  assert.equal(result.child_status, 'completed');
  assert.equal(result.run_id, invocation.run_id);
  assert.equal(result.invocation.sha256, sha256(invocationBytes));
  assert.equal(result.raw.sha256, sha256(rawBytes));
  assert.equal(result.child_final.sha256, sha256(rawBytes));
  assert.equal(result.child_final.byte_length, rawBytes.length);
  assert.equal(result.raw.byte_length, rawBytes.length);
  assert.equal(evidence.status, 'green');
  assert.equal(evidence.capture_status, 'valid');
  assert.equal(evidence.invocation.sha256, sha256(invocationBytes));
  assert.equal(evidence.result.sha256, sha256(resultBytes));
  assert.equal(evidence.raw.sha256, sha256(rawBytes));
  assert.equal(evidence.child_tool_final_payload, sha256(rawBytes));
  assert.equal(correction.status, 'invalid_child_payload_record');
  assert.equal(correction.evidence.sha256, sha256(evidenceBytes));
  assert.equal(correction.invocation.sha256, sha256(invocationBytes));
  assert.equal(correction.result.sha256, sha256(resultBytes));
  assert.equal(correction.raw.sha256, sha256(rawBytes));
  assert.equal(correction.reported_child_final.byte_length, rawBytes.length);
  assert.equal(correction.reported_child_final.sha256, sha256(rawBytes));
  assert.equal(correction.actual_child_final.payload, sha256(rawBytes));
  assert.equal(
    correction.actual_child_final.byte_length,
    Buffer.byteLength(correction.actual_child_final.payload),
  );
  assert.equal(correction.actual_child_final.byte_length, 71);
  assert.equal(
    correction.actual_child_final.payload_sha256,
    sha256(Buffer.from(correction.actual_child_final.payload)),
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
  const started = Date.parse(result.recorded_started_at);
  const completed = Date.parse(result.captured_completed_at);
  assert.equal(result.recorded_started_at, invocation.recorded_started_at);
  assert.ok(Number.isFinite(started));
  assert.ok(Number.isFinite(completed));
  for (const record of Object.values(frozen)) {
    assert.ok((await stat(absolute(record.path))).mtimeMs <= started);
  }
  assert.ok((await stat(absolute(paths.invocation))).mtimeMs <= started);
  assert.ok(started < completed);
  assert.ok(completed <= (await stat(absolute(paths.raw))).mtimeMs);
  assert.ok(completed <= (await stat(absolute(paths.result))).mtimeMs);
});

test('v7 historical runtime replay fails closed without a trusted execution policy', async (t) => {
  const historicalInvocation = JSON.parse(
    await readFile(absolute(paths.invocation), 'utf8'),
  );
  await assert.rejects(
    frozenRequirementsRuntime(
      packageRoot,
      7,
      historicalInvocation.frozen_inputs,
    ),
    /Frozen runtime execution failed closed/,
  );
});
