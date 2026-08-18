import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

import {
  machineFixture,
  registeredFixture,
} from '../helpers/artifact-catalog-fixtures.mjs';
import { requirementsDocument } from '../helpers/requirements-v38.mjs';
import { finalizeDelivery } from '../../lib/delivery-transaction.mjs';
import { parseFrontmatter } from '../../lib/frontmatter.mjs';
import { loadManifest, saveManifest } from '../../lib/manifest.mjs';
import { materializePlan } from '../../lib/plan-materialization.mjs';
import { taskExecutionAuthorityHash } from '../../lib/task-execution-authority.mjs';
import { observeAuthorizedWorkspacePaths } from '../../lib/workspace-authority.mjs';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const cli = path.join(packageRoot, 'scripts/artifact-graph.mjs');
const projectId = 'handoff-project';

const ids = Object.freeze({
  profile: 'PROF-SYS-001',
  requirement: 'REQ-ORD-001',
  architecture: 'ARCH-ARC-001',
  hld: 'HLD-CMP-001',
  dld: 'DLD-SYS-001',
  test: 'TEST-SYS-001',
  plan: 'PLAN-SYS-001',
  task: 'TASK-ALPHA-001',
  localTask: 'TSK-000001',
});

const DESIGN_KINDS = new Set([
  'source-layout',
  'file-change',
  'symbol-change',
  'signature',
  'behavior',
  'state-transition',
  'error-mapping',
  'transaction-rule',
  'dependency-change',
  'security-boundary',
  'observability-change',
  'migration-rule',
  'concurrency-rule',
]);

const qualified = (artifact_id, record_id) => ({
  artifact_id,
  record_id,
});

function run(args, { environment = {}, imports = [] } = {}) {
  return spawnSync(
    process.execPath,
    [
      ...imports.flatMap((file) => [
        '--import',
        pathToFileURL(file).href,
      ]),
      cli,
      ...args,
    ],
    {
      encoding: 'utf8',
      env: { ...process.env, ...environment },
    },
  );
}

function assertCommandSucceeded(result, label) {
  assert.equal(
    result.status,
    0,
    `${label}\nstdout:\n${result.stdout}\nstderr:\n${result.stderr}`,
  );
}

function assertNoStackTrace(result) {
  assert.doesNotMatch(result.stderr, /\n\s+at\s/);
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

function configureMachine(artifactType, artifactId, {
  executable = process.execPath,
  disjointPlan = false,
} = {}) {
  const machine = artifactType === 'requirements'
    ? requirementsDocument({
      includeQuality: true,
      includeUncertainty: false,
    })
    : machineFixture(artifactType);
  if (artifactType === 'requirements') {
    machine.requirements[0].requirement_id = artifactId;
  } else if (artifactType === 'architecture') {
    machine.architecture_id = artifactId;
    machine.blocking_unknowns = [];
  } else if (artifactType === 'high-level-design') {
    machine.high_level_design_id = artifactId;
    machine.blocking_unknowns = [];
  } else if (artifactType === 'detailed-design') {
    machine.detailed_design_id = artifactId;
    machine.blocking_unknowns = [];
    machine.files[0].path = 'src/alpha.mjs';
    machine.files[0].change_kind = 'modify';
    machine.files[0].symbol_ids = ['SYM-000001'];
    machine.symbols[0].file_id = 'FIL-000001';
    machine.symbols[0].qualified_name = 'Alpha.run';
    machine.symbols[0].change_kind = 'modify';
    machine.symbols[0].behavior_ids = ['BEH-000001'];
    machine.behaviors[0].symbol_id = 'SYM-000001';
    if (disjointPlan) {
      const betaFile = structuredClone(machine.files[0]);
      betaFile.file_id = 'FIL-000002';
      betaFile.path = 'src/beta.mjs';
      betaFile.symbol_ids = ['SYM-000002'];
      const betaSymbol = structuredClone(machine.symbols[0]);
      betaSymbol.symbol_id = 'SYM-000002';
      betaSymbol.file_id = 'FIL-000002';
      betaSymbol.qualified_name = 'Beta.run';
      betaSymbol.behavior_ids = ['BEH-000002'];
      const betaBehavior = structuredClone(machine.behaviors[0]);
      betaBehavior.behavior_id = 'BEH-000002';
      betaBehavior.symbol_id = 'SYM-000002';
      machine.files.push(betaFile);
      machine.symbols.push(betaSymbol);
      machine.behaviors.push(betaBehavior);
    }
  } else if (artifactType === 'test-spec') {
    machine.test_spec_id = artifactId;
    machine.blocking_unknowns = [];
    const testCase = machine.cases[0];
    testCase.name = 'Alpha RED behavior';
    testCase.target = {
      kind: 'behavior',
      upstream_ref: qualified(ids.dld, 'BEH-000001'),
      public_locator: 'Alpha.run',
    };
    testCase.level = 'unit';
    testCase.command = {
      executable,
      executable_source_id: 'SRC-000001',
      arguments: ['alpha.test.mjs'],
      working_directory: 'tests',
    };
    testCase.red_observation = {
      expected_exit_code: 1,
      assertion_id: `${artifactId}#${testCase.case_id}::red`,
      operator: 'strict-not-equal',
      expected_value: 'ready',
      observed_value: 'missing',
    };
    testCase.configuration = {
      files: [],
      environment: ['TZ=UTC'],
      options: [],
    };
    testCase.action = {
      operation: 'invoke Alpha.run',
      inputs: ['fixture:alpha'],
    };
    testCase.oracle = {
      observation: 'Alpha.run return value',
      observation_point: 'public-interface',
      comparator: 'strict-equal',
      expected: 'ready',
      basis_ref: qualified(ids.requirement, ids.requirement),
    };
    testCase.behavior_refs = [qualified(ids.dld, 'BEH-000001')];
    testCase.determinism = {
      clock: 'fixed',
      randomness: 'seeded',
      scheduling: 'serial',
      external_io: 'none',
      repeat_policy: 'one deterministic run',
    };
    testCase.evidence = {
      captures: ['exit-code'],
      redactions: [],
      retention: 'plan run',
    };
    testCase.source_refs = ['SRC-000001'];
    testCase.requirement_refs = [
      qualified(ids.requirement, ids.requirement),
    ];
    if (disjointPlan) {
      const betaCase = structuredClone(testCase);
      betaCase.case_id = 'TCS-000002';
      betaCase.name = 'Beta RED behavior';
      betaCase.target = {
        kind: 'behavior',
        upstream_ref: qualified(ids.dld, 'BEH-000002'),
        public_locator: 'Beta.run',
      };
      betaCase.command.arguments = ['beta.test.mjs'];
      betaCase.red_observation.assertion_id = `${artifactId}#TCS-000002::red`;
      betaCase.action = {
        operation: 'invoke Beta.run',
        inputs: ['fixture:beta'],
      };
      betaCase.oracle.observation = 'Beta.run return value';
      betaCase.behavior_refs = [qualified(ids.dld, 'BEH-000002')];
      betaCase.setup[0].step_id = 'STP-000003';
      betaCase.teardown[0].step_id = 'STP-000004';
      machine.cases.push(betaCase);
    }
  }
  return machine;
}

async function writeAndRegister(
  root,
  artifactType,
  artifactId,
  relations,
  machine = configureMachine(artifactType, artifactId),
  options = {},
) {
  const fixture = registeredFixture(artifactType, {
    artifactId,
    machine,
    projectId,
    relations,
    ...options,
  });
  const file = path.join(root, '.ai-sdlc', 'artifacts', `${artifactId}.md`);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, fixture.bytes);
  const result = run(['register', root, file]);
  assertCommandSucceeded(result, `register ${artifactId}`);
  assert.equal(JSON.parse(result.stdout).artifact_id, artifactId);
  return { file, fixture };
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
  const registered = run(['register', root, file]);
  assertCommandSucceeded(registered, `register ${artifactId}`);
  return file;
}

async function writeDeliveryProductFiles(root) {
  const sourceBytes = Buffer.from('export const alpha = "ready";\n');
  await writeFile(path.join(root, 'src', 'alpha.mjs'), sourceBytes);
  const testOutput = Buffer.from('alpha delivery pass\n');
  return { sourceBytes, testOutput };
}

