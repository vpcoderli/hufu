import {
  resolveArtifactTrack,
} from './authoring-phase-policy.mjs';
import {
  ARTIFACT_STATUSES,
  ARTIFACT_TYPES,
  WORKFLOW_STATES,
  isArtifactId,
  isContentHash,
} from './manifest.mjs';

const VALID_ARTIFACT_STATUSES = new Set(ARTIFACT_STATUSES);
const VALID_ARTIFACT_TYPES = new Set(ARTIFACT_TYPES);
const WORKFLOW_ORDER = [...WORKFLOW_STATES];
const VALID_WORKFLOW_STATES = new Set(WORKFLOW_ORDER);

const REFERENCE_FIELDS = [
  'depends_on',
  'satisfies',
  'verified_by',
  'implemented_by',
  'supersedes',
];

const TASK_DEPENDENCY_STATUS_POLICY = Object.freeze({
  'project-profile': Object.freeze(['ready']),
  requirements: Object.freeze(['approved']),
  architecture: Object.freeze(['approved']),
  'high-level-design': Object.freeze(['ready']),
  'detailed-design': Object.freeze(['ready']),
  'test-spec': Object.freeze(['ready']),
  'execution-plan': Object.freeze(['ready']),
  task: Object.freeze([
    'implemented', 'completed', 'verified', 'delivered',
  ]),
  'increment-intent': Object.freeze(['approved']),
  'increment-design': Object.freeze(['approved']),
});

/*
 * The artifact types that gate on a human approval transaction (draft/
 * approval-required -> approved via approveArtifact, with a hash-bound
 * approval record required for a current approval). increment-intent and
 * increment-design mirror requirements/architecture exactly here, per the
 * increment track design: two gates reusing the existing per-type gate
 * machinery. Shared by approveArtifact's type check, diagnoseManifest's
 * approval-integrity check, and taskDependenciesAreExecutable's current-
 * approval check so the four types cannot drift out of sync.
 */
const APPROVAL_GATED_ARTIFACT_TYPES = Object.freeze([
  'requirements', 'architecture', 'increment-intent', 'increment-design',
]);

/*
 * Every artifact-type substitution the two tracks differ by, in one closed
 * table, resolved from the SAME track evidence the router selects phases with
 * (lib/authoring-phase-policy.mjs). The light track has no Test Spec: the
 * approved Increment Design carries the RED bindings that verify the Intent's
 * acceptances, exactly as a Test Spec verifies a requirement, and the Tasks
 * materialized from those bindings satisfy the Intent. A mixed graph resolves
 * to the full chain, so every full-chain rule stays byte-identical and no
 * relaxation is buyable by registering an increment artifact next to a live
 * requirements/architecture chain.
 *
 * Exported for the delivery transaction, which resolves the same track with
 * the same resolveArtifactTrack and reads coverage_tests as the type its
 * finalization demands, marks verified, and binds Evidence dependencies to.
 * One table, so the type coverage() counts as a project's verification
 * authority and the type finalize-delivery verifies can never disagree.
 */
export const TRACK_TYPE_POLICY = Object.freeze({
  'full-chain': Object.freeze({
    coverage_domain: 'requirements',
    coverage_tests: 'test-spec',
    coverage_tasks: 'task',
    design_approvals: Object.freeze(['requirements', 'architecture']),
    constrains_superseded_sources: true,
  }),
  light: Object.freeze({
    coverage_domain: 'increment-intent',
    coverage_tests: 'increment-design',
    coverage_tasks: 'task',
    design_approvals: Object.freeze(['increment-intent', 'increment-design']),
    /*
     * The light track serves brownfield repositories, which is precisely
     * where superseded full-chain history lives: an old Requirement, the Test
     * Spec that verified it, the Task that implemented it. Those relations
     * were valid under the rules of their own era, and re-judging them by
     * this track's types would fail `validate` and throw out of `coverage()`
     * on the very projects the track exists for. The full chain keeps judging
     * superseded sources exactly as it always has.
     */
    constrains_superseded_sources: false,
  }),
});

function isPlainObject(value) {
  return (
    value !== null
    && typeof value === 'object'
    && !Array.isArray(value)
    && Object.getPrototypeOf(value) === Object.prototype
  );
}

function isNonemptyString(value) {
  return typeof value === 'string' && value.trim() !== '';
}

function ownDataProperty(object, field) {
  const descriptor = Object.getOwnPropertyDescriptor(object, field);
  if (
    descriptor === undefined
    || !Object.hasOwn(descriptor, 'value')
  ) {
    return { valid: false, value: undefined };
  }
  return { valid: true, value: descriptor.value };
}

function safeValueDescription(value) {
  try {
    return String(value);
  } catch {
    return `<unprintable ${typeof value}>`;
  }
}

function isOrdinaryArray(value) {
  try {
    return (
      Array.isArray(value)
      && Object.getPrototypeOf(value) === Array.prototype
    );
  } catch {
    return false;
  }
}

function ordinaryArraySnapshot(value) {
  if (!isOrdinaryArray(value)) {
    return { valid: false, values: [] };
  }

  const length = ownDataProperty(value, 'length');
  if (
    !length.valid
    || !Number.isSafeInteger(length.value)
    || length.value < 0
  ) {
    return { valid: false, values: [] };
  }

  const values = [];
  for (let index = 0; index < length.value; index += 1) {
    const element = ownDataProperty(value, String(index));
    if (!element.valid) {
      return {
        index,
        valid: false,
        values: [],
      };
    }
    Object.defineProperty(values, String(index), {
      configurable: true,
      enumerable: true,
      value: element.value,
      writable: true,
    });
  }
  return { valid: true, values };
}

function artifactEntries(artifacts) {
  return Object.getOwnPropertyNames(artifacts)
    .sort((left, right) => left.localeCompare(right))
    .map((id) => [id, ownDataProperty(artifacts, id)]);
}

/*
 * Reads track evidence by descriptor only - no accessor is ever invoked, and
 * a node whose status cannot be read counts as active rather than superseded,
 * so a malformed full-chain artifact still forces the full-chain rules.
 * Nodes with no readable artifact_type carry no track evidence at all; they
 * are already reported as ARTIFACT_INVALID by diagnoseManifest and rejected
 * outright by coverage's integrity check.
 */
