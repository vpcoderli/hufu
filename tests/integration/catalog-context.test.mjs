import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rename, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import * as artifactCatalog from '../../lib/artifact-catalog.mjs';
import * as catalogContext from '../../lib/catalog-context.mjs';
import {
  initProject,
  loadManifest,
  manifestPath,
  registerArtifact,
  saveManifest,
  withStableAuthoringArtifactSet,
} from '../../lib/manifest.mjs';
import { approveArtifact } from '../../lib/graph.mjs';
import { routeManifest, routeProject } from '../../lib/router.mjs';
import {
  machineFixture,
  registeredFixture,
} from '../helpers/artifact-catalog-fixtures.mjs';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const cli = path.join(packageRoot, 'scripts/artifact-graph.mjs');

async function project(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ai-sdlc-context-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await initProject(root, 'catalog-project');
  return root;
}

async function install(root, artifactType, options = {}) {
  const fixture = registeredFixture(artifactType, {
    projectId: 'catalog-project',
    ...options,
  });
  const file = path.join(root, `${fixture.node.artifact_id}.md`);
  await writeFile(file, fixture.bytes);
  await registerArtifact(root, file);
  return { file, fixture };
}

test('public context command projects the policy-selected real Markdown upstreams deterministically', async (t) => {
  const root = await project(t);
  const { fixture } = await install(root, 'project-profile', {
    profileMode: 'greenfield',
  });
  const route = routeManifest(await loadManifest(root));
  assert.equal(route.next_skill, 'writing-ai-requirements');
  assert.deepEqual(route.selected_artifact_ids, []);

  const args = [cli, 'context', root, 'writing-ai-requirements'];
  const first = execFileSync(process.execPath, args, { encoding: 'utf8' });
  const second = execFileSync(process.execPath, args, { encoding: 'utf8' });
  assert.equal(first, second);
  const receipt = JSON.parse(first);
  assert.equal(receipt.context_version, 'ai-sdlc/authoring-context/1');
  assert.equal(receipt.expected_skill, 'writing-ai-requirements');
  assert.equal(receipt.project_id, 'catalog-project');
  assert.match(receipt.manifest_revision, /^sha256:[a-f0-9]{64}$/);
  assert.equal(receipt.manifest_etag, receipt.manifest_revision);
  assert.deepEqual(receipt.ordered_artifact_ids, ['PROF-SYS-001']);
  assert.equal(receipt.ordered_projections[0].artifact_content_hash, fixture.node.content_hash);
  assert.equal(receipt.ordered_projections[0].projection.artifact_type, 'project-profile');
  assert.deepEqual(receipt.route, {
    action: 'invoke-skill',
    next_skill: 'writing-ai-requirements',
    reason_code: 'MISSING_ARTIFACT',
  });
  assert.deepEqual(receipt.authority_receipts.repository, {
    authority_version: 'ai-sdlc/repository-authority/1',
    status: 'blocked',
    reason_code: 'REPOSITORY_AUTHORITY_UNAVAILABLE',
    entries: [],
  });
  assert.deepEqual(receipt.authority_receipts.executable, {
    authority_version: 'ai-sdlc/executable-authority/1',
    status: 'blocked',
    reason_code: 'EXECUTABLE_AUTHORITY_UNAVAILABLE',
    entries: [],
  });
});

test('only the stable root-and-skill orchestration API can sign an authoring context', () => {
  assert.equal(
    Object.hasOwn(artifactCatalog, 'createAuthoringContextReceipt'),
    false,
    'low-level context receipt builder must not be publicly callable',
  );
  assert.equal(
    Object.hasOwn(artifactCatalog, 'createStableAuthoringContext'),
    false,
    'the pure projector module must not expose runtime orchestration',
  );
  assert.equal(
    typeof catalogContext.createStableAuthoringContext,
    'function',
  );
});

