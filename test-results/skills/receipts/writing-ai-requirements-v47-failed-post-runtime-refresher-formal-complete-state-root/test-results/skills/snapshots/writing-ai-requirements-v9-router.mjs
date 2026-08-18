import { lstat } from 'node:fs/promises';
import path from 'node:path';

import {
  ARTIFACT_STATUSES,
  WORKFLOW_STATES,
  loadManifest,
  manifestPath,
  validateArtifactFiles,
} from './manifest.mjs';
import {
  coverage,
  diagnoseManifest,
  executableTasks,
  readyTasks,
} from './graph.mjs';

const NON_GATE_RULES = Object.freeze({
  draft: 'author',
  'approval-required': 'author',
  approved: 'satisfied',
  stale: 'author',
  ready: 'satisfied',
  'in-progress': 'author',
  implemented: 'satisfied',
  completed: 'satisfied',
  verified: 'satisfied',
  delivered: 'satisfied',
  blocked: 'blocked',
  superseded: 'ignored',
});

const GATE_RULES = Object.freeze({
  draft: 'author',
  'approval-required': 'approval',
  approved: 'satisfied',
  stale: 'author',
  ready: 'author',
  'in-progress': 'author',
  implemented: 'author',
  completed: 'author',
  verified: 'author',
  delivered: 'author',
  blocked: 'blocked',
  superseded: 'ignored',
});

export const AUTHORING_PHASES = Object.freeze([
  Object.freeze({
    artifact_type: 'project-profile',
    skill: 'profiling-project',
    singleton: true,
    approval_gate: false,
  }),
  Object.freeze({
    artifact_type: 'requirements',
    skill: 'writing-ai-requirements',
    singleton: false,
    approval_gate: true,
  }),
  Object.freeze({
    artifact_type: 'architecture',
    skill: 'designing-ai-architecture',
    singleton: true,
    approval_gate: true,
  }),
  Object.freeze({
    artifact_type: 'high-level-design',
    skill: 'designing-ai-components',
    singleton: false,
    approval_gate: false,
  }),
  Object.freeze({
    artifact_type: 'detailed-design',
    skill: 'designing-ai-implementation',
    singleton: false,
    approval_gate: false,
  }),
  Object.freeze({
    artifact_type: 'test-spec',
    skill: 'designing-ai-tests',
    singleton: false,
    approval_gate: false,
  }),
  Object.freeze({
    artifact_type: 'execution-plan',
    skill: 'planning-ai-execution',
    singleton: false,
    approval_gate: false,
  }),
]);

export const AUTHORING_ROUTE_MATRIX = Object.freeze(
  Object.fromEntries(
    AUTHORING_PHASES.map((phase) => [
      phase.artifact_type,
      phase.approval_gate ? GATE_RULES : NON_GATE_RULES,
    ]),
  ),
);

export const WORKFLOW_ROUTE_MATRIX = Object.freeze({
  DISCOVERY: Object.freeze({
    action: 'invoke-skill',
    next_skill: 'profiling-project',
    reason_code: 'WORKFLOW_DISCOVERY',
  }),
  REQUIREMENTS_DRAFT: Object.freeze({
    action: 'invoke-skill',
    next_skill: 'writing-ai-requirements',
    reason_code: 'WORKFLOW_REQUIREMENTS_DRAFT',
  }),
  REQUIREMENTS_APPROVAL_REQUIRED: Object.freeze({
    action: 'request-approval',
    next_skill: null,
    reason_code: 'REQUIREMENTS_APPROVAL_REQUIRED',
  }),
  ARCHITECTURE_DRAFT: Object.freeze({
    action: 'invoke-skill',
    next_skill: 'designing-ai-architecture',
    reason_code: 'WORKFLOW_ARCHITECTURE_DRAFT',
  }),
  ARCHITECTURE_APPROVAL_REQUIRED: Object.freeze({
    action: 'request-approval',
    next_skill: null,
    reason_code: 'ARCHITECTURE_APPROVAL_REQUIRED',
  }),
  DESIGN_DERIVATION: Object.freeze({
    action: 'invoke-skill',
    next_skill: 'designing-ai-components',
    reason_code: 'WORKFLOW_DESIGN_DERIVATION',
  }),
  PLAN_READY: Object.freeze({
    action: 'invoke-skill',
    next_skill: 'planning-ai-execution',
    reason_code: 'TASKS_MISSING',
  }),
  IMPLEMENTING: Object.freeze({
    action: 'invoke-skill',
    next_skill: 'planning-ai-execution',
    reason_code: 'TASKS_MISSING',
  }),
  REVIEWING: Object.freeze({
    action: 'invoke-skill',
    next_skill: 'reviewing-ai-delivery',
    reason_code: 'REVIEW_REQUIRED',
  }),
  VERIFYING: Object.freeze({
    action: 'invoke-skill',
    next_skill: 'validating-ai-delivery',
    reason_code: 'VALIDATION_REQUIRED',
  }),
  DELIVERED: Object.freeze({
    action: 'invoke-skill',
    next_skill: 'validating-ai-delivery',
    reason_code: 'DELIVERY_EVIDENCE_INCOMPLETE',
  }),
});

