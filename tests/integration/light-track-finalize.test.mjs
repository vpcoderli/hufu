import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { createStableAuthoringContext } from '../../lib/catalog-context.mjs';
import { finalizeDelivery } from '../../lib/delivery-transaction.mjs';
import { transitionTask } from '../../lib/task-transaction.mjs';
import { taskExecutionAuthorityHash } from '../../lib/task-execution-authority.mjs';
import { observeAuthorizedWorkspacePaths } from '../../lib/workspace-authority.mjs';
import {
  machineFixture,
  registeredFixture,
} from '../helpers/artifact-catalog-fixtures.mjs';

const cli = fileURLToPath(
  new URL('../../scripts/artifact-graph.mjs', import.meta.url),
);
const projectId = 'orders';

/*
 * The light track's delivery identities. Everything before the Report is the
 * release-critical increment chain proven by tests/integration/cli.test.mjs
 * (existing-mode Profile -> Intent gate -> Design gate -> Plan -> Tasks); this
 * file carries that same chain the remaining distance, through execution,
 * review, and runtime finalization.
 */
const ids = Object.freeze({
  profile: 'PROF-SYS-001',
  intent: 'INT-INC-001',
  design: 'DSN-INC-001',
  plan: 'PLAN-INC-001',
  task: 'TASK-INC-001',
  localTask: 'TSK-000001',
  acceptance: 'ACC-000001',
  report: 'REPORT-INC-001',
  evidence: 'EVID-INC-001',
});

/*
 * A light-track Task's commands are pinned to the repository root: the
 * Increment Design's red binding records one exact shell command with no
 * working-directory field, so `executable + arguments` must render that
 * command and resolve against the root.
 */
const redCommand = Object.freeze({
  executable: process.execPath,
  arguments: ['tests/fixture.test.mjs'],
  working_directory: '.',
  executable_source_id: 'SRC-000001',
});

const passingOutput = 'fixture delivery pass\n';

function run(args) {
  return spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' });
}

function assertCommandSucceeded(result, label) {
  assert.equal(
    result.status,
    0,
    `${label}\nstdout:\n${result.stdout}\nstderr:\n${result.stderr}`,
  );
}

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

async function readManifest(root) {
  return JSON.parse(await readFile(
    path.join(root, '.ai-sdlc', 'manifest.json'),
    'utf8',
  ));
}

async function readManifestBytes(root) {
  return readFile(path.join(root, '.ai-sdlc', 'manifest.json'));
}

async function writeManifest(root, manifest) {
  await writeFile(
    path.join(root, '.ai-sdlc', 'manifest.json'),
    `${JSON.stringify(manifest, null, 2)}\n`,
  );
}

function designFixtureMachine() {
  const machine = machineFixture('increment-design');
  machine.red_bindings[0].command = [
    redCommand.executable,
    ...redCommand.arguments,
  ].join(' ');
  return machine;
}

function redEnvelope(designMachine) {
  const binding = designMachine.red_bindings[0];
  return `AI_SDLC_RED_OBSERVATION ${JSON.stringify({
    expected_exit_code: binding.expected_exit_code,
    ...binding.red_observation,
  })}\n`;
}

/*
 * The product the increment changes: one module the Design's delta_scope
 * names, and one runner the Design's red binding invokes. The runner emits the
 * exact RED envelope the Task start boundary demands while the module is
 * unimplemented, and the bound passing output once it is.
 */
async function writeProductFiles(root, designMachine) {
  await mkdir(path.join(root, 'lib'), { recursive: true });
  await writeFile(
    path.join(root, 'lib', 'fixture.mjs'),
    'export const runFixture = () => "missing";\n',
  );
  await mkdir(path.join(root, 'tests'), { recursive: true });
  await writeFile(path.join(root, 'tests', 'fixture.test.mjs'), `
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../lib/fixture.mjs', import.meta.url), 'utf8');
if (!source.includes('"observed"')) {
  process.stdout.write(${JSON.stringify(redEnvelope(designMachine))});
  process.exit(1);
}
process.stdout.write(${JSON.stringify(passingOutput)});
`.trimStart());
}

async function implementProduct(root) {
  const sourceBytes = Buffer.from(
    'export const runFixture = () => "observed";\n',
  );
  await writeFile(path.join(root, 'lib', 'fixture.mjs'), sourceBytes);
  return { sourceBytes, testOutput: Buffer.from(passingOutput) };
}

