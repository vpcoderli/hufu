import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { approveArtifact } from '../../lib/graph.mjs';
import { routeManifest } from '../../lib/router.mjs';
import {
  initProject,
  loadManifest,
  manifestPath,
  registerArtifact,
  saveManifest,
} from '../../lib/manifest.mjs';
import { materializePlan } from '../../lib/plan-materialization.mjs';
import {
  registeredFixture,
} from '../helpers/artifact-catalog-fixtures.mjs';
import {
  createMaterializedTaskProject,
} from '../helpers/plan-runtime-project.mjs';
import { taskExecutionAuthorityHash } from '../../lib/task-execution-authority.mjs';

const transactionImport = await import('../../lib/task-transaction.mjs')
  .then((module) => ({ module }))
  .catch((error) => ({ error }));
const transitionTask = transactionImport.module?.transitionTask;
const behaviorSkip = typeof transitionTask === 'function'
  ? false
  : 'transitionTask is not implemented yet; the API exposure test is RED';

const projectId = 'task-transaction-project';
const ids = Object.freeze({
  profile: 'PROF-SYS-001',
  requirements: 'REQ-ORD-001',
  architecture: 'ARCH-ARC-001',
  hld: 'HLD-CMP-001',
  dld: 'DLD-SYS-001',
  test: 'TEST-SYS-001',
  plan: 'PLAN-SYS-001',
  predecessor: 'TASK-ALPHA-001',
  target: 'TASK-ZETA-001',
  terminal: 'TASK-OMEGA-001',
  unsupported: 'RPT-SYS-001',
});

const foundation = Object.freeze([
  ['profile', 'project-profile'],
  ['requirements', 'requirements'],
  ['architecture', 'architecture'],
  ['hld', 'high-level-design'],
  ['dld', 'detailed-design'],
  ['test', 'test-spec'],
  ['plan', 'execution-plan'],
]);

const defaultDependencies = Object.freeze(foundation.map(([key]) => ids[key]));

function genericSource({
  artifactId,
  artifactType,
  status,
  dependsOn = [],
}) {
  return `---
schema_version: "1.0"
artifact_id: ${artifactId}
artifact_type: ${artifactType}
project_id: ${projectId}
status: ${status}
depends_on: ${JSON.stringify(dependsOn)}
satisfies: []
verified_by: []
implemented_by: []
supersedes: []
---
# ${artifactId}
`;
}

async function writeAndRegister(root, {
  artifactId,
  artifactType,
  status,
  dependsOn = [],
}) {
  let bytes;
  if (foundation.some(([, type]) => type === artifactType)) {
    bytes = registeredFixture(artifactType, {
      artifactId,
      declaredStatus: status,
      effectiveStatus: status,
      projectId,
      relations: { depends_on: dependsOn },
    }).bytes;
  } else {
    bytes = Buffer.from(genericSource({
      artifactId,
      artifactType,
      status,
      dependsOn,
    }));
  }
  const file = path.join(root, '.ai-sdlc', 'artifacts', `${artifactId}.md`);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, bytes);
  await registerArtifact(root, file);
  return file;
}

function exactExecutionState(manifest) {
  const tasks = Object.values(manifest.artifacts)
    .filter(({ artifact_type }) => artifact_type === 'task');
  return {
    active_tasks: tasks
      .filter(({ status }) => ['in-progress', 'implemented'].includes(status))
      .map(({ artifact_id }) => artifact_id)
      .sort(),
    completed_tasks: tasks
      .filter(({ status }) => ['completed', 'verified', 'delivered'].includes(status))
      .map(({ artifact_id }) => artifact_id)
      .sort(),
  };
}

function initialWorkflow(manifest) {
  const statuses = Object.values(manifest.artifacts)
    .filter(({ artifact_type }) => artifact_type === 'task')
    .map(({ status }) => status);
  if (statuses.includes('ready')) return 'PLAN_READY';
  if (statuses.includes('in-progress')) return 'IMPLEMENTING';
  if (statuses.includes('implemented')) return 'REVIEWING';
  if (statuses.some((status) => ['completed', 'verified', 'delivered'].includes(status))) {
    return 'VERIFYING';
  }
  return 'PLAN_READY';
}

async function approve(root, artifactId) {
  const manifest = await loadManifest(root);
  approveArtifact(
    manifest,
    artifactId,
    'task-transaction-owner',
    `Approve ${artifactId} for the Task transaction fixture`,
  );
  await saveManifest(root, manifest);
}