function trackEvidenceNodes(artifacts) {
  const nodes = [];
  for (const [, nodeProperty] of artifactEntries(artifacts)) {
    if (!nodeProperty.valid || !isPlainObject(nodeProperty.value)) continue;
    const type = ownDataProperty(nodeProperty.value, 'artifact_type');
    if (!type.valid || typeof type.value !== 'string') continue;
    const status = ownDataProperty(nodeProperty.value, 'status');
    nodes.push({
      artifact_type: type.value,
      status: status.valid && typeof status.value === 'string'
        ? status.value
        : undefined,
    });
  }
  return nodes;
}

function resolveTrackTypePolicy(artifacts) {
  return TRACK_TYPE_POLICY[resolveArtifactTrack(trackEvidenceNodes(artifacts))];
}

function normalizedRelations(node, artifactId, report = () => {}) {
  const relations = Object.create(null);
  let valid = true;

  for (const field of REFERENCE_FIELDS) {
    const property = ownDataProperty(node, field);
    const snapshot = ordinaryArraySnapshot(property.value);
    if (
      !property.valid
      || !snapshot.valid
      || snapshot.values.some((item) => !isNonemptyString(item))
    ) {
      report(
        `${artifactId} field ${field} must be an array of nonempty strings`,
      );
      relations[field] = [];
      valid = false;
    } else {
      relations[field] = snapshot.values;
    }
  }

  return { relations, valid };
}

function allRefs(relations) {
  return REFERENCE_FIELDS.flatMap((field) => relations[field]);
}

function hasOwnNonemptyString(record, field) {
  const property = ownDataProperty(record, field);
  return property.valid && isNonemptyString(property.value);
}

function approvalRecordIsWellFormed(record, artifacts) {
  const artifactId = isPlainObject(record)
    ? ownDataProperty(record, 'artifact_id')
    : { valid: false, value: undefined };
  const contentHash = isPlainObject(record)
    ? ownDataProperty(record, 'content_hash')
    : { valid: false, value: undefined };
  return (
    isPlainObject(record)
    && artifactId.valid
    && isArtifactId(artifactId.value)
    && isPlainObject(artifacts)
    && Object.hasOwn(artifacts, artifactId.value)
    && hasOwnNonemptyString(record, 'approved_by')
    && hasOwnNonemptyString(record, 'reason')
    && contentHash.valid
    && isContentHash(contentHash.value)
  );
}

function invalidationRecordIsWellFormed(record, artifacts) {
  if (!isPlainObject(record)) {
    return false;
  }
  const source = ownDataProperty(record, 'source');
  const reason = ownDataProperty(record, 'reason');
  const affected = ownDataProperty(record, 'affected');
  const affectedSnapshot = ordinaryArraySnapshot(affected.value);
  return (
    source.valid
    && isArtifactId(source.value)
    && isPlainObject(artifacts)
    && Object.hasOwn(artifacts, source.value)
    && reason.valid
    && isNonemptyString(reason.value)
    && affected.valid
    && affectedSnapshot.valid
    && affectedSnapshot.values.every(isArtifactId)
    && affectedSnapshot.values.every(
      (artifactId) => Object.hasOwn(artifacts, artifactId),
    )
  );
}

function reportApprovalLogErrors(approvals, artifacts, report) {
  if (!isOrdinaryArray(approvals)) {
    if (Array.isArray(approvals)) {
      report('Manifest approvals must be an ordinary array');
      return false;
    }
    report('Manifest approvals must be an array');
    return false;
  }

  const snapshot = ordinaryArraySnapshot(approvals);
  let valid = true;
  if (!snapshot.valid) {
    report(
      `Manifest approvals[${snapshot.index}] must be an own data property`,
    );
    return false;
  }
  for (const [index, record] of snapshot.values.entries()) {
    if (!isPlainObject(record)) {
      report(`Manifest approvals[${index}] must be a plain object`);
      valid = false;
      continue;
    }
    const artifactId = ownDataProperty(record, 'artifact_id');
    if (!artifactId.valid || !isNonemptyString(artifactId.value)) {
      report(
        `Manifest approvals[${index}] artifact_id must be an own nonempty string`,
      );
      valid = false;
    } else if (!isArtifactId(artifactId.value)) {
      report(`Manifest approvals[${index}] artifact_id is invalid`);
      valid = false;
    } else if (
      isPlainObject(artifacts)
      && !Object.hasOwn(artifacts, artifactId.value)
    ) {
      report(
        `Manifest approvals[${index}] artifact_id is not registered`,
      );
      valid = false;
    }
    if (!hasOwnNonemptyString(record, 'approved_by')) {
      report(
        `Manifest approvals[${index}] approved_by must be an own nonempty string`,
      );
      valid = false;
    }
    if (!hasOwnNonemptyString(record, 'reason')) {
      report(
        `Manifest approvals[${index}] reason must be an own nonempty string`,
      );
      valid = false;
    }
    const contentHash = ownDataProperty(record, 'content_hash');
    if (!contentHash.valid || !isNonemptyString(contentHash.value)) {
      report(
        `Manifest approvals[${index}] content_hash must be an own nonempty string`,
      );
      valid = false;
    } else if (!isContentHash(contentHash.value)) {
      report(`Manifest approvals[${index}] content_hash is invalid`);
      valid = false;
    }
  }
  return valid;
}

