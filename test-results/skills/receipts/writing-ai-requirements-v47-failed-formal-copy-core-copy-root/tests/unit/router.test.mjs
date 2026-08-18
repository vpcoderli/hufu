import assert from 'node:assert/strict';
import test from 'node:test';

import {
  AUTHORING_PHASES,
  AUTHORING_ROUTE_MATRIX,
  WORKFLOW_ROUTE_MATRIX,
  routeManifest,
} from '../../lib/router.mjs';
import {
  ARTIFACT_STATUSES,
  WORKFLOW_STATES,
  newManifest,
} from '../../lib/manifest.mjs';

const TYPE_IDS = {
  'project-profile': 'PROF-SYS-001',
  requirements: 'REQ-SYS-001',
  architecture: 'ARCH-SYS-001',
  'high-level-design': 'HLD-SYS-001',
  'detailed-design': 'DLD-SYS-001',
  'test-spec': 'TEST-SYS-001',
  'execution-plan': 'PLAN-SYS-001',
};

function artifact(id, type, status, fields = {}) {
  return {
    artifact_id: id,
    artifact_type: type,
    status,
    path: `.ai-sdlc/artifacts/${id}.md`,
    content_hash: `sha256:${'a'.repeat(64)}`,
    depends_on: [],
    satisfies: [],
    verified_by: [],
    implemented_by: [],
    supersedes: [],
    ...fields,
  };
}

function addArtifact(manifest, type, status, id = TYPE_IDS[type], fields = {}) {
  manifest.artifacts[id] = artifact(id, type, status, fields);
  if (
    ['requirements', 'architecture'].includes(type)
    && status === 'approved'
  ) {
    manifest.approvals.push({
      artifact_id: id,
      approved_by: 'reviewer',
      reason: 'test approval',
      content_hash: manifest.artifacts[id].content_hash,
    });
  }
  return manifest.artifacts[id];
}

function addSatisfiedPipeline(manifest) {
  for (const phase of AUTHORING_PHASES) {
    addArtifact(
      manifest,
      phase.artifact_type,
      phase.approval_gate ? 'approved' : 'ready',
    );
  }
  return manifest;
}

function expectRoute(manifest, expected) {
  const actual = routeManifest(manifest);
  for (const [key, value] of Object.entries(expected)) {
      assert.deepEqual(actual[key], value, `${key}: ${JSON.stringify(actual)}`);
  }
  if (actual.blocked) {
    const diagnostic = actual.diagnostics.find(
      (item) => (
        item.code === actual.reason_code
        && item.blocking === true
      ),
    );
    assert.notEqual(
      diagnostic,
      undefined,
      `blocked route lacks ${actual.reason_code} diagnostic`,
    );
    if (actual.selected_artifact_ids.length > 0) {
      assert.deepEqual(
        diagnostic.artifact_ids,
        actual.selected_artifact_ids,
        `blocked diagnostic lacks selected IDs: ${actual.reason_code}`,
      );
    }
  }
  return actual;
}

test('exports total data-driven authoring and workflow matrices', () => {
  assert.deepEqual(
    Object.keys(WORKFLOW_ROUTE_MATRIX),
    WORKFLOW_STATES,
  );
  assert.deepEqual(
    AUTHORING_PHASES.map((phase) => phase.artifact_type),
    [
      'project-profile',
      'requirements',
      'architecture',
      'high-level-design',
      'detailed-design',
      'test-spec',
      'execution-plan',
    ],
  );
  for (const phase of AUTHORING_PHASES) {
    assert.deepEqual(
      Object.keys(AUTHORING_ROUTE_MATRIX[phase.artifact_type]).sort(),
      [...ARTIFACT_STATUSES].sort(),
      phase.artifact_type,
    );
  }
});