test('stable context ignores router target selection and rejects candidate authority inputs', async (t) => {
  const root = await project(t);
  await install(root, 'project-profile', { profileMode: 'greenfield' });
  await withStableAuthoringArtifactSet(
    root,
    'writing-ai-requirements',
    async (snapshot) => {
      const route = routeManifest(snapshot.manifestSnapshot);
      assert.deepEqual(route.selected_artifact_ids, []);
      assert.deepEqual(snapshot.orderedArtifactIds, ['PROF-SYS-001']);
      return null;
    },
  );
  const receipt = await catalogContext.createStableAuthoringContext({
    root,
    expectedSkill: 'writing-ai-requirements',
  });
  assert.deepEqual(receipt.ordered_artifact_ids, ['PROF-SYS-001']);
  await assert.rejects(
    catalogContext.createStableAuthoringContext({
      root,
      expectedSkill: 'writing-ai-requirements',
      upstream_artifacts: [],
      catalog_map: {},
      hash_map: {},
    }),
    /context request.*(unexpected|closed shape)/i,
  );
});

test('approved upstream context binds the current full-hash approval ledger', async (t) => {
  const root = await project(t);
  await install(root, 'project-profile');
  await install(root, 'requirements', {
    relations: { depends_on: ['PROF-SYS-001'] },
  });
  const manifest = await loadManifest(root);
  approveArtifact(
    manifest,
    'REQ-ORD-001',
    'product-owner',
    'approved for architecture',
  );
  await saveManifest(root, manifest);

  const success = spawnSync(
    process.execPath,
    [cli, 'context', root, 'designing-ai-architecture'],
    { encoding: 'utf8' },
  );
  assert.equal(success.status, 0, success.stderr);
  assert.deepEqual(JSON.parse(success.stdout).ordered_artifact_ids, [
    'PROF-SYS-001',
    'REQ-ORD-001',
  ]);

  const staleApproval = await loadManifest(root);
  staleApproval.approvals[0].content_hash = `sha256:${'0'.repeat(64)}`;
  await writeFile(
    manifestPath(root),
    `${JSON.stringify(staleApproval, null, 2)}\n`,
  );
  const failed = spawnSync(
    process.execPath,
    [cli, 'context', root, 'designing-ai-architecture'],
    { encoding: 'utf8' },
  );
  assert.equal(failed.status, 1);
  assert.equal(failed.stdout, '');
  assert.equal(failed.stderr, 'ERROR: context failed\n');
});

test('context fails for a wrong current route, missing status, stale status, and extra current stage artifact', async (t) => {
  const root = await project(t);
  await install(root, 'project-profile');
  const wrongSkill = spawnSync(
    process.execPath,
    [cli, 'context', root, 'designing-ai-architecture'],
    { encoding: 'utf8' },
  );
  assert.equal(wrongSkill.status, 1);
  assert.equal(wrongSkill.stdout, '');
  assert.equal(wrongSkill.stderr, 'ERROR: context failed\n');

  for (const status of ['stale', 'blocked']) {
    const manifest = await loadManifest(root);
    manifest.artifacts['PROF-SYS-001'].status = status;
    const original = await readFile(manifestPath(root));
    await writeFile(
      manifestPath(root),
      `${JSON.stringify(manifest, null, 2)}\n`,
    );
    const failed = spawnSync(
      process.execPath,
      [cli, 'context', root, 'writing-ai-requirements'],
      { encoding: 'utf8' },
    );
    assert.equal(failed.status, 1, status);
    assert.equal(failed.stdout, '');
    assert.equal(failed.stderr, 'ERROR: context failed\n');
    await writeFile(manifestPath(root), original);
  }

  const manifest = await loadManifest(root);
  manifest.artifacts['PROF-SYS-002'] = {
    ...manifest.artifacts['PROF-SYS-001'],
    artifact_id: 'PROF-SYS-002',
    path: 'unrelated.md',
  };
  await writeFile(manifestPath(root), `${JSON.stringify(manifest, null, 2)}\n`);
  const extra = spawnSync(
    process.execPath,
    [cli, 'context', root, 'writing-ai-requirements'],
    { encoding: 'utf8' },
  );
  assert.equal(extra.status, 1);
  assert.equal(extra.stdout, '');
  assert.equal(extra.stderr, 'ERROR: context failed\n');
});

