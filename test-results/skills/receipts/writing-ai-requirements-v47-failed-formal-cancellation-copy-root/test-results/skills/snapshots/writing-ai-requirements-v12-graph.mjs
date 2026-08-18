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

  return (
    approvalSnapshot.values.some(
      (record) => {
        if (!approvalRecordIsWellFormed(record, artifacts.value)) {
          return false;
        }
        return (
          ownDataProperty(record, 'artifact_id').value === artifactId.value
          && ownDataProperty(record, 'content_hash').value
            === contentHash.value
        );
      },
    )
  );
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

function designApprovalPresent(manifest, artifacts, type) {
  return artifactEntries(artifacts).some(
    ([id, nodeProperty]) => {
      if (!nodeProperty.valid) {
        return false;
      }
      const snapshot = validatedArtifactSnapshot(artifacts, id);
      return (
        snapshot !== null
        && snapshot.type === type
        && isCurrentlyApproved(manifest, snapshot.node)
      );
    },
  );
}

function designApprovalsPresent(manifest, artifacts) {
  return ['requirements', 'architecture'].every(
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
      && ['requirements', 'architecture'].includes(type.value)
      && status.valid
      && status.value === 'approved'
      && !hasCurrentApproval(manifest, node)
    ) {
      report(
        'APPROVAL_INTEGRITY_INVALID',
        `${id} approved status requires a current approval for its content_hash`,
      );
    }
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
    for (const type of ['requirements', 'architecture']) {
      const approved = designApprovalPresent(manifest, artifacts, type);
      if (!approved) {
        report(
          'DESIGN_APPROVAL_REQUIRED',
          `${type} approval is required before design derivation`,
          false,
        );
      }
    }
  }

  if (['VERIFYING', 'DELIVERED'].includes(workflowState.value)) {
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
    || !['requirements', 'architecture'].includes(type.value)
  ) {
    throw new Error(
      'Only requirements and architecture use design approval',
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

    const { node, relations } = task;
    const references = allRefs(relations);
    const referenced = new Map();
    let referencesAreValid = true;
    for (const reference of new Set(references)) {
      const snapshot = validatedArtifactSnapshot(artifacts, reference);
      if (snapshot === null) {
        referencesAreValid = false;
        break;
      }
      referenced.set(reference, snapshot);
    }
    if (!referencesAreValid) {
      continue;
    }
    if (
      relations.depends_on.some(
        (dependency) => !['approved', 'completed', 'verified'].includes(
          referenced.get(dependency).status,
        ),
      )
    ) {
      continue;
    }
    if (
      references.some(
        (reference) => referenced.get(reference).status === 'stale',
      )
    ) {
      continue;
    }
    if (
      references.some((reference) => {
        const target = referenced.get(reference);
        return (
          ['requirements', 'architecture'].includes(target.type)
          && !isCurrentlyApproved(manifest, target.node)
        );
      })
    ) {
      continue;
    }

    ready.push(node);
  }

  return ready.sort(
    (left, right) => left.artifact_id.localeCompare(right.artifact_id),
  );
}

export function readyTasks(manifest) {
  return executableTasks(manifest, ['ready']);
}

function typedReferences(artifacts, relations, field, artifactType) {
  return [...new Set(relations[field])].filter((reference) => {
    const snapshot = validatedArtifactSnapshot(artifacts, reference);
    return snapshot !== null && snapshot.type === artifactType;
  });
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
  const requirements = artifactEntries(artifacts)
    .map(([id]) => validatedArtifactSnapshot(artifacts, id))
    .filter(
      (snapshot) => (
        snapshot !== null
        && snapshot.type === 'requirements'
        && snapshot.status !== 'superseded'
      ),
    );

  const result = { ...empty, requirements: requirements.length };
  for (const requirement of requirements) {
    const tests = typedReferences(
      artifacts,
      requirement.relations,
      'verified_by',
      'test-spec',
    );
    const tasks = typedReferences(
      artifacts,
      requirement.relations,
      'implemented_by',
      'task',
    );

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