async function writeInitialProductFiles(root, { disjointPlan = false } = {}) {
  const redEnvelope = `AI_SDLC_RED_OBSERVATION ${JSON.stringify({
    expected_exit_code: 1,
    assertion_id: `${ids.test}#TCS-000001::red`,
    operator: 'strict-not-equal',
    expected_value: 'ready',
    observed_value: 'missing',
  })}\n`;
  await mkdir(path.join(root, 'src'), { recursive: true });
  await writeFile(
    path.join(root, 'src', 'alpha.mjs'),
    'export const alpha = "missing";\n',
  );
  await mkdir(path.join(root, 'tests'), { recursive: true });
  await writeFile(path.join(root, 'tests', 'alpha.test.mjs'), `
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/alpha.mjs', import.meta.url), 'utf8');
if (!source.includes('"ready"')) {
  process.stdout.write(${JSON.stringify(redEnvelope)});
  process.exit(1);
}
process.stdout.write('alpha delivery pass\\n');
`.trimStart());
  if (disjointPlan) {
    await writeFile(
      path.join(root, 'src', 'beta.mjs'),
      'export const beta = "missing";\n',
    );
    const betaRedEnvelope = `AI_SDLC_RED_OBSERVATION ${JSON.stringify({
      expected_exit_code: 1,
      assertion_id: `${ids.test}#TCS-000002::red`,
      operator: 'strict-not-equal',
      expected_value: 'ready',
      observed_value: 'missing',
    })}\n`;
    await writeFile(path.join(root, 'tests', 'beta.test.mjs'), `
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/beta.mjs', import.meta.url), 'utf8');
if (!source.includes('"ready"')) {
  process.stdout.write(${JSON.stringify(betaRedEnvelope)});
  process.exit(1);
}
process.stdout.write('beta delivery pass\\n');
`.trimStart());
  }
}

async function executeTaskToImplemented(root) {
  assertCommandSucceeded(
    run(['task', 'start', root, ids.task]),
    'task start before implementation',
  );
  const product = await writeDeliveryProductFiles(root);
  assertCommandSucceeded(
    run(['task', 'implement', root, ids.task]),
    'task implement after authorized source change',
  );
  return product;
}

async function acceptedReportMachine(root, reportId, taskId = ids.task) {
  const manifest = await readManifest(root);
  const taskSource = await readFile(path.join(
    root,
    manifest.artifacts[taskId].path,
  ), 'utf8');
  const taskMachine = JSON.parse(taskSource.match(
    /## Machine Task\n```json\n([\s\S]*?)\n```/,
  )[1]);
  const reviewedPaths = taskMachine.task.authorized_writes
    .map(({ path: sourcePath }) => sourcePath);
  return {
    schema_version: '1.0',
    artifact_type: 'delivery-report',
    artifact_id: reportId,
    project_id: projectId,
    reviewed_task_ids: [taskId],
    execution_authority_sha256: taskExecutionAuthorityHash(
      manifest.artifacts[taskId].execution_authority,
    ),
    reviewed_sources: structuredClone(await observeAuthorizedWorkspacePaths(
      root,
      reviewedPaths,
    )),
    review_status: 'accepted',
    checks: [{
      check_id: 'RVW-000001',
      task_id: taskId,
      command: 'node --check src/alpha.mjs',
      result: 'pass',
      observation: 'Source syntax and the authorized Task diff passed review.',
    }],
    findings: [],
    blockers: [],
  };
}

function deliveryEvidenceMachine(evidenceId, reportId, sourceBytes, testOutput, {
  stdoutSha256 = sha256(testOutput),
} = {}) {
  return {
    schema_version: '1.0',
    artifact_type: 'delivery-evidence',
    artifact_id: evidenceId,
    project_id: projectId,
    report_ids: [reportId],
    source_files: [{
      path: 'src/alpha.mjs',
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
        executable: process.execPath,
        executable_source_id: 'SRC-000001',
        arguments: ['alpha.test.mjs'],
        working_directory: 'tests',
      },
      expected_exit_code: 0,
      stdout_sha256: stdoutSha256,
      stderr_sha256: sha256(Buffer.alloc(0)),
    })),
    delivery_decision: 'delivered',
    blockers: [],
  };
}

function approve(root, artifactId) {
  const result = run([
    'approve',
    root,
    artifactId,
    'integration-owner',
    `approve ${artifactId} for runtime handoff`,
  ]);
  assertCommandSucceeded(result, `approve ${artifactId}`);
}

function refsFromProjection(context, artifactType, acceptedKinds) {
  const refs = [];
  for (const row of context.ordered_projections) {
    if (row.artifact_type !== artifactType) continue;
    for (const [recordId, descriptor] of Object.entries(
      row.projection.records,
    )) {
      if (acceptedKinds.has(descriptor.kind)) {
        refs.push(qualified(row.artifact_id, recordId));
      }
    }
  }
  return refs;
}

function makePlan(context, { disjointPlan = false } = {}) {
  const upstreams = context.ordered_projections.map((row) => ({
    artifact_id: row.artifact_id,
    artifact_type: row.artifact_type,
    status: row.projection.effective_status,
    content_hash: row.artifact_content_hash,
  }));
  const upstreamById = new Map(
    upstreams.map((upstream) => [upstream.artifact_id, upstream]),
  );
  const requirements = refsFromProjection(
    context,
    'requirements',
    new Set(['requirement']),
  );
  const designs = refsFromProjection(
    context,
    'detailed-design',
    DESIGN_KINDS,
  );
  const tests = refsFromProjection(
    context,
    'test-spec',
    new Set(['test-case']),
  );
  assert.deepEqual(requirements, [
    qualified(ids.requirement, ids.requirement),
  ]);
  assert.equal(designs.length > 0, true);
  assert.deepEqual(tests, disjointPlan
    ? [
      qualified(ids.test, 'TCS-000001'),
      qualified(ids.test, 'TCS-000002'),
    ]
    : [qualified(ids.test, 'TCS-000001')]);

  const testRow = context.ordered_projections.find(
    (row) => row.artifact_id === ids.test,
  );
  const command = structuredClone(
    testRow.projection.records['TCS-000001'].value.command,
  );
  const redObservation = structuredClone(
    testRow.projection.records['TCS-000001'].value.red_observation,
  );
  const betaCommand = disjointPlan
    ? structuredClone(
      testRow.projection.records['TCS-000002'].value.command,
    )
    : undefined;
  const contentHash = (artifactId) => (
    upstreamById.get(artifactId).content_hash
  );
  const evidenceSources = [
    {
      source_id: 'SRC-000001',
      kind: 'artifact',
      artifact_id: ids.profile,
      locator: { kind: 'executable', value: command.executable },
      content_hash: contentHash(ids.profile),
    },
    {
      source_id: 'SRC-000002',
      kind: 'artifact',
      artifact_id: ids.dld,
      locator: { kind: 'record', value: 'BEH-000001' },
      content_hash: contentHash(ids.dld),
    },
    {
      source_id: 'SRC-000003',
      kind: 'artifact',
      artifact_id: ids.dld,
      locator: { kind: 'field', value: '/files/0/path' },
      content_hash: contentHash(ids.dld),
    },
    {
      source_id: 'SRC-000004',
      kind: 'artifact',
      artifact_id: ids.requirement,
      locator: { kind: 'approval', value: ids.requirement },
      content_hash: contentHash(ids.requirement),
    },
  ];
  const referencedArtifactIds = new Set([
    ids.profile,
    ids.requirement,
    ids.dld,
    ids.test,
  ]);
  const task = {
    artifact_id: ids.task,
    task_id: ids.localTask,
    title: 'Implement Alpha.run from registered design and Test case',
    dependency_ids: [],
    upstream_bindings: upstreams
      .filter(({ artifact_id }) => referencedArtifactIds.has(artifact_id))
      .map(({ artifact_id, content_hash }) => ({
        artifact_id,
        content_hash,
      })),
    preconditions: ['Every bound Projection v1 receipt remains current.'],
    authorized_writes: [
      {
        path: 'src/alpha.mjs',
        symbols: ['Alpha.run'],
        operation: 'modify',
        file_ref: qualified(ids.dld, 'FIL-000001'),
        symbol_refs: [qualified(ids.dld, 'SYM-000001')],
      },
      ...(disjointPlan ? [{
        path: 'src/beta.mjs',
        symbols: ['Beta.run'],
        operation: 'modify',
        file_ref: qualified(ids.dld, 'FIL-000002'),
        symbol_refs: [qualified(ids.dld, 'SYM-000002')],
      }] : []),
    ],
    red: {
      command,
      assertion_ref: qualified(ids.test, 'TCS-000001'),
      assertion_id: `${ids.test}#TCS-000001::red`,
      expected_failing_observation: redObservation,
    },
    green: {
      minimal_action: 'Implement only the projected Alpha.run behavior.',
    },
    verifications: [
      {
        command: structuredClone(command),
        expected_observation: 'Exit 0 with the Test case passing.',
      },
      ...(disjointPlan ? [{
        command: structuredClone(betaCommand),
        expected_observation: 'Exit 0 with the Beta Test case passing.',
      }] : []),
    ],
    resource_claims: [
      {
        resource: 'path:src/alpha.mjs',
        lock: 'exclusive',
      },
      ...(disjointPlan ? [{
        resource: 'path:src/beta.mjs',
        lock: 'exclusive',
      }] : []),
    ],
    rollback: {
      trigger: 'Verification fails.',
      actions: ['Restore the prior registered file bytes.'],
      command: structuredClone(command),
      expected_observation: 'The baseline RED observation is restored.',
    },
    completion_evidence: [
      {
        claim: 'The projected Test case passes.',
        command: structuredClone(command),
        expected_observation: 'Captured exit 0 and assertion identity.',
      },
      ...(disjointPlan ? [{
        claim: 'The projected Beta Test case passes.',
        command: structuredClone(betaCommand),
        expected_observation: 'Captured exit 0 and Beta assertion identity.',
      }] : []),
    ],
    source_refs: evidenceSources.map(({ source_id }) => source_id),
    requirement_refs: requirements,
    design_refs: designs,
    test_refs: tests,
  };

  return {
    schema_version: '1.0',
    artifact_type: 'execution-plan',
    execution_plan_id: ids.plan,
    upstream_artifacts: upstreams,
    id_ledger: {
      high_water_marks: { PLAN: 1, SRC: 4, TSK: 1, UNK: 0 },
      retired_ids: [],
    },
    evidence_sources: evidenceSources,
    tasks: [task],
    coverage: {
      requirements: requirements.map((upstream_ref) => ({
        upstream_ref,
        task_ids: [ids.localTask],
      })),
      designs: designs.map((upstream_ref) => ({
        upstream_ref,
        task_ids: [ids.localTask],
      })),
      tests: tests.map((upstream_ref, index) => ({
        upstream_ref,
        task_ids: [ids.localTask],
      })),
    },
    blocking_unknowns: [],
  };
}

function addDependentTask(plan, { disjoint = false } = {}) {
  const first = plan.tasks[0];
  const second = structuredClone(first);
  second.artifact_id = 'TASK-ALPHA-002';
  second.task_id = 'TSK-000002';
  second.title = 'Verify Alpha after implementation';
  second.dependency_ids = [ids.localTask];
  if (disjoint) {
    second.title = 'Implement Beta after Alpha';
    second.authorized_writes = [{
      path: 'src/beta.mjs',
      symbols: ['Beta.run'],
      operation: 'modify',
      file_ref: qualified(ids.dld, 'FIL-000002'),
      symbol_refs: [qualified(ids.dld, 'SYM-000002')],
    }];
    second.red.command.arguments = ['beta.test.mjs'];
    second.red.assertion_ref = qualified(ids.test, 'TCS-000002');
    second.red.assertion_id = `${ids.test}#TCS-000002::red`;
    second.red.expected_failing_observation.assertion_id = second.red.assertion_id;
    second.green.minimal_action = 'Implement only the projected Beta.run behavior.';
    second.verifications = second.verifications.filter(
      ({ command: verificationCommand }) => (
        verificationCommand.arguments[0] === 'beta.test.mjs'
      ),
    );
    second.resource_claims = [{
      resource: 'path:src/beta.mjs',
      lock: 'exclusive',
    }];
    second.rollback.command.arguments = ['beta.test.mjs'];
    second.completion_evidence = second.completion_evidence.filter(
      ({ command: evidenceCommand }) => (
        evidenceCommand.arguments[0] === 'beta.test.mjs'
      ),
    );
    second.test_refs = [qualified(ids.test, 'TCS-000002')];
    first.authorized_writes = first.authorized_writes.filter(
      ({ path: sourcePath }) => sourcePath === 'src/alpha.mjs',
    );
    first.verifications = first.verifications.filter(
      ({ command: verificationCommand }) => (
        verificationCommand.arguments[0] === 'alpha.test.mjs'
      ),
    );
    first.resource_claims = first.resource_claims.filter(
      ({ resource }) => resource === 'path:src/alpha.mjs',
    );
    first.completion_evidence = first.completion_evidence.filter(
      ({ command: evidenceCommand }) => (
        evidenceCommand.arguments[0] === 'alpha.test.mjs'
      ),
    );
    first.test_refs = [qualified(ids.test, 'TCS-000001')];
  }
  plan.tasks.push(second);
  plan.id_ledger.high_water_marks.TSK = 2;
  for (const [domain, entries] of Object.entries(plan.coverage)) {
    for (const [index, entry] of entries.entries()) {
      if (disjoint && domain === 'tests') {
        if (index === 1) entry.task_ids = [second.task_id];
      } else {
        entry.task_ids.push(second.task_id);
      }
    }
  }
  return second;
}

async function readyPlanProject(t, {
  executable = process.execPath,
  configurePlan,
  disjointPlan = false,
} = {}) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ai-sdlc-handoff-'));
  t.after(() => rm(root, { recursive: true, force: true }));

  const initialized = run(['init', root, projectId]);
  assertCommandSucceeded(initialized, 'init handoff project');
  await writeInitialProductFiles(root, { disjointPlan });

  await writeAndRegister(root, 'project-profile', ids.profile, {});
  await writeAndRegister(root, 'requirements', ids.requirement, {
    depends_on: [ids.profile],
  });
  approve(root, ids.requirement);
  await writeAndRegister(root, 'architecture', ids.architecture, {
    depends_on: [ids.profile, ids.requirement],
    satisfies: [ids.requirement],
  });
  approve(root, ids.architecture);
  await writeAndRegister(root, 'high-level-design', ids.hld, {
    depends_on: [ids.profile, ids.requirement, ids.architecture],
    satisfies: [ids.requirement],
  });
  await writeAndRegister(root, 'detailed-design', ids.dld, {
    depends_on: [
      ids.profile,
      ids.requirement,
      ids.architecture,
      ids.hld,
    ],
    satisfies: [ids.requirement],
  }, configureMachine('detailed-design', ids.dld, { disjointPlan }));
  await writeAndRegister(root, 'test-spec', ids.test, {
    depends_on: [
      ids.profile,
      ids.requirement,
      ids.architecture,
      ids.hld,
      ids.dld,
    ],
    satisfies: [ids.requirement],
  }, configureMachine('test-spec', ids.test, { executable, disjointPlan }));

  const contextResult = run([
    'context',
    root,
    'planning-ai-execution',
  ]);
  assertCommandSucceeded(contextResult, 'obtain public Plan authoring context');
  const context = JSON.parse(contextResult.stdout);
  assert.equal(context.context_version, 'ai-sdlc/authoring-context/1');
  assert.equal(context.expected_skill, 'planning-ai-execution');
  const plan = makePlan(context, { disjointPlan });
  if (typeof configurePlan === 'function') await configurePlan(plan, root);

  const registeredPlan = await writeAndRegister(
    root,
    'execution-plan',
    ids.plan,
    {
      depends_on: plan.upstream_artifacts.map(({ artifact_id }) => artifact_id),
      satisfies: [ids.requirement],
    },
    plan,
    { declaredStatus: 'ready', effectiveStatus: 'ready' },
  );
  const validated = run(['validate', root]);
  assertCommandSucceeded(validated, 'validate registered ready Plan chain');
  assert.equal(validated.stdout, 'PASS: manifest is valid\n');

  return {
    context,
    plan,
    planFile: registeredPlan.file,
    root,
  };
}

