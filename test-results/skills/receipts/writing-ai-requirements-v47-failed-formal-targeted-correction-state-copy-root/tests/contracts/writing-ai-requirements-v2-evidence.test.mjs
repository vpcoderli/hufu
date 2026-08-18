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
  validateRequirements,
} from '../../lib/requirements.mjs';
import {
  frozenRequirementsRuntime,
} from '../helpers/frozen-requirements-runtime.mjs';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const cli = path.join(packageRoot, 'scripts/artifact-graph.mjs');
const rawPath = path.join(
  packageRoot,
  'test-results/skills/raw/writing-ai-requirements-v2-green.md',
);
const evidencePath = path.join(
  packageRoot,
  'test-results/skills/writing-ai-requirements-v2.json',
);
const captureInvalidPath = path.join(
  packageRoot,
  'test-results/skills/writing-ai-requirements-v2-capture-invalid.json',
);
const snapshotPaths = {
  skill: 'test-results/skills/snapshots/writing-ai-requirements-v2-SKILL.md',
  schema: 'test-results/skills/snapshots/writing-ai-requirements-v2-schema.json',
  validator: 'test-results/skills/snapshots/writing-ai-requirements-v2-validator.mjs',
};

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

function resolvedArtifact(source, artifactId) {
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
  if (artifactId === 'REQ-ORD-004') {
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
  if (artifactId === 'REQ-ORD-005') {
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
  const raw = await readFile(path.join(
    packageRoot,
    'test-results/skills/raw/profiling-project-v9-green.md',
  ), 'utf8');
  const [profile] = artifactsFrom(raw);
  assert.notEqual(profile, undefined);
  const file = path.join(root, '.ai-sdlc', 'artifacts', 'PROF-SYS-001.md');
  await writeFile(
    file,
    profile.replace(
      'project_id: profile-existing-repo-fixture',
      'project_id: orders',
    ),
  );
  assert.equal(runner(['register', root, file]).status, 0);
}

test('v2 behavior bytes are preserved but its fresh capture is marked invalid', async () => {
  const evidence = JSON.parse(await readFile(evidencePath, 'utf8'));
  const evidenceBytes = await readFile(evidencePath);
  const raw = await readFile(rawPath);
  const requestPath = path.join(packageRoot, evidence.request.path);
  const request = await readFile(requestPath);
  const input = await readFile(path.join(packageRoot, evidence.input.path));
  const captureInvalid = JSON.parse(await readFile(
    captureInvalidPath,
    'utf8',
  ));
  assert.equal(evidence.status, 'green');
  assert.equal(evidence.response_edited, false);
  assert.equal(evidence.raw.sha256, sha256(raw));
  assert.equal(evidence.request.sha256, sha256(request));
  assert.equal(evidence.input.sha256, sha256(input));
  assert.equal(captureInvalid.status, 'capture_invalid');
  assert.equal(captureInvalid.preserved_v2_bytes, true);
  assert.equal(captureInvalid.v2_evidence.sha256, sha256(evidenceBytes));
  assert.equal(captureInvalid.v2_raw.sha256, sha256(raw));
  assert.ok(
    Date.parse(evidence.recorded_started_at)
      < (await stat(requestPath)).mtimeMs,
  );
  for (const [name, relative] of Object.entries(snapshotPaths)) {
    const snapshot = await readFile(path.join(packageRoot, relative));
    assert.equal(evidence[name].sha256, sha256(snapshot));
  }
  assert.equal(
    raw.toString('utf8').match(
      /^RUN_ID: writing-ai-requirements-v2-green-20260728$/gm,
    )?.length,
    1,
  );
  assert.equal(
    raw.toString('utf8').match(
      /^INPUT_SHA256: sha256:b7e47946c3d3d5983e1101e6bd4ef124dc8ae0ed6412f85cc91147d08bb6470d$/gm,
    )?.length,
    1,
  );
});

test('v2 historical runtime replay fails closed without a trusted execution policy', async (t) => {
  await assert.rejects(
    frozenRequirementsRuntime(packageRoot, 2, {}),
    /Frozen runtime execution failed closed/,
  );
});
