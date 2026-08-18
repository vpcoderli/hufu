import { lstat } from 'node:fs/promises';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';

import {
  APPROVAL_BEARING_ARTIFACT_TYPES,
  projectRegisteredArtifact,
  resolveApprovalLocator,
  resolveContentLocator,
} from './artifact-catalog.mjs';
import {
  ARTIFACT_STATUSES,
  WORKFLOW_STATES,
  loadManifest,
  manifestPath,
  validateArtifactFiles,
  withStableAuthoringArtifactSet,
} from './manifest.mjs';
import {
  coverage,
  diagnoseManifest,
  executableTasks,
  readyTasks,
} from './graph.mjs';
import {
  AUTHORING_PHASES,
  INCREMENT_PHASES,
  compareUnsignedUtf16,
  observeActiveTrackEvidence,
  resolveArtifactTrack,
  selectAuthoringPhases,
} from './authoring-phase-policy.mjs';
import {
  authorizeMaterializedTasks,
  taskAuthorityArtifactIds,
} from './task-authority.mjs';
import { parseMaterializedTaskArtifact } from './plan-materialization.mjs';
import {
  assertReportBindsCurrentExecution,
  assertReportBindsReviewedSources,
} from './task-execution-authority.mjs';
import { observeAuthorizedWorkspacePaths } from './workspace-authority.mjs';
import {
  assertAcceptedDeliveryReport,
  parseDeliveryEvidenceArtifact,
  parseDeliveryReportArtifact,
} from './delivery-artifacts.mjs';

export { AUTHORING_PHASES } from './authoring-phase-policy.mjs';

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

/*
 * verified reads 'satisfied' here, mirroring NON_GATE_RULES.verified below.
 * finalizeDelivery (lib/delivery-transaction.mjs:441) is the ONLY site
 * anywhere in lib/ that ever writes status 'verified' onto a manifest
 * artifact, and it targets only `authorityNodes` - nodes of type
 * TRACK_TYPE_POLICY[track].coverage_tests (lib/graph.mjs's closed policy
 * table), which is 'test-spec' on the full chain or 'increment-design' on
 * the light track, and NEVER 'requirements', 'architecture', or
 * 'increment-intent' (those three never appear as a coverage_tests value,
 * so this row change cannot affect them by construction - no public
 * transaction has any other path that writes 'verified'). test-spec is a
 * NON-gate phase, so it already reads NON_GATE_RULES.verified
 * ('satisfied') and this row never governed it. increment-design IS a gate
 * phase (approval_gate: true), so before this fix a verified Increment
 * Design hit this row and bounced back to authoring
 * (STATUS_REQUIRES_AUTHORING) instead of letting finalizeDelivery's own
 * post-commit route check ever reach DELIVERED - the only live consumer of
 * this row's 'verified' key that exists today.
 */
const GATE_RULES = Object.freeze({
  draft: 'author',
  'approval-required': 'approval',
  approved: 'satisfied',
  stale: 'author',
  ready: 'author',
  'in-progress': 'author',
  implemented: 'author',
  completed: 'author',
  verified: 'satisfied',
  delivered: 'author',
  blocked: 'blocked',
  superseded: 'ignored',
});

