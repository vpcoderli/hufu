import { isDeepStrictEqual } from 'node:util';

import { parseFrontmatter } from './frontmatter.mjs';
import { parseStrictJson } from './strict-json.mjs';

const REPORT_KEYS = Object.freeze([
  'schema_version', 'artifact_type', 'artifact_id', 'project_id',
  'reviewed_task_ids', 'execution_authority_sha256', 'reviewed_sources',
  'review_status', 'checks', 'findings', 'blockers',
]);
const REPORT_CHECK_KEYS = Object.freeze([
  'check_id', 'task_id', 'command', 'result', 'observation',
]);
const REPORT_FINDING_KEYS = Object.freeze([
  'finding_id', 'task_id', 'severity', 'status', 'statement', 'evidence',
]);
const REPORT_BLOCKER_KEYS = Object.freeze([
  'blocker_id', 'task_id', 'statement',
]);
const EVIDENCE_KEYS = Object.freeze([
  'schema_version', 'artifact_type', 'artifact_id', 'project_id', 'report_ids',
  'source_files', 'test_runs', 'delivery_decision', 'blockers',
]);
const SOURCE_FILE_KEYS = Object.freeze(['path', 'state', 'sha256']);
const TEST_RUN_KEYS = Object.freeze([
  'run_id', 'task_id', 'run_kind', 'run_index', 'command', 'expected_exit_code',
  'stdout_sha256', 'stderr_sha256',
]);
const COMMAND_KEYS = Object.freeze([
  'executable', 'executable_source_id', 'arguments', 'working_directory',
]);
const FRONTMATTER_KEYS = Object.freeze([
  'schema_version', 'artifact_id', 'artifact_type', 'project_id', 'status',
  'depends_on', 'satisfies', 'verified_by', 'implemented_by', 'supersedes',
]);
const HASH_PATTERN = /^sha256:[a-f0-9]{64}$/;
const TASK_ID_PATTERN = /^TASK-[A-Z0-9]+-[0-9]{3}$/;
const REPORT_ID_PATTERN = /^REPORT-[A-Z0-9]+-[0-9]{3}$/;
const EVIDENCE_ID_PATTERN = /^EVID-[A-Z0-9]+-[0-9]{3}$/;
const RUN_ID_PATTERN = /^RUN-[0-9]{6}$/;
const CHECK_ID_PATTERN = /^RVW-[0-9]{6}$/;
const FINDING_ID_PATTERN = /^FND-[0-9]{6}$/;
const BLOCKER_ID_PATTERN = /^BLK-[0-9]{6}$/;
const SOURCE_ID_PATTERN = /^SRC-[0-9]{6}$/;

function deepFreeze(value, seen = new Set()) {
  if (value === null || typeof value !== 'object' || seen.has(value)) return value;
  seen.add(value);
  for (const key of Reflect.ownKeys(value)) deepFreeze(value[key], seen);
  return Object.freeze(value);
}

function exactKeys(value, expected, label) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError(`${label} must be an object`);
  }
  const keys = Object.keys(value);
  if (!isDeepStrictEqual(keys, expected)) {
    throw new Error(`${label} has an invalid closed shape`);
  }
}

function string(value, label) {
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error(`${label} must be a nonempty string`);
  }
}

function stringArray(value, label, { nonempty = false, unique = true } = {}) {
  if (
    !Array.isArray(value)
    || (nonempty && value.length === 0)
    || value.some((entry) => typeof entry !== 'string' || entry.length === 0)
    || (unique && new Set(value).size !== value.length)
  ) throw new Error(`${label} must be a unique string array`);
}

function uniqueRecordIds(records, identity, label) {
  if (new Set(records.map((record) => record[identity])).size !== records.length) {
    throw new Error(`${identity} values must be unique across ${label}`);
  }
}

function safePath(value, label) {
  string(value, label);
  if (
    value.startsWith('/')
    || value.includes('\\')
    || value.split('/').some((part) => part === '' || part === '.' || part === '..')
  ) throw new Error(`${label} must be a safe repository-relative POSIX path`);
}

function decodeSource(sourceBytes) {
  if (!(sourceBytes instanceof Uint8Array)) {
    throw new TypeError('Delivery artifact sourceBytes must be a Uint8Array');
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(sourceBytes);
  } catch {
    throw new Error('Delivery artifact source must be valid UTF-8');
  }
}

