import path from 'node:path';
import { isDeepStrictEqual, types as utilTypes } from 'node:util';

import {
  canonicalizeJcs,
  getRegisteredArtifactMachine,
  projectRegisteredArtifact,
  APPROVAL_BEARING_ARTIFACT_TYPES,
  resolveApprovalLocator,
  resolveContentLocator,
} from './artifact-catalog.mjs';
import {
  planningUpstreamVerificationAuthority,
  selectAuthoringUpstreamArtifactIds,
} from './authoring-phase-policy.mjs';
import {
  assertExecutableAuthorityReceipt,
  resolveExecutableObservation,
} from './executable-authority.mjs';
import { assertValidManifestSnapshot } from './manifest.mjs';
import { assertSafeRepositoryPath } from './path-safety.mjs';

const ROOT_KEYS = Object.freeze([
  'schema_version', 'artifact_type', 'execution_plan_id', 'upstream_artifacts',
  'id_ledger', 'evidence_sources', 'tasks', 'coverage', 'blocking_unknowns',
]);
const TASK_KEYS = Object.freeze([
  'artifact_id', 'task_id', 'title', 'dependency_ids', 'upstream_bindings',
  'preconditions', 'authorized_writes', 'red', 'green', 'verifications',
  'resource_claims', 'rollback', 'completion_evidence', 'source_refs',
  'requirement_refs', 'design_refs', 'test_refs',
]);
const COMMAND_KEYS = Object.freeze([
  'executable', 'arguments', 'working_directory', 'executable_source_id',
]);
const QUALIFIED_KEYS = Object.freeze(['artifact_id', 'record_id']);
const HASH_PATTERN = /^sha256:[a-f0-9]{64}$/;
const PLAN_ID_PATTERN = /^PLAN-[A-Z]{3}-[0-9]{3}$/;
const TASK_ID_PATTERN = /^TSK-[0-9]{6}$/;
const TASK_ARTIFACT_ID_PATTERN = /^TASK-[A-Z0-9]+-[0-9]{3}$/;
const SOURCE_ID_PATTERN = /^SRC-[0-9]{6}$/;
const UNKNOWN_ID_PATTERN = /^UNK-[0-9]{6}$/;
const LOCAL_ID_PATTERN = /^(SRC|TSK|UNK)-([0-9]{6})$/;
const DESIGN_PREFIX_KINDS = Object.freeze({
  LAY: 'source-layout',
  FIL: 'file-change',
  SYM: 'symbol-change',
  SIG: 'signature',
  BEH: 'behavior',
  STA: 'state-transition',
  ERR: 'error-mapping',
  TXN: 'transaction-rule',
  DEP: 'dependency-change',
  SEC: 'security-boundary',
  OBS: 'observability-change',
  MIG: 'migration-rule',
  CON: 'concurrency-rule',
});
const DESIGN_KINDS = new Set(Object.values(DESIGN_PREFIX_KINDS));
const FULL_CHAIN_ONLY_ARTIFACT_TYPES = new Set([
  'requirements', 'architecture', 'high-level-design', 'detailed-design',
  'test-spec',
]);
const FULL_TRACK_AUTHORITY = Object.freeze({
  track: 'full',
  bindings: new Map(),
});
/*
 * The repository root as a command working directory. The shared
 * repository-relative path rule set has no token for the root - it rejects
 * `.` along with every traversal segment - so the light track pins this one
 * literal by identity instead of parsing it as a path, which is strictly
 * narrower than the rule it replaces.
 */
const REPOSITORY_ROOT_WORKING_DIRECTORY = '.';

function deepFreeze(value, seen = new Set()) {
  if (value === null || typeof value !== 'object' || seen.has(value)) return value;
  seen.add(value);
  for (const key of Reflect.ownKeys(value)) deepFreeze(value[key], seen);
  return Object.freeze(value);
}

function ownDataValue(object, key, label) {
  const descriptor = Object.getOwnPropertyDescriptor(object, key);
  if (
    descriptor === undefined
    || !descriptor.enumerable
    || !Object.hasOwn(descriptor, 'value')
  ) throw new TypeError(`${label}.${key} must be an enumerable data property`);
  return descriptor.value;
}

function assertExactKeys(value, expected, label) {
  if (
    value === null
    || typeof value !== 'object'
    || Array.isArray(value)
    || utilTypes.isProxy(value)
    || Object.getPrototypeOf(value) !== Object.prototype
  ) throw new TypeError(`${label} must be an ordinary object`);
  const keys = Reflect.ownKeys(value);
  if (
    keys.length !== expected.length
    || keys.some((key) => typeof key !== 'string' || !expected.includes(key))
  ) throw new Error(`${label} has an invalid closed shape`);
  for (const key of expected) ownDataValue(value, key, label);
}

function assertDenseArray(value, label, { nonempty = false } = {}) {
  if (!Array.isArray(value) || utilTypes.isProxy(value)) {
    throw new TypeError(`${label} must be an ordinary array`);
  }
  const keys = Reflect.ownKeys(value);
  if (
    Object.getPrototypeOf(value) !== Array.prototype
    || keys.length !== value.length + 1
    || keys.at(-1) !== 'length'
  ) throw new TypeError(`${label} must be a dense ordinary array`);
  for (let index = 0; index < value.length; index += 1) {
    if (keys[index] !== String(index)) {
      throw new TypeError(`${label} must be a dense ordinary array`);
    }
    ownDataValue(value, String(index), label);
  }
  if (nonempty && value.length === 0) {
    throw new Error(`${label} must contain at least one value`);
  }
}

function assertString(value, label) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new TypeError(`${label} must be a nonempty string`);
  }
}

function assertStringArray(value, label, options = {}) {
  assertDenseArray(value, label, options);
  for (const item of value) assertString(item, `${label} item`);
  if (new Set(value).size !== value.length) {
    throw new Error(`${label} must contain unique values`);
  }
}

function assertUniqueJsonArray(value, label, options = {}) {
  assertDenseArray(value, label, options);
  const keys = value.map((item) => canonicalizeJcs(item));
  if (new Set(keys).size !== keys.length) {
    throw new Error(`${label} must contain unique values`);
  }
}

function refKey(ref) {
  return `${ref.artifact_id}#${ref.record_id}`;
}

function assertQualifiedReference(ref, label) {
  assertExactKeys(ref, QUALIFIED_KEYS, label);
  assertString(ref.artifact_id, `${label}.artifact_id`);
  assertString(ref.record_id, `${label}.record_id`);
}

function assertQualifiedArray(value, label, options = {}) {
  assertUniqueJsonArray(value, label, options);
  for (const ref of value) assertQualifiedReference(ref, `${label} item`);
}

function assertHash(value, label) {
  if (typeof value !== 'string' || !HASH_PATTERN.test(value)) {
    throw new Error(`${label} must be a SHA-256 content hash`);
  }
}

