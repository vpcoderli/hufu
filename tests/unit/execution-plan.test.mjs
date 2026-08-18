import assert from 'node:assert/strict';
import test from 'node:test';

import {
  projectRegisteredArtifact,
} from '../../lib/artifact-catalog.mjs';
import {
  parseExecutionPlanArtifact,
} from '../../lib/execution-plan.mjs';
import {
  issueExecutableAuthority,
} from '../../lib/executable-authority.mjs';
import {
  machineFixture,
  registeredFixture,
} from '../helpers/artifact-catalog-fixtures.mjs';

const PROJECT_ID = 'catalog-project';
const PLAN_ID = 'PLAN-SYS-001';
const TASK_ID = 'TSK-000001';
const TASK_ARTIFACT_ID = 'TASK-SYS-001';
const REQUIREMENT_ID = 'REQ-ORD-001';
const DLD_ID = 'DLD-SYS-001';
const TEST_ID = 'TEST-SYS-001';
const PROFILE_ID = 'PROF-SYS-001';
const ARCHITECTURE_ID = 'ARCH-ARC-001';
const HASH_PATTERN = /^sha256:[a-f0-9]{64}$/;
const DESIGN_RECORD_IDS = Object.freeze([
  'LAY-000001', 'FIL-000001', 'SYM-000001', 'SIG-000001',
  'BEH-000001', 'STA-000001', 'ERR-000001', 'TXN-000001',
  'DEP-000001', 'SEC-000001', 'OBS-000001', 'MIG-000001',
  'CON-000001',
]);

const EXECUTABLE_AUTHORITY = await issueExecutableAuthority({
  entries: [{ source_id: 'SRC-000001', executable: process.execPath }],
});

const qualified = (artifact_id, record_id) => ({ artifact_id, record_id });
const command = () => ({
  executable: process.execPath,
  arguments: ['--test', 'tests/alpha.test.mjs'],
  working_directory: 'tests',
  executable_source_id: 'SRC-000001',
});

function configureUpstreamMachine(artifactType) {
  const machine = machineFixture(artifactType);
  if (artifactType === 'architecture') machine.blocking_unknowns = [];
  if (artifactType === 'high-level-design') machine.blocking_unknowns = [];
  if (artifactType === 'detailed-design') {
    machine.blocking_unknowns = [];
    machine.files[0].path = 'src/alpha.mjs';
    machine.files[0].change_kind = 'modify';
    machine.files[0].symbol_ids = ['SYM-000001'];
    machine.symbols[0].file_id = 'FIL-000001';
    machine.symbols[0].qualified_name = 'Alpha.run';
    machine.symbols[0].change_kind = 'modify';
    machine.symbols[0].behavior_ids = ['BEH-000001'];
    machine.behaviors[0].symbol_id = 'SYM-000001';
  }
  if (artifactType === 'test-spec') {
    machine.blocking_unknowns = [];
    machine.cases[0].command = command();
    machine.cases[0].behavior_refs = [qualified(DLD_ID, 'BEH-000001')];
  }
  return machine;
}

function makeUpstreams() {
  return [
    ['project-profile', 'ready'],
    ['requirements', 'approved'],
    ['architecture', 'approved'],
    ['high-level-design', 'ready'],
    ['detailed-design', 'ready'],
    ['test-spec', 'ready'],
  ].map(([artifactType, effectiveStatus]) => registeredFixture(artifactType, {
    effectiveStatus,
    machine: configureUpstreamMachine(artifactType),
  }));
}

function upstreamEntry(fixture) {
  return {
    artifact_id: fixture.node.artifact_id,
    artifact_type: fixture.node.artifact_type,
    status: fixture.node.status,
    content_hash: fixture.node.content_hash,
  };
}

