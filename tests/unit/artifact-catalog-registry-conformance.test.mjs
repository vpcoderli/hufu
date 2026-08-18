import assert from 'node:assert/strict';
import test from 'node:test';

import {
  CATALOG_PROJECTOR_REGISTRY,
  projectRegisteredArtifact,
} from '../../lib/artifact-catalog.mjs';
import {
  ARTIFACT_TYPES,
  machineFixture,
  registeredFixture,
} from '../helpers/artifact-catalog-fixtures.mjs';

function row(
  type,
  path,
  mode,
  identity,
  regex,
  kind,
  prefixKinds = null,
) {
  return { type, path, mode, identity, regex, kind, prefixKinds };
}

// Handwritten from the frozen design table. Do not derive this list from the
// production registry: it is the independent oracle for all 72 selector rows.
const EXPECTED_SELECTOR_ROWS = [
  row('requirements', '/requirements', 'array', 'requirement_id', '^REQ-[A-Z]{3}-[0-9]{3}$', 'requirement'),
  row('requirements', '/concept_catalog', 'map', '$key', null, null, {
    ACT: 'actor',
    ENT: 'domain-entity',
    STA: 'state',
    EVT: 'event',
    MET: 'metric',
    VAL: 'value',
    RUL: 'rule',
    RQS: 'request',
    OUT: 'outcome',
    UNK: 'unknown-concept',
    RDX: 'redaction',
  }),
  row('requirements', '/terminology', 'map', '$key', '^TRM-[0-9]{6}$', 'term'),
  row('requirements', '/assumptions', 'map', '$key', '^ASM-[A-Z]{3}-[0-9]{3}$', 'assumption'),
  row('requirements', '/blocking_questions', 'map', '$key', '^BQ-[A-Z]{3}-[0-9]{3}$', 'blocking-question'),
  row('requirements', '/decisions', 'array', 'decision_id', '^DEC-[0-9]{6}$', 'decision'),
  row('requirements', '/requirements/*/quality', 'optional-single', 'quality_id', '^QLT-[0-9]{6}$', 'quality-requirement'),

  row('architecture', '/evidence_sources', 'array', 'source_id', '^SRC-[0-9]{6}$', 'evidence-source'),
  row('architecture', '/decision_brief', 'single', 'decision_id', '^DEC-[0-9]{6}$', 'decision'),
  row('architecture', '/actors', 'array', 'actor_id', '^ACT-[0-9]{6}$', 'actor'),
  row('architecture', '/stores', 'array', 'store_id', '^STR-[0-9]{6}$', 'store'),
  row('architecture', '/trust_zones', 'array', 'trust_zone_id', '^TRZ-[0-9]{6}$', 'trust-zone'),
  row('architecture', '/system_boundaries', 'array', 'boundary_id', '^BND-[0-9]{6}$', 'system-boundary'),
  row('architecture', '/responsibilities', 'array', 'responsibility_id', '^RSP-[0-9]{6}$', 'responsibility'),
  row('architecture', '/interfaces', 'array', 'interface_id', '^IFC-[0-9]{6}$', 'interface-contract'),
  row('architecture', '/data_ownership', 'array', 'data_id', '^DAT-[0-9]{6}$', 'data-ownership'),
  row('architecture', '/runtime_topology', 'array', 'topology_id', '^TOP-[0-9]{6}$', 'runtime-topology'),
  row('architecture', '/runtime_topology/*/nodes', 'array', 'node_id', '^NOD-[0-9]{6}$', 'runtime-node'),
  row('architecture', '/quality_scenarios', 'array', 'quality_id', '^QLT-[0-9]{6}$', 'quality-contract'),
  row('architecture', '/failure_handling', 'array', 'failure_id', '^FLR-[0-9]{6}$', 'failure-handling'),
  row('architecture', '/security_boundaries', 'array', 'security_id', '^SEC-[0-9]{6}$', 'security-boundary'),
  row('architecture', '/deployment', 'array', 'deployment_id', '^DEP-[0-9]{6}$', 'deployment'),
  row('architecture', '/observability', 'array', 'observation_id', '^OBS-[0-9]{6}$', 'observability'),
  row('architecture', '/risks', 'array', 'risk_id', '^RSK-[0-9]{6}$', 'risk'),
  row('architecture', '/decisions', 'array', 'decision_id', '^DEC-[0-9]{6}$', 'decision'),
  row('architecture', '/blocking_unknowns', 'array', 'unknown_id', '^UNK-[0-9]{6}$', 'blocking-unknown'),

  row('high-level-design', '/evidence_sources', 'array', 'source_id', '^SRC-[0-9]{6}$', 'evidence-source'),
  row('high-level-design', '/components', 'array', 'component_id', '^CMP-[0-9]{6}$', 'component'),
  row('high-level-design', '/components/*/responsibilities', 'array', 'component_responsibility_id', '^CRS-[0-9]{6}$', 'component-responsibility'),
  row('high-level-design', '/dependencies', 'array', 'dependency_id', '^DEP-[0-9]{6}$', 'dependency'),
  row('high-level-design', '/interface_allocations', 'array', 'interface_allocation_id', '^IAL-[0-9]{6}$', 'interface-allocation'),
  row('high-level-design', '/data_ownership_refs', 'array', 'data_ownership_ref_id', '^DOR-[0-9]{6}$', 'data-ownership-reference'),
  row('high-level-design', '/data_flows', 'array', 'data_flow_id', '^DFL-[0-9]{6}$', 'data-flow'),
  row('high-level-design', '/data_flows/*/hops', 'array', 'hop_id', '^HOP-[0-9]{6}$', 'data-flow-hop'),
  row('high-level-design', '/sequences', 'array', 'sequence_id', '^SEQ-[0-9]{6}$', 'sequence'),
  row('high-level-design', '/sequences/*/steps', 'array', 'step_id', '^STP-[0-9]{6}$', 'sequence-step'),
  row('high-level-design', '/sequences/*/failure_branches', 'array', 'failure_branch_id', '^FBR-[0-9]{6}$', 'failure-branch'),
  row('high-level-design', '/decisions', 'array', 'decision_id', '^DEC-[0-9]{6}$', 'decision'),
  row('high-level-design', '/blocking_unknowns', 'array', 'unknown_id', '^UNK-[0-9]{6}$', 'blocking-unknown'),

  row('detailed-design', '/evidence_sources', 'array', 'source_id', '^SRC-[0-9]{6}$', 'evidence-source'),
  row('detailed-design', '/source_layout', 'single', 'layout_id', '^LAY-[0-9]{6}$', 'source-layout'),
  row('detailed-design', '/files', 'array', 'file_id', '^FIL-[0-9]{6}$', 'file-change'),
  row('detailed-design', '/symbols', 'array', 'symbol_id', '^SYM-[0-9]{6}$', 'symbol-change'),
  row('detailed-design', '/signatures', 'array', 'signature_id', '^SIG-[0-9]{6}$', 'signature'),
  row('detailed-design', '/behaviors', 'array', 'behavior_id', '^BEH-[0-9]{6}$', 'behavior'),
  row('detailed-design', '/state_transitions', 'array', 'transition_id', '^STA-[0-9]{6}$', 'state-transition'),
  row('detailed-design', '/error_mappings', 'array', 'error_id', '^ERR-[0-9]{6}$', 'error-mapping'),
  row('detailed-design', '/transactions', 'array', 'transaction_id', '^TXN-[0-9]{6}$', 'transaction-rule'),
  row('detailed-design', '/dependency_changes', 'array', 'dependency_id', '^DEP-[0-9]{6}$', 'dependency-change'),
  row('detailed-design', '/security_changes', 'array', 'security_id', '^SEC-[0-9]{6}$', 'security-boundary'),
  row('detailed-design', '/observability_changes', 'array', 'observation_id', '^OBS-[0-9]{6}$', 'observability-change'),
  row('detailed-design', '/migrations', 'array', 'migration_id', '^MIG-[0-9]{6}$', 'migration-rule'),
  row('detailed-design', '/concurrency_policies', 'array', 'concurrency_id', '^CON-[0-9]{6}$', 'concurrency-rule'),
  row('detailed-design', '/decisions', 'array', 'decision_id', '^DEC-[0-9]{6}$', 'decision'),
  row('detailed-design', '/blocking_unknowns', 'array', 'unknown_id', '^UNK-[0-9]{6}$', 'blocking-unknown'),

  row('test-spec', '/evidence_sources', 'array', 'source_id', '^SRC-[0-9]{6}$', 'evidence-source'),
  row('test-spec', '/fixtures', 'array', 'fixture_id', '^FIX-[0-9]{6}$', 'fixture'),
  row('test-spec', '/schedule_fixtures', 'array', 'schedule_id', '^SCH-[0-9]{6}$', 'schedule-fixture'),
  row('test-spec', '/fault_injections', 'array', 'fault_id', '^FLT-[0-9]{6}$', 'fault-injection'),
  row('test-spec', '/cases', 'array', 'case_id', '^TCS-[0-9]{6}$', 'test-case'),
  row('test-spec', '/cases/*/setup', 'array', 'step_id', '^STP-[0-9]{6}$', 'step'),
  row('test-spec', '/cases/*/teardown', 'array', 'step_id', '^STP-[0-9]{6}$', 'step'),
  row('test-spec', '/decisions', 'array', 'decision_id', '^DEC-[0-9]{6}$', 'decision'),
  row('test-spec', '/blocking_unknowns', 'array', 'unknown_id', '^UNK-[0-9]{6}$', 'blocking-unknown'),

  row('execution-plan', '/evidence_sources', 'array', 'source_id', '^SRC-[0-9]{6}$', 'evidence-source'),
  row('execution-plan', '/tasks', 'array', 'task_id', '^TSK-[0-9]{6}$', 'task'),
  row('execution-plan', '/blocking_unknowns', 'array', 'unknown_id', '^UNK-[0-9]{6}$', 'blocking-unknown'),

  row('increment-intent', '/acceptance', 'array', 'acceptance_id', '^ACC-[0-9]{6}$', 'acceptance-criterion'),
  row('increment-intent', '/decisions', 'array', 'decision_id', '^DEC-[0-9]{6}$', 'decision'),
  row('increment-intent', '/blocking_questions', 'array', 'question_id', '^BQ-[0-9]{6}$', 'blocking-question'),

  row('increment-design', '/decisions', 'array', 'decision_id', '^DEC-[0-9]{6}$', 'decision'),
  row('increment-design', '/blocking_questions', 'array', 'question_id', '^BQ-[0-9]{6}$', 'blocking-question'),
];