test('routes approved Requirements plus stale Architecture despite repairable phase diagnostics', () => {
  const manifest = newManifest('orders');
  manifest.workflow_state = 'DESIGN_DERIVATION';
  addArtifact(manifest, 'project-profile', 'ready');
  addArtifact(manifest, 'requirements', 'approved');
  addArtifact(manifest, 'architecture', 'stale');

  const result = expectRoute(manifest, {
    ok: true,
    blocked: false,
    action: 'invoke-skill',
    next_skill: 'designing-ai-architecture',
    reason_code: 'STALE_ARTIFACT',
    selected_artifact_ids: ['ARCH-SYS-001'],
  });
  assert.equal(
    result.diagnostics.some(
      (item) => (
        item.code === 'DESIGN_APPROVAL_REQUIRED'
        && item.blocking === false
      ),
    ),
    true,
  );
});

test('routes a draft Requirements node from REQUIREMENTS_DRAFT', () => {
  const manifest = newManifest('orders');
  manifest.workflow_state = 'REQUIREMENTS_DRAFT';
  addArtifact(manifest, 'project-profile', 'ready');
  addArtifact(manifest, 'requirements', 'draft');

  expectRoute(manifest, {
    ok: true,
    action: 'invoke-skill',
    next_skill: 'writing-ai-requirements',
    reason_code: 'DRAFT_ARTIFACT',
    selected_artifact_ids: ['REQ-SYS-001'],
  });
});

test('approval-required design gates stop for the correct approval', () => {
  const requirements = newManifest('orders');
  requirements.workflow_state = 'REQUIREMENTS_APPROVAL_REQUIRED';
  addArtifact(requirements, 'project-profile', 'ready');
  addArtifact(requirements, 'requirements', 'approval-required');
  expectRoute(requirements, {
    ok: true,
    blocked: false,
    action: 'request-approval',
    next_skill: null,
    reason_code: 'REQUIREMENTS_APPROVAL_REQUIRED',
    selected_artifact_ids: ['REQ-SYS-001'],
  });

  const architecture = newManifest('orders');
  architecture.workflow_state = 'ARCHITECTURE_APPROVAL_REQUIRED';
  addArtifact(architecture, 'project-profile', 'ready');
  addArtifact(architecture, 'requirements', 'approved');
  addArtifact(architecture, 'architecture', 'approval-required');
  expectRoute(architecture, {
    ok: true,
    blocked: false,
    action: 'request-approval',
    next_skill: null,
    reason_code: 'ARCHITECTURE_APPROVAL_REQUIRED',
    selected_artifact_ids: ['ARCH-SYS-001'],
  });
});

test('routes missing and stale downstream authoring artifacts in precedence order', () => {
  const cases = [
    ['high-level-design', 'designing-ai-components'],
    ['detailed-design', 'designing-ai-implementation'],
    ['test-spec', 'designing-ai-tests'],
    ['execution-plan', 'planning-ai-execution'],
  ];

  for (const [targetType, expectedSkill] of cases) {
    for (const mode of ['missing', 'stale']) {
      const manifest = newManifest('orders');
      manifest.workflow_state = 'DESIGN_DERIVATION';
      for (const phase of AUTHORING_PHASES) {
        if (phase.artifact_type === targetType) {
          if (mode === 'stale') {
            addArtifact(manifest, targetType, 'stale');
          }
          break;
        }
        addArtifact(
          manifest,
          phase.artifact_type,
          phase.approval_gate ? 'approved' : 'ready',
        );
      }

      expectRoute(manifest, {
        ok: true,
        action: 'invoke-skill',
        next_skill: expectedSkill,
        reason_code: mode === 'missing'
          ? 'MISSING_ARTIFACT'
          : 'STALE_ARTIFACT',
        selected_artifact_ids: mode === 'missing'
          ? []
          : [TYPE_IDS[targetType]],
      });
    }
  }
});

