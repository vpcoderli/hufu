import { approveArtifact } from './graph.mjs';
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
      contentHash,
    }) => {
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