function reportInvalidationLogErrors(invalidations, artifacts, report) {
  if (!isOrdinaryArray(invalidations)) {
    if (Array.isArray(invalidations)) {
      report('Manifest invalidations must be an ordinary array');
      return false;
    }
    report('Manifest invalidations must be an array');
    return false;
  }

  const snapshot = ordinaryArraySnapshot(invalidations);
  let valid = true;
  if (!snapshot.valid) {
    report(
      `Manifest invalidations[${snapshot.index}] must be an own data property`,
    );
    return false;
  }
  for (const [index, record] of snapshot.values.entries()) {
    if (!isPlainObject(record)) {
      report(`Manifest invalidations[${index}] must be a plain object`);
      valid = false;
      continue;
    }
    const source = ownDataProperty(record, 'source');
    if (!source.valid || !isNonemptyString(source.value)) {
      report(
        `Manifest invalidations[${index}] source must be an own nonempty string`,
      );
      valid = false;
    } else if (!isArtifactId(source.value)) {
      report(`Manifest invalidations[${index}] source is invalid`);
      valid = false;
    } else if (
      isPlainObject(artifacts)
      && !Object.hasOwn(artifacts, source.value)
    ) {
      report(
        `Manifest invalidations[${index}] source is not registered`,
      );
      valid = false;
    }
    if (!hasOwnNonemptyString(record, 'reason')) {
      report(
        `Manifest invalidations[${index}] reason must be an own nonempty string`,
      );
      valid = false;
    }
    const affected = ownDataProperty(record, 'affected');
    const affectedSnapshot = ordinaryArraySnapshot(affected.value);
    if (
      !affected.valid
      || !affectedSnapshot.valid
      || affectedSnapshot.values.some(
        (item) => !isNonemptyString(item),
      )
    ) {
      report(
        `Manifest invalidations[${index}] affected must be an own array of nonempty strings using own data properties`,
      );
      valid = false;
    } else if (
      affectedSnapshot.values.some((artifactId) => !isArtifactId(artifactId))
    ) {
      report(
        `Manifest invalidations[${index}] affected contains an invalid artifact_id`,
      );
      valid = false;
    } else if (
      isPlainObject(artifacts)
      && affectedSnapshot.values.some(
        (artifactId) => !Object.hasOwn(artifacts, artifactId),
      )
    ) {
      report(
        `Manifest invalidations[${index}] affected contains an artifact_id that is not registered`,
      );
      valid = false;
    }
  }
  return valid;
}

function hasCurrentApproval(manifest, node) {
  if (!isPlainObject(manifest)) {
    return false;
  }
  const approvals = ownDataProperty(manifest, 'approvals');
  const artifacts = ownDataProperty(manifest, 'artifacts');
  const approvalSnapshot = ordinaryArraySnapshot(approvals.value);
  const artifactId = ownDataProperty(node, 'artifact_id');
  const contentHash = ownDataProperty(node, 'content_hash');
  if (
    !approvals.valid
    || !approvalSnapshot.valid
    || !artifacts.valid
    || !isPlainObject(artifacts.value)
    || !artifactId.valid
    || !isNonemptyString(artifactId.value)
    || !contentHash.valid
    || !isNonemptyString(contentHash.value)
  ) {
    return false;
  }

  const matching = approvalSnapshot.values.filter((record) => {
    if (!approvalRecordIsWellFormed(record, artifacts.value)) {
      return false;
    }
    return (
      ownDataProperty(record, 'artifact_id').value === artifactId.value
      && ownDataProperty(record, 'content_hash').value === contentHash.value
    );
  });
  return matching.length === 1;
}

function isCurrentlyApproved(manifest, node) {
  if (!isPlainObject(node)) {
    return false;
  }
  const status = ownDataProperty(node, 'status');
  return (
    status.valid
    && status.value === 'approved'
    && hasCurrentApproval(manifest, node)
  );
}

function validatedArtifactSnapshot(artifacts, artifactId) {
  if (!Object.hasOwn(artifacts, artifactId)) {
    return null;
  }
  const nodeProperty = ownDataProperty(artifacts, artifactId);
  if (!nodeProperty.valid) {
    return null;
  }
  const node = nodeProperty.value;
  if (!isPlainObject(node)) {
    return null;
  }

  const identity = ownDataProperty(node, 'artifact_id');
  const type = ownDataProperty(node, 'artifact_type');
  const status = ownDataProperty(node, 'status');
  if (
    !identity.valid
    || identity.value !== artifactId
    || !type.valid
    || !VALID_ARTIFACT_TYPES.has(type.value)
    || !status.valid
    || !VALID_ARTIFACT_STATUSES.has(status.value)
  ) {
    return null;
  }

  const normalized = normalizedRelations(node, artifactId);
  if (!normalized.valid) {
    return null;
  }
  return {
    node,
    type: type.value,
    status: status.value,
    relations: normalized.relations,
  };
}

function coverageRelationTypeErrors(artifacts, policy) {
  const errors = [];

  for (const [sourceId] of artifactEntries(artifacts)) {
    const source = validatedArtifactSnapshot(artifacts, sourceId);
    if (source === null) {
      continue;
    }

    if (
      source.status === 'superseded'
      && !policy.constrains_superseded_sources
    ) {
      continue;
    }

    /*
     * All three arms name this track's own types, so no arm can be relaxed
     * for one track and forgotten for another. The light track's topology is
     * the one its materialization emits: the Increment Design satisfies the
     * Intent (as a Test Spec satisfies a requirement), the Tasks materialized
     * from the Design's red bindings satisfy the Intent, and the Intent's
     * forward links read as Design (verification) and Task (implementation).
     */
    const constraints = [];
    if (source.type === policy.coverage_domain) {
      constraints.push(
        ['verified_by', policy.coverage_tests],
        ['implemented_by', policy.coverage_tasks],
      );
    } else if (source.type === policy.coverage_tests) {
      constraints.push(['satisfies', policy.coverage_domain]);
    } else if (source.type === policy.coverage_tasks) {
      constraints.push(['satisfies', policy.coverage_domain]);
    }

    for (const [field, requiredType] of constraints) {
      for (const reference of new Set(source.relations[field])) {
        const target = validatedArtifactSnapshot(artifacts, reference);
        if (target === null) {
          errors.push(
            `${sourceId} ${field} ${reference} must reference an existing valid ${requiredType}`,
          );
        } else if (target.type !== requiredType) {
          errors.push(
            `${sourceId} ${field} ${reference} must reference ${requiredType}`,
          );
        }
      }
    }
  }

  return errors;
}

function coverageArtifactIntegrityErrors(artifacts) {
  const errors = [];
  for (const [artifactId] of artifactEntries(artifacts)) {
    if (validatedArtifactSnapshot(artifacts, artifactId) === null) {
      errors.push(`${artifactId} must be a valid artifact before coverage`);
    }
  }
  return errors;
}