test('blocks explicit blocked authoring states', () => {
  const manifest = newManifest('orders');
  manifest.workflow_state = 'REQUIREMENTS_DRAFT';
  addArtifact(manifest, 'project-profile', 'ready');
  addArtifact(manifest, 'requirements', 'blocked');

  expectRoute(manifest, {
    ok: false,
    blocked: true,
    action: 'blocked',
    next_skill: null,
    reason_code: 'ARTIFACT_BLOCKED',
    selected_artifact_ids: ['REQ-SYS-001'],
  });
});

test('blocks fatal missing references and dependency cycles', () => {
  const missing = newManifest('orders');
  missing.artifacts['PROF-SYS-001'] = artifact(
    'PROF-SYS-001',
    'project-profile',
    'ready',
    { depends_on: ['REQ-MISSING-001'] },
  );
  const missingResult = expectRoute(missing, {
    ok: false,
    blocked: true,
    action: 'blocked',
    next_skill: null,
    reason_code: 'GRAPH_INVALID',
  });
  assert.equal(
    missingResult.diagnostics.some(
      (item) => item.code === 'MISSING_REFERENCE' && item.blocking,
    ),
    true,
  );

  const cycle = newManifest('orders');
  cycle.artifacts['PROF-SYS-001'] = artifact(
    'PROF-SYS-001',
    'project-profile',
    'ready',
    { depends_on: ['REQ-SYS-001'] },
  );
  cycle.artifacts['REQ-SYS-001'] = artifact(
    'REQ-SYS-001',
    'requirements',
    'draft',
    { depends_on: ['PROF-SYS-001'] },
  );
  const cycleResult = expectRoute(cycle, {
    ok: false,
    blocked: true,
    action: 'blocked',
    next_skill: null,
    reason_code: 'GRAPH_INVALID',
  });
  assert.equal(
    cycleResult.diagnostics.some(
      (item) => item.code === 'DEPENDENCY_CYCLE' && item.blocking,
    ),
    true,
  );
});

test('ignores superseded requirement nodes and routes every active requirement', () => {
  const ignored = newManifest('orders');
  ignored.workflow_state = 'REQUIREMENTS_DRAFT';
  addArtifact(ignored, 'project-profile', 'ready');
  addArtifact(
    ignored,
    'requirements',
    'superseded',
    'REQ-SYS-001',
  );
  addArtifact(ignored, 'requirements', 'draft', 'REQ-SYS-002');
  expectRoute(ignored, {
    ok: true,
    next_skill: 'writing-ai-requirements',
    selected_artifact_ids: ['REQ-SYS-002'],
  });

  addArtifact(ignored, 'requirements', 'draft', 'REQ-SYS-003');
  expectRoute(ignored, {
    ok: true,
    blocked: false,
    action: 'invoke-skill',
    next_skill: 'writing-ai-requirements',
    reason_code: 'DRAFT_ARTIFACT',
    selected_artifact_ids: ['REQ-SYS-002', 'REQ-SYS-003'],
  });
});

test('routes only unresolved multi-node design artifacts in stable ID order', () => {
  const manifest = newManifest('orders');
  manifest.workflow_state = 'DESIGN_DERIVATION';
  addArtifact(manifest, 'project-profile', 'ready');
  addArtifact(manifest, 'requirements', 'approved');
  addArtifact(manifest, 'architecture', 'approved');
  addArtifact(
    manifest,
    'high-level-design',
    'stale',
    'HLD-SYS-002',
  );
  addArtifact(
    manifest,
    'high-level-design',
    'ready',
    'HLD-SYS-001',
  );
  addArtifact(
    manifest,
    'high-level-design',
    'draft',
    'HLD-SYS-003',
  );

  expectRoute(manifest, {
    ok: true,
    action: 'invoke-skill',
    next_skill: 'designing-ai-components',
    selected_artifact_ids: ['HLD-SYS-002', 'HLD-SYS-003'],
  });
});

