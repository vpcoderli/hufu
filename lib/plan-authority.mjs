import {
  getRegisteredArtifactMachine,
  projectRegisteredArtifact,
} from './artifact-catalog.mjs';
import {
  selectAuthoringUpstreamArtifactIds,
} from './authoring-phase-policy.mjs';
import { issueExecutableAuthority } from './executable-authority.mjs';
import { parseExecutionPlanArtifact } from './execution-plan.mjs';

function artifactsById(registeredArtifacts) {
  return new Map(registeredArtifacts.map((artifact) => [
    artifact.artifactId,
    artifact,
  ]));
}

export async function authorizeCurrentExecutionPlan({
  manifestSnapshot,
  projectId,
  registeredArtifacts,
  planId,
}) {
  const registeredById = artifactsById(registeredArtifacts);
  const planArtifact = registeredById.get(planId);
  if (planArtifact === undefined) {
    throw new Error(`Unknown registered Plan: ${planId}`);
  }
  const planNode = planArtifact.nodeSnapshot;
  if (
    planNode.artifact_type !== 'execution-plan'
    || planNode.status !== 'ready'
  ) {
    throw new Error('Task authority requires a current registered ready Plan');
  }

  const upstreamArtifactIds = selectAuthoringUpstreamArtifactIds(
    manifestSnapshot,
    'planning-ai-execution',
  );
  const registeredUpstreams = upstreamArtifactIds.map((artifactId) => {
    const artifact = registeredById.get(artifactId);
    if (artifact === undefined) {
      throw new Error(`Phase-policy upstream is not registered: ${artifactId}`);
    }
    return {
      sourceBytes: artifact.sourceBytes,
      manifestNodeSnapshot: artifact.nodeSnapshot,
    };
  });
  const rawPlanReceipt = projectRegisteredArtifact({
    sourceBytes: planArtifact.sourceBytes,
    manifestNodeSnapshot: planNode,
    manifestProjectId: projectId,
  });
  const rawPlanMachine = getRegisteredArtifactMachine(rawPlanReceipt);
  if (!Array.isArray(rawPlanMachine.evidence_sources)) {
    throw new Error('Execution Plan lacks a closed Evidence source set');
  }
  const executableAuthority = await issueExecutableAuthority({
    entries: rawPlanMachine.evidence_sources
      .filter((source) => source?.locator?.kind === 'executable')
      .map((source) => ({
        source_id: source.source_id,
        executable: source.locator.value,
      })),
  });
  return parseExecutionPlanArtifact({
    sourceBytes: planArtifact.sourceBytes,
    manifestNodeSnapshot: planNode,
    manifestSnapshot,
    registeredUpstreams,
    executableAuthority,
  });
}