function taskNodes(manifest) {
  return Object.values(manifest.artifacts)
    .filter((node) => node.artifact_type === 'task')
    .sort((left, right) => left.artifact_id.localeCompare(right.artifact_id));
}

async function materialize(root) {
  const result = run(['materialize-plan', root, ids.plan]);
  assertCommandSucceeded(result, 'materialize ready Plan');
  return result;
}

function machineTask(source) {
  const { attributes, body } = parseFrontmatter(source);
  const matches = [...body.matchAll(
    /(?:^|\n)## Machine Task\n```json\n([\s\S]*?)\n```(?:\n|$)/g,
  )];
  assert.equal(matches.length, 1, 'Task source must contain one Machine Task block');
  return { attributes, machine: JSON.parse(matches[0][1]) };
}

async function writeManifestSaveFailurePreloader(root, name) {
  const preloader = path.join(root, name);
  await writeFile(preloader, `
import fs from 'node:fs';
import path from 'node:path';
import { syncBuiltinESMExports } from 'node:module';

const target = path.resolve(process.env.AI_SDLC_TEST_MANIFEST_TARGET);
const originalRename = fs.promises.rename;
fs.promises.rename = async function injectedRename(source, destination) {
  if (
    path.resolve(String(destination)) === target
    && path.basename(String(source)).startsWith('.manifest.json.')
  ) {
    const error = new Error('injected Manifest save failure');
    error.code = 'EIO';
    throw error;
  }
  return originalRename.call(this, source, destination);
};
syncBuiltinESMExports();
`);
  return preloader;
}

async function assertRefusalIsAtomic(root, result, beforeBytes) {
  assert.equal(
    result.status,
    1,
    `materialize-plan must reject stale input\nstdout:\n${result.stdout}\nstderr:\n${result.stderr}`,
  );
  assertNoStackTrace(result);
  assert.deepEqual(await readManifestBytes(root), beforeBytes);
  const manifest = await readManifest(root);
  assert.deepEqual(taskNodes(manifest), []);
  assert.notEqual(manifest.workflow_state, 'PLAN_READY');
}

test('materialize-plan atomically creates the exact deterministic Task set', async (t) => {
  const { plan, root } = await readyPlanProject(t);
  const beforeBytes = await readManifestBytes(root);

  const materializedResult = await materialize(root);

  const manifest = await readManifest(root);
  assert.notDeepEqual(await readManifestBytes(root), beforeBytes);
  assert.equal(manifest.workflow_state, 'PLAN_READY');
  const materialized = taskNodes(manifest);
  assert.equal(materialized.length, plan.tasks.length);
  const [task] = materialized;
  assert.equal(task.artifact_id, ids.task);
  assert.equal(task.status, 'ready');
  assert.deepEqual(
    [...task.depends_on].sort(),
    [
      ids.plan,
      ...plan.tasks[0].upstream_bindings.map(({ artifact_id }) => artifact_id),
    ].sort(),
  );
  assert.deepEqual(task.satisfies, [ids.requirement]);
  assert.deepEqual(task.verified_by, [ids.test]);
  assert.deepEqual(task.implemented_by, []);
  assert.deepEqual(task.supersedes, []);
  assert.match(
    task.path,
    /^\.ai-sdlc\/artifacts\/TASK-ALPHA-001-[a-f0-9]{64}\.md$/,
  );

  assert.deepEqual(JSON.parse(materializedResult.stdout), {
    ok: true,
    plan_id: ids.plan,
    plan_content_hash: manifest.artifacts[ids.plan].content_hash,
    workflow_state: 'PLAN_READY',
    task_artifact_ids: [ids.task],
    superseded_task_artifact_ids: [],
  });

  const taskSource = await readFile(path.join(root, task.path), 'utf8');
  assert.match(taskSource, new RegExp(ids.plan));
  assert.match(taskSource, new RegExp(ids.localTask));
  assert.match(taskSource, new RegExp(
    manifest.artifacts[ids.plan].content_hash.replace(':', '\\:'),
  ));
  const parsedTask = machineTask(taskSource);
  assert.deepEqual(Object.keys(parsedTask.attributes), [
    'schema_version', 'artifact_id', 'artifact_type', 'project_id', 'status',
    'depends_on', 'satisfies', 'verified_by', 'implemented_by', 'supersedes',
  ]);
  assert.deepEqual(Object.keys(parsedTask.machine), [
    'schema_version', 'artifact_type', 'artifact_id', 'execution_plan_id',
    'execution_plan_content_hash', 'task',
  ]);
  assert.equal(parsedTask.machine.artifact_id, ids.task);
  assert.equal(parsedTask.machine.execution_plan_id, ids.plan);
  assert.equal(
    parsedTask.machine.execution_plan_content_hash,
    manifest.artifacts[ids.plan].content_hash,
  );
  assert.deepEqual(parsedTask.machine.task, plan.tasks[0]);

  const validation = run(['validate', root]);
  assertCommandSucceeded(validation, 'validate materialized Task set');

  const committedManifestBytes = await readManifestBytes(root);
  const committedTaskBytes = await readFile(path.join(root, task.path));
  const repeated = await materialize(root);
  assert.deepEqual(JSON.parse(repeated.stdout), JSON.parse(materializedResult.stdout));
  assert.deepEqual(await readManifestBytes(root), committedManifestBytes);
  assert.deepEqual(await readFile(path.join(root, task.path)), committedTaskBytes);
});

test('materialized ready Tasks route execution and derive reverse coverage', async (t) => {
  const { root } = await readyPlanProject(t);
  await materialize(root);
  const [task] = taskNodes(await readManifest(root));
  const routed = run(['route', root]);
  assertCommandSucceeded(routed, 'route materialized Plan');
  const route = JSON.parse(routed.stdout);
  assert.equal(route.action, 'invoke-skill');
  assert.equal(route.next_skill, 'executing-ai-plan');
  assert.deepEqual(route.selected_artifact_ids, [task.artifact_id]);

  const coverageResult = run(['coverage', root]);
  assertCommandSucceeded(coverageResult, 'derive reverse Task/Test coverage');
  assert.deepEqual(JSON.parse(coverageResult.stdout), {
    requirements: 1,
    with_tests: 1,
    with_tasks: 1,
    verified: 0,
    implemented: 0,
  });
});

test('registered Profile, DLD, or Test revision immediately stales Plan and Task execution', async (t) => {
  for (const [label, artifactId] of [
    ['Profile', ids.profile],
    ['DLD', ids.dld],
    ['Test', ids.test],
  ]) {
    await t.test(label, async (t) => {
      const { root } = await readyPlanProject(t);
      await materialize(root);
      const before = await readManifest(root);
      const priorHash = before.artifacts[artifactId].content_hash;
      const file = path.join(root, before.artifacts[artifactId].path);
      const source = await readFile(file, 'utf8');
      await writeFile(file, `${source}\n<!-- registered ${label} revision -->\n`);

      const registeredResult = run(['register', root, file]);
      assertCommandSucceeded(
        registeredResult,
        `register changed ${label} revision`,
      );
      const registered = await readManifest(root);
      assert.notEqual(registered.artifacts[artifactId].content_hash, priorHash);
      assert.equal(registered.artifacts[artifactId].status, 'ready');
      assert.equal(registered.artifacts[ids.plan].status, 'stale');
      assert.equal(registered.artifacts[ids.task].status, 'stale');
      assert.deepEqual(registered.execution_state, {
        active_tasks: [],
        completed_tasks: [],
      });
      const invalidation = registered.invalidations.at(-1);
      assert.equal(invalidation.source, artifactId);
      assert.equal(invalidation.reason, 'registered content hash changed');
      assert.ok(invalidation.affected.includes(ids.plan));
      assert.ok(invalidation.affected.includes(ids.task));

      const routed = run(['route', root]);
      assert.notEqual(
        JSON.parse(routed.stdout).next_skill,
        'executing-ai-plan',
      );
      assertNoStackTrace(routed);
    });
  }
});

test('a current ready Plan with no materialized Tasks routes back to planning', async (t) => {
  const { root } = await readyPlanProject(t);

  const routed = run(['route', root]);
  assertCommandSucceeded(routed, 'route ready Plan before Task materialization');
  const route = JSON.parse(routed.stdout);
  assert.equal(route.action, 'invoke-skill');
  assert.equal(route.next_skill, 'planning-ai-execution');
  assert.equal(route.reason_code, 'TASKS_MISSING');
  assert.deepEqual(route.selected_artifact_ids, [ids.plan]);
});

test('route and lifecycle reject a registered Task that was not materialized from its Machine Plan', async (t) => {
  const { root } = await readyPlanProject(t);
  await materialize(root);
  const authenticTaskId = ids.task;
  const rogueId = 'TASK-ROGUE-001';
  const rogueFile = path.join(root, '.ai-sdlc', 'artifacts', `${rogueId}.md`);
  const relations = {
    depends_on: [
      ids.plan,
      ids.profile,
      ids.requirement,
      ids.architecture,
      ids.hld,
      ids.dld,
      ids.test,
    ],
    satisfies: [ids.requirement],
    verified_by: [ids.test],
    implemented_by: [],
    supersedes: [],
  };
  await writeFile(rogueFile, [
    '---',
    'schema_version: "1.0"',
    `artifact_id: ${rogueId}`,
    'artifact_type: task',
    `project_id: ${projectId}`,
    'status: ready',
    ...Object.entries(relations).map(
      ([field, value]) => `${field}: ${JSON.stringify(value)}`,
    ),
    '---',
    '# Caller-created Task without Machine provenance',
    '',
  ].join('\n'));
  const registered = run(['register', root, rogueFile]);
  assertCommandSucceeded(registered, 'register rogue Task fixture');

  const routed = run(['route', root]);
  assert.equal(routed.status, 1, routed.stderr);
  assert.equal(JSON.parse(routed.stdout).reason_code, 'TASK_AUTHORITY_INVALID');
  assertNoStackTrace(routed);

  const transitioned = run(['task', 'start', root, rogueId]);
  assert.equal(transitioned.status, 1, transitioned.stderr);
  assertNoStackTrace(transitioned);

  const poisoned = await loadManifest(root);
  poisoned.artifacts[rogueId].status = 'completed';
  poisoned.execution_state = {
    active_tasks: [],
    completed_tasks: [rogueId],
  };
  await saveManifest(root, poisoned);
  const poisonedRoute = run(['route', root]);
  assert.equal(poisonedRoute.status, 1, poisonedRoute.stderr);
  assert.equal(
    JSON.parse(poisonedRoute.stdout).reason_code,
    'TASK_AUTHORITY_INVALID',
  );
  const authenticTransition = run(['task', 'start', root, authenticTaskId]);
  assert.equal(authenticTransition.status, 1, authenticTransition.stderr);
  assertNoStackTrace(authenticTransition);
  const manifest = await readManifest(root);
  assert.equal(manifest.artifacts[rogueId].status, 'completed');
  assert.equal(manifest.artifacts[authenticTaskId].status, 'ready');
});

