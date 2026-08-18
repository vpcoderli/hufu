import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  registeredFixture,
} from '../helpers/artifact-catalog-fixtures.mjs';
import { requirementsDocument } from '../helpers/requirements-v38.mjs';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const cli = path.join(packageRoot, 'scripts/artifact-graph.mjs');

function run(args) {
  return spawnSync(process.execPath, [cli, ...args], {
    encoding: 'utf8',
  });
}

async function project(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ai-sdlc-chain-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const initialized = run(['init', root, 'chain-project']);
  assert.equal(initialized.status, 0, initialized.stderr);
  return root;
}

async function register(root, artifactType, relations, options = {}) {
  const fixture = registeredFixture(artifactType, {
    projectId: 'chain-project',
    relations,
    ...options,
  });
  const file = path.join(root, `${fixture.node.artifact_id}.md`);
  await writeFile(file, fixture.bytes);
  const result = run(['register', root, file]);
  assert.equal(result.status, 0, result.stderr);
  return fixture.node.artifact_id;
}

function route(root, expectedSkill) {
  const result = run(['route', root]);
  assert.equal(result.status, 0, result.stderr);
  const receipt = JSON.parse(result.stdout);
  assert.equal(receipt.action, 'invoke-skill');
  assert.equal(receipt.next_skill, expectedSkill);
  return receipt;
}

function context(root, expectedSkill, expectedIds) {
  const result = run(['context', root, expectedSkill]);
  assert.equal(result.status, 0, result.stderr);
  const receipt = JSON.parse(result.stdout);
  assert.equal(receipt.context_version, 'ai-sdlc/authoring-context/1');
  assert.deepEqual(receipt.ordered_artifact_ids, expectedIds);
  assert.deepEqual(
    receipt.ordered_projections.map((row) => row.artifact_id),
    expectedIds,
  );
  for (const row of receipt.ordered_projections) {
    assert.equal(
      row.projection.artifact_content_hash,
      row.artifact_content_hash,
    );
    assert.match(row.projection_hash, /^sha256:[a-f0-9]{64}$/);
  }
  return receipt;
}

function approve(root, artifactId, actor) {
  const result = run([
    'approve',
    root,
    artifactId,
    actor,
    `approve ${artifactId} for the next design phase`,
  ]);
  assert.equal(result.status, 0, result.stderr);
}

test('public commands build and project the complete Profile-to-Plan chain', async (t) => {
  const root = await project(t);
  /*
   * This test exercises full-chain context projection end to end, so its
   * Profile must be explicitly greenfield: profileMachine()'s default mode
   * is 'existing', and an existing-mode Profile with an empty authoring
   * graph now (correctly) routes to the light track's writing-ai-increment
   * instead of writing-ai-requirements.
   */
  const profile = await register(root, 'project-profile', {}, {
    profileMode: 'greenfield',
  });
  route(root, 'writing-ai-requirements');
  context(root, 'writing-ai-requirements', [profile]);

  const requirement = await register(
    root,
    'requirements',
    { depends_on: [profile] },
    {
      machine: requirementsDocument({
        includeQuality: true,
        includeUncertainty: false,
      }),
    },
  );
  approve(root, requirement, 'product-owner');
  route(root, 'designing-ai-architecture');
  context(root, 'designing-ai-architecture', [profile, requirement]);

  const architecture = await register(root, 'architecture', {
    depends_on: [profile, requirement],
    satisfies: [requirement],
  });
  approve(root, architecture, 'architecture-owner');
  route(root, 'designing-ai-components');
  context(root, 'designing-ai-components', [
    profile,
    requirement,
    architecture,
  ]);

  const hld = await register(root, 'high-level-design', {
    depends_on: [profile, requirement, architecture],
    satisfies: [requirement],
  });
  route(root, 'designing-ai-implementation');
  context(root, 'designing-ai-implementation', [
    profile,
    requirement,
    architecture,
    hld,
  ]);

  const dld = await register(root, 'detailed-design', {
    depends_on: [profile, requirement, architecture, hld],
    satisfies: [requirement],
  });
  route(root, 'designing-ai-tests');
  context(root, 'designing-ai-tests', [
    profile,
    requirement,
    architecture,
    hld,
    dld,
  ]);

  const testSpec = await register(root, 'test-spec', {
    depends_on: [profile, requirement, architecture, hld, dld],
    satisfies: [requirement],
  });
  route(root, 'planning-ai-execution');
  context(root, 'planning-ai-execution', [
    profile,
    requirement,
    architecture,
    hld,
    dld,
    testSpec,
  ]);

  const plan = await register(root, 'execution-plan', {
    depends_on: [
      profile,
      requirement,
      architecture,
      hld,
      dld,
      testSpec,
    ],
    satisfies: [requirement],
  }, {
    declaredStatus: 'ready',
    effectiveStatus: 'ready',
  });
  const validation = run(['validate', root]);
  assert.equal(validation.status, 0, validation.stderr);
  assert.equal(validation.stdout, 'PASS: manifest is valid\n');
  assert.equal(plan, 'PLAN-SYS-001');
});
