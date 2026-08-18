import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

import { parseFrontmatter } from './frontmatter.mjs';
import {
  transactWithStableRegisteredArtifacts,
} from './manifest.mjs';
import { authorizeCurrentExecutionPlan } from './plan-authority.mjs';
import {
  assertWorkspaceAuthority,
  assertWorkspaceAuthorityCurrent,
  createWorkspaceAuthority,
  observeAuthorizedWorkspacePaths,
} from './workspace-authority.mjs';

const FRONTMATTER_KEYS = Object.freeze([
  'schema_version', 'artifact_id', 'artifact_type', 'project_id', 'status',
  'depends_on', 'satisfies', 'verified_by', 'implemented_by', 'supersedes',
]);
const TASK_MACHINE_KEYS = Object.freeze([
  'schema_version', 'artifact_type', 'artifact_id', 'execution_plan_id',
  'execution_plan_content_hash', 'task',
]);
const SAFE_REPAIR_STATUSES = new Set(['ready', 'stale', 'superseded']);
const ACTIVE_STATUSES = new Set(['in-progress', 'implemented']);
const COMPLETED_STATUSES = new Set(['completed', 'verified', 'delivered']);

function deepFreeze(value, seen = new Set()) {
  if (value === null || typeof value !== 'object' || seen.has(value)) return value;
  seen.add(value);
  for (const key of Reflect.ownKeys(value)) deepFreeze(value[key], seen);
  return Object.freeze(value);
}

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function exactKeys(value, expected, label) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError(`${label} must be an object`);
  }
  const keys = Object.keys(value);
  if (
    keys.length !== expected.length
    || keys.some((key) => !expected.includes(key))
  ) throw new Error(`${label} has an invalid closed shape`);
}

function uniqueArtifactIds(refs) {
  const result = [];
  const seen = new Set();
  for (const { artifact_id: artifactId } of refs) {
    if (!seen.has(artifactId)) {
      seen.add(artifactId);
      result.push(artifactId);
    }
  }
  return result;
}

function renderFrontmatter(attributes) {
  return [
    '---',
    `schema_version: ${JSON.stringify(attributes.schema_version)}`,
    `artifact_id: ${attributes.artifact_id}`,
    `artifact_type: ${attributes.artifact_type}`,
    `project_id: ${attributes.project_id}`,
    `status: ${attributes.status}`,
    `depends_on: ${JSON.stringify(attributes.depends_on)}`,
    `satisfies: ${JSON.stringify(attributes.satisfies)}`,
    `verified_by: ${JSON.stringify(attributes.verified_by)}`,
    `implemented_by: ${JSON.stringify(attributes.implemented_by)}`,
    `supersedes: ${JSON.stringify(attributes.supersedes)}`,
    '---',
  ].join('\n');
}

export function renderMaterializedTaskArtifact({
  projectId,
  planId,
  planContentHash,
  task,
  taskArtifactIdByLocalId,
}) {
  if (!(taskArtifactIdByLocalId instanceof Map)) {
    throw new TypeError('Task identity map is required');
  }
  const predecessorIds = task.dependency_ids.map((taskId) => {
    const artifactId = taskArtifactIdByLocalId.get(taskId);
    if (artifactId === undefined) throw new Error(`Dangling predecessor Task: ${taskId}`);
    return artifactId;
  });
  const relations = {
    depends_on: [
      planId,
      ...task.upstream_bindings.map(({ artifact_id }) => artifact_id),
      ...predecessorIds,
    ],
    satisfies: uniqueArtifactIds(task.requirement_refs),
    verified_by: uniqueArtifactIds(task.test_refs),
    implemented_by: [],
    supersedes: [],
  };
  const attributes = {
    schema_version: '1.0',
    artifact_id: task.artifact_id,
    artifact_type: 'task',
    project_id: projectId,
    status: 'ready',
    ...relations,
  };
  const machine = {
    schema_version: '1.0',
    artifact_type: 'task',
    artifact_id: task.artifact_id,
    execution_plan_id: planId,
    execution_plan_content_hash: planContentHash,
    task,
  };
  const source = `${renderFrontmatter(attributes)}\n# Materialized Task\n\n## Machine Task\n\`\`\`json\n${JSON.stringify(machine, null, 2)}\n\`\`\`\n`;
  const sourceBytes = new TextEncoder().encode(source);
  const contentHash = sha256(sourceBytes);
  const frozenBytes = new Uint8Array(sourceBytes);
  const result = {
    attributes: deepFreeze(structuredClone(attributes)),
    contentHash,
    machine: deepFreeze(structuredClone(machine)),
    relativePath: `.ai-sdlc/artifacts/${task.artifact_id}-${contentHash.slice('sha256:'.length)}.md`,
    get sourceBytes() {
      return new Uint8Array(frozenBytes);
    },
  };
  return Object.freeze(result);
}