test('materialize-plan rejects stale Plan or upstream bytes with zero registered Tasks', async (t) => {
  await t.test('stale Plan', async (t) => {
    const { root } = await readyPlanProject(t);
    const invalidated = run([
      'invalidate',
      root,
      ids.plan,
      'Plan must be refreshed before materialization',
    ]);
    assertCommandSucceeded(invalidated, 'invalidate Plan');
    const stale = await readManifest(root);
    assert.equal(stale.artifacts[ids.plan].status, 'stale');
    const beforeBytes = await readManifestBytes(root);

    const result = run(['materialize-plan', root, ids.plan]);

    await assertRefusalIsAtomic(root, result, beforeBytes);
  });

  await t.test('changed registered upstream bytes', async (t) => {
    const { plan, root } = await readyPlanProject(t);
    const plannedDldHash = plan.upstream_artifacts.find(
      ({ artifact_id }) => artifact_id === ids.dld,
    ).content_hash;
    const changed = configureMachine('detailed-design', ids.dld);
    changed.files[0].path = 'src/alpha-v2.mjs';
    await writeAndRegister(root, 'detailed-design', ids.dld, {
      depends_on: [
        ids.profile,
        ids.requirement,
        ids.architecture,
        ids.hld,
      ],
      satisfies: [ids.requirement],
    }, changed);
    const stale = await readManifest(root);
    assert.notEqual(
      stale.artifacts[ids.dld].content_hash,
      plannedDldHash,
    );
    const beforeBytes = await readManifestBytes(root);

    const result = run(['materialize-plan', root, ids.plan]);

    await assertRefusalIsAtomic(root, result, beforeBytes);
  });
});

test('materialize-plan rejects candidate upstream shrink against the full phase-policy Manifest', async (t) => {
  const { plan, root } = await readyPlanProject(t);
  const shrunk = structuredClone(plan);
  shrunk.upstream_artifacts = shrunk.upstream_artifacts.filter(
    ({ artifact_id }) => ![ids.architecture, ids.hld].includes(artifact_id),
  );
  await writeAndRegister(
    root,
    'execution-plan',
    ids.plan,
    {
      depends_on: shrunk.upstream_artifacts.map(({ artifact_id }) => artifact_id),
      satisfies: [ids.requirement],
    },
    shrunk,
    { declaredStatus: 'ready', effectiveStatus: 'ready' },
  );
  const beforeBytes = await readManifestBytes(root);

  const result = run(['materialize-plan', root, ids.plan]);

  await assertRefusalIsAtomic(root, result, beforeBytes);
});

test('materialize-plan rejects approved status without exact approval-ledger authority', async (t) => {
  const { root } = await readyPlanProject(t);
  const manifest = await loadManifest(root);
  manifest.approvals = [];
  await saveManifest(root, manifest);
  const beforeBytes = await readManifestBytes(root);

  const result = run(['materialize-plan', root, ids.plan]);

  await assertRefusalIsAtomic(root, result, beforeBytes);
});

test('materialize-plan rejects a self-declared nonexistent executable observation', async (t) => {
  const nonexistent = '/tmp/ai-sdlc-materialization-runtime-does-not-exist';
  const { root } = await readyPlanProject(t, { executable: nonexistent });
  const beforeBytes = await readManifestBytes(root);

  const result = run(['materialize-plan', root, ids.plan]);

  await assertRefusalIsAtomic(root, result, beforeBytes);
});

test('materialize-plan save failure leaves Manifest unchanged and exact unregistered sources reusable', async (t) => {
  const { root } = await readyPlanProject(t);
  const manifestFile = path.join(root, '.ai-sdlc', 'manifest.json');
  const beforeBytes = await readFile(manifestFile);
  const preloader = await writeManifestSaveFailurePreloader(
    root,
    'inject-materialization-save-failure.mjs',
  );

  const failed = run(
    ['materialize-plan', root, ids.plan],
    {
      imports: [preloader],
      environment: { AI_SDLC_TEST_MANIFEST_TARGET: manifestFile },
    },
  );

  assert.equal(failed.status, 1, failed.stderr);
  assertNoStackTrace(failed);
  assert.deepEqual(await readFile(manifestFile), beforeBytes);
  assert.deepEqual(taskNodes(await readManifest(root)), []);
  const artifactEntries = await readdir(path.join(root, '.ai-sdlc', 'artifacts'));
  const unregisteredTaskSources = artifactEntries.filter(
    (entry) => /^TASK-ALPHA-001-[a-f0-9]{64}\.md$/.test(entry),
  );
  assert.equal(unregisteredTaskSources.length, 1);
  const sourceBeforeRetry = await readFile(path.join(
    root,
    '.ai-sdlc',
    'artifacts',
    unregisteredTaskSources[0],
  ));

  await materialize(root);

  const [task] = taskNodes(await readManifest(root));
  assert.equal(path.basename(task.path), unregisteredTaskSources[0]);
  assert.deepEqual(await readFile(path.join(root, task.path)), sourceBeforeRetry);
});

test('materialize-plan rejects workspace drift at Manifest precommit atomically', async (t) => {
  const { root } = await readyPlanProject(t);
  const manifestFile = path.join(root, '.ai-sdlc', 'manifest.json');
  const sourceFile = path.join(root, 'src', 'alpha.mjs');
  const beforeManifest = await readManifestBytes(root);
  const preloader = path.join(root, 'inject-materialization-workspace-drift.mjs');
  await writeFile(preloader, `
import fs from 'node:fs';
import path from 'node:path';
import { syncBuiltinESMExports } from 'node:module';

const manifestDirectory = path.dirname(path.resolve(process.env.AI_SDLC_TEST_MANIFEST_TARGET));
const sourceTarget = path.resolve(process.env.AI_SDLC_TEST_SOURCE_TARGET);
const originalOpen = fs.promises.open;
let injected = false;
fs.promises.open = async function injectWorkspaceDrift(target, ...args) {
  const handle = await originalOpen.call(this, target, ...args);
  if (
    !injected
    && path.dirname(path.resolve(String(target))) === manifestDirectory
    && /^\\.manifest\\.json\\..+\\.tmp$/.test(path.basename(String(target)))
  ) {
    injected = true;
    await fs.promises.writeFile(sourceTarget, 'precommit workspace drift\\n');
  }
  return handle;
};
syncBuiltinESMExports();
`);

  const result = run(
    ['materialize-plan', root, ids.plan],
    {
      imports: [preloader],
      environment: {
        AI_SDLC_TEST_MANIFEST_TARGET: manifestFile,
        AI_SDLC_TEST_SOURCE_TARGET: sourceFile,
      },
    },
  );

  assert.equal(result.status, 1, result.stderr);
  assertNoStackTrace(result);
  assert.deepEqual(await readManifestBytes(root), beforeManifest);
  assert.deepEqual(taskNodes(await readManifest(root)), []);
  assert.equal(await readFile(sourceFile, 'utf8'), 'precommit workspace drift\n');
});

test('materialize-plan refuses a conflicting pre-existing unregistered Task source atomically', async (t) => {
  const { plan, root } = await readyPlanProject(t, { disjointPlan: true });
  const expanded = structuredClone(plan);
  const second = addDependentTask(expanded, { disjoint: true });
  await writeAndRegister(
    root,
    'execution-plan',
    ids.plan,
    {
      depends_on: expanded.upstream_artifacts.map(({ artifact_id }) => artifact_id),
      satisfies: [ids.requirement],
    },
    expanded,
    { declaredStatus: 'ready', effectiveStatus: 'ready' },
  );
  const manifestFile = path.join(root, '.ai-sdlc', 'manifest.json');
  const preloader = await writeManifestSaveFailurePreloader(
    root,
    'inject-source-staging-only.mjs',
  );
  const staged = run(
    ['materialize-plan', root, ids.plan],
    {
      imports: [preloader],
      environment: { AI_SDLC_TEST_MANIFEST_TARGET: manifestFile },
    },
  );
  assert.equal(staged.status, 1, staged.stderr);
  const entries = await readdir(path.join(root, '.ai-sdlc', 'artifacts'));
  const [taskSourceName] = entries.filter(
    (entry) => new RegExp(`^${second.artifact_id}-[a-f0-9]{64}\\.md$`).test(entry),
  );
  assert.notEqual(taskSourceName, undefined);
  await writeFile(
    path.join(root, '.ai-sdlc', 'artifacts', taskSourceName),
    'conflicting unregistered bytes\n',
  );
  const beforeBytes = await readManifestBytes(root);

  const result = run(['materialize-plan', root, ids.plan]);

  await assertRefusalIsAtomic(root, result, beforeBytes);
  const exactFirstSource = entries.find(
    (entry) => /^TASK-ALPHA-001-[a-f0-9]{64}\.md$/.test(entry),
  );
  assert.notEqual(exactFirstSource, undefined, 'first source may remain safely unregistered');
});

test('materialize-plan rejects a Manifest-global Task artifact ID collision atomically', async (t) => {
  const { root } = await readyPlanProject(t);
  const collisionSource = `---
schema_version: "1.0"
artifact_id: ${ids.task}
artifact_type: delivery-report
project_id: ${projectId}
status: ready
depends_on: []
satisfies: []
verified_by: []
implemented_by: []
supersedes: []
---
# Foreign artifact
`;
  const collisionPath = path.join(
    root,
    '.ai-sdlc',
    'artifacts',
    'foreign-task-id-collision.md',
  );
  await writeFile(collisionPath, collisionSource);
  const registered = run(['register', root, collisionPath]);
  assertCommandSucceeded(registered, 'register foreign Task ID collision');
  const beforeBytes = await readManifestBytes(root);

  const result = run(['materialize-plan', root, ids.plan]);

  assert.equal(result.status, 1, result.stderr);
  assertNoStackTrace(result);
  assert.deepEqual(await readManifestBytes(root), beforeBytes);
  const manifest = await readManifest(root);
  assert.equal(manifest.artifacts[ids.task].artifact_type, 'delivery-report');
  assert.deepEqual(taskNodes(manifest), []);
});

test('Plan repair preserves identity pairs and safely supersedes removed unstarted Tasks', async (t) => {
  const { plan, root } = await readyPlanProject(t, { disjointPlan: true });
  await materialize(root);
  const initialTask = taskNodes(await readManifest(root))[0];
  const expanded = structuredClone(plan);
  const second = addDependentTask(expanded, { disjoint: true });
  await writeAndRegister(
    root,
    'execution-plan',
    ids.plan,
    {
      depends_on: expanded.upstream_artifacts.map(({ artifact_id }) => artifact_id),
      satisfies: [ids.requirement],
    },
    expanded,
    { declaredStatus: 'ready', effectiveStatus: 'ready' },
  );

  await materialize(root);

  let tasks = taskNodes(await readManifest(root));
  assert.deepEqual(tasks.map(({ artifact_id }) => artifact_id), [
    ids.task,
    second.artifact_id,
  ]);
  assert.equal(tasks.find(({ artifact_id }) => artifact_id === ids.task).status, 'ready');
  assert.equal(initialTask.artifact_id, ids.task);
  assert.equal(
    tasks.find(({ artifact_id }) => artifact_id === second.artifact_id)
      .depends_on.at(-1),
    ids.task,
  );

  await writeAndRegister(
    root,
    'execution-plan',
    ids.plan,
    {
      depends_on: plan.upstream_artifacts.map(({ artifact_id }) => artifact_id),
      satisfies: [ids.requirement],
    },
    plan,
    { declaredStatus: 'ready', effectiveStatus: 'ready' },
  );

  const repaired = await materialize(root);

  tasks = taskNodes(await readManifest(root));
  assert.equal(tasks.find(({ artifact_id }) => artifact_id === ids.task).status, 'ready');
  assert.equal(
    tasks.find(({ artifact_id }) => artifact_id === second.artifact_id).status,
    'superseded',
  );
  assert.deepEqual(JSON.parse(repaired.stdout).superseded_task_artifact_ids, [
    second.artifact_id,
  ]);
});