function makeMachine(upstreams) {
  const upstreamsById = new Map(upstreams.map((fixture) => [
    fixture.node.artifact_id,
    fixture,
  ]));
  const contentHash = (artifactId) => upstreamsById.get(artifactId).node.content_hash;
  const requirementRef = qualified(REQUIREMENT_ID, REQUIREMENT_ID);
  const designRefs = DESIGN_RECORD_IDS.map((recordId) => qualified(DLD_ID, recordId));
  const testRef = qualified(TEST_ID, 'TCS-000001');
  const assertionId = `${TEST_ID}#TCS-000001::red`;
  const evidenceSources = [
    {
      source_id: 'SRC-000001',
      kind: 'artifact',
      artifact_id: PROFILE_ID,
      locator: { kind: 'executable', value: process.execPath },
      content_hash: contentHash(PROFILE_ID),
    },
    {
      source_id: 'SRC-000002',
      kind: 'artifact',
      artifact_id: DLD_ID,
      locator: { kind: 'record', value: 'BEH-000001' },
      content_hash: contentHash(DLD_ID),
    },
    {
      source_id: 'SRC-000003',
      kind: 'artifact',
      artifact_id: DLD_ID,
      locator: { kind: 'field', value: '/files/0/path' },
      content_hash: contentHash(DLD_ID),
    },
    {
      source_id: 'SRC-000004',
      kind: 'artifact',
      artifact_id: REQUIREMENT_ID,
      locator: { kind: 'approval', value: REQUIREMENT_ID },
      content_hash: contentHash(REQUIREMENT_ID),
    },
  ];
  const referencedIds = new Set([PROFILE_ID, REQUIREMENT_ID, DLD_ID, TEST_ID]);
  const task = {
    artifact_id: TASK_ARTIFACT_ID,
    task_id: TASK_ID,
    title: 'Implement Alpha.run from registered design and Test case',
    dependency_ids: [],
    upstream_bindings: upstreams
      .map(upstreamEntry)
      .filter(({ artifact_id }) => referencedIds.has(artifact_id))
      .map(({ artifact_id, content_hash }) => ({ artifact_id, content_hash })),
    preconditions: ['Every bound registered artifact remains current.'],
    authorized_writes: [{
      path: 'src/alpha.mjs',
      symbols: ['Alpha.run'],
      operation: 'modify',
      file_ref: qualified(DLD_ID, 'FIL-000001'),
      symbol_refs: [qualified(DLD_ID, 'SYM-000001')],
    }],
    red: {
      command: command(),
      assertion_ref: testRef,
      assertion_id: assertionId,
      expected_failing_observation: {
        expected_exit_code: 1,
        assertion_id: assertionId,
        operator: 'strict-not-equal',
        expected_value: 'ready',
        observed_value: 'missing',
      },
    },
    green: { minimal_action: 'Implement only Alpha.run.' },
    verifications: [{
      command: command(),
      expected_observation: 'Exit 0 with the Test case passing.',
    }],
    resource_claims: [{ resource: 'path:src/alpha.mjs', lock: 'exclusive' }],
    rollback: {
      trigger: 'Verification fails.',
      actions: ['Restore the prior registered bytes.'],
      command: command(),
      expected_observation: 'The baseline RED observation is restored.',
    },
    completion_evidence: [{
      claim: 'The projected Test case passes.',
      command: command(),
      expected_observation: 'Captured exit 0 and assertion identity.',
    }],
    source_refs: evidenceSources.map(({ source_id }) => source_id),
    requirement_refs: [requirementRef],
    design_refs: designRefs,
    test_refs: [testRef],
  };
  return {
    schema_version: '1.0',
    artifact_type: 'execution-plan',
    execution_plan_id: PLAN_ID,
    upstream_artifacts: upstreams.map(upstreamEntry),
    id_ledger: {
      high_water_marks: { PLAN: 1, SRC: 4, TSK: 1, UNK: 0 },
      retired_ids: [],
    },
    evidence_sources: evidenceSources,
    tasks: [task],
    coverage: {
      requirements: [{ upstream_ref: requirementRef, task_ids: [TASK_ID] }],
      designs: designRefs.map((upstream_ref) => ({
        upstream_ref,
        task_ids: [TASK_ID],
      })),
      tests: [{ upstream_ref: testRef, task_ids: [TASK_ID] }],
    },
    blocking_unknowns: [],
  };
}

function makeManifest(upstreams, plan) {
  const artifacts = Object.fromEntries([
    ...upstreams,
    plan,
  ].map(({ node }) => [node.artifact_id, structuredClone(node)]));
  return {
    schema_version: '1.0',
    project_id: PROJECT_ID,
    workflow_state: 'DISCOVERY',
    artifacts,
    edges: [],
    approvals: upstreams
      .filter(({ node }) => ['requirements', 'architecture'].includes(
        node.artifact_type,
      ))
      .map(({ node }) => ({
        artifact_id: node.artifact_id,
        approved_by: 'unit-owner',
        reason: `Approve ${node.artifact_id} for Plan parsing`,
        content_hash: node.content_hash,
      })),
    invalidations: [],
    execution_state: {
      active_tasks: [],
      completed_tasks: [],
    },
  };
}

function refreshRuntimeRequest(fixture) {
  fixture.manifest = makeManifest(fixture.upstreams, fixture.plan);
  fixture.request = {
    sourceBytes: fixture.plan.bytes,
    manifestNodeSnapshot: fixture.plan.node,
    manifestSnapshot: fixture.manifest,
    registeredUpstreams: fixture.upstreams.map(({ bytes, node }) => ({
      sourceBytes: bytes,
      manifestNodeSnapshot: node,
    })),
    executableAuthority: EXECUTABLE_AUTHORITY,
  };
}

function makeRuntimeFixture({ blocked = false } = {}) {
  const upstreams = makeUpstreams();
  const machine = makeMachine(upstreams);
  if (blocked) {
    machine.id_ledger.high_water_marks.UNK = 1;
    machine.blocking_unknowns = [{
      unknown_id: 'UNK-000001',
      question: 'Which evidence closes this blocker?',
      evidence_needed: 'A registered repository observation.',
      affected_task_ids: [TASK_ID],
      resolution_owner: qualified(ARCHITECTURE_ID, 'ACT-000001'),
      source_refs: ['SRC-000004'],
      requirement_refs: [qualified(REQUIREMENT_ID, REQUIREMENT_ID)],
    }];
  }
  const status = blocked ? 'blocked' : 'ready';
  const plan = registeredFixture('execution-plan', {
    machine,
    declaredStatus: status,
    effectiveStatus: status,
    relations: {
      depends_on: upstreams.map(({ node }) => node.artifact_id),
      satisfies: [REQUIREMENT_ID],
    },
  });
  const fixture = { machine, plan, upstreams };
  refreshRuntimeRequest(fixture);
  return fixture;
}