function planMachine(manifest, designMachine) {
  const contentHash = (artifactId) => manifest.artifacts[artifactId].content_hash;
  const qualified = (artifactId, recordId) => ({
    artifact_id: artifactId,
    record_id: recordId,
  });
  const binding = designMachine.red_bindings[0];
  const upstreams = [
    {
      artifact_id: ids.profile,
      artifact_type: 'project-profile',
      status: 'ready',
      content_hash: contentHash(ids.profile),
    },
    {
      artifact_id: ids.intent,
      artifact_type: 'increment-intent',
      status: 'approved',
      content_hash: contentHash(ids.intent),
    },
    {
      artifact_id: ids.design,
      artifact_type: 'increment-design',
      status: 'approved',
      content_hash: contentHash(ids.design),
    },
  ];
  const acceptanceRef = qualified(ids.intent, ids.acceptance);
  const bindingRef = qualified(ids.design, ids.acceptance);
  const evidenceSources = [
    {
      source_id: 'SRC-000001',
      kind: 'artifact',
      artifact_id: ids.profile,
      locator: { kind: 'executable', value: redCommand.executable },
      content_hash: contentHash(ids.profile),
    },
    {
      source_id: 'SRC-000002',
      kind: 'artifact',
      artifact_id: ids.design,
      locator: { kind: 'field', value: '/red_bindings/0/command' },
      content_hash: contentHash(ids.design),
    },
    {
      source_id: 'SRC-000003',
      kind: 'artifact',
      artifact_id: ids.intent,
      locator: { kind: 'record', value: ids.acceptance },
      content_hash: contentHash(ids.intent),
    },
  ];
  return {
    schema_version: '1.0',
    artifact_type: 'execution-plan',
    execution_plan_id: ids.plan,
    upstream_artifacts: upstreams,
    id_ledger: {
      high_water_marks: {
        PLAN: 1, SRC: 3, TSK: 1, UNK: 0,
      },
      retired_ids: [],
    },
    evidence_sources: evidenceSources,
    tasks: [{
      artifact_id: ids.task,
      task_id: ids.localTask,
      title: 'Implement runFixture from the approved increment binding',
      dependency_ids: [],
      upstream_bindings: upstreams.map(
        ({ artifact_id: artifactId, content_hash: hash }) => ({
          artifact_id: artifactId,
          content_hash: hash,
        }),
      ),
      preconditions: ['Every bound Projection v1 receipt remains current.'],
      authorized_writes: [{
        path: 'lib/fixture.mjs',
        symbols: ['runFixture'],
        operation: 'modify',
        file_ref: bindingRef,
        symbol_refs: [bindingRef],
      }],
      red: {
        command: structuredClone(redCommand),
        assertion_ref: bindingRef,
        assertion_id: `${ids.design}#${ids.acceptance}::red`,
        expected_failing_observation: {
          expected_exit_code: binding.expected_exit_code,
          ...structuredClone(binding.red_observation),
        },
      },
      green: { minimal_action: 'Implement only the bound runFixture behavior.' },
      verifications: [{
        command: structuredClone(redCommand),
        expected_observation: 'Exit 0 with the bound acceptance observed.',
      }],
      resource_claims: [{ resource: 'path:lib/fixture.mjs', lock: 'exclusive' }],
      rollback: {
        trigger: 'Verification fails.',
        actions: ['Restore the prior registered file bytes.'],
        command: structuredClone(redCommand),
        expected_observation: 'The baseline RED observation is restored.',
      },
      completion_evidence: [{
        claim: 'The bound acceptance is observed.',
        command: structuredClone(redCommand),
        expected_observation: 'Captured exit 0 and the assertion identity.',
      }],
      source_refs: evidenceSources.map(({ source_id: sourceId }) => sourceId),
      requirement_refs: [acceptanceRef],
      design_refs: [bindingRef],
      test_refs: [bindingRef],
    }],
    coverage: {
      requirements: [{
        upstream_ref: acceptanceRef,
        task_ids: [ids.localTask],
      }],
      designs: [{
        upstream_ref: bindingRef,
        task_ids: [ids.localTask],
      }],
      tests: [{
        upstream_ref: bindingRef,
        task_ids: [ids.localTask],
      }],
    },
    blocking_unknowns: [],
  };
}

async function registerFixture(root, artifactType, artifactId, options) {
  const fixture = registeredFixture(artifactType, { projectId, ...options });
  const file = path.join(root, '.ai-sdlc', 'artifacts', `${artifactId}.md`);
  await writeFile(file, fixture.text);
  assertCommandSucceeded(
    run(['register', root, file]),
    `register ${artifactId}`,
  );
  return fixture;
}

async function writeDeliveryArtifact(root, {
  artifactId,
  artifactType,
  status,
  dependsOn,
  machineHeading,
  machine,
}) {
  const file = path.join(root, '.ai-sdlc', 'artifacts', `${artifactId}.md`);
  const source = [
    '---',
    'schema_version: "1.0"',
    `artifact_id: ${artifactId}`,
    `artifact_type: ${artifactType}`,
    `project_id: ${projectId}`,
    `status: ${status}`,
    `depends_on: ${JSON.stringify(dependsOn)}`,
    'satisfies: []',
    'verified_by: []',
    'implemented_by: []',
    'supersedes: []',
    '---',
    `# ${artifactId}`,
    '',
    `## ${machineHeading}`,
    '```json',
    JSON.stringify(machine, null, 2),
    '```',
    '',
  ].join('\n');
  await writeFile(file, source);
  assertCommandSucceeded(
    run(['register', root, file]),
    `register ${artifactId}`,
  );
  return file;
}

