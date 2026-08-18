import { createHash } from 'node:crypto';
import { lstat, realpath } from 'node:fs/promises';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';

import { resolveArtifactTrack } from './authoring-phase-policy.mjs';
import { snapshotProfileMode } from './catalog-context.mjs';
import {
  assertAcceptedDeliveryReport,
  parseDeliveryEvidenceArtifact,
  parseDeliveryReportArtifact,
} from './delivery-artifacts.mjs';
import {
  issueExecutableAuthority,
  resolveExecutableObservation,
  revalidateExecutableAuthorityReceipt,
} from './executable-authority.mjs';
import { TRACK_TYPE_POLICY, coverage, diagnoseManifest } from './graph.mjs';
import { transactWithStableRegisteredArtifacts } from './manifest.mjs';
import { parseMaterializedTaskArtifact } from './plan-materialization.mjs';
import { routeManifest } from './router.mjs';
import {
  authorizeMaterializedTasks,
  taskAuthorityArtifactIds,
} from './task-authority.mjs';
import {
  assertReportBindsCurrentExecution,
  assertReportBindsReviewedSources,
} from './task-execution-authority.mjs';
import {
  assertWorkspaceAuthority,
  assertWorkspaceAuthorityCurrent,
  observeAuthorizedWorkspacePaths,
} from './workspace-authority.mjs';
import { runBoundedCommand } from './bounded-command.mjs';

const MAX_COMMAND_OUTPUT_BYTES = 4 * 1024 * 1024;
const COMMAND_TIMEOUT_MS = 5 * 60 * 1000;
const EVIDENCE_ID_PATTERN = /^EVID-[A-Z0-9]+-[0-9]{3}$/;

/*
 * What finalization demands of the track's verification authority, keyed by
 * the artifact type TRACK_TYPE_POLICY[track].coverage_tests names - never by
 * the track itself, so this table cannot become a second definition of which
 * track a project is on. Both rows are "the current authority for this type,
 * plus the status finalization itself writes", which is what makes the
 * transaction idempotent under replay: a Test Specification is current at
 * 'ready', an Increment Design at 'approved' (its gate's satisfied status,
 * exactly as lib/graph.mjs's TASK_DEPENDENCY_STATUS_POLICY reads them), and
 * 'verified' is the status this transaction leaves behind on either track.
 */
const FINALIZATION_AUTHORITY_POLICY = Object.freeze({
  'test-spec': Object.freeze({
    statuses: Object.freeze(['ready', 'verified']),
    demand_message: 'Delivery finalization requires current ready Test Specifications',
    dependency_message: 'Delivery Evidence dependencies do not equal reports, Tests, and Tasks',
  }),
  'increment-design': Object.freeze({
    statuses: Object.freeze(['approved', 'verified']),
    demand_message: 'Delivery finalization requires current approved Increment Designs',
    dependency_message: 'Delivery Evidence dependencies do not equal reports, Designs, and Tasks',
  }),
});

