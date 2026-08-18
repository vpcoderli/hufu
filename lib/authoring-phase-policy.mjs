import { types as utilTypes } from 'node:util';

function deepFreeze(value, seen = new Set()) {
  if (value === null || typeof value !== 'object' || seen.has(value)) return value;
  seen.add(value);
  for (const key of Reflect.ownKeys(value)) deepFreeze(value[key], seen);
  return Object.freeze(value);
}

export const AUTHORING_PHASES = deepFreeze([
  {
    artifact_type: 'project-profile',
    skill: 'profiling-project',
    singleton: true,
    approval_gate: false,
  },
  {
    artifact_type: 'requirements',
    skill: 'writing-ai-requirements',
    singleton: false,
    approval_gate: true,
  },
  {
    artifact_type: 'architecture',
    skill: 'designing-ai-architecture',
    singleton: true,
    approval_gate: true,
  },
  {
    artifact_type: 'high-level-design',
    skill: 'designing-ai-components',
    singleton: false,
    approval_gate: false,
  },
  {
    artifact_type: 'detailed-design',
    skill: 'designing-ai-implementation',
    singleton: false,
    approval_gate: false,
  },
  {
    artifact_type: 'test-spec',
    skill: 'designing-ai-tests',
    singleton: false,
    approval_gate: false,
  },
  {
    artifact_type: 'execution-plan',
    skill: 'planning-ai-execution',
    singleton: false,
    approval_gate: false,
  },
]);

export const INCREMENT_PHASES = deepFreeze([
  {
    artifact_type: 'increment-intent',
    skill: 'writing-ai-increment',
    singleton: false,
    approval_gate: true,
  },
  {
    artifact_type: 'increment-design',
    skill: 'designing-ai-increment',
    singleton: false,
    approval_gate: true,
  },
  /*
   * The full chain's own plan phase entry, field for field - written out
   * rather than aliased to AUTHORING_PHASES.at(-1) so that appending a new
   * full-chain phase later cannot silently redefine where the light track
   * ends. Both tracks converge on planning-ai-execution here, so the phase
   * loop advances the light track past its second gate with no router branch
   * that has to know which track asked, and both tracks resolve one
   * AUTHORING_ROUTE_MATRIX row for execution-plan (identical approval_gate,
   * hence identical rules).
   */
  {
    artifact_type: 'execution-plan',
    skill: 'planning-ai-execution',
    singleton: false,
    approval_gate: false,
  },
]);

// hasActiveIncrementArtifacts is accepted for interface symmetry with the
// router's inputs; it does not change the outcome, since the only case
// where it is true and profileMode is 'existing' already falls through to
// INCREMENT_PHASES below.
export function selectAuthoringPhases({
  profileMode,
  hasActiveFullChainAuthoring,
  hasActiveIncrementArtifacts,
} = {}) {
  if (profileMode !== 'existing' || hasActiveFullChainAuthoring) {
    return AUTHORING_PHASES;
  }
  return INCREMENT_PHASES;
}

const UPSTREAM_TYPE_POLICY = deepFreeze([
  {
    artifact_type: 'project-profile',
    effective_status: 'ready',
    minimum: 1,
    maximum: 1,
  },
  {
    artifact_type: 'requirements',
    effective_status: 'approved',
    minimum: 1,
    maximum: null,
  },
  {
    artifact_type: 'architecture',
    effective_status: 'approved',
    minimum: 1,
    maximum: 1,
  },
  {
    artifact_type: 'high-level-design',
    effective_status: 'ready',
    minimum: 1,
    maximum: null,
  },
  {
    artifact_type: 'detailed-design',
    effective_status: 'ready',
    minimum: 1,
    maximum: null,
  },
  {
    artifact_type: 'test-spec',
    effective_status: 'ready',
    minimum: 1,
    maximum: null,
  },
]);

