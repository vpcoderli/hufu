import { isDeepStrictEqual } from 'node:util';

import {
  parseMaterializedTaskArtifact,
  renderMaterializedTaskArtifact,
} from './plan-materialization.mjs';
import { authorizeCurrentExecutionPlan } from './plan-authority.mjs';

const RELATION_FIELDS = Object.freeze([
  'depends_on', 'satisfies', 'verified_by', 'implemented_by', 'supersedes',
]);
const AUTHORITY_STATUSES = Object.freeze([
  'ready', 'in-progress', 'implemented', 'completed', 'verified', 'delivered',
]);

function compareArtifactIds(left, right) {
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

export function taskAuthorityArtifactIds(manifestSnapshot) {
  return Object.values(manifestSnapshot.artifacts)
    .filter((artifact) => (
      artifact.artifact_type === 'task'
      && AUTHORITY_STATUSES.includes(artifact.status)
    ))
    .map(({ artifact_id: artifactId }) => artifactId)
    .sort(compareArtifactIds);
}

function bytesEqual(left, right) {
  return (
    left.byteLength === right.byteLength
    && Buffer.from(left).equals(Buffer.from(right))
  );
}

export async function authorizeMaterializedTasks({
  manifestSnapshot,
  projectId,
  registeredArtifacts,
  taskArtifactIds,
}) {
  if (
    !Array.isArray(taskArtifactIds)
    || taskArtifactIds.length === 0
    || taskArtifactIds.some((artifactId) => typeof artifactId !== 'string')
    || new Set(taskArtifactIds).size !== taskArtifactIds.length
  ) {
    throw new TypeError('Task authority requires a nonempty unique Task artifact ID array');
  }
  const artifactsById = new Map(registeredArtifacts.map((artifact) => [
    artifact.artifactId,
    artifact,
  ]));
  const planCache = new Map();
  const authorized = [];

  for (const taskArtifactId of taskArtifactIds) {
    const artifact = artifactsById.get(taskArtifactId);
    const node = artifact?.nodeSnapshot;
    if (artifact === undefined || node?.artifact_type !== 'task') {
      throw new Error(`${taskArtifactId} is not a registered Task artifact`);
    }
    const parsedTask = parseMaterializedTaskArtifact({
      sourceBytes: artifact.sourceBytes,
      manifestNodeSnapshot: node,
      manifestProjectId: projectId,
    });
    const planId = parsedTask.machine.execution_plan_id;
    let parsedPlan = planCache.get(planId);
    if (parsedPlan === undefined) {
      parsedPlan = await authorizeCurrentExecutionPlan({
        manifestSnapshot,
        projectId,
        registeredArtifacts,
        planId,
      });
      planCache.set(planId, parsedPlan);
    }

    const matchingTasks = parsedPlan.machine.tasks.filter(
      ({ artifact_id: artifactId }) => artifactId === taskArtifactId,
    );
    if (matchingTasks.length !== 1) {
      throw new Error(`${taskArtifactId} is not an exact member of its Machine Plan`);
    }
    const taskArtifactIdByLocalId = new Map(
      parsedPlan.machine.tasks.map((task) => [task.task_id, task.artifact_id]),
    );
    const rendered = renderMaterializedTaskArtifact({
      projectId,
      planId,
      planContentHash: parsedPlan.artifact_content_hash,
      task: matchingTasks[0],
      taskArtifactIdByLocalId,
    });
    if (!bytesEqual(artifact.sourceBytes, rendered.sourceBytes)) {
      throw new Error(`${taskArtifactId} source is not the deterministic Machine Plan materialization`);
    }
    if (
      node.content_hash !== rendered.contentHash
      || node.path !== rendered.relativePath
    ) {
      throw new Error(`${taskArtifactId} registration is not bound to its materialized source`);
    }
    for (const relation of RELATION_FIELDS) {
      if (!isDeepStrictEqual(node[relation], rendered.attributes[relation])) {
        throw new Error(`${taskArtifactId} ${relation} is not bound to its Machine Plan`);
      }
    }
    authorized.push(taskArtifactId);
  }

  return Object.freeze([...authorized]);
}