async function project(t, options = {}) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'task-transaction-unit-'));
  t.after(() => rm(root, { force: true, recursive: true }));
  await initProject(root, projectId);

  const statuses = {
    profile: 'ready',
    requirements: 'approved',
    architecture: 'approved',
    hld: 'ready',
    dld: 'ready',
    test: 'ready',
    plan: 'ready',
    ...options.foundationStatuses,
  };

  for (const [key, artifactType] of foundation) {
    const requested = statuses[key];
    const registrationStatus = key === 'profile' && requested === 'stale'
      ? 'ready'
      : requested;
    const mustApprove = (
      ['requirements', 'architecture'].includes(key)
      && registrationStatus === 'approved'
    );
    await writeAndRegister(root, {
      artifactId: ids[key],
      artifactType,
      status: mustApprove ? 'approval-required' : registrationStatus,
      dependsOn: key === 'requirements'
        ? [ids.profile]
        : key === 'architecture'
          ? [ids.profile, ids.requirements]
          : [],
    });
    if (mustApprove) await approve(root, ids[key]);
  }

  if (options.unsupportedDependency === true) {
    await writeAndRegister(root, {
      artifactId: ids.unsupported,
      artifactType: 'delivery-report',
      status: 'ready',
    });
  }

  if (options.predecessorStatus !== undefined) {
    await writeAndRegister(root, {
      artifactId: ids.predecessor,
      artifactType: 'task',
      status: options.predecessorStatus,
      dependsOn: defaultDependencies,
    });
  }

  const targetDependencies = options.targetDependencies ?? [
    ...defaultDependencies,
    ...(options.predecessorStatus === undefined ? [] : [ids.predecessor]),
    ...(options.unsupportedDependency === true ? [ids.unsupported] : []),
  ];
  const targetFile = await writeAndRegister(root, {
    artifactId: ids.target,
    artifactType: options.targetType ?? 'task',
    status: options.targetStatus ?? 'ready',
    dependsOn: targetDependencies,
  });

  const manifest = await loadManifest(root);
  if (statuses.profile === 'stale') {
    manifest.artifacts[ids.profile].status = 'stale';
  }
  manifest.execution_state = exactExecutionState(manifest);
  manifest.workflow_state = initialWorkflow(manifest);
  await saveManifest(root, manifest);
  return { root, targetFile };
}

async function manifestBytes(root) {
  return readFile(manifestPath(root));
}

async function materializedTargetFile(root) {
  const manifest = await loadManifest(root);
  return path.join(root, manifest.artifacts[ids.target].path);
}

async function implementAuthorizedSource(root) {
  await writeFile(
    path.join(root, 'src', 'alpha.mjs'),
    'export const alpha = "ready";\n',
  );
}

async function writeAcceptedReport(root, taskId) {
  const reportId = 'REPORT-ZETA-001';
  const actualProjectId = (await loadManifest(root)).project_id;
  const machine = {
    schema_version: '1.0',
    artifact_type: 'delivery-report',
    artifact_id: reportId,
    project_id: actualProjectId,
    reviewed_task_ids: [taskId],
    execution_authority_sha256: taskExecutionAuthorityHash(
      (await loadManifest(root)).artifacts[taskId].execution_authority,
    ),
    reviewed_sources: structuredClone(
      (await loadManifest(root)).artifacts[taskId]
        .execution_authority.authorized_sources_after,
    ),
    review_status: 'accepted',
    checks: [{
      check_id: 'RVW-000001',
      task_id: taskId,
      command: 'node --check authorized source',
      result: 'pass',
      observation: 'The exact materialized Task diff passed review.',
    }],
    findings: [],
    blockers: [],
  };
  const file = path.join(root, '.ai-sdlc', 'artifacts', `${reportId}.md`);
  await writeFile(file, `---
schema_version: "1.0"
artifact_id: ${reportId}
artifact_type: delivery-report
project_id: ${actualProjectId}
status: completed
depends_on: ${JSON.stringify([taskId])}
satisfies: []
verified_by: []
implemented_by: []
supersedes: []
---
# Accepted Delivery Report

## Machine Delivery Report
\`\`\`json
${JSON.stringify(machine, null, 2)}
\`\`\`
`);
  await registerArtifact(root, file);
}