test('routes ready and active tasks to execution', () => {
  for (const status of ['ready', 'in-progress']) {
    const manifest = newManifest('orders');
    manifest.workflow_state = status === 'ready'
      ? 'PLAN_READY'
      : 'IMPLEMENTING';
    addSatisfiedPipeline(manifest);
    manifest.artifacts['TASK-SYS-001'] = artifact(
      'TASK-SYS-001',
      'task',
      status,
      { depends_on: ['REQ-SYS-001'] },
    );
    if (status === 'in-progress') {
      manifest.execution_state.active_tasks = ['TASK-SYS-001'];
    }

    expectRoute(manifest, {
      ok: true,
      action: 'invoke-skill',
      next_skill: 'executing-ai-plan',
      reason_code: status === 'ready'
        ? 'READY_TASKS'
        : 'ACTIVE_TASKS',
      selected_artifact_ids: ['TASK-SYS-001'],
    });
  }
});

test('routes the Phase3 task lifecycle without execution_state deadlocks', () => {
  const manifest = newManifest('orders');
  manifest.workflow_state = 'PLAN_READY';
  addSatisfiedPipeline(manifest);
  manifest.artifacts['TASK-SYS-001'] = artifact(
    'TASK-SYS-001',
    'task',
    'ready',
    { depends_on: ['REQ-SYS-001'] },
  );

  expectRoute(manifest, {
    action: 'invoke-skill',
    next_skill: 'executing-ai-plan',
    reason_code: 'READY_TASKS',
    selected_artifact_ids: ['TASK-SYS-001'],
  });

  manifest.workflow_state = 'IMPLEMENTING';
  manifest.artifacts['TASK-SYS-001'].status = 'in-progress';
  manifest.execution_state.active_tasks = ['TASK-SYS-001'];
  expectRoute(manifest, {
    action: 'invoke-skill',
    next_skill: 'executing-ai-plan',
    reason_code: 'ACTIVE_TASKS',
    selected_artifact_ids: ['TASK-SYS-001'],
  });

  const invalidDependency = structuredClone(manifest);
  invalidDependency.artifacts['TASK-SYS-002'] = artifact(
    'TASK-SYS-002',
    'task',
    'draft',
  );
  invalidDependency.artifacts['TASK-SYS-001'].depends_on = ['TASK-SYS-002'];
  expectRoute(invalidDependency, {
    ok: false,
    blocked: true,
    action: 'blocked',
    next_skill: null,
    reason_code: 'ACTIVE_TASKS_NOT_EXECUTABLE',
    selected_artifact_ids: ['TASK-SYS-001'],
  });

  manifest.artifacts['TASK-SYS-001'].status = 'implemented';
  expectRoute(manifest, {
    action: 'invoke-skill',
    next_skill: 'reviewing-ai-delivery',
    reason_code: 'IMPLEMENTATION_COMPLETE',
    selected_artifact_ids: ['TASK-SYS-001'],
  });

  const prematureCompletion = structuredClone(manifest);
  prematureCompletion.execution_state.active_tasks = [];
  prematureCompletion.execution_state.completed_tasks = ['TASK-SYS-001'];
  expectRoute(prematureCompletion, {
    ok: false,
    blocked: true,
    action: 'blocked',
    next_skill: null,
    reason_code: 'EXECUTION_STATE_INVALID',
    selected_artifact_ids: ['TASK-SYS-001'],
  });

  manifest.artifacts['TASK-SYS-001'].status = 'completed';
  manifest.execution_state.active_tasks = [];
  manifest.execution_state.completed_tasks = ['TASK-SYS-001'];
  expectRoute(manifest, {
    action: 'invoke-skill',
    next_skill: 'reviewing-ai-delivery',
    reason_code: 'IMPLEMENTATION_COMPLETE',
    selected_artifact_ids: ['TASK-SYS-001'],
  });
});