function decodeTaskSource(bytes, node, projectId) {
  let source;
  try {
    source = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new Error(`${node.artifact_id} Task source is not valid UTF-8`);
  }
  const { attributes, body } = parseFrontmatter(source);
  exactKeys(attributes, FRONTMATTER_KEYS, `${node.artifact_id} Task frontmatter`);
  for (const [field, expected] of [
    ['schema_version', '1.0'],
    ['artifact_id', node.artifact_id],
    ['artifact_type', 'task'],
    ['project_id', projectId],
  ]) {
    if (attributes[field] !== expected) {
      throw new Error(`${node.artifact_id} Task frontmatter ${field} is invalid`);
    }
  }
  const prefix = '# Materialized Task\n\n## Machine Task\n```json\n';
  const suffix = '\n```\n';
  if (!body.startsWith(prefix) || !body.endsWith(suffix)) {
    throw new Error(`${node.artifact_id} Task source has an invalid Machine Task block`);
  }
  const payload = body.slice(prefix.length, -suffix.length);
  let machine;
  try {
    machine = JSON.parse(payload);
  } catch {
    throw new Error(`${node.artifact_id} Machine Task JSON is invalid`);
  }
  if (JSON.stringify(machine, null, 2) !== payload) {
    throw new Error(`${node.artifact_id} Machine Task JSON is not the deterministic closed encoding`);
  }
  exactKeys(machine, TASK_MACHINE_KEYS, `${node.artifact_id} Machine Task`);
  if (
    machine.schema_version !== '1.0'
    || machine.artifact_type !== 'task'
    || machine.artifact_id !== node.artifact_id
    || machine.task?.artifact_id !== node.artifact_id
  ) throw new Error(`${node.artifact_id} Machine Task identity is invalid`);
  return { attributes, machine };
}

export function parseMaterializedTaskArtifact({
  sourceBytes,
  manifestNodeSnapshot,
  manifestProjectId,
}) {
  if (!(sourceBytes instanceof Uint8Array)) {
    throw new TypeError('Materialized Task sourceBytes must be a Uint8Array');
  }
  return deepFreeze(decodeTaskSource(
    new Uint8Array(sourceBytes),
    manifestNodeSnapshot,
    manifestProjectId,
  ));
}

function sortedTaskState(manifest, statuses) {
  return Object.values(manifest.artifacts)
    .filter((node) => node.artifact_type === 'task' && statuses.has(node.status))
    .map(({ artifact_id }) => artifact_id)
    .sort((left, right) => left.localeCompare(right));
}

function equalArrays(left, right) {
  return left.length === right.length
    && left.every((value, index) => value === right[index]);
}

function assertExecutionStateExact(manifest) {
  const active = sortedTaskState(manifest, ACTIVE_STATUSES);
  const completed = sortedTaskState(manifest, COMPLETED_STATUSES);
  const declaredActive = [...manifest.execution_state.active_tasks]
    .sort((left, right) => left.localeCompare(right));
  const declaredCompleted = [...manifest.execution_state.completed_tasks]
    .sort((left, right) => left.localeCompare(right));
  if (
    new Set(declaredActive).size !== declaredActive.length
    || new Set(declaredCompleted).size !== declaredCompleted.length
    || declaredActive.some((id) => declaredCompleted.includes(id))
    || !equalArrays(active, declaredActive)
    || !equalArrays(completed, declaredCompleted)
  ) throw new Error('Manifest execution_state is not an exact Task status projection');
}

function registeredById(registeredArtifacts) {
  return new Map(registeredArtifacts.map((artifact) => [
    artifact.artifactId,
    artifact,
  ]));
}