function sortedIds(nodes) {
  return nodes
    .map((node) => node.artifact_id)
    .sort((left, right) => left.localeCompare(right));
}

function result(
  manifest,
  {
    ok = true,
    blocked = false,
    action,
    nextSkill = null,
    reasonCode,
    selectedArtifactIds = [],
    diagnostics = [],
  },
) {
  return {
    ok,
    blocked,
    action,
    next_skill: nextSkill,
    reason_code: reasonCode,
    workflow_state: manifest?.workflow_state ?? null,
    selected_artifact_ids: [...selectedArtifactIds].sort(
      (left, right) => left.localeCompare(right),
    ),
    diagnostics,
  };
}

function blockedResult(
  manifest,
  reasonCode,
  diagnostics,
  selectedArtifactIds = [],
) {
  const selected = [...selectedArtifactIds].sort(
    (left, right) => left.localeCompare(right),
  );
  let reasonDiagnosticPresent = false;
  const normalizedDiagnostics = diagnostics.map((diagnostic) => {
    if (
      diagnostic.code !== reasonCode
      || diagnostic.blocking !== true
    ) {
      return diagnostic;
    }
    reasonDiagnosticPresent = true;
    if (selected.length === 0) {
      return diagnostic;
    }
    return {
      ...diagnostic,
      artifact_ids: selected,
    };
  });
  if (!reasonDiagnosticPresent) {
    normalizedDiagnostics.push({
      code: reasonCode,
      blocking: true,
      message: `Routing blocked: ${reasonCode}`,
      ...(selected.length > 0 ? { artifact_ids: selected } : {}),
    });
  }
  return result(manifest, {
    ok: false,
    blocked: true,
    action: 'blocked',
    reasonCode,
    selectedArtifactIds: selected,
    diagnostics: normalizedDiagnostics,
  });
}

function activeArtifacts(manifest, artifactType) {
  return Object.values(manifest.artifacts)
    .filter(
      (node) => (
        node.artifact_type === artifactType
        && node.status !== 'superseded'
      ),
    )
    .sort(
      (left, right) => left.artifact_id.localeCompare(right.artifact_id),
    );
}

function authorReason(nodes) {
  if (nodes.some((node) => node.status === 'stale')) {
    return 'STALE_ARTIFACT';
  }
  if (nodes.some((node) => node.status === 'draft')) {
    return 'DRAFT_ARTIFACT';
  }
  if (nodes.some((node) => node.status === 'in-progress')) {
    return 'AUTHORING_IN_PROGRESS';
  }
  return 'STATUS_REQUIRES_AUTHORING';
}