async function writeTaskReport(root, {
  reportId,
  reviewStatus,
  taskId,
}) {
  const manifest = await loadManifest(root);
  const actualProjectId = manifest.project_id;
  const authority = manifest.artifacts[taskId].execution_authority;
  const accepted = reviewStatus === 'accepted';
  const machine = {
    schema_version: '1.0',
    artifact_type: 'delivery-report',
    artifact_id: reportId,
    project_id: actualProjectId,
    reviewed_task_ids: [taskId],
    execution_authority_sha256: taskExecutionAuthorityHash(authority),
    reviewed_sources: structuredClone(authority.authorized_sources_after),
    review_status: reviewStatus,
    checks: [{
      check_id: 'RVW-000001',
      task_id: taskId,
      command: 'node --check authorized source',
      result: accepted ? 'pass' : 'fail',
      observation: accepted
        ? 'The exact materialized Task diff passed review.'
        : 'The exact materialized Task diff requires repair.',
    }],
    findings: accepted ? [] : [{
      finding_id: 'FND-000001',
      task_id: taskId,
      severity: 'P1',
      status: 'open',
      statement: 'Repair the current implementation before acceptance.',
      evidence: 'The focused review check returned a reproducible mismatch.',
    }],
    blockers: [],
  };
  const file = path.join(root, '.ai-sdlc', 'artifacts', `${reportId}.md`);
  await writeFile(file, `---
schema_version: "1.0"
artifact_id: ${reportId}
artifact_type: delivery-report
project_id: ${actualProjectId}
status: ${accepted ? 'completed' : 'ready'}
depends_on: ${JSON.stringify([taskId])}
satisfies: []
verified_by: []
implemented_by: []
supersedes: []
---
# ${accepted ? 'Accepted' : 'Changes-required'} Delivery Report

## Machine Delivery Report
\`\`\`json
${JSON.stringify(machine, null, 2)}
\`\`\`
`);
  await registerArtifact(root, file);
}

async function implementDisjointTask(root, taskId, sourceName) {
  await transitionTask(root, taskId, 'start');
  await writeFile(
    path.join(root, 'src', `${sourceName}.mjs`),
    `export const ${sourceName} = "ready";\n`,
  );
  await transitionTask(root, taskId, 'implement');
}

async function assertRejectedAtomically(root, action, reason) {
  const beforeManifest = await manifestBytes(root);
  const targetPath = path.join(
    root,
    (await loadManifest(root)).artifacts[ids.target].path,
  );
  const beforeTask = await readFile(targetPath);
  await assert.rejects(() => transitionTask(root, ids.target, action, reason));
  assert.deepEqual(await manifestBytes(root), beforeManifest);
  assert.deepEqual(await readFile(targetPath), beforeTask);
}

test('transitionTask is exposed from the public task transaction module', () => {
  assert.ifError(transactionImport.error);
  assert.equal(typeof transitionTask, 'function');
  assert.equal(transitionTask.length >= 3, true);
});

test('fixture establishes executable gates through registration and approval APIs', async (t) => {
  const { root } = await createMaterializedTaskProject(t);
  const manifest = await loadManifest(root);
  assert.equal(manifest.artifacts[ids.target].status, 'ready');
  assert.deepEqual(manifest.execution_state, {
    active_tasks: [],
    completed_tasks: [],
  });
  assert.equal(manifest.workflow_state, 'PLAN_READY');
  for (const key of ['profile', 'hld', 'dld', 'test', 'plan']) {
    assert.equal(manifest.artifacts[ids[key]].status, 'ready');
  }
  for (const key of ['requirements', 'architecture']) {
    const node = manifest.artifacts[ids[key]];
    assert.equal(node.status, 'approved');
    assert.equal(
      manifest.approvals.some((approval) => (
        approval.artifact_id === node.artifact_id
        && approval.content_hash === node.content_hash
      )),
      true,
    );
  }
});

test('ready -> in-progress -> implemented -> completed is atomic and deterministic', {
  skip: behaviorSkip,
}, async (t) => {
  const { root } = await createMaterializedTaskProject(t);
  const targetFile = await materializedTargetFile(root);
  const taskBytes = await readFile(targetFile);
  for (const expected of [
    {
      action: 'start',
      status: 'in-progress',
      workflow: 'IMPLEMENTING',
      execution: { active_tasks: [ids.target], completed_tasks: [] },
    },
    {
      action: 'implement',
      status: 'implemented',
      workflow: 'REVIEWING',
      execution: { active_tasks: [ids.target], completed_tasks: [] },
    },
    {
      action: 'complete',
      status: 'completed',
      workflow: 'VERIFYING',
      execution: { active_tasks: [], completed_tasks: [ids.target] },
    },
  ]) {
    if (expected.action === 'implement') {
      await implementAuthorizedSource(root);
    }
    if (expected.action === 'complete') {
      await writeAcceptedReport(root, ids.target);
    }
    await transitionTask(root, ids.target, expected.action);
    const manifest = await loadManifest(root);
    assert.equal(manifest.artifacts[ids.target].status, expected.status);
    assert.deepEqual(manifest.execution_state, expected.execution);
    assert.deepEqual(manifest.execution_state, exactExecutionState(manifest));
    assert.equal(manifest.workflow_state, expected.workflow);
    assert.deepEqual(await readFile(targetFile), taskBytes);
  }
});