async function assertDeliveryArtifactAuthority(snapshot, root) {
  const artifactsById = new Map(snapshot.registeredArtifacts.map((artifact) => [
    artifact.artifactId,
    artifact,
  ]));
  /*
   * Delivery Evidence replays the Tasks' own commands, and a light-track
   * Task's commands are pinned to the repository root, so the parser needs
   * the same track evidence every other rule reads.
   */
  const track = resolveArtifactTrack(
    Object.values(snapshot.manifestSnapshot.artifacts),
  );
  const sourceChecks = [];
  for (const node of Object.values(snapshot.manifestSnapshot.artifacts)) {
    if (node.status === 'superseded') continue;
    const artifact = artifactsById.get(node.artifact_id);
    if (node.artifact_type === 'delivery-report') {
      const parsed = parseDeliveryReportArtifact({
        sourceBytes: artifact.sourceBytes,
        manifestNodeSnapshot: node,
        manifestProjectId: snapshot.projectId,
      });
      if (!isDeepStrictEqual(node.depends_on, parsed.machine.reviewed_task_ids)) {
        throw new Error('Delivery Report dependencies do not equal reviewed_task_ids');
      }
      assertReportBindsCurrentExecution(parsed.machine, snapshot.manifestSnapshot);
      const taskId = parsed.machine.reviewed_task_ids[0];
      const taskArtifact = artifactsById.get(taskId);
      const task = parseMaterializedTaskArtifact({
        sourceBytes: taskArtifact.sourceBytes,
        manifestNodeSnapshot: taskArtifact.nodeSnapshot,
        manifestProjectId: snapshot.projectId,
      });
      const reviewedPaths = task.machine.task.authorized_writes
        .map(({ path: sourcePath }) => sourcePath)
        .sort(compareUnsignedUtf16);
      const currentSources = await observeAuthorizedWorkspacePaths(root, reviewedPaths);
      assertReportBindsReviewedSources(parsed.machine, task.machine, currentSources);
      sourceChecks.push({
        reviewed_paths: reviewedPaths,
        reviewed_sources: parsed.machine.reviewed_sources,
      });
      if (['completed', 'verified', 'delivered'].includes(node.status)) {
        assertAcceptedDeliveryReport(parsed.machine);
      }
    }
    if (node.artifact_type === 'delivery-evidence') {
      parseDeliveryEvidenceArtifact({
        sourceBytes: artifact.sourceBytes,
        manifestNodeSnapshot: node,
        manifestProjectId: snapshot.projectId,
        track,
      });
    }
  }
  return sourceChecks;
}

export const AUTHORING_ROUTE_MATRIX = Object.freeze(
  Object.fromEntries(
    [...AUTHORING_PHASES, ...INCREMENT_PHASES].map((phase) => [
      phase.artifact_type,
      phase.approval_gate ? GATE_RULES : NON_GATE_RULES,
    ]),
  ),
);

/*
 * Mirrors the per-phase approval-required reason code for every
 * approval_gate phase across both tracks. routeAuthoringPhase looks this up
 * instead of duplicating a track-specific ternary; only approval_gate
 * phases (requirements, architecture, increment-intent, increment-design)
 * ever reach it, so every phase that can reach the 'approval' branch has an
 * entry here.
 */
const APPROVAL_REASON_CODES = Object.freeze({
  requirements: 'REQUIREMENTS_APPROVAL_REQUIRED',
  architecture: 'ARCHITECTURE_APPROVAL_REQUIRED',
  'increment-intent': 'INCREMENT_INTENT_APPROVAL_REQUIRED',
  'increment-design': 'INCREMENT_DESIGN_APPROVAL_REQUIRED',
});

/*
 * The workflow_state each increment approval gate reports on its route
 * result. No register/approve write path persists a workflow_state
 * transition for any authoring phase (only the task/plan/delivery
 * transactions do), so these two states are derived rather than stored -
 * but the derivation is a local value on the routing path, never a write
 * to the manifest: diagnoseManifest and every state-gated diagnostic keep
 * reading the persisted workflow_state, and only the route result reports
 * the derived one.
 *
 * Deriving it here, at the approval branch of routeAuthoringPhase, rather
 * than re-deriving it from artifact status somewhere else, means the
 * reported state cannot disagree with the routing decision that produced
 * it: the phase loop already resolves intent-before-design ordering, a
 * blocked Intent already routes to REQUIRES_FULL_CHAIN and a blocked
 * Design to ARTIFACT_BLOCKED before this branch, and both the frozen
 * snapshot and the live manifest travel this identical read-only path.
 * The full-chain phases keep the persisted state, which their own
 * REQUIREMENTS_/ARCHITECTURE_ workflow states already carry.
 */
const INCREMENT_GATE_WORKFLOW_STATES = Object.freeze({
  'increment-intent': 'INTENT_APPROVAL_REQUIRED',
  'increment-design': 'DESIGN_APPROVAL_REQUIRED',
});