export const AUTHORING_UPSTREAM_POLICY = deepFreeze(Object.fromEntries(
  AUTHORING_PHASES.map((phase, index) => [
    phase.skill,
    UPSTREAM_TYPE_POLICY.slice(0, index),
  ]),
));

/*
 * Light-track upstream rows: the current ready Profile, then every approved
 * Increment Intent, then every approved Increment Design. Deliberately not
 * merged into AUTHORING_UPSTREAM_POLICY, which stays the full-chain table the
 * seven full-chain skills are keyed by; the increment rows are selected by
 * track instead of by phase index.
 */
const INCREMENT_UPSTREAM_TYPE_POLICY = deepFreeze([
  {
    artifact_type: 'project-profile',
    effective_status: 'ready',
    minimum: 1,
    maximum: 1,
  },
  {
    artifact_type: 'increment-intent',
    effective_status: 'approved',
    minimum: 1,
    maximum: null,
  },
  {
    artifact_type: 'increment-design',
    effective_status: 'approved',
    minimum: 1,
    maximum: null,
  },
]);

const INCREMENT_UPSTREAM_POLICY = deepFreeze({
  'writing-ai-increment': INCREMENT_UPSTREAM_TYPE_POLICY.slice(0, 1),
  'designing-ai-increment': INCREMENT_UPSTREAM_TYPE_POLICY.slice(0, 2),
});

/*
 * Full-chain-specific authoring artifact types: the evidence that the full
 * requirements/architecture/design chain is underway. Deliberately excludes
 * both 'project-profile' (common ground for every track) and 'execution-plan'
 * (shared downstream infrastructure both tracks route into) - neither is
 * evidence of a full chain. A project carrying any of these alongside active
 * increment artifacts is on two tracks at once, which no upstream set and no
 * coverage domain can honestly describe.
 *
 * Moved here from lib/router.mjs so the router's phase selection, this
 * module's upstream resolver, and lib/graph.mjs's track-aware validation and
 * coverage all read ONE definition of the track evidence.
 */
export const FULL_CHAIN_ONLY_ARTIFACT_TYPES = Object.freeze([
  'requirements',
  'architecture',
  'high-level-design',
  'detailed-design',
  'test-spec',
]);

const INCREMENT_ONLY_ARTIFACT_TYPES = Object.freeze([
  'increment-intent',
  'increment-design',
]);

/*
 * The one reader of "which track is this artifact graph on". Callers pass
 * their own already-read {artifact_type, status} snapshots, because each
 * caller owns how far it trusts the manifest it holds: the router reads a
 * manifest already cleared of blocking diagnostics, lib/graph.mjs reads
 * hostile shapes by descriptor. Anything not superseded counts as active.
 */
export function observeActiveTrackEvidence(nodes) {
  const activeTypes = new Set();
  for (const node of nodes) {
    if (node.status === 'superseded') continue;
    activeTypes.add(node.artifact_type);
  }
  return {
    hasActiveFullChainAuthoring: FULL_CHAIN_ONLY_ARTIFACT_TYPES.some(
      (artifactType) => activeTypes.has(artifactType),
    ),
    hasActiveIncrementArtifacts: INCREMENT_ONLY_ARTIFACT_TYPES.some(
      (artifactType) => activeTypes.has(artifactType),
    ),
  };
}

/*
 * Fails closed on a mixed graph: only increment evidence with no full-chain
 * evidence is the light track. Every light-track relaxation downstream is
 * gated on this, so a manifest on both tracks keeps every full-chain rule.
 */
export function isLightTrack(evidence) {
  return (
    evidence.hasActiveIncrementArtifacts === true
    && evidence.hasActiveFullChainAuthoring === false
  );
}

/*
 * The canonical track name for a set of artifact nodes, for the consumers
 * that key a policy table or an artifact parser off the track rather than
 * asking a yes/no question. One resolver, so 'light' can never mean one
 * thing in lib/graph.mjs's coverage domains and another in a Delivery
 * Evidence parse.
 */