test('Plan repair refuses active Task replacement and identity rebinding atomically', async (t) => {
  await t.test('active Task', async (t) => {
    const { root } = await readyPlanProject(t);
    await materialize(root);
    const started = run(['task', 'start', root, ids.task]);
    assertCommandSucceeded(started, 'start Task before repair refusal');
    const manifest = await readManifest(root);
    const beforeBytes = await readManifestBytes(root);
    const taskPath = path.join(root, manifest.artifacts[ids.task].path);
    const beforeTask = await readFile(taskPath);

    const result = run(['materialize-plan', root, ids.plan]);

    assert.equal(result.status, 1, result.stderr);
    assertNoStackTrace(result);
    assert.deepEqual(await readManifestBytes(root), beforeBytes);
    assert.deepEqual(await readFile(taskPath), beforeTask);
    assert.equal((await readManifest(root)).artifacts[ids.task].status, 'in-progress');
  });

  await t.test('artifact_id-task_id rebind', async (t) => {
    const { plan, root } = await readyPlanProject(t);
    await materialize(root);
    const rebound = structuredClone(plan);
    rebound.tasks[0].artifact_id = 'TASK-REBOUND-001';
    await writeAndRegister(
      root,
      'execution-plan',
      ids.plan,
      {
        depends_on: rebound.upstream_artifacts.map(({ artifact_id }) => artifact_id),
        satisfies: [ids.requirement],
      },
      rebound,
      { declaredStatus: 'ready', effectiveStatus: 'ready' },
    );
    const beforeBytes = await readManifestBytes(root);

    const result = run(['materialize-plan', root, ids.plan]);

    assert.equal(result.status, 1, result.stderr);
    assertNoStackTrace(result);
    assert.deepEqual(await readManifestBytes(root), beforeBytes);
    assert.equal(taskNodes(await readManifest(root))[0].artifact_id, ids.task);
  });
});

test('task start, implement, and complete preserve exact lifecycle projections', async (t) => {
  const { root } = await readyPlanProject(t);
  await materialize(root);
  const [task] = taskNodes(await readManifest(root));
  assert.notEqual(task, undefined);

  for (const transition of [
    {
      action: 'start',
      status: 'in-progress',
      active: [task.artifact_id],
      completed: [],
    },
    {
      action: 'implement',
      status: 'implemented',
      active: [task.artifact_id],
      completed: [],
    },
    {
      action: 'complete',
      status: 'completed',
      active: [],
      completed: [task.artifact_id],
    },
  ]) {
    if (transition.action === 'implement') {
      await writeDeliveryProductFiles(root);
    }
    if (transition.action === 'complete') {
      const reportId = 'REPORT-SYS-001';
      await writeDeliveryArtifact(root, {
        artifactId: reportId,
        artifactType: 'delivery-report',
        status: 'completed',
        dependsOn: [task.artifact_id],
        machineHeading: 'Machine Delivery Report',
        machine: await acceptedReportMachine(root, reportId),
      });
    }
    const result = run([
      'task',
      transition.action,
      root,
      task.artifact_id,
    ]);
    assertCommandSucceeded(result, `task ${transition.action}`);
    assert.doesNotThrow(() => JSON.parse(result.stdout));
    const manifest = await readManifest(root);
    assert.equal(
      manifest.artifacts[task.artifact_id].status,
      transition.status,
    );
    assert.deepEqual(manifest.execution_state.active_tasks, transition.active);
    assert.deepEqual(
      manifest.execution_state.completed_tasks,
      transition.completed,
    );
  }

  const coverageResult = run(['coverage', root]);
  assertCommandSucceeded(coverageResult, 'coverage after Task completion');
  assert.equal(JSON.parse(coverageResult.stdout).implemented, 1);
});

test('public commands carry one project from Plan handoff through lifecycle, coverage, and invalidation', async (t) => {
  const { root } = await readyPlanProject(t);

  const materialized = run(['materialize-plan', root, ids.plan]);
  assertCommandSucceeded(materialized, 'public materialize-plan');
  const validated = run(['validate', root]);
  assertCommandSucceeded(validated, 'public validate after materialization');
  let routed = run(['route', root]);
  assertCommandSucceeded(routed, 'public route to execution');
  assert.equal(JSON.parse(routed.stdout).next_skill, 'executing-ai-plan');

  for (const [action, nextSkill] of [
    ['start', 'executing-ai-plan'],
    ['implement', 'reviewing-ai-delivery'],
    ['complete', 'validating-ai-delivery'],
  ]) {
    if (action === 'implement') {
      await writeDeliveryProductFiles(root);
    }
    if (action === 'complete') {
      const reportId = 'REPORT-SYS-001';
      await writeDeliveryArtifact(root, {
        artifactId: reportId,
        artifactType: 'delivery-report',
        status: 'completed',
        dependsOn: [ids.task],
        machineHeading: 'Machine Delivery Report',
        machine: await acceptedReportMachine(root, reportId),
      });
    }
    const transitioned = run(['task', action, root, ids.task]);
    assertCommandSucceeded(transitioned, `public task ${action}`);
    routed = run(['route', root]);
    assertCommandSucceeded(routed, `public route after task ${action}`);
    assert.equal(JSON.parse(routed.stdout).next_skill, nextSkill);
  }

  const coverageResult = run(['coverage', root]);
  assertCommandSucceeded(coverageResult, 'public coverage after completion');
  assert.deepEqual(JSON.parse(coverageResult.stdout), {
    requirements: 1,
    with_tests: 1,
    with_tasks: 1,
    verified: 0,
    implemented: 1,
  });

  const manifest = await readManifest(root);
  const dldFile = path.join(root, manifest.artifacts[ids.dld].path);
  const dldSource = await readFile(dldFile, 'utf8');
  await writeFile(dldFile, `${dldSource}\n<!-- public changed DLD revision -->\n`);
  const registered = run(['register', root, dldFile]);
  assertCommandSucceeded(registered, 'public register changed DLD revision');
  routed = run(['route', root]);
  assertCommandSucceeded(routed, 'public route after DLD invalidation');
  assert.equal(JSON.parse(routed.stdout).next_skill, 'designing-ai-tests');
  const invalidated = await readManifest(root);
  assert.equal(invalidated.artifacts[ids.plan].status, 'stale');
  assert.equal(invalidated.artifacts[ids.task].status, 'stale');
  assert.deepEqual(invalidated.execution_state, {
    active_tasks: [],
    completed_tasks: [],
  });
});

test('public commands carry reviewed Tasks through evidence-backed delivery completion', async (t) => {
  const { root } = await readyPlanProject(t);
  await materialize(root);
  const { sourceBytes, testOutput } = await executeTaskToImplemented(root);

  const reportId = 'REPORT-SYS-001';
  await writeDeliveryArtifact(root, {
    artifactId: reportId,
    artifactType: 'delivery-report',
    status: 'completed',
    dependsOn: [ids.task],
    machineHeading: 'Machine Delivery Report',
    machine: await acceptedReportMachine(root, reportId),
  });
  let routed = run(['route', root]);
  assertCommandSucceeded(routed, 'route after accepted review report');
  assert.equal(JSON.parse(routed.stdout).next_skill, 'reviewing-ai-delivery');
  assert.deepEqual(
    JSON.parse(routed.stdout).selected_artifact_ids,
    [reportId, ids.task],
  );

  assertCommandSucceeded(
    run(['task', 'complete', root, ids.task]),
    'complete reviewed Task',
  );
  routed = run(['route', root]);
  assertCommandSucceeded(routed, 'route after reviewed Task completion');
  assert.equal(JSON.parse(routed.stdout).next_skill, 'validating-ai-delivery');

  const evidenceId = 'EVID-SYS-001';
  await writeDeliveryArtifact(root, {
    artifactId: evidenceId,
    artifactType: 'delivery-evidence',
    status: 'ready',
    dependsOn: [reportId, ids.test, ids.task],
    machineHeading: 'Machine Delivery Evidence',
    machine: deliveryEvidenceMachine(
      evidenceId,
      reportId,
      sourceBytes,
      testOutput,
    ),
  });
  const finalized = run(['finalize-delivery', root, evidenceId]);
  assertCommandSucceeded(finalized, 'finalize delivery');
  assert.equal(JSON.parse(finalized.stdout).workflow_state, 'DELIVERED');

  const manifest = await readManifest(root);
  assert.equal(manifest.artifacts[ids.task].status, 'completed');
  assert.equal(manifest.artifacts[ids.test].status, 'verified');
  assert.equal(manifest.artifacts[evidenceId].status, 'delivered');
  routed = run(['route', root]);
  assertCommandSucceeded(routed, 'route after delivery finalization');
  assert.equal(JSON.parse(routed.stdout).action, 'complete');
  assert.equal(JSON.parse(routed.stdout).reason_code, 'DELIVERED');
});

test('changes-required review returns one implemented Task to execution before a fresh acceptance', async (t) => {
  const { root } = await readyPlanProject(t);
  await materialize(root);
  await executeTaskToImplemented(root);

  const rejectedReportId = 'REPORT-SYS-001';
  await writeDeliveryArtifact(root, {
    artifactId: rejectedReportId,
    artifactType: 'delivery-report',
    status: 'ready',
    dependsOn: [ids.task],
    machineHeading: 'Machine Delivery Report',
    machine: {
      ...await acceptedReportMachine(root, rejectedReportId),
      review_status: 'changes-required',
      checks: [{
        check_id: 'RVW-000001',
        task_id: ids.task,
        command: 'node --check src/alpha.mjs',
        result: 'fail',
        observation: 'The implementation still violates the registered behavior.',
      }],
      findings: [{
        finding_id: 'FND-000001',
        task_id: ids.task,
        severity: 'P1',
        status: 'open',
        statement: 'The registered behavior is not implemented.',
        evidence: 'Focused review check returned a reproducible mismatch.',
      }],
    },
  });
  let routed = run(['route', root]);
  assertCommandSucceeded(routed, 'route changes-required report');
  assert.equal(JSON.parse(routed.stdout).next_skill, 'reviewing-ai-delivery');

  const reworked = run(['task', 'rework', root, ids.task]);
  assertCommandSucceeded(reworked, 'return rejected Task to execution');
  let manifest = await readManifest(root);
  assert.equal(manifest.artifacts[ids.task].status, 'in-progress');
  assert.equal(manifest.artifacts[rejectedReportId].status, 'superseded');
  assert.equal(manifest.workflow_state, 'IMPLEMENTING');
  routed = run(['route', root]);
  assertCommandSucceeded(routed, 'route reworked Task');
  assert.equal(JSON.parse(routed.stdout).next_skill, 'executing-ai-plan');

  await writeFile(
    path.join(root, 'src', 'alpha.mjs'),
    'export const alpha = "ready"; // reviewed repair\n',
  );
  assertCommandSucceeded(run(['task', 'implement', root, ids.task]), 'implement repair');
  const acceptedReportId = 'REPORT-SYS-002';
  await writeDeliveryArtifact(root, {
    artifactId: acceptedReportId,
    artifactType: 'delivery-report',
    status: 'completed',
    dependsOn: [ids.task],
    machineHeading: 'Machine Delivery Report',
    machine: await acceptedReportMachine(root, acceptedReportId),
  });
  assertCommandSucceeded(
    run(['task', 'complete', root, ids.task]),
    'complete Task after fresh accepted report',
  );
  manifest = await readManifest(root);
  assert.equal(manifest.artifacts[ids.task].status, 'completed');
  assert.equal(manifest.artifacts[acceptedReportId].status, 'completed');
});

test('rework supersedes every prior report and rejects pre-repair acceptance', async (t) => {
  const { root } = await readyPlanProject(t);
  await materialize(root);
  await executeTaskToImplemented(root);

  const oldAcceptedId = 'REPORT-SYS-001';
  await writeDeliveryArtifact(root, {
    artifactId: oldAcceptedId,
    artifactType: 'delivery-report',
    status: 'completed',
    dependsOn: [ids.task],
    machineHeading: 'Machine Delivery Report',
    machine: await acceptedReportMachine(root, oldAcceptedId),
  });
  const changesId = 'REPORT-SYS-002';
  await writeDeliveryArtifact(root, {
    artifactId: changesId,
    artifactType: 'delivery-report',
    status: 'ready',
    dependsOn: [ids.task],
    machineHeading: 'Machine Delivery Report',
    machine: {
      ...await acceptedReportMachine(root, changesId),
      review_status: 'changes-required',
      checks: [{
        check_id: 'RVW-000001',
        task_id: ids.task,
        command: 'node --check src/alpha.mjs',
        result: 'fail',
        observation: 'A fresh review found a repairable mismatch.',
      }],
      findings: [{
        finding_id: 'FND-000001',
        task_id: ids.task,
        severity: 'P1',
        status: 'open',
        statement: 'Repair the current implementation.',
        evidence: 'The current implementation check failed.',
      }],
    },
  });

  assertCommandSucceeded(
    run(['task', 'rework', root, ids.task]),
    'rework Task with current changes-required authority',
  );
  let manifest = await readManifest(root);
  assert.equal(manifest.artifacts[oldAcceptedId].status, 'superseded');
  assert.equal(manifest.artifacts[changesId].status, 'superseded');

  await writeFile(
    path.join(root, 'src', 'alpha.mjs'),
    'export const alpha = "ready"; // second implementation cycle\n',
  );
  assertCommandSucceeded(run(['task', 'implement', root, ids.task]), 'implement second cycle');
  const premature = run(['task', 'complete', root, ids.task]);
  assert.equal(premature.status, 1, 'old accepted report must not authorize a later implementation');
  manifest = await readManifest(root);
  assert.equal(manifest.artifacts[ids.task].status, 'implemented');
});