/*
 * additionalCurrentStatuses defaults to none, so every existing caller
 * (designApprovalsPresent below, which gates task executability) is
 * byte-identical to before this parameter existed: it still requires a
 * literally 'approved' node. Only diagnoseManifest's design_approvals
 * invariant (see the comment there) passes a non-default value, and only
 * for the track's own coverage_tests type.
 */
function designApprovalPresent(
  manifest,
  artifacts,
  type,
  additionalCurrentStatuses = [],
) {
  return artifactEntries(artifacts).some(
    ([id, nodeProperty]) => {
      if (!nodeProperty.valid) {
        return false;
      }
      const snapshot = validatedArtifactSnapshot(artifacts, id);
      if (snapshot === null || snapshot.type !== type) {
        return false;
      }
      if (isCurrentlyApproved(manifest, snapshot.node)) {
        return true;
      }
      /*
       * A node in one of the additional statuses still carries its
       * original approval record: content_hash does not change when a
       * later transaction only flips status, so hasCurrentApproval (which
       * never reads status) still matches it.
       */
      return (
        additionalCurrentStatuses.includes(snapshot.status)
        && hasCurrentApproval(manifest, snapshot.node)
      );
    },
  );
}

function designApprovalsPresent(manifest, artifacts) {
  /*
   * A project is on exactly one track, and which one is decided by the same
   * fail-closed evidence every other rule here reads - not by whichever pair
   * happens to be approved. OR-ing the two pairs let an approved increment
   * pair unlock execution while a live, unapproved requirements chain sat
   * beside it; a mixed graph now resolves to the full chain and must satisfy
   * the full chain's pair.
   */
  return resolveTrackTypePolicy(artifacts).design_approvals.every(
    (type) => designApprovalPresent(manifest, artifacts, type),
  );
}

function dependencyCycle(artifacts, relationsById) {
  const color = new Map();

  for (const [start, nodeProperty] of artifactEntries(artifacts)) {
    if (!nodeProperty.valid) {
      continue;
    }
    if (!relationsById.has(start) || color.has(start)) {
      continue;
    }

    const path = [start];
    const pathIndexes = new Map([[start, 0]]);
    color.set(start, 'visiting');
    const stack = [{
      id: start,
      index: 0,
      dependencies: relationsById.get(start).depends_on,
    }];

    while (stack.length > 0) {
      const frame = stack.at(-1);
      if (frame.index >= frame.dependencies.length) {
        stack.pop();
        path.pop();
        pathIndexes.delete(frame.id);
        color.set(frame.id, 'visited');
        continue;
      }

      const dependency = frame.dependencies[frame.index];
      frame.index += 1;
      if (
        !Object.hasOwn(artifacts, dependency)
        || !relationsById.has(dependency)
      ) {
        continue;
      }

      const dependencyColor = color.get(dependency);
      if (dependencyColor === 'visiting') {
        const cycleStart = pathIndexes.get(dependency);
        return [...path.slice(cycleStart), dependency];
      }
      if (dependencyColor === 'visited') {
        continue;
      }

      pathIndexes.set(dependency, path.length);
      path.push(dependency);
      color.set(dependency, 'visiting');
      stack.push({
        id: dependency,
        index: 0,
        dependencies: relationsById.get(dependency).depends_on,
      });
    }
  }

  return null;
}

/*
 * diagnoseManifest is a pure reader: it never writes to the manifest it is
 * handed. In particular the two increment approval gates do NOT persist or
 * patch workflow_state here. An earlier revision derived
 * INTENT_APPROVAL_REQUIRED / DESIGN_APPROVAL_REQUIRED onto the caller's
 * manifest before the checks below ran, which (a) hid
 * WORKFLOW_STATE_INVALID for a garbage persisted state, (b) rewound the
 * state below DESIGN_DERIVATION and so silently skipped the state-gated
 * design-approval and COVERAGE_INCOMPLETE diagnostics whenever a gate was
 * open, and (c) behaved differently on frozen snapshots than on live
 * manifests. The gate state is now computed as a local value on the
 * routing path (lib/router.mjs's routeAuthoringPhase) and reported on the
 * route result only; every check in here keeps reading the PERSISTED
 * workflow_state.
 */
