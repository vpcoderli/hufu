import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  AUTHORING_PHASES,
  AUTHORING_ROUTE_MATRIX,
  WORKFLOW_ROUTE_MATRIX,
  routeManifest,
} from '../../lib/router.mjs';
import {
  INCREMENT_PHASES,
} from '../../lib/authoring-phase-policy.mjs';
import {
  ARTIFACT_STATUSES,
  WORKFLOW_STATES,
  newManifest,
} from '../../lib/manifest.mjs';
import { TRACK_TYPE_POLICY } from '../../lib/graph.mjs';

const TYPE_IDS = {
  'project-profile': 'PROF-SYS-001',
  requirements: 'REQ-SYS-001',
  architecture: 'ARCH-SYS-001',
  'high-level-design': 'HLD-SYS-001',
  'detailed-design': 'DLD-SYS-001',
  'test-spec': 'TEST-SYS-001',
  'execution-plan': 'PLAN-SYS-001',
  'increment-intent': 'INT-SYS-001',
  'increment-design': 'DSN-SYS-001',
};

// Mirrors lib/manifest.mjs's deepFreezeSnapshot, which is what
// withStableAuthoringArtifactSet hands every re-route of a snapshot.
function deepFreeze(value, seen = new Set()) {
  if (value === null || typeof value !== 'object' || seen.has(value)) {
    return value;
  }
  seen.add(value);
  for (const key of Reflect.ownKeys(value)) deepFreeze(value[key], seen);
  return Object.freeze(value);
}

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
    ['requirements', 'architecture', 'increment-intent', 'increment-design'].includes(type)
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