function assertLocalLedgerId(id, prefix, ledger, retiredIds, label) {
  const pattern = prefix === 'PLAN'
    ? PLAN_ID_PATTERN
    : new RegExp(`^${prefix}-[0-9]{6}$`);
  if (typeof id !== 'string' || !pattern.test(id)) {
    throw new Error(`${label} has an invalid ${prefix} identity`);
  }
  const suffix = Number(id.slice(id.lastIndexOf('-') + 1));
  if (suffix > ledger[prefix]) throw new Error(`${label} exceeds its ${prefix} high-water mark`);
  if (retiredIds.has(id)) throw new Error(`${label} reuses an active retired ID`);
}

function projectionAuthority(request, manifestProjectId, label) {
  assertExactKeys(
    request,
    ['sourceBytes', 'manifestNodeSnapshot'],
    label,
  );
  return projectRegisteredArtifact({
    sourceBytes: request.sourceBytes,
    manifestNodeSnapshot: request.manifestNodeSnapshot,
    manifestProjectId,
  });
}

function validateUpstreamAuthority(machine, requests, manifestSnapshot) {
  assertDenseArray(requests, 'Execution Plan registeredUpstreams', { nonempty: true });
  const expectedArtifactIds = selectAuthoringUpstreamArtifactIds(
    manifestSnapshot,
    'planning-ai-execution',
  );
  if (requests.length !== expectedArtifactIds.length) {
    throw new Error('Execution Plan registered upstreams do not equal the phase-policy set');
  }
  const receipts = [];
  const projections = new Map();
  for (let index = 0; index < requests.length; index += 1) {
    const expectedArtifactId = expectedArtifactIds[index];
    const manifestNode = manifestSnapshot.artifacts[expectedArtifactId];
    const receipt = projectionAuthority(
      requests[index],
      manifestSnapshot.project_id,
      `Execution Plan registered upstream ${index}`,
    );
    if (!isDeepStrictEqual(
      requests[index].manifestNodeSnapshot,
      manifestNode,
    )) {
      throw new Error(
        `Execution Plan registered upstream ${index} does not equal its exact Manifest node`,
      );
    }
    const projection = receipt.projection;
    if (projection.artifact_id !== expectedArtifactId) {
      throw new Error('Execution Plan registered upstream order violates phase policy');
    }
    if (projections.has(projection.artifact_id)) {
      throw new Error(`Duplicate registered upstream authority: ${projection.artifact_id}`);
    }
    if (projection.artifact_type === 'execution-plan') {
      throw new Error('An Execution Plan cannot be its own registered upstream');
    }
    receipts.push(receipt);
    projections.set(projection.artifact_id, receipt);
  }

  assertDenseArray(machine.upstream_artifacts, 'Execution Plan upstream_artifacts', {
    nonempty: true,
  });
  /*
   * A Machine Plan's upstream_artifacts snapshot is frozen at authoring
   * time, long before delivery is possible, so any entry for this track's
   * verification-authority type always recorded that row's own
   * gate-satisfied effective_status ('ready' for a Test Spec, 'approved'
   * for an Increment Design - see planningUpstreamVerificationAuthority).
   * Once finalizeDelivery has since marked that same artifact 'verified'
   * (only reachable once workflow_state is DELIVERED), the live projection
   * legitimately disagrees with the frozen snapshot; every other type and
   * every other status transition still requires an exact match.
   */
  const verificationAuthority = manifestSnapshot.workflow_state === 'DELIVERED'
    ? planningUpstreamVerificationAuthority(manifestSnapshot)
    : undefined;
  const expected = receipts.map(({ projection }) => ({
    artifact_id: projection.artifact_id,
    artifact_type: projection.artifact_type,
    status: (
      verificationAuthority !== undefined
      && projection.artifact_type === verificationAuthority.artifact_type
      && projection.effective_status === 'verified'
    ) ? verificationAuthority.effective_status : projection.effective_status,
    content_hash: projection.artifact_content_hash,
  }));
  for (const [index, upstream] of machine.upstream_artifacts.entries()) {
    assertExactKeys(
      upstream,
      ['artifact_id', 'artifact_type', 'status', 'content_hash'],
      `Execution Plan upstream ${index}`,
    );
    for (const key of ['artifact_id', 'artifact_type', 'status']) {
      assertString(upstream[key], `Execution Plan upstream ${index}.${key}`);
    }
    assertHash(upstream.content_hash, `Execution Plan upstream ${index}.content_hash`);
  }
  if (!isDeepStrictEqual(machine.upstream_artifacts, expected)) {
    throw new Error('Execution Plan upstreams do not exactly match ordered registered authority');
  }
  return { receipts, projections };
}

function qualifiedKey(artifactId, recordId) {
  return `${artifactId}#${recordId}`;
}

/*
 * Binds one executable-authority command to the exact shell command an
 * Increment Design red binding records. The light track keeps the structured
 * command shape - the execution and delivery chain downstream of a
 * materialized Task is unchanged and observes {executable, arguments,
 * working_directory} - so the binding string is matched by exact token
 * sequence, never by joining the Task's tokens back into a string. Joining
 * is not injective: `arguments: ['--test f.mjs']` and `[' f.mjs']` both
 * render strings a bound command could otherwise claim. The projector
 * guarantees the binding round-trips its own single-space split, so
 * `split(' ')` recovers the authored token sequence exactly.
 */
function boundCommandTokens(boundCommand) {
  return boundCommand.split(' ');
}

function commandTokens(command) {
  return [command.executable, ...command.arguments];
}

function bindsCommand(command, boundCommand) {
  return isDeepStrictEqual(
    commandTokens(command),
    boundCommandTokens(boundCommand),
  );
}

/**
 * Classifies one ordered registered upstream set as full-chain or light-track
 * authority and, on the light track, proves the cross-artifact acceptance
 * contract the single-artifact Increment Design projector cannot see: every
 * red binding resolves to an acceptance criterion of the exact upstream
 * Increment Intent the Design depends on, and every acceptance of every bound
 * Intent carries a binding unless a blocking question names it. Mixed-track
 * sets are refused: an Increment Design and full-chain design/test authority
 * cannot both be current.
 */