async function acceptedReportMachine(root) {
  const manifest = await readManifest(root);
  const taskSource = await readFile(
    path.join(root, manifest.artifacts[ids.task].path),
    'utf8',
  );
  const taskMachine = JSON.parse(taskSource.match(
    /## Machine Task\n```json\n([\s\S]*?)\n```/,
  )[1]);
  const reviewedPaths = taskMachine.task.authorized_writes
    .map(({ path: sourcePath }) => sourcePath);
  return {
    schema_version: '1.0',
    artifact_type: 'delivery-report',
    artifact_id: ids.report,
    project_id: projectId,
    reviewed_task_ids: [ids.task],
    execution_authority_sha256: taskExecutionAuthorityHash(
      manifest.artifacts[ids.task].execution_authority,
    ),
    reviewed_sources: structuredClone(await observeAuthorizedWorkspacePaths(
      root,
      reviewedPaths,
    )),
    review_status: 'accepted',
    checks: [{
      check_id: 'RVW-000001',
      task_id: ids.task,
      command: 'node --check lib/fixture.mjs',
      result: 'pass',
      observation: 'The authorized increment diff matches the bound delta scope.',
    }],
    findings: [],
    blockers: [],
  };
}

function evidenceMachine(sourceBytes, testOutput) {
  return {
    schema_version: '1.0',
    artifact_type: 'delivery-evidence',
    artifact_id: ids.evidence,
    project_id: projectId,
    report_ids: [ids.report],
    source_files: [{
      path: 'lib/fixture.mjs',
      state: 'present',
      sha256: sha256(sourceBytes),
    }],
    test_runs: [
      ['verification', 0],
      ['completion-evidence', 0],
    ].map(([runKind, runIndex], index) => ({
      run_id: `RUN-${String(index + 1).padStart(6, '0')}`,
      task_id: ids.task,
      run_kind: runKind,
      run_index: runIndex,
      command: {
        executable: redCommand.executable,
        executable_source_id: redCommand.executable_source_id,
        arguments: [...redCommand.arguments],
        working_directory: redCommand.working_directory,
      },
      expected_exit_code: 0,
      stdout_sha256: sha256(testOutput),
      stderr_sha256: sha256(Buffer.alloc(0)),
    })),
    delivery_decision: 'delivered',
    blockers: [],
  };
}

/*
 * The full-chain history a real brownfield repository arrives carrying: a
 * Requirement from before this track existed, the Test Specification that
 * verified it, and the Task that implemented it - all superseded, all still in
 * the Manifest. This is the population the light track was built for, so it is
 * registered as real artifacts with real files (every registered node is
 * reopened and re-hashed by the delivery transaction, so synthetic nodes would
 * not survive), then marked superseded exactly as history is.
 *
 * The Task is hand-written rather than fixture-built: Tasks are only ever
 * produced by materialize-plan, so no fixture exists for one, and this one is
 * precisely a Task no current Plan produced.
 */
const historyIds = Object.freeze({
  requirement: 'REQ-ORD-001',
  test: 'TEST-OLD-001',
  task: 'TASK-OLD-001',
});

async function registerSupersededFullChainHistory(root) {
  await registerFixture(root, 'requirements', historyIds.requirement, {
    relations: { depends_on: [ids.profile] },
  });
  await registerFixture(root, 'test-spec', historyIds.test, {
    artifactId: historyIds.test,
    relations: { depends_on: [], satisfies: [historyIds.requirement] },
  });
  const taskFile = path.join(
    root,
    '.ai-sdlc',
    'artifacts',
    `${historyIds.task}.md`,
  );
  await writeFile(taskFile, [
    '---',
    'schema_version: "1.0"',
    `artifact_id: ${historyIds.task}`,
    'artifact_type: task',
    `project_id: ${projectId}`,
    'status: completed',
    'depends_on: []',
    `satisfies: ${JSON.stringify([historyIds.requirement])}`,
    'verified_by: []',
    'implemented_by: []',
    'supersedes: []',
    '---',
    `# ${historyIds.task}`,
    '',
    'Delivered under the full chain, before this repository adopted the',
    'increment track.',
    '',
  ].join('\n'));
  assertCommandSucceeded(
    run(['register', root, taskFile]),
    `register ${historyIds.task}`,
  );

  const manifest = await readManifest(root);
  for (const artifactId of Object.values(historyIds)) {
    manifest.artifacts[artifactId].status = 'superseded';
  }
  await writeManifest(root, manifest);
}

/*
 * Drives one brownfield increment from an existing-mode Profile to a
 * materialized, ready Task: both approval gates, the light-track Plan, and
 * materialization - every step through the real CLI. Split out of the Evidence
 * builder below so a case can act on the project while its Task is still
 * startable, which is the only window in which lib/task-transaction.mjs's own
 * route authorization is observable.
 */