function routeAuthoringPhase(manifest, phase, diagnostics) {
  const nodes = activeArtifacts(manifest, phase.artifact_type);
  if (phase.singleton && nodes.length > 1) {
    const selected = sortedIds(nodes);
    return blockedResult(
      manifest,
      'AMBIGUOUS_ACTIVE_ARTIFACTS',
      [
        ...diagnostics,
        {
          code: 'AMBIGUOUS_ACTIVE_ARTIFACTS',
          blocking: true,
          message: `Multiple active ${phase.artifact_type} artifacts`,
          artifact_ids: selected,
        },
      ],
      selected,
    );
  }
  if (nodes.length === 0) {
    return result(manifest, {
      action: 'invoke-skill',
      nextSkill: phase.skill,
      reasonCode: 'MISSING_ARTIFACT',
      diagnostics,
    });
  }

  const matrix = AUTHORING_ROUTE_MATRIX[phase.artifact_type];
  const blockedNodes = nodes.filter(
    (node) => matrix[node.status] === 'blocked',
  );
  if (blockedNodes.length > 0) {
    return blockedResult(
      manifest,
      'ARTIFACT_BLOCKED',
      diagnostics,
      sortedIds(blockedNodes),
    );
  }

  const approvalNodes = nodes.filter(
    (node) => matrix[node.status] === 'approval',
  );
  if (approvalNodes.length > 0) {
    return result(manifest, {
      action: 'request-approval',
      reasonCode: phase.artifact_type === 'requirements'
        ? 'REQUIREMENTS_APPROVAL_REQUIRED'
        : 'ARCHITECTURE_APPROVAL_REQUIRED',
      selectedArtifactIds: sortedIds(approvalNodes),
      diagnostics,
    });
  }

  const authorNodes = nodes.filter(
    (node) => matrix[node.status] === 'author',
  );
  if (authorNodes.length > 0) {
    return result(manifest, {
      action: 'invoke-skill',
      nextSkill: phase.skill,
      reasonCode: authorReason(authorNodes),
      selectedArtifactIds: sortedIds(authorNodes),
      diagnostics,
    });
  }

  return undefined;
}

function taskRoute(manifest, diagnostics) {
  const tasks = activeArtifacts(manifest, 'task');
  const executionState = validateExecutionState(manifest, tasks);
  if (executionState !== undefined) {
    return blockedResult(
      manifest,
      'EXECUTION_STATE_INVALID',
      diagnostics,
      executionState.artifactIds,
    );
  }
  const blockedTasks = tasks.filter((task) => task.status === 'blocked');
  if (blockedTasks.length > 0) {
    return blockedResult(
      manifest,
      'TASK_BLOCKED',
      diagnostics,
      sortedIds(blockedTasks),
    );
  }

  const activeTasks = tasks.filter(
    (task) => task.status === 'in-progress',
  );
  if (activeTasks.length > 0) {
    const executableActiveIds = new Set(
      executableTasks(manifest, ['in-progress']).map(
        (task) => task.artifact_id,
      ),
    );
    if (
      activeTasks.some(
        (task) => !executableActiveIds.has(task.artifact_id),
      )
    ) {
      return blockedResult(
        manifest,
        'ACTIVE_TASKS_NOT_EXECUTABLE',
        diagnostics,
        sortedIds(activeTasks),
      );
    }
    return result(manifest, {
      action: 'invoke-skill',
      nextSkill: 'executing-ai-plan',
      reasonCode: 'ACTIVE_TASKS',
      selectedArtifactIds: sortedIds(activeTasks),
      diagnostics,
    });
  }

  const ready = readyTasks(manifest);
  if (ready.length > 0) {
    return result(manifest, {
      action: 'invoke-skill',
      nextSkill: 'executing-ai-plan',
      reasonCode: 'READY_TASKS',
      selectedArtifactIds: sortedIds(ready),
      diagnostics,
    });
  }

  const declaredReady = tasks.filter((task) => task.status === 'ready');
  if (declaredReady.length > 0) {
    return blockedResult(
      manifest,
      'READY_TASKS_NOT_EXECUTABLE',
      [
        ...diagnostics,
        {
          code: 'READY_TASKS_NOT_EXECUTABLE',
          blocking: true,
          message: 'Ready tasks do not satisfy execution preconditions',
          artifact_ids: sortedIds(declaredReady),
        },
      ],
      sortedIds(declaredReady),
    );
  }

  const planRepairTasks = tasks.filter(
    (task) => [
      'draft',
      'approval-required',
      'approved',
      'stale',
    ].includes(task.status),
  );
  if (planRepairTasks.length > 0) {
    return result(manifest, {
      action: 'invoke-skill',
      nextSkill: 'planning-ai-execution',
      reasonCode: 'TASK_DAG_REQUIRES_PLANNING',
      selectedArtifactIds: sortedIds(planRepairTasks),
      diagnostics,
    });
  }

  if (
    tasks.length > 0
    && tasks.every(
      (task) => [
        'implemented',
        'completed',
        'verified',
        'delivered',
      ].includes(task.status),
    )
    && ['PLAN_READY', 'IMPLEMENTING'].includes(manifest.workflow_state)
  ) {
    return result(manifest, {
      action: 'invoke-skill',
      nextSkill: 'reviewing-ai-delivery',
      reasonCode: 'IMPLEMENTATION_COMPLETE',
      selectedArtifactIds: sortedIds(tasks),
      diagnostics,
    });
  }

  return undefined;
}