export function diagnoseManifest(manifest) {
  const diagnostics = [];
  const seenMessages = new Set();
  const report = (code, message, blocking = true) => {
    if (!seenMessages.has(message)) {
      seenMessages.add(message);
      diagnostics.push({ code, blocking, message });
    }
  };

  if (!isPlainObject(manifest)) {
    report('MANIFEST_INVALID', 'Manifest must be a plain object');
    return diagnostics;
  }

  const schemaVersion = ownDataProperty(manifest, 'schema_version');
  const projectId = ownDataProperty(manifest, 'project_id');
  const workflowState = ownDataProperty(manifest, 'workflow_state');
  if (!schemaVersion.valid || schemaVersion.value !== '1.0') {
    report('MANIFEST_INVALID', 'schema_version must be 1.0');
  }
  if (!projectId.valid || !isNonemptyString(projectId.value)) {
    report('MANIFEST_INVALID', 'project_id is required');
  }
  if (
    !workflowState.valid
    || !VALID_WORKFLOW_STATES.has(workflowState.value)
  ) {
    report(
      'WORKFLOW_STATE_INVALID',
      `unknown workflow_state ${safeValueDescription(workflowState.value)}`,
    );
  }

  const artifactsProperty = ownDataProperty(manifest, 'artifacts');
  if (
    !artifactsProperty.valid
    || !isPlainObject(artifactsProperty.value)
  ) {
    report(
      'MANIFEST_INVALID',
      'Manifest artifacts must be a plain object',
    );
    reportApprovalLogErrors(
      ownDataProperty(manifest, 'approvals').value,
      undefined,
      (message) => report('APPROVAL_LOG_INVALID', message),
    );
    reportInvalidationLogErrors(
      ownDataProperty(manifest, 'invalidations').value,
      undefined,
      (message) => report('INVALIDATION_LOG_INVALID', message),
    );
    return diagnostics;
  }

  const artifacts = artifactsProperty.value;
  reportApprovalLogErrors(
    ownDataProperty(manifest, 'approvals').value,
    artifacts,
    (message) => report('APPROVAL_LOG_INVALID', message),
  );
  reportInvalidationLogErrors(
    ownDataProperty(manifest, 'invalidations').value,
    artifacts,
    (message) => report('INVALIDATION_LOG_INVALID', message),
  );
  const relationsById = new Map();

  for (const [id, nodeProperty] of artifactEntries(artifacts)) {
    if (!nodeProperty.valid) {
      report('ARTIFACT_INVALID', `${id} must be an own data property`);
      continue;
    }
    const node = nodeProperty.value;
    if (!isPlainObject(node)) {
      report('ARTIFACT_INVALID', `${id} must be a plain object`);
      continue;
    }

    const identity = ownDataProperty(node, 'artifact_id');
    const type = ownDataProperty(node, 'artifact_type');
    const status = ownDataProperty(node, 'status');
    if (!identity.valid) {
      report(
        'ARTIFACT_INVALID',
        `${id} artifact_id must be an own data property`,
      );
    } else if (identity.value !== id) {
      report(
        'ARTIFACT_INVALID',
        `${id} key does not match artifact_id`,
      );
    }
    if (!type.valid) {
      report(
        'ARTIFACT_INVALID',
        `${id} artifact_type must be an own data property`,
      );
    } else if (!VALID_ARTIFACT_TYPES.has(type.value)) {
      report(
        'ARTIFACT_INVALID',
        `${id} has unknown artifact_type ${safeValueDescription(type.value)}`,
      );
    }
    if (!status.valid) {
      report(
        'ARTIFACT_INVALID',
        `${id} status must be an own data property`,
      );
    } else if (!VALID_ARTIFACT_STATUSES.has(status.value)) {
      report(
        'ARTIFACT_INVALID',
        `${id} has unknown status ${safeValueDescription(status.value)}`,
      );
    }

    const { relations } = normalizedRelations(
      node,
      id,
      (message) => report('RELATION_INVALID', message),
    );
    relationsById.set(id, relations);

    const missing = new Set(
      allRefs(relations).filter(
        (reference) => !Object.hasOwn(artifacts, reference),
      ),
    );
    for (const reference of [...missing].sort()) {
      report(
        'MISSING_REFERENCE',
        `${id} has missing reference ${reference}`,
      );
    }

    if (
      status.valid
      && status.value === 'in-progress'
      && allRefs(relations).some(
        (reference) => {
          if (!Object.hasOwn(artifacts, reference)) {
            return false;
          }
          const referencedNode = ownDataProperty(artifacts, reference);
          if (
            !referencedNode.valid
            || !isPlainObject(referencedNode.value)
          ) {
            return false;
          }
          const referencedStatus = ownDataProperty(
            referencedNode.value,
            'status',
          );
          return referencedStatus.valid
            && referencedStatus.value === 'stale';
        },
      )
    ) {
      report(
        'STALE_REFERENCE_IN_PROGRESS',
        `${id} is in-progress with a stale reference`,
      );
    }

    if (
      type.valid
      && APPROVAL_GATED_ARTIFACT_TYPES.includes(type.value)
      && status.valid
      && status.value === 'approved'
      && !hasCurrentApproval(manifest, node)
    ) {
      report(
        'APPROVAL_INTEGRITY_INVALID',
        `${id} approved status requires a current approval for its content_hash`,
      );
    }

    if (type.valid && type.value === 'task' && status.valid) {
      const descriptor = Object.getOwnPropertyDescriptor(
        node,
        'blocked_reason',
      );
      const hasValidReason = (
        descriptor !== undefined
        && Object.hasOwn(descriptor, 'value')
        && isNonemptyString(descriptor.value)
      );
      if (status.value === 'blocked' && !hasValidReason) {
        report(
          'TASK_BLOCK_REASON_INVALID',
          `${id} blocked status requires an own nonempty blocked_reason`,
        );
      } else if (status.value !== 'blocked' && descriptor !== undefined) {
        report(
          'TASK_BLOCK_REASON_INVALID',
          `${id} non-blocked status must not retain blocked_reason`,
        );
      }
    }
  }

  const trackPolicy = resolveTrackTypePolicy(artifacts);
  const coverageTypeErrors = coverageRelationTypeErrors(
    artifacts,
    trackPolicy,
  );
  for (const message of coverageTypeErrors) {
    report('RELATION_TYPE_INVALID', message);
  }

  const cycle = dependencyCycle(artifacts, relationsById);
  if (cycle) {
    report(
      'DEPENDENCY_CYCLE',
      `dependency cycle: ${cycle.join(' -> ')}`,
    );
  }

  const stateIndex = WORKFLOW_ORDER.indexOf(workflowState.value);
  const designIndex = WORKFLOW_ORDER.indexOf('DESIGN_DERIVATION');
  if (stateIndex >= designIndex) {
    /*
     * Design derivation and everything past it requires this track's own
     * approved pair: requirements + architecture on the full chain,
     * Increment Intent + Increment Design on the light track. Both pairs are
     * hash-bound current approvals (isCurrentlyApproved), so neither track
     * can advance on an approval that no longer binds the artifact's bytes.
     *
     * The full chain's pair never includes 'test-spec' (its own
     * coverage_tests type), because finalizeDelivery is the one transaction
     * that moves a gated type off 'approved', and it only ever targets
     * coverage_tests. The light track's pair DOES include 'increment-design'
     * - its own coverage_tests type - because the Increment Design plays
     * both roles (settled decision: it is both a gated design document and
     * the DSN finalization marks 'verified', the structural analog of the
     * Test Spec). So for exactly this track's coverage_tests type, a
     * currently 'verified' node also satisfies the invariant: verification
     * does not change content_hash, so its original approval record still
     * binds it (designApprovalPresent's hasCurrentApproval read does not
     * consult status). Every other design_approvals type keeps requiring a
     * literally 'approved' node, unchanged.
     */
    for (const type of trackPolicy.design_approvals) {
      const approved = designApprovalPresent(
        manifest,
        artifacts,
        type,
        type === trackPolicy.coverage_tests ? ['verified'] : [],
      );
      if (!approved) {
        report(
          'DESIGN_APPROVAL_REQUIRED',
          `${type} approval is required before design derivation`,
          false,
        );
      }
    }
  }

  if (
    coverageTypeErrors.length === 0
    && ['VERIFYING', 'DELIVERED'].includes(workflowState.value)
  ) {
    const result = coverage(manifest);
    if (result.requirements !== result.verified) {
      report(
        'COVERAGE_INCOMPLETE',
        'all requirements must have verified tests',
        false,
      );
    }
    if (result.requirements !== result.implemented) {
      report(
        'COVERAGE_INCOMPLETE',
        'all requirements must have completed tasks',
        false,
      );
    }
  }

  return diagnostics;
}