function parseFixture(fixture) {
  return parseExecutionPlanArtifact(fixture.request);
}

function rebuildPlan(fixture, options = {}) {
  const blocked = options.blocked ?? fixture.machine.blocking_unknowns.length > 0;
  const status = blocked ? 'blocked' : 'ready';
  fixture.plan = registeredFixture('execution-plan', {
    machine: fixture.machine,
    declaredStatus: status,
    effectiveStatus: status,
    relations: {
      depends_on: fixture.upstreams.map(({ node }) => node.artifact_id),
      satisfies: [REQUIREMENT_ID],
      ...options.relations,
    },
  });
  refreshRuntimeRequest(fixture);
  return fixture;
}

function addDependentTask(machine) {
  const second = structuredClone(machine.tasks[0]);
  second.artifact_id = 'TASK-SYS-002';
  second.task_id = 'TSK-000002';
  second.title = 'Verify after the first Task';
  second.dependency_ids = [TASK_ID];
  machine.tasks.push(second);
  machine.id_ledger.high_water_marks.TSK = 2;
  for (const domain of Object.values(machine.coverage)) {
    for (const entry of domain) entry.task_ids.push(second.task_id);
  }
  return second;
}

test('exports a strict registered-Plan parser and deep-freezes the complete model', () => {
  const fixture = makeRuntimeFixture();
  const result = parseFixture(fixture);

  assert.deepEqual(Object.keys(result), [
    'artifact_id', 'artifact_content_hash', 'declared_status',
    'effective_status', 'machine',
  ]);
  assert.equal(result.artifact_id, PLAN_ID);
  assert.match(result.artifact_content_hash, HASH_PATTERN);
  assert.equal(result.declared_status, 'ready');
  assert.equal(result.effective_status, 'ready');
  assert.deepEqual(result.machine, fixture.machine);
  assert.equal(result.machine.tasks[0].artifact_id, TASK_ARTIFACT_ID);
  assert.ok(Object.isFrozen(result));
  assert.ok(Object.isFrozen(result.machine.tasks[0].red.command.arguments));
  assert.throws(() => {
    result.machine.tasks[0].title = 'mutated';
  }, TypeError);

  const projected = projectRegisteredArtifact({
    sourceBytes: fixture.plan.bytes,
    manifestNodeSnapshot: fixture.plan.node,
    manifestProjectId: PROJECT_ID,
  });
  assert.equal(
    projected.projection.records[TASK_ID].value.artifact_id,
    TASK_ARTIFACT_ID,
  );
});

test('strictly parses exactly one exact Machine Execution Plan block', () => {
  const duplicateKey = makeRuntimeFixture();
  const machineJson = JSON.stringify(duplicateKey.machine, null, 2)
    .replace('{\n  "schema_version"', '{\n  "schema_version": "1.0",\n  "schema_version"');
  duplicateKey.plan = registeredFixture('execution-plan', {
    machine: duplicateKey.machine,
    machineJson,
    declaredStatus: 'ready',
    effectiveStatus: 'ready',
    relations: {
      depends_on: duplicateKey.upstreams.map(({ node }) => node.artifact_id),
      satisfies: [REQUIREMENT_ID],
    },
  });
  duplicateKey.request.sourceBytes = duplicateKey.plan.bytes;
  duplicateKey.request.manifestNodeSnapshot = duplicateKey.plan.node;
  assert.throws(() => parseFixture(duplicateKey), /duplicate object key/i);

  const twoBlocks = makeRuntimeFixture();
  const extra = `\n## Machine Execution Plan\n\`\`\`json\n{}\n\`\`\`\n`;
  twoBlocks.plan = registeredFixture('execution-plan', {
    sourceText: `${twoBlocks.plan.text}${extra}`,
    declaredStatus: 'ready',
    effectiveStatus: 'ready',
    relations: {
      depends_on: twoBlocks.upstreams.map(({ node }) => node.artifact_id),
      satisfies: [REQUIREMENT_ID],
    },
  });
  twoBlocks.request.sourceBytes = twoBlocks.plan.bytes;
  twoBlocks.request.manifestNodeSnapshot = twoBlocks.plan.node;
  assert.throws(() => parseFixture(twoBlocks), /one exact|heading/i);
});