test('blocks in-progress tasks that fail the shared execution gates', () => {
  const manifest = newManifest('orders');
  manifest.workflow_state = 'IMPLEMENTING';
  addSatisfiedPipeline(manifest);
  manifest.artifacts['TASK-SYS-002'] = artifact(
    'TASK-SYS-002',
    'task',
    'draft',
  );
  manifest.artifacts['TASK-SYS-001'] = artifact(
    'TASK-SYS-001',
    'task',
    'in-progress',
    { depends_on: ['TASK-SYS-002'] },
  );
  manifest.execution_state.active_tasks = ['TASK-SYS-001'];

  expectRoute(manifest, {
    ok: false,
    blocked: true,
    action: 'blocked',
    next_skill: null,
    reason_code: 'ACTIVE_TASKS_NOT_EXECUTABLE',
    selected_artifact_ids: ['TASK-SYS-001'],
  });
});

test('blocks explicitly blocked tasks with a matching task diagnostic', () => {
  const manifest = newManifest('orders');
  manifest.workflow_state = 'IMPLEMENTING';
  addSatisfiedPipeline(manifest);
  manifest.artifacts['TASK-SYS-001'] = artifact(
    'TASK-SYS-001',
    'task',
    'blocked',
  );

  expectRoute(manifest, {
    ok: false,
    blocked: true,
    action: 'blocked',
    next_skill: null,
    reason_code: 'TASK_BLOCKED',
    selected_artifact_ids: ['TASK-SYS-001'],
  });
});

test('fails closed on inconsistent execution_state task identities', () => {
  const base = newManifest('orders');
  base.workflow_state = 'IMPLEMENTING';
  addSatisfiedPipeline(base);
  base.artifacts['TASK-SYS-001'] = artifact(
    'TASK-SYS-001',
    'task',
    'in-progress',
    { depends_on: ['REQ-SYS-001'] },
  );

  const cases = [
    ['missing active ID', [], []],
    ['unknown active ID', ['TASK-GHOST-001'], []],
    ['duplicate active ID', ['TASK-SYS-001', 'TASK-SYS-001'], []],
    ['active/completed conflict', ['TASK-SYS-001'], ['TASK-SYS-001']],
    ['unknown completed ID', ['TASK-SYS-001'], ['TASK-GHOST-001']],
  ];
  for (const [label, activeTasks, completedTasks] of cases) {
    const manifest = structuredClone(base);
    manifest.execution_state.active_tasks = activeTasks;
    manifest.execution_state.completed_tasks = completedTasks;
    const route = expectRoute(manifest, {
      ok: false,
      blocked: true,
      action: 'blocked',
      next_skill: null,
      reason_code: 'EXECUTION_STATE_INVALID',
    });
    assert.match(
      route.diagnostics.find(
        (item) => item.code === 'EXECUTION_STATE_INVALID',
      ).message,
      /execution_state/i,
      label,
    );
  }
});

test('routes implementation completion, review, verification, and delivery deterministically', () => {
  const implemented = newManifest('orders');
  implemented.workflow_state = 'IMPLEMENTING';
  addSatisfiedPipeline(implemented);
  implemented.artifacts['TASK-SYS-001'] = artifact(
    'TASK-SYS-001',
    'task',
    'completed',
  );
  expectRoute(implemented, {
    action: 'invoke-skill',
    next_skill: 'reviewing-ai-delivery',
    reason_code: 'IMPLEMENTATION_COMPLETE',
  });

  const reviewed = structuredClone(implemented);
  reviewed.workflow_state = 'REVIEWING';
  reviewed.artifacts['REPORT-SYS-001'] = artifact(
    'REPORT-SYS-001',
    'delivery-report',
    'completed',
  );
  expectRoute(reviewed, {
    action: 'invoke-skill',
    next_skill: 'validating-ai-delivery',
    reason_code: 'REVIEW_ACCEPTED',
    selected_artifact_ids: ['REPORT-SYS-001'],
  });

  const verifying = structuredClone(reviewed);
  verifying.workflow_state = 'VERIFYING';
  const verifyingResult = expectRoute(verifying, {
    ok: true,
    blocked: false,
    action: 'invoke-skill',
    next_skill: 'validating-ai-delivery',
    reason_code: 'COVERAGE_INCOMPLETE',
  });
  assert.equal(
    verifyingResult.diagnostics.some(
      (item) => item.code === 'COVERAGE_INCOMPLETE' && !item.blocking,
    ),
    true,
  );

  const delivered = structuredClone(reviewed);
  delivered.workflow_state = 'DELIVERED';
  delivered.artifacts['EVID-SYS-001'] = artifact(
    'EVID-SYS-001',
    'delivery-evidence',
    'delivered',
  );
  expectRoute(delivered, {
    ok: true,
    blocked: false,
    action: 'invoke-skill',
    next_skill: 'validating-ai-delivery',
    reason_code: 'COVERAGE_INCOMPLETE',
  });

  delivered.artifacts['TEST-SYS-001'].status = 'verified';
  delivered.artifacts['REQ-SYS-001'].verified_by = ['TEST-SYS-001'];
  delivered.artifacts['REQ-SYS-001'].implemented_by = ['TASK-SYS-001'];
  expectRoute(delivered, {
    ok: true,
    blocked: false,
    action: 'complete',
    next_skill: null,
    reason_code: 'DELIVERED',
    selected_artifact_ids: ['EVID-SYS-001'],
  });
});