async function lightTrackProjectAtMaterializedPlan(t, {
  brownfieldHistory = false,
} = {}) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ai-sdlc-light-track-'));
  t.after(() => rm(root, { force: true, recursive: true }));
  assertCommandSucceeded(
    run(['init', root, projectId]),
    'init light-track project',
  );
  await mkdir(path.join(root, '.ai-sdlc', 'artifacts'), { recursive: true });

  const designMachine = designFixtureMachine();
  await writeProductFiles(root, designMachine);

  await registerFixture(root, 'project-profile', ids.profile, {
    profileMode: 'existing',
  });
  /*
   * Registered before the increment starts, so the whole light-track chain -
   * both gates, planning, materialization, execution and finalization - runs
   * with the superseded history already in the graph, which is how a real
   * brownfield project meets it.
   */
  if (brownfieldHistory) await registerSupersededFullChainHistory(root);
  await registerFixture(root, 'increment-intent', ids.intent, {});
  assertCommandSucceeded(
    run(['approve', root, ids.intent, 'reviewer', 'intent approved']),
    'approve Increment Intent',
  );
  await registerFixture(root, 'increment-design', ids.design, {
    machine: designMachine,
  });
  assertCommandSucceeded(
    run(['approve', root, ids.design, 'reviewer', 'design approved']),
    'approve Increment Design',
  );

  const plan = planMachine(await readManifest(root), designMachine);
  await registerFixture(root, 'execution-plan', ids.plan, {
    artifactId: ids.plan,
    declaredStatus: 'ready',
    machine: plan,
    relations: {
      depends_on: plan.upstream_artifacts.map(
        ({ artifact_id: artifactId }) => artifactId,
      ),
      satisfies: [ids.intent],
    },
  });
  assertCommandSucceeded(
    run(['materialize-plan', root, ids.plan]),
    'materialize the light-track Plan',
  );
  return { root };
}

/*
 * Carries that same increment the rest of the way to a registered, ready
 * Delivery Evidence artifact: RED-bound execution, an accepted Delivery
 * Report, and Task completion.
 */
async function lightTrackProjectAtEvidence(t, {
  brownfieldHistory = false,
  evidenceDependsOn = [ids.report, ids.design, ids.task],
  evidenceStdout,
} = {}) {
  const { root } = await lightTrackProjectAtMaterializedPlan(t, {
    brownfieldHistory,
  });
  assertCommandSucceeded(
    run(['task', 'start', root, ids.task]),
    'start the light-track Task on its bound RED observation',
  );
  const { sourceBytes, testOutput } = await implementProduct(root);
  assertCommandSucceeded(
    run(['task', 'implement', root, ids.task]),
    'implement the light-track Task',
  );

  await writeDeliveryArtifact(root, {
    artifactId: ids.report,
    artifactType: 'delivery-report',
    status: 'completed',
    dependsOn: [ids.task],
    machineHeading: 'Machine Delivery Report',
    machine: await acceptedReportMachine(root),
  });
  assertCommandSucceeded(
    run(['task', 'complete', root, ids.task]),
    'complete the reviewed light-track Task',
  );

  await writeDeliveryArtifact(root, {
    artifactId: ids.evidence,
    artifactType: 'delivery-evidence',
    status: 'ready',
    dependsOn: evidenceDependsOn,
    machineHeading: 'Machine Delivery Evidence',
    /*
     * evidenceStdout forges the claimed stdout digest while the bound command
     * keeps emitting the real one, which is the only difference between an
     * honest Evidence artifact and a fabricated one.
     */
    machine: evidenceMachine(sourceBytes, evidenceStdout ?? testOutput),
  });

  return { root, sourceBytes, testOutput };
}

/*
 * The house atomicity assertion, per design-doc "Failure and recovery": a
 * refused finalization names its exact reason, leaves the Manifest bytes
 * untouched, and leaves the workflow in VERIFYING with nothing marked. Read
 * the bytes at call time so a case that had to register or mutate something
 * first still compares against the state finalization actually saw.
 */
async function assertFinalizationRefused(root, message) {
  const before = await readManifestBytes(root);
  await assert.rejects(finalizeDelivery(root, ids.evidence), { message });
  assert.deepEqual(await readManifestBytes(root), before);
  const manifest = await readManifest(root);
  assert.equal(manifest.workflow_state, 'VERIFYING');
  assert.equal(manifest.artifacts[ids.design].status, 'approved');
  assert.equal(manifest.artifacts[ids.evidence].status, 'ready');
}

/*
 * The release-critical light-track E2E, run to completion now that
 * lib/router.mjs:75 maps GATE_RULES.verified to 'satisfied'. Before that
 * fix, increment-design's approval_gate status matrix bounced a verified
 * Increment Design back to authoring instead of letting routeManifest reach
 * DELIVERED. Measured on a real delivered light-track manifest (Evidence
 * 'delivered', workflow 'DELIVERED') while the row still read 'author':
 *
 *   Design 'verified' -> invoke-skill / designing-ai-increment / STATUS_REQUIRES_AUTHORING
 *   Design 'approved' -> invoke-skill / validating-ai-delivery / COVERAGE_INCOMPLETE
 *
 * The two readings were a vise: coverage() only counts an Increment Intent
 * verified when every covering Design is 'verified', so the Design must be
 * marked, and the gate matrix used to refuse the route for it. See
 * tests/unit/router.test.mjs for the unit-level RED/GREEN pair that pins
 * this row directly.
 */