export function resolveArtifactTrack(nodes) {
  return isLightTrack(observeActiveTrackEvidence(nodes))
    ? 'light'
    : 'full-chain';
}

export function compareUnsignedUtf16(left, right) {
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

const ARTIFACT_ID_PATTERN = /^[A-Z]+-[A-Z0-9]+-[0-9]{3}$/;
/*
 * snapshotArtifactNodes below unconditionally validates every artifact in
 * the manifest, not just the ones relevant to whatever expectedSkill is
 * being checked (see selectAuthoringUpstreamArtifactIds) - including via
 * router.mjs's resolveProfileMode, which calls
 * withStableAuthoringArtifactSet(root, 'profiling-project', ...) whenever
 * exactly one ready Profile exists, regardless of what else is registered.
 * Omitting the two increment types here means routing throws (caught and
 * downgraded to an unrelated blocked/ARTIFACT_CATALOG_INVALID result, or a
 * silently wrong profileMode) as soon as any increment-intent/
 * increment-design artifact is registered, which breaks the light track's
 * own two approval gates before Task 5's gate wiring can even be observed
 * - not a downstream/deferred concern. INCREMENT_PHASES must therefore be
 * included here the same way AUTHORING_PHASES already is.
 */
const KNOWN_ARTIFACT_TYPES = new Set([
  ...AUTHORING_PHASES.map((phase) => phase.artifact_type),
  ...INCREMENT_PHASES.map((phase) => phase.artifact_type),
  'task',
  'delivery-report',
  'delivery-evidence',
]);
const KNOWN_ARTIFACT_STATUSES = new Set([
  'draft',
  'approval-required',
  'approved',
  'stale',
  'ready',
  'in-progress',
  'implemented',
  'completed',
  'verified',
  'delivered',
  'blocked',
  'superseded',
]);

function requireOrdinaryObject(value, label) {
  if (utilTypes.isProxy(value)) {
    throw new TypeError(`${label} must not be a Proxy`);
  }
  let prototype;
  try {
    prototype = Object.getPrototypeOf(value);
  } catch {
    throw new TypeError(`${label} must be safely inspectable`);
  }
  if (
    value === null
    || typeof value !== 'object'
    || Array.isArray(value)
    || (prototype !== Object.prototype && prototype !== null)
  ) {
    throw new TypeError(`${label} must be an ordinary object`);
  }
  return value;
}

function ownDataDescriptors(value, label) {
  let descriptors;
  try {
    descriptors = Object.getOwnPropertyDescriptors(value);
  } catch {
    throw new TypeError(`${label} must be safely inspectable`);
  }
  for (const key of Reflect.ownKeys(descriptors)) {
    const descriptor = descriptors[key];
    if (
      typeof key !== 'string'
      || !descriptor.enumerable
      || !Object.hasOwn(descriptor, 'value')
    ) {
      throw new TypeError(`${label} properties must be enumerable data properties`);
    }
  }
  return descriptors;
}

function requireOwnString(descriptors, field, label) {
  const descriptor = descriptors[field];
  if (
    descriptor === undefined
    || !Object.hasOwn(descriptor, 'value')
    || typeof descriptor.value !== 'string'
  ) {
    throw new TypeError(`${label}.${field} must be an own string data property`);
  }
  return descriptor.value;
}

function requireManifestArtifacts(manifest) {
  requireOrdinaryObject(manifest, 'Manifest snapshot');
  let artifactsDescriptor;
  try {
    artifactsDescriptor = Object.getOwnPropertyDescriptor(manifest, 'artifacts');
  } catch {
    throw new TypeError('Manifest snapshot must be safely inspectable');
  }
  if (
    artifactsDescriptor === undefined
    || !Object.hasOwn(artifactsDescriptor, 'value')
  ) {
    throw new TypeError('Manifest snapshot artifacts must be an object');
  }
  return requireOrdinaryObject(
    artifactsDescriptor.value,
    'Manifest snapshot artifacts',
  );
}

function snapshotArtifactNodes(artifacts) {
  const descriptors = ownDataDescriptors(
    artifacts,
    'Manifest snapshot artifacts',
  );
  const identities = new Set();
  const nodes = [];
  for (const key of Object.keys(descriptors)) {
    const nodeDescriptor = descriptors[key];
    const candidate = requireOrdinaryObject(
      nodeDescriptor.value,
      `Manifest artifact ${key}`,
    );
    const candidateDescriptors = ownDataDescriptors(
      candidate,
      `Manifest artifact ${key}`,
    );
    const artifactId = requireOwnString(
      candidateDescriptors,
      'artifact_id',
      `Manifest artifact ${key}`,
    );
    const artifactType = requireOwnString(
      candidateDescriptors,
      'artifact_type',
      `Manifest artifact ${key}`,
    );
    const status = requireOwnString(
      candidateDescriptors,
      'status',
      `Manifest artifact ${key}`,
    );
    if (!ARTIFACT_ID_PATTERN.test(key) || artifactId !== key) {
      throw new Error(`Manifest artifact key ${key} must match artifact_id ${artifactId}`);
    }
    if (identities.has(artifactId)) {
      throw new Error(`Manifest artifact identity ${artifactId} is duplicated`);
    }
    identities.add(artifactId);
    if (!KNOWN_ARTIFACT_TYPES.has(artifactType)) {
      throw new Error(`Manifest artifact ${artifactId} has an unknown artifact_type`);
    }
    if (!KNOWN_ARTIFACT_STATUSES.has(status)) {
      throw new Error(`Manifest artifact ${artifactId} has an unknown status`);
    }
    nodes.push({ artifact_id: artifactId, artifact_type: artifactType, status });
  }
  return nodes;
}

/*
 * Resolves which upstream table this skill reads, from the tracks the current
 * artifact graph is actually on. `planning-ai-execution` is the one skill both
 * tracks share, so it follows the evidence: an active Increment Design means
 * the light track, anything else keeps the full-chain table byte-identical.
 * Fails closed the moment both tracks are live at once - a mixed graph has no
 * honest upstream set, and issuing either one would let a Plan bind RED to a
 * Test Spec while a Design also claims the same acceptance.
 */
function resolveUpstreamPolicy(nodes, expectedSkill) {
  const activeTypes = new Set(nodes
    .filter((candidate) => candidate.status !== 'superseded')
    .map((candidate) => candidate.artifact_type));
  const mixedTrack = FULL_CHAIN_ONLY_ARTIFACT_TYPES.some(
    (artifactType) => activeTypes.has(artifactType),
  );
  if (Object.hasOwn(INCREMENT_UPSTREAM_POLICY, expectedSkill)) {
    if (mixedTrack) {
      throw new Error('Mixed-track upstreams are not selectable');
    }
    return INCREMENT_UPSTREAM_POLICY[expectedSkill];
  }
  if (
    expectedSkill === 'planning-ai-execution'
    && activeTypes.has('increment-design')
  ) {
    if (mixedTrack) {
      throw new Error('Mixed-track upstreams are not selectable');
    }
    return INCREMENT_UPSTREAM_TYPE_POLICY;
  }
  return AUTHORING_UPSTREAM_POLICY[expectedSkill];
}

/*
 * The planning-ai-execution upstream requirement for this track's own
 * verification-authority type - the LAST row of whichever per-track policy
 * resolveUpstreamPolicy resolves (UPSTREAM_TYPE_POLICY's test-spec row on
 * the full chain, sliced through planning-ai-execution; the whole of
 * INCREMENT_UPSTREAM_TYPE_POLICY, ending in increment-design, on the light
 * track). This is the same type lib/graph.mjs's TRACK_TYPE_POLICY names
 * coverage_tests and the only type finalizeDelivery
 * (lib/delivery-transaction.mjs:441) ever marks 'verified'.
 *
 * Exported so lib/execution-plan.mjs's post-delivery Machine Plan
 * re-validation can recognize that a registered Plan's frozen
 * upstream_artifacts snapshot legitimately predates that 'verified'
 * transition - it was written down before delivery was even possible, so
 * it always recorded this row's own effective_status - without a second
 * hardcoded type/status table: this module's UPSTREAM_TYPE_POLICY /
 * INCREMENT_UPSTREAM_TYPE_POLICY stay the one place either value is
 * spelled out.
 */
export function planningUpstreamVerificationAuthority(manifest) {
  const artifacts = requireManifestArtifacts(manifest);
  const nodes = snapshotArtifactNodes(artifacts);
  return resolveUpstreamPolicy(nodes, 'planning-ai-execution').at(-1);
}

export function selectAuthoringUpstreamArtifactIds(manifest, expectedSkill) {
  if (
    !Object.hasOwn(AUTHORING_UPSTREAM_POLICY, expectedSkill)
    && !Object.hasOwn(INCREMENT_UPSTREAM_POLICY, expectedSkill)
  ) {
    throw new Error(`Unknown authoring skill: ${String(expectedSkill)}`);
  }
  const artifacts = requireManifestArtifacts(manifest);
  const workflowDescriptor = Object.getOwnPropertyDescriptor(
    manifest,
    'workflow_state',
  );
  if (
    workflowDescriptor === undefined
    || !Object.hasOwn(workflowDescriptor, 'value')
    || typeof workflowDescriptor.value !== 'string'
  ) throw new TypeError('Manifest snapshot.workflow_state must be an own string data property');
  const workflowState = workflowDescriptor.value;
  const nodes = snapshotArtifactNodes(artifacts);
  const policy = resolveUpstreamPolicy(nodes, expectedSkill);
  const selected = [];

  for (const requirement of policy) {
    const current = nodes.filter((candidate) => (
      candidate.artifact_type === requirement.artifact_type
      && candidate.status !== 'superseded'
    ));
    if (
      current.length < requirement.minimum
      || (
        requirement.maximum !== null
        && current.length > requirement.maximum
      )
    ) {
      throw new Error(
        `${requirement.artifact_type} upstream cardinality is unsatisfied`,
      );
    }
    /*
     * Once workflow_state reaches DELIVERED, finalizeDelivery
     * (lib/delivery-transaction.mjs:441) has marked this track's own
     * verification-authority type 'verified' - Test Specs on the full
     * chain, Increment Designs on the light track (this is
     * lib/graph.mjs's TRACK_TYPE_POLICY.coverage_tests type) - which no
     * longer matches this requirement's declared effective_status
     * ('ready' / 'approved'). That type is always the LAST upstream
     * requirement in the per-track policy resolveUpstreamPolicy returned
     * above for planning-ai-execution (UPSTREAM_TYPE_POLICY's test-spec
     * row on the full chain; INCREMENT_UPSTREAM_TYPE_POLICY's
     * increment-design row on the light track), so
     * `requirement === policy.at(-1)` names it without a second hardcoded
     * track/type predicate (graph.mjs already depends on this module for
     * resolveArtifactTrack, so importing its TRACK_TYPE_POLICY back here
     * would be circular).
     */
    const allowsVerifiedDeliveryAuthority = (
      expectedSkill === 'planning-ai-execution'
      && workflowState === 'DELIVERED'
      && requirement === policy.at(-1)
    );
    if (current.some((candidate) => (
      candidate.status !== requirement.effective_status
      && !(allowsVerifiedDeliveryAuthority && candidate.status === 'verified')
    ))) {
      throw new Error(
        `${requirement.artifact_type} upstream effective status is unsatisfied`,
      );
    }
    current.sort((left, right) => compareUnsignedUtf16(
      left.artifact_id,
      right.artifact_id,
    ));
    selected.push(...current.map((candidate) => candidate.artifact_id));
  }

  return Object.freeze(selected);
}