export function resolveUpstreamTrackAuthority(receipts) {
  const designs = [];
  const intents = [];
  let mixed = false;
  for (const receipt of receipts) {
    const artifactType = receipt.projection.artifact_type;
    if (artifactType === 'increment-design') designs.push(receipt);
    if (artifactType === 'increment-intent') intents.push(receipt);
    if (FULL_CHAIN_ONLY_ARTIFACT_TYPES.has(artifactType)) mixed = true;
  }
  if (designs.length === 0 && intents.length === 0) return FULL_TRACK_AUTHORITY;
  if (mixed) {
    throw new Error('Mixed-track upstream authority is not usable');
  }
  if (designs.length === 0) return FULL_TRACK_AUTHORITY;

  const intentsById = new Map(intents.map((receipt) => [
    receipt.projection.artifact_id,
    receipt,
  ]));
  const boundIntentIds = new Set();
  const bindings = new Map();
  for (const design of designs) {
    const designId = design.projection.artifact_id;
    const machine = getRegisteredArtifactMachine(design);
    const intentId = machine.upstream_refs[1]?.artifact_id;
    const intent = intentsById.get(intentId);
    if (intent === undefined) {
      throw new Error(
        'Increment Design upstream Increment Intent is not current authority',
      );
    }
    boundIntentIds.add(intentId);
    const intentMachine = getRegisteredArtifactMachine(intent);
    const acceptanceIds = new Set(intentMachine.acceptance.map(
      (criterion) => criterion.acceptance_id,
    ));
    const blocked = new Set(machine.blocking_questions.flatMap(
      (question) => question.affected_acceptance_ids,
    ));
    const bound = new Set();
    for (const binding of machine.red_bindings) {
      if (!acceptanceIds.has(binding.acceptance_id)) {
        throw new Error(
          'Increment Design red binding names an acceptance its upstream Increment Intent does not define',
        );
      }
      bound.add(binding.acceptance_id);
      bindings.set(qualifiedKey(designId, binding.acceptance_id), deepFreeze({
        acceptance_id: binding.acceptance_id,
        command: binding.command,
        expected_exit_code: binding.expected_exit_code,
        red_observation: structuredClone(binding.red_observation),
        design_id: designId,
        intent_id: intentId,
        delta_scope: machine.delta_scope
          .filter((entry) => entry.acceptance_refs.includes(binding.acceptance_id))
          .map((entry) => structuredClone(entry)),
      }));
    }
    for (const acceptanceId of acceptanceIds) {
      if (!bound.has(acceptanceId) && !blocked.has(acceptanceId)) {
        throw new Error(
          'Upstream Increment Intent acceptance has no Increment Design red binding',
        );
      }
    }
  }
  for (const intent of intents) {
    if (!boundIntentIds.has(intent.projection.artifact_id)) {
      throw new Error(
        'Current Increment Intent authority is not bound by any Increment Design',
      );
    }
  }
  return Object.freeze({ track: 'light', bindings });
}

/*
 * Same DELIVERED + verification-authority-type carve-out as
 * validateUpstreamAuthority above: once finalizeDelivery has marked this
 * track's own coverage_tests-equivalent upstream 'verified', its approval
 * locator no longer resolves at a literal 'approved' status, but its
 * original approval record still binds its unchanged content_hash.
 * planningUpstreamVerificationAuthority names the one type this applies
 * to; every other approval-bearing receipt keeps requiring 'approved'.
 */
function validatePhaseApprovalAuthority(receipts, manifestSnapshot) {
  const verificationAuthority = manifestSnapshot.workflow_state === 'DELIVERED'
    ? planningUpstreamVerificationAuthority(manifestSnapshot)
    : undefined;
  for (const receipt of receipts) {
    const { artifact_id: artifactId, artifact_type: artifactType } = (
      receipt.projection
    );
    if (!APPROVAL_BEARING_ARTIFACT_TYPES.includes(artifactType)) continue;
    const additionalCurrentStatuses = (
      verificationAuthority !== undefined
      && artifactType === verificationAuthority.artifact_type
    ) ? ['verified'] : [];
    resolveApprovalLocator(
      receipt,
      { kind: 'approval', value: artifactId },
      manifestSnapshot,
      additionalCurrentStatuses,
    );
  }
}

/*
 * Light-track qualified references. The requirement domain is the upstream
 * Increment Intent's acceptance criteria; the design and test domains are both
 * the Increment Design's red bindings, addressed by the acceptance they
 * compile - the delta-scope write boundary and the exact RED command are two
 * faces of the same closed unit, and neither carries a record ID of its own.
 * `actor` has no light-track authority, so a light-track Plan cannot carry
 * blocking unknowns.
 */
function resolveIncrementQualified(ref, policy, projections, label, authority) {
  if (policy === 'requirement') {
    const receipt = projections.get(ref.artifact_id);
    if (
      receipt === undefined
      || receipt.projection.artifact_type !== 'increment-intent'
    ) {
      throw new Error(`${label} names an unregistered or wrong-type upstream artifact`);
    }
    const descriptor = resolveContentLocator(
      receipt,
      { kind: 'record', value: ref.record_id },
    );
    if (descriptor.kind !== 'acceptance-criterion') {
      throw new Error(`${label} resolves to the wrong projection semantic kind`);
    }
    return descriptor;
  }
  if (!['design', 'file', 'symbol', 'behavior', 'test'].includes(policy)) {
    throw new Error(`${label} has no light-track upstream authority`);
  }
  const receipt = projections.get(ref.artifact_id);
  if (
    receipt === undefined
    || receipt.projection.artifact_type !== 'increment-design'
  ) {
    throw new Error(`${label} names an unregistered or wrong-type upstream artifact`);
  }
  const binding = authority.bindings.get(refKey(ref));
  if (binding === undefined) {
    throw new Error(`${label} does not resolve to a current increment red binding`);
  }
  return { kind: 'increment-red-binding', value: binding };
}

function resolveQualified(ref, policy, projections, label, authority) {
  assertQualifiedReference(ref, label);
  if (authority?.track === 'light') {
    return resolveIncrementQualified(ref, policy, projections, label, authority);
  }
  const prefix = ref.record_id.match(/^([A-Z]+)-/)?.[1];
  let expectedArtifactType;
  let expectedKind;
  if (policy === 'requirement') {
    expectedArtifactType = 'requirements';
    expectedKind = 'requirement';
    if (prefix !== 'REQ' || ref.record_id !== ref.artifact_id) {
      throw new Error(`${label} must name its Requirement artifact identity`);
    }
  } else if (policy === 'design') {
    expectedArtifactType = 'detailed-design';
    expectedKind = DESIGN_PREFIX_KINDS[prefix];
    if (expectedKind === undefined) throw new Error(`${label} has the wrong design semantic kind`);
  } else if (policy === 'file') {
    expectedArtifactType = 'detailed-design';
    expectedKind = 'file-change';
    if (prefix !== 'FIL') throw new Error(`${label} must name a DLD File record`);
  } else if (policy === 'symbol') {
    expectedArtifactType = 'detailed-design';
    expectedKind = 'symbol-change';
    if (prefix !== 'SYM') throw new Error(`${label} must name a DLD Symbol record`);
  } else if (policy === 'behavior') {
    expectedArtifactType = 'detailed-design';
    expectedKind = 'behavior';
    if (prefix !== 'BEH') throw new Error(`${label} must name a DLD Behavior record`);
  } else if (policy === 'test') {
    expectedArtifactType = 'test-spec';
    expectedKind = 'test-case';
    if (prefix !== 'TCS') throw new Error(`${label} must name a Test case`);
  } else if (policy === 'actor') {
    expectedArtifactType = 'architecture';
    expectedKind = 'actor';
    if (prefix !== 'ACT') throw new Error(`${label} must name an Architecture Actor`);
  } else {
    throw new Error(`Unsupported qualified-reference policy: ${policy}`);
  }
  const receipt = projections.get(ref.artifact_id);
  if (receipt === undefined || receipt.projection.artifact_type !== expectedArtifactType) {
    throw new Error(`${label} names an unregistered or wrong-type upstream artifact`);
  }
  const descriptor = resolveContentLocator(
    receipt,
    { kind: 'record', value: ref.record_id },
  );
  if (descriptor.kind !== expectedKind) {
    throw new Error(`${label} resolves to the wrong projection semantic kind`);
  }
  return descriptor;
}