test('public commands carry one light-track increment to DELIVERED', async (t) => {
  const { root } = await lightTrackProjectAtEvidence(t);

  const routed = run(['route', root]);
  assertCommandSucceeded(routed, 'route at registered light-track Evidence');
  const route = JSON.parse(routed.stdout);
  assert.equal(route.action, 'invoke-skill');
  assert.equal(route.next_skill, 'validating-ai-delivery');
  assert.equal(route.workflow_state, 'VERIFYING');
  assert.deepEqual(route.selected_artifact_ids, [ids.evidence]);

  const finalized = run(['finalize-delivery', root, ids.evidence]);
  assertCommandSucceeded(finalized, 'finalize the light-track delivery');
  const result = JSON.parse(finalized.stdout);
  assert.equal(result.ok, true);
  assert.equal(result.evidence_id, ids.evidence);
  assert.equal(result.workflow_state, 'DELIVERED');
  /*
   * The public result key stays verified_test_ids on both tracks; on the light
   * track it carries the Increment Designs this delivery verified.
   */
  assert.deepEqual(result.verified_test_ids, [ids.design]);

  const manifest = await readManifest(root);
  assert.equal(manifest.artifacts[ids.design].status, 'verified');
  assert.equal(manifest.artifacts[ids.intent].status, 'approved');
  assert.equal(manifest.artifacts[ids.task].status, 'completed');
  assert.equal(manifest.artifacts[ids.evidence].status, 'delivered');
  assert.equal(manifest.workflow_state, 'DELIVERED');

  const validated = run(['validate', root]);
  assertCommandSucceeded(validated, 'validate the delivered light-track graph');
  assert.equal(validated.stdout, 'PASS: manifest is valid\n');

  const coverageResult = run(['coverage', root]);
  assertCommandSucceeded(coverageResult, 'coverage after light-track delivery');
  assert.deepEqual(JSON.parse(coverageResult.stdout), {
    requirements: 1,
    with_tests: 1,
    with_tasks: 1,
    verified: 1,
    implemented: 1,
  });

  const finalRoute = JSON.parse(run(['route', root]).stdout);
  assert.equal(finalRoute.action, 'complete');
  assert.equal(finalRoute.reason_code, 'DELIVERED');
  assert.deepEqual(finalRoute.selected_artifact_ids, [ids.evidence]);
});

/*
 * The release-critical E2E again, on the population this track actually
 * serves: the same increment carried to DELIVERED while a superseded
 * full-chain trio - Requirement, the Test Spec that verified it, the Task that
 * implemented it - sits in the Manifest the whole way. Everything the light
 * track relaxes for superseded history has to hold at once here, and each
 * assertion below names the rule it would catch:
 *
 * - the track stays light (resolveArtifactTrack skips superseded, so an
 *   inactive Test Spec is not mixed-track evidence);
 * - finalization's verification authority is the ACTIVE Increment Designs
 *   only, so verified_test_ids never picks up the old Test Spec, and the old
 *   Test Spec is never marked;
 * - the Task preconditions ("every current Task completed", one accepted
 *   Report per Task, the Evidence dependency set) count active Tasks only, so
 *   the historical Task neither has to be re-reviewed nor blocks delivery;
 * - validate and coverage judge the old relations by the rules of their own
 *   era (TRACK_TYPE_POLICY.light's constrains_superseded_sources: false), so
 *   a Test Spec satisfying a Requirement is still legal history and the old
 *   Requirement never enters the light track's coverage domain.
 */
test('a light-track increment delivers with superseded full-chain history present', async (t) => {
  const { root } = await lightTrackProjectAtEvidence(t, {
    brownfieldHistory: true,
  });
  const beforeManifest = await readManifest(root);
  for (const artifactId of Object.values(historyIds)) {
    assert.equal(beforeManifest.artifacts[artifactId].status, 'superseded');
  }

  const route = JSON.parse(run(['route', root]).stdout);
  assert.equal(route.next_skill, 'validating-ai-delivery');
  assert.deepEqual(route.selected_artifact_ids, [ids.evidence]);

  const finalized = run(['finalize-delivery', root, ids.evidence]);
  assertCommandSucceeded(
    finalized,
    'finalize the light-track delivery over superseded full-chain history',
  );
  const result = JSON.parse(finalized.stdout);
  assert.equal(result.ok, true);
  assert.equal(result.workflow_state, 'DELIVERED');
  assert.deepEqual(result.verified_test_ids, [ids.design]);

  const manifest = await readManifest(root);
  assert.equal(manifest.artifacts[ids.design].status, 'verified');
  assert.equal(manifest.artifacts[ids.evidence].status, 'delivered');
  assert.equal(manifest.workflow_state, 'DELIVERED');
  for (const artifactId of Object.values(historyIds)) {
    assert.deepEqual(
      manifest.artifacts[artifactId],
      beforeManifest.artifacts[artifactId],
    );
  }

  const validated = run(['validate', root]);
  assertCommandSucceeded(validated, 'validate the delivered brownfield graph');
  assert.equal(validated.stdout, 'PASS: manifest is valid\n');

  const coverageResult = run(['coverage', root]);
  assertCommandSucceeded(coverageResult, 'coverage after brownfield delivery');
  assert.deepEqual(JSON.parse(coverageResult.stdout), {
    requirements: 1,
    with_tests: 1,
    with_tasks: 1,
    verified: 1,
    implemented: 1,
  });

  const finalRoute = JSON.parse(run(['route', root]).stdout);
  assert.equal(finalRoute.action, 'complete');
  assert.equal(finalRoute.reason_code, 'DELIVERED');
  assert.deepEqual(finalRoute.selected_artifact_ids, [ids.evidence]);
});

