import { isDeepStrictEqual } from 'node:util';

import { snapshotProfileMode } from './catalog-context.mjs';
import {
  diagnoseManifest,
  taskDependenciesAreExecutable,
} from './graph.mjs';
import {
  assertAcceptedDeliveryReport,
  parseDeliveryReportArtifact,
} from './delivery-artifacts.mjs';
import {
  isArtifactId,
  transactWithStableRegisteredArtifacts,
} from './manifest.mjs';
import { routeManifest } from './router.mjs';
import { parseMaterializedTaskArtifact } from './plan-materialization.mjs';
import { observeRuntimeCommands } from './runtime-command.mjs';
import { parseStrictJson } from './strict-json.mjs';
import {
  authorizeMaterializedTasks,
  taskAuthorityArtifactIds,
} from './task-authority.mjs';
import {
  assertReportBindsCurrentExecution,
  assertReportBindsReviewedSources,
  taskExecutionAuthorityHash,
} from './task-execution-authority.mjs';
import {
  assertWorkspaceAuthority,
  assertWorkspaceAuthorityCurrent,
  observeAuthorizedWorkspacePaths,
} from './workspace-authority.mjs';

const TRANSITIONS = Object.freeze(Object.assign(Object.create(null), {
  start: Object.freeze({ from: Object.freeze(['ready']), to: 'in-progress' }),
  implement: Object.freeze({ from: Object.freeze(['in-progress']), to: 'implemented' }),
  rework: Object.freeze({ from: Object.freeze(['implemented']), to: 'in-progress' }),
  complete: Object.freeze({ from: Object.freeze(['implemented']), to: 'completed' }),
  block: Object.freeze({
    from: Object.freeze(['ready', 'in-progress', 'implemented']),
    to: 'blocked',
  }),
}));
const ACTIVE_STATUSES = new Set(['in-progress', 'implemented']);
const COMPLETED_STATUSES = new Set([
  'completed', 'verified', 'delivered',
]);
const HASH_PATTERN = /^sha256:[a-f0-9]{64}$/;