function validateLedger(machine) {
  assertExactKeys(machine.id_ledger, ['high_water_marks', 'retired_ids'], 'Execution Plan ID ledger');
  assertExactKeys(
    machine.id_ledger.high_water_marks,
    ['PLAN', 'SRC', 'TSK', 'UNK'],
    'Execution Plan high-water marks',
  );
  for (const [prefix, value] of Object.entries(machine.id_ledger.high_water_marks)) {
    if (!Number.isSafeInteger(value) || value < 0) {
      throw new Error(`${prefix} high-water mark must be a nonnegative safe integer`);
    }
  }
  assertStringArray(machine.id_ledger.retired_ids, 'Execution Plan retired IDs');
  const retiredIds = new Set(machine.id_ledger.retired_ids);
  for (const retiredId of retiredIds) {
    const match = retiredId.match(LOCAL_ID_PATTERN);
    if (match === null) throw new Error('Retired ID must be SRC, TSK, or UNK');
    if (Number(match[2]) > machine.id_ledger.high_water_marks[match[1]]) {
      throw new Error(`Retired ${match[1]} ID exceeds its high-water mark`);
    }
  }
  assertLocalLedgerId(
    machine.execution_plan_id,
    'PLAN',
    machine.id_ledger.high_water_marks,
    retiredIds,
    'Execution Plan',
  );
  return retiredIds;
}

function validateEvidence(
  machine,
  projections,
  retiredIds,
  manifestSnapshot,
  executableAuthority,
) {
  assertDenseArray(machine.evidence_sources, 'Execution Plan evidence_sources', {
    nonempty: true,
  });
  const expectedExecutableEntries = machine.evidence_sources
    .filter((source) => source?.locator?.kind === 'executable')
    .map((source) => ({
      source_id: source.source_id,
      executable: source.locator.value,
    }));
  assertExecutableAuthorityReceipt(
    executableAuthority,
    expectedExecutableEntries,
  );
  const evidenceById = new Map();
  const upstreamById = new Map(machine.upstream_artifacts.map((entry) => [
    entry.artifact_id,
    entry,
  ]));
  for (const [index, source] of machine.evidence_sources.entries()) {
    const label = `Execution Plan evidence source ${index}`;
    assertExactKeys(
      source,
      ['source_id', 'kind', 'artifact_id', 'locator', 'content_hash'],
      label,
    );
    assertLocalLedgerId(
      source.source_id,
      'SRC',
      machine.id_ledger.high_water_marks,
      retiredIds,
      label,
    );
    if (evidenceById.has(source.source_id)) throw new Error(`Duplicate Evidence source: ${source.source_id}`);
    if (source.kind !== 'artifact') throw new Error(`${label}.kind must be artifact`);
    const upstream = upstreamById.get(source.artifact_id);
    if (upstream === undefined) throw new Error(`${label} names an unregistered upstream`);
    assertHash(source.content_hash, `${label}.content_hash`);
    if (source.content_hash !== upstream.content_hash) {
      throw new Error(`${label} content hash disagrees with its registered upstream`);
    }
    assertExactKeys(source.locator, ['kind', 'value'], `${label} locator`);
    assertString(source.locator.value, `${label} locator.value`);
    const receipt = projections.get(source.artifact_id);
    if (source.locator.kind === 'record' || source.locator.kind === 'field') {
      resolveContentLocator(receipt, source.locator);
    } else if (source.locator.kind === 'approval') {
      if (
        !APPROVAL_BEARING_ARTIFACT_TYPES.includes(upstream.artifact_type)
      ) throw new Error(`${label} approval locator lacks exact approved authority`);
      resolveApprovalLocator(receipt, source.locator, manifestSnapshot);
    } else if (source.locator.kind === 'executable') {
      if (!path.posix.isAbsolute(source.locator.value)) {
        throw new Error(`${label} executable locator must be absolute`);
      }
      resolveExecutableObservation(executableAuthority, {
        source_id: source.source_id,
        executable: source.locator.value,
      });
    } else {
      throw new Error(`${label} has an unsupported locator kind`);
    }
    evidenceById.set(source.source_id, source);
  }
  return evidenceById;
}

function validateCommand(
  command,
  task,
  evidenceById,
  executableAuthority,
  label,
  authority,
) {
  assertExactKeys(command, COMMAND_KEYS, label);
  assertString(command.executable, `${label}.executable`);
  if (!path.posix.isAbsolute(command.executable)) {
    throw new Error(`${label}.executable must be absolute`);
  }
  assertStringArray(command.arguments, `${label}.arguments`, { nonempty: true });
  /*
   * Light-track commands run from the repository root, full stop: an
   * Increment Design red binding records one exact shell command with no
   * working-directory field, so it can only be authored against the root.
   * Pinning the value is what makes the bound token sequence total - without
   * it the identical command could be resolved against a different directory
   * and run a different file. The pin covers every command of a light-track
   * Task, not only RED, because verification, rollback, and completion
   * evidence replay that same bound command.
   */
  if (authority.track === 'light') {
    if (command.working_directory !== REPOSITORY_ROOT_WORKING_DIRECTORY) {
      throw new Error(`${label}.working_directory must be the repository root`);
    }
  } else {
    assertSafeRepositoryPath(command.working_directory, `${label}.working_directory`);
  }
  if (!SOURCE_ID_PATTERN.test(command.executable_source_id)) {
    throw new Error(`${label}.executable_source_id is invalid`);
  }
  if (!task.source_refs.includes(command.executable_source_id)) {
    throw new Error(`${label} executable Evidence must be Task-bound`);
  }
  const evidence = evidenceById.get(command.executable_source_id);
  if (
    evidence === undefined
    || evidence.locator.kind !== 'executable'
    || evidence.locator.value !== command.executable
  ) throw new Error(`${label} executable does not match its Evidence authority locator`);
  resolveExecutableObservation(executableAuthority, {
    source_id: command.executable_source_id,
    executable: command.executable,
  });
}

/*
 * Light-track authorized writes are bound to the Increment Design delta scope
 * that serves the same acceptance: one entry must name this exact path and
 * change kind. A null delta-scope `symbol` is a whole-file boundary, so the
 * Task's symbol names are then unconstrained; a named boundary constrains
 * every authorized symbol name to a bound one.
 */