function validateExecutionState(manifest, tasks) {
  const state = manifest.execution_state;
  if (
    state === null
    || typeof state !== 'object'
    || Array.isArray(state)
    || !Array.isArray(state.active_tasks)
    || !Array.isArray(state.completed_tasks)
  ) {
    return {
      artifactIds: sortedIds(
        tasks.filter((task) => task.status === 'in-progress'),
      ),
    };
  }

  const activeIds = state.active_tasks;
  const completedIds = state.completed_tasks;
  const taskById = new Map(
    tasks.map((task) => [task.artifact_id, task]),
  );
  const hasDuplicates = (ids) => new Set(ids).size !== ids.length;
  const expectedActiveIds = sortedIds(
    tasks.filter(
      (task) => ['in-progress', 'implemented'].includes(task.status),
    ),
  );
  const declaredActiveIds = [...activeIds].sort(
    (left, right) => left.localeCompare(right),
  );
  const activeSet = new Set(activeIds);
  const completedSet = new Set(completedIds);
  const completedStatuses = new Set([
    'completed',
    'verified',
    'delivered',
  ]);
  const invalid = (
    activeIds.some((id) => typeof id !== 'string')
    || completedIds.some((id) => typeof id !== 'string')
    || hasDuplicates(activeIds)
    || hasDuplicates(completedIds)
    || activeIds.some((id) => !taskById.has(id))
    || completedIds.some((id) => !taskById.has(id))
    || activeIds.some((id) => completedSet.has(id))
    || completedIds.some(
      (id) => !completedStatuses.has(taskById.get(id)?.status),
    )
    || declaredActiveIds.length !== expectedActiveIds.length
    || declaredActiveIds.some(
      (id, index) => id !== expectedActiveIds[index],
    )
  );
  if (!invalid) {
    return undefined;
  }
  return {
    artifactIds: [...new Set([
      ...expectedActiveIds,
      ...activeSet,
      ...completedSet,
    ])].sort((left, right) => left.localeCompare(right)),
  };
}

const ACCEPTED_DELIVERY_REPORT_STATUSES = new Set([
  'approved',
  'implemented',
  'completed',
  'verified',
  'delivered',
]);

function blockedDeliveryStateGuard(manifest, diagnostics) {
  const reports = activeArtifacts(manifest, 'delivery-report');
  const evidence = activeArtifacts(manifest, 'delivery-evidence');
  const blockedReports = reports.filter(
    (report) => report.status === 'blocked',
  );
  if (blockedReports.length > 0) {
    return {
      reports,
      evidence,
      route: blockedResult(
        manifest,
        'DELIVERY_REVIEW_BLOCKED',
        diagnostics,
        sortedIds(blockedReports),
      ),
    };
  }

  const blockedEvidence = evidence.filter(
    (item) => item.status === 'blocked',
  );
  if (blockedEvidence.length > 0) {
    return {
      reports,
      evidence,
      route: blockedResult(
        manifest,
        'DELIVERY_EVIDENCE_BLOCKED',
        diagnostics,
        sortedIds(blockedEvidence),
      ),
    };
  }

  return { reports, evidence, route: undefined };
}

