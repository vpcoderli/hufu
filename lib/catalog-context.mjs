import { isDeepStrictEqual, types as utilTypes } from 'node:util';

import {
  APPROVAL_BEARING_ARTIFACT_TYPES,
  projectRegisteredArtifact,
  resolveApprovalLocator,
  resolveContentLocator,
} from './artifact-catalog.mjs';
import {
  planningUpstreamVerificationAuthority,
  selectAuthoringUpstreamArtifactIds,
} from './authoring-phase-policy.mjs';
import { resolveUpstreamTrackAuthority } from './execution-plan.mjs';
import {
  assertValidManifestSnapshot,
  withStableAuthoringArtifactSet,
} from './manifest.mjs';
import { routeManifest } from './router.mjs';

const HASH_PATTERN = /^sha256:[a-f0-9]{64}$/;

function deepFreeze(value, seen = new Set()) {
  if (value === null || typeof value !== 'object' || seen.has(value)) {
    return value;
  }
  seen.add(value);
  for (const key of Reflect.ownKeys(value)) deepFreeze(value[key], seen);
  return Object.freeze(value);
}

function requestValues(input) {
  if (utilTypes.isProxy(input)) {
    throw new TypeError('Stable authoring context request must not be a Proxy');
  }
  if (
    input === null
    || typeof input !== 'object'
    || Array.isArray(input)
    || Object.getPrototypeOf(input) !== Object.prototype
  ) {
    throw new TypeError('Stable authoring context request must be an ordinary object');
  }
  let descriptors;
  try {
    descriptors = Object.getOwnPropertyDescriptors(input);
  } catch {
    throw new TypeError('Stable authoring context request must be safely inspectable');
  }
  const keys = Reflect.ownKeys(descriptors);
  if (
    keys.length !== 2
    || !keys.includes('root')
    || !keys.includes('expectedSkill')
    || keys.some((key) => (
      typeof key !== 'string'
      || !descriptors[key].enumerable
      || !Object.hasOwn(descriptors[key], 'value')
    ))
  ) {
    throw new TypeError('Stable authoring context request has a closed shape');
  }
  return {
    root: descriptors.root.value,
    expectedSkill: descriptors.expectedSkill.value,
  };
}

/*
 * Resolves the current ready Profile's mode from the same frozen snapshot the
 * context is signed against, which is the one fact routeManifest needs to pick
 * the light track over the full chain (the manifest graph carries no mode).
 * routeProject resolves the same fact by reopening the project; binding it to
 * this snapshot instead keeps the route and the projected upstreams provably
 * bound to one Manifest revision. Fails closed to undefined on any ambiguity,
 * exactly the input selectAuthoringPhases documents as the full chain.
 *
 * Exported because every transaction that re-derives its own authorizing route
 * from a frozen snapshot (lib/task-transaction.mjs, lib/delivery-transaction.mjs)
 * needs exactly this fact and holds exactly this snapshot shape
 * ({registeredArtifacts, projectId}). One reader, so a light-track project
 * cannot route one way through the CLI and another way inside a transaction.
 */
export function snapshotProfileMode(snapshot) {
  const profiles = snapshot.registeredArtifacts.filter((artifact) => (
    artifact.nodeSnapshot.artifact_type === 'project-profile'
    && artifact.nodeSnapshot.status === 'ready'
  ));
  if (profiles.length !== 1) return undefined;
  try {
    const receipt = projectRegisteredArtifact({
      sourceBytes: profiles[0].sourceBytes,
      manifestNodeSnapshot: profiles[0].nodeSnapshot,
      manifestProjectId: snapshot.projectId,
    });
    const mode = resolveContentLocator(
      receipt,
      { kind: 'field', value: '/mode/value' },
    );
    return typeof mode === 'string' ? mode : undefined;
  } catch {
    return undefined;
  }
}