function validateIncrementWrite(write, task, projections, label, authority) {
  const file = resolveQualified(
    write.file_ref,
    'file',
    projections,
    `${label}.file_ref`,
    authority,
  );
  const boundaries = file.value.delta_scope.filter((entry) => (
    entry.path === write.path && entry.change_kind === write.operation
  ));
  if (boundaries.length === 0) {
    throw new Error(`${label} is outside the bound increment delta scope`);
  }
  const wholeFile = boundaries.some((entry) => entry.symbol === null);
  const boundSymbols = new Set(boundaries
    .filter((entry) => entry.symbol !== null)
    .map((entry) => entry.symbol));
  assertQualifiedArray(write.symbol_refs, `${label}.symbol_refs`, { nonempty: true });
  if (write.symbol_refs.length !== write.symbols.length) {
    throw new Error(`${label} Symbol identities and names must align`);
  }
  const designKeys = new Set(task.design_refs.map(refKey));
  const ownerKeys = new Set();
  write.symbol_refs.forEach((symbolRef, index) => {
    const symbol = resolveQualified(
      symbolRef,
      'symbol',
      projections,
      `${label}.symbol_refs item`,
      authority,
    );
    if (symbolRef.artifact_id !== write.file_ref.artifact_id) {
      throw new Error(`${label} File and Symbol must share an Increment Design artifact`);
    }
    if (!symbol.value.delta_scope.some((entry) => entry.path === write.path)) {
      throw new Error(`${label} Symbol is not owned by its bound delta scope path`);
    }
    if (!wholeFile && !boundSymbols.has(write.symbols[index])) {
      throw new Error(`${label} Symbol name disagrees with the bound delta scope symbol`);
    }
    if (!designKeys.has(refKey(symbolRef))) {
      throw new Error(`${label} authorized Symbol is absent from Task design_refs`);
    }
    ownerKeys.add(refKey(symbolRef));
  });
  return ownerKeys;
}

function validateWrite(write, task, projections, label, authority) {
  assertExactKeys(
    write,
    ['path', 'symbols', 'operation', 'file_ref', 'symbol_refs'],
    label,
  );
  assertSafeRepositoryPath(write.path, `${label}.path`);
  assertStringArray(write.symbols, `${label}.symbols`, { nonempty: true });
  if (!['create', 'modify', 'delete'].includes(write.operation)) {
    throw new Error(`${label}.operation is unsupported`);
  }
  if (authority.track === 'light') {
    return validateIncrementWrite(write, task, projections, label, authority);
  }
  const file = resolveQualified(
    write.file_ref,
    'file',
    projections,
    `${label}.file_ref`,
    authority,
  );
  if (file.value.path !== write.path) throw new Error(`${label} path disagrees with projected DLD File`);
  if (file.value.change_kind !== write.operation) {
    throw new Error(`${label} operation disagrees with projected DLD File`);
  }
  assertQualifiedArray(write.symbol_refs, `${label}.symbol_refs`, { nonempty: true });
  if (write.symbol_refs.length !== write.symbols.length) {
    throw new Error(`${label} Symbol identities and names must align`);
  }
  const designKeys = new Set(task.design_refs.map(refKey));
  const ownerKeys = new Set();
  write.symbol_refs.forEach((symbolRef, index) => {
    const symbol = resolveQualified(
      symbolRef,
      'symbol',
      projections,
      `${label}.symbol_refs item`,
      authority,
    );
    if (symbolRef.artifact_id !== write.file_ref.artifact_id) {
      throw new Error(`${label} File and Symbol must share a DLD artifact`);
    }
    if (symbol.value.file_id !== write.file_ref.record_id) {
      throw new Error(`${label} Symbol is not owned by its projected DLD File`);
    }
    if (symbol.value.qualified_name !== write.symbols[index]) {
      throw new Error(`${label} Symbol name disagrees with projected qualified_name`);
    }
    if (!designKeys.has(refKey(symbolRef))) {
      throw new Error(`${label} authorized Symbol is absent from Task design_refs`);
    }
    ownerKeys.add(refKey(symbolRef));
  });
  return ownerKeys;
}