function reviewRoute(manifest, diagnostics) {
  const deliveryState = blockedDeliveryStateGuard(manifest, diagnostics);
  if (deliveryState.route !== undefined) {
    return deliveryState.route;
  }
  if (
    deliveryState.reports.length > 0
    && deliveryState.reports.every(
      (report) => ACCEPTED_DELIVERY_REPORT_STATUSES.has(report.status),
    )
  ) {
    return result(manifest, {
      action: 'invoke-skill',
      nextSkill: 'validating-ai-delivery',
      reasonCode: 'REVIEW_ACCEPTED',
      selectedArtifactIds: sortedIds(deliveryState.reports),
      diagnostics,
    });
  }
  return result(manifest, {
    action: 'invoke-skill',
    nextSkill: 'reviewing-ai-delivery',
    reasonCode: 'REVIEW_REQUIRED',
    selectedArtifactIds: sortedIds(deliveryState.reports),
    diagnostics,
  });
}

function verificationRoute(manifest, diagnostics) {
  const deliveryState = blockedDeliveryStateGuard(manifest, diagnostics);
  if (deliveryState.route !== undefined) {
    return deliveryState.route;
  }
  const incomplete = coverage(manifest);
  const coverageIncomplete = (
    incomplete.requirements !== incomplete.verified
    || incomplete.requirements !== incomplete.implemented
  );
  return result(manifest, {
    action: 'invoke-skill',
    nextSkill: 'validating-ai-delivery',
    reasonCode: coverageIncomplete
      ? 'COVERAGE_INCOMPLETE'
      : 'VALIDATION_REQUIRED',
    selectedArtifactIds: sortedIds(
      deliveryState.evidence,
    ),
    diagnostics,
  });
}

function deliveredRoute(manifest, diagnostics) {
  const deliveryState = blockedDeliveryStateGuard(manifest, diagnostics);
  if (deliveryState.route !== undefined) {
    return deliveryState.route;
  }
  const { evidence, reports } = deliveryState;
  if (
    reports.length === 0
    || reports.some(
      (report) => !ACCEPTED_DELIVERY_REPORT_STATUSES.has(report.status),
    )
  ) {
    return result(manifest, {
      action: 'invoke-skill',
      nextSkill: 'reviewing-ai-delivery',
      reasonCode: 'DELIVERY_REVIEW_INCOMPLETE',
      selectedArtifactIds: sortedIds(reports),
      diagnostics,
    });
  }
  const currentCoverage = coverage(manifest);
  if (
    currentCoverage.requirements !== currentCoverage.verified
    || currentCoverage.requirements !== currentCoverage.implemented
  ) {
    return result(manifest, {
      action: 'invoke-skill',
      nextSkill: 'validating-ai-delivery',
      reasonCode: 'COVERAGE_INCOMPLETE',
      selectedArtifactIds: sortedIds(evidence),
      diagnostics,
    });
  }
  if (
    evidence.length > 0
    && evidence.every((item) => item.status === 'delivered')
  ) {
    return result(manifest, {
      action: 'complete',
      reasonCode: 'DELIVERED',
      selectedArtifactIds: sortedIds(evidence),
      diagnostics,
    });
  }
  return result(manifest, {
    action: 'invoke-skill',
    nextSkill: 'validating-ai-delivery',
    reasonCode: 'DELIVERY_EVIDENCE_INCOMPLETE',
    selectedArtifactIds: sortedIds(evidence),
    diagnostics,
  });
}