function signContext(snapshot, routeSnapshot) {
  assertValidManifestSnapshot(snapshot.manifestSnapshot);
  if (
    typeof snapshot.manifestRevision !== 'string'
    || !HASH_PATTERN.test(snapshot.manifestRevision)
  ) {
    throw new TypeError('Authoring context Manifest revision is invalid');
  }
  if (
    routeSnapshot.blocked !== false
    || routeSnapshot.action !== 'invoke-skill'
    || routeSnapshot.next_skill !== snapshot.expectedSkill
  ) {
    throw new Error('Current route does not invoke the expected skill');
  }
  const orderedArtifactIds = selectAuthoringUpstreamArtifactIds(
    snapshot.manifestSnapshot,
    snapshot.expectedSkill,
  );
  if (!isDeepStrictEqual(orderedArtifactIds, snapshot.orderedArtifactIds)) {
    throw new Error('Ordered artifacts do not match policy selection');
  }
  /*
   * Same DELIVERED + verification-authority-type carve-out as
   * lib/execution-plan.mjs's validatePhaseApprovalAuthority: once
   * finalizeDelivery has marked this track's own coverage_tests-equivalent
   * upstream 'verified', its approval locator no longer resolves at a literal
   * 'approved' status, though its original approval record still binds its
   * unchanged content_hash.
   *
   * The expectedSkill term is load-bearing here in a way it is not in that
   * sibling, which only ever runs for planning-ai-execution:
   * planningUpstreamVerificationAuthority resolves the planning policy no
   * matter which skill asked, and that resolution REFUSES a graph on two
   * tracks at once. Calling it for every skill would therefore give a mixed
   * brownfield graph a brand-new failure at DELIVERED, on skills whose
   * ordered upstream set could never contain a 'verified' receipt anyway -
   * selectAuthoringUpstreamArtifactIds admits one only for
   * planning-ai-execution's last policy row. Gating the CALL, not just its
   * result, is what keeps every other skill byte-identical to before this
   * carve-out existed.
   */
  const verificationAuthority = (
    snapshot.expectedSkill === 'planning-ai-execution'
    && snapshot.manifestSnapshot.workflow_state === 'DELIVERED'
  ) ? planningUpstreamVerificationAuthority(snapshot.manifestSnapshot) : undefined;
  const orderedReceipts = [];
  const orderedProjections = snapshot.orderedArtifacts.map((artifact, index) => {
    const artifactId = orderedArtifactIds[index];
    if (artifact.artifactId !== artifactId) {
      throw new Error('Ordered artifact snapshot identity is inconsistent');
    }
    const receipt = projectRegisteredArtifact({
      sourceBytes: artifact.sourceBytes,
      manifestNodeSnapshot: artifact.nodeSnapshot,
      manifestProjectId: snapshot.projectId,
    });
    orderedReceipts.push(receipt);
    const projection = receipt.projection;
    if (APPROVAL_BEARING_ARTIFACT_TYPES.includes(projection.artifact_type)) {
      resolveApprovalLocator(
        receipt,
        { kind: 'approval', value: artifactId },
        snapshot.manifestSnapshot,
        (
          verificationAuthority !== undefined
          && projection.artifact_type === verificationAuthority.artifact_type
        ) ? ['verified'] : [],
      );
    }
    return {
      artifact_id: artifactId,
      artifact_type: projection.artifact_type,
      artifact_content_hash: projection.artifact_content_hash,
      projection_hash: receipt.projectionHash,
      projection,
    };
  });
  /*
   * Same fail-closed track authority the Plan parser applies: a mixed-track
   * upstream set is refused, and on the light track every Increment Design red
   * binding must resolve to an acceptance of the exact upstream Increment
   * Intent being issued, with no acceptance left unbound.
   */
  resolveUpstreamTrackAuthority(orderedReceipts);

  return deepFreeze({
    context_version: 'ai-sdlc/authoring-context/1',
    expected_skill: snapshot.expectedSkill,
    project_id: snapshot.projectId,
    manifest_revision: snapshot.manifestRevision,
    manifest_etag: snapshot.manifestRevision,
    ordered_artifact_ids: [...orderedArtifactIds],
    ordered_projections: orderedProjections,
    route: {
      action: routeSnapshot.action,
      next_skill: routeSnapshot.next_skill,
      reason_code: routeSnapshot.reason_code,
    },
    authority_receipts: {
      repository: {
        authority_version: 'ai-sdlc/repository-authority/1',
        status: 'blocked',
        reason_code: 'REPOSITORY_AUTHORITY_UNAVAILABLE',
        entries: [],
      },
      executable: {
        authority_version: 'ai-sdlc/executable-authority/1',
        status: 'blocked',
        reason_code: 'EXECUTABLE_AUTHORITY_UNAVAILABLE',
        entries: [],
      },
    },
  });
}

export async function createStableAuthoringContext(input) {
  const { root, expectedSkill } = requestValues(input);
  if (typeof root !== 'string' || root.length === 0) {
    throw new TypeError('Stable authoring context root must be a nonempty string');
  }
  if (typeof expectedSkill !== 'string' || expectedSkill.length === 0) {
    throw new TypeError('Stable authoring context skill must be a nonempty string');
  }
  let snapshotRoute;
  let profileMode;
  return withStableAuthoringArtifactSet(
    root,
    expectedSkill,
    async (snapshot) => {
      profileMode = snapshotProfileMode(snapshot);
      snapshotRoute = deepFreeze(routeManifest(snapshot.manifestSnapshot, {
        profileMode,
      }));
      return signContext(snapshot, snapshotRoute);
    },
    ({ manifestSnapshot: currentManifest }) => {
      const currentRoute = routeManifest(currentManifest, { profileMode });
      if (!isDeepStrictEqual(currentRoute, snapshotRoute)) {
        throw new Error('Authoring route changed during stable context creation');
      }
    },
  );
}