/*
 * The full-chain-specific artifact type list and the reader that turns a
 * manifest's nodes into track evidence now live in
 * lib/authoring-phase-policy.mjs (observeActiveTrackEvidence), so the router,
 * the upstream policy, and lib/graph.mjs's track-aware validation and
 * coverage cannot drift apart. Behavior here is unchanged: the same five
 * types, the same "active means not superseded" rule.
 */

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
  INTENT_APPROVAL_REQUIRED: Object.freeze({
    action: 'request-approval',
    next_skill: null,
    reason_code: 'INCREMENT_INTENT_APPROVAL_REQUIRED',
  }),
  DESIGN_APPROVAL_REQUIRED: Object.freeze({
    action: 'request-approval',
    next_skill: null,
    reason_code: 'INCREMENT_DESIGN_APPROVAL_REQUIRED',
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
    .sort(compareUnsignedUtf16);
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
    // Defaults to the persisted state; only the increment approval gates
    // pass a derived value (see INCREMENT_GATE_WORKFLOW_STATES). Nothing
    // here writes back to the manifest.
    workflowState = manifest?.workflow_state ?? null,
  },
) {
  return {
    ok,
    blocked,
    action,
    next_skill: nextSkill,
    reason_code: reasonCode,
    workflow_state: workflowState,
    selected_artifact_ids: [...selectedArtifactIds].sort(compareUnsignedUtf16),
    diagnostics,
  };
}

