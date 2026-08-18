import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import Ajv2020 from 'ajv/dist/2020.js';

import { parseFrontmatter } from '../../lib/frontmatter.mjs';
import {
  parseRequirements,
  validateRequirements,
} from '../../lib/requirements.mjs';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const cli = path.join(packageRoot, 'scripts/artifact-graph.mjs');
const evidencePath = path.join(
  packageRoot,
  'test-results/skills/writing-ai-requirements.json',
);
const correctionPath = path.join(
  packageRoot,
  'test-results/skills/writing-ai-requirements-v1-graph-granularity.json',
);

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function marker(response, name) {
  const matches = [
    ...response.matchAll(new RegExp(`(?:^|\\n)${name}: ([^\\n]+)`, 'g')),
  ];
  assert.equal(matches.length, 1, `${name} must appear exactly once`);
  return matches[0][1];
}

function artifactFrom(response) {
  const match = response.match(
    /(?:^|\n)BEGIN_ARTIFACT\n([\s\S]*?)\nEND_ARTIFACT(?:\n|$)/,
  );
  assert.notEqual(match, null, 'missing artifact boundaries');
  return match[1];
}

function run(args) {
  return spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' });
}

test('requirements evidence binds complete request, input, governing bytes, and raw finals', async () => {
  const evidence = JSON.parse(await readFile(evidencePath, 'utf8'));
  const input = await readFile(path.join(packageRoot, evidence.input.path));
  assert.equal(evidence.input.sha256, sha256(input));
  assert.equal(evidence.red.input_sha256, evidence.input.sha256);
  assert.equal(evidence.green.input_sha256, evidence.input.sha256);

  for (const phase of ['red', 'green']) {
    const request = await readFile(
      path.join(packageRoot, evidence[phase].request.path),
    );
    const raw = await readFile(path.join(packageRoot, evidence[phase].raw.path));
    assert.equal(evidence[phase].request.sha256, sha256(request));
    assert.equal(evidence[phase].raw.sha256, sha256(raw));
    assert.equal(evidence[phase].response_sha256, sha256(raw));
    const response = raw.toString('utf8');
    assert.equal(marker(response, 'RUN_ID'), evidence[phase].run_id);
    assert.equal(
      marker(response, 'INPUT_SHA256'),
      evidence.input.sha256,
    );
    const started = Date.parse(evidence[phase].recorded_started_at);
    const completed = Date.parse(evidence[phase].recorded_completed_at);
    assert.equal(Number.isFinite(started), true);
    assert.equal(Number.isFinite(completed), true);
    assert.ok(started <= completed);
    assert.equal(evidence[phase].response_edited, false);
  }
  assert.ok(
    Date.parse(evidence.red.recorded_completed_at)
      <= Date.parse(evidence.implementation_started_at),
  );
  assert.ok(
    Date.parse(evidence.implementation_completed_at)
      <= Date.parse(evidence.green.recorded_started_at),
  );

  for (const key of ['skill', 'schema', 'validator']) {
    const snapshot = await readFile(
      path.join(packageRoot, evidence[key].snapshot_path),
    );
    assert.equal(evidence[key].sha256, sha256(snapshot));
  }
  assert.equal(evidence.red.skill_received, false);
  assert.equal(evidence.red.observed_failure, true);
  assert.equal(evidence.green.skill_received, true);
  assert.equal(evidence.green.criteria_passed, true);
  const correction = JSON.parse(await readFile(correctionPath, 'utf8'));
  assert.equal(correction.status, 'failed_graph_granularity');
  assert.equal(correction.v1_evidence_sha256, sha256(
    await readFile(evidencePath),
  ));
  assert.equal(correction.v1_raw_sha256, evidence.green.raw.sha256);
});

test('historical v1 aggregate is rejected by the corrected graph granularity contract', async () => {
  const evidence = JSON.parse(await readFile(evidencePath, 'utf8'));
  const green = await readFile(
    path.join(packageRoot, evidence.green.raw.path),
    'utf8',
  );
  const artifact = artifactFrom(green);
  const { attributes } = parseFrontmatter(artifact);
  assert.deepEqual(Object.keys(attributes).sort(), [
    'artifact_id',
    'artifact_type',
    'depends_on',
    'implemented_by',
    'project_id',
    'satisfies',
    'schema_version',
    'status',
    'supersedes',
    'verified_by',
  ]);
  assert.equal(attributes.schema_version, '1.0');
  assert.equal(attributes.artifact_id, 'REQ-ORD-001');
  assert.equal(attributes.artifact_type, 'requirements');
  assert.equal(attributes.project_id, 'orders');
  assert.equal(attributes.status, 'approval-required');
  assert.deepEqual(attributes.depends_on, ['PROF-SYS-001']);

  const document = parseRequirements(artifact);
  assert.equal(document.requirements.length, 3);
  assert.match(
    validateRequirements(document).join('\n'),
    /exactly one requirement|schema_version must be "3\.5"|frame contract/i,
  );
  const schema = JSON.parse(await readFile(path.join(
    packageRoot,
    'schemas/requirements.schema.json',
  )));
  const validateSchema = new Ajv2020({
    allErrors: true,
    strict: false,
  }).compile(schema);
  assert.equal(validateSchema(document), false);
  assert.ok(document.non_goals.length > 0);
  assert.ok(document.requirements.every((item) => item.acceptance.length > 0));
  assert.ok(document.requirements.every((item) => item.blocking));
  assert.ok(document.blocking_questions.length > 0);

});