function machineBlock(source, heading) {
  const { attributes, body } = parseFrontmatter(source);
  exactKeys(attributes, FRONTMATTER_KEYS, 'Delivery artifact frontmatter');
  const escaped = heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const matches = [...body.matchAll(new RegExp(
    `(?:^|\\n)## ${escaped}\\n\`\`\`json\\n([\\s\\S]*?)\\n\`\`\`(?:\\n|$)`,
    'g',
  ))];
  if (matches.length !== 1) {
    throw new Error(`Delivery artifact must contain exactly one ${heading} block`);
  }
  return {
    attributes,
    machine: parseStrictJson(matches[0][1], heading),
  };
}

function assertRegistration(attributes, node, projectId, type, idPattern) {
  const statusMatches = node?.status === attributes.status || (
    type === 'delivery-evidence'
    && attributes.status === 'ready'
    && node?.status === 'delivered'
  );
  if (
    attributes.schema_version !== '1.0'
    || attributes.artifact_type !== type
    || attributes.project_id !== projectId
    || !idPattern.test(attributes.artifact_id)
    || node?.artifact_id !== attributes.artifact_id
    || node?.artifact_type !== type
    || !statusMatches
    || node?.path === undefined
  ) throw new Error(`${type} registration does not match its source`);
  for (const relation of [
    'depends_on', 'satisfies', 'verified_by', 'implemented_by', 'supersedes',
  ]) {
    if (!isDeepStrictEqual(node[relation], attributes[relation])) {
      throw new Error(`${type} ${relation} does not match its registered source`);
    }
  }
}

function assertMachineIdentity(machine, type, artifactId, projectId, keys) {
  exactKeys(machine, keys, `Machine ${type}`);
  if (
    machine.schema_version !== '1.0'
    || machine.artifact_type !== type
    || machine.artifact_id !== artifactId
    || machine.project_id !== projectId
  ) throw new Error(`Machine ${type} identity is invalid`);
}

function validateReportMachine(machine) {
  stringArray(machine.reviewed_task_ids, 'reviewed_task_ids', { nonempty: true });
  if (machine.reviewed_task_ids.length !== 1) {
    throw new Error('Each Delivery Report must review exactly one Task');
  }
  if (machine.reviewed_task_ids.some((id) => !TASK_ID_PATTERN.test(id))) {
    throw new Error('reviewed_task_ids contains an invalid Task artifact ID');
  }
  if (!isDeepStrictEqual(
    machine.reviewed_task_ids,
    [...machine.reviewed_task_ids].sort(),
  )) throw new Error('reviewed_task_ids must use stable ascending order');
  if (!['accepted', 'changes-required'].includes(machine.review_status)) {
    throw new Error('review_status is invalid');
  }
  if (!HASH_PATTERN.test(machine.execution_authority_sha256)) {
    throw new Error('execution_authority_sha256 is invalid');
  }
  if (!Array.isArray(machine.reviewed_sources) || machine.reviewed_sources.length === 0) {
    throw new Error('reviewed_sources must be a nonempty array');
  }
  for (const source of machine.reviewed_sources) {
    exactKeys(source, SOURCE_FILE_KEYS, 'Delivery reviewed source');
    safePath(source.path, 'reviewed source path');
    if (!['present', 'absent'].includes(source.state)) {
      throw new Error('reviewed source state is invalid');
    }
    if (
      (source.state === 'present' && !HASH_PATTERN.test(source.sha256))
      || (source.state === 'absent' && source.sha256 !== null)
    ) throw new Error('reviewed source hash is invalid');
  }
  if (
    new Set(machine.reviewed_sources.map(({ path }) => path)).size
      !== machine.reviewed_sources.length
  ) throw new Error('reviewed_sources paths must be unique');
  if (!isDeepStrictEqual(
    machine.reviewed_sources.map(({ path }) => path),
    machine.reviewed_sources.map(({ path }) => path).sort(),
  )) throw new Error('reviewed_sources must use stable path order');
  if (!Array.isArray(machine.checks) || machine.checks.length === 0) {
    throw new Error('checks must be a nonempty array');
  }
  for (const check of machine.checks) {
    exactKeys(check, REPORT_CHECK_KEYS, 'Delivery review check');
    if (!CHECK_ID_PATTERN.test(check.check_id)) throw new Error('check_id is invalid');
    if (!machine.reviewed_task_ids.includes(check.task_id)) throw new Error('check task_id is not reviewed');
    string(check.command, 'review check command');
    if (!['pass', 'fail'].includes(check.result)) throw new Error('review check result is invalid');
    string(check.observation, 'review check observation');
  }
  if (!Array.isArray(machine.findings) || !Array.isArray(machine.blockers)) {
    throw new Error('findings and blockers must be arrays');
  }
  for (const finding of machine.findings) {
    exactKeys(finding, REPORT_FINDING_KEYS, 'Delivery review finding');
    if (!FINDING_ID_PATTERN.test(finding.finding_id)) throw new Error('finding_id is invalid');
    if (!machine.reviewed_task_ids.includes(finding.task_id)) throw new Error('finding task_id is not reviewed');
    if (!['P0', 'P1', 'P2', 'P3'].includes(finding.severity)) throw new Error('finding severity is invalid');
    if (!['open', 'resolved'].includes(finding.status)) throw new Error('finding status is invalid');
    string(finding.statement, 'finding statement');
    string(finding.evidence, 'finding evidence');
  }
  for (const blocker of machine.blockers) {
    exactKeys(blocker, REPORT_BLOCKER_KEYS, 'Delivery review blocker');
    if (!BLOCKER_ID_PATTERN.test(blocker.blocker_id)) throw new Error('blocker_id is invalid');
    if (!machine.reviewed_task_ids.includes(blocker.task_id)) throw new Error('blocker task_id is not reviewed');
    string(blocker.statement, 'blocker statement');
  }
  uniqueRecordIds(machine.checks, 'check_id', 'checks');
  uniqueRecordIds(machine.findings, 'finding_id', 'findings');
  uniqueRecordIds(machine.blockers, 'blocker_id', 'blockers');
  if (machine.review_status === 'accepted' && (
    machine.checks.some(({ result }) => result !== 'pass')
    || machine.findings.some(({ status }) => status === 'open')
    || machine.blockers.length > 0
  )) throw new Error('Accepted delivery report contains unresolved review evidence');
  if (machine.review_status === 'changes-required' && (
    machine.checks.every(({ result }) => result === 'pass')
    && machine.findings.every(({ status }) => status === 'resolved')
    && machine.blockers.length === 0
  )) throw new Error('Changes-required delivery report lacks a failed or open review observation');
}