test('a Task cannot change another Task authorized path between start and implement', {
  skip: behaviorSkip,
}, async (t) => {
  const { root } = await createMaterializedTaskProject(t, {
    withPredecessor: true,
    disjoint: true,
  });
  await transitionTask(root, ids.predecessor, 'start');
  await writeFile(
    path.join(root, 'src', 'alpha.mjs'),
    'export const alpha = "ready";\n',
  );
  await writeFile(
    path.join(root, 'src', 'beta.mjs'),
    'export const beta = "changed outside predecessor scope";\n',
  );
  const before = await manifestBytes(root);

  await assert.rejects(
    () => transitionTask(root, ids.predecessor, 'implement'),
    /another Task authorized source/,
  );

  assert.deepEqual(await manifestBytes(root), before);
  assert.equal(
    (await loadManifest(root)).artifacts[ids.predecessor].status,
    'in-progress',
  );
});

test('first start accepts only exact source changes explained by executed dependencies', {
  skip: behaviorSkip,
}, async (t) => {
  const { root } = await createMaterializedTaskProject(t, {
    withPredecessor: true,
    disjoint: true,
    withTransitiveSuccessor: true,
  });

  for (const drift of [
    {
      label: 'target Task path',
      relativePath: 'src/alpha.mjs',
      bytes: 'export const alpha = "tampered before first start";\n',
    },
    {
      label: 'future Task path',
      relativePath: 'src/beta.mjs',
      bytes: 'export const beta = "tampered before alpha start";\n',
    },
    {
      label: 'transitive future Task path',
      relativePath: 'src/gamma.mjs',
      bytes: 'export const gamma = "tampered before alpha start";\n',
    },
    {
      label: 'unrelated protected path',
      relativePath: 'tests/gamma.test.mjs',
      bytes: 'unrelated protected drift\n',
    },
  ]) {
    const absolutePath = path.join(root, drift.relativePath);
    const originalBytes = await readFile(absolutePath);
    await writeFile(absolutePath, drift.bytes);
    const beforeRejectedStart = await manifestBytes(root);
    await assert.rejects(
      () => transitionTask(root, ids.predecessor, 'start'),
      /start boundary|materialized source baseline|out-of-scope file change/,
      drift.label,
    );
    assert.deepEqual(
      await manifestBytes(root),
      beforeRejectedStart,
      `${drift.label} mutated Manifest`,
    );
    assert.equal(
      (await loadManifest(root)).artifacts[ids.predecessor].status,
      'ready',
    );
    await writeFile(absolutePath, originalBytes);
  }

  await implementDisjointTask(root, ids.predecessor, 'alpha');
  const acceptedAlpha = await readFile(path.join(root, 'src', 'alpha.mjs'));
  await writeFile(
    path.join(root, 'src', 'alpha.mjs'),
    'export const alpha = "tampered after predecessor authority";\n',
  );
  const beforeStaleDependencyStart = await manifestBytes(root);
  await assert.rejects(
    () => transitionTask(root, ids.target, 'start'),
    /start boundary.*authority|execution authority.*stale/,
  );
  assert.deepEqual(await manifestBytes(root), beforeStaleDependencyStart);
  await writeFile(path.join(root, 'src', 'alpha.mjs'), acceptedAlpha);
  await transitionTask(root, ids.target, 'start');
  await writeFile(
    path.join(root, 'src', 'beta.mjs'),
    'export const beta = "ready";\n',
  );
  await transitionTask(root, ids.target, 'implement');
  await transitionTask(root, ids.terminal, 'start');

  const manifest = await loadManifest(root);
  assert.equal(manifest.artifacts[ids.predecessor].status, 'implemented');
  assert.equal(manifest.artifacts[ids.target].status, 'implemented');
  assert.equal(manifest.artifacts[ids.terminal].status, 'in-progress');
});

test('re-materialization cannot rebase a pristine ready Task over source drift', {
  skip: behaviorSkip,
}, async (t) => {
  const { root } = await createMaterializedTaskProject(t, {
    withPredecessor: true,
    disjoint: true,
  });
  await writeFile(
    path.join(root, 'src', 'alpha.mjs'),
    'export const alpha = "tampered before repeat materialization";\n',
  );
  const before = await manifestBytes(root);

  await assert.rejects(
    () => materializePlan(root, ids.plan),
    /cannot rebase|materialized source baseline/,
  );

  assert.deepEqual(await manifestBytes(root), before);
  assert.equal(
    (await loadManifest(root)).artifacts[ids.predecessor].status,
    'ready',
  );
});

test('re-materialization cannot rebase the same Plan after Task status drift', {
  skip: behaviorSkip,
}, async (t) => {
  const { root } = await createMaterializedTaskProject(t);
  const manifest = await loadManifest(root);
  manifest.artifacts[ids.target].status = 'stale';
  await saveManifest(root, manifest);
  await writeFile(
    path.join(root, 'src', 'alpha.mjs'),
    'export const alpha = "tampered behind stale status";\n',
  );
  const before = await manifestBytes(root);

  await assert.rejects(
    () => materializePlan(root, ids.plan),
    /cannot rebase|materialized source baseline/,
  );

  assert.deepEqual(await manifestBytes(root), before);
  assert.equal((await loadManifest(root)).artifacts[ids.target].status, 'stale');
});