test('requires accepted delivery reports before completing delivery', () => {
  function delivery(reportStatuses, evidenceStatuses = ['delivered']) {
    const manifest = newManifest('orders');
    manifest.workflow_state = 'DELIVERED';
    addSatisfiedPipeline(manifest);
    manifest.artifacts['TEST-SYS-001'].status = 'verified';
    manifest.artifacts['TASK-SYS-001'] = artifact(
      'TASK-SYS-001',
      'task',
      'completed',
    );
    manifest.artifacts['REQ-SYS-001'].verified_by = ['TEST-SYS-001'];
    manifest.artifacts['REQ-SYS-001'].implemented_by = ['TASK-SYS-001'];
    for (const [index, status] of reportStatuses.entries()) {
      const id = `REPORT-SYS-${String(index + 1).padStart(3, '0')}`;
      manifest.artifacts[id] = artifact(
        id,
        'delivery-report',
        status,
      );
    }
    for (const [index, status] of evidenceStatuses.entries()) {
      const id = `EVID-SYS-${String(index + 1).padStart(3, '0')}`;
      manifest.artifacts[id] = artifact(
        id,
        'delivery-evidence',
        status,
      );
    }
    return manifest;
  }

  expectRoute(delivery(['completed', 'blocked']), {
    ok: false,
    blocked: true,
    action: 'blocked',
    next_skill: null,
    reason_code: 'DELIVERY_REVIEW_BLOCKED',
    selected_artifact_ids: ['REPORT-SYS-002'],
  });

  for (const status of ['draft', 'stale', 'in-progress']) {
    expectRoute(delivery(['completed', status]), {
      ok: true,
      blocked: false,
      action: 'invoke-skill',
      next_skill: 'reviewing-ai-delivery',
      reason_code: 'DELIVERY_REVIEW_INCOMPLETE',
      selected_artifact_ids: ['REPORT-SYS-001', 'REPORT-SYS-002'],
    });
  }

  for (const status of [
    'approved',
    'implemented',
    'completed',
    'verified',
    'delivered',
  ]) {
    expectRoute(delivery([status]), {
      ok: true,
      blocked: false,
      action: 'complete',
      next_skill: null,
      reason_code: 'DELIVERED',
      selected_artifact_ids: ['EVID-SYS-001'],
    });
  }

  expectRoute(delivery(['completed'], ['blocked']), {
    ok: false,
    blocked: true,
    action: 'blocked',
    next_skill: null,
    reason_code: 'DELIVERY_EVIDENCE_BLOCKED',
    selected_artifact_ids: ['EVID-SYS-001'],
  });
});