/*
 * A light-track Task's commands are pinned to the repository root by
 * identity: its Increment Design red binding records one exact shell command
 * with no working-directory field, so lib/execution-plan.mjs requires
 * REPOSITORY_ROOT_WORKING_DIRECTORY there, and Delivery Evidence test_runs
 * must deep-equal those Task commands. Accepting it here is therefore forced
 * by that pin, and is deliberately by identity - the exact single-dot string,
 * never './', 'tests/.', or anything else carrying a '.' segment, which
 * safePath keeps rejecting on both tracks. The full chain never pins to the
 * root and keeps the unmodified rule.
 */
const REPOSITORY_ROOT_WORKING_DIRECTORY = '.';
const ARTIFACT_TRACKS = Object.freeze(['full-chain', 'light']);

function assertKnownTrack(track) {
  if (!ARTIFACT_TRACKS.includes(track)) {
    throw new Error('Delivery artifact track is unknown');
  }
}

function validateCommandWorkingDirectory(value, track) {
  if (track === 'light' && value === REPOSITORY_ROOT_WORKING_DIRECTORY) {
    return;
  }
  safePath(value, 'command working_directory');
}

function validateCommand(command, track) {
  exactKeys(command, COMMAND_KEYS, 'Delivery test command');
  string(command.executable, 'command executable');
  if (!command.executable.startsWith('/')) throw new Error('command executable must be absolute');
  if (!SOURCE_ID_PATTERN.test(command.executable_source_id)) throw new Error('command executable_source_id is invalid');
  stringArray(command.arguments, 'command arguments', { unique: false });
  validateCommandWorkingDirectory(command.working_directory, track);
}