test('rejects request and materialization-critical nested shape confusion', async (t) => {
  const extraRequest = makeRuntimeFixture();
  assert.throws(
    () => parseExecutionPlanArtifact({ ...extraRequest.request, extra: true }),
    /request|closed shape/i,
  );
  for (const requiredField of ['manifestSnapshot', 'executableAuthority']) {
    const missingRequest = makeRuntimeFixture().request;
    delete missingRequest[requiredField];
    assert.throws(
      () => parseExecutionPlanArtifact(missingRequest),
      /request|closed shape/i,
      requiredField,
    );
  }

  const cases = [
    ['upstream', (m) => { m.upstream_artifacts[0].extra = true; }],
    ['ledger', (m) => { m.id_ledger.extra = true; }],
    ['high-water', (m) => { m.id_ledger.high_water_marks.BAD = 1; }],
    ['evidence', (m) => { m.evidence_sources[0].extra = true; }],
    ['locator', (m) => { m.evidence_sources[0].locator.extra = true; }],
    ['Task', (m) => { m.tasks[0].extra = true; }],
    ['binding', (m) => { m.tasks[0].upstream_bindings[0].extra = true; }],
    ['write', (m) => { m.tasks[0].authorized_writes[0].extra = true; }],
    ['command', (m) => { m.tasks[0].red.command.extra = true; }],
    ['RED observation', (m) => { m.tasks[0].red.expected_failing_observation.extra = true; }],
    ['GREEN', (m) => { m.tasks[0].green.extra = true; }],
    ['verification', (m) => { m.tasks[0].verifications[0].extra = true; }],
    ['resource claim', (m) => { m.tasks[0].resource_claims[0].extra = true; }],
    ['rollback', (m) => { m.tasks[0].rollback.extra = true; }],
    ['completion evidence', (m) => { m.tasks[0].completion_evidence[0].extra = true; }],
    ['coverage entry', (m) => { m.coverage.requirements[0].extra = true; }],
  ];
  for (const [label, mutate] of cases) {
    await t.test(label, () => {
      const fixture = makeRuntimeFixture();
      mutate(fixture.machine);
      rebuildPlan(fixture);
      assert.throws(() => parseFixture(fixture), /shape|keys|closed/i);
    });
  }

  await t.test('blocker', () => {
    const fixture = makeRuntimeFixture({ blocked: true });
    fixture.machine.blocking_unknowns[0].extra = true;
    rebuildPlan(fixture, { blocked: true });
    assert.throws(() => parseFixture(fixture), /shape|keys|closed/i);
  });
});

test('requires globally stable unique Task artifact IDs paired one-to-one with local IDs', () => {
  for (const invalidId of [undefined, 'TASK-sys-001', 'TASK-SYS-01', 'TSK-000001']) {
    const fixture = makeRuntimeFixture();
    if (invalidId === undefined) delete fixture.machine.tasks[0].artifact_id;
    else fixture.machine.tasks[0].artifact_id = invalidId;
    rebuildPlan(fixture);
    assert.throws(() => parseFixture(fixture), /artifact_id|Task|shape|identity/i);
  }

  const duplicateGlobal = makeRuntimeFixture();
  const globalSecond = addDependentTask(duplicateGlobal.machine);
  globalSecond.artifact_id = TASK_ARTIFACT_ID;
  rebuildPlan(duplicateGlobal);
  assert.throws(() => parseFixture(duplicateGlobal), /artifact_id|one-to-one|duplicate/i);

  const duplicateLocal = makeRuntimeFixture();
  const localSecond = addDependentTask(duplicateLocal.machine);
  localSecond.task_id = TASK_ID;
  localSecond.dependency_ids = [];
  rebuildPlan(duplicateLocal);
  assert.throws(() => parseFixture(duplicateLocal), /task_id|one-to-one|duplicate/i);
});

test('validates root constants, complete IDs, ledger high-water marks, and frontmatter relations', () => {
  const constant = makeRuntimeFixture();
  constant.machine.schema_version = '2.0';
  rebuildPlan(constant);
  assert.throws(() => parseFixture(constant), /schema version|schema_version/i);

  const highWater = makeRuntimeFixture();
  highWater.machine.id_ledger.high_water_marks.SRC = 3;
  rebuildPlan(highWater);
  assert.throws(() => parseFixture(highWater), /high-water|SRC/i);

  const retired = makeRuntimeFixture();
  retired.machine.id_ledger.retired_ids = [TASK_ID];
  rebuildPlan(retired);
  assert.throws(() => parseFixture(retired), /retired|active/i);

  const relations = makeRuntimeFixture();
  rebuildPlan(relations, { relations: { depends_on: [PROFILE_ID] } });
  assert.throws(() => parseFixture(relations), /depends_on|upstream/i);
});

test('requires the exact ordered registered upstream ID, type, status, and full-Markdown hash set', () => {
  const mutations = [
    (m) => { m.upstream_artifacts[0].artifact_type = 'requirements'; },
    (m) => { m.upstream_artifacts[1].status = 'ready'; },
    (m) => { m.upstream_artifacts[2].content_hash = `sha256:${'f'.repeat(64)}`; },
    (m) => { m.upstream_artifacts.reverse(); },
    (m) => { m.upstream_artifacts.pop(); },
  ];
  for (const mutate of mutations) {
    const fixture = makeRuntimeFixture();
    mutate(fixture.machine);
    rebuildPlan(fixture);
    assert.throws(() => parseFixture(fixture), /upstream|registered|hash|status|type/i);
  }

  const duplicateAuthority = makeRuntimeFixture();
  duplicateAuthority.request.registeredUpstreams.push(
    duplicateAuthority.request.registeredUpstreams[0],
  );
  assert.throws(
    () => parseFixture(duplicateAuthority),
    /upstream|duplicate|authority/i,
  );

  const reorderedAuthority = makeRuntimeFixture();
  reorderedAuthority.request.registeredUpstreams.reverse();
  assert.throws(
    () => parseFixture(reorderedAuthority),
    /upstream|order|phase|Manifest node/i,
  );

  const accessorAuthority = makeRuntimeFixture();
  let accesses = 0;
  const original = accessorAuthority.request.registeredUpstreams[0];
  accessorAuthority.request.registeredUpstreams[0] = {
    sourceBytes: original.sourceBytes,
    get manifestNodeSnapshot() {
      accesses += 1;
      return original.manifestNodeSnapshot;
    },
  };
  assert.throws(
    () => parseFixture(accessorAuthority),
    /data property|closed shape|registered upstream/i,
  );
  assert.equal(accesses, 0);
});