export function validateManifest(manifest) {
  return diagnoseManifest(manifest).map(
    (diagnostic) => diagnostic.message,
  );
}

function throwFirstLogError(log, artifacts, reportErrors, fallback) {
  let firstError;
  reportErrors(log, artifacts, (message) => {
    firstError ??= message;
  });
  if (firstError !== undefined) {
    throw new Error(firstError);
  }
  if (!Object.isExtensible(log)) {
    throw new Error(`${fallback} must be appendable`);
  }
  const lengthDescriptor = Object.getOwnPropertyDescriptor(log, 'length');
  if (lengthDescriptor?.writable !== true) {
    throw new Error(`${fallback} must be appendable`);
  }
}

function appendAuditRecord(log, record) {
  const index = log.length;
  try {
    Object.defineProperty(log, String(index), {
      configurable: true,
      enumerable: true,
      value: record,
      writable: true,
    });
  } catch (error) {
    try {
      delete log[index];
      log.length = index;
    } catch {
      // Preserve the original append error.
    }
    throw error;
  }

  return () => {
    delete log[index];
    log.length = index;
  };
}

function requireWritableStatus(node, artifactId) {
  const descriptor = Object.getOwnPropertyDescriptor(node, 'status');
  if (
    descriptor === undefined
    || !Object.hasOwn(descriptor, 'value')
    || descriptor.writable !== true
  ) {
    throw new Error(`Artifact ${artifactId} status must be writable`);
  }
}

export function approveArtifact(
  manifest,
  artifactId,
  approvedBy,
  reason,
) {
  if (!isPlainObject(manifest)) {
    throw new Error('Manifest must be a plain object');
  }
  const artifactsProperty = ownDataProperty(manifest, 'artifacts');
  const approvalsProperty = ownDataProperty(manifest, 'approvals');
  const invalidationsProperty = ownDataProperty(
    manifest,
    'invalidations',
  );
  if (
    !artifactsProperty.valid
    || !isPlainObject(artifactsProperty.value)
  ) {
    throw new Error('Manifest artifacts must be a plain object');
  }
  const artifacts = artifactsProperty.value;
  throwFirstLogError(
    approvalsProperty.value,
    artifacts,
    reportApprovalLogErrors,
    'Manifest approvals',
  );
  throwFirstLogError(
    invalidationsProperty.value,
    artifacts,
    reportInvalidationLogErrors,
    'Manifest invalidations',
  );
  const approvals = approvalsProperty.value;
  if (!isArtifactId(artifactId)) {
    throw new Error('artifact_id is invalid');
  }
  if (!Object.hasOwn(artifacts, artifactId)) {
    throw new Error(`Unknown artifact: ${artifactId}`);
  }

  const nodeProperty = ownDataProperty(artifacts, artifactId);
  if (!nodeProperty.valid) {
    throw new Error(`${artifactId} must be an own data property`);
  }
  const node = nodeProperty.value;
  if (!isPlainObject(node)) {
    throw new Error(`Artifact ${artifactId} must be a plain object`);
  }
  const identity = ownDataProperty(node, 'artifact_id');
  const type = ownDataProperty(node, 'artifact_type');
  const status = ownDataProperty(node, 'status');
  const contentHash = ownDataProperty(node, 'content_hash');
  if (!identity.valid) {
    throw new Error(`${artifactId} artifact_id must be an own data property`);
  }
  if (identity.value !== artifactId) {
    throw new Error(`${artifactId} key does not match artifact_id`);
  }
  if (!isNonemptyString(approvedBy)) {
    throw new Error('approved_by must be a nonempty string');
  }
  if (!isNonemptyString(reason)) {
    throw new Error('approval reason must be a nonempty string');
  }
  if (
    !type.valid
    || !APPROVAL_GATED_ARTIFACT_TYPES.includes(type.value)
  ) {
    throw new Error(
      'Only requirements, architecture, increment-intent, and '
        + 'increment-design use design approval',
    );
  }
  if (
    !status.valid
    || !['draft', 'approval-required'].includes(status.value)
  ) {
    throw new Error(
      `${artifactId} cannot be approved from status ${
        safeValueDescription(status.value)
      }`,
    );
  }
  if (!contentHash.valid || !isContentHash(contentHash.value)) {
    throw new Error(`${artifactId} content_hash is invalid`);
  }

  const relationError = [];
  normalizedRelations(node, artifactId, (message) => {
    relationError.push(message);
  });
  if (relationError.length > 0) {
    throw new Error(relationError[0]);
  }
  requireWritableStatus(node, artifactId);

  const approval = {
    artifact_id: artifactId,
    approved_by: approvedBy,
    reason,
    content_hash: contentHash.value,
  };
  const rollbackAudit = appendAuditRecord(approvals, approval);
  try {
    node.status = 'approved';
  } catch (error) {
    rollbackAudit();
    throw error;
  }
  return node;
}

function relationMapForMutation(artifacts) {
  const relationsById = new Map();

  for (const [id, nodeProperty] of artifactEntries(artifacts)) {
    if (!isArtifactId(id)) {
      throw new Error('Manifest artifact key is invalid');
    }
    if (!nodeProperty.valid) {
      throw new Error(`${id} must be an own data property`);
    }
    const node = nodeProperty.value;
    if (!isPlainObject(node)) {
      throw new Error(`Artifact ${id} must be a plain object`);
    }
    const identity = ownDataProperty(node, 'artifact_id');
    const type = ownDataProperty(node, 'artifact_type');
    const status = ownDataProperty(node, 'status');
    if (!identity.valid) {
      throw new Error(`${id} artifact_id must be an own data property`);
    }
    if (identity.value !== id) {
      throw new Error(`${id} key does not match artifact_id`);
    }
    if (!type.valid) {
      throw new Error(`${id} artifact_type must be an own data property`);
    }
    if (!VALID_ARTIFACT_TYPES.has(type.value)) {
      throw new Error(
        `${id} has unknown artifact_type ${safeValueDescription(type.value)}`,
      );
    }
    if (!status.valid) {
      throw new Error(`${id} status must be an own data property`);
    }
    if (!VALID_ARTIFACT_STATUSES.has(status.value)) {
      throw new Error(
        `${id} has unknown status ${safeValueDescription(status.value)}`,
      );
    }

    let relationError;
    const { relations } = normalizedRelations(node, id, (message) => {
      relationError ??= message;
    });
    if (relationError !== undefined) {
      throw new Error(relationError);
    }
    if (status.value !== 'stale') {
      requireWritableStatus(node, id);
    }
    relationsById.set(id, relations);
  }

  return relationsById;
}