const EXPECTED_RECORD_COUNTS = Object.freeze({
  'project-profile': 0,
  requirements: 29,
  architecture: 18,
  'high-level-design': 12,
  'detailed-design': 15,
  'test-spec': 8,
  'execution-plan': 3,
  'increment-intent': 2,
  'increment-design': 1,
});

function projectFixture(artifactType, options = {}) {
  const fixture = registeredFixture(artifactType, options);
  return projectRegisteredArtifact({
    sourceBytes: fixture.bytes,
    manifestNodeSnapshot: fixture.node,
    manifestProjectId: fixture.manifest.project_id,
  });
}

function registryRows() {
  const rows = [];
  for (const [type, config] of Object.entries(CATALOG_PROJECTOR_REGISTRY)) {
    for (const specification of config.records) {
      rows.push({
        type,
        path: specification.containerPattern,
        mode: specification.mode,
        identity: specification.identity,
        regex: specification.idPattern?.source ?? null,
        kind: specification.kind ?? null,
        prefixKinds: specification.prefixKinds === undefined
          ? null
          : { ...specification.prefixKinds },
      });
    }
  }
  return rows;
}

function objectWithMembers(count) {
  const value = {};
  for (let index = 0; index < count; index += 1) {
    value[`member_${index}`] = index;
  }
  return value;
}