test('rejects synchronized Plan upstream shrink instead of trusting candidate depends_on', () => {
  const fixture = makeRuntimeFixture();
  const reducedUpstreams = fixture.upstreams.filter(({ node }) => (
    ![ARCHITECTURE_ID, 'HLD-CMP-001'].includes(node.artifact_id)
  ));
  fixture.machine.upstream_artifacts = reducedUpstreams.map(upstreamEntry);
  rebuildPlan(fixture, {
    relations: {
      depends_on: reducedUpstreams.map(({ node }) => node.artifact_id),
    },
  });
  fixture.request.registeredUpstreams = reducedUpstreams.map(({ bytes, node }) => ({
    sourceBytes: bytes,
    manifestNodeSnapshot: node,
  }));

  assert.throws(
    () => parseFixture(fixture),
    /phase|policy|manifest|upstream|authority/i,
  );
});

test('rejects approval Evidence when approved status has no exact Manifest ledger authority', () => {
  const fixture = makeRuntimeFixture();
  fixture.manifest.approvals = [];

  assert.throws(
    () => parseFixture(fixture),
    /approval|ledger|manifest|authority/i,
  );
});

test('requires exact current approval for every phase-selected approval gate without relying on Plan Evidence', () => {
  const fixture = makeRuntimeFixture();
  assert.equal(
    fixture.machine.evidence_sources.some(
      ({ artifact_id, locator }) => (
        artifact_id === ARCHITECTURE_ID
        && locator.kind === 'approval'
      ),
    ),
    false,
  );
  fixture.manifest.approvals = fixture.manifest.approvals.filter(
    ({ artifact_id }) => artifact_id !== ARCHITECTURE_ID,
  );

  assert.throws(
    () => parseFixture(fixture),
    /architecture|approval|ledger|manifest|authority/i,
  );
});

test('rejects synchronized stale upstream state and non-identical Manifest node snapshots', () => {
  const stale = makeRuntimeFixture();
  const dld = stale.upstreams.find(({ node }) => node.artifact_id === DLD_ID);
  dld.node.status = 'stale';
  stale.machine.upstream_artifacts
    .find(({ artifact_id }) => artifact_id === DLD_ID).status = 'stale';
  rebuildPlan(stale);
  assert.throws(
    () => parseFixture(stale),
    /detailed-design|effective status|phase|upstream/i,
  );

  const mismatchedNode = makeRuntimeFixture();
  mismatchedNode.request.registeredUpstreams[0].manifestNodeSnapshot = {
    ...mismatchedNode.request.registeredUpstreams[0].manifestNodeSnapshot,
    status: 'stale',
  };
  assert.throws(
    () => parseFixture(mismatchedNode),
    /exact Manifest node|upstream|snapshot/i,
  );
});

test('rejects a forged executable receipt with identical public fields', () => {
  const fixture = makeRuntimeFixture();
  fixture.request.executableAuthority = structuredClone(EXECUTABLE_AUTHORITY);

  assert.throws(
    () => parseFixture(fixture),
    /authentic|executable authority|receipt/i,
  );
});

test('rejects a synchronized self-declared nonexistent executable', () => {
  const fixture = makeRuntimeFixture();
  const nonexistent = '/tmp/ai-sdlc-self-declared-runtime-does-not-exist';
  fixture.machine.evidence_sources[0].locator.value = nonexistent;
  for (const commandHolder of [
    fixture.machine.tasks[0].red,
    ...fixture.machine.tasks[0].verifications,
    fixture.machine.tasks[0].rollback,
    ...fixture.machine.tasks[0].completion_evidence,
  ]) commandHolder.command.executable = nonexistent;

  const testIndex = fixture.upstreams.findIndex(
    ({ node }) => node.artifact_id === TEST_ID,
  );
  const testMachine = configureUpstreamMachine('test-spec');
  testMachine.cases[0].command.executable = nonexistent;
  fixture.upstreams[testIndex] = registeredFixture('test-spec', {
    effectiveStatus: 'ready',
    machine: testMachine,
  });
  fixture.request.registeredUpstreams = fixture.upstreams.map(({ bytes, node }) => ({
    sourceBytes: bytes,
    manifestNodeSnapshot: node,
  }));
  fixture.machine.upstream_artifacts = fixture.upstreams.map(upstreamEntry);
  fixture.machine.tasks[0].upstream_bindings
    .find(({ artifact_id }) => artifact_id === TEST_ID).content_hash = (
      fixture.upstreams[testIndex].node.content_hash
    );
  rebuildPlan(fixture);

  assert.throws(
    () => parseFixture(fixture),
    /executable|authority|observe|receipt/i,
  );
});