/*
 * Replaces the current Profile with a greenfield-mode one, leaving every
 * increment artifact exactly where it is: the state a project reaches by
 * re-profiling a repository whose increment work is already underway. The
 * outgoing Profile is superseded rather than rewritten in place so that no
 * staleness cascade reaches the increment artifacts and the ONLY thing under
 * test is the mode.
 */
const greenfieldProfileId = 'PROF-SYS-002';

async function supersedeWithGreenfieldProfile(root) {
  await registerFixture(root, 'project-profile', greenfieldProfileId, {
    artifactId: greenfieldProfileId,
    profileMode: 'greenfield',
  });
  const manifest = await readManifest(root);
  manifest.artifacts[ids.profile].status = 'superseded';
  await writeManifest(root, manifest);
}

/*
 * Task 1 threaded the one shared profile-mode resolver into both transactions
 * so they re-derive the SAME route the CLI publishes. A consequence it called
 * out for review: a greenfield-mode project that still carries active
 * increment artifacts now fails closed inside the transactions too, on
 * lib/router.mjs's INCREMENT_ARTIFACTS_INVALID guard - which those
 * transactions could never reach while they passed no profile mode at all,
 * because an undefined mode always selected the full chain. Pinned here per
 * transaction, since the behavior change was accepted on review rather than
 * designed, and nothing else in the suite visits this state.
 *
 * What each half proves is worth being exact about: the published route
 * carries the discriminating fact (INCREMENT_ARTIFACTS_INVALID naming the
 * increment artifacts), while the transaction assertions pin that it fails
 * closed and leaves the Manifest untouched. The transaction's MESSAGE is the
 * generic route-authorization one, which a transaction resolving no profile
 * mode would also produce, so these two tests are not a second proof of the
 * mode threading - the release-critical E2E is that, since without it no
 * light-track Task can start at all.
 */
test('a greenfield Profile blocks the light-track Task transaction', async (t) => {
  const { root } = await lightTrackProjectAtMaterializedPlan(t);
  await supersedeWithGreenfieldProfile(root);

  const route = JSON.parse(run(['route', root]).stdout);
  assert.equal(route.blocked, true);
  assert.equal(route.reason_code, 'INCREMENT_ARTIFACTS_INVALID');
  assert.deepEqual(route.selected_artifact_ids, [ids.design, ids.intent]);

  const before = await readManifestBytes(root);
  await assert.rejects(
    transitionTask(root, ids.task, 'start'),
    { message: `Current project route does not authorize Task ${ids.task} action start` },
  );
  assert.deepEqual(await readManifestBytes(root), before);
  assert.equal((await readManifest(root)).artifacts[ids.task].status, 'ready');
});

test('a greenfield Profile blocks the light-track Delivery transaction', async (t) => {
  const { root } = await lightTrackProjectAtEvidence(t);
  await supersedeWithGreenfieldProfile(root);

  const route = JSON.parse(run(['route', root]).stdout);
  assert.equal(route.blocked, true);
  assert.equal(route.reason_code, 'INCREMENT_ARTIFACTS_INVALID');

  await assertFinalizationRefused(
    root,
    'Current project route does not authorize Delivery finalization',
  );
});

/*
 * Failure battery, case 1: forged Evidence. The Increment Design's bound
 * command still runs and still emits the observation the delivery was
 * reviewed on; only the Evidence artifact's claim about it is fabricated.
 * The transaction re-runs every bound command itself and compares digests, so
 * the forgery is caught at the replay, named by the run it belongs to.
 */
test('light-track finalization refuses a forged Evidence observation', async (t) => {
  const { root } = await lightTrackProjectAtEvidence(t, {
    evidenceStdout: Buffer.from('fixture delivery pass (forged)\n'),
  });

  await assertFinalizationRefused(
    root,
    'Fresh Delivery command observation disagrees with Evidence: RUN-000001',
  );
});

/*
 * Failure battery, case 2: post-registration source drift. The workspace
 * changes AFTER the Evidence artifact recorded the source digests it was
 * reviewed against - the ordinary "someone kept working" accident, not a
 * forgery. The edit deliberately keeps the bound command passing (the marker
 * the fixture runner looks for is untouched), so the replay would agree and
 * only the source binding can catch it.
 */