test('task completion rejects authorized source changes made after accepted review', async (t) => {
  const { root } = await readyPlanProject(t);
  await materialize(root);
  await executeTaskToImplemented(root);
  const reportId = 'REPORT-SYS-001';
  await writeDeliveryArtifact(root, {
    artifactId: reportId,
    artifactType: 'delivery-report',
    status: 'completed',
    dependsOn: [ids.task],
    machineHeading: 'Machine Delivery Report',
    machine: await acceptedReportMachine(root, reportId),
  });
  await writeFile(
    path.join(root, 'src', 'alpha.mjs'),
    'export const alpha = "ready"; // changed after review\n',
  );
  const before = await readManifestBytes(root);
  const rejected = run(['task', 'complete', root, ids.task]);
  assert.equal(rejected.status, 1);
  assert.deepEqual(await readManifestBytes(root), before);
  assert.equal((await readManifest(root)).artifacts[ids.task].status, 'implemented');
});

test('materialization rejects ordered Tasks that share one authorized path and resource', async (t) => {
  const { root } = await readyPlanProject(t, {
    configurePlan: (plan) => addDependentTask(plan),
  });
  const before = await readManifestBytes(root);

  const result = run(['materialize-plan', root, ids.plan]);

  assert.equal(result.status, 1, result.stderr);
  assert.deepEqual(await readManifestBytes(root), before);
  assert.deepEqual(taskNodes(await readManifest(root)), []);
});

test('finalize-delivery rejects forged output and stale source evidence atomically', async (t) => {
  const { root } = await readyPlanProject(t);
  await materialize(root);
  const { sourceBytes, testOutput } = await executeTaskToImplemented(root);
  const reportId = 'REPORT-SYS-001';
  await writeDeliveryArtifact(root, {
    artifactId: reportId,
    artifactType: 'delivery-report',
    status: 'completed',
    dependsOn: [ids.task],
    machineHeading: 'Machine Delivery Report',
    machine: await acceptedReportMachine(root, reportId),
  });
  assertCommandSucceeded(run(['task', 'complete', root, ids.task]), 'complete reviewed Task');

  const evidenceId = 'EVID-SYS-001';
  await writeDeliveryArtifact(root, {
    artifactId: evidenceId,
    artifactType: 'delivery-evidence',
    status: 'ready',
    dependsOn: [reportId, ids.test, ids.task],
    machineHeading: 'Machine Delivery Evidence',
    machine: deliveryEvidenceMachine(
      evidenceId,
      reportId,
      sourceBytes,
      testOutput,
      { stdoutSha256: `sha256:${'0'.repeat(64)}` },
    ),
  });
  let beforeManifest = await readManifestBytes(root);
  let rejected = run(['finalize-delivery', root, evidenceId]);
  assert.equal(rejected.status, 1);
  assertNoStackTrace(rejected);
  assert.deepEqual(await readManifestBytes(root), beforeManifest);
  let manifest = await readManifest(root);
  assert.equal(manifest.workflow_state, 'VERIFYING');
  assert.equal(manifest.artifacts[ids.test].status, 'ready');
  assert.equal(manifest.artifacts[evidenceId].status, 'ready');

  await writeFile(
    path.join(root, 'src', 'alpha.mjs'),
    'export const alpha = "stale-after-evidence";\n',
  );
  beforeManifest = await readManifestBytes(root);
  rejected = run(['finalize-delivery', root, evidenceId]);
  assert.equal(rejected.status, 1);
  assertNoStackTrace(rejected);
  assert.deepEqual(await readManifestBytes(root), beforeManifest);
  manifest = await readManifest(root);
  assert.equal(manifest.workflow_state, 'VERIFYING');
  assert.equal(manifest.artifacts[ids.test].status, 'ready');
  assert.equal(manifest.artifacts[evidenceId].status, 'ready');
});

test('finalize-delivery replays verification even when completion evidence passes', async (t) => {
  const markerRoot = await mkdtemp(path.join(os.tmpdir(), 'ai-sdlc-verification-'));
  t.after(() => rm(markerRoot, { recursive: true, force: true }));
  const marker = path.join(markerRoot, 'marker.txt');
  await writeFile(marker, 'pass\n');
  const { root, plan } = await readyPlanProject(t, {
    configurePlan: async (candidate, projectRoot) => {
      await writeFile(path.join(projectRoot, 'tests', 'external-verification.mjs'), `
import { readFileSync } from 'node:fs';
const state = readFileSync(process.argv[2], 'utf8').trim();
if (state !== 'pass') process.exit(1);
process.stdout.write('verification pass\\n');
`.trimStart());
      candidate.tasks[0].verifications.push({
        command: {
          executable: process.execPath,
          executable_source_id: 'SRC-000001',
          arguments: ['external-verification.mjs', marker],
          working_directory: 'tests',
        },
        expected_observation: 'External verification exits zero.',
      });
    },
  });
  await materialize(root);
  const { sourceBytes, testOutput } = await executeTaskToImplemented(root);
  const reportId = 'REPORT-SYS-001';
  await writeDeliveryArtifact(root, {
    artifactId: reportId,
    artifactType: 'delivery-report',
    status: 'completed',
    dependsOn: [ids.task],
    machineHeading: 'Machine Delivery Report',
    machine: await acceptedReportMachine(root, reportId),
  });
  assertCommandSucceeded(run(['task', 'complete', root, ids.task]), 'complete reviewed Task');

  const evidenceId = 'EVID-SYS-001';
  const evidence = deliveryEvidenceMachine(evidenceId, reportId, sourceBytes, testOutput);
  const completionRun = evidence.test_runs[1];
  completionRun.run_id = 'RUN-000003';
  evidence.test_runs = [
    evidence.test_runs[0],
    {
      run_id: 'RUN-000002',
      task_id: ids.task,
      run_kind: 'verification',
      run_index: 1,
      command: structuredClone(plan.tasks[0].verifications[1].command),
      expected_exit_code: 0,
      stdout_sha256: sha256(Buffer.from('verification pass\n')),
      stderr_sha256: sha256(Buffer.alloc(0)),
    },
    completionRun,
  ];
  await writeDeliveryArtifact(root, {
    artifactId: evidenceId,
    artifactType: 'delivery-evidence',
    status: 'ready',
    dependsOn: [reportId, ids.test, ids.task],
    machineHeading: 'Machine Delivery Evidence',
    machine: evidence,
  });
  await writeFile(marker, 'fail\n');
  const before = await readManifestBytes(root);
  const rejected = run(['finalize-delivery', root, evidenceId]);
  assert.equal(rejected.status, 1);
  assert.deepEqual(await readManifestBytes(root), before);
});

test('finalize-delivery rejects added, modified, and deleted out-of-scope files', async (t) => {
  const { root } = await readyPlanProject(t);
  await materialize(root);
  const originalTest = await readFile(path.join(root, 'tests', 'alpha.test.mjs'));
  const { sourceBytes, testOutput } = await executeTaskToImplemented(root);
  const reportId = 'REPORT-SYS-001';
  await writeDeliveryArtifact(root, {
    artifactId: reportId,
    artifactType: 'delivery-report',
    status: 'completed',
    dependsOn: [ids.task],
    machineHeading: 'Machine Delivery Report',
    machine: await acceptedReportMachine(root, reportId),
  });
  assertCommandSucceeded(run(['task', 'complete', root, ids.task]), 'complete reviewed Task');
  const evidenceId = 'EVID-SYS-001';
  await writeDeliveryArtifact(root, {
    artifactId: evidenceId,
    artifactType: 'delivery-evidence',
    status: 'ready',
    dependsOn: [reportId, ids.test, ids.task],
    machineHeading: 'Machine Delivery Evidence',
    machine: deliveryEvidenceMachine(evidenceId, reportId, sourceBytes, testOutput),
  });
  const baseline = await readManifestBytes(root);

  const evil = path.join(root, 'src', 'evil.mjs');
  await writeFile(evil, 'export const evil = true;\n');
  assert.equal(run(['finalize-delivery', root, evidenceId]).status, 1);
  assert.deepEqual(await readManifestBytes(root), baseline);
  await rm(evil, { force: true });

  await writeFile(path.join(root, 'tests', 'alpha.test.mjs'), 'process.exit(0);\n');
  assert.equal(run(['finalize-delivery', root, evidenceId]).status, 1);
  assert.deepEqual(await readManifestBytes(root), baseline);
  await writeFile(path.join(root, 'tests', 'alpha.test.mjs'), originalTest);

  await rm(path.join(root, 'tests', 'alpha.test.mjs'));
  assert.equal(run(['finalize-delivery', root, evidenceId]).status, 1);
  assert.deepEqual(await readManifestBytes(root), baseline);
  await writeFile(path.join(root, 'tests', 'alpha.test.mjs'), originalTest);
});

test('finalize-delivery rejects an authorized file replaced by an in-root symlink', async (t) => {
  const { root } = await readyPlanProject(t);
  const otherBytes = Buffer.from('export const alpha = "ready"; // protected target\n');
  await writeFile(path.join(root, 'src', 'other.mjs'), otherBytes);
  await materialize(root);
  const { testOutput } = await executeTaskToImplemented(root);
  const reportId = 'REPORT-SYS-001';
  await writeDeliveryArtifact(root, {
    artifactId: reportId,
    artifactType: 'delivery-report',
    status: 'completed',
    dependsOn: [ids.task],
    machineHeading: 'Machine Delivery Report',
    machine: await acceptedReportMachine(root, reportId),
  });
  assertCommandSucceeded(run(['task', 'complete', root, ids.task]), 'complete reviewed Task');
  const evidenceId = 'EVID-SYS-001';
  await writeDeliveryArtifact(root, {
    artifactId: evidenceId,
    artifactType: 'delivery-evidence',
    status: 'ready',
    dependsOn: [reportId, ids.test, ids.task],
    machineHeading: 'Machine Delivery Evidence',
    machine: deliveryEvidenceMachine(evidenceId, reportId, otherBytes, testOutput),
  });
  await rm(path.join(root, 'src', 'alpha.mjs'));
  await symlink('other.mjs', path.join(root, 'src', 'alpha.mjs'));
  const before = await readManifestBytes(root);
  assert.equal(run(['finalize-delivery', root, evidenceId]).status, 1);
  assert.deepEqual(await readManifestBytes(root), before);
});