test('resolves Evidence and qualified Requirement/DLD/Test refs by projected semantic kind', () => {
  const evidence = makeRuntimeFixture();
  evidence.machine.evidence_sources[1].locator.value = 'BEH-999999';
  rebuildPlan(evidence);
  assert.throws(() => parseFixture(evidence), /locator|resolve|record/i);

  const requirement = makeRuntimeFixture();
  requirement.machine.tasks[0].requirement_refs[0].record_id = 'REQ-ALT-001';
  rebuildPlan(requirement);
  assert.throws(() => parseFixture(requirement), /Requirement|record_id|resolve/i);

  const design = makeRuntimeFixture();
  design.machine.tasks[0].design_refs[0] = qualified(DLD_ID, 'UNK-000001');
  rebuildPlan(design);
  assert.throws(() => parseFixture(design), /design|semantic|kind|prefix/i);

  const testRef = makeRuntimeFixture();
  testRef.machine.tasks[0].test_refs[0] = qualified(TEST_ID, 'FIX-000001');
  rebuildPlan(testRef);
  assert.throws(() => parseFixture(testRef), /test|semantic|kind|prefix/i);
});

test('requires exact ordered Task bindings and safe, projected write authorization', () => {
  const binding = makeRuntimeFixture();
  binding.machine.tasks[0].upstream_bindings.pop();
  rebuildPlan(binding);
  assert.throws(() => parseFixture(binding), /binding|referenced|upstream/i);

  for (const unsafe of [
    '../src/alpha.mjs', '/src/alpha.mjs', 'src\\alpha.mjs',
    'src//alpha.mjs', 'src/alpha.mjs/', 'C:alpha.mjs',
    'src/alpha.mjs:stream', 'src\u2215alpha.mjs',
  ]) {
    const fixture = makeRuntimeFixture();
    fixture.machine.tasks[0].authorized_writes[0].path = unsafe;
    rebuildPlan(fixture);
    assert.throws(() => parseFixture(fixture), /path|POSIX|separator|relative|normalized|colon/i);
  }

  const symbol = makeRuntimeFixture();
  symbol.machine.tasks[0].authorized_writes[0].symbols[0] = 'Alpha.other';
  rebuildPlan(symbol);
  assert.throws(() => parseFixture(symbol), /Symbol|qualified_name|name/i);
});

test('rejects duplicate entries in materialization-critical object collections', () => {
  for (const field of ['authorized_writes', 'verifications', 'completion_evidence']) {
    const fixture = makeRuntimeFixture();
    fixture.machine.tasks[0][field].push(
      structuredClone(fixture.machine.tasks[0][field][0]),
    );
    rebuildPlan(fixture);
    assert.throws(() => parseFixture(fixture), /unique|duplicate/i, field);
  }
});

test('requires one canonical authorized Write per Task path', () => {
  const fixture = makeRuntimeFixture();
  const duplicatePath = structuredClone(
    fixture.machine.tasks[0].authorized_writes[0],
  );
  duplicatePath.symbols = ['Alpha.other'];
  fixture.machine.tasks[0].authorized_writes.push(duplicatePath);
  rebuildPlan(fixture);
  assert.throws(
    () => parseFixture(fixture),
    /authorized Write path must be unique/i,
  );
});

test('validates closed RED observation against the resolved Test case and executable Evidence', () => {
  const commandMismatch = makeRuntimeFixture();
  commandMismatch.machine.tasks[0].red.command.arguments.push('--changed');
  rebuildPlan(commandMismatch);
  assert.throws(() => parseFixture(commandMismatch), /RED command|Test case|command/i);

  const assertion = makeRuntimeFixture();
  assertion.machine.tasks[0].red.assertion_id = 'wrong';
  rebuildPlan(assertion);
  assert.throws(() => parseFixture(assertion), /assertion/i);

  const observation = makeRuntimeFixture();
  observation.machine.tasks[0].red.expected_failing_observation.expected_exit_code = 0;
  rebuildPlan(observation);
  assert.throws(() => parseFixture(observation), /RED|nonzero|exit/i);

  const executable = makeRuntimeFixture();
  executable.machine.tasks[0].red.command.executable = '/bin/false';
  const testFixture = executable.upstreams.find(({ node }) => node.artifact_id === TEST_ID);
  const testMachine = configureUpstreamMachine('test-spec');
  testMachine.cases[0].command.executable = '/bin/false';
  const replacement = registeredFixture('test-spec', {
    effectiveStatus: 'ready',
    machine: testMachine,
  });
  Object.assign(testFixture, replacement);
  executable.request.registeredUpstreams = executable.upstreams.map(({ bytes, node }) => ({
    sourceBytes: bytes,
    manifestNodeSnapshot: node,
  }));
  executable.machine.upstream_artifacts = executable.upstreams.map(upstreamEntry);
  executable.machine.tasks[0].upstream_bindings
    .find(({ artifact_id }) => artifact_id === TEST_ID).content_hash = replacement.node.content_hash;
  rebuildPlan(executable);
  assert.throws(() => parseFixture(executable), /executable|Evidence|authority|locator/i);
});

