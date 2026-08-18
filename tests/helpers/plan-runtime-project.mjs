import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { approveRegisteredArtifact } from '../../lib/approval-transaction.mjs';
import { createStableAuthoringContext } from '../../lib/catalog-context.mjs';
import { registerArtifact } from '../../lib/manifest.mjs';
import { materializePlan } from '../../lib/plan-materialization.mjs';
import {
  machineFixture,
  registeredFixture,
} from './artifact-catalog-fixtures.mjs';
import { requirementsDocument } from './requirements-v38.mjs';

export const RUNTIME_PROJECT_ID = 'task-runtime-project';
export const RUNTIME_IDS = Object.freeze({
  profile: 'PROF-SYS-001',
  requirement: 'REQ-ORD-001',
  architecture: 'ARCH-ARC-001',
  hld: 'HLD-CMP-001',
  dld: 'DLD-SYS-001',
  test: 'TEST-SYS-001',
  plan: 'PLAN-SYS-001',
  predecessor: 'TASK-ALPHA-001',
  target: 'TASK-ZETA-001',
  terminal: 'TASK-OMEGA-001',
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

const qualified = (artifact_id, record_id) => ({ artifact_id, record_id });

function configureMachine(artifactType, artifactId, {
  disjoint = false,
  withTransitiveSuccessor = false,
} = {}) {
  const machine = artifactType === 'requirements'
    ? requirementsDocument({ includeQuality: true, includeUncertainty: false })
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
    if (disjoint) {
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
      if (withTransitiveSuccessor) {
        const gammaFile = structuredClone(betaFile);
        gammaFile.file_id = 'FIL-000003';
        gammaFile.path = 'src/gamma.mjs';
        gammaFile.symbol_ids = ['SYM-000003'];
        const gammaSymbol = structuredClone(betaSymbol);
        gammaSymbol.symbol_id = 'SYM-000003';
        gammaSymbol.file_id = 'FIL-000003';
        gammaSymbol.qualified_name = 'Gamma.run';
        gammaSymbol.behavior_ids = ['BEH-000003'];
        const gammaBehavior = structuredClone(betaBehavior);
        gammaBehavior.behavior_id = 'BEH-000003';
        gammaBehavior.symbol_id = 'SYM-000003';
        machine.files.push(gammaFile);
        machine.symbols.push(gammaSymbol);
        machine.behaviors.push(gammaBehavior);
      }
    }
  } else if (artifactType === 'test-spec') {
    machine.test_spec_id = artifactId;
    machine.blocking_unknowns = [];
    const testCase = machine.cases[0];
    testCase.name = 'Alpha RED behavior';
    testCase.target = {
      kind: 'behavior',
      upstream_ref: qualified(RUNTIME_IDS.dld, 'BEH-000001'),
      public_locator: 'Alpha.run',
    };
    testCase.level = 'unit';
    testCase.command = {
      executable: process.execPath,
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
      basis_ref: qualified(RUNTIME_IDS.requirement, RUNTIME_IDS.requirement),
    };
    testCase.behavior_refs = [qualified(RUNTIME_IDS.dld, 'BEH-000001')];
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
      qualified(RUNTIME_IDS.requirement, RUNTIME_IDS.requirement),
    ];
    if (disjoint) {
      const betaCase = structuredClone(testCase);
      betaCase.case_id = 'TCS-000002';
      betaCase.name = 'Beta RED behavior';
      betaCase.target = {
        kind: 'behavior',
        upstream_ref: qualified(RUNTIME_IDS.dld, 'BEH-000002'),
        public_locator: 'Beta.run',
      };
      betaCase.command.arguments = ['beta.test.mjs'];
      betaCase.red_observation.assertion_id = `${artifactId}#TCS-000002::red`;
      betaCase.action = {
        operation: 'invoke Beta.run',
        inputs: ['fixture:beta'],
      };
      betaCase.oracle.observation = 'Beta.run return value';
      betaCase.behavior_refs = [qualified(RUNTIME_IDS.dld, 'BEH-000002')];
      betaCase.setup[0].step_id = 'STP-000003';
      betaCase.teardown[0].step_id = 'STP-000004';
      machine.cases.push(betaCase);
      if (withTransitiveSuccessor) {
        const gammaCase = structuredClone(betaCase);
        gammaCase.case_id = 'TCS-000003';
        gammaCase.name = 'Gamma RED behavior';
        gammaCase.target = {
          kind: 'behavior',
          upstream_ref: qualified(RUNTIME_IDS.dld, 'BEH-000003'),
          public_locator: 'Gamma.run',
        };
        gammaCase.command.arguments = ['gamma.test.mjs'];
        gammaCase.red_observation.assertion_id = `${artifactId}#TCS-000003::red`;
        gammaCase.action = {
          operation: 'invoke Gamma.run',
          inputs: ['fixture:gamma'],
        };
        gammaCase.oracle.observation = 'Gamma.run return value';
        gammaCase.behavior_refs = [qualified(RUNTIME_IDS.dld, 'BEH-000003')];
        gammaCase.setup[0].step_id = 'STP-000005';
        gammaCase.teardown[0].step_id = 'STP-000006';
        machine.cases.push(gammaCase);
      }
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
    projectId: RUNTIME_PROJECT_ID,
    relations,
    ...options,
  });
  const file = path.join(root, '.ai-sdlc', 'artifacts', `${artifactId}.md`);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, fixture.bytes);
  await registerArtifact(root, file);
  return file;
}