function expectRoute(manifest, expected, context) {
  const actual = routeManifest(manifest, context);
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

test('routes a current ready Plan with no materialized Tasks back to planning', () => {
  const manifest = newManifest('orders');
  addSatisfiedPipeline(manifest);

  expectRoute(manifest, {
    ok: true,
    blocked: false,
    action: 'invoke-skill',
    next_skill: 'planning-ai-execution',
    reason_code: 'TASKS_MISSING',
    selected_artifact_ids: ['PLAN-SYS-001'],
  });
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
    { blocked_reason: 'Reproducible execution blocker' },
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

  const missingCompleted = structuredClone(base);
  missingCompleted.artifacts['TASK-SYS-001'].status = 'completed';
  missingCompleted.execution_state.active_tasks = [];
  missingCompleted.execution_state.completed_tasks = [];
  expectRoute(missingCompleted, {
    ok: false,
    blocked: true,
    action: 'blocked',
    next_skill: null,
    reason_code: 'EXECUTION_STATE_INVALID',
    selected_artifact_ids: ['TASK-SYS-001'],
  });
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
  implemented.execution_state.completed_tasks = ['TASK-SYS-001'];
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
    manifest.execution_state.completed_tasks = ['TASK-SYS-001'];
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
    selected_artifact_ids: ['TASK-SYS-001'],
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
      } else if (taskStatus === 'completed') {
        manifest.execution_state.completed_tasks = ['TASK-SYS-001'];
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

test('extends the authoring route matrix to every increment phase', () => {
  assert.deepEqual(
    INCREMENT_PHASES.map((phase) => phase.artifact_type),
    ['increment-intent', 'increment-design', 'execution-plan'],
  );
  for (const phase of INCREMENT_PHASES) {
    assert.deepEqual(
      Object.keys(AUTHORING_ROUTE_MATRIX[phase.artifact_type]).sort(),
      [...ARTIFACT_STATUSES].sort(),
      phase.artifact_type,
    );
    assert.equal(
      AUTHORING_ROUTE_MATRIX[phase.artifact_type]['approval-required'],
      phase.approval_gate ? 'approval' : 'author',
      `${phase.artifact_type} must follow its own approval_gate rules`,
    );
  }
  /*
   * The two gate phases gate like Requirements/Architecture; the third is the
   * full chain's own plan phase, so execution-plan resolves to exactly one
   * matrix row no matter which track's phase list it was reached through.
   */
  for (const artifactType of ['increment-intent', 'increment-design']) {
    assert.equal(
      AUTHORING_ROUTE_MATRIX[artifactType]['approval-required'],
      'approval',
      artifactType,
    );
  }
  assert.equal(
    AUTHORING_ROUTE_MATRIX['execution-plan'],
    AUTHORING_ROUTE_MATRIX[
      AUTHORING_PHASES.at(-1).artifact_type
    ],
  );
});

test('mirrors the Requirements/Architecture approval-required fallback routes for the two new workflow states', () => {
  assert.deepEqual(WORKFLOW_ROUTE_MATRIX.INTENT_APPROVAL_REQUIRED, {
    action: 'request-approval',
    next_skill: null,
    reason_code: 'INCREMENT_INTENT_APPROVAL_REQUIRED',
  });
  assert.deepEqual(WORKFLOW_ROUTE_MATRIX.DESIGN_APPROVAL_REQUIRED, {
    action: 'request-approval',
    next_skill: null,
    reason_code: 'INCREMENT_DESIGN_APPROVAL_REQUIRED',
  });
});

test('routes existing-mode profiles with an empty authoring graph to writing-ai-increment', () => {
  const manifest = newManifest('orders');
  manifest.workflow_state = 'DISCOVERY';
  addArtifact(manifest, 'project-profile', 'ready');

  expectRoute(manifest, {
    ok: true,
    blocked: false,
    action: 'invoke-skill',
    next_skill: 'writing-ai-increment',
    reason_code: 'MISSING_ARTIFACT',
    selected_artifact_ids: [],
  }, { profileMode: 'existing' });
});

test('routes an approval-required Increment Intent to request-approval with the new reason code', () => {
  const manifest = newManifest('orders');
  manifest.workflow_state = 'INTENT_APPROVAL_REQUIRED';
  addArtifact(manifest, 'project-profile', 'ready');
  addArtifact(manifest, 'increment-intent', 'approval-required');

  expectRoute(manifest, {
    ok: true,
    blocked: false,
    action: 'request-approval',
    next_skill: null,
    reason_code: 'INCREMENT_INTENT_APPROVAL_REQUIRED',
    selected_artifact_ids: ['INT-SYS-001'],
  }, { profileMode: 'existing' });
});

test('routes an approved Increment Intent onward to designing-ai-increment', () => {
  const manifest = newManifest('orders');
  manifest.workflow_state = 'DISCOVERY';
  addArtifact(manifest, 'project-profile', 'ready');
  addArtifact(manifest, 'increment-intent', 'approved');

  expectRoute(manifest, {
    ok: true,
    blocked: false,
    action: 'invoke-skill',
    next_skill: 'designing-ai-increment',
    reason_code: 'MISSING_ARTIFACT',
    selected_artifact_ids: [],
  }, { profileMode: 'existing' });
});

test('routes an approval-required Increment Design to request-approval with the new reason code', () => {
  const manifest = newManifest('orders');
  manifest.workflow_state = 'DESIGN_APPROVAL_REQUIRED';
  addArtifact(manifest, 'project-profile', 'ready');
  addArtifact(manifest, 'increment-intent', 'approved');
  addArtifact(manifest, 'increment-design', 'approval-required');

  expectRoute(manifest, {
    ok: true,
    blocked: false,
    action: 'request-approval',
    next_skill: null,
    reason_code: 'INCREMENT_DESIGN_APPROVAL_REQUIRED',
    selected_artifact_ids: ['DSN-SYS-001'],
  }, { profileMode: 'existing' });
});

/*
 * The two increment gates are the only routes whose workflow_state is
 * derived rather than read off the manifest: no register/approve write
 * path persists one. The derivation is a local value on the routing path -
 * it must never be written back, or diagnoseManifest's own checks (which
 * all read the persisted state) start reading a state nobody persisted.
 * See tests/unit/graph.test.mjs for the diagnostic-side half of this.
 */
test('reports the derived increment gate workflow_state without writing it to the manifest', () => {
  for (const [openType, expectedState, selected] of [
    ['increment-intent', 'INTENT_APPROVAL_REQUIRED', 'INT-SYS-001'],
    ['increment-design', 'DESIGN_APPROVAL_REQUIRED', 'DSN-SYS-001'],
  ]) {
    const manifest = newManifest('orders');
    // Persisted state is the one newManifest actually writes; nothing in
    // the register/approve path ever advances it.
    assert.equal(manifest.workflow_state, 'DISCOVERY');
    addArtifact(manifest, 'project-profile', 'ready');
    if (openType === 'increment-design') {
      addArtifact(manifest, 'increment-intent', 'approved');
    }
    addArtifact(manifest, openType, 'approval-required');

    const route = expectRoute(manifest, {
      ok: true,
      blocked: false,
      action: 'request-approval',
      next_skill: null,
      workflow_state: expectedState,
      selected_artifact_ids: [selected],
    }, { profileMode: 'existing' });
    assert.equal(route.workflow_state, expectedState);
    assert.equal(manifest.workflow_state, 'DISCOVERY', openType);
  }
});

test('routes a deep-frozen manifest identically to the live one while an increment gate is open', () => {
  for (const openType of ['increment-intent', 'increment-design']) {
    const manifest = newManifest('orders');
    addArtifact(manifest, 'project-profile', 'ready');
    if (openType === 'increment-design') {
      addArtifact(manifest, 'increment-intent', 'approved');
    }
    addArtifact(manifest, openType, 'approval-required');
    const context = { profileMode: 'existing' };

    const live = routeManifest(manifest, context);
    const frozen = routeManifest(
      deepFreeze(structuredClone(manifest)),
      context,
    );

    /*
     * routeProject and createStableAuthoringContext both re-route a frozen
     * structuredClone snapshot and reject the route if it differs from the
     * live one. A route that reached the manifest to derive its own
     * workflow_state made those two paths disagree (the frozen snapshot
     * kept DISCOVERY while the live manifest was patched); read-only
     * derivation makes them identical by construction.
     */
    assert.deepEqual(frozen, live, openType);
    for (const key of ['action', 'reason_code', 'workflow_state']) {
      assert.equal(frozen[key], live[key], `${openType}: ${key}`);
    }
  }
});

test('leaves the full-chain approval gates reporting their persisted workflow_state', () => {
  for (const [type, state, selected] of [
    ['requirements', 'REQUIREMENTS_APPROVAL_REQUIRED', 'REQ-SYS-001'],
    ['architecture', 'ARCHITECTURE_APPROVAL_REQUIRED', 'ARCH-SYS-001'],
  ]) {
    const manifest = newManifest('orders');
    manifest.workflow_state = state;
    addArtifact(manifest, 'project-profile', 'ready');
    if (type === 'architecture') {
      addArtifact(manifest, 'requirements', 'approved');
    }
    addArtifact(manifest, type, 'approval-required');

    expectRoute(manifest, {
      action: 'request-approval',
      reason_code: state,
      workflow_state: state,
      selected_artifact_ids: [selected],
    });
    assert.equal(manifest.workflow_state, state);
  }
});

test('routes an approved Increment Design through the same planning/task routing the full chain uses', () => {
  const withPlan = newManifest('orders');
  withPlan.workflow_state = 'DISCOVERY';
  addArtifact(withPlan, 'project-profile', 'ready');
  addArtifact(withPlan, 'increment-intent', 'approved');
  addArtifact(withPlan, 'increment-design', 'approved');
  addArtifact(withPlan, 'execution-plan', 'ready');

  /*
   * workflow_state is deliberately DISCOVERY here (not PLAN_READY): its
   * WORKFLOW_ROUTE_MATRIX fallback is 'profiling-project'/WORKFLOW_DISCOVERY,
   * so this result can only come from taskRoute's real readyPlans branch -
   * proving both that a live execution-plan node is not mistaken for a
   * full-chain signal (it stays on the increment track) and that the
   * planning/task routing reused from the full chain actually runs.
   */
  expectRoute(withPlan, {
    ok: true,
    blocked: false,
    action: 'invoke-skill',
    next_skill: 'planning-ai-execution',
    reason_code: 'TASKS_MISSING',
    selected_artifact_ids: ['PLAN-SYS-001'],
  }, { profileMode: 'existing' });

  const manifest = newManifest('orders');
  manifest.workflow_state = 'PLAN_READY';
  addArtifact(manifest, 'project-profile', 'ready');
  addArtifact(manifest, 'increment-intent', 'approved');
  addArtifact(manifest, 'increment-design', 'approved');

  /*
   * Both gates cleared with no Plan registered: the increment phase list's
   * own plan phase answers first with MISSING_ARTIFACT, which is exactly what
   * the full chain's identical plan phase already answers - rather than the
   * workflow_state fallback the light track used to drop through to.
   */
  expectRoute(manifest, {
    ok: true,
    blocked: false,
    action: 'invoke-skill',
    next_skill: 'planning-ai-execution',
    reason_code: 'MISSING_ARTIFACT',
    selected_artifact_ids: [],
  }, { profileMode: 'existing' });

  /*
   * A materialized Task always has the Plan it came from, so the blocked-task
   * routing below is proved on a coherent light-track graph. (With the Plan
   * absent, both tracks alike answer the missing plan phase above first.)
   */
  addArtifact(manifest, 'execution-plan', 'ready');
  manifest.artifacts['TASK-SYS-001'] = artifact(
    'TASK-SYS-001',
    'task',
    'blocked',
    { blocked_reason: 'Reproducible execution blocker' },
  );
  expectRoute(manifest, {
    ok: false,
    blocked: true,
    action: 'blocked',
    next_skill: null,
    reason_code: 'TASK_BLOCKED',
    selected_artifact_ids: ['TASK-SYS-001'],
  }, { profileMode: 'existing' });
});

test('routes a blocked Increment Intent to the full chain with REQUIRES_FULL_CHAIN', () => {
  const manifest = newManifest('orders');
  manifest.workflow_state = 'DISCOVERY';
  addArtifact(manifest, 'project-profile', 'ready');
  addArtifact(manifest, 'increment-intent', 'blocked');

  expectRoute(manifest, {
    ok: true,
    blocked: false,
    action: 'invoke-skill',
    next_skill: 'writing-ai-requirements',
    reason_code: 'REQUIRES_FULL_CHAIN',
    selected_artifact_ids: ['INT-SYS-001'],
  }, { profileMode: 'existing' });
});

test('blocks greenfield manifests that contain Increment Intent or Design nodes', () => {
  const manifest = newManifest('orders');
  manifest.workflow_state = 'DISCOVERY';
  addArtifact(manifest, 'project-profile', 'ready');
  addArtifact(manifest, 'increment-intent', 'draft');
  addArtifact(manifest, 'increment-design', 'draft');

  expectRoute(manifest, {
    ok: false,
    blocked: true,
    action: 'blocked',
    next_skill: null,
    reason_code: 'INCREMENT_ARTIFACTS_INVALID',
    selected_artifact_ids: ['DSN-SYS-001', 'INT-SYS-001'],
  }, { profileMode: 'greenfield' });
});

test('defaults to the full chain when profileMode is omitted even if increment artifacts exist', () => {
  const manifest = newManifest('orders');
  manifest.workflow_state = 'DISCOVERY';
  addArtifact(manifest, 'project-profile', 'ready');
  addArtifact(manifest, 'increment-intent', 'draft');

  for (const actual of [routeManifest(manifest), routeManifest(manifest, {})]) {
    assert.equal(actual.action, 'invoke-skill');
    assert.equal(actual.next_skill, 'writing-ai-requirements');
    assert.equal(actual.reason_code, 'MISSING_ARTIFACT');
    assert.deepEqual(actual.selected_artifact_ids, []);
  }
});

test('keeps routing the full chain when profileMode is existing but a full-chain artifact is already active', () => {
  const manifest = newManifest('orders');
  manifest.workflow_state = 'REQUIREMENTS_DRAFT';
  addArtifact(manifest, 'project-profile', 'ready');
  addArtifact(manifest, 'requirements', 'draft');

  expectRoute(manifest, {
    ok: true,
    blocked: false,
    action: 'invoke-skill',
    next_skill: 'writing-ai-requirements',
    reason_code: 'DRAFT_ARTIFACT',
    selected_artifact_ids: ['REQ-SYS-001'],
  }, { profileMode: 'existing' });
});

test('does not treat a shared execution-plan artifact as a full-chain signal for the increment track', () => {
  const manifest = newManifest('orders');
  manifest.workflow_state = 'DISCOVERY';
  addArtifact(manifest, 'project-profile', 'ready');
  addArtifact(manifest, 'increment-intent', 'approved');
  addArtifact(manifest, 'increment-design', 'approved');
  addArtifact(manifest, 'execution-plan', 'ready');

  /*
   * Regression for a bug where hasActiveFullChainAuthoring counted every
   * non-project-profile AUTHORING_PHASES type, including execution-plan -
   * shared downstream infrastructure both tracks route into - which flipped
   * an otherwise-pure light-track manifest back onto the full chain
   * (writing-ai-requirements/MISSING_ARTIFACT) the instant a Plan existed.
   */
  expectRoute(manifest, {
    ok: true,
    blocked: false,
    action: 'invoke-skill',
    next_skill: 'planning-ai-execution',
    reason_code: 'TASKS_MISSING',
    selected_artifact_ids: ['PLAN-SYS-001'],
  }, { profileMode: 'existing' });
});

test('still treats every full-chain-specific artifact type as a full-chain signal', () => {
  const fullChainOnlyTypes = [
    'requirements',
    'architecture',
    'high-level-design',
    'detailed-design',
    'test-spec',
  ];
  for (const artifactType of fullChainOnlyTypes) {
    const manifest = newManifest('orders');
    manifest.workflow_state = 'DISCOVERY';
    addArtifact(manifest, 'project-profile', 'ready');
    addArtifact(manifest, artifactType, 'draft');

    const route = routeManifest(manifest, { profileMode: 'existing' });
    /*
     * requirements is always the first unsatisfied full-chain phase once
     * hasActiveFullChainAuthoring forces AUTHORING_PHASES, regardless of
     * which of the five types triggered it - so its presence, rather than
     * any increment skill, is the discriminating proof the full chain (not
     * the increment track) was selected.
     */
    assert.equal(
      route.next_skill,
      'writing-ai-requirements',
      `${artifactType} must force the full chain: ${JSON.stringify(route)}`,
    );
  }
});

/*
 * RED/GREEN pair for lib/router.mjs:75's GATE_RULES.verified row
 * (task-1-report.md Phase 4). increment-design is an approval_gate phase,
 * so a verified Increment Design is routed through GATE_RULES, not
 * NON_GATE_RULES - unlike test-spec, a NON-gate phase whose
 * NON_GATE_RULES.verified already reads 'satisfied'. Before the fix,
 * GATE_RULES.verified read 'author', which sent this exact manifest back to
 * designing-ai-increment/STATUS_REQUIRES_AUTHORING instead of letting the
 * DELIVERED branch below the phase loop ever run - reproduced here
 * (temporarily reverting lib/router.mjs to confirm) before being fixed.
 */
test('a verified light-track Increment Design routes to complete/DELIVERED', () => {
  const manifest = newManifest('orders');
  manifest.workflow_state = 'DELIVERED';
  addArtifact(manifest, 'project-profile', 'ready');
  addArtifact(manifest, 'increment-intent', 'approved');
  addArtifact(manifest, 'increment-design', 'verified');
  addArtifact(manifest, 'execution-plan', 'ready');
  manifest.artifacts['TASK-SYS-001'] = artifact(
    'TASK-SYS-001',
    'task',
    'completed',
  );
  manifest.execution_state.completed_tasks = ['TASK-SYS-001'];
  manifest.artifacts['INT-SYS-001'].verified_by = ['DSN-SYS-001'];
  manifest.artifacts['INT-SYS-001'].implemented_by = ['TASK-SYS-001'];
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

  expectRoute(manifest, {
    ok: true,
    blocked: false,
    action: 'complete',
    next_skill: null,
    reason_code: 'DELIVERED',
    selected_artifact_ids: ['EVID-SYS-001'],
  }, { profileMode: 'existing' });
});

/*
 * Negative guard for the same row: GATE_RULES governs all four
 * approval_gate phases (requirements, architecture, increment-intent,
 * increment-design - see AUTHORING_ROUTE_MATRIX above), so flipping
 * GATE_RULES.verified could in principle change routing for any of them.
 * It cannot in practice, because lib/delivery-transaction.mjs:441 is the
 * ONLY place in lib/ that ever writes status 'verified' onto a manifest
 * artifact, and it targets only nodes of type
 * TRACK_TYPE_POLICY[track].coverage_tests - 'test-spec' or
 * 'increment-design', never 'requirements', 'architecture', or
 * 'increment-intent'. This test pins both halves of that fact: (a) no
 * other file under lib/ contains a second write site for status
 * 'verified', and (b) the set of types a track's coverage_tests can ever
 * name is closed and excludes the three gate types besides
 * increment-design.
 *
 * The scan checks three literal write shapes: dot-notation
 * (`x.status = 'verified'`), bracket-notation
 * (`x['status'] = 'verified'`), and an object-literal `status:` key
 * (covering an Object.assign/spread-merge payload such as
 * `Object.assign(x, { status: 'verified' })`). It still cannot follow
 * variable indirection - `const s = 'verified'; x.status = s;` - or any
 * computed/dynamic property name; grepping source text can never be a
 * general proof of "no writer exists," only of "no writer in one of these
 * three literal shapes exists today." Calibrated against this repository's
 * actual code (checked empirically: no bracket-notation or object-literal
 * `status:` write of any kind exists anywhere in lib/ today, so widening
 * the pattern here costs nothing and catches strictly more than the
 * dot-notation-only version this test started with).
 */
test('no writer can reach GATE_RULES.verified for requirements, architecture, or increment-intent', () => {
  const libDir = fileURLToPath(new URL('../../lib/', import.meta.url));
  const files = readdirSync(libDir).filter((name) => name.endsWith('.mjs'));
  const verifiedWritePatterns = [
    /\.status\s*=\s*'verified'/,
    /\[['"]status['"]\]\s*=\s*'verified'/,
    /\bstatus\s*:\s*'verified'/,
  ];
  const isVerifiedWrite = (text) => verifiedWritePatterns.some(
    (pattern) => pattern.test(text),
  );
  const writers = [];
  for (const file of files) {
    const source = readFileSync(path.join(libDir, file), 'utf8');
    if (isVerifiedWrite(source)) writers.push(file);
  }
  assert.deepEqual(
    writers,
    ['delivery-transaction.mjs'],
    'status=\'verified\' must be written in exactly one file',
  );

  const deliveryTransactionLines = readFileSync(
    path.join(libDir, 'delivery-transaction.mjs'),
    'utf8',
  ).split('\n');
  const writeLineIndex = deliveryTransactionLines.findIndex(isVerifiedWrite);
  assert.notEqual(writeLineIndex, -1);
  const writeContext = deliveryTransactionLines
    .slice(Math.max(0, writeLineIndex - 3), writeLineIndex + 1)
    .join('\n');
  assert.match(
    writeContext,
    /authorityNodes/,
    'the write site must target authorityNodes (the track coverage_tests type), not a literal type',
  );

  const authorityTypes = Object.values(TRACK_TYPE_POLICY).map(
    (policy) => policy.coverage_tests,
  );
  assert.deepEqual([...authorityTypes].sort(), ['increment-design', 'test-spec']);
  for (const neverVerified of ['requirements', 'architecture', 'increment-intent']) {
    assert.equal(
      authorityTypes.includes(neverVerified),
      false,
      `${neverVerified} must never be a track's coverage_tests type`,
    );
  }
});