function compareIds(left, right) {
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function registeredById(registeredArtifacts) {
  return new Map(registeredArtifacts.map((artifact) => [
    artifact.artifactId,
    artifact,
  ]));
}

function activeNodes(manifest, type) {
  return Object.values(manifest.artifacts)
    .filter((node) => node.artifact_type === type && node.status !== 'superseded')
    .sort((left, right) => compareIds(left.artifact_id, right.artifact_id));
}

function withinRoot(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative === '' || (
    relative !== '..'
    && !relative.startsWith(`..${path.sep}`)
    && !path.isAbsolute(relative)
  );
}

async function stableWorkingDirectory(physicalRoot, relativePath) {
  const candidate = path.resolve(physicalRoot, ...relativePath.split('/'));
  const resolved = await realpath(candidate);
  if (!withinRoot(physicalRoot, resolved)) {
    throw new Error(`Delivery command working directory escapes project root: ${relativePath}`);
  }
  const entry = await lstat(resolved);
  if (!entry.isDirectory()) throw new Error(`Delivery command working directory is not a directory: ${relativePath}`);
  return resolved;
}

async function runCommand(physicalRoot, declaredRun) {
  const cwd = await stableWorkingDirectory(
    physicalRoot,
    declaredRun.command.working_directory,
  );
  const observed = await runBoundedCommand({
    executable: declaredRun.command.executable,
    arguments: declaredRun.command.arguments,
    cwd,
    timeoutMs: COMMAND_TIMEOUT_MS,
    maxOutputBytes: MAX_COMMAND_OUTPUT_BYTES,
    label: `Delivery command ${declaredRun.run_id}`,
  });
  return Object.freeze({
    run_id: declaredRun.run_id,
    task_id: declaredRun.task_id,
    run_kind: declaredRun.run_kind,
    run_index: declaredRun.run_index,
    exit_code: observed.exit_code,
    stdout_sha256: sha256(observed.stdout),
    stderr_sha256: sha256(observed.stderr),
  });
}

function executableEntries(testRuns) {
  const bySourceId = new Map();
  for (const run of testRuns) {
    const entry = {
      source_id: run.command.executable_source_id,
      executable: run.command.executable,
    };
    const previous = bySourceId.get(entry.source_id);
    if (previous !== undefined && previous.executable !== entry.executable) {
      throw new Error(`Executable Evidence identity is rebound: ${entry.source_id}`);
    }
    bySourceId.set(entry.source_id, entry);
  }
  return [...bySourceId.values()].sort((left, right) => compareIds(
    left.source_id,
    right.source_id,
  ));
}

function expectedSourceFiles(parsedTasks) {
  const byPath = new Map();
  for (const parsed of parsedTasks) {
    for (const write of parsed.machine.task.authorized_writes) {
      const state = write.operation === 'delete' ? 'absent' : 'present';
      const previous = byPath.get(write.path);
      if (previous !== undefined && previous !== state) {
        throw new Error(`Authorized write has conflicting final state: ${write.path}`);
      }
      byPath.set(write.path, state);
    }
  }
  return [...byPath]
    .sort(([left], [right]) => compareIds(left, right))
    .map(([sourcePath, state]) => ({ path: sourcePath, state }));
}

function expectedRuns(parsedTasks) {
  const runs = [];
  const sortedTasks = [...parsedTasks].sort((left, right) => compareIds(
    left.machine.artifact_id,
    right.machine.artifact_id,
  ));
  for (const parsed of sortedTasks) {
    parsed.machine.task.verifications.forEach((verification, runIndex) => {
      runs.push({
        run_id: `RUN-${String(runs.length + 1).padStart(6, '0')}`,
        task_id: parsed.machine.artifact_id,
        run_kind: 'verification',
        run_index: runIndex,
        command: structuredClone(verification.command),
        expected_exit_code: 0,
      });
    });
    parsed.machine.task.completion_evidence.forEach((claim, runIndex) => {
      runs.push({
        run_id: `RUN-${String(runs.length + 1).padStart(6, '0')}`,
        task_id: parsed.machine.artifact_id,
        run_kind: 'completion-evidence',
        run_index: runIndex,
        command: structuredClone(claim.command),
        expected_exit_code: 0,
      });
    });
  }
  return runs;
}

function assertEvidenceBindings(machine, expectedFiles, expectedTestRuns) {
  const declaredFileBindings = machine.source_files.map(({ path: sourcePath, state }) => ({
    path: sourcePath,
    state,
  }));
  if (!isDeepStrictEqual(declaredFileBindings, expectedFiles)) {
    throw new Error('Delivery Evidence source_files do not equal authorized Task writes');
  }
  const declaredRunBindings = machine.test_runs.map((run) => ({
    run_id: run.run_id,
    task_id: run.task_id,
    run_kind: run.run_kind,
    run_index: run.run_index,
    command: run.command,
    expected_exit_code: run.expected_exit_code,
  }));
  if (!isDeepStrictEqual(declaredRunBindings, expectedTestRuns)) {
    throw new Error('Delivery Evidence test_runs do not equal Task completion commands');
  }
}

function assertOutputMatches(declared, observed) {
  if (
    observed.exit_code !== declared.expected_exit_code
    || observed.stdout_sha256 !== declared.stdout_sha256
    || observed.stderr_sha256 !== declared.stderr_sha256
  ) throw new Error(`Fresh Delivery command observation disagrees with Evidence: ${declared.run_id}`);
}

export async function finalizeDelivery(root, evidenceId) {
  if (typeof root !== 'string' || root.length === 0) {
    throw new TypeError('Delivery transaction root must be a nonempty string');
  }
  if (typeof evidenceId !== 'string' || !EVIDENCE_ID_PATTERN.test(evidenceId)) {
    throw new TypeError('Delivery transaction requires a complete Evidence artifact ID');
  }

  return transactWithStableRegisteredArtifacts(root, async (transaction) => {
    const physicalRoot = transaction.physicalRoot;
    const snapshot = transaction.manifestSnapshot;
    const blocking = diagnoseManifest(snapshot).filter(({ blocking: value }) => value === true);
    if (blocking.length > 0) throw new Error('Delivery finalization requires a graph with no blocking diagnostics');

    /*
     * Both routes this transaction derives - the one that authorizes
     * finalization and the one that must come back DELIVERED - read the same
     * profile mode the public route reads, resolved once from this frozen
     * snapshot. routeManifest selects the light track's phases only when it is
     * told the Profile is existing-mode, and the manifest graph carries no
     * mode, so without it a light-track project routes back to the full
     * chain's first missing phase and finalization is unreachable.
     */
    const profileMode = snapshotProfileMode(transaction);
    const initialRoute = routeManifest(snapshot, { profileMode });
    if (
      initialRoute.ok !== true
      || initialRoute.blocked !== false
      || initialRoute.action !== 'invoke-skill'
      || initialRoute.next_skill !== 'validating-ai-delivery'
      || !initialRoute.selected_artifact_ids.includes(evidenceId)
    ) throw new Error('Current project route does not authorize Delivery finalization');

    const artifactsById = registeredById(transaction.registeredArtifacts);
    const evidenceArtifact = artifactsById.get(evidenceId);
    if (evidenceArtifact?.nodeSnapshot.artifact_type !== 'delivery-evidence') {
      throw new Error(`${evidenceId} is not a registered Delivery Evidence artifact`);
    }
    if (evidenceArtifact.nodeSnapshot.status !== 'ready') {
      throw new Error('Delivery Evidence must be ready before runtime finalization');
    }
    /*
     * One track resolution for the whole transaction, from the one shared
     * authority: it tells the Evidence parser which command shapes are legal
     * (a light-track Task pins every command to the repository root) and it
     * selects, through TRACK_TYPE_POLICY, the artifact type that carries this
     * project's verification authority - Test Specifications on the full
     * chain, Increment Designs on the light track.
     */
    const track = resolveArtifactTrack(Object.values(snapshot.artifacts));
    const authorityType = TRACK_TYPE_POLICY[track].coverage_tests;
    const authorityPolicy = FINALIZATION_AUTHORITY_POLICY[authorityType];
    const evidence = parseDeliveryEvidenceArtifact({
      sourceBytes: evidenceArtifact.sourceBytes,
      manifestNodeSnapshot: evidenceArtifact.nodeSnapshot,
      manifestProjectId: transaction.projectId,
      track,
    });

    const taskIds = taskAuthorityArtifactIds(snapshot);
    if (taskIds.length === 0) throw new Error('Delivery finalization requires materialized Tasks');
    await authorizeMaterializedTasks({
      manifestSnapshot: snapshot,
      projectId: transaction.projectId,
      registeredArtifacts: transaction.registeredArtifacts,
      taskArtifactIds: taskIds,
    });
    const taskNodes = activeNodes(snapshot, 'task');
    if (taskNodes.length !== taskIds.length || taskNodes.some(({ status }) => status !== 'completed')) {
      throw new Error('Every current Task must be completed before Delivery finalization');
    }
    const parsedTasks = taskNodes.map((node) => {
      const artifact = artifactsById.get(node.artifact_id);
      return parseMaterializedTaskArtifact({
        sourceBytes: artifact.sourceBytes,
        manifestNodeSnapshot: node,
        manifestProjectId: transaction.projectId,
      });
    });

    const reportNodes = activeNodes(snapshot, 'delivery-report');
    if (reportNodes.length === 0) throw new Error('Delivery finalization requires an accepted Delivery Report');
    const reportIds = reportNodes.map(({ artifact_id: artifactId }) => artifactId);
    if (!isDeepStrictEqual(evidence.machine.report_ids, reportIds)) {
      throw new Error('Delivery Evidence report_ids do not equal current Delivery Reports');
    }
    const reportCountByTask = new Map(taskIds.map((taskId) => [taskId, 0]));
    const reportByTask = new Map();
    for (const node of reportNodes) {
      if (!['completed', 'verified', 'delivered'].includes(node.status)) {
        throw new Error(`Delivery Report is not accepted: ${node.artifact_id}`);
      }
      const artifact = artifactsById.get(node.artifact_id);
      const report = parseDeliveryReportArtifact({
        sourceBytes: artifact.sourceBytes,
        manifestNodeSnapshot: node,
        manifestProjectId: transaction.projectId,
      });
      assertAcceptedDeliveryReport(report.machine);
      assertReportBindsCurrentExecution(report.machine, snapshot);
      for (const taskId of report.machine.reviewed_task_ids) {
        reportCountByTask.set(taskId, (reportCountByTask.get(taskId) ?? 0) + 1);
        reportByTask.set(taskId, report.machine);
      }
    }
    if (
      reportNodes.length !== taskIds.length
      || taskIds.some((taskId) => reportCountByTask.get(taskId) !== 1)
      || [...reportCountByTask.keys()].some((taskId) => !taskIds.includes(taskId))
    ) {
      throw new Error('Accepted Delivery Reports do not map one-to-one to current Tasks');
    }

    const authorityNodes = activeNodes(snapshot, authorityType);
    if (
      authorityNodes.length === 0
      || authorityNodes.some(
        ({ status }) => !authorityPolicy.statuses.includes(status),
      )
    ) {
      throw new Error(authorityPolicy.demand_message);
    }
    const expectedDependencies = [
      ...reportIds,
      ...authorityNodes.map(({ artifact_id: artifactId }) => artifactId),
      ...taskIds,
    ];
    if (!isDeepStrictEqual(evidenceArtifact.nodeSnapshot.depends_on, expectedDependencies)) {
      throw new Error(authorityPolicy.dependency_message);
    }

    const currentCoverage = coverage(snapshot);
    if (
      currentCoverage.requirements === 0
      || currentCoverage.requirements !== currentCoverage.with_tests
      || currentCoverage.requirements !== currentCoverage.implemented
    ) throw new Error('Delivery finalization requires complete Test and implementation coverage');

    const sourceBindings = expectedSourceFiles(parsedTasks);
    const runBindings = expectedRuns(parsedTasks);
    const authorizedPaths = sourceBindings.map(({ path: sourcePath }) => sourcePath);
    let workspaceAuthority;
    for (const node of taskNodes) {
      assertWorkspaceAuthority(node.workspace_authority, authorizedPaths);
      if (workspaceAuthority === undefined) workspaceAuthority = node.workspace_authority;
      if (!isDeepStrictEqual(node.workspace_authority, workspaceAuthority)) {
        throw new Error('Current Tasks do not share one workspace authority');
      }
      if (
        node.execution_authority?.authority_version !== 'ai-sdlc/task-execution-authority/1'
        || !Array.isArray(node.execution_authority.implementation_observations)
        || node.execution_authority.implementation_observations.length === 0
      ) throw new Error(`Task lacks runtime execution observations: ${node.artifact_id}`);
    }
    await assertWorkspaceAuthorityCurrent(physicalRoot, workspaceAuthority);
    assertEvidenceBindings(evidence.machine, sourceBindings, runBindings);
    const beforeSources = await observeAuthorizedWorkspacePaths(
      physicalRoot,
      sourceBindings.map(({ path: sourcePath }) => sourcePath),
    );
    if (!isDeepStrictEqual(beforeSources, evidence.machine.source_files)) {
      throw new Error('Current authorized source state disagrees with Delivery Evidence');
    }
    const currentSourceByPath = new Map(beforeSources.map((entry) => [entry.path, entry]));
    for (let index = 0; index < taskNodes.length; index += 1) {
      const taskPaths = parsedTasks[index].machine.task.authorized_writes
        .map(({ path: sourcePath }) => sourcePath)
        .sort(compareIds);
      const reviewedSources = taskPaths.map((sourcePath) => currentSourceByPath.get(sourcePath));
      assertReportBindsReviewedSources(
        reportByTask.get(taskNodes[index].artifact_id),
        parsedTasks[index].machine,
        reviewedSources,
      );
    }
    const executableAuthority = await issueExecutableAuthority({
      entries: executableEntries(evidence.machine.test_runs),
    });
    const observations = [];
    for (const declaredRun of evidence.machine.test_runs) {
      await revalidateExecutableAuthorityReceipt(executableAuthority);
      resolveExecutableObservation(executableAuthority, {
        source_id: declaredRun.command.executable_source_id,
        executable: declaredRun.command.executable,
      });
      let observed;
      try {
        observed = await runCommand(physicalRoot, declaredRun);
      } finally {
        await revalidateExecutableAuthorityReceipt(executableAuthority);
      }
      assertOutputMatches(declaredRun, observed);
      observations.push(observed);
    }
    const afterSources = await observeAuthorizedWorkspacePaths(
      physicalRoot,
      sourceBindings.map(({ path: sourcePath }) => sourcePath),
    );
    if (!isDeepStrictEqual(afterSources, beforeSources)) {
      throw new Error('Authorized source state changed during fresh Delivery validation');
    }
    await assertWorkspaceAuthorityCurrent(physicalRoot, workspaceAuthority);
    transaction.addPrecommitCheck(async () => {
      await assertWorkspaceAuthorityCurrent(physicalRoot, workspaceAuthority);
      const currentSources = await observeAuthorizedWorkspacePaths(
        physicalRoot,
        sourceBindings.map(({ path: sourcePath }) => sourcePath),
      );
      if (!isDeepStrictEqual(currentSources, afterSources)) {
        throw new Error('Authorized source state changed before Delivery commit');
      }
    });

    for (const node of authorityNodes) {
      transaction.manifest.artifacts[node.artifact_id].status = 'verified';
    }
    transaction.manifest.artifacts[evidenceId].status = 'delivered';
    transaction.manifest.workflow_state = 'DELIVERED';

    const finalCoverage = coverage(transaction.manifest);
    if (
      finalCoverage.requirements !== finalCoverage.verified
      || finalCoverage.requirements !== finalCoverage.implemented
    ) throw new Error('Delivery finalization did not produce complete verified coverage');
    const finalRoute = routeManifest(transaction.manifest, { profileMode });
    if (
      finalRoute.ok !== true
      || finalRoute.blocked !== false
      || finalRoute.action !== 'complete'
      || finalRoute.reason_code !== 'DELIVERED'
      || !finalRoute.selected_artifact_ids.includes(evidenceId)
    ) throw new Error('Delivery finalization did not produce the DELIVERED route');

    return Object.freeze({
      ok: true,
      evidence_id: evidenceId,
      /*
       * The public key stays verified_test_ids on both tracks: it carries the
       * IDs of whatever artifacts this project's track verifies (Test
       * Specifications, or Increment Designs on the light track). Renaming or
       * forking it would break the frozen public output shape for no
       * enforcement gain.
       */
      verified_test_ids: Object.freeze(
        authorityNodes.map(({ artifact_id: artifactId }) => artifactId),
      ),
      workflow_state: 'DELIVERED',
      observations: Object.freeze(observations),
      route: finalRoute,
    });
  });
}