test('VERIFYING blocks explicit delivery nodes but regenerates nonfinal outputs', () => {
  function verifying(reportStatus, evidenceStatus) {
    const manifest = newManifest('orders');
    manifest.workflow_state = 'VERIFYING';
    addSatisfiedPipeline(manifest);
    manifest.artifacts['TEST-SYS-001'].status = 'verified';
    manifest.artifacts['TASK-SYS-001'] = artifact(
      'TASK-SYS-001',
      'task',
      'completed',
    );
    manifest.execution_state.completed_tasks = ['TASK-SYS-001'];
    manifest.artifacts['REQ-SYS-001'].verified_by = ['TEST-SYS-001'];
    manifest.artifacts['REQ-SYS-001'].implemented_by = ['TASK-SYS-001'];
    manifest.artifacts['REPORT-SYS-001'] = artifact(
      'REPORT-SYS-001',
      'delivery-report',
      reportStatus,
    );
    if (evidenceStatus !== undefined) {
      manifest.artifacts['EVID-SYS-001'] = artifact(
        'EVID-SYS-001',
        'delivery-evidence',
        evidenceStatus,
      );
    }
    return manifest;
  }

  expectRoute(verifying('blocked'), {
    ok: false,
    blocked: true,
    action: 'blocked',
    next_skill: null,
    reason_code: 'DELIVERY_REVIEW_BLOCKED',
    selected_artifact_ids: ['REPORT-SYS-001'],
  });

  expectRoute(verifying('stale', 'blocked'), {
    ok: false,
    blocked: true,
    action: 'blocked',
    next_skill: null,
    reason_code: 'DELIVERY_EVIDENCE_BLOCKED',
    selected_artifact_ids: ['EVID-SYS-001'],
  });

  for (const status of ['draft', 'stale']) {
    expectRoute(verifying(status, status), {
      ok: true,
      blocked: false,
      action: 'invoke-skill',
      next_skill: 'validating-ai-delivery',
      reason_code: 'VALIDATION_REQUIRED',
      selected_artifact_ids: ['EVID-SYS-001'],
    });
  }
});

test('routes the Phase3 delivery order from review through validation to completion', () => {
  const manifest = newManifest('orders');
  manifest.workflow_state = 'IMPLEMENTING';
  addSatisfiedPipeline(manifest);
  manifest.artifacts['TEST-SYS-001'].status = 'verified';
  manifest.artifacts['TASK-SYS-001'] = artifact(
    'TASK-SYS-001',
    'task',
    'implemented',
  );
  manifest.execution_state.active_tasks = ['TASK-SYS-001'];
  manifest.artifacts['REQ-SYS-001'].verified_by = ['TEST-SYS-001'];
  manifest.artifacts['REQ-SYS-001'].implemented_by = ['TASK-SYS-001'];

  expectRoute(manifest, {
    action: 'invoke-skill',
    next_skill: 'reviewing-ai-delivery',
    reason_code: 'IMPLEMENTATION_COMPLETE',
    selected_artifact_ids: ['TASK-SYS-001'],
  });

  manifest.workflow_state = 'REVIEWING';
  expectRoute(manifest, {
    action: 'invoke-skill',
    next_skill: 'reviewing-ai-delivery',
    reason_code: 'REVIEW_REQUIRED',
    selected_artifact_ids: [],
  });

  manifest.artifacts['TASK-SYS-001'].status = 'completed';
  manifest.execution_state.active_tasks = [];
  manifest.execution_state.completed_tasks = ['TASK-SYS-001'];
  manifest.workflow_state = 'VERIFYING';
  expectRoute(manifest, {
    action: 'invoke-skill',
    next_skill: 'validating-ai-delivery',
    reason_code: 'VALIDATION_REQUIRED',
    selected_artifact_ids: [],
  });

  manifest.artifacts['REPORT-SYS-001'] = artifact(
    'REPORT-SYS-001',
    'delivery-report',
    'completed',
  );
  manifest.artifacts['EVID-SYS-001'] = artifact(
    'EVID-SYS-001',
    'delivery-evidence',
    'delivered',
  );
  manifest.workflow_state = 'DELIVERED';
  expectRoute(manifest, {
    action: 'complete',
    next_skill: null,
    reason_code: 'DELIVERED',
    selected_artifact_ids: ['EVID-SYS-001'],
  });
});