test('normal start rejects an executable dependency status without execution authority', {
  skip: behaviorSkip,
}, async (t) => {
  const { root } = await createMaterializedTaskProject(t, {
    withPredecessor: true,
    disjoint: true,
  });
  const manifest = await loadManifest(root);
  manifest.artifacts[ids.predecessor].status = 'implemented';
  manifest.execution_state = exactExecutionState(manifest);
  manifest.workflow_state = initialWorkflow(manifest);
  await saveManifest(root, manifest);
  const before = await manifestBytes(root);

  await assert.rejects(
    () => transitionTask(root, ids.target, 'start'),
    /execution authority|start boundary.*authority/,
  );

  assert.deepEqual(await manifestBytes(root), before);
  assert.equal((await loadManifest(root)).artifacts[ids.target].status, 'ready');
});

test('RED, verification, and precommit guards close over every other Task path', {
  skip: behaviorSkip,
}, async (t) => {
  await t.test('RED command', async (t) => {
    const { root } = await createMaterializedTaskProject(t, {
      withPredecessor: true,
      disjoint: true,
      redMutatesNonTarget: true,
    });
    const before = await manifestBytes(root);

    await assert.rejects(
      () => transitionTask(root, ids.predecessor, 'start'),
      /Workspace authority|Plan-authorized source|out-of-scope file change/,
    );

    assert.deepEqual(await manifestBytes(root), before);
    assert.equal(
      (await loadManifest(root)).artifacts[ids.predecessor].status,
      'ready',
    );
  });

  await t.test('verification command', async (t) => {
    const { root } = await createMaterializedTaskProject(t, {
      withPredecessor: true,
      disjoint: true,
      verificationMutatesNonTarget: true,
    });
    await transitionTask(root, ids.predecessor, 'start');
    await writeFile(
      path.join(root, 'src', 'alpha.mjs'),
      'export const alpha = "ready";\n',
    );
    const before = await manifestBytes(root);

    await assert.rejects(
      () => transitionTask(root, ids.predecessor, 'implement'),
      /Workspace authority|another Task authorized source|out-of-scope file change/,
    );

    assert.deepEqual(await manifestBytes(root), before);
    assert.equal(
      (await loadManifest(root)).artifacts[ids.predecessor].status,
      'in-progress',
    );
  });

  await t.test('Manifest precommit', async (t) => {
    const { root } = await createMaterializedTaskProject(t, {
      withPredecessor: true,
      disjoint: true,
    });
    await transitionTask(root, ids.predecessor, 'start');
    await writeFile(
      path.join(root, 'src', 'alpha.mjs'),
      'export const alpha = "ready";\n',
    );
    const before = await manifestBytes(root);
    const originalOpen = fs.promises.open;
    let injected = false;
    fs.promises.open = async function injectBeforeManifestPrecommit(
      target,
      ...args
    ) {
      const handle = await originalOpen(target, ...args);
      if (
        !injected
        && path.dirname(String(target)) === path.join(root, '.ai-sdlc')
        && /^\.manifest\.json\..+\.tmp$/.test(path.basename(String(target)))
      ) {
        injected = true;
        await writeFile(
          path.join(root, 'src', 'beta.mjs'),
          'precommit changed beta\n',
        );
      }
      return handle;
    };
    syncBuiltinESMExports();
    try {
      await assert.rejects(
        () => transitionTask(root, ids.predecessor, 'implement'),
        /Authorized workspace sources changed before Task commit|Workspace authority/,
      );
    } finally {
      fs.promises.open = originalOpen;
      syncBuiltinESMExports();
    }

    assert.equal(injected, true);
    assert.deepEqual(await manifestBytes(root), before);
    assert.equal(
      (await loadManifest(root)).artifacts[ids.predecessor].status,
      'in-progress',
    );
  });
});