test('finalize-delivery rejects a second active accepted report for one Task', async (t) => {
  const { root } = await readyPlanProject(t);
  await materialize(root);
  const { sourceBytes, testOutput } = await executeTaskToImplemented(root);
  const firstReportId = 'REPORT-SYS-001';
  await writeDeliveryArtifact(root, {
    artifactId: firstReportId,
    artifactType: 'delivery-report',
    status: 'completed',
    dependsOn: [ids.task],
    machineHeading: 'Machine Delivery Report',
    machine: await acceptedReportMachine(root, firstReportId),
  });
  assertCommandSucceeded(run(['task', 'complete', root, ids.task]), 'complete reviewed Task');
  const secondReportId = 'REPORT-SYS-002';
  await writeDeliveryArtifact(root, {
    artifactId: secondReportId,
    artifactType: 'delivery-report',
    status: 'completed',
    dependsOn: [ids.task],
    machineHeading: 'Machine Delivery Report',
    machine: await acceptedReportMachine(root, secondReportId),
  });
  const evidenceId = 'EVID-SYS-001';
  const evidence = deliveryEvidenceMachine(
    evidenceId,
    firstReportId,
    sourceBytes,
    testOutput,
  );
  evidence.report_ids = [firstReportId, secondReportId];
  await writeDeliveryArtifact(root, {
    artifactId: evidenceId,
    artifactType: 'delivery-evidence',
    status: 'ready',
    dependsOn: [firstReportId, secondReportId, ids.test, ids.task],
    machineHeading: 'Machine Delivery Evidence',
    machine: evidence,
  });
  const before = await readManifestBytes(root);
  assert.equal(run(['finalize-delivery', root, evidenceId]).status, 1);
  assert.deepEqual(await readManifestBytes(root), before);
});

test('task implementation persists hashes but never raw secret command output', async (t) => {
  const secret = 'TOKEN_DO_NOT_PERSIST_7d3f';
  const { root } = await readyPlanProject(t);
  const testFile = path.join(root, 'tests', 'alpha.test.mjs');
  const source = await readFile(testFile, 'utf8');
  await writeFile(testFile, source.replace('alpha delivery pass\\n', `${secret}\\n`));
  await materialize(root);
  assertCommandSucceeded(run(['task', 'start', root, ids.task]), 'start Task');
  await writeDeliveryProductFiles(root);
  const implemented = run(['task', 'implement', root, ids.task]);
  assertCommandSucceeded(implemented, 'implement Task with secret-bearing command output');
  assert.doesNotMatch(`${implemented.stdout}\n${implemented.stderr}`, new RegExp(secret));
  assert.doesNotMatch((await readManifestBytes(root)).toString('utf8'), new RegExp(secret));
});

test('public route rejects a completed changes-required report as delivery authority', async (t) => {
  const { root } = await readyPlanProject(t);
  await materialize(root);
  await executeTaskToImplemented(root);
  const reportId = 'REPORT-SYS-001';
  await writeDeliveryArtifact(root, {
    artifactId: reportId,
    artifactType: 'delivery-report',
    status: 'completed',
    dependsOn: [ids.task],
    machineHeading: 'Machine Delivery Report',
    machine: {
      ...await acceptedReportMachine(root, reportId),
      review_status: 'changes-required',
      checks: [{
        check_id: 'RVW-000001',
        task_id: ids.task,
        command: 'node --check src/alpha.mjs',
        result: 'fail',
        observation: 'Review failed.',
      }],
      findings: [{
        finding_id: 'FND-000001',
        task_id: ids.task,
        severity: 'P1',
        status: 'open',
        statement: 'A blocking correctness issue remains.',
        evidence: 'Focused check failed.',
      }],
    },
  });
  const routed = run(['route', root]);
  assert.equal(routed.status, 1);
  const output = JSON.parse(routed.stdout);
  assert.equal(output.blocked, true);
  assert.equal(output.reason_code, 'DELIVERY_AUTHORITY_INVALID');
});

test('task save failure leaves Manifest and registered Task source unchanged', async (t) => {
  const { root } = await readyPlanProject(t);
  await materialize(root);
  const [task] = taskNodes(await readManifest(root));
  assert.notEqual(task, undefined);
  const manifestPath = path.join(root, '.ai-sdlc', 'manifest.json');
  const beforeManifest = await readFile(manifestPath);
  const taskPath = path.join(root, task.path);
  const beforeTask = await readFile(taskPath);
  const preloader = path.join(root, 'inject-manifest-save-failure.mjs');
  await writeFile(preloader, `
import fs from 'node:fs';
import path from 'node:path';
import { syncBuiltinESMExports } from 'node:module';

const target = path.resolve(process.env.AI_SDLC_TEST_MANIFEST_TARGET);
const originalRename = fs.promises.rename;
fs.promises.rename = async function injectedRename(source, destination) {
  if (
    path.resolve(String(destination)) === target
    && path.basename(String(source)).startsWith('.manifest.json.')
  ) {
    const error = new Error('injected Manifest save failure');
    error.code = 'EIO';
    throw error;
  }
  return originalRename.call(this, source, destination);
};
syncBuiltinESMExports();
`);

  const result = run(
    ['task', 'start', root, task.artifact_id],
    {
      imports: [preloader],
      environment: {
        AI_SDLC_TEST_MANIFEST_TARGET: manifestPath,
      },
    },
  );

  assert.equal(result.status, 1, result.stderr);
  assertNoStackTrace(result);
  assert.deepEqual(await readFile(manifestPath), beforeManifest);
  assert.deepEqual(await readFile(taskPath), beforeTask);
  const manifest = await readManifest(root);
  assert.equal(manifest.artifacts[task.artifact_id].status, 'ready');
  assert.deepEqual(manifest.execution_state.active_tasks, []);
  assert.deepEqual(manifest.execution_state.completed_tasks, []);
  const controlEntries = await readdir(path.join(root, '.ai-sdlc'));
  assert.equal(
    controlEntries.some((entry) => entry.startsWith('.manifest.json.')),
    false,
  );
});

/*
 * Light track (brownfield increment): Profile -> INT -> DSN -> Plan -> Task.
 * The Plan's RED is projected from the approved Increment Design's
 * red_bindings instead of from a Test Spec case; everything downstream of the
 * materialized Task (execution, review, delivery) stays byte-identical, so the
 * Task RED command keeps its executable-authority command shape and the
 * binding's exact shell command is the rendered `executable + arguments`.
 */
const lightIds = Object.freeze({
  profile: 'PROF-SYS-001',
  intent: 'INT-INC-001',
  design: 'DSN-INC-001',
  plan: 'PLAN-INC-001',
  task: 'TASK-INC-001',
  localTask: 'TSK-000001',
  acceptance: 'ACC-000001',
});

/*
 * Light-track commands are authored against the repository root: an Increment
 * Design red binding records one exact shell command and carries no
 * working-directory field, so the projection pins every light-track Task
 * command to the root and the bound argument vector is repository-relative.
 */
const incrementRedCommand = Object.freeze({
  executable: process.execPath,
  arguments: ['tests/fixture.test.mjs'],
  working_directory: '.',
  executable_source_id: 'SRC-000001',
});

function incrementDesignFixtureMachine() {
  const machine = machineFixture('increment-design');
  machine.delta_scope[0].path = 'lib/fixture.mjs';
  machine.delta_scope[0].symbol = 'runFixture';
  machine.delta_scope[0].change_kind = 'modify';
  machine.red_bindings[0].command = [
    incrementRedCommand.executable,
    ...incrementRedCommand.arguments,
  ].join(' ');
  assert.match(
    machine.red_bindings[0].command,
    /^\S+( \S+)*$/,
    'the fixture binding must be a single-space token sequence',
  );
  return machine;
}

async function writeIncrementProductFiles(root) {
  await mkdir(path.join(root, 'lib'), { recursive: true });
  await writeFile(
    path.join(root, 'lib', 'fixture.mjs'),
    'export const runFixture = () => "missing";\n',
  );
  await mkdir(path.join(root, 'tests'), { recursive: true });
  await writeFile(
    path.join(root, 'tests', 'fixture.test.mjs'),
    'process.exit(1);\n',
  );
}

function makeIncrementPlan(manifest, designMachine) {
  const contentHash = (artifactId) => manifest.artifacts[artifactId].content_hash;
  const binding = designMachine.red_bindings[0];
  const upstreams = [
    {
      artifact_id: lightIds.profile,
      artifact_type: 'project-profile',
      status: 'ready',
      content_hash: contentHash(lightIds.profile),
    },
    {
      artifact_id: lightIds.intent,
      artifact_type: 'increment-intent',
      status: 'approved',
      content_hash: contentHash(lightIds.intent),
    },
    {
      artifact_id: lightIds.design,
      artifact_type: 'increment-design',
      status: 'approved',
      content_hash: contentHash(lightIds.design),
    },
  ];
  const acceptanceRef = qualified(lightIds.intent, lightIds.acceptance);
  const bindingRef = qualified(lightIds.design, lightIds.acceptance);
  const evidenceSources = [
    {
      source_id: 'SRC-000001',
      kind: 'artifact',
      artifact_id: lightIds.profile,
      locator: { kind: 'executable', value: incrementRedCommand.executable },
      content_hash: contentHash(lightIds.profile),
    },
    {
      source_id: 'SRC-000002',
      kind: 'artifact',
      artifact_id: lightIds.design,
      locator: { kind: 'field', value: '/red_bindings/0/command' },
      content_hash: contentHash(lightIds.design),
    },
    {
      source_id: 'SRC-000003',
      kind: 'artifact',
      artifact_id: lightIds.intent,
      locator: { kind: 'record', value: lightIds.acceptance },
      content_hash: contentHash(lightIds.intent),
    },
  ];
  const task = {
    artifact_id: lightIds.task,
    task_id: lightIds.localTask,
    title: 'Implement runFixture from the approved increment binding',
    dependency_ids: [],
    upstream_bindings: upstreams.map(({ artifact_id, content_hash }) => ({
      artifact_id,
      content_hash,
    })),
    preconditions: ['Every bound Projection v1 receipt remains current.'],
    authorized_writes: [{
      path: 'lib/fixture.mjs',
      symbols: ['runFixture'],
      operation: 'modify',
      file_ref: bindingRef,
      symbol_refs: [bindingRef],
    }],
    red: {
      command: structuredClone(incrementRedCommand),
      assertion_ref: bindingRef,
      assertion_id: `${lightIds.design}#${lightIds.acceptance}::red`,
      expected_failing_observation: {
        expected_exit_code: binding.expected_exit_code,
        ...structuredClone(binding.red_observation),
      },
    },
    green: { minimal_action: 'Implement only the bound runFixture behavior.' },
    verifications: [{
      command: structuredClone(incrementRedCommand),
      expected_observation: 'Exit 0 with the bound acceptance observed.',
    }],
    resource_claims: [{ resource: 'path:lib/fixture.mjs', lock: 'exclusive' }],
    rollback: {
      trigger: 'Verification fails.',
      actions: ['Restore the prior registered file bytes.'],
      command: structuredClone(incrementRedCommand),
      expected_observation: 'The baseline RED observation is restored.',
    },
    completion_evidence: [{
      claim: 'The bound acceptance is observed.',
      command: structuredClone(incrementRedCommand),
      expected_observation: 'Captured exit 0 and the assertion identity.',
    }],
    source_refs: evidenceSources.map(({ source_id }) => source_id),
    requirement_refs: [acceptanceRef],
    design_refs: [bindingRef],
    test_refs: [bindingRef],
  };
  return {
    schema_version: '1.0',
    artifact_type: 'execution-plan',
    execution_plan_id: lightIds.plan,
    upstream_artifacts: upstreams,
    id_ledger: {
      high_water_marks: { PLAN: 1, SRC: 3, TSK: 1, UNK: 0 },
      retired_ids: [],
    },
    evidence_sources: evidenceSources,
    tasks: [task],
    coverage: {
      requirements: [{
        upstream_ref: acceptanceRef,
        task_ids: [lightIds.localTask],
      }],
      designs: [{ upstream_ref: bindingRef, task_ids: [lightIds.localTask] }],
      tests: [{ upstream_ref: bindingRef, task_ids: [lightIds.localTask] }],
    },
    blocking_unknowns: [],
  };
}