function collectExistingPlanTasks(
  manifestSnapshot,
  artifactsById,
  planId,
  candidateArtifactIds,
) {
  const byArtifactId = new Map();
  const byLocalId = new Map();
  for (const node of Object.values(manifestSnapshot.artifacts)) {
    if (node.artifact_type !== 'task') continue;
    const candidateCollision = candidateArtifactIds.has(node.artifact_id);
    const declaresPlanDependency = node.depends_on.includes(planId);
    if (!candidateCollision && !declaresPlanDependency) continue;
    const artifact = artifactsById.get(node.artifact_id);
    const parsed = decodeTaskSource(artifact.sourceBytes, node, manifestSnapshot.project_id);
    if (parsed.machine.execution_plan_id !== planId) {
      if (candidateCollision) {
        throw new Error(`Task artifact_id is already registered by another Plan: ${node.artifact_id}`);
      }
      throw new Error(`${node.artifact_id} declares a conflicting Plan dependency`);
    }
    if (node.depends_on[0] !== planId) {
      throw new Error(`${node.artifact_id} does not have its source Plan as the first dependency`);
    }
    const localId = parsed.machine.task?.task_id;
    if (typeof localId !== 'string') throw new Error(`${node.artifact_id} lacks a local task_id`);
    if (byArtifactId.has(node.artifact_id) || byLocalId.has(localId)) {
      throw new Error('Existing Plan-to-Task mapping is not one-to-one');
    }
    const value = { artifactId: node.artifact_id, localId, node, parsed };
    byArtifactId.set(node.artifact_id, value);
    byLocalId.set(localId, value);
  }
  return { byArtifactId, byLocalId };
}

function assertStableIdentityMapping(tasks, existing) {
  for (const task of tasks) {
    const priorByArtifact = existing.byArtifactId.get(task.artifact_id);
    const priorByLocal = existing.byLocalId.get(task.task_id);
    if (
      (priorByArtifact !== undefined && priorByArtifact.localId !== task.task_id)
      || (priorByLocal !== undefined && priorByLocal.artifactId !== task.artifact_id)
    ) throw new Error('Plan repair cannot rebind Task artifact_id or task_id');
  }
}

function assertNoUnsafeExistingTask(existing) {
  if (!SAFE_REPAIR_STATUSES.has(existing.node.status)) {
    throw new Error(`Active or completed Task cannot be replaced: ${existing.artifactId}`);
  }
}

async function workspaceAuthorityForMaterialization({
  authorizedPaths,
  existing,
  physicalRoot,
  planContentHash,
  tasks,
}) {
  const readyPriors = tasks
    .map((task) => existing.byArtifactId.get(task.artifact_id))
    .filter((prior) => prior?.node.status === 'ready');
  const boundPriors = tasks
    .map((task) => existing.byArtifactId.get(task.artifact_id))
    .filter((prior) => (
      prior?.parsed.machine.execution_plan_content_hash === planContentHash
    ));
  if (readyPriors.some((prior) => (
    prior.parsed.machine.execution_plan_content_hash !== planContentHash
  ))) {
    throw new Error('Plan materialization cannot replace a ready Task from another Plan revision');
  }
  if (boundPriors.length === 0) {
    return createWorkspaceAuthority({
      root: physicalRoot,
      authorizedPaths,
    });
  }
  if (
    boundPriors.length !== tasks.length
    || boundPriors.some((prior) => prior.node.execution_authority !== undefined)
  ) {
    throw new Error('Plan materialization cannot replace an existing Task lifecycle authority');
  }
  let workspaceAuthority;
  for (const prior of boundPriors) {
    const authority = prior.node.workspace_authority;
    assertWorkspaceAuthority(authority, authorizedPaths);
    if (workspaceAuthority === undefined) workspaceAuthority = authority;
    if (!isDeepStrictEqual(authority, workspaceAuthority)) {
      throw new Error('Ready Tasks do not share one materialized source baseline');
    }
  }
  await assertWorkspaceAuthorityCurrent(physicalRoot, workspaceAuthority);
  const currentSources = await observeAuthorizedWorkspacePaths(
    physicalRoot,
    authorizedPaths,
  );
  if (!isDeepStrictEqual(
    currentSources,
    workspaceAuthority.authorized_sources_initial,
  )) throw new Error('Plan materialization cannot rebase its materialized source baseline');
  return workspaceAuthority;
}