function refsFromProjection(context, artifactType, acceptedKinds) {
  const refs = [];
  for (const row of context.ordered_projections) {
    if (row.artifact_type !== artifactType) continue;
    for (const [recordId, descriptor] of Object.entries(row.projection.records)) {
      if (acceptedKinds.has(descriptor.kind)) {
        refs.push(qualified(row.artifact_id, recordId));
      }
    }
  }
  return refs;
}

function makePlan(context, {
  withPredecessor,
  disjoint,
  withTransitiveSuccessor,
}) {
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
  const tests = refsFromProjection(context, 'test-spec', new Set(['test-case']));
  assert.equal(requirements.length, 1);
  assert.equal(designs.length > 0, true);
  assert.equal(tests.length, withTransitiveSuccessor ? 3 : disjoint ? 2 : 1);
  const testRow = context.ordered_projections.find(
    ({ artifact_id: artifactId }) => artifactId === RUNTIME_IDS.test,
  );
  const command = structuredClone(
    testRow.projection.records['TCS-000001'].value.command,
  );
  const redObservation = structuredClone(
    testRow.projection.records['TCS-000001'].value.red_observation,
  );
  const contentHash = (artifactId) => upstreamById.get(artifactId).content_hash;
  const evidenceSources = [
    {
      source_id: 'SRC-000001',
      kind: 'artifact',
      artifact_id: RUNTIME_IDS.profile,
      locator: { kind: 'executable', value: command.executable },
      content_hash: contentHash(RUNTIME_IDS.profile),
    },
    {
      source_id: 'SRC-000002',
      kind: 'artifact',
      artifact_id: RUNTIME_IDS.dld,
      locator: { kind: 'record', value: 'BEH-000001' },
      content_hash: contentHash(RUNTIME_IDS.dld),
    },
    {
      source_id: 'SRC-000003',
      kind: 'artifact',
      artifact_id: RUNTIME_IDS.dld,
      locator: { kind: 'field', value: '/files/0/path' },
      content_hash: contentHash(RUNTIME_IDS.dld),
    },
    {
      source_id: 'SRC-000004',
      kind: 'artifact',
      artifact_id: RUNTIME_IDS.requirement,
      locator: { kind: 'approval', value: RUNTIME_IDS.requirement },
      content_hash: contentHash(RUNTIME_IDS.requirement),
    },
  ];
  const referencedArtifactIds = new Set([
    RUNTIME_IDS.profile,
    RUNTIME_IDS.requirement,
    RUNTIME_IDS.dld,
    RUNTIME_IDS.test,
  ]);
  const baseTask = {
    artifact_id: withPredecessor
      ? RUNTIME_IDS.predecessor
      : RUNTIME_IDS.target,
    task_id: 'TSK-000001',
    title: 'Implement Alpha.run from registered design and Test case',
    dependency_ids: [],
    upstream_bindings: upstreams
      .filter(({ artifact_id: artifactId }) => referencedArtifactIds.has(artifactId))
      .map(({ artifact_id, content_hash }) => ({ artifact_id, content_hash })),
    preconditions: ['Every bound Projection v1 receipt remains current.'],
    authorized_writes: [{
      path: 'src/alpha.mjs',
      symbols: ['Alpha.run'],
      operation: 'modify',
      file_ref: qualified(RUNTIME_IDS.dld, 'FIL-000001'),
      symbol_refs: [qualified(RUNTIME_IDS.dld, 'SYM-000001')],
    }],
    red: {
      command,
      assertion_ref: qualified(RUNTIME_IDS.test, 'TCS-000001'),
      assertion_id: `${RUNTIME_IDS.test}#TCS-000001::red`,
      expected_failing_observation: redObservation,
    },
    green: { minimal_action: 'Implement only the projected Alpha.run behavior.' },
    verifications: [{
      command: structuredClone(command),
      expected_observation: 'Exit 0 with the Test case passing.',
    }],
    resource_claims: [{ resource: 'path:src/alpha.mjs', lock: 'exclusive' }],
    rollback: {
      trigger: 'Verification fails.',
      actions: ['Restore the prior registered file bytes.'],
      command: structuredClone(command),
      expected_observation: 'The baseline RED observation is restored.',
    },
    completion_evidence: [{
      claim: 'The projected Test case passes.',
      command: structuredClone(command),
      expected_observation: 'Captured exit 0 and assertion identity.',
    }],
    source_refs: evidenceSources.map(({ source_id }) => source_id),
    requirement_refs: requirements,
    design_refs: designs,
    test_refs: disjoint ? [tests[0]] : tests,
  };
  const tasks = [baseTask];
  if (withPredecessor) {
    const target = structuredClone(baseTask);
    target.artifact_id = RUNTIME_IDS.target;
    target.task_id = 'TSK-000002';
    target.title = 'Verify Alpha.run after predecessor implementation';
    target.dependency_ids = [baseTask.task_id];
    if (disjoint) {
      const betaCase = testRow.projection.records['TCS-000002'].value;
      target.authorized_writes = [{
        path: 'src/beta.mjs',
        symbols: ['Beta.run'],
        operation: 'modify',
        file_ref: qualified(RUNTIME_IDS.dld, 'FIL-000002'),
        symbol_refs: [qualified(RUNTIME_IDS.dld, 'SYM-000002')],
      }];
      target.red = {
        command: structuredClone(betaCase.command),
        assertion_ref: qualified(RUNTIME_IDS.test, 'TCS-000002'),
        assertion_id: `${RUNTIME_IDS.test}#TCS-000002::red`,
        expected_failing_observation: structuredClone(betaCase.red_observation),
      };
      target.verifications = [{
        command: structuredClone(betaCase.command),
        expected_observation: 'Exit 0 with the Beta Test case passing.',
      }];
      target.resource_claims = [{
        resource: 'path:src/beta.mjs',
        lock: 'exclusive',
      }];
      target.rollback.command = structuredClone(betaCase.command);
      target.completion_evidence = [{
        claim: 'The projected Beta Test case passes.',
        command: structuredClone(betaCase.command),
        expected_observation: 'Captured exit 0 and assertion identity.',
      }];
      target.test_refs = [tests[1]];
    }
    tasks.push(target);
    if (withTransitiveSuccessor) {
      const gammaCase = testRow.projection.records['TCS-000003'].value;
      const terminal = structuredClone(target);
      terminal.artifact_id = RUNTIME_IDS.terminal;
      terminal.task_id = 'TSK-000003';
      terminal.title = 'Verify Gamma.run after the Beta successor';
      terminal.dependency_ids = [target.task_id];
      terminal.authorized_writes = [{
        path: 'src/gamma.mjs',
        symbols: ['Gamma.run'],
        operation: 'modify',
        file_ref: qualified(RUNTIME_IDS.dld, 'FIL-000003'),
        symbol_refs: [qualified(RUNTIME_IDS.dld, 'SYM-000003')],
      }];
      terminal.red = {
        command: structuredClone(gammaCase.command),
        assertion_ref: qualified(RUNTIME_IDS.test, 'TCS-000003'),
        assertion_id: `${RUNTIME_IDS.test}#TCS-000003::red`,
        expected_failing_observation: structuredClone(gammaCase.red_observation),
      };
      terminal.green = {
        minimal_action: 'Implement only the projected Gamma.run behavior.',
      };
      terminal.verifications = [{
        command: structuredClone(gammaCase.command),
        expected_observation: 'Exit 0 with the Gamma Test case passing.',
      }];
      terminal.resource_claims = [{
        resource: 'path:src/gamma.mjs',
        lock: 'exclusive',
      }];
      terminal.rollback.command = structuredClone(gammaCase.command);
      terminal.completion_evidence = [{
        claim: 'The projected Gamma Test case passes.',
        command: structuredClone(gammaCase.command),
        expected_observation: 'Captured exit 0 and assertion identity.',
      }];
      terminal.test_refs = [tests[2]];
      tasks.push(terminal);
    }
  }
  const taskIds = tasks.map(({ task_id: taskId }) => taskId);
  return {
    schema_version: '1.0',
    artifact_type: 'execution-plan',
    execution_plan_id: RUNTIME_IDS.plan,
    upstream_artifacts: upstreams,
    id_ledger: {
      high_water_marks: {
        PLAN: 1,
        SRC: 4,
        TSK: tasks.length,
        UNK: 0,
      },
      retired_ids: [],
    },
    evidence_sources: evidenceSources,
    tasks,
    coverage: {
      requirements: requirements.map((upstream_ref) => ({ upstream_ref, task_ids: taskIds })),
      designs: designs.map((upstream_ref) => ({ upstream_ref, task_ids: taskIds })),
      tests: tests.map((upstream_ref, index) => ({
        upstream_ref,
        task_ids: disjoint ? [tasks[index].task_id] : taskIds,
      })),
    },
    blocking_unknowns: [],
  };
}