function validateTasks(
  machine,
  projections,
  evidenceById,
  retiredIds,
  executableAuthority,
  authority,
) {
  assertDenseArray(machine.tasks, 'Execution Plan tasks', { nonempty: true });
  const tasksById = new Map();
  const taskArtifactIds = new Set();
  for (const [index, task] of machine.tasks.entries()) {
    const label = `Execution Plan Task ${index}`;
    assertExactKeys(task, TASK_KEYS, label);
    if (!TASK_ARTIFACT_ID_PATTERN.test(task.artifact_id)) {
      throw new Error(`${label}.artifact_id is not a globally stable Task identity`);
    }
    if (taskArtifactIds.has(task.artifact_id)) {
      throw new Error(`Duplicate Task artifact_id breaks the one-to-one identity mapping: ${task.artifact_id}`);
    }
    taskArtifactIds.add(task.artifact_id);
    assertLocalLedgerId(
      task.task_id,
      'TSK',
      machine.id_ledger.high_water_marks,
      retiredIds,
      label,
    );
    if (tasksById.has(task.task_id)) {
      throw new Error(`Duplicate local task_id breaks the one-to-one identity mapping: ${task.task_id}`);
    }
    tasksById.set(task.task_id, task);
    assertString(task.title, `${label}.title`);
    assertStringArray(task.dependency_ids, `${label}.dependency_ids`);
    assertStringArray(task.preconditions, `${label}.preconditions`, { nonempty: true });
    assertStringArray(task.source_refs, `${label}.source_refs`, { nonempty: true });
    assertQualifiedArray(task.requirement_refs, `${label}.requirement_refs`, { nonempty: true });
    assertQualifiedArray(task.design_refs, `${label}.design_refs`, { nonempty: true });
    assertQualifiedArray(task.test_refs, `${label}.test_refs`, { nonempty: true });
    for (const sourceId of task.source_refs) {
      if (!evidenceById.has(sourceId)) throw new Error(`${label} has a dangling Evidence source ref`);
    }
    for (const ref of task.requirement_refs) {
      resolveQualified(ref, 'requirement', projections, `${label}.requirement_refs`, authority);
    }
    for (const ref of task.design_refs) {
      resolveQualified(ref, 'design', projections, `${label}.design_refs`, authority);
    }
    for (const ref of task.test_refs) {
      resolveQualified(ref, 'test', projections, `${label}.test_refs`, authority);
    }

    assertUniqueJsonArray(task.upstream_bindings, `${label}.upstream_bindings`, { nonempty: true });
    for (const binding of task.upstream_bindings) {
      assertExactKeys(binding, ['artifact_id', 'content_hash'], `${label} upstream binding`);
      assertString(binding.artifact_id, `${label} binding artifact_id`);
      assertHash(binding.content_hash, `${label} binding content_hash`);
    }
    const referencedArtifacts = new Set([
      ...task.source_refs.map((sourceId) => evidenceById.get(sourceId).artifact_id),
      ...task.requirement_refs.map(({ artifact_id }) => artifact_id),
      ...task.design_refs.map(({ artifact_id }) => artifact_id),
      ...task.test_refs.map(({ artifact_id }) => artifact_id),
    ]);
    const expectedBindings = machine.upstream_artifacts
      .filter(({ artifact_id }) => referencedArtifacts.has(artifact_id))
      .map(({ artifact_id, content_hash }) => ({ artifact_id, content_hash }));
    if (!isDeepStrictEqual(task.upstream_bindings, expectedBindings)) {
      throw new Error(`${label} bindings do not equal the ordered referenced upstream union`);
    }

    assertExactKeys(
      task.red,
      ['command', 'assertion_ref', 'assertion_id', 'expected_failing_observation'],
      `${label} RED`,
    );
    validateCommand(
      task.red.command,
      task,
      evidenceById,
      executableAuthority,
      `${label} RED command`,
      authority,
    );
    const taskTestKeys = new Set(task.test_refs.map(refKey));
    if (!taskTestKeys.has(refKey(task.red.assertion_ref))) {
      throw new Error(`${label} RED assertion_ref is absent from Task test_refs`);
    }
    const testCase = resolveQualified(
      task.red.assertion_ref,
      'test',
      projections,
      `${label} RED assertion_ref`,
      authority,
    );
    /*
     * RED source. Full chain: the projected Test case command. Light track:
     * the projected Increment Design red binding, whose exact shell command
     * the Task's executable-authority command must render byte-for-byte.
     */
    if (authority.track === 'light') {
      if (!bindsCommand(task.red.command, testCase.value.command)) {
        throw new Error(`${label} RED command disagrees with the projected increment red binding command`);
      }
    } else if (!isDeepStrictEqual(task.red.command, testCase.value.command)) {
      throw new Error(`${label} RED command disagrees with the projected Test case command`);
    }
    const expectedAssertionId = `${refKey(task.red.assertion_ref)}::red`;
    if (task.red.assertion_id !== expectedAssertionId) {
      throw new Error(`${label} RED assertion identity is invalid`);
    }
    const observation = task.red.expected_failing_observation;
    assertExactKeys(
      observation,
      ['expected_exit_code', 'assertion_id', 'operator', 'expected_value', 'observed_value'],
      `${label} RED failing observation`,
    );
    if (!Number.isSafeInteger(observation.expected_exit_code) || observation.expected_exit_code === 0) {
      throw new Error(`${label} RED observation must require a nonzero safe exit code`);
    }
    if (observation.assertion_id !== task.red.assertion_id) {
      throw new Error(`${label} RED observation assertion identity is inconsistent`);
    }
    if (observation.operator !== 'strict-not-equal') {
      throw new Error(`${label} RED observation operator must be strict-not-equal`);
    }
    if (isDeepStrictEqual(observation.expected_value, observation.observed_value)) {
      throw new Error(`${label} RED expected and observed values must disagree`);
    }
    if (authority.track === 'light') {
      if (!isDeepStrictEqual(observation, {
        expected_exit_code: testCase.value.expected_exit_code,
        ...testCase.value.red_observation,
      })) {
        throw new Error(`${label} RED observation disagrees with the projected increment red_observation`);
      }
    } else if (!isDeepStrictEqual(observation, testCase.value.red_observation)) {
      throw new Error(`${label} RED observation disagrees with the projected Test case red_observation`);
    }

    assertExactKeys(task.green, ['minimal_action'], `${label} GREEN`);
    assertString(task.green.minimal_action, `${label} GREEN.minimal_action`);
    assertUniqueJsonArray(task.authorized_writes, `${label}.authorized_writes`, { nonempty: true });
    const authorizedOwners = new Set();
    const authorizedWritePaths = new Set();
    for (const [writeIndex, write] of task.authorized_writes.entries()) {
      if (authorizedWritePaths.has(write.path)) {
        throw new Error(`${label} authorized Write path must be unique`);
      }
      authorizedWritePaths.add(write.path);
      for (const owner of validateWrite(
        write,
        task,
        projections,
        `${label} write ${writeIndex}`,
        authority,
      )) authorizedOwners.add(owner);
    }

    const designKeys = new Set(task.design_refs.map(refKey));
    if (authority.track === 'light') {
      /*
       * Light-track mirror of the full chain's "RED Behavior owner is not
       * authorized for write": the acceptance the RED binding compiles must
       * itself be one of the write boundaries this Task is authorized for.
       */
      if (!designKeys.has(refKey(task.red.assertion_ref))) {
        throw new Error(`${label} RED binding is absent from Task design_refs`);
      }
      if (!authorizedOwners.has(refKey(task.red.assertion_ref))) {
        throw new Error(`${label} RED binding owner is not authorized for write`);
      }
    } else {
      assertDenseArray(testCase.value.behavior_refs, `${label} Test case.behavior_refs`);
      for (const behaviorRef of testCase.value.behavior_refs) {
        if (!designKeys.has(refKey(behaviorRef))) {
          throw new Error(`${label} Test case Behavior is absent from Task design_refs`);
        }
        const behavior = resolveQualified(
          behaviorRef,
          'behavior',
          projections,
          `${label} Test case Behavior`,
        );
        const ownerRef = qualified(behaviorRef.artifact_id, behavior.value.symbol_id);
        resolveQualified(
          ownerRef,
          'symbol',
          projections,
          `${label} Behavior owner`,
          authority,
        );
        if (!designKeys.has(refKey(ownerRef))) {
          throw new Error(`${label} Behavior owner Symbol is absent from Task design_refs`);
        }
        if (!authorizedOwners.has(refKey(ownerRef))) {
          throw new Error(`${label} RED Behavior owner is not authorized for write`);
        }
      }
    }

    assertUniqueJsonArray(task.verifications, `${label}.verifications`, { nonempty: true });
    for (const verification of task.verifications) {
      assertExactKeys(verification, ['command', 'expected_observation'], `${label} verification`);
      validateCommand(
        verification.command,
        task,
        evidenceById,
        executableAuthority,
        `${label} verification command`,
        authority,
      );
      assertString(verification.expected_observation, `${label} verification expected_observation`);
    }
    const referencedCommands = [];
    for (const testRef of task.test_refs) {
      const referencedCase = resolveQualified(
        testRef,
        'test',
        projections,
        `${label} Test verification coverage`,
        authority,
      );
      if (!referencedCommands.some((command) => (
        isDeepStrictEqual(command, referencedCase.value.command)
      ))) referencedCommands.push(referencedCase.value.command);
    }
    for (const referencedCommand of referencedCommands) {
      if (authority.track === 'light') {
        if (!task.verifications.some((verification) => (
          bindsCommand(verification.command, referencedCommand)
        ))) {
          throw new Error(`${label} verifications must replay every distinct bound increment RED command`);
        }
      } else if (!task.verifications.some((verification) => (
        isDeepStrictEqual(verification.command, referencedCommand)
      ))) {
        throw new Error(`${label} verifications must replay every distinct Task Test case command`);
      }
    }
    assertDenseArray(task.resource_claims, `${label}.resource_claims`, { nonempty: true });
    const resources = new Set();
    for (const claim of task.resource_claims) {
      assertExactKeys(claim, ['resource', 'lock'], `${label} resource claim`);
      assertString(claim.resource, `${label} resource`);
      if (claim.lock !== 'exclusive') throw new Error(`${label} resource lock must be exclusive`);
      if (resources.has(claim.resource)) throw new Error(`${label} resource claims must be unique`);
      resources.add(claim.resource);
    }
    assertExactKeys(
      task.rollback,
      ['trigger', 'actions', 'command', 'expected_observation'],
      `${label} rollback`,
    );
    assertString(task.rollback.trigger, `${label} rollback.trigger`);
    assertStringArray(task.rollback.actions, `${label} rollback.actions`, { nonempty: true });
    validateCommand(
      task.rollback.command,
      task,
      evidenceById,
      executableAuthority,
      `${label} rollback command`,
      authority,
    );
    assertString(task.rollback.expected_observation, `${label} rollback expected_observation`);
    assertUniqueJsonArray(task.completion_evidence, `${label}.completion_evidence`, { nonempty: true });
    for (const evidence of task.completion_evidence) {
      assertExactKeys(evidence, ['claim', 'command', 'expected_observation'], `${label} completion evidence`);
      assertString(evidence.claim, `${label} completion evidence claim`);
      validateCommand(
        evidence.command,
        task,
        evidenceById,
        executableAuthority,
        `${label} completion evidence command`,
        authority,
      );
      assertString(evidence.expected_observation, `${label} completion evidence expected_observation`);
    }
  }
  return tasksById;
}