test('rework atomically invalidates every transitive successor and old report, then permits ordered fresh execution', {
  skip: behaviorSkip,
}, async (t) => {
  const { root } = await createMaterializedTaskProject(t, {
    withPredecessor: true,
    disjoint: true,
    withTransitiveSuccessor: true,
  });

  await implementDisjointTask(root, ids.predecessor, 'alpha');
  await implementDisjointTask(root, ids.target, 'beta');
  await writeTaskReport(root, {
    reportId: 'REPORT-ZETA-001',
    reviewStatus: 'accepted',
    taskId: ids.target,
  });
  await implementDisjointTask(root, ids.terminal, 'gamma');
  await writeTaskReport(root, {
    reportId: 'REPORT-OMEGA-001',
    reviewStatus: 'accepted',
    taskId: ids.terminal,
  });
  await transitionTask(root, ids.terminal, 'complete');
  await writeTaskReport(root, {
    reportId: 'REPORT-ALPHA-001',
    reviewStatus: 'changes-required',
    taskId: ids.predecessor,
  });

  const before = await loadManifest(root);
  const oldTargetAuthority = taskExecutionAuthorityHash(
    before.artifacts[ids.target].execution_authority,
  );
  const oldTerminalAuthority = taskExecutionAuthorityHash(
    before.artifacts[ids.terminal].execution_authority,
  );

  const reworked = await transitionTask(root, ids.predecessor, 'rework');
  let manifest = await loadManifest(root);
  assert.deepEqual(reworked.invalidated_successor_task_ids, [
    ids.terminal,
    ids.target,
  ]);
  assert.deepEqual(reworked.superseded_report_ids, [
    'REPORT-ALPHA-001',
    'REPORT-OMEGA-001',
    'REPORT-ZETA-001',
  ]);
  assert.equal(manifest.artifacts[ids.predecessor].status, 'in-progress');
  for (const taskId of [ids.target, ids.terminal]) {
    assert.equal(manifest.artifacts[taskId].status, 'ready');
  }
  for (const reportId of reworked.superseded_report_ids) {
    assert.equal(manifest.artifacts[reportId].status, 'superseded');
  }
  for (const taskId of [ids.target, ids.terminal]) {
    const authority = manifest.artifacts[taskId].execution_authority;
    assert.equal(authority.authorized_sources_after, null);
    assert.equal(authority.implementation_observations, null);
  }
  assert.deepEqual(manifest.execution_state, {
    active_tasks: [ids.predecessor],
    completed_tasks: [],
  });
  assert.deepEqual(routeManifest(manifest).selected_artifact_ids, [
    ids.predecessor,
  ]);

  await writeFile(
    path.join(root, 'src', 'alpha.mjs'),
    'export const alpha = "ready"; // repaired predecessor\n',
  );
  await transitionTask(root, ids.predecessor, 'implement');
  manifest = await loadManifest(root);
  assert.deepEqual(routeManifest(manifest).selected_artifact_ids, [ids.target]);

  for (const drift of [
    {
      label: 'replayed ancestor path outside fresh authority',
      relativePath: 'src/alpha.mjs',
      bytes: 'export const alpha = "tampered after accepted replay";\n',
    },
    {
      label: 'successor own path',
      relativePath: 'src/beta.mjs',
      bytes: 'export const beta = "tampered before replay";\n',
    },
    {
      label: 'not-yet-replayed descendant path',
      relativePath: 'src/gamma.mjs',
      bytes: 'export const gamma = "tampered before beta replay";\n',
    },
    {
      label: 'unrelated protected path',
      relativePath: 'tests/gamma.test.mjs',
      bytes: 'unrelated protected drift\n',
    },
  ]) {
    const absolutePath = path.join(root, drift.relativePath);
    const originalBytes = await readFile(absolutePath);
    await writeFile(absolutePath, drift.bytes);
    const beforeRejectedStart = await manifestBytes(root);
    await assert.rejects(
      () => transitionTask(root, ids.target, 'start'),
      /dependency replay|replay ancestor|Workspace contains an out-of-scope file change/,
      drift.label,
    );
    assert.deepEqual(
      await manifestBytes(root),
      beforeRejectedStart,
      `${drift.label} mutated Manifest`,
    );
    assert.equal(
      (await loadManifest(root)).artifacts[ids.target].status,
      'ready',
    );
    await writeFile(absolutePath, originalBytes);
  }

  await transitionTask(root, ids.target, 'start');
  manifest = await loadManifest(root);
  assert.deepEqual(
    manifest.artifacts[ids.target].execution_authority.rework_sources_before
      .map(({ path: sourcePath }) => sourcePath),
    ['src/beta.mjs'],
  );
  await writeFile(
    path.join(root, 'src', 'alpha.mjs'),
    'export const alpha = "ready"; // changed during successor replay\n',
  );
  await assert.rejects(
    () => transitionTask(root, ids.target, 'implement'),
    /another Task authorized source/,
  );
  await writeFile(
    path.join(root, 'src', 'alpha.mjs'),
    'export const alpha = "ready"; // repaired predecessor\n',
  );
  await transitionTask(root, ids.target, 'implement');
  manifest = await loadManifest(root);
  assert.notEqual(
    taskExecutionAuthorityHash(manifest.artifacts[ids.target].execution_authority),
    oldTargetAuthority,
  );
  assert.deepEqual(routeManifest(manifest).selected_artifact_ids, [ids.terminal]);

  await transitionTask(root, ids.terminal, 'start');
  await transitionTask(root, ids.terminal, 'implement');
  manifest = await loadManifest(root);
  assert.notEqual(
    taskExecutionAuthorityHash(manifest.artifacts[ids.terminal].execution_authority),
    oldTerminalAuthority,
  );
  await assert.rejects(
    () => transitionTask(root, ids.target, 'complete'),
    /exactly one accepted Delivery Report/,
  );

  for (const [reportId, taskId] of [
    ['REPORT-ALPHA-002', ids.predecessor],
    ['REPORT-ZETA-002', ids.target],
    ['REPORT-OMEGA-002', ids.terminal],
  ]) {
    await writeTaskReport(root, {
      reportId,
      reviewStatus: 'accepted',
      taskId,
    });
  }
  for (const taskId of [ids.predecessor, ids.target, ids.terminal]) {
    await transitionTask(root, taskId, 'complete');
  }
  manifest = await loadManifest(root);
  assert.deepEqual(manifest.execution_state, {
    active_tasks: [],
    completed_tasks: [ids.predecessor, ids.terminal, ids.target].sort(),
  });
});