export async function createMaterializedTaskProject(t, {
  withPredecessor = false,
  disjoint = false,
  withTransitiveSuccessor = false,
  redMutatesNonTarget = false,
  verificationMutatesNonTarget = false,
} = {}) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'materialized-task-unit-'));
  t.after(() => rm(root, { force: true, recursive: true }));
  const { initProject } = await import('../../lib/manifest.mjs');
  await initProject(root, RUNTIME_PROJECT_ID);
  await mkdir(path.join(root, 'src'), { recursive: true });
  await writeFile(
    path.join(root, 'src', 'alpha.mjs'),
    'export const alpha = "missing";\n',
  );
  if (disjoint) {
    await writeFile(
      path.join(root, 'src', 'beta.mjs'),
      'export const beta = "missing";\n',
    );
    if (withTransitiveSuccessor) {
      await writeFile(
        path.join(root, 'src', 'gamma.mjs'),
        'export const gamma = "missing";\n',
      );
    }
  }
  await mkdir(path.join(root, 'tests'), { recursive: true });
  const redEnvelope = `AI_SDLC_RED_OBSERVATION ${JSON.stringify({
    expected_exit_code: 1,
    assertion_id: `${RUNTIME_IDS.test}#TCS-000001::red`,
    operator: 'strict-not-equal',
    expected_value: 'ready',
    observed_value: 'missing',
  })}\n`;
  await writeFile(path.join(root, 'tests', 'alpha.test.mjs'), `