function qualified(artifact_id, record_id) {
  return { artifact_id, record_id };
}

function validateTaskGraph(machine, tasksById) {
  for (const task of machine.tasks) {
    for (const dependencyId of task.dependency_ids) {
      if (!TASK_ID_PATTERN.test(dependencyId) || !tasksById.has(dependencyId)) {
        throw new Error(`Task ${task.task_id} has a dangling dependency`);
      }
      if (dependencyId === task.task_id) throw new Error('A Task cannot depend on itself');
    }
  }
  const colors = new Map();
  function visit(taskId) {
    const color = colors.get(taskId);
    if (color === 'gray') throw new Error('Execution Plan Task DAG is cyclic');
    if (color === 'black') return;
    colors.set(taskId, 'gray');
    for (const dependencyId of tasksById.get(taskId).dependency_ids) visit(dependencyId);
    colors.set(taskId, 'black');
  }
  for (const taskId of tasksById.keys()) visit(taskId);

  for (let leftIndex = 0; leftIndex < machine.tasks.length; leftIndex += 1) {
    for (let rightIndex = leftIndex + 1; rightIndex < machine.tasks.length; rightIndex += 1) {
      const left = machine.tasks[leftIndex];
      const right = machine.tasks[rightIndex];
      const paths = new Set(left.authorized_writes.map((write) => write.path));
      const resources = new Set(left.resource_claims.map((claim) => claim.resource));
      if (right.resource_claims.some((claim) => resources.has(claim.resource))) {
        throw new Error('All Tasks must have disjoint exclusive resources');
      }
      if (right.authorized_writes.some((write) => paths.has(write.path))) {
        throw new Error('All Tasks must have disjoint write paths');
      }
    }
  }
}

/*
 * Light-track semantic domains: every acceptance criterion of every current
 * Increment Intent is the requirement domain; every red binding is both the
 * design domain (its delta-scope write boundary) and the test domain (its
 * exact RED command), so the two spans are identical by construction.
 */
function deriveIncrementCoverageDomains(receipts, authority) {
  const domains = { requirements: [], designs: [], tests: [] };
  for (const { projection } of receipts) {
    if (projection.artifact_type !== 'increment-intent') continue;
    for (const [recordId, descriptor] of Object.entries(projection.records)) {
      if (descriptor.kind === 'acceptance-criterion') {
        domains.requirements.push(qualified(projection.artifact_id, recordId));
      }
    }
  }
  for (const binding of authority.bindings.values()) {
    domains.designs.push(qualified(binding.design_id, binding.acceptance_id));
    domains.tests.push(qualified(binding.design_id, binding.acceptance_id));
  }
  return domains;
}

function deriveCoverageDomains(receipts, authority) {
  if (authority.track === 'light') {
    return deriveIncrementCoverageDomains(receipts, authority);
  }
  const domains = { requirements: [], designs: [], tests: [] };
  for (const { projection } of receipts) {
    for (const [recordId, descriptor] of Object.entries(projection.records)) {
      const ref = qualified(projection.artifact_id, recordId);
      if (projection.artifact_type === 'requirements' && descriptor.kind === 'requirement') {
        domains.requirements.push(ref);
      }
      if (projection.artifact_type === 'detailed-design' && DESIGN_KINDS.has(descriptor.kind)) {
        domains.designs.push(ref);
      }
      if (projection.artifact_type === 'test-spec' && descriptor.kind === 'test-case') {
        domains.tests.push(ref);
      }
    }
  }
  return domains;
}

function validateCoverage(machine, receipts, tasksById, authority) {
  assertExactKeys(machine.coverage, ['requirements', 'designs', 'tests'], 'Execution Plan coverage');
  const domains = deriveCoverageDomains(receipts, authority);
  for (const [domain, taskField] of [
    ['requirements', 'requirement_refs'],
    ['designs', 'design_refs'],
    ['tests', 'test_refs'],
  ]) {
    assertDenseArray(machine.coverage[domain], `Execution Plan coverage.${domain}`, { nonempty: true });
    const expectedRefs = new Map(domains[domain].map((ref) => [refKey(ref), ref]));
    if (machine.coverage[domain].length !== expectedRefs.size) {
      throw new Error(`Execution Plan coverage.${domain} does not span the complete registered domain`);
    }
    const seen = new Set();
    for (const entry of machine.coverage[domain]) {
      assertExactKeys(entry, ['upstream_ref', 'task_ids'], `Execution Plan coverage.${domain} entry`);
      assertQualifiedReference(entry.upstream_ref, `Execution Plan coverage.${domain} upstream_ref`);
      const key = refKey(entry.upstream_ref);
      if (!expectedRefs.has(key) || seen.has(key)) {
        throw new Error(`Execution Plan coverage.${domain} has an extra or duplicate semantic domain entry`);
      }
      seen.add(key);
      assertStringArray(entry.task_ids, `Execution Plan coverage.${domain} task_ids`, { nonempty: true });
      for (const taskId of entry.task_ids) {
        if (!tasksById.has(taskId)) throw new Error(`Execution Plan coverage.${domain} has a dangling Task ID`);
      }
      const expectedTaskIds = machine.tasks
        .filter((task) => task[taskField].some((ref) => refKey(ref) === key))
        .map((task) => task.task_id);
      if (!isDeepStrictEqual(entry.task_ids, expectedTaskIds)) {
        throw new Error(`Execution Plan coverage.${domain} violates bidirectional iff coverage`);
      }
    }
  }
  return domains;
}