async function readyIncrementPlanProject(t, {
  designMachine = incrementDesignFixtureMachine(),
  intentMachine = machineFixture('increment-intent'),
  configurePlan,
} = {}) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ai-sdlc-increment-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  assertCommandSucceeded(run(['init', root, projectId]), 'init increment project');
  await writeIncrementProductFiles(root);

  await writeAndRegister(root, 'project-profile', lightIds.profile, {});
  await writeAndRegister(
    root,
    'increment-intent',
    lightIds.intent,
    { depends_on: [lightIds.profile] },
    intentMachine,
  );
  approve(root, lightIds.intent);
  await writeAndRegister(
    root,
    'increment-design',
    lightIds.design,
    { depends_on: [lightIds.profile, lightIds.intent], satisfies: [lightIds.intent] },
    designMachine,
  );
  /*
   * Both increment gates go through the real CLI `approve` transaction: an
   * unblocked increment-design registers at `approval-required` per the
   * catalog's declared-status policy for the type, so gate two is drivable
   * exactly like gate one.
   */
  approve(root, lightIds.design);

  const plan = makeIncrementPlan(await readManifest(root), designMachine);
  if (typeof configurePlan === 'function') await configurePlan(plan, root);
  await writeAndRegister(
    root,
    'execution-plan',
    lightIds.plan,
    {
      depends_on: plan.upstream_artifacts.map(({ artifact_id }) => artifact_id),
      satisfies: [lightIds.intent],
    },
    plan,
    { declaredStatus: 'ready', effectiveStatus: 'ready' },
  );
  const validated = run(['validate', root]);
  assertCommandSucceeded(validated, 'validate registered light-track chain');
  return { designMachine, plan, root };
}

test('materializes a DSN-backed Plan whose Task RED equals the increment binding byte-for-byte', async (t) => {
  const { designMachine, root } = await readyIncrementPlanProject(t);
  const binding = designMachine.red_bindings[0];

  const result = run(['materialize-plan', root, lightIds.plan]);
  assertCommandSucceeded(result, 'materialize light-track Plan');
  const summary = JSON.parse(result.stdout);
  assert.deepEqual(summary.task_artifact_ids, [lightIds.task]);
  assert.equal(summary.workflow_state, 'PLAN_READY');

  const manifest = await readManifest(root);
  const taskNode = manifest.artifacts[lightIds.task];
  assert.equal(taskNode.status, 'ready');
  assert.deepEqual(taskNode.depends_on, [
    lightIds.plan,
    lightIds.profile,
    lightIds.intent,
    lightIds.design,
  ]);
  const { machine } = machineTask(await readFile(
    path.join(root, taskNode.path),
    'utf8',
  ));
  const red = machine.task.red;
  assert.deepEqual(red.command, incrementRedCommand);
  assert.deepEqual(
    [red.command.executable, ...red.command.arguments],
    binding.command.split(' '),
    'materialized RED command tokens must equal the bound command tokens',
  );
  assert.equal(
    red.command.working_directory,
    '.',
    'materialized light-track RED runs from the repository root',
  );
  assert.equal(red.assertion_id, binding.red_observation.assertion_id);
  assert.equal(
    JSON.stringify(red.expected_failing_observation),
    JSON.stringify({
      expected_exit_code: binding.expected_exit_code,
      ...binding.red_observation,
    }),
    'materialized RED observation must equal the projected binding byte-for-byte',
  );
  assert.deepEqual(machine.task.requirement_refs, [
    qualified(lightIds.intent, lightIds.acceptance),
  ]);
  assert.deepEqual(manifest.execution_state.active_tasks, []);
  assert.deepEqual(manifest.execution_state.completed_tasks, []);
  /*
   * `artifact-graph validate` is deliberately not asserted here: the two
   * lib/graph.mjs rules this comment once called full-chain-only - a Task
   * `satisfies` must name the track's own coverage_domain type (it names
   * the Increment Intent here, not `requirements`), and every workflow
   * state at or past DESIGN_DERIVATION demands the track's own approved
   * pair - are track-aware since the T5b change and accept this
   * materialized light-track chain. That `validate`-passes assertion is
   * covered end to end by tests/integration/cli.test.mjs's release-critical
   * E2E proof instead.
   */
});

async function assertIncrementPlanRefused(root, pattern) {
  await assert.rejects(() => materializePlan(root, lightIds.plan), pattern);
  const result = run(['materialize-plan', root, lightIds.plan]);
  assert.equal(result.status, 1, result.stdout);
  assertNoStackTrace(result);
  assert.equal(
    Object.hasOwn((await readManifest(root)).artifacts, lightIds.task),
    false,
  );
}

test('a light-track Plan RED that disagrees with its increment binding is refused', async (t) => {
  const { root } = await readyIncrementPlanProject(t, {
    configurePlan: (plan) => {
      plan.tasks[0].red.expected_failing_observation.expected_value = 'drifted';
    },
  });
  await assertIncrementPlanRefused(root, /RED observation disagrees/i);
});

test('a light-track Plan RED command that renders a different shell command is refused', async (t) => {
  const { root } = await readyIncrementPlanProject(t, {
    configurePlan: (plan) => {
      plan.tasks[0].red.command.arguments = ['other.test.mjs'];
      plan.tasks[0].verifications[0].command.arguments = ['other.test.mjs'];
      plan.tasks[0].rollback.command.arguments = ['other.test.mjs'];
      plan.tasks[0].completion_evidence[0].command.arguments = ['other.test.mjs'];
    },
  });
  await assertIncrementPlanRefused(root, /RED command disagrees/i);
});

/*
 * The ways a joined-string comparison used to let a Task claim a binding it
 * does not actually run. A different working directory resolves the same
 * tokens against a different file; an argv slot that hides its own space
 * spans two bound tokens. Both render a string equal to the binding, so the
 * old comparison accepted them - each test below asserts that equality
 * explicitly, then asserts the token-sequence comparison refuses. The third
 * divergence, a binding padded with doubled or non-space whitespace, is now
 * refused at registration by the projector's round-trip guard (parity cases
 * in tests/unit/increment-schema-equivalence.test.mjs).
 */
test('a light-track Plan RED with a divergent working directory is refused', async (t) => {
  const { root } = await readyIncrementPlanProject(t, {
    configurePlan: (plan) => {
      for (const command of [
        plan.tasks[0].red.command,
        plan.tasks[0].verifications[0].command,
        plan.tasks[0].rollback.command,
        plan.tasks[0].completion_evidence[0].command,
      ]) command.working_directory = 'tests';
    },
  });
  await assertIncrementPlanRefused(
    root,
    /working_directory must be the repository root/i,
  );
});

test('a light-track Plan RED whose argv slot spans two bound tokens is refused', async (t) => {
  const designMachine = incrementDesignFixtureMachine();
  const collapsed = '--test tests/fixture.test.mjs';
  designMachine.red_bindings[0].command = [
    incrementRedCommand.executable,
    collapsed,
  ].join(' ');
  assert.equal(
    [incrementRedCommand.executable, collapsed].join(' '),
    designMachine.red_bindings[0].command,
    'the divergence must render a string identical to the bound command',
  );
  const { root } = await readyIncrementPlanProject(t, {
    designMachine,
    configurePlan: (plan) => {
      for (const command of [
        plan.tasks[0].red.command,
        plan.tasks[0].verifications[0].command,
        plan.tasks[0].rollback.command,
        plan.tasks[0].completion_evidence[0].command,
      ]) command.arguments = [collapsed];
    },
  });
  await assertIncrementPlanRefused(root, /RED command disagrees/i);
});

test('a light-track Plan RED with a separator-padded argument is refused', async (t) => {
  const { root } = await readyIncrementPlanProject(t, {
    configurePlan: (plan) => {
      plan.tasks[0].red.command.arguments = [' tests/fixture.test.mjs'];
    },
  });
  await assertIncrementPlanRefused(root, /RED command disagrees/i);
});

test('a light-track authorized write outside the bound delta scope is refused', async (t) => {
  const { root } = await readyIncrementPlanProject(t, {
    configurePlan: (plan) => {
      plan.tasks[0].authorized_writes[0].path = 'lib/elsewhere.mjs';
      plan.tasks[0].resource_claims[0].resource = 'path:lib/elsewhere.mjs';
    },
  });
  await assertIncrementPlanRefused(root, /outside the bound increment delta scope/i);
});

test('mixed-track upstreams are refused fail-closed at Plan materialization', async (t) => {
  const { root } = await readyIncrementPlanProject(t);
  await writeAndRegister(root, 'test-spec', ids.test, {
    depends_on: [lightIds.profile],
  }, configureMachine('test-spec', ids.test));

  await assertIncrementPlanRefused(root, /mixed-track/i);
});

test('a light-track Plan is refused when a red binding names an unknown acceptance', async (t) => {
  const designMachine = incrementDesignFixtureMachine();
  designMachine.delta_scope[0].acceptance_refs = ['ACC-000002'];
  designMachine.red_bindings[0].acceptance_id = 'ACC-000002';
  designMachine.red_bindings[0].red_observation.assertion_id = (
    `${lightIds.design}#ACC-000002::red`
  );
  const { root } = await readyIncrementPlanProject(t, {
    designMachine,
    configurePlan: (plan) => {
      const bindingRef = qualified(lightIds.design, 'ACC-000002');
      const task = plan.tasks[0];
      task.design_refs = [bindingRef];
      task.test_refs = [bindingRef];
      task.red.assertion_ref = bindingRef;
      task.red.assertion_id = `${lightIds.design}#ACC-000002::red`;
      task.red.expected_failing_observation.assertion_id = task.red.assertion_id;
      task.authorized_writes[0].file_ref = bindingRef;
      task.authorized_writes[0].symbol_refs = [bindingRef];
      plan.coverage.designs[0].upstream_ref = bindingRef;
      plan.coverage.tests[0].upstream_ref = bindingRef;
    },
  });
  await assertIncrementPlanRefused(
    root,
    /names an acceptance its upstream Increment Intent does not define/i,
  );
});

test('a light-track Plan is refused when an upstream acceptance carries no red binding', async (t) => {
  const intentMachine = machineFixture('increment-intent');
  intentMachine.acceptance.push({
    acceptance_id: 'ACC-000002',
    given: 'A second registered increment fixture.',
    when: 'The projector reads the second acceptance.',
    then: 'The projection exposes two acceptance records.',
  });
  const { root } = await readyIncrementPlanProject(t, { intentMachine });
  await assertIncrementPlanRefused(
    root,
    /acceptance has no Increment Design red binding/i,
  );
});

/*
 * The full-chain half of the Evidence dependency rule, whose message had no
 * coverage anywhere in the suite before this test - only its light-track
 * sibling changed in this release, and an uncovered pair is exactly how a
 * shared table's untouched row drifts unnoticed. The dependency set is
 * reports, then this track's verification authority (Test Specifications
 * here), then Tasks, compared as an exact ordered list; reordering leaves the
 * set complete so nothing but the ordering rule is under test.
 */
test('finalize-delivery names the full-chain Evidence dependency rule', async (t) => {
  const { root } = await readyPlanProject(t);
  await materialize(root);
  const { sourceBytes, testOutput } = await executeTaskToImplemented(root);
  const reportId = 'REPORT-SYS-001';
  await writeDeliveryArtifact(root, {
    artifactId: reportId,
    artifactType: 'delivery-report',
    status: 'completed',
    dependsOn: [ids.task],
    machineHeading: 'Machine Delivery Report',
    machine: await acceptedReportMachine(root, reportId),
  });
  assertCommandSucceeded(
    run(['task', 'complete', root, ids.task]),
    'complete reviewed Task',
  );

  const evidenceId = 'EVID-SYS-001';
  await writeDeliveryArtifact(root, {
    artifactId: evidenceId,
    artifactType: 'delivery-evidence',
    status: 'ready',
    dependsOn: [reportId, ids.task, ids.test],
    machineHeading: 'Machine Delivery Evidence',
    machine: deliveryEvidenceMachine(
      evidenceId,
      reportId,
      sourceBytes,
      testOutput,
    ),
  });

  const before = await readManifestBytes(root);
  await assert.rejects(finalizeDelivery(root, evidenceId), {
    message: 'Delivery Evidence dependencies do not equal reports, Tests, and Tasks',
  });
  assert.deepEqual(await readManifestBytes(root), before);
  const manifest = await readManifest(root);
  assert.equal(manifest.workflow_state, 'VERIFYING');
  assert.equal(manifest.artifacts[ids.test].status, 'ready');
  assert.equal(manifest.artifacts[evidenceId].status, 'ready');
});