test('public context enforces all registered file integrity, not only the selected upstreams', async (t) => {
  const root = await project(t);
  await install(root, 'project-profile');
  const { file } = await install(root, 'requirements', {
    relations: { depends_on: ['PROF-SYS-001'] },
  });
  const manifest = await loadManifest(root);
  manifest.artifacts['REQ-ORD-001'].status = 'stale';
  await saveManifest(root, manifest);
  await writeFile(file, `${await readFile(file, 'utf8')}\ncorrupt current target\n`);

  assert.equal(
    routeManifest(await loadManifest(root)).next_skill,
    'writing-ai-requirements',
  );
  const failed = spawnSync(
    process.execPath,
    [cli, 'context', root, 'writing-ai-requirements'],
    { encoding: 'utf8' },
  );
  assert.equal(failed.status, 1);
  assert.equal(failed.stdout, '');
  assert.equal(failed.stderr, 'ERROR: context failed\n');
});

test('context routing is bound to the same Manifest snapshot across an ABA replacement', async (t) => {
  const root = await project(t);
  await install(root, 'project-profile');
  await install(root, 'requirements', {
    relations: { depends_on: ['PROF-SYS-001'] },
  });
  const requirementsManifest = await loadManifest(root);
  approveArtifact(
    requirementsManifest,
    'REQ-ORD-001',
    'product-owner',
    'approved for architecture',
  );
  await saveManifest(root, requirementsManifest);
  await install(root, 'architecture', {
    relations: {
      depends_on: ['PROF-SYS-001', 'REQ-ORD-001'],
      satisfies: ['REQ-ORD-001'],
    },
  });

  const manifestFile = manifestPath(root);
  const manifestABytes = await readFile(manifestFile);
  const manifestA = await loadManifest(root);
  assert.equal(routeManifest(manifestA).action, 'request-approval');
  const manifestB = structuredClone(manifestA);
  manifestB.artifacts['ARCH-ARC-001'].status = 'stale';
  const manifestBBytes = Buffer.from(`${JSON.stringify(manifestB, null, 2)}\n`);

  await withStableAuthoringArtifactSet(
    root,
    'designing-ai-architecture',
    async (snapshot) => {
      assert.equal(routeManifest(snapshot.manifestSnapshot).action, 'request-approval');
      await writeFile(manifestFile, manifestBBytes);
      assert.deepEqual(
        routeManifest(await loadManifest(root)),
        {
          ...routeManifest(manifestB),
        },
      );
      assert.equal(routeManifest(manifestB).next_skill, 'designing-ai-architecture');
      await writeFile(manifestFile, manifestABytes);
      return null;
    },
    ({ manifestSnapshot }) => {
      assert.equal(routeManifest(manifestSnapshot).action, 'request-approval');
    },
  );

  await assert.rejects(
    () => catalogContext.createStableAuthoringContext({
      root,
      expectedSkill: 'designing-ai-architecture',
    }),
    /current route does not invoke/i,
  );
  assert.equal(routeManifest(await loadManifest(root)).action, 'request-approval');
});