export function invalidateArtifact(manifest, artifactId, reason) {
  if (!isPlainObject(manifest)) {
    throw new Error('Manifest must be a plain object');
  }
  const artifactsProperty = ownDataProperty(manifest, 'artifacts');
  const approvalsProperty = ownDataProperty(manifest, 'approvals');
  const invalidationsProperty = ownDataProperty(manifest, 'invalidations');
  if (
    !artifactsProperty.valid
    || !isPlainObject(artifactsProperty.value)
  ) {
    throw new Error('Manifest artifacts must be a plain object');
  }
  const artifacts = artifactsProperty.value;
  const invalidations = invalidationsProperty.value;
  if (!isArtifactId(artifactId)) {
    throw new Error('artifact_id is invalid');
  }
  if (!Object.hasOwn(artifacts, artifactId)) {
    throw new Error(`Unknown artifact: ${artifactId}`);
  }
  if (!isNonemptyString(reason)) {
    throw new Error('Invalidation reason must be a nonempty string');
  }
  throwFirstLogError(
    approvalsProperty.value,
    artifacts,
    reportApprovalLogErrors,
    'Manifest approvals',
  );
  throwFirstLogError(
    invalidations,
    artifacts,
    reportInvalidationLogErrors,
    'Manifest invalidations',
  );

  const relationsById = relationMapForMutation(artifacts);
  const reverseReferences = new Map(
    artifactEntries(artifacts).map(([id]) => [id, new Set()]),
  );

  for (const [candidateId] of artifactEntries(artifacts)) {
    for (const reference of allRefs(relationsById.get(candidateId))) {
      if (Object.hasOwn(artifacts, reference)) {
        reverseReferences.get(reference).add(candidateId);
      }
    }
  }

  const queue = [artifactId];
  const queued = new Set(queue);
  const changed = [];

  for (let index = 0; index < queue.length; index += 1) {
    const current = queue[index];
    const currentNode = artifacts[current];
    if (currentNode.status !== 'stale') {
      changed.push(current);
    }

    for (const candidate of reverseReferences.get(current)) {
      if (!queued.has(candidate)) {
        queued.add(candidate);
        queue.push(candidate);
      }
    }
  }

  const rollbackAudit = appendAuditRecord(invalidations, {
    source: artifactId,
    reason,
    affected: changed,
  });
  const priorStatuses = new Map(
    changed.map(
      (id) => [id, ownDataProperty(artifacts[id], 'status').value],
    ),
  );
  const mutated = [];
  try {
    for (const id of changed) {
      artifacts[id].status = 'stale';
      mutated.push(id);
    }
  } catch (error) {
    for (const id of mutated) {
      artifacts[id].status = priorStatuses.get(id);
    }
    rollbackAudit();
    throw error;
  }
  return changed;
}

export function executableTasks(manifest, statuses = ['ready']) {
  if (
    !Array.isArray(statuses)
    || statuses.length === 0
    || statuses.some(
      (status) => (
        typeof status !== 'string'
        || !VALID_ARTIFACT_STATUSES.has(status)
      ),
    )
  ) {
    return [];
  }
  const executableStatuses = new Set(statuses);
  if (!isPlainObject(manifest)) {
    return [];
  }
  const artifactsProperty = ownDataProperty(manifest, 'artifacts');
  const approvalsProperty = ownDataProperty(manifest, 'approvals');
  const invalidationsProperty = ownDataProperty(
    manifest,
    'invalidations',
  );
  const approvalSnapshot = ordinaryArraySnapshot(approvalsProperty.value);
  const invalidationSnapshot = ordinaryArraySnapshot(
    invalidationsProperty.value,
  );
  const artifacts = artifactsProperty.value;
  if (
    !artifactsProperty.valid
    || !isPlainObject(artifactsProperty.value)
    || !approvalsProperty.valid
    || !approvalSnapshot.valid
    || !approvalSnapshot.values.every(
      (record) => approvalRecordIsWellFormed(record, artifacts),
    )
    || !invalidationsProperty.valid
    || !invalidationSnapshot.valid
    || !invalidationSnapshot.values.every(
      (record) => invalidationRecordIsWellFormed(record, artifacts),
    )
  ) {
    return [];
  }

  if (!designApprovalsPresent(manifest, artifacts)) {
    return [];
  }

  const ready = [];
  for (const [id] of artifactEntries(artifacts)) {
    const task = validatedArtifactSnapshot(artifacts, id);
    if (
      task === null
      || task.type !== 'task'
      || !executableStatuses.has(task.status)
    ) {
      continue;
    }

    if (taskDependenciesAreExecutable(manifest, task.node)) {
      ready.push(task.node);
    }
  }

  return ready.sort(
    (left, right) => left.artifact_id.localeCompare(right.artifact_id),
  );
}