function validateBlockers(
  machine,
  projections,
  evidenceById,
  tasksById,
  retiredIds,
  authority,
) {
  assertDenseArray(machine.blocking_unknowns, 'Execution Plan blocking_unknowns');
  /*
   * A blocking unknown names an Architecture Actor as its resolution owner,
   * and the light track registers no Architecture. A light-track Plan whose
   * upstreams cannot name an owner therefore cannot carry blockers at all,
   * which keeps it ready/blocked biconditional with an empty blocker set.
   */
  if (authority.track === 'light' && machine.blocking_unknowns.length > 0) {
    throw new Error('A light-track Execution Plan cannot carry blocking unknowns');
  }
  const blockerIds = new Set();
  for (const [index, blocker] of machine.blocking_unknowns.entries()) {
    const label = `Execution Plan blocking unknown ${index}`;
    assertExactKeys(
      blocker,
      [
        'unknown_id', 'question', 'evidence_needed', 'affected_task_ids',
        'resolution_owner', 'source_refs', 'requirement_refs',
      ],
      label,
    );
    assertLocalLedgerId(
      blocker.unknown_id,
      'UNK',
      machine.id_ledger.high_water_marks,
      retiredIds,
      label,
    );
    if (blockerIds.has(blocker.unknown_id)) throw new Error(`Duplicate blocking unknown: ${blocker.unknown_id}`);
    blockerIds.add(blocker.unknown_id);
    assertString(blocker.question, `${label}.question`);
    assertString(blocker.evidence_needed, `${label}.evidence_needed`);
    assertStringArray(blocker.affected_task_ids, `${label}.affected_task_ids`, { nonempty: true });
    for (const taskId of blocker.affected_task_ids) {
      if (!tasksById.has(taskId)) throw new Error(`${label} has a dangling affected Task`);
    }
    resolveQualified(
      blocker.resolution_owner,
      'actor',
      projections,
      `${label}.resolution_owner`,
      authority,
    );
    assertStringArray(blocker.source_refs, `${label}.source_refs`, { nonempty: true });
    for (const sourceId of blocker.source_refs) {
      if (!evidenceById.has(sourceId)) throw new Error(`${label} has a dangling Evidence source`);
    }
    assertQualifiedArray(blocker.requirement_refs, `${label}.requirement_refs`, { nonempty: true });
    for (const ref of blocker.requirement_refs) {
      resolveQualified(ref, 'requirement', projections, `${label}.requirement_refs`, authority);
    }
  }
}

/**
 * Parse and validate one registered Machine Execution Plan against exact
 * registered upstream Markdown snapshots. Nothing is returned until every
 * materialization-critical invariant has passed.
 */
export function parseExecutionPlanArtifact(request) {
  assertExactKeys(
    request,
    [
      'sourceBytes', 'manifestNodeSnapshot', 'manifestSnapshot',
      'registeredUpstreams', 'executableAuthority',
    ],
    'Execution Plan parse request',
  );
  assertValidManifestSnapshot(request.manifestSnapshot);
  const receipt = projectRegisteredArtifact({
    sourceBytes: request.sourceBytes,
    manifestNodeSnapshot: request.manifestNodeSnapshot,
    manifestProjectId: request.manifestSnapshot.project_id,
  });
  const projection = receipt.projection;
  if (projection.artifact_type !== 'execution-plan') {
    throw new Error('Registered source is not an execution-plan artifact');
  }
  if (!isDeepStrictEqual(
    request.manifestNodeSnapshot,
    request.manifestSnapshot.artifacts[projection.artifact_id],
  )) {
    throw new Error('Execution Plan node does not equal its exact full Manifest snapshot');
  }
  const machine = getRegisteredArtifactMachine(receipt);
  assertExactKeys(machine, ROOT_KEYS, 'Execution Plan Machine root');
  if (machine.schema_version !== '1.0') throw new Error('Execution Plan schema_version is unsupported');
  if (machine.artifact_type !== 'execution-plan') throw new Error('Execution Plan artifact_type is invalid');
  if (!PLAN_ID_PATTERN.test(machine.execution_plan_id)) throw new Error('Execution Plan identity is invalid');

  const { receipts, projections } = validateUpstreamAuthority(
    machine,
    request.registeredUpstreams,
    request.manifestSnapshot,
  );
  const trackAuthority = resolveUpstreamTrackAuthority(receipts);
  validatePhaseApprovalAuthority(receipts, request.manifestSnapshot);
  const upstreamIds = machine.upstream_artifacts.map(({ artifact_id }) => artifact_id);
  if (!isDeepStrictEqual(request.manifestNodeSnapshot.depends_on, upstreamIds)) {
    throw new Error('Execution Plan frontmatter depends_on must equal its exact upstream IDs');
  }

  const retiredIds = validateLedger(machine);
  const evidenceById = validateEvidence(
    machine,
    projections,
    retiredIds,
    request.manifestSnapshot,
    request.executableAuthority,
  );
  const tasksById = validateTasks(
    machine,
    projections,
    evidenceById,
    retiredIds,
    request.executableAuthority,
    trackAuthority,
  );
  validateTaskGraph(machine, tasksById);
  const domains = validateCoverage(machine, receipts, tasksById, trackAuthority);
  const requirementArtifactIds = [...new Set(domains.requirements.map(({ artifact_id }) => artifact_id))];
  if (!isDeepStrictEqual(request.manifestNodeSnapshot.satisfies, requirementArtifactIds)) {
    throw new Error('Execution Plan frontmatter satisfies must equal its covered Requirement artifacts');
  }
  validateBlockers(
    machine,
    projections,
    evidenceById,
    tasksById,
    retiredIds,
    trackAuthority,
  );

  if (!['ready', 'blocked'].includes(projection.effective_status)) {
    throw new Error('Execution Plan registered status is not materializable');
  }
  const isBlocked = machine.blocking_unknowns.length > 0;
  if ((projection.effective_status === 'blocked') !== isBlocked) {
    throw new Error('Execution Plan ready/blocked status and blockers must be biconditional');
  }

  return deepFreeze({
    artifact_id: projection.artifact_id,
    artifact_content_hash: projection.artifact_content_hash,
    declared_status: projection.declared_status,
    effective_status: projection.effective_status,
    machine,
  });
}