test('requires one exact verification replay for every Task Test case reference', () => {
  const fixture = makeRuntimeFixture();
  const testIndex = fixture.upstreams.findIndex(
    ({ node }) => node.artifact_id === TEST_ID,
  );
  const testMachine = configureUpstreamMachine('test-spec');
  const secondCase = structuredClone(testMachine.cases[0]);
  secondCase.case_id = 'TCS-000002';
  secondCase.command.arguments = ['--test', 'tests/beta.test.mjs'];
  secondCase.red_observation.assertion_id = `${TEST_ID}#TCS-000002::red`;
  secondCase.setup[0].step_id = 'STP-000003';
  secondCase.teardown[0].step_id = 'STP-000004';
  testMachine.cases.push(secondCase);
  testMachine.id_ledger.high_water_marks.TCS = 2;
  testMachine.id_ledger.high_water_marks.STP = 4;
  fixture.upstreams[testIndex] = registeredFixture('test-spec', {
    effectiveStatus: 'ready',
    machine: testMachine,
  });
  const secondRef = qualified(TEST_ID, 'TCS-000002');
  fixture.machine.tasks[0].test_refs.push(secondRef);
  fixture.machine.coverage.tests.push({
    upstream_ref: secondRef,
    task_ids: [TASK_ID],
  });
  fixture.machine.upstream_artifacts = fixture.upstreams.map(upstreamEntry);
  fixture.machine.tasks[0].upstream_bindings
    .find(({ artifact_id }) => artifact_id === TEST_ID).content_hash = (
      fixture.upstreams[testIndex].node.content_hash
    );
  rebuildPlan(fixture);

  assert.throws(
    () => parseFixture(fixture),
    /every Task Test case|verification.*Test case|replay.*Test/i,
  );
});

test('one verification covers multiple referenced Test cases with the same exact command', () => {
  const fixture = makeRuntimeFixture();
  const testIndex = fixture.upstreams.findIndex(
    ({ node }) => node.artifact_id === TEST_ID,
  );
  const testMachine = configureUpstreamMachine('test-spec');
  const secondCase = structuredClone(testMachine.cases[0]);
  secondCase.case_id = 'TCS-000002';
  secondCase.red_observation.assertion_id = `${TEST_ID}#TCS-000002::red`;
  secondCase.setup[0].step_id = 'STP-000003';
  secondCase.teardown[0].step_id = 'STP-000004';
  testMachine.cases.push(secondCase);
  testMachine.id_ledger.high_water_marks.TCS = 2;
  testMachine.id_ledger.high_water_marks.STP = 4;
  fixture.upstreams[testIndex] = registeredFixture('test-spec', {
    effectiveStatus: 'ready',
    machine: testMachine,
  });
  const secondRef = qualified(TEST_ID, 'TCS-000002');
  fixture.machine.tasks[0].test_refs.push(secondRef);
  fixture.machine.coverage.tests.push({
    upstream_ref: secondRef,
    task_ids: [TASK_ID],
  });
  fixture.machine.upstream_artifacts = fixture.upstreams.map(upstreamEntry);
  fixture.machine.tasks[0].upstream_bindings
    .find(({ artifact_id }) => artifact_id === TEST_ID).content_hash = (
      fixture.upstreams[testIndex].node.content_hash
    );
  rebuildPlan(fixture);

  assert.doesNotThrow(() => parseFixture(fixture));
});

test('rejects dangling, self, cyclic, and unordered conflicting Task graphs', () => {
  const dangling = makeRuntimeFixture();
  dangling.machine.tasks[0].dependency_ids = ['TSK-999999'];
  rebuildPlan(dangling);
  assert.throws(() => parseFixture(dangling), /dependency|dangling/i);

  const self = makeRuntimeFixture();
  self.machine.tasks[0].dependency_ids = [TASK_ID];
  rebuildPlan(self);
  assert.throws(() => parseFixture(self), /depend|itself|self/i);

  const cycle = makeRuntimeFixture();
  const second = addDependentTask(cycle.machine);
  cycle.machine.tasks[0].dependency_ids = [second.task_id];
  rebuildPlan(cycle);
  assert.throws(() => parseFixture(cycle), /DAG|cyclic|cycle/i);

  const conflict = makeRuntimeFixture();
  const unordered = addDependentTask(conflict.machine);
  unordered.dependency_ids = [];
  rebuildPlan(conflict);
  assert.throws(() => parseFixture(conflict), /disjoint|conflict|write|resource/i);
});

test('rejects cross-Task write and exclusive resource overlap even when the Tasks are ordered', () => {
  for (const conflict of ['write', 'resource']) {
    const fixture = makeRuntimeFixture();
    const second = addDependentTask(fixture.machine);
    if (conflict === 'write') {
      second.resource_claims[0].resource = 'path:src/beta.mjs';
    }
    rebuildPlan(fixture);

    assert.throws(
      () => parseFixture(fixture),
      new RegExp(
        conflict === 'write'
          ? 'all Tasks must have disjoint write paths'
          : 'all Tasks must have disjoint exclusive resources',
        'i',
      ),
    );
  }
});