function blockedResult(
  manifest,
  reasonCode,
  diagnostics,
  selectedArtifactIds = [],
) {
  const selected = [...selectedArtifactIds].sort(compareUnsignedUtf16);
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
    .sort((left, right) => compareUnsignedUtf16(
      left.artifact_id,
      right.artifact_id,
    ));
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
    /*
     * A blocked Increment Intent means writing-ai-increment determined the
     * change does not fit the lightweight track. Route to the full chain
     * instead of reporting a dead-end block.
     */
    if (phase.artifact_type === 'increment-intent') {
      return result(manifest, {
        action: 'invoke-skill',
        nextSkill: 'writing-ai-requirements',
        reasonCode: 'REQUIRES_FULL_CHAIN',
        selectedArtifactIds: sortedIds(blockedNodes),
        diagnostics,
      });
    }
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
    const gateWorkflowState = INCREMENT_GATE_WORKFLOW_STATES[
      phase.artifact_type
    ];
    return result(manifest, {
      action: 'request-approval',
      reasonCode: APPROVAL_REASON_CODES[phase.artifact_type],
      selectedArtifactIds: sortedIds(approvalNodes),
      diagnostics,
      ...(gateWorkflowState === undefined
        ? {}
        : { workflowState: gateWorkflowState }),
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

  const implementationFinished = (
    tasks.length > 0
    && tasks.every(
      (task) => [
        'implemented',
        'completed',
        'verified',
        'delivered',
      ].includes(task.status),
    )
  );
  if (
    implementationFinished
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

  if (tasks.length === 0) {
    const readyPlans = activeArtifacts(manifest, 'execution-plan')
      .filter((plan) => plan.status === 'ready');
    if (readyPlans.length > 0) {
      return result(manifest, {
        action: 'invoke-skill',
        nextSkill: 'planning-ai-execution',
        reasonCode: 'TASKS_MISSING',
        selectedArtifactIds: sortedIds(readyPlans),
        diagnostics,
      });
    }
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
  const expectedCompletedIds = sortedIds(
    tasks.filter((task) => [
      'completed', 'verified', 'delivered',
    ].includes(task.status)),
  );
  const declaredCompletedIds = [...completedIds].sort(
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
    || declaredCompletedIds.length !== expectedCompletedIds.length
    || declaredCompletedIds.some(
      (id, index) => id !== expectedCompletedIds[index],
    )
  );
  if (!invalid) {
    return undefined;
  }
  return {
    artifactIds: [...new Set([
      ...expectedActiveIds,
      ...expectedCompletedIds,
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
  const implementedTasks = activeArtifacts(manifest, 'task').filter(
    ({ status }) => status === 'implemented',
  );
  if (
    implementedTasks.length === 0
    && deliveryState.reports.length > 0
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
    selectedArtifactIds: sortedIds([
      ...deliveryState.reports,
      ...implementedTasks,
    ]),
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

export function routeManifest(manifest, context) {
  const { profileMode } = context ?? {};
  const diagnostics = diagnoseManifest(manifest);
  if (diagnostics.some((diagnostic) => diagnostic.blocking)) {
    return blockedResult(manifest, 'GRAPH_INVALID', diagnostics);
  }

  const incrementNodes = [
    ...activeArtifacts(manifest, 'increment-intent'),
    ...activeArtifacts(manifest, 'increment-design'),
  ];
  if (profileMode === 'greenfield' && incrementNodes.length > 0) {
    return blockedResult(
      manifest,
      'INCREMENT_ARTIFACTS_INVALID',
      diagnostics,
      sortedIds(incrementNodes),
    );
  }

  const phases = selectAuthoringPhases({
    profileMode,
    ...observeActiveTrackEvidence(Object.values(manifest.artifacts)),
  });

  for (const phase of phases) {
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

/*
 * Resolves the current ready Profile's mode ('existing'/'greenfield') from
 * its Machine Profile content, the one fact selectAuthoringPhases needs
 * that the manifest graph itself cannot carry (there is no 'mode' field on
 * a manifest artifact node - only inside the registered Profile artifact's
 * body). Reuses the same content-reading and projection primitives already
 * used later in this function (withStableAuthoringArtifactSet +
 * projectRegisteredArtifact) rather than inventing a new reader.
 *
 * Fails closed to undefined on any ambiguity or error - a missing/unready/
 * duplicated Profile, an unreadable or unprojectable file, or any other
 * failure - so callers get exactly the same "unknown profileMode" input
 * selectAuthoringPhases already documents as selecting the full chain.
 */
async function resolveProfileMode(resolvedRoot, manifest) {
  const readyProfiles = Object.values(manifest.artifacts).filter(
    (node) => node.artifact_type === 'project-profile' && node.status === 'ready',
  );
  if (readyProfiles.length !== 1) {
    return undefined;
  }
  const [profileNode] = readyProfiles;
  try {
    return await withStableAuthoringArtifactSet(
      resolvedRoot,
      'profiling-project',
      (snapshot) => {
        const artifact = snapshot.registeredArtifacts.find(
          (candidate) => candidate.artifactId === profileNode.artifact_id,
        );
        if (artifact === undefined) {
          return undefined;
        }
        const receipt = projectRegisteredArtifact({
          sourceBytes: artifact.sourceBytes,
          manifestNodeSnapshot: artifact.nodeSnapshot,
          manifestProjectId: snapshot.projectId,
        });
        const mode = resolveContentLocator(
          receipt,
          { kind: 'field', value: '/mode/value' },
        );
        return typeof mode === 'string' ? mode : undefined;
      },
    );
  } catch {
    return undefined;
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

  const profileMode = await resolveProfileMode(resolvedRoot, manifest);
  const routeContext = { profileMode };

  const graphRoute = routeManifest(manifest, routeContext);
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
  const taskAuthorityIds = taskAuthorityArtifactIds(manifest);
  const hasDeliveryArtifacts = Object.values(manifest.artifacts).some((node) => (
    ['delivery-report', 'delivery-evidence'].includes(node.artifact_type)
    && node.status !== 'superseded'
  ));
  const routeIsAuthoring = [...AUTHORING_PHASES, ...INCREMENT_PHASES].some(
    ({ skill }) => skill === graphRoute.next_skill,
  );
  if (
    graphRoute.ok === true
    && !routeIsAuthoring
    && (taskAuthorityIds.length > 0 || hasDeliveryArtifacts)
  ) {
    try {
      let snapshotRoute;
      let deliverySourceChecks = [];
      return await withStableAuthoringArtifactSet(
        resolvedRoot,
        'planning-ai-execution',
        async (snapshot) => {
          snapshotRoute = routeManifest(snapshot.manifestSnapshot, routeContext);
          if (!isDeepStrictEqual(snapshotRoute, graphRoute)) {
            throw new Error('Task route changed during authority validation');
          }
          const snapshotTaskIds = taskAuthorityArtifactIds(
            snapshot.manifestSnapshot,
          );
          if (snapshotTaskIds.length > 0) {
            await authorizeMaterializedTasks({
              manifestSnapshot: snapshot.manifestSnapshot,
              projectId: snapshot.projectId,
              registeredArtifacts: snapshot.registeredArtifacts,
              taskArtifactIds: snapshotTaskIds,
            });
          }
          try {
            deliverySourceChecks = await assertDeliveryArtifactAuthority(
              snapshot,
              resolvedRoot,
            );
          } catch (error) {
            error.code = 'ERR_DELIVERY_AUTHORITY_INVALID';
            throw error;
          }
          return snapshotRoute;
        },
        async ({ manifestSnapshot: currentManifest }) => {
          if (
            !isDeepStrictEqual(
              routeManifest(currentManifest, routeContext),
              snapshotRoute,
            )
          ) {
            throw new Error('Task route changed during authority validation');
          }
          for (const check of deliverySourceChecks) {
            const currentSources = await observeAuthorizedWorkspacePaths(
              resolvedRoot,
              check.reviewed_paths,
            );
            if (!isDeepStrictEqual(currentSources, check.reviewed_sources)) {
              throw new Error('Delivery reviewed source changed during route validation');
            }
          }
        },
      );
    } catch (error) {
      const deliveryInvalid = error?.code === 'ERR_DELIVERY_AUTHORITY_INVALID';
      return blockedResult(
        manifest,
        deliveryInvalid ? 'DELIVERY_AUTHORITY_INVALID' : 'TASK_AUTHORITY_INVALID',
        [
          ...graphRoute.diagnostics,
          {
            code: deliveryInvalid ? 'DELIVERY_AUTHORITY_INVALID' : 'TASK_AUTHORITY_INVALID',
            blocking: true,
            message: deliveryInvalid
              ? 'Delivery artifacts lack current accepted Machine authority'
              : 'Selected Tasks lack current Machine Plan authority',
          },
        ],
        taskAuthorityIds,
      );
    }
  }
  let expectedSkill = graphRoute.action === 'invoke-skill'
    && AUTHORING_PHASES.some((phase) => phase.skill === graphRoute.next_skill)
    ? graphRoute.next_skill
    : undefined;
  if (graphRoute.action === 'request-approval') {
    if (graphRoute.reason_code === 'REQUIREMENTS_APPROVAL_REQUIRED') {
      expectedSkill = 'writing-ai-requirements';
    } else if (graphRoute.reason_code === 'ARCHITECTURE_APPROVAL_REQUIRED') {
      expectedSkill = 'designing-ai-architecture';
    }
  }
  if (expectedSkill !== undefined) {
    let snapshotRoute;
    try {
      return await withStableAuthoringArtifactSet(
        resolvedRoot,
        expectedSkill,
        async (snapshot) => {
          snapshotRoute = routeManifest(snapshot.manifestSnapshot, routeContext);
          if (!isDeepStrictEqual(snapshotRoute, graphRoute)) {
            throw new Error('Authoring route changed during projection');
          }
          const artifactsById = new Map(snapshot.registeredArtifacts.map(
            (artifact) => [artifact.artifactId, artifact],
          ));
          const projectionArtifacts = [...snapshot.orderedArtifacts];
          for (const artifactId of snapshotRoute.selected_artifact_ids) {
            const artifact = artifactsById.get(artifactId);
            if (
              artifact !== undefined
              && !projectionArtifacts.some(
                (candidate) => candidate.artifactId === artifactId,
              )
            ) {
              projectionArtifacts.push(artifact);
            }
          }
          for (const artifact of projectionArtifacts) {
            const receipt = projectRegisteredArtifact({
              sourceBytes: artifact.sourceBytes,
              manifestNodeSnapshot: artifact.nodeSnapshot,
              manifestProjectId: snapshot.projectId,
            });
            if (
              APPROVAL_BEARING_ARTIFACT_TYPES
                .includes(receipt.projection.artifact_type)
              && receipt.projection.effective_status === 'approved'
            ) {
              resolveApprovalLocator(
                receipt,
                {
                  kind: 'approval',
                  value: receipt.projection.artifact_id,
                },
                snapshot.manifestSnapshot,
              );
            }
          }
          if (expectedSkill === 'planning-ai-execution') {
            const currentPlans = snapshot.registeredArtifacts.filter(
              (artifact) => (
                artifact.nodeSnapshot.artifact_type === 'execution-plan'
                && artifact.nodeSnapshot.status === 'ready'
              ),
            );
            for (const artifact of currentPlans) {
              projectRegisteredArtifact({
                sourceBytes: artifact.sourceBytes,
                manifestNodeSnapshot: artifact.nodeSnapshot,
                manifestProjectId: snapshot.projectId,
              });
            }
          }
          return snapshotRoute;
        },
        ({ manifestSnapshot: currentManifest }) => {
          if (
            !isDeepStrictEqual(
              routeManifest(currentManifest, routeContext),
              snapshotRoute,
            )
          ) {
            throw new Error('Authoring route changed during projection');
          }
        },
      );
    } catch {
      return blockedResult(
        manifest,
        'ARTIFACT_CATALOG_INVALID',
        [
          ...graphRoute.diagnostics,
          {
            code: 'ARTIFACT_CATALOG_INVALID',
            blocking: true,
            message: 'Current authoring upstream catalog is invalid',
          },
        ],
        graphRoute.selected_artifact_ids,
      );
    }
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