export function routeManifest(manifest) {
  const diagnostics = diagnoseManifest(manifest);
  if (diagnostics.some((diagnostic) => diagnostic.blocking)) {
    return blockedResult(manifest, 'GRAPH_INVALID', diagnostics);
  }

  for (const phase of AUTHORING_PHASES) {
    const route = routeAuthoringPhase(manifest, phase, diagnostics);
    if (route !== undefined) {
      return route;
    }
  }

  const tasks = taskRoute(manifest, diagnostics);
  if (tasks !== undefined) {
    return tasks;
  }

  if (manifest.workflow_state === 'REVIEWING') {
    return reviewRoute(manifest, diagnostics);
  }
  if (manifest.workflow_state === 'VERIFYING') {
    return verificationRoute(manifest, diagnostics);
  }
  if (manifest.workflow_state === 'DELIVERED') {
    return deliveredRoute(manifest, diagnostics);
  }

  const fallback = WORKFLOW_ROUTE_MATRIX[manifest.workflow_state];
  const artifactType = manifest.workflow_state.startsWith('REQUIREMENTS_')
    ? 'requirements'
    : manifest.workflow_state.startsWith('ARCHITECTURE_')
      ? 'architecture'
      : undefined;
  return result(manifest, {
    action: fallback.action,
    nextSkill: fallback.next_skill,
    reasonCode: fallback.reason_code,
    selectedArtifactIds: artifactType === undefined
      ? []
      : sortedIds(activeArtifacts(manifest, artifactType)),
    diagnostics,
  });
}

function projectFailure(reasonCode, message) {
  return blockedResult(
    undefined,
    reasonCode,
    [{
      code: reasonCode,
      blocking: true,
      message,
    }],
  );
}

async function entry(pathname) {
  try {
    return await lstat(pathname);
  } catch (error) {
    if (error?.code === 'ENOENT') {
      return undefined;
    }
    throw error;
  }
}

export async function routeProject(root) {
  const resolvedRoot = path.resolve(root);
  let rootEntry;
  try {
    rootEntry = await entry(resolvedRoot);
  } catch {
    return projectFailure(
      'PROJECT_ROOT_UNAVAILABLE',
      'Project root could not be inspected',
    );
  }
  if (rootEntry === undefined || !rootEntry.isDirectory()) {
    return projectFailure(
      'PROJECT_ROOT_UNAVAILABLE',
      'Project root is unavailable',
    );
  }

  let manifestEntry;
  try {
    manifestEntry = await entry(manifestPath(resolvedRoot));
  } catch {
    return projectFailure(
      'MANIFEST_LOAD_FAILED',
      'Manifest could not be inspected',
    );
  }
  if (manifestEntry === undefined) {
    return result(undefined, {
      action: 'invoke-skill',
      nextSkill: 'profiling-project',
      reasonCode: 'MANIFEST_MISSING',
    });
  }

  let manifest;
  try {
    manifest = await loadManifest(resolvedRoot);
  } catch {
    return projectFailure(
      'MANIFEST_LOAD_FAILED',
      'Manifest could not be loaded',
    );
  }

  const graphRoute = routeManifest(manifest);
  const integrityErrors = await validateArtifactFiles(
    resolvedRoot,
    manifest,
  );
  if (integrityErrors.length > 0) {
    return blockedResult(
      manifest,
      'ARTIFACT_INTEGRITY_FAILED',
      [
        ...graphRoute.diagnostics,
        ...integrityErrors.map((message) => ({
          code: 'ARTIFACT_INTEGRITY_FAILED',
          blocking: true,
          message,
        })),
      ],
    );
  }
  return graphRoute;
}

for (const status of ARTIFACT_STATUSES) {
  if (
    !Object.hasOwn(NON_GATE_RULES, status)
    || !Object.hasOwn(GATE_RULES, status)
  ) {
    throw new Error(`Router matrix is missing artifact status ${status}`);
  }
}
for (const state of WORKFLOW_STATES) {
  if (!Object.hasOwn(WORKFLOW_ROUTE_MATRIX, state)) {
    throw new Error(`Router matrix is missing workflow state ${state}`);
  }
}