function compareIds(left, right) {
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

function taskNodes(manifest) {
  return Object.values(manifest.artifacts)
    .filter((node) => (
      node.artifact_type === 'task'
      && node.status !== 'superseded'
    ));
}

function exactExecutionState(manifest) {
  const tasks = taskNodes(manifest);
  return {
    active_tasks: tasks
      .filter(({ status }) => ACTIVE_STATUSES.has(status))
      .map(({ artifact_id: artifactId }) => artifactId)
      .sort(compareIds),
    completed_tasks: tasks
      .filter(({ status }) => COMPLETED_STATUSES.has(status))
      .map(({ artifact_id: artifactId }) => artifactId)
      .sort(compareIds),
  };
}

function assertExactExecutionState(manifest) {
  const state = manifest.execution_state;
  if (
    state === null
    || typeof state !== 'object'
    || Array.isArray(state)
    || Object.getPrototypeOf(state) !== Object.prototype
    || !isDeepStrictEqual(Object.keys(state), [
      'active_tasks', 'completed_tasks',
    ])
    || !isDeepStrictEqual(state, exactExecutionState(manifest))
  ) throw new Error('Manifest execution_state is not the exact Task status projection');
}

function workflowForTasks(manifest) {
  const statuses = taskNodes(manifest).map(({ status }) => status);
  if (statuses.includes('in-progress')) return 'IMPLEMENTING';
  if (statuses.includes('ready')) return 'PLAN_READY';
  if (statuses.includes('implemented')) return 'REVIEWING';
  if (statuses.some((status) => COMPLETED_STATUSES.has(status))) {
    return 'VERIFYING';
  }
  return 'PLAN_READY';
}

function assertPlanDependency(manifest, task) {
  const plans = task.depends_on.filter((artifactId) => (
    manifest.artifacts[artifactId]?.artifact_type === 'execution-plan'
  ));
  if (plans.length !== 1) {
    throw new Error('Task must depend on exactly one current Execution Plan');
  }
}

/*
 * The authorizing route is re-derived here from the frozen snapshot, so it
 * must read the same profile mode the public route reads: routeManifest picks
 * the light track's phases only when it is told the Profile is existing-mode,
 * and the manifest graph does not carry that fact. Without it a light-track
 * project routes back to the full chain's first missing phase and no Task on
 * that track can ever be started.
 */
function assertRouteAuthorizesTransition(manifest, taskId, action, profileMode) {
  const route = routeManifest(manifest, { profileMode });
  const selected = route.selected_artifact_ids.includes(taskId);
  const expectedSkill = manifest.artifacts[taskId]?.status === 'implemented'
    ? 'reviewing-ai-delivery'
    : 'executing-ai-plan';
  if (
    route.ok !== true
    || route.blocked !== false
    || route.action !== 'invoke-skill'
    || route.next_skill !== expectedSkill
    || !selected
  ) {
    throw new Error(`Current project route does not authorize Task ${taskId} action ${action}`);
  }
  return route;
}

function assertAcceptedReportForTask({
  manifestSnapshot,
  projectId,
  registeredArtifacts,
  taskId,
}) {
  const artifactsById = new Map(registeredArtifacts.map((artifact) => [
    artifact.artifactId,
    artifact,
  ]));
  const candidates = Object.values(manifestSnapshot.artifacts)
    .filter((node) => (
      node.artifact_type === 'delivery-report'
      && ['completed', 'verified', 'delivered'].includes(node.status)
    ));
  let accepted = 0;
  let acceptedReport;
  for (const node of candidates) {
    const artifact = artifactsById.get(node.artifact_id);
    const parsed = parseDeliveryReportArtifact({
      sourceBytes: artifact.sourceBytes,
      manifestNodeSnapshot: node,
      manifestProjectId: projectId,
    });
    assertReportBindsCurrentExecution(parsed.machine, manifestSnapshot);
    assertAcceptedDeliveryReport(parsed.machine);
    if (parsed.machine.reviewed_task_ids.includes(taskId)) {
      accepted += 1;
      acceptedReport = parsed.machine;
    }
  }
  if (accepted !== 1) {
    throw new Error(`Task ${taskId} requires exactly one accepted Delivery Report`);
  }
  return acceptedReport;
}

function changesRequiredReportsForTask({
  manifestSnapshot,
  projectId,
  registeredArtifacts,
  taskId,
}) {
  const artifactsById = new Map(registeredArtifacts.map((artifact) => [
    artifact.artifactId,
    artifact,
  ]));
  const matches = [];
  const taskReportIds = [];
  for (const node of Object.values(manifestSnapshot.artifacts)) {
    if (node.artifact_type !== 'delivery-report' || node.status === 'superseded') continue;
    const artifact = artifactsById.get(node.artifact_id);
    const parsed = parseDeliveryReportArtifact({
      sourceBytes: artifact.sourceBytes,
      manifestNodeSnapshot: node,
      manifestProjectId: projectId,
    });
    if (!parsed.machine.reviewed_task_ids.includes(taskId)) continue;
    assertReportBindsCurrentExecution(parsed.machine, manifestSnapshot);
    taskReportIds.push(node.artifact_id);
    if (
      node.status === 'ready'
      &&
      parsed.machine.review_status === 'changes-required'
      && isDeepStrictEqual(parsed.machine.reviewed_task_ids, [taskId])
    ) matches.push({ report_id: node.artifact_id, machine: parsed.machine });
  }
  if (matches.length !== 1) {
    throw new Error(`Task ${taskId} requires exactly one current changes-required Delivery Report`);
  }
  return {
    report_ids: taskReportIds.sort(compareIds),
    machine: matches[0].machine,
  };
}

function transitiveTaskSuccessorIds(manifest, sourceTaskId) {
  const reverse = new Map(taskNodes(manifest).map((node) => [
    node.artifact_id,
    new Set(),
  ]));
  for (const node of taskNodes(manifest)) {
    for (const dependencyId of node.depends_on) {
      if (manifest.artifacts[dependencyId]?.artifact_type === 'task') {
        reverse.get(dependencyId)?.add(node.artifact_id);
      }
    }
  }
  const queue = [sourceTaskId];
  const visited = new Set(queue);
  const successors = [];
  for (let index = 0; index < queue.length; index += 1) {
    const current = queue[index];
    for (const successorId of [...(reverse.get(current) ?? [])].sort(compareIds)) {
      if (visited.has(successorId)) continue;
      visited.add(successorId);
      queue.push(successorId);
      successors.push(successorId);
    }
  }
  return successors.sort(compareIds);
}

function transitiveTaskAncestorIds(manifest, targetTaskId) {
  const ancestors = [];
  const visited = new Set([targetTaskId]);
  const queue = [targetTaskId];
  for (let index = 0; index < queue.length; index += 1) {
    const current = manifest.artifacts[queue[index]];
    for (const dependencyId of current.depends_on) {
      if (
        manifest.artifacts[dependencyId]?.artifact_type !== 'task'
        || visited.has(dependencyId)
      ) continue;
      visited.add(dependencyId);
      queue.push(dependencyId);
      ancestors.push(dependencyId);
    }
  }
  return ancestors.sort(compareIds);
}

function currentReportIdsForTasks({
  manifestSnapshot,
  projectId,
  registeredArtifacts,
  taskIds,
}) {
  const taskIdSet = new Set(taskIds);
  if (taskIdSet.size === 0) return [];
  const artifactsById = new Map(registeredArtifacts.map((artifact) => [
    artifact.artifactId,
    artifact,
  ]));
  const reports = [];
  for (const node of Object.values(manifestSnapshot.artifacts)) {
    if (node.artifact_type !== 'delivery-report' || node.status === 'superseded') continue;
    const artifact = artifactsById.get(node.artifact_id);
    const parsed = parseDeliveryReportArtifact({
      sourceBytes: artifact.sourceBytes,
      manifestNodeSnapshot: node,
      manifestProjectId: projectId,
    });
    const [reviewedTaskId] = parsed.machine.reviewed_task_ids;
    if (!taskIdSet.has(reviewedTaskId)) continue;
    if (!isDeepStrictEqual(node.depends_on, [reviewedTaskId])) {
      throw new Error('Delivery Report dependencies do not equal its reviewed Task');
    }
    assertReportBindsCurrentExecution(parsed.machine, manifestSnapshot);
    reports.push({
      machine: parsed.machine,
      report_id: node.artifact_id,
      task_id: reviewedTaskId,
    });
  }
  return reports.sort((left, right) => compareIds(left.report_id, right.report_id));
}

function sourceSubset(observations, paths) {
  const pathSet = new Set(paths);
  return observations.filter(({ path: sourcePath }) => pathSet.has(sourcePath));
}

function runtimeTaskContext({
  manifestSnapshot,
  projectId,
  registeredArtifacts,
  taskId,
}) {
  const artifactsById = new Map(registeredArtifacts.map((artifact) => [
    artifact.artifactId,
    artifact,
  ]));
  const taskIds = taskAuthorityArtifactIds(manifestSnapshot);
  const parsedTasks = taskIds.map((artifactId) => {
    const artifact = artifactsById.get(artifactId);
    return parseMaterializedTaskArtifact({
      sourceBytes: artifact.sourceBytes,
      manifestNodeSnapshot: artifact.nodeSnapshot,
      manifestProjectId: projectId,
    });
  });
  const authorizedPaths = [...new Set(parsedTasks.flatMap((parsed) => (
    parsed.machine.task.authorized_writes.map(({ path: sourcePath }) => sourcePath)
  )))].sort();
  let workspaceAuthority;
  for (const artifactId of taskIds) {
    const authority = manifestSnapshot.artifacts[artifactId].workspace_authority;
    assertWorkspaceAuthority(authority, authorizedPaths);
    if (workspaceAuthority === undefined) workspaceAuthority = authority;
    if (!isDeepStrictEqual(authority, workspaceAuthority)) {
      throw new Error('Materialized Tasks do not share one exact workspace baseline');
    }
  }
  const target = parsedTasks.find((parsed) => parsed.machine.artifact_id === taskId);
  if (target === undefined) throw new Error(`Missing runtime Machine Task: ${taskId}`);
  const targetAuthorizedPaths = target.machine.task.authorized_writes
    .map(({ path: sourcePath }) => sourcePath)
    .sort(compareIds);
  const targetPathSet = new Set(targetAuthorizedPaths);
  const nonTargetAuthorizedPaths = authorizedPaths
    .filter((sourcePath) => !targetPathSet.has(sourcePath));
  return {
    authorizedPaths,
    nonTargetAuthorizedPaths,
    parsedTasks,
    targetAuthorizedPaths,
    target,
    targetContentHash: manifestSnapshot.artifacts[taskId].content_hash,
    workspaceAuthority,
  };
}

function assertExecutionAuthority(
  receipt,
  task,
  taskContentHash,
  workspaceAuthority,
  targetAuthorizedPaths,
) {
  const expectedRed = task.task.red.expected_failing_observation;
  if (
    receipt === null
    || typeof receipt !== 'object'
    || Array.isArray(receipt)
    || !isDeepStrictEqual(Object.keys(receipt), [
      'authority_version', 'task_content_hash', 'workspace_authority',
      'implementation_cycle', 'recovery_kind', 'dependency_replay',
      'authorized_sources_before', 'authorized_sources_after',
      'non_target_sources_before', 'rework_sources_before', 'red_observation',
      'implementation_observations',
    ])
    || receipt.authority_version !== 'ai-sdlc/task-execution-authority/1'
    || receipt.task_content_hash !== taskContentHash
    || !Number.isSafeInteger(receipt.implementation_cycle)
    || receipt.implementation_cycle < 0
    || !['none', 'review-rework', 'dependency-replay'].includes(
      receipt.recovery_kind,
    )
    || !isDeepStrictEqual(receipt.workspace_authority, workspaceAuthority)
    || !Array.isArray(receipt.authorized_sources_before)
    || !isDeepStrictEqual(receipt.red_observation?.observation, expectedRed)
    || receipt.red_observation?.exit_code !== expectedRed.expected_exit_code
  ) throw new Error('Task execution authority is missing, forged, or stale');
  if (receipt.dependency_replay !== null) {
    const replay = receipt.dependency_replay;
    if (
      replay === null
      || typeof replay !== 'object'
      || Array.isArray(replay)
      || !isDeepStrictEqual(Object.keys(replay), [
        'source_task_id', 'ancestor_cycles',
      ])
      || typeof replay.source_task_id !== 'string'
      || !/^TASK-[A-Z0-9]+-[0-9]{3}$/.test(replay.source_task_id)
      || !Array.isArray(replay.ancestor_cycles)
      || replay.ancestor_cycles.length === 0
    ) throw new Error('Task dependency replay authority is invalid');
    const seenAncestorIds = new Set();
    for (const ancestor of replay.ancestor_cycles) {
      if (
        ancestor === null
        || typeof ancestor !== 'object'
        || Array.isArray(ancestor)
        || !isDeepStrictEqual(Object.keys(ancestor), [
          'task_id', 'implementation_cycle',
        ])
        || typeof ancestor.task_id !== 'string'
        || !/^TASK-[A-Z0-9]+-[0-9]{3}$/.test(ancestor.task_id)
        || !Number.isSafeInteger(ancestor.implementation_cycle)
        || ancestor.implementation_cycle < 0
        || seenAncestorIds.has(ancestor.task_id)
      ) throw new Error('Task dependency replay ancestor authority is invalid');
      seenAncestorIds.add(ancestor.task_id);
    }
    if (!isDeepStrictEqual(
      replay.ancestor_cycles.map(({ task_id: ancestorId }) => ancestorId),
      [...seenAncestorIds].sort(compareIds),
    )) throw new Error('Task dependency replay ancestors are not ordered');
  }
  if (
    (receipt.recovery_kind === 'dependency-replay')
      !== (receipt.dependency_replay !== null)
  ) throw new Error('Task dependency replay state is inconsistent');
  const sourceObservations = (value, label, { nullable = false } = {}) => {
    if (nullable && value === null) return;
    if (!Array.isArray(value)) throw new Error(`${label} must be an array`);
    const paths = new Set();
    for (const entry of value) {
      if (
        entry === null
        || typeof entry !== 'object'
        || Array.isArray(entry)
        || !isDeepStrictEqual(Object.keys(entry), ['path', 'state', 'sha256'])
        || typeof entry.path !== 'string'
        || !['present', 'absent'].includes(entry.state)
        || (entry.state === 'present' && !HASH_PATTERN.test(entry.sha256))
        || (entry.state === 'absent' && entry.sha256 !== null)
        || paths.has(entry.path)
      ) throw new Error(`${label} has an invalid closed source observation`);
      paths.add(entry.path);
    }
  };
  sourceObservations(receipt.authorized_sources_before, 'authorized_sources_before');
  sourceObservations(receipt.authorized_sources_after, 'authorized_sources_after', { nullable: true });
  sourceObservations(receipt.non_target_sources_before, 'non_target_sources_before');
  sourceObservations(receipt.rework_sources_before, 'rework_sources_before', { nullable: true });
  if (!isDeepStrictEqual(
    receipt.authorized_sources_before.map(({ path: sourcePath }) => sourcePath),
    targetAuthorizedPaths,
  )) throw new Error('Task execution authority does not bind the exact Task write paths');
  const targetPathSet = new Set(targetAuthorizedPaths);
  const expectedNonTargetPaths = workspaceAuthority.authorized_paths
    .filter((sourcePath) => !targetPathSet.has(sourcePath));
  if (!isDeepStrictEqual(
    receipt.non_target_sources_before.map(({ path: sourcePath }) => sourcePath),
    expectedNonTargetPaths,
  )) throw new Error('Task execution authority does not bind every non-target Task path');
  for (const observations of [receipt.authorized_sources_after, receipt.rework_sources_before]) {
    if (observations !== null && !isDeepStrictEqual(
      observations.map(({ path: sourcePath }) => sourcePath),
      targetAuthorizedPaths,
    )) throw new Error('Task execution authority source observations are rebound');
  }
  if (
    receipt.red_observation === null
    || typeof receipt.red_observation !== 'object'
    || Array.isArray(receipt.red_observation)
    || !isDeepStrictEqual(Object.keys(receipt.red_observation), [
      'observation', 'exit_code', 'stdout_sha256', 'stderr_sha256',
    ])
    || !HASH_PATTERN.test(receipt.red_observation.stdout_sha256)
    || !HASH_PATTERN.test(receipt.red_observation.stderr_sha256)
  ) throw new Error('Task RED authority has an invalid closed observation');
  if (receipt.implementation_observations !== null) {
    if (!Array.isArray(receipt.implementation_observations)) {
      throw new Error('Task implementation observations must be null or an array');
    }
    const runIds = new Set();
    for (const observation of receipt.implementation_observations) {
      if (
        observation === null
        || typeof observation !== 'object'
        || Array.isArray(observation)
        || !isDeepStrictEqual(Object.keys(observation), [
          'run_id', 'task_id', 'run_kind', 'run_index', 'exit_code',
          'stdout_sha256', 'stderr_sha256',
        ])
        || typeof observation.run_id !== 'string'
        || observation.task_id !== task.artifact_id
        || !['verification', 'completion-evidence'].includes(observation.run_kind)
        || !Number.isSafeInteger(observation.run_index)
        || observation.run_index < 0
        || observation.exit_code !== 0
        || !HASH_PATTERN.test(observation.stdout_sha256)
        || !HASH_PATTERN.test(observation.stderr_sha256)
        || runIds.has(observation.run_id)
      ) throw new Error('Task implementation authority has an invalid closed run observation');
      runIds.add(observation.run_id);
    }
  }
  return receipt;
}

function assertStartBoundarySources({
  baselineSources,
  boundaryLabel,
  currentGlobalSources,
  manifestSnapshot,
  permittedAncestors,
  requireEveryAncestor,
  runtime,
}) {
  if (!isDeepStrictEqual(
    baselineSources.map(({ path: sourcePath }) => sourcePath),
    runtime.authorizedPaths,
  )) throw new Error(`${boundaryLabel} does not bind the full Plan source set`);
  if (!isDeepStrictEqual(
    currentGlobalSources.map(({ path: sourcePath }) => sourcePath),
    runtime.authorizedPaths,
  )) throw new Error(`${boundaryLabel} current source set is incomplete`);

  const parsedTasksById = new Map(runtime.parsedTasks.map((parsed) => [
    parsed.machine.artifact_id,
    parsed,
  ]));
  const ownerByPath = new Map();
  for (const parsed of runtime.parsedTasks) {
    for (const { path: sourcePath } of parsed.machine.task.authorized_writes) {
      if (ownerByPath.has(sourcePath)) {
        throw new Error('Task start boundary contains overlapping source authority');
      }
      ownerByPath.set(sourcePath, parsed.machine.artifact_id);
    }
  }
  const permittedById = new Map(permittedAncestors.map((ancestor) => [
    ancestor.task_id,
    ancestor,
  ]));
  if (permittedById.size !== permittedAncestors.length) {
    throw new Error(`${boundaryLabel} contains duplicate permitted ancestors`);
  }
  const validatedAncestors = new Set();
  const validateAncestor = (ancestorId) => {
    if (validatedAncestors.has(ancestorId)) return;
    const permitted = permittedById.get(ancestorId);
    const ancestorNode = manifestSnapshot.artifacts[ancestorId];
    const parsedAncestor = parsedTasksById.get(ancestorId);
    if (
      parsedAncestor === undefined
      || !['implemented', 'completed', 'verified', 'delivered'].includes(
        ancestorNode.status,
      )
    ) throw new Error(`${boundaryLabel} ancestor ${ancestorId} is not executed`);
    const ancestorPaths = parsedAncestor.machine.task.authorized_writes
      .map(({ path: sourcePath }) => sourcePath)
      .sort(compareIds);
    const ancestorAuthority = assertExecutionAuthority(
      ancestorNode.execution_authority,
      parsedAncestor.machine,
      ancestorNode.content_hash,
      runtime.workspaceAuthority,
      ancestorPaths,
    );
    const currentAncestorSources = sourceSubset(
      currentGlobalSources,
      ancestorPaths,
    );
    if (
      ancestorAuthority.recovery_kind !== 'none'
      || ancestorAuthority.implementation_cycle
        <= permitted.minimum_implementation_cycle
      || !Array.isArray(ancestorAuthority.implementation_observations)
      || ancestorAuthority.implementation_observations.length === 0
      || !isDeepStrictEqual(
        ancestorAuthority.authorized_sources_after,
        currentAncestorSources,
      )
    ) throw new Error(`${boundaryLabel} ancestor ${ancestorId} lacks fresh authority`);
    validatedAncestors.add(ancestorId);
  };

  if (requireEveryAncestor) {
    for (const { task_id: ancestorId } of permittedAncestors) {
      validateAncestor(ancestorId);
    }
  }

  const baselineByPath = new Map(baselineSources.map((observation) => [
    observation.path,
    observation,
  ]));
  for (const current of currentGlobalSources) {
    if (isDeepStrictEqual(current, baselineByPath.get(current.path))) continue;
    const ownerId = ownerByPath.get(current.path);
    if (!permittedById.has(ownerId)) {
      throw new Error(`${boundaryLabel} observed unauthorized source drift: ${current.path}`);
    }
    validateAncestor(ownerId);
  }
}

function assertNormalStartBoundary({
  manifestSnapshot,
  runtime,
  currentGlobalSources,
  taskId,
}) {
  assertStartBoundarySources({
    baselineSources: runtime.workspaceAuthority.authorized_sources_initial,
    boundaryLabel: 'Task start boundary',
    currentGlobalSources,
    manifestSnapshot,
    permittedAncestors: transitiveTaskAncestorIds(
      manifestSnapshot,
      taskId,
    ).map((ancestorId) => ({
      task_id: ancestorId,
      minimum_implementation_cycle: 0,
    })),
    requireEveryAncestor: true,
    runtime,
  });
}

function assertDependencyReplayStart({
  executionAuthority,
  manifestSnapshot,
  runtime,
  currentGlobalSources,
  taskId,
}) {
  const replay = executionAuthority.dependency_replay;
  const replaySuccessors = transitiveTaskSuccessorIds(
    manifestSnapshot,
    replay.source_task_id,
  );
  if (!replaySuccessors.includes(taskId)) {
    throw new Error('Task dependency replay source does not reach this Task');
  }
  const affectedTaskIds = new Set([
    replay.source_task_id,
    ...replaySuccessors,
  ]);
  const expectedAncestorIds = transitiveTaskAncestorIds(
    manifestSnapshot,
    taskId,
  ).filter((ancestorId) => affectedTaskIds.has(ancestorId));
  if (!isDeepStrictEqual(
    replay.ancestor_cycles.map(({ task_id: ancestorId }) => ancestorId),
    expectedAncestorIds,
  )) throw new Error('Task dependency replay ancestor set is stale or forged');

  const cascadeSources = [
    ...executionAuthority.rework_sources_before,
    ...executionAuthority.non_target_sources_before,
  ].sort((left, right) => compareIds(left.path, right.path));
  assertStartBoundarySources({
    baselineSources: cascadeSources,
    boundaryLabel: 'Task dependency replay',
    currentGlobalSources,
    manifestSnapshot,
    permittedAncestors: replay.ancestor_cycles.map((ancestor) => ({
      task_id: ancestor.task_id,
      minimum_implementation_cycle: ancestor.implementation_cycle,
    })),
    requireEveryAncestor: true,
    runtime,
  });
}

function parseExactRedObservation(stdout, expected) {
  const prefix = 'AI_SDLC_RED_OBSERVATION ';
  if (
    !stdout.startsWith(prefix)
    || !stdout.endsWith('\n')
    || stdout.slice(0, -1).includes('\n')
  ) {
    throw new Error('RED command did not emit one exact observation envelope');
  }
  const payload = stdout.slice(prefix.length, -1);
  const observed = parseStrictJson(payload, 'RED observation envelope');
  if (JSON.stringify(observed) !== payload || !isDeepStrictEqual(observed, expected)) {
    throw new Error('RED command emitted the wrong assertion, operator, or values');
  }
  return observed;
}

function assertAuthorizedWriteOutcomes(task, before, after) {
  const beforeByPath = new Map(before.map((entry) => [entry.path, entry]));
  const afterByPath = new Map(after.map((entry) => [entry.path, entry]));
  for (const write of task.authorized_writes) {
    const prior = beforeByPath.get(write.path);
    const current = afterByPath.get(write.path);
    const valid = write.operation === 'create'
      ? prior?.state === 'absent' && current?.state === 'present'
      : write.operation === 'delete'
        ? prior?.state === 'present' && current?.state === 'absent'
        : prior?.state === 'present'
          && current?.state === 'present'
          && prior.sha256 !== current.sha256;
    if (!valid) throw new Error(`Authorized ${write.operation} was not observed: ${write.path}`);
  }
}

function implementationRuns(taskId, task) {
  const runs = [];
  task.verifications.forEach((verification, index) => {
    runs.push({
      run_id: `VERIFY-${String(index + 1).padStart(6, '0')}`,
      task_id: taskId,
      run_kind: 'verification',
      run_index: index,
      command: verification.command,
      expected_exit_code: 0,
    });
  });
  task.completion_evidence.forEach((claim, index) => {
    runs.push({
      run_id: `COMPLETE-${String(index + 1).padStart(6, '0')}`,
      task_id: taskId,
      run_kind: 'completion-evidence',
      run_index: index,
      command: claim.command,
      expected_exit_code: 0,
    });
  });
  return runs;
}

export async function transitionTask(root, taskId, action, reason) {
  if (typeof root !== 'string' || root.length === 0) {
    throw new TypeError('Task transaction root must be a nonempty string');
  }
  if (!isArtifactId(taskId) || !/^TASK-[A-Z0-9]+-[0-9]{3}$/.test(taskId)) {
    throw new TypeError('Task transaction requires a complete Task artifact ID');
  }
  const transition = typeof action === 'string' && Object.hasOwn(TRANSITIONS, action)
    ? TRANSITIONS[action]
    : undefined;
  if (transition === undefined) {
    throw new Error(`Unsupported Task transition action: ${String(action)}`);
  }
  if (action === 'block') {
    if (typeof reason !== 'string' || reason.trim().length === 0) {
      throw new Error('Blocking a Task requires a nonempty reason');
    }
  } else if (reason !== undefined) {
    throw new Error(`${action} does not accept a Task block reason`);
  }

  return transactWithStableRegisteredArtifacts(root, async (transaction) => {
    const snapshot = transaction.manifestSnapshot;
    assertExactExecutionState(snapshot);
    const blockingDiagnostics = diagnoseManifest(snapshot).filter(
      ({ blocking }) => blocking === true,
    );
    if (blockingDiagnostics.length > 0) {
      throw new Error('Task transition requires a graph with no blocking diagnostics');
    }
    const task = snapshot.artifacts[taskId];
    if (task === undefined) throw new Error(`Unknown registered Task: ${taskId}`);
    if (task.artifact_type !== 'task') {
      throw new Error(`${taskId} is not a registered Task artifact`);
    }
    if (!transition.from.includes(task.status)) {
      throw new Error(`Task ${taskId} cannot ${action} from status ${task.status}`);
    }
    assertPlanDependency(snapshot, task);
    assertRouteAuthorizesTransition(
      snapshot,
      taskId,
      action,
      snapshotProfileMode(transaction),
    );
    await authorizeMaterializedTasks({
      manifestSnapshot: snapshot,
      projectId: transaction.projectId,
      registeredArtifacts: transaction.registeredArtifacts,
      taskArtifactIds: taskAuthorityArtifactIds(snapshot),
    });
    if (!taskDependenciesAreExecutable(snapshot, task)) {
      throw new Error(`Task ${taskId} does not satisfy executable dependency authority`);
    }
    const runtime = runtimeTaskContext({
      manifestSnapshot: snapshot,
      projectId: transaction.projectId,
      registeredArtifacts: transaction.registeredArtifacts,
      taskId,
    });
    await assertWorkspaceAuthorityCurrent(
      transaction.physicalRoot,
      runtime.workspaceAuthority,
    );
    let executionAuthority = task.execution_authority;
    if (action === 'start' && executionAuthority !== undefined) {
      assertExecutionAuthority(
        executionAuthority,
        runtime.target.machine,
        runtime.targetContentHash,
        runtime.workspaceAuthority,
        runtime.targetAuthorizedPaths,
      );
      if (
        executionAuthority.recovery_kind !== 'dependency-replay'
        || executionAuthority.implementation_cycle === 0
        || executionAuthority.authorized_sources_after !== null
        || !Array.isArray(executionAuthority.rework_sources_before)
        || executionAuthority.implementation_observations !== null
      ) throw new Error('Ready Task execution authority is not a dependency replay');
      const globalSourcesBefore = await observeAuthorizedWorkspacePaths(
        transaction.physicalRoot,
        runtime.authorizedPaths,
      );
      assertDependencyReplayStart({
        executionAuthority,
        manifestSnapshot: snapshot,
        runtime,
        currentGlobalSources: globalSourcesBefore,
        taskId,
      });
      const targetPathSet = new Set(runtime.targetAuthorizedPaths);
      executionAuthority = {
        ...executionAuthority,
        rework_sources_before: structuredClone(
          globalSourcesBefore.filter(
            ({ path: sourcePath }) => targetPathSet.has(sourcePath),
          ),
        ),
        non_target_sources_before: structuredClone(
          globalSourcesBefore.filter(
            ({ path: sourcePath }) => !targetPathSet.has(sourcePath),
          ),
        ),
      };
    } else if (action === 'start') {
      const globalSourcesBefore = await observeAuthorizedWorkspacePaths(
        transaction.physicalRoot,
        runtime.authorizedPaths,
      );
      assertNormalStartBoundary({
        manifestSnapshot: snapshot,
        runtime,
        currentGlobalSources: globalSourcesBefore,
        taskId,
      });
      const targetPathSet = new Set(runtime.targetAuthorizedPaths);
      const authorizedBefore = globalSourcesBefore.filter(
        ({ path: sourcePath }) => targetPathSet.has(sourcePath),
      );
      const nonTargetSourcesBefore = globalSourcesBefore.filter(
        ({ path: sourcePath }) => !targetPathSet.has(sourcePath),
      );
      const [redObservation] = await observeRuntimeCommands({
        physicalRoot: transaction.physicalRoot,
        runs: [{
          run_id: 'RED-000001',
          task_id: taskId,
          run_kind: 'red',
          run_index: 0,
          command: runtime.target.machine.task.red.command,
          expected_exit_code: runtime.target.machine.task.red.expected_failing_observation.expected_exit_code,
        }],
      });
      await assertWorkspaceAuthorityCurrent(
        transaction.physicalRoot,
        runtime.workspaceAuthority,
      );
      const globalSourcesAfter = await observeAuthorizedWorkspacePaths(
        transaction.physicalRoot,
        runtime.authorizedPaths,
      );
      if (!isDeepStrictEqual(globalSourcesAfter, globalSourcesBefore)) {
        throw new Error('RED command changed a Plan-authorized source file');
      }
      const exactRed = parseExactRedObservation(
        redObservation.stdout_utf8,
        runtime.target.machine.task.red.expected_failing_observation,
      );
      executionAuthority = {
        authority_version: 'ai-sdlc/task-execution-authority/1',
        task_content_hash: runtime.targetContentHash,
        workspace_authority: structuredClone(runtime.workspaceAuthority),
        implementation_cycle: 0,
        recovery_kind: 'none',
        dependency_replay: null,
        authorized_sources_before: structuredClone(authorizedBefore),
        authorized_sources_after: null,
        non_target_sources_before: structuredClone(nonTargetSourcesBefore),
        rework_sources_before: null,
        red_observation: {
          observation: structuredClone(exactRed),
          exit_code: redObservation.exit_code,
          stdout_sha256: redObservation.stdout_sha256,
          stderr_sha256: redObservation.stderr_sha256,
        },
        implementation_observations: null,
      };
    } else if (action !== 'block' || executionAuthority !== undefined) {
      assertExecutionAuthority(
        executionAuthority,
        runtime.target.machine,
        runtime.targetContentHash,
        runtime.workspaceAuthority,
        runtime.targetAuthorizedPaths,
      );
    }
    let currentReviewedSources;
    if (['complete', 'rework'].includes(action)) {
      currentReviewedSources = await observeAuthorizedWorkspacePaths(
        transaction.physicalRoot,
        runtime.targetAuthorizedPaths,
      );
    }
    if (action === 'implement') {
      const nonTargetSources = runtime.nonTargetAuthorizedPaths.length === 0
        ? []
        : await observeAuthorizedWorkspacePaths(
          transaction.physicalRoot,
          runtime.nonTargetAuthorizedPaths,
        );
      if (!isDeepStrictEqual(
        nonTargetSources,
        executionAuthority.non_target_sources_before,
      )) throw new Error('Task changed another Task authorized source');
      const authorizedAfter = await observeAuthorizedWorkspacePaths(
        transaction.physicalRoot,
        runtime.targetAuthorizedPaths,
      );
      assertAuthorizedWriteOutcomes(
        runtime.target.machine.task,
        executionAuthority.authorized_sources_before,
        authorizedAfter,
      );
      if (
        executionAuthority.recovery_kind === 'review-rework'
        &&
        Array.isArray(executionAuthority.rework_sources_before)
        && isDeepStrictEqual(
          executionAuthority.rework_sources_before,
          authorizedAfter,
        )
      ) throw new Error('Rework did not change any authorized source');
      const observations = await observeRuntimeCommands({
        physicalRoot: transaction.physicalRoot,
        runs: implementationRuns(taskId, runtime.target.machine.task),
      });
      await assertWorkspaceAuthorityCurrent(
        transaction.physicalRoot,
        runtime.workspaceAuthority,
      );
      const afterCommands = await observeAuthorizedWorkspacePaths(
        transaction.physicalRoot,
        runtime.targetAuthorizedPaths,
      );
      if (!isDeepStrictEqual(afterCommands, authorizedAfter)) {
        throw new Error('Verification commands changed an authorized source file');
      }
      const nonTargetSourcesAfter = runtime.nonTargetAuthorizedPaths.length === 0
        ? []
        : await observeAuthorizedWorkspacePaths(
          transaction.physicalRoot,
          runtime.nonTargetAuthorizedPaths,
        );
      if (!isDeepStrictEqual(nonTargetSourcesAfter, nonTargetSources)) {
        throw new Error('Verification commands changed another Task authorized source');
      }
      executionAuthority = {
        ...executionAuthority,
        implementation_cycle: executionAuthority.implementation_cycle + 1,
        recovery_kind: 'none',
        dependency_replay: null,
        authorized_sources_after: structuredClone(afterCommands),
        rework_sources_before: null,
        implementation_observations: observations.map(({
          stdout_utf8,
          stderr_utf8,
          ...safeObservation
        }) => structuredClone(safeObservation)),
      };
    }
    if (
      ['complete', 'rework'].includes(action)
      && (!Array.isArray(executionAuthority.implementation_observations)
        || executionAuthority.implementation_observations.length === 0)
    ) throw new Error('Task lacks runtime implementation observations');
    let invalidatedSuccessorTaskIds = [];
    let supersededReportIds = [];
    if (action === 'complete') {
      const acceptedReport = assertAcceptedReportForTask({
        manifestSnapshot: snapshot,
        projectId: transaction.projectId,
        registeredArtifacts: transaction.registeredArtifacts,
        taskId,
      });
      assertReportBindsReviewedSources(
        acceptedReport,
        runtime.target.machine,
        currentReviewedSources,
      );
    }
    if (action === 'rework') {
      const changesRequired = changesRequiredReportsForTask({
        manifestSnapshot: snapshot,
        projectId: transaction.projectId,
        registeredArtifacts: transaction.registeredArtifacts,
        taskId,
      });
      const successorTaskIds = transitiveTaskSuccessorIds(snapshot, taskId);
      const successorReports = currentReportIdsForTasks({
        manifestSnapshot: snapshot,
        projectId: transaction.projectId,
        registeredArtifacts: transaction.registeredArtifacts,
        taskIds: successorTaskIds,
      });
      supersededReportIds = [...new Set([
        ...changesRequired.report_ids,
        ...successorReports.map(({ report_id: reportId }) => reportId),
      ])].sort(compareIds);
      assertReportBindsReviewedSources(
        changesRequired.machine,
        runtime.target.machine,
        currentReviewedSources,
      );
      const currentGlobalSources = await observeAuthorizedWorkspacePaths(
        transaction.physicalRoot,
        runtime.authorizedPaths,
      );
      const parsedTasksById = new Map(runtime.parsedTasks.map((parsed) => [
        parsed.machine.artifact_id,
        parsed,
      ]));
      const replayAffectedTaskIds = new Set([taskId, ...successorTaskIds]);
      for (const successorId of successorTaskIds) {
        const successorNode = snapshot.artifacts[successorId];
        if (
          successorNode.status === 'ready'
          && successorNode.execution_authority === undefined
        ) continue;
        if (![
          'ready', 'in-progress', 'implemented', 'completed', 'verified', 'delivered',
        ].includes(successorNode.status)) {
          throw new Error(`Task successor ${successorId} cannot enter recoverable rework`);
        }
        const parsedSuccessor = parsedTasksById.get(successorId);
        if (parsedSuccessor === undefined) {
          throw new Error(`Missing runtime Machine Task successor: ${successorId}`);
        }
        const successorPaths = parsedSuccessor.machine.task.authorized_writes
          .map(({ path: sourcePath }) => sourcePath)
          .sort(compareIds);
        const successorAuthority = assertExecutionAuthority(
          successorNode.execution_authority,
          parsedSuccessor.machine,
          successorNode.content_hash,
          runtime.workspaceAuthority,
          successorPaths,
        );
        const successorSources = sourceSubset(
          currentGlobalSources,
          successorPaths,
        );
        if (
          ['implemented', 'completed', 'verified', 'delivered'].includes(
            successorNode.status,
          )
          && (
            !Array.isArray(successorAuthority.implementation_observations)
            || successorAuthority.implementation_observations.length === 0
            || !isDeepStrictEqual(
              successorAuthority.authorized_sources_after,
              successorSources,
            )
          )
        ) throw new Error(`Task successor ${successorId} source authority is stale`);
        for (const report of successorReports) {
          if (report.task_id === successorId) {
            assertReportBindsReviewedSources(
              report.machine,
              parsedSuccessor.machine,
              successorSources,
            );
          }
        }
        const successorPathSet = new Set(successorPaths);
        const ancestorCycles = transitiveTaskAncestorIds(snapshot, successorId)
          .filter((ancestorId) => replayAffectedTaskIds.has(ancestorId))
          .map((ancestorId) => {
            const ancestorCycle = snapshot.artifacts[ancestorId]
              .execution_authority?.implementation_cycle;
            if (!Number.isSafeInteger(ancestorCycle) || ancestorCycle < 0) {
              throw new Error(`Task replay ancestor ${ancestorId} lacks a current cycle`);
            }
            return {
              task_id: ancestorId,
              implementation_cycle: ancestorCycle,
            };
          });
        if (ancestorCycles.length === 0) {
          throw new Error(`Task successor ${successorId} lacks replay ancestors`);
        }
        transaction.manifest.artifacts[successorId].status = 'ready';
        transaction.manifest.artifacts[successorId].execution_authority = {
          ...structuredClone(successorAuthority),
          recovery_kind: 'dependency-replay',
          dependency_replay: {
            source_task_id: taskId,
            ancestor_cycles: ancestorCycles,
          },
          authorized_sources_after: null,
          non_target_sources_before: structuredClone(
            currentGlobalSources.filter(
              ({ path: sourcePath }) => !successorPathSet.has(sourcePath),
            ),
          ),
          rework_sources_before: structuredClone(successorSources),
          implementation_observations: null,
        };
        invalidatedSuccessorTaskIds.push(successorId);
      }
      executionAuthority = {
        ...executionAuthority,
        recovery_kind: 'review-rework',
        dependency_replay: null,
        authorized_sources_after: null,
        non_target_sources_before: runtime.nonTargetAuthorizedPaths.length === 0
          ? []
          : structuredClone(await observeAuthorizedWorkspacePaths(
            transaction.physicalRoot,
            runtime.nonTargetAuthorizedPaths,
          )),
        rework_sources_before: structuredClone(
          await observeAuthorizedWorkspacePaths(
            transaction.physicalRoot,
            runtime.targetAuthorizedPaths,
          ),
        ),
        implementation_observations: null,
      };
    }
    const precommitAuthorizedSources = await observeAuthorizedWorkspacePaths(
      transaction.physicalRoot,
      runtime.authorizedPaths,
    );
    transaction.addPrecommitCheck(async () => {
      await assertWorkspaceAuthorityCurrent(
        transaction.physicalRoot,
        runtime.workspaceAuthority,
      );
      const currentSources = await observeAuthorizedWorkspacePaths(
        transaction.physicalRoot,
        runtime.authorizedPaths,
      );
      if (!isDeepStrictEqual(currentSources, precommitAuthorizedSources)) {
        throw new Error('Authorized workspace sources changed before Task commit');
      }
    });
    const mutableTask = transaction.manifest.artifacts[taskId];
    const previousStatus = mutableTask.status;
    mutableTask.status = transition.to;
    if (executionAuthority !== undefined) {
      mutableTask.execution_authority = executionAuthority;
    }
    if (action === 'block') mutableTask.blocked_reason = reason;
    for (const reportId of supersededReportIds) {
      transaction.manifest.artifacts[reportId].status = 'superseded';
    }
    transaction.manifest.execution_state = exactExecutionState(
      transaction.manifest,
    );
    transaction.manifest.workflow_state = workflowForTasks(
      transaction.manifest,
    );

    return {
      ok: true,
      task_id: taskId,
      action,
      previous_status: previousStatus,
      status: transition.to,
      workflow_state: transaction.manifest.workflow_state,
      execution_state: structuredClone(transaction.manifest.execution_state),
      ...(supersededReportIds.length === 0
        ? {}
        : { superseded_report_ids: supersededReportIds }),
      ...(invalidatedSuccessorTaskIds.length === 0
        ? {}
        : {
          invalidated_successor_task_ids: invalidatedSuccessorTaskIds
            .sort(compareIds),
        }),
      ...(action === 'implement'
        ? {
          review_authority: {
            task_id: taskId,
            execution_authority_sha256: taskExecutionAuthorityHash(executionAuthority),
          },
        }
        : {}),
      ...(action === 'block' ? { blocked_reason: reason } : {}),
    };
  });
}