test('keeps pure projection free of Router imports and runtime orchestration', async () => {
  const projectorSource = await readFile(
    path.join(packageRoot, 'lib/artifact-catalog.mjs'),
    'utf8',
  );
  const contextSource = await readFile(
    path.join(packageRoot, 'lib/catalog-context.mjs'),
    'utf8',
  );
  assert.doesNotMatch(projectorSource, /from ['"]\.\/router\.mjs['"]/);
  assert.doesNotMatch(projectorSource, /withStableAuthoringArtifactSet/);
  assert.match(contextSource, /routeManifest\(\s*snapshot\.manifestSnapshot/);
});

test('public route blocks a current approved upstream with an invalid Machine projection', async (t) => {
  const root = await project(t);
  await install(root, 'project-profile');
  await install(root, 'requirements', {
    relations: { depends_on: ['PROF-SYS-001'] },
  });
  const requirementsManifest = await loadManifest(root);
  approveArtifact(
    requirementsManifest,
    'REQ-ORD-001',
    'product-owner',
    'approved for architecture',
  );
  await saveManifest(root, requirementsManifest);

  const invalidMachine = registeredFixture('architecture').machine;
  invalidMachine.schema_version = '2.0';
  await install(root, 'architecture', {
    machine: invalidMachine,
    relations: {
      depends_on: ['PROF-SYS-001', 'REQ-ORD-001'],
      satisfies: ['REQ-ORD-001'],
    },
  });
  const approvalRoute = await routeProject(root);
  assert.equal(approvalRoute.blocked, true, JSON.stringify(approvalRoute));
  assert.equal(approvalRoute.reason_code, 'ARTIFACT_CATALOG_INVALID');
  const beforeRejectedApproval = await readFile(manifestPath(root));
  const rejectedApproval = spawnSync(
    process.execPath,
    [
      cli,
      'approve',
      root,
      'ARCH-ARC-001',
      'architecture-owner',
      'must not approve an invalid Machine Architecture',
    ],
    { encoding: 'utf8' },
  );
  assert.equal(rejectedApproval.status, 1);
  assert.deepEqual(await readFile(manifestPath(root)), beforeRejectedApproval);
  const architectureManifest = await loadManifest(root);
  approveArtifact(
    architectureManifest,
    'ARCH-ARC-001',
    'architecture-owner',
    'approved for component design',
  );
  await saveManifest(root, architectureManifest);

  const route = await routeProject(root);
  assert.equal(route.blocked, true, JSON.stringify(route));
  assert.equal(route.action, 'blocked');
  assert.equal(route.reason_code, 'ARTIFACT_CATALOG_INVALID');
  assert.ok(route.diagnostics.some((diagnostic) => (
    diagnostic.code === 'ARTIFACT_CATALOG_INVALID'
    && diagnostic.blocking === true
  )));
});

test('public route blocks a ready Plan whose Machine projection is invalid', async (t) => {
  const root = await project(t);
  const profileId = 'PROF-SYS-001';
  const requirementId = 'REQ-ORD-001';
  const architectureId = 'ARCH-ARC-001';
  const hldId = 'HLD-CMP-001';
  const dldId = 'DLD-SYS-001';
  const testId = 'TEST-SYS-001';
  await install(root, 'project-profile');
  await install(root, 'requirements', {
    relations: { depends_on: [profileId] },
  });
  const requirementsManifest = await loadManifest(root);
  approveArtifact(
    requirementsManifest,
    requirementId,
    'product-owner',
    'approved for architecture',
  );
  await saveManifest(root, requirementsManifest);
  await install(root, 'architecture', {
    relations: {
      depends_on: [profileId, requirementId],
      satisfies: [requirementId],
    },
  });
  const architectureManifest = await loadManifest(root);
  approveArtifact(
    architectureManifest,
    architectureId,
    'architecture-owner',
    'approved for design',
  );
  await saveManifest(root, architectureManifest);
  await install(root, 'high-level-design', {
    relations: {
      depends_on: [profileId, requirementId, architectureId],
      satisfies: [requirementId],
    },
  });
  await install(root, 'detailed-design', {
    relations: {
      depends_on: [profileId, requirementId, architectureId, hldId],
      satisfies: [requirementId],
    },
  });
  await install(root, 'test-spec', {
    relations: {
      depends_on: [profileId, requirementId, architectureId, hldId, dldId],
      satisfies: [requirementId],
    },
  });

  const invalidPlanMachine = registeredFixture('execution-plan').machine;
  invalidPlanMachine.schema_version = '2.0';
  await install(root, 'execution-plan', {
    declaredStatus: 'ready',
    effectiveStatus: 'ready',
    machine: invalidPlanMachine,
    relations: {
      depends_on: [
        profileId,
        requirementId,
        architectureId,
        hldId,
        dldId,
        testId,
      ],
      satisfies: [requirementId],
    },
  });
  const planManifest = await loadManifest(root);
  planManifest.workflow_state = 'PLAN_READY';
  await saveManifest(root, planManifest);

  const route = await routeProject(root);
  assert.equal(route.blocked, true, JSON.stringify(route));
  assert.equal(route.reason_code, 'ARTIFACT_CATALOG_INVALID');
});

test('stable context signer returns deeply immutable data without caller authorities', async (t) => {
  const root = await project(t);
  await install(root, 'project-profile', { profileMode: 'greenfield' });
  const receipt = await catalogContext.createStableAuthoringContext({
    root,
    expectedSkill: 'writing-ai-requirements',
  });
  assert.equal(Object.isFrozen(receipt), true);
  assert.equal(Object.isFrozen(receipt.ordered_projections), true);
  assert.equal(Object.isFrozen(receipt.ordered_projections[0].projection), true);
  assert.equal(Object.isFrozen(receipt.authority_receipts.repository.entries), true);
});

for (const scenario of ['symlink', 'content', 'replacement', 'manifest']) {
  test(`stable context rejects ${scenario} replacement after projection`, async (t) => {
    const root = await project(t);
    const { file } = await install(root, 'project-profile');
    const originalFile = await readFile(file);
    const originalManifest = await readFile(manifestPath(root));
    const saved = `${file}.saved`;

    await assert.rejects(
      withStableAuthoringArtifactSet(
        root,
        'writing-ai-requirements',
        async (snapshot) => {
          if (scenario === 'symlink') {
            await rename(file, saved);
            await symlink(saved, file);
          } else if (scenario === 'content') {
            await writeFile(file, Buffer.concat([originalFile, Buffer.from('\nchanged\n')]));
          } else if (scenario === 'replacement') {
            await rename(file, saved);
            await writeFile(file, originalFile);
          } else {
            const manifest = JSON.parse(originalManifest);
            manifest.workflow_state = 'REQUIREMENTS_DRAFT';
            await writeFile(manifestPath(root), `${JSON.stringify(manifest, null, 2)}\n`);
          }
          return null;
        },
      ),
      /changed|revision|identity|symbolic link/i,
    );

    if (scenario === 'symlink') {
      await rm(file);
      await rename(saved, file);
    } else if (scenario === 'content') {
      await writeFile(file, originalFile);
    } else if (scenario === 'replacement') {
      await rm(file);
      await rename(saved, file);
    } else {
      await writeFile(manifestPath(root), originalManifest);
    }
  });
}

test('stable context also rechecks an unselected artifact read by routeProject', async (t) => {
  const root = await project(t);
  await install(root, 'project-profile');
  const { file } = await install(root, 'requirements', {
    relations: { depends_on: ['PROF-SYS-001'] },
  });
  const manifest = await loadManifest(root);
  manifest.artifacts['REQ-ORD-001'].status = 'stale';
  await saveManifest(root, manifest);

  await assert.rejects(
    withStableAuthoringArtifactSet(
      root,
      'writing-ai-requirements',
      async (snapshot) => {
        assert.deepEqual(snapshot.orderedArtifactIds, ['PROF-SYS-001']);
        await writeFile(file, `${await readFile(file, 'utf8')}\nchanged\n`);
        return null;
      },
    ),
    /changed|content_hash|identity/i,
  );
});

/*
 * Light track (brownfield increment): Profile -> INT -> DSN -> Plan. Both
 * gates are driven through the real `approveArtifact` transaction: an
 * unblocked increment-design registers at `approval-required` (the catalog's
 * declared-status policy for the type), which is exactly what approveArtifact
 * accepts, so gate two needs no hand-written manifest state.
 */
async function lightTrackIntent(root, { intentMachine } = {}) {
  await install(root, 'project-profile');
  await install(root, 'increment-intent', intentMachine === undefined
    ? {}
    : { machine: intentMachine });
  const manifest = await loadManifest(root);
  approveArtifact(
    manifest,
    'INT-INC-001',
    'increment-owner',
    'approved for increment design',
  );
  await saveManifest(root, manifest);
}

async function lightTrackDesign(root, { designMachine } = {}) {
  await install(root, 'increment-design', designMachine === undefined
    ? {}
    : { machine: designMachine });
  const manifest = await loadManifest(root);
  approveArtifact(
    manifest,
    'DSN-INC-001',
    'increment-owner',
    'approved for planning',
  );
  await saveManifest(root, manifest);
}

async function lightTrackPlan(root) {
  await install(root, 'execution-plan', {
    declaredStatus: 'ready',
    effectiveStatus: 'ready',
    relations: {
      depends_on: ['PROF-SYS-001', 'INT-INC-001', 'DSN-INC-001'],
    },
  });
}

test('light-track context binds the current Profile and the approved Increment Intent', async (t) => {
  const root = await project(t);
  await lightTrackIntent(root);

  const route = await routeProject(root);
  assert.equal(route.blocked, false, JSON.stringify(route));
  assert.equal(route.next_skill, 'designing-ai-increment');

  const args = [cli, 'context', root, 'designing-ai-increment'];
  const first = execFileSync(process.execPath, args, { encoding: 'utf8' });
  const second = execFileSync(process.execPath, args, { encoding: 'utf8' });
  assert.equal(first, second);
  const receipt = JSON.parse(first);
  assert.equal(receipt.expected_skill, 'designing-ai-increment');
  assert.deepEqual(receipt.ordered_artifact_ids, [
    'PROF-SYS-001',
    'INT-INC-001',
  ]);
  assert.deepEqual(
    receipt.ordered_projections.map((row) => row.artifact_type),
    ['project-profile', 'increment-intent'],
  );
  assert.deepEqual(receipt.route, {
    action: 'invoke-skill',
    next_skill: 'designing-ai-increment',
    reason_code: 'MISSING_ARTIFACT',
  });
  assert.equal(
    receipt.ordered_projections[1].projection.effective_status,
    'approved',
  );
  assert.equal(
    Object.hasOwn(
      receipt.ordered_projections[1].projection.records,
      'ACC-000001',
    ),
    true,
  );
});

test('light-track planning context binds Profile, Intent, and Design in policy order', async (t) => {
  const root = await project(t);
  await lightTrackIntent(root);
  await lightTrackDesign(root);
  await lightTrackPlan(root);

  const routed = routeManifest(await loadManifest(root), {
    profileMode: 'existing',
  });
  assert.equal(routed.next_skill, 'planning-ai-execution');

  const result = spawnSync(
    process.execPath,
    [cli, 'context', root, 'planning-ai-execution'],
    { encoding: 'utf8' },
  );
  assert.equal(result.status, 0, result.stderr);
  const receipt = JSON.parse(result.stdout);
  assert.deepEqual(receipt.ordered_artifact_ids, [
    'PROF-SYS-001',
    'INT-INC-001',
    'DSN-INC-001',
  ]);
  assert.deepEqual(
    receipt.ordered_projections.map((row) => row.artifact_type),
    ['project-profile', 'increment-intent', 'increment-design'],
  );
  assert.deepEqual(receipt.route, {
    action: 'invoke-skill',
    next_skill: 'planning-ai-execution',
    reason_code: 'TASKS_MISSING',
  });
  const design = receipt.ordered_projections[2].projection;
  assert.equal(design.effective_status, 'approved');
  assert.equal(
    design.fields['/red_bindings/0/acceptance_id'],
    'ACC-000001',
  );
});

async function installIncrementPair(root, suffix) {
  const intentId = `INT-INC-${suffix}`;
  const designId = `DSN-INC-${suffix}`;
  await install(root, 'increment-intent', {
    artifactId: intentId,
    relations: { depends_on: ['PROF-SYS-001'] },
  });
  const approvedIntent = await loadManifest(root);
  approveArtifact(
    approvedIntent,
    intentId,
    'increment-owner',
    `approved ${intentId} for increment design`,
  );
  await saveManifest(root, approvedIntent);

  const designMachine = machineFixture('increment-design');
  designMachine.upstream_refs[1].artifact_id = intentId;
  designMachine.red_bindings[0].red_observation.assertion_id = (
    `${designId}#ACC-000001::red`
  );
  await install(root, 'increment-design', {
    artifactId: designId,
    machine: designMachine,
    relations: {
      depends_on: ['PROF-SYS-001', intentId],
      satisfies: [intentId],
    },
  });
  const approvedDesign = await loadManifest(root);
  approveArtifact(
    approvedDesign,
    designId,
    'increment-owner',
    `approved ${designId} for planning`,
  );
  await saveManifest(root, approvedDesign);
}

test('light-track upstream selection orders many Intents and Designs by unsigned UTF-16 ID', async (t) => {
  const root = await project(t);
  await install(root, 'project-profile');
  // Registered newest-first so manifest insertion order disagrees with ID order.
  await installIncrementPair(root, '002');
  await installIncrementPair(root, '001');
  await install(root, 'execution-plan', {
    declaredStatus: 'ready',
    effectiveStatus: 'ready',
    relations: {
      depends_on: [
        'PROF-SYS-001',
        'INT-INC-001',
        'INT-INC-002',
        'DSN-INC-001',
        'DSN-INC-002',
      ],
    },
  });

  const manifest = await loadManifest(root);
  assert.deepEqual(
    Object.keys(manifest.artifacts).filter((id) => id.startsWith('INT-')),
    ['INT-INC-002', 'INT-INC-001'],
    'insertion order must differ from the expected selection order',
  );
  assert.deepEqual(
    manifest.artifacts['DSN-INC-002'].depends_on,
    ['PROF-SYS-001', 'INT-INC-002'],
  );

  const receipt = await catalogContext.createStableAuthoringContext({
    root,
    expectedSkill: 'planning-ai-execution',
  });
  assert.deepEqual(receipt.ordered_artifact_ids, [
    'PROF-SYS-001',
    'INT-INC-001',
    'INT-INC-002',
    'DSN-INC-001',
    'DSN-INC-002',
  ]);
  assert.deepEqual(
    receipt.ordered_projections.map((row) => row.artifact_type),
    [
      'project-profile',
      'increment-intent',
      'increment-intent',
      'increment-design',
      'increment-design',
    ],
  );
});

test('mixed-track upstreams are rejected fail-closed when issuing a planning context', async (t) => {
  const root = await project(t);
  await lightTrackIntent(root);
  await lightTrackDesign(root);
  await lightTrackPlan(root);
  await install(root, 'test-spec', {
    relations: { depends_on: ['PROF-SYS-001'] },
  });

  await assert.rejects(
    () => catalogContext.createStableAuthoringContext({
      root,
      expectedSkill: 'planning-ai-execution',
    }),
    /mixed-track/i,
  );
  const failed = spawnSync(
    process.execPath,
    [cli, 'context', root, 'planning-ai-execution'],
    { encoding: 'utf8' },
  );
  assert.equal(failed.status, 1);
  assert.equal(failed.stdout, '');
  assert.equal(failed.stderr, 'ERROR: context failed\n');
});

test('mixed-track upstreams are rejected fail-closed when issuing an increment design context', async (t) => {
  const root = await project(t);
  await lightTrackIntent(root);
  await install(root, 'detailed-design', {
    relations: { depends_on: ['PROF-SYS-001'] },
  });

  await assert.rejects(
    () => catalogContext.createStableAuthoringContext({
      root,
      expectedSkill: 'designing-ai-increment',
    }),
    /mixed-track/i,
  );
});

test('a red binding naming an acceptance the upstream Intent never defines is rejected', async (t) => {
  const root = await project(t);
  await lightTrackIntent(root);
  const designMachine = machineFixture('increment-design');
  designMachine.delta_scope[0].acceptance_refs = ['ACC-000002'];
  designMachine.red_bindings[0].acceptance_id = 'ACC-000002';
  designMachine.red_bindings[0].red_observation.assertion_id = (
    'DSN-INC-001#ACC-000002::red'
  );
  await lightTrackDesign(root, { designMachine });
  await lightTrackPlan(root);

  await assert.rejects(
    () => catalogContext.createStableAuthoringContext({
      root,
      expectedSkill: 'planning-ai-execution',
    }),
    /acceptance/i,
  );
});

test('an upstream Intent acceptance with no red binding is rejected', async (t) => {
  const root = await project(t);
  const intentMachine = machineFixture('increment-intent');
  intentMachine.acceptance.push({
    acceptance_id: 'ACC-000002',
    given: 'A second registered increment fixture.',
    when: 'The projector reads the second acceptance.',
    then: 'The projection exposes two acceptance records.',
  });
  await lightTrackIntent(root, { intentMachine });
  await lightTrackDesign(root);
  await lightTrackPlan(root);

  await assert.rejects(
    () => catalogContext.createStableAuthoringContext({
      root,
      expectedSkill: 'planning-ai-execution',
    }),
    /acceptance/i,
  );
});

/*
 * Both light-track gates must be re-verifiable from the receipt, exactly as
 * Requirements and Architecture are: the planning context re-resolves each
 * approval against the hash-bound ledger record under the stable snapshot.
 * Before the approval locator covered the increment types, an INT/DSN
 * receipt could not be re-verified at all - the context simply skipped both
 * gates and issued planning authority on an approval nobody rechecked.
 */
test('light-track planning context re-verifies both increment approvals against the ledger', async (t) => {
  const root = await project(t);
  await lightTrackIntent(root);
  await lightTrackDesign(root);
  await lightTrackPlan(root);

  const context = async () => spawnSync(
    process.execPath,
    [cli, 'context', root, 'planning-ai-execution'],
    { encoding: 'utf8' },
  );

  const issued = await context();
  assert.equal(issued.status, 0, issued.stderr);
  const receipt = JSON.parse(issued.stdout);
  assert.deepEqual(
    receipt.ordered_projections
      .filter((row) => row.projection.effective_status === 'approved')
      .map((row) => row.artifact_id),
    ['INT-INC-001', 'DSN-INC-001'],
  );

  const pristine = await loadManifest(root);
  for (const artifactId of ['INT-INC-001', 'DSN-INC-001']) {
    for (const tamper of [
      (approvals) => {
        approvals.find(
          (record) => record.artifact_id === artifactId,
        ).content_hash = `sha256:${'0'.repeat(64)}`;
      },
      (approvals) => {
        const index = approvals.findIndex(
          (record) => record.artifact_id === artifactId,
        );
        approvals.splice(index, 1);
      },
      (approvals) => {
        approvals.push(structuredClone(approvals.find(
          (record) => record.artifact_id === artifactId,
        )));
      },
    ]) {
      const tampered = structuredClone(pristine);
      tamper(tampered.approvals);
      await writeFile(
        manifestPath(root),
        `${JSON.stringify(tampered, null, 2)}\n`,
      );

      const failed = await context();
      assert.equal(failed.status, 1, `${artifactId}: ${failed.stdout}`);
      assert.equal(failed.stdout, '');
      assert.equal(failed.stderr, 'ERROR: context failed\n');
    }
  }

  // The untampered ledger still issues the same receipt.
  await writeFile(
    manifestPath(root),
    `${JSON.stringify(pristine, null, 2)}\n`,
  );
  const reissued = await context();
  assert.equal(reissued.status, 0, reissued.stderr);
  assert.equal(reissued.stdout, issued.stdout);
});