export async function materializePlan(root, planId) {
  if (typeof root !== 'string' || root.length === 0) {
    throw new TypeError('Plan materialization root must be a nonempty string');
  }
  if (typeof planId !== 'string' || !/^PLAN-[A-Z]{3}-[0-9]{3}$/.test(planId)) {
    throw new TypeError('Plan materialization requires a complete Plan artifact ID');
  }
  return transactWithStableRegisteredArtifacts(root, async (transaction) => {
    const artifactsById = registeredById(transaction.registeredArtifacts);
    const planArtifact = artifactsById.get(planId);
    if (planArtifact === undefined) throw new Error(`Unknown registered Plan: ${planId}`);
    const planNode = planArtifact.nodeSnapshot;
    if (planNode.artifact_type !== 'execution-plan' || planNode.status !== 'ready') {
      throw new Error('Plan materialization requires a current registered ready Plan');
    }
    assertExecutionStateExact(transaction.manifestSnapshot);
    const parsedPlan = await authorizeCurrentExecutionPlan({
      manifestSnapshot: transaction.manifestSnapshot,
      projectId: transaction.projectId,
      registeredArtifacts: transaction.registeredArtifacts,
      planId,
    });
    const tasks = parsedPlan.machine.tasks;
    const authorizedPaths = tasks.flatMap((task) => (
      task.authorized_writes.map(({ path: sourcePath }) => sourcePath)
    ));
    const taskArtifactIdByLocalId = new Map(tasks.map((task) => [
      task.task_id,
      task.artifact_id,
    ]));
    const candidateArtifactIds = new Set(tasks.map(({ artifact_id }) => artifact_id));
    for (const artifactId of candidateArtifactIds) {
      const registeredNode = transaction.manifestSnapshot.artifacts[artifactId];
      if (registeredNode !== undefined && registeredNode.artifact_type !== 'task') {
        throw new Error(`Task artifact_id is already registered by another artifact: ${artifactId}`);
      }
    }
    const existing = collectExistingPlanTasks(
      transaction.manifestSnapshot,
      artifactsById,
      planId,
      candidateArtifactIds,
    );
    assertStableIdentityMapping(tasks, existing);
    const workspaceAuthority = await workspaceAuthorityForMaterialization({
      authorizedPaths,
      existing,
      physicalRoot: transaction.physicalRoot,
      planContentHash: parsedPlan.artifact_content_hash,
      tasks,
    });
    transaction.addPrecommitCheck(async () => {
      await assertWorkspaceAuthorityCurrent(
        transaction.physicalRoot,
        workspaceAuthority,
      );
      const currentSources = await observeAuthorizedWorkspacePaths(
        transaction.physicalRoot,
        workspaceAuthority.authorized_paths,
      );
      if (!isDeepStrictEqual(
        currentSources,
        workspaceAuthority.authorized_sources_initial,
      )) {
        throw new Error('Plan workspace sources changed before materialization commit');
      }
    });

    const renderedTasks = [];
    for (const task of tasks) {
      const prior = existing.byArtifactId.get(task.artifact_id);
      if (prior !== undefined) assertNoUnsafeExistingTask(prior);
      const rendered = renderMaterializedTaskArtifact({
        projectId: transaction.projectId,
        planId,
        planContentHash: parsedPlan.artifact_content_hash,
        task,
        taskArtifactIdByLocalId,
      });
      for (const [registeredId, registeredNode] of Object.entries(
        transaction.manifestSnapshot.artifacts,
      )) {
        if (
          registeredId !== task.artifact_id
          && registeredNode.path === rendered.relativePath
        ) throw new Error(`Task path is already registered by ${registeredId}`);
      }
      const staged = await transaction.stageArtifactSource({
        relativePath: rendered.relativePath,
        sourceBytes: rendered.sourceBytes,
      });
      if (staged.contentHash !== rendered.contentHash) {
        throw new Error(`Staged Task source hash mismatch: ${task.artifact_id}`);
      }
      renderedTasks.push({ rendered, task });
    }

    const supersededIds = [];
    for (const prior of existing.byArtifactId.values()) {
      if (candidateArtifactIds.has(prior.artifactId)) continue;
      assertNoUnsafeExistingTask(prior);
      transaction.manifest.artifacts[prior.artifactId].status = 'superseded';
      supersededIds.push(prior.artifactId);
    }
    supersededIds.sort((left, right) => left.localeCompare(right));

    for (const { rendered, task } of renderedTasks) {
      transaction.manifest.artifacts[task.artifact_id] = {
        artifact_id: task.artifact_id,
        artifact_type: 'task',
        status: 'ready',
        path: rendered.relativePath,
        content_hash: rendered.contentHash,
        depends_on: rendered.attributes.depends_on,
        satisfies: rendered.attributes.satisfies,
        verified_by: rendered.attributes.verified_by,
        implemented_by: [],
        supersedes: [],
        workspace_authority: structuredClone(workspaceAuthority),
      };
    }
    transaction.manifest.workflow_state = 'PLAN_READY';
    transaction.manifest.execution_state.active_tasks = sortedTaskState(
      transaction.manifest,
      ACTIVE_STATUSES,
    );
    transaction.manifest.execution_state.completed_tasks = sortedTaskState(
      transaction.manifest,
      COMPLETED_STATUSES,
    );
    assertExecutionStateExact(transaction.manifest);

    return {
      ok: true,
      plan_id: planId,
      plan_content_hash: parsedPlan.artifact_content_hash,
      workflow_state: 'PLAN_READY',
      task_artifact_ids: tasks.map(({ artifact_id }) => artifact_id),
      superseded_task_artifact_ids: supersededIds,
    };
  });
}
