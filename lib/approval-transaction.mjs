import { approveArtifact } from './graph.mjs';
import {
  APPROVAL_BEARING_ARTIFACT_TYPES,
  projectRegisteredArtifact,
} from './artifact-catalog.mjs';
import {
  transactWithRegisteredArtifact,
} from './manifest.mjs';
import {
  assertRequirementsApprovalReadySource,
  assertValidRequirementsArtifactSource,
} from './requirements.mjs';

export async function approveRegisteredArtifact(
  root,
  artifactId,
  approvedBy,
  reason,
  { afterRead } = {},
) {
  return transactWithRegisteredArtifact(
    root,
    artifactId,
    async ({
      manifest,
      node,
      source,
      bytes,
      contentHash,
    }) => {
      /*
       * Every approval-gated type re-verifies its exact content before the
       * approval is written, because the approval record binds that exact
       * content hash. Both tracks' gates are covered by the one shared list:
       * a gate whose approve path skipped this could bind a hash whose
       * Machine section nothing had ever validated, deferring the failure to
       * projection time - the same asymmetry Requirements and Architecture
       * have never had.
       */
      if (APPROVAL_BEARING_ARTIFACT_TYPES.includes(node.artifact_type)) {
        projectRegisteredArtifact({
          sourceBytes: bytes,
          manifestNodeSnapshot: node,
          manifestProjectId: manifest.project_id,
        });
      }
      if (node.artifact_type === 'requirements') {
        assertValidRequirementsArtifactSource(source);
        assertRequirementsApprovalReadySource(source);
      }
      if (typeof afterRead === 'function') {
        await afterRead({
          artifactId,
          contentHash,
          source,
        });
      }
      const approved = approveArtifact(
        manifest,
        artifactId,
        approvedBy,
        reason,
      );
      if (manifest.approvals.at(-1)?.content_hash !== contentHash) {
        throw new Error('Approval hash does not match checked artifact bytes');
      }
      return approved;
    },
  );
}