test('block records a nonempty reason and removes every execution projection', {
  skip: behaviorSkip,
}, async (t) => {
  for (const status of ['ready', 'in-progress', 'implemented']) {
    await t.test(status, async (t) => {
      const { root } = await createMaterializedTaskProject(t);
      if (['in-progress', 'implemented'].includes(status)) {
        await transitionTask(root, ids.target, 'start');
      }
      if (status === 'implemented') {
        await implementAuthorizedSource(root);
        await transitionTask(root, ids.target, 'implement');
      }
      const reason = `Blocked while ${status}: reproducible dependency outage`;
      await transitionTask(root, ids.target, 'block', reason);
      const manifest = await loadManifest(root);
      assert.equal(manifest.artifacts[ids.target].status, 'blocked');
      assert.equal(manifest.artifacts[ids.target].blocked_reason, reason);
      assert.deepEqual(manifest.execution_state, {
        active_tasks: [],
        completed_tasks: [],
      });
      assert.deepEqual(manifest.execution_state, exactExecutionState(manifest));
    });
  }
});

test('type-aware dependency gates accept only the closed executable states', {
  skip: behaviorSkip,
}, async (t) => {
  for (const predecessorStatus of [
    'implemented',
    'completed',
    'verified',
    'delivered',
  ]) {
    await t.test(`predecessor ${predecessorStatus}`, async (t) => {
      const { root } = await createMaterializedTaskProject(t, {
        withPredecessor: true,
        disjoint: true,
      });
      await implementDisjointTask(root, ids.predecessor, 'alpha');
      const manifest = await loadManifest(root);
      manifest.artifacts[ids.predecessor].status = predecessorStatus;
      manifest.execution_state = exactExecutionState(manifest);
      manifest.workflow_state = initialWorkflow(manifest);
      await saveManifest(root, manifest);
      await transitionTask(root, ids.target, 'start');
      const transitioned = await loadManifest(root);
      assert.equal(transitioned.artifacts[ids.target].status, 'in-progress');
      assert.deepEqual(
        transitioned.execution_state,
        exactExecutionState(transitioned),
      );
    });
  }

  for (const predecessorStatus of [
    'ready',
    'in-progress',
    'blocked',
    'stale',
  ]) {
    await t.test(`reject predecessor ${predecessorStatus}`, async (t) => {
      const { root } = await project(t, { predecessorStatus });
      await assertRejectedAtomically(root, 'start');
    });
  }

  for (const [key, status] of [
    ['requirements', 'approval-required'],
    ['architecture', 'approval-required'],
    ['profile', 'stale'],
    ['hld', 'completed'],
    ['dld', 'stale'],
    ['test', 'completed'],
    ['plan', 'stale'],
  ]) {
    await t.test(`reject ${key} ${status}`, async (t) => {
      const { root } = await project(t, {
        foundationStatuses: { [key]: status },
      });
      await assertRejectedAtomically(root, 'start');
    });
  }
});

test('stale, wrong-type, missing, and unsupported Task inputs fail closed', {
  skip: behaviorSkip,
}, async (t) => {
  await t.test('stale target', async (t) => {
    const { root } = await project(t, { targetStatus: 'stale' });
    await assertRejectedAtomically(root, 'start');
  });

  await t.test('wrong target artifact type', async (t) => {
    const { root } = await project(t, { targetType: 'delivery-report' });
    await assertRejectedAtomically(root, 'start');
  });

  await t.test('unknown target ID', async (t) => {
    const { root } = await project(t);
    const before = await manifestBytes(root);
    await assert.rejects(() => transitionTask(
      root,
      'TASK-MISSING-999',
      'start',
    ));
    assert.deepEqual(await manifestBytes(root), before);
  });

  await t.test('missing required Plan dependency', async (t) => {
    const { root } = await project(t, {
      targetDependencies: defaultDependencies.filter((id) => id !== ids.plan),
    });
    await assertRejectedAtomically(root, 'start');
  });

  await t.test('unsupported dependency artifact type', async (t) => {
    const { root } = await project(t, { unsupportedDependency: true });
    await assertRejectedAtomically(root, 'start');
  });
});