test('light-track finalization refuses source drift after Evidence registration', async (t) => {
  const { root, sourceBytes } = await lightTrackProjectAtEvidence(t);
  await writeFile(
    path.join(root, 'lib', 'fixture.mjs'),
    Buffer.concat([sourceBytes, Buffer.from('// drifted after registration\n')]),
  );

  await assertFinalizationRefused(
    root,
    'Current authorized source state disagrees with Delivery Evidence',
  );
});

/*
 * Failure battery, case 3: mixed evidence. An ACTIVE full-chain Test
 * Specification next to the live increment artifacts puts the project on two
 * tracks at once, and every track reader in the system fails closed to the
 * full chain rather than picking one (lib/authoring-phase-policy.mjs's
 * observeActiveTrackEvidence / isLightTrack, which lib/graph.mjs and
 * lib/router.mjs both read). So the refusal is not a delivery-specific rule at
 * all, and it is stricter than "the light finalize is declined": with the full
 * chain's rules restored, the increment's own relations stop being legal - a
 * Task satisfying an Increment Intent must satisfy requirements - so the graph
 * itself is blocking and the transaction stops at its first line, before any
 * route or precondition is consulted. Full-chain rules demanded, light
 * finalize refused, Manifest untouched.
 */
test('light-track finalization refuses an active full-chain Test Specification', async (t) => {
  const { root } = await lightTrackProjectAtEvidence(t);
  await registerFixture(root, 'test-spec', 'TEST-SYS-001', {
    artifactId: 'TEST-SYS-001',
    relations: { depends_on: [], satisfies: [] },
  });
  const manifest = await readManifest(root);
  assert.equal(manifest.artifacts['TEST-SYS-001'].status, 'ready');

  const route = JSON.parse(run(['route', root]).stdout);
  assert.equal(route.blocked, true);
  assert.equal(route.action, 'blocked');
  assert.equal(route.reason_code, 'GRAPH_INVALID');
  assert.ok(route.diagnostics.some(({ code, message, blocking }) => (
    blocking === true
    && code === 'RELATION_TYPE_INVALID'
    && message === `${ids.task} satisfies ${ids.intent} must reference requirements`
  )));

  await assertFinalizationRefused(
    root,
    'Delivery finalization requires a graph with no blocking diagnostics',
  );
});

/*
 * The Evidence dependency set is the track's too: reports, then this track's
 * verification authority, then Tasks. On the light track that middle group is
 * the Increment Designs, and the message says so - the only light-track row of
 * FINALIZATION_AUTHORITY_POLICY that had no coverage at all. Reordered rather
 * than truncated so the set is still complete and only its ordering rule is
 * under test; the check is an exact ordered comparison.
 */
test('light-track finalization refuses misordered Evidence dependencies', async (t) => {
  const { root } = await lightTrackProjectAtEvidence(t, {
    evidenceDependsOn: [ids.report, ids.task, ids.design],
  });

  await assertFinalizationRefused(
    root,
    'Delivery Evidence dependencies do not equal reports, Designs, and Tasks',
  );
});

/*
 * Carries the same increment one step further, through a successful
 * finalize-delivery, so the tests below start from a real DELIVERED
 * light-track Manifest: Increment Design 'verified', Evidence 'delivered',
 * workflow_state 'DELIVERED'. Every assertion about that state itself lives in
 * the release-critical E2E above; this only produces it.
 */
async function deliveredLightTrackProject(t) {
  const project = await lightTrackProjectAtEvidence(t);
  assertCommandSucceeded(
    run(['finalize-delivery', project.root, ids.evidence]),
    'finalize the light-track delivery',
  );
  return project;
}

/*
 * lib/catalog-context.mjs's signContext resolved an approval locator for every
 * approval-bearing ordered upstream unconditionally, the same unguarded shape
 * lib/execution-plan.mjs's validatePhaseApprovalAuthority carried before Task 2
 * threaded the DELIVERED carve-out through it. On the light track
 * finalizeDelivery leaves the Increment Design 'verified', and an approval
 * locator refuses any status but 'approved', so a `context` issued for
 * planning-ai-execution after a delivery threw
 * `Approval locator requires effective approved status` on an artifact whose
 * approval record is perfectly intact.
 *
 * No public command reaches it today: signContext demands a route that invokes
 * the expected skill, and a delivered light-track project routes
 * complete/DELIVERED, so the two conditions exclude each other. The state IS
 * constructible - and is exactly what a second increment produces the moment
 * the delivered project's Plan stops being current - so it is built here
 * directly: one status write onto the delivered Manifest's Plan reopens the
 * plan phase, which routes invoke-skill/planning-ai-execution while
 * workflow_state stays DELIVERED and the Design stays verified. The Design is
 * then an ordered upstream (selectAuthoringUpstreamArtifactIds' own
 * DELIVERED carve-out selects it) AND approval-bearing, which is the whole
 * defect in one manifest.
 */