export function taskDependenciesAreExecutable(manifest, taskNode) {
  if (!isPlainObject(manifest) || !isPlainObject(taskNode)) {
    return false;
  }
  const artifactsProperty = ownDataProperty(manifest, 'artifacts');
  const approvalsProperty = ownDataProperty(manifest, 'approvals');
  const invalidationsProperty = ownDataProperty(manifest, 'invalidations');
  if (
    !artifactsProperty.valid
    || !isPlainObject(artifactsProperty.value)
    || !approvalsProperty.valid
    || !invalidationsProperty.valid
  ) return false;
  const artifacts = artifactsProperty.value;
  const approvalSnapshot = ordinaryArraySnapshot(approvalsProperty.value);
  const invalidationSnapshot = ordinaryArraySnapshot(invalidationsProperty.value);
  if (
    !approvalSnapshot.valid
    || !approvalSnapshot.values.every(
      (record) => approvalRecordIsWellFormed(record, artifacts),
    )
    || !invalidationSnapshot.valid
    || !invalidationSnapshot.values.every(
      (record) => invalidationRecordIsWellFormed(record, artifacts),
    )
    || !designApprovalsPresent(manifest, artifacts)
  ) return false;

  const identity = ownDataProperty(taskNode, 'artifact_id');
  if (!identity.valid || !isArtifactId(identity.value)) return false;
  const task = validatedArtifactSnapshot(artifacts, identity.value);
  if (task === null || task.type !== 'task') return false;
  const references = allRefs(task.relations);
  const referenced = new Map();
  for (const reference of new Set(references)) {
    const snapshot = validatedArtifactSnapshot(artifacts, reference);
    if (snapshot === null || snapshot.status === 'stale') return false;
    referenced.set(reference, snapshot);
  }

  for (const dependency of task.relations.depends_on) {
    const target = referenced.get(dependency);
    const allowedStatuses = TASK_DEPENDENCY_STATUS_POLICY[target.type];
    if (
      allowedStatuses === undefined
      || !allowedStatuses.includes(target.status)
    ) return false;
    if (
      APPROVAL_GATED_ARTIFACT_TYPES.includes(target.type)
      && !isCurrentlyApproved(manifest, target.node)
    ) return false;
  }
  for (const reference of references) {
    const target = referenced.get(reference);
    if (
      APPROVAL_GATED_ARTIFACT_TYPES.includes(target.type)
      && !isCurrentlyApproved(manifest, target.node)
    ) return false;
  }
  return true;
}

export function readyTasks(manifest) {
  return executableTasks(manifest, ['ready']);
}

function typedReferences(artifacts, relations, field, artifactType) {
  return [...new Set(relations[field])].filter((reference) => {
    const snapshot = validatedArtifactSnapshot(artifacts, reference);
    return (
      snapshot !== null
      && snapshot.type === artifactType
      && snapshot.status !== 'superseded'
    );
  });
}

function addReverseCoverage(reverseCoverage, requirementId, artifactId) {
  if (!reverseCoverage.has(requirementId)) {
    reverseCoverage.set(requirementId, []);
  }
  reverseCoverage.get(requirementId).push(artifactId);
}

export function coverage(manifest) {
  const empty = {
    requirements: 0,
    with_tests: 0,
    with_tasks: 0,
    verified: 0,
    implemented: 0,
  };
  if (!isPlainObject(manifest)) {
    return empty;
  }
  const artifactsProperty = ownDataProperty(manifest, 'artifacts');
  if (
    !artifactsProperty.valid
    || !isPlainObject(artifactsProperty.value)
  ) {
    return empty;
  }

  const artifacts = artifactsProperty.value;
  const coverageIntegrityErrors = coverageArtifactIntegrityErrors(artifacts);
  if (coverageIntegrityErrors.length > 0) {
    throw new Error(
      `Coverage artifact is invalid: ${coverageIntegrityErrors.join('; ')}`,
    );
  }
  /*
   * The coverage domain and the two artifact classes that cover it are the
   * track's, not the full chain's: Increment Intents covered by the
   * Increment Designs that bind their acceptances and by the Tasks
   * materialized from those bindings. The result keys stay the full chain's
   * so every consumer (finalize-delivery, the router's verification and
   * delivery routes) keeps reading the same shape.
   */
  const policy = resolveTrackTypePolicy(artifacts);
  const coverageTypeErrors = coverageRelationTypeErrors(artifacts, policy);
  if (coverageTypeErrors.length > 0) {
    throw new Error(
      `Coverage relation type is incompatible: ${coverageTypeErrors.join('; ')}`,
    );
  }

  const reverseTests = new Map();
  const reverseTasks = new Map();
  for (const [id] of artifactEntries(artifacts)) {
    const source = validatedArtifactSnapshot(artifacts, id);
    if (
      source === null
      || source.status === 'superseded'
      || ![policy.coverage_tests, policy.coverage_tasks].includes(source.type)
    ) {
      continue;
    }
    const reverseCoverage = source.type === policy.coverage_tests
      ? reverseTests
      : reverseTasks;
    for (const requirementId of new Set(source.relations.satisfies)) {
      const target = validatedArtifactSnapshot(artifacts, requirementId);
      if (target !== null && target.type === policy.coverage_domain) {
        addReverseCoverage(reverseCoverage, requirementId, id);
      }
    }
  }

  const requirements = artifactEntries(artifacts)
    .map(([id]) => validatedArtifactSnapshot(artifacts, id))
    .filter(
      (snapshot) => (
        snapshot !== null
        && snapshot.type === policy.coverage_domain
        && snapshot.status !== 'superseded'
      ),
    );

  const result = { ...empty, requirements: requirements.length };
  for (const requirement of requirements) {
    const requirementId = ownDataProperty(
      requirement.node,
      'artifact_id',
    ).value;
    const tests = [...new Set([
      ...typedReferences(
        artifacts,
        requirement.relations,
        'verified_by',
        policy.coverage_tests,
      ),
      ...(reverseTests.get(requirementId) ?? []),
    ])];
    const tasks = [...new Set([
      ...typedReferences(
        artifacts,
        requirement.relations,
        'implemented_by',
        policy.coverage_tasks,
      ),
      ...(reverseTasks.get(requirementId) ?? []),
    ])];

    if (tests.length > 0) {
      result.with_tests += 1;
    }
    if (tasks.length > 0) {
      result.with_tasks += 1;
    }
    if (
      requirement.status !== 'stale'
      && tests.length > 0
      && tests.every(
        (id) => validatedArtifactSnapshot(artifacts, id).status === 'verified',
      )
    ) {
      result.verified += 1;
    }
    if (
      requirement.status !== 'stale'
      && tasks.length > 0
      && tasks.every(
        (id) => (
          validatedArtifactSnapshot(artifacts, id).status === 'completed'
        ),
      )
    ) {
      result.implemented += 1;
    }
  }

  return result;
}