test('invalid current states, unknown actions, and missing block reasons fail closed', {
  skip: behaviorSkip,
}, async (t) => {
  for (const [status, action] of [
    ['ready', 'implement'],
    ['ready', 'complete'],
    ['in-progress', 'start'],
    ['in-progress', 'complete'],
    ['implemented', 'start'],
    ['implemented', 'implement'],
    ['completed', 'start'],
    ['blocked', 'start'],
  ]) {
    await t.test(`${status} cannot ${action}`, async (t) => {
      const { root } = await project(t, { targetStatus: status });
      await assertRejectedAtomically(root, action);
    });
  }

  await t.test('unknown action', async (t) => {
    const { root } = await project(t);
    await assertRejectedAtomically(root, 'restart');
  });

  for (const reason of [undefined, '', '   ']) {
    await t.test(`invalid block reason ${JSON.stringify(reason)}`, async (t) => {
      const { root } = await project(t);
      await assertRejectedAtomically(root, 'block', reason);
    });
  }
});

test('inherited transition names cannot inject a lifecycle action', {
  skip: behaviorSkip,
}, async (t) => {
  const { root } = await project(t);
  Object.defineProperty(Object.prototype, 'skip_review', {
    configurable: true,
    value: { from: ['ready'], to: 'completed' },
  });
  try {
    await assertRejectedAtomically(root, 'skip_review');
  } finally {
    delete Object.prototype.skip_review;
  }
});

test('exact approval and exact execution-state preconditions fail closed', {
  skip: behaviorSkip,
}, async (t) => {
  await t.test('approval hash is not current', async (t) => {
    const { root } = await createMaterializedTaskProject(t);
    const manifest = await loadManifest(root);
    const approval = manifest.approvals.find(
      ({ artifact_id }) => artifact_id === ids.requirements,
    );
    approval.content_hash = `sha256:${'0'.repeat(64)}`;
    await saveManifest(root, manifest);
    await assertRejectedAtomically(root, 'start');
  });

  await t.test('current approval is duplicated', async (t) => {
    const { root } = await createMaterializedTaskProject(t);
    const manifest = await loadManifest(root);
    const approval = manifest.approvals.find(
      ({ artifact_id }) => artifact_id === ids.architecture,
    );
    manifest.approvals.push(structuredClone(approval));
    await saveManifest(root, manifest);
    await assertRejectedAtomically(root, 'start');
  });

  await t.test('Task satisfies relation has the wrong semantic kind', async (t) => {
    const { root } = await createMaterializedTaskProject(t);
    const manifest = await loadManifest(root);
    manifest.artifacts[ids.target].satisfies = [ids.plan];
    await saveManifest(root, manifest);
    await assertRejectedAtomically(root, 'start');
  });

  await t.test('execution_state is not the exact status projection', async (t) => {
    const { root } = await createMaterializedTaskProject(t);
    const manifest = await loadManifest(root);
    manifest.execution_state.active_tasks = [ids.target];
    await saveManifest(root, manifest);
    await assertRejectedAtomically(root, 'start');
  });
});

test('Manifest save failure preserves byte-for-byte Manifest and Task source', {
  skip: behaviorSkip,
}, async (t) => {
  const { root } = await createMaterializedTaskProject(t);
  const targetFile = await materializedTargetFile(root);
  const beforeManifest = await manifestBytes(root);
  const beforeTask = await readFile(targetFile);
  const originalRename = fs.promises.rename;
  fs.promises.rename = async function injectedManifestRename(source, target) {
    if (path.resolve(target) === path.resolve(manifestPath(root))) {
      throw new Error('injected Manifest save failure');
    }
    return originalRename(source, target);
  };
  syncBuiltinESMExports();
  try {
    await assert.rejects(
      () => transitionTask(root, ids.target, 'start'),
      /injected Manifest save failure/,
    );
  } finally {
    fs.promises.rename = originalRename;
    syncBuiltinESMExports();
  }
  assert.deepEqual(await manifestBytes(root), beforeManifest);
  assert.deepEqual(await readFile(targetFile), beforeTask);
  const manifest = await loadManifest(root);
  assert.equal(manifest.artifacts[ids.target].status, 'ready');
  assert.deepEqual(manifest.execution_state, {
    active_tasks: [],
    completed_tasks: [],
  });
});