test('routes every workflow state through a semantic project state', () => {
  const cases = [
    ['DISCOVERY', 'invoke-skill', 'profiling-project'],
    ['REQUIREMENTS_DRAFT', 'invoke-skill', 'writing-ai-requirements'],
    ['REQUIREMENTS_APPROVAL_REQUIRED', 'request-approval', null],
    ['ARCHITECTURE_DRAFT', 'invoke-skill', 'designing-ai-architecture'],
    ['ARCHITECTURE_APPROVAL_REQUIRED', 'request-approval', null],
    ['DESIGN_DERIVATION', 'invoke-skill', 'designing-ai-components'],
    ['PLAN_READY', 'invoke-skill', 'executing-ai-plan'],
    ['IMPLEMENTING', 'invoke-skill', 'executing-ai-plan'],
    ['REVIEWING', 'invoke-skill', 'reviewing-ai-delivery'],
    ['VERIFYING', 'invoke-skill', 'validating-ai-delivery'],
    ['DELIVERED', 'complete', null],
  ];

  for (const [state, action, nextSkill] of cases) {
    const manifest = newManifest('orders');
    manifest.workflow_state = state;
    if (state !== 'DISCOVERY') {
      addArtifact(manifest, 'project-profile', 'ready');
    }
    if (state === 'REQUIREMENTS_DRAFT') {
      addArtifact(manifest, 'requirements', 'draft');
    } else if (state === 'REQUIREMENTS_APPROVAL_REQUIRED') {
      addArtifact(manifest, 'requirements', 'approval-required');
    } else if (!['DISCOVERY'].includes(state)) {
      addArtifact(manifest, 'requirements', 'approved');
    }
    if (state === 'ARCHITECTURE_APPROVAL_REQUIRED') {
      addArtifact(manifest, 'architecture', 'approval-required');
    } else if (
      ![
        'DISCOVERY',
        'REQUIREMENTS_DRAFT',
        'REQUIREMENTS_APPROVAL_REQUIRED',
        'ARCHITECTURE_DRAFT',
      ].includes(state)
    ) {
      addArtifact(manifest, 'architecture', 'approved');
    }

    if (
      [
        'PLAN_READY',
        'IMPLEMENTING',
        'REVIEWING',
        'VERIFYING',
        'DELIVERED',
      ].includes(state)
    ) {
      for (const phase of AUTHORING_PHASES.slice(3)) {
        addArtifact(manifest, phase.artifact_type, 'ready');
      }
      const taskStatus = state === 'PLAN_READY'
        ? 'ready'
        : state === 'IMPLEMENTING'
          ? 'in-progress'
          : 'completed';
      manifest.artifacts['TASK-SYS-001'] = artifact(
        'TASK-SYS-001',
        'task',
        taskStatus,
        { depends_on: ['REQ-SYS-001'] },
      );
      if (state === 'IMPLEMENTING') {
        manifest.execution_state.active_tasks = ['TASK-SYS-001'];
      }
    }
    if (['VERIFYING', 'DELIVERED'].includes(state)) {
      manifest.artifacts['REPORT-SYS-001'] = artifact(
        'REPORT-SYS-001',
        'delivery-report',
        'completed',
      );
    }
    if (state === 'DELIVERED') {
      manifest.artifacts['TEST-SYS-001'].status = 'verified';
      manifest.artifacts['REQ-SYS-001'].verified_by = ['TEST-SYS-001'];
      manifest.artifacts['REQ-SYS-001'].implemented_by = ['TASK-SYS-001'];
      manifest.artifacts['EVID-SYS-001'] = artifact(
        'EVID-SYS-001',
        'delivery-evidence',
        'delivered',
      );
    }

    expectRoute(manifest, {
      action,
      next_skill: nextSkill,
    });
  }
});