test('requires bidirectional iff coverage across the complete registered semantic domains', () => {
  const omitted = makeRuntimeFixture();
  omitted.machine.coverage.designs.pop();
  rebuildPlan(omitted);
  assert.throws(() => parseFixture(omitted), /coverage|domain|design/i);

  const synchronizedShrink = makeRuntimeFixture();
  synchronizedShrink.machine.tasks[0].design_refs.pop();
  synchronizedShrink.machine.coverage.designs.pop();
  rebuildPlan(synchronizedShrink);
  assert.throws(() => parseFixture(synchronizedShrink), /coverage|domain|design/i);

  const wrongIff = makeRuntimeFixture();
  wrongIff.machine.coverage.tests[0].task_ids = [];
  rebuildPlan(wrongIff);
  assert.throws(() => parseFixture(wrongIff), /coverage|iff|task/i);
});

test('enforces ready/blocked biconditional and validates blocker references', () => {
  const readyWithBlocker = makeRuntimeFixture({ blocked: true });
  rebuildPlan(readyWithBlocker, { blocked: false });
  assert.throws(() => parseFixture(readyWithBlocker), /status|blocker|blocked/i);

  const blockedWithoutBlocker = makeRuntimeFixture();
  rebuildPlan(blockedWithoutBlocker, { blocked: true });
  assert.throws(() => parseFixture(blockedWithoutBlocker), /status|blocker|ready/i);

  const danglingOwner = makeRuntimeFixture({ blocked: true });
  danglingOwner.machine.blocking_unknowns[0].resolution_owner.record_id = 'ACT-999999';
  rebuildPlan(danglingOwner, { blocked: true });
  assert.throws(() => parseFixture(danglingOwner), /owner|actor|resolve/i);
});

test('rejects atomically without mutating caller-owned bytes or snapshots', () => {
  const fixture = makeRuntimeFixture();
  fixture.machine.coverage.tests = [];
  rebuildPlan(fixture);
  const sourceBefore = new Uint8Array(fixture.request.sourceBytes);
  const nodeBefore = structuredClone(fixture.request.manifestNodeSnapshot);
  const upstreamsBefore = structuredClone(fixture.request.registeredUpstreams.map(
    ({ manifestNodeSnapshot }) => manifestNodeSnapshot,
  ));
  const manifestBefore = structuredClone(fixture.request.manifestSnapshot);
  const authorityBefore = fixture.request.executableAuthority;

  assert.throws(() => parseFixture(fixture), /coverage|domain/i);
  assert.deepEqual(fixture.request.sourceBytes, sourceBefore);
  assert.deepEqual(fixture.request.manifestNodeSnapshot, nodeBefore);
  assert.deepEqual(
    fixture.request.registeredUpstreams.map(({ manifestNodeSnapshot }) => manifestNodeSnapshot),
    upstreamsBefore,
  );
  assert.deepEqual(fixture.request.manifestSnapshot, manifestBefore);
  assert.equal(fixture.request.executableAuthority, authorityBefore);
  assert.equal(Object.isFrozen(authorityBefore), true);
});

/*
 * The post-delivery re-validation both this module's authority checks now run
 * - validateUpstreamAuthority's frozen-snapshot comparison and
 * validatePhaseApprovalAuthority's approval locators - asks
 * planningUpstreamVerificationAuthority which upstream row carries this
 * track's verification authority, where the pre-Task-2 code substituted a
 * literal 'test-spec' and made no call at all. That resolver refuses a graph
 * on two tracks at once, which is a way to fail the literal version did not
 * have. Pinned by exact text so a later refactor of either call site cannot
 * quietly reword it.
 *
 * Asserted at BOTH workflow states on purpose. The pre-existing
 * selectAuthoringUpstreamArtifactIds call at the head of
 * validateUpstreamAuthority resolves the same policy from the same snapshot
 * and runs first, so it - not the DELIVERED-gated sites - is what actually
 * throws here; setting DELIVERED alone would decorate the fixture with a
 * state the outcome does not depend on. What the pair pins is the property
 * that makes the post-delivery sites safe: crossing into DELIVERED, which is
 * the only thing that turns those two call sites on, changes NOTHING about
 * the observable text. All three sites agree because they call one resolver
 * instead of repeating a type literal.
 */
test('a mixed-track manifest refuses Plan re-validation by the same exact text before and after delivery', () => {
  for (const workflowState of ['PLAN_READY', 'DELIVERED']) {
    const fixture = makeRuntimeFixture();
    const design = registeredFixture('increment-design', { projectId: PROJECT_ID });
    fixture.request.manifestSnapshot.artifacts[design.node.artifact_id] = (
      structuredClone(design.node)
    );
    fixture.request.manifestSnapshot.workflow_state = workflowState;

    assert.throws(() => parseFixture(fixture), {
      message: 'Mixed-track upstreams are not selectable',
    }, `mixed-track refusal drifted at ${workflowState}`);
  }
});