import { readFileSync, writeFileSync } from 'node:fs';
const source = readFileSync(new URL('../src/alpha.mjs', import.meta.url), 'utf8');
if (!source.includes('"ready"')) {
  ${redMutatesNonTarget
    ? "writeFileSync(new URL('../src/beta.mjs', import.meta.url), 'RED changed beta\\n');"
    : ''}
  process.stdout.write(${JSON.stringify(redEnvelope)});
  process.exit(1);
}
${verificationMutatesNonTarget
    ? "writeFileSync(new URL('../src/beta.mjs', import.meta.url), 'verification changed beta\\n');"
    : ''}
process.stdout.write('alpha delivery pass\\n');
`.trimStart());
  if (disjoint) {
    const betaRedEnvelope = `AI_SDLC_RED_OBSERVATION ${JSON.stringify({
      expected_exit_code: 1,
      assertion_id: `${RUNTIME_IDS.test}#TCS-000002::red`,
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
    if (withTransitiveSuccessor) {
      const gammaRedEnvelope = `AI_SDLC_RED_OBSERVATION ${JSON.stringify({
        expected_exit_code: 1,
        assertion_id: `${RUNTIME_IDS.test}#TCS-000003::red`,
        operator: 'strict-not-equal',
        expected_value: 'ready',
        observed_value: 'missing',
      })}\n`;
      await writeFile(path.join(root, 'tests', 'gamma.test.mjs'), `
import { readFileSync } from 'node:fs';
const source = readFileSync(new URL('../src/gamma.mjs', import.meta.url), 'utf8');
if (!source.includes('"ready"')) {
  process.stdout.write(${JSON.stringify(gammaRedEnvelope)});
  process.exit(1);
}
process.stdout.write('gamma delivery pass\\n');
`.trimStart());
    }
  }
  await writeAndRegister(root, 'project-profile', RUNTIME_IDS.profile, {});
  await writeAndRegister(root, 'requirements', RUNTIME_IDS.requirement, {
    depends_on: [RUNTIME_IDS.profile],
  });
  await approveRegisteredArtifact(
    root,
    RUNTIME_IDS.requirement,
    'runtime-fixture',
    'Approve exact Requirement bytes for runtime fixture',
  );
  await writeAndRegister(root, 'architecture', RUNTIME_IDS.architecture, {
    depends_on: [RUNTIME_IDS.profile, RUNTIME_IDS.requirement],
    satisfies: [RUNTIME_IDS.requirement],
  });
  await approveRegisteredArtifact(
    root,
    RUNTIME_IDS.architecture,
    'runtime-fixture',
    'Approve exact Architecture bytes for runtime fixture',
  );
  await writeAndRegister(root, 'high-level-design', RUNTIME_IDS.hld, {
    depends_on: [
      RUNTIME_IDS.profile,
      RUNTIME_IDS.requirement,
      RUNTIME_IDS.architecture,
    ],
    satisfies: [RUNTIME_IDS.requirement],
  });
  await writeAndRegister(root, 'detailed-design', RUNTIME_IDS.dld, {
    depends_on: [
      RUNTIME_IDS.profile,
      RUNTIME_IDS.requirement,
      RUNTIME_IDS.architecture,
      RUNTIME_IDS.hld,
    ],
    satisfies: [RUNTIME_IDS.requirement],
  }, configureMachine('detailed-design', RUNTIME_IDS.dld, {
    disjoint,
    withTransitiveSuccessor,
  }));
  await writeAndRegister(root, 'test-spec', RUNTIME_IDS.test, {
    depends_on: [
      RUNTIME_IDS.profile,
      RUNTIME_IDS.requirement,
      RUNTIME_IDS.architecture,
      RUNTIME_IDS.hld,
      RUNTIME_IDS.dld,
    ],
    satisfies: [RUNTIME_IDS.requirement],
  }, configureMachine('test-spec', RUNTIME_IDS.test, {
    disjoint,
    withTransitiveSuccessor,
  }));
  const context = await createStableAuthoringContext({
    root,
    expectedSkill: 'planning-ai-execution',
  });
  const plan = makePlan(context, {
    withPredecessor,
    disjoint,
    withTransitiveSuccessor,
  });
  await writeAndRegister(
    root,
    'execution-plan',
    RUNTIME_IDS.plan,
    {
      depends_on: plan.upstream_artifacts.map(
        ({ artifact_id: artifactId }) => artifactId,
      ),
      satisfies: [RUNTIME_IDS.requirement],
    },
    plan,
    { declaredStatus: 'ready', effectiveStatus: 'ready' },
  );
  await materializePlan(root, RUNTIME_IDS.plan);
  return { plan, root };
}