function validateEvidenceMachine(machine, track) {
  stringArray(machine.report_ids, 'report_ids', { nonempty: true });
  if (machine.report_ids.some((id) => !REPORT_ID_PATTERN.test(id))) {
    throw new Error('report_ids contains an invalid Delivery Report ID');
  }
  if (!Array.isArray(machine.source_files) || machine.source_files.length === 0) {
    throw new Error('source_files must be a nonempty array');
  }
  for (const source of machine.source_files) {
    exactKeys(source, SOURCE_FILE_KEYS, 'Delivery source file');
    safePath(source.path, 'source file path');
    if (!['present', 'absent'].includes(source.state)) throw new Error('source file state is invalid');
    if (
      (source.state === 'present' && !HASH_PATTERN.test(source.sha256))
      || (source.state === 'absent' && source.sha256 !== null)
    ) throw new Error('source file hash is invalid');
  }
  if (new Set(machine.source_files.map(({ path }) => path)).size !== machine.source_files.length) {
    throw new Error('source_files paths must be unique');
  }
  if (!Array.isArray(machine.test_runs) || machine.test_runs.length === 0) {
    throw new Error('test_runs must be a nonempty array');
  }
  for (const run of machine.test_runs) {
    exactKeys(run, TEST_RUN_KEYS, 'Delivery test run');
    if (!RUN_ID_PATTERN.test(run.run_id)) throw new Error('run_id is invalid');
    if (!TASK_ID_PATTERN.test(run.task_id)) throw new Error('run task_id is invalid');
    if (!['verification', 'completion-evidence'].includes(run.run_kind)) {
      throw new Error('run_kind is invalid');
    }
    if (!Number.isSafeInteger(run.run_index) || run.run_index < 0) throw new Error('run_index is invalid');
    validateCommand(run.command, track);
    if (run.expected_exit_code !== 0) throw new Error('Delivery test run must expect exit 0');
    if (!HASH_PATTERN.test(run.stdout_sha256) || !HASH_PATTERN.test(run.stderr_sha256)) {
      throw new Error('Delivery test run output hashes are invalid');
    }
  }
  if (new Set(machine.test_runs.map(({ run_id }) => run_id)).size !== machine.test_runs.length) {
    throw new Error('test run IDs must be unique');
  }
  if (machine.delivery_decision !== 'delivered') throw new Error('delivery_decision must be delivered');
  if (!Array.isArray(machine.blockers) || machine.blockers.length !== 0) {
    throw new Error('Delivered evidence must have no blockers');
  }
}

export function parseDeliveryReportArtifact({
  sourceBytes,
  manifestNodeSnapshot,
  manifestProjectId,
}) {
  const parsed = machineBlock(decodeSource(sourceBytes), 'Machine Delivery Report');
  assertRegistration(
    parsed.attributes,
    manifestNodeSnapshot,
    manifestProjectId,
    'delivery-report',
    REPORT_ID_PATTERN,
  );
  assertMachineIdentity(
    parsed.machine,
    'delivery-report',
    parsed.attributes.artifact_id,
    manifestProjectId,
    REPORT_KEYS,
  );
  validateReportMachine(parsed.machine);
  const acceptedStatus = ['completed', 'verified', 'delivered'].includes(
    manifestNodeSnapshot.status,
  );
  if ((parsed.machine.review_status === 'accepted') !== acceptedStatus) {
    throw new Error('Delivery Report machine review_status disagrees with lifecycle status');
  }
  if (parsed.machine.review_status === 'changes-required' && manifestNodeSnapshot.status !== 'ready') {
    throw new Error('Changes-required Delivery Report must have ready status');
  }
  if (!isDeepStrictEqual(
    parsed.attributes.depends_on,
    parsed.machine.reviewed_task_ids,
  )) throw new Error('Delivery Report depends_on must equal reviewed_task_ids');
  return deepFreeze(structuredClone(parsed));
}

export function parseDeliveryEvidenceArtifact({
  sourceBytes,
  manifestNodeSnapshot,
  manifestProjectId,
  /*
   * Defaults to the full chain, so every existing caller and every artifact
   * that does not prove it is on the light track keeps the strict rule.
   */
  track = 'full-chain',
}) {
  assertKnownTrack(track);
  const parsed = machineBlock(decodeSource(sourceBytes), 'Machine Delivery Evidence');
  assertRegistration(
    parsed.attributes,
    manifestNodeSnapshot,
    manifestProjectId,
    'delivery-evidence',
    EVIDENCE_ID_PATTERN,
  );
  assertMachineIdentity(
    parsed.machine,
    'delivery-evidence',
    parsed.attributes.artifact_id,
    manifestProjectId,
    EVIDENCE_KEYS,
  );
  validateEvidenceMachine(parsed.machine, track);
  return deepFreeze(structuredClone(parsed));
}

export function assertAcceptedDeliveryReport(machine) {
  if (
    machine.review_status !== 'accepted'
    || machine.checks.some(({ result }) => result !== 'pass')
    || machine.findings.some(({ status }) => status === 'open')
    || machine.blockers.length > 0
  ) throw new Error('Delivery Report is not accepted');
}