test('a stable context signs a verified Increment Design after delivery', async (t) => {
  const { root } = await deliveredLightTrackProject(t);
  const manifest = await readManifest(root);
  assert.equal(manifest.artifacts[ids.design].status, 'verified');
  manifest.artifacts[ids.plan].status = 'stale';
  await writeManifest(root, manifest);

  const routed = run(['route', root]);
  assertCommandSucceeded(routed, 'route with the delivered Plan no longer current');
  const route = JSON.parse(routed.stdout);
  assert.equal(route.action, 'invoke-skill');
  assert.equal(route.next_skill, 'planning-ai-execution');
  assert.equal(route.workflow_state, 'DELIVERED');

  const context = await createStableAuthoringContext({
    root,
    expectedSkill: 'planning-ai-execution',
  });
  assert.deepEqual(context.ordered_artifact_ids, [
    ids.profile,
    ids.intent,
    ids.design,
  ]);
  const design = context.ordered_projections.find(
    ({ artifact_id: artifactId }) => artifactId === ids.design,
  );
  assert.equal(design.projection.effective_status, 'verified');
});

/*
 * The other half of the carve-out above, and the reason its condition names
 * the skill. planningUpstreamVerificationAuthority resolves the
 * planning-ai-execution upstream policy no matter which skill asked, and that
 * resolution REFUSES a graph on both tracks at once. So calling it for every
 * skill at DELIVERED would hand a brand-new failure to callers that never
 * needed the carve-out: a brownfield project that still carries active
 * full-chain artifacts beside its increments would stop being able to issue a
 * context for any full-chain authoring skill, on a route that is perfectly
 * legal.
 *
 * That state is reachable through public commands and is built here with
 * them: an existing-mode Profile, both increment gates approved, and one
 * ACTIVE (stale, NOT superseded - superseded history is the brownfield E2E's
 * case) Requirements artifact. The graph is mixed, so every track reader
 * falls back to the full chain, and the full chain's own first unsatisfied
 * phase is the stale Requirements artifact: invoke-skill /
 * writing-ai-requirements, unblocked. Its ordered upstream set is the Profile
 * alone - no approval-bearing receipt, nothing the carve-out could ever apply
 * to - which is exactly why resolving the authority for it is not just
 * unnecessary but harmful.
 */
test('a stable context still resolves for a full-chain skill on a delivered mixed graph', async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ai-sdlc-mixed-context-'));
  t.after(() => rm(root, { force: true, recursive: true }));
  assertCommandSucceeded(run(['init', root, projectId]), 'init mixed project');
  await mkdir(path.join(root, '.ai-sdlc', 'artifacts'), { recursive: true });

  await registerFixture(root, 'project-profile', ids.profile, {
    profileMode: 'existing',
  });
  await registerFixture(root, 'increment-intent', ids.intent, {});
  assertCommandSucceeded(
    run(['approve', root, ids.intent, 'reviewer', 'intent approved']),
    'approve Increment Intent',
  );
  await registerFixture(root, 'increment-design', ids.design, {});
  assertCommandSucceeded(
    run(['approve', root, ids.design, 'reviewer', 'design approved']),
    'approve Increment Design',
  );
  await registerFixture(root, 'requirements', historyIds.requirement, {
    relations: { depends_on: [ids.profile] },
  });

  const manifest = await readManifest(root);
  manifest.artifacts[historyIds.requirement].status = 'stale';
  manifest.workflow_state = 'DELIVERED';
  await writeManifest(root, manifest);

  const route = JSON.parse(run(['route', root]).stdout);
  assert.equal(route.blocked, false);
  assert.equal(route.action, 'invoke-skill');
  assert.equal(route.next_skill, 'writing-ai-requirements');
  assert.equal(route.workflow_state, 'DELIVERED');

  const context = await createStableAuthoringContext({
    root,
    expectedSkill: 'writing-ai-requirements',
  });
  assert.deepEqual(context.ordered_artifact_ids, [ids.profile]);
});

/*
 * The demanded set is the track's, and every status outside it fails closed
 * with the Manifest untouched. On the light track the Increment Design is an
 * approval-gated type, so a Design that is not approved reopens its own gate
 * and the route refuses finalization one layer before the precondition is
 * reached - the same defense in depth the full chain has, observed here so a
 * later relaxation of either layer cannot pass unnoticed.
 */
for (const status of ['approval-required', 'draft', 'stale', 'superseded']) {
  test(`light-track finalization refuses a ${status} Increment Design`, async (t) => {
    const { root } = await lightTrackProjectAtEvidence(t);
    const manifest = await readManifest(root);
    manifest.artifacts[ids.design].status = status;
    await writeManifest(root, manifest);
    const before = await readManifestBytes(root);

    await assert.rejects(
      finalizeDelivery(root, ids.evidence),
      { message: 'Current project route does not authorize Delivery finalization' },
    );

    assert.deepEqual(await readManifestBytes(root), before);
  });
}