test('the production registry exactly equals all 72 handwritten selector rows', () => {
  assert.equal(EXPECTED_SELECTOR_ROWS.length, 72);
  assert.deepEqual(registryRows(), EXPECTED_SELECTOR_ROWS);
});

test('real registered fixtures project exact per-type counts and both Test step paths', () => {
  assert.deepEqual(Object.keys(EXPECTED_RECORD_COUNTS), ARTIFACT_TYPES);
  for (const artifactType of ARTIFACT_TYPES) {
    const projection = projectFixture(artifactType).projection;
    assert.equal(
      Object.keys(projection.records).length,
      EXPECTED_RECORD_COUNTS[artifactType],
      artifactType,
    );
  }

  const testRecords = projectFixture('test-spec').projection.records;
  assert.equal(testRecords['STP-000001'].pointer, '/cases/0/setup/0');
  assert.equal(testRecords['STP-000002'].pointer, '/cases/0/teardown/0');
});

test('blocked increment fixtures project their own blocking-question records', () => {
  const intent = projectFixture('increment-intent', {
    machine: machineFixture('increment-intent', { track: 'full_chain' }),
    declaredStatus: 'blocked',
  }).projection.records;
  assert.equal(intent['BQ-000001'].kind, 'blocking-question');
  assert.equal(intent['BQ-000001'].pointer, '/blocking_questions/0');
  assert.equal(intent['ACC-000001'].pointer, '/acceptance/0');
  assert.equal(Object.keys(intent).length, 3);

  const design = projectFixture('increment-design', {
    machine: machineFixture('increment-design', { blocked: true }),
    declaredStatus: 'blocked',
  }).projection.records;
  assert.equal(design['BQ-000001'].kind, 'blocking-question');
  assert.equal(design['DEC-000001'].kind, 'decision');
  assert.equal(Object.keys(design).length, 2);
});

test('Machine JSON permits exactly 10,000 members but rejects 10,001', () => {
  const atLimit = machineFixture('architecture');
  atLimit.decision_brief.tradeoffs = objectWithMembers(10_000);
  assert.equal(
    projectFixture('architecture', { machine: atLimit }).projection.artifact_type,
    'architecture',
  );

  const overLimit = machineFixture('architecture');
  overLimit.decision_brief.tradeoffs = objectWithMembers(10_001);
  assert.throws(
    () => projectFixture('architecture', { machine: overLimit }),
    /Machine JSON exceeds the member limit/,
  );
});

test('Machine JSON rejects more than 100,000 total values without a large container', () => {
  const machine = machineFixture('architecture');
  machine.decision_brief.tradeoffs = Array.from(
    { length: 100 },
    () => Array.from({ length: 1_000 }, () => 0),
  );
  assert.throws(
    () => projectFixture('architecture', { machine }),
    /Machine JSON exceeds the node limit/,
  );
});
