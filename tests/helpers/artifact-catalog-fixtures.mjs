import { createHash } from 'node:crypto';

import {
  requirementsDocument,
} from './requirements-v38.mjs';

const PROFILE_MACHINE_KEYS = Object.freeze([
  'baseline_checks', 'ci', 'commands', 'deployment_topology', 'entrypoints',
  'evidence', 'languages', 'migrations', 'mode', 'modules',
  'naming_conventions', 'package_managers', 'persistence',
  'prohibited_changes', 'protected_scope', 'public_interfaces',
  'repository_instructions', 'root', 'runtimes', 'source_layout',
  'test_layout', 'testing', 'version_control',
]);

const META = Object.freeze({
  'project-profile': {
    artifactId: 'PROF-SYS-001',
    heading: 'Machine Profile',
    declaredStatus: 'ready',
  },
  requirements: {
    artifactId: 'REQ-ORD-001',
    heading: 'Machine Requirements',
    declaredStatus: 'approval-required',
  },
  architecture: {
    artifactId: 'ARCH-ARC-001',
    heading: 'Machine Architecture',
    declaredStatus: 'approval-required',
  },
  'high-level-design': {
    artifactId: 'HLD-CMP-001',
    heading: 'Machine High-Level Design',
    declaredStatus: 'ready',
  },
  'detailed-design': {
    artifactId: 'DLD-SYS-001',
    heading: 'Machine Detailed Design',
    declaredStatus: 'ready',
  },
  'test-spec': {
    artifactId: 'TEST-SYS-001',
    heading: 'Machine Test Spec',
    declaredStatus: 'ready',
  },
  'execution-plan': {
    artifactId: 'PLAN-SYS-001',
    heading: 'Machine Execution Plan',
    declaredStatus: 'blocked',
  },
  'increment-intent': {
    artifactId: 'INT-INC-001',
    heading: 'Machine Increment Intent',
    declaredStatus: 'approval-required',
    relations: { depends_on: ['PROF-SYS-001'] },
  },
  'increment-design': {
    artifactId: 'DSN-INC-001',
    heading: 'Machine Increment Design',
    declaredStatus: 'approval-required',
    relations: {
      depends_on: ['PROF-SYS-001', 'INT-INC-001'],
      satisfies: ['INT-INC-001'],
    },
  },
});

function record(identityField, identity, keys, overrides = {}) {
  return Object.fromEntries(keys.map((key) => {
    if (key === identityField) return [key, identity];
    if (Object.hasOwn(overrides, key)) return [key, overrides[key]];
    if (key.endsWith('_refs') || key.endsWith('_ids')) return [key, []];
    if (
      [
        'actions', 'algorithm', 'authorized_writes', 'barriers', 'captures',
        'commit_condition',
        'completion_evidence', 'conflict_detection', 'connections',
        'dependency_ids', 'design_refs', 'evidence', 'evidence_needed',
        'expected_observation', 'failure_branches', 'fields', 'hops',
        'inputs', 'interleaving', 'minimal_action', 'nodes', 'outputs',
        'participants', 'postconditions', 'preconditions', 'redactions',
        'resource_claims', 'retention', 'rollback', 'source_refs', 'steps',
        'symbols', 'test_refs', 'throws', 'tradeoffs', 'upstream_bindings',
        'verifications', 'writer_component_ids', 'reader_component_ids',
      ].includes(key)
    ) return [key, []];
    if (key === 'required' || key === 'retryable') return [key, false];
    if (key === 'ordinal' || key === 'sequence') return [key, 1];
    return [key, 'fixture'];
  }));
}

function unknownTriple() {
  return { value: null, state: 'unknown', source: 'bounded fixture' };
}

function profileMachine({ profileMode = 'existing' } = {}) {
  const profile = Object.fromEntries(
    PROFILE_MACHINE_KEYS.map((key) => [key, unknownTriple()]),
  );
  profile.mode = {
    value: profileMode,
    state: 'observed',
    source: 'fixture',
  };
  return profile;
}

function architectureMachine() {
  const material = ['source_refs', 'requirement_refs'];
  return {
    schema_version: '1.0',
    artifact_type: 'architecture',
    architecture_id: 'ARCH-ARC-001',
    id_ledger: { high_water_marks: {}, retired_ids: [] },
    evidence_sources: [record('source_id', 'SRC-000001', [
      'source_id', 'kind', 'artifact_id', 'locator', 'content_hash',
    ])],
    decision_brief: record('decision_id', 'DEC-000001', [
      'decision_id', 'chosen_option', 'rejected_alternatives', 'tradeoffs',
      'approval_question', ...material,
    ]),
    actors: [record('actor_id', 'ACT-000001', [
      'actor_id', 'name', 'kind', ...material,
    ])],
    stores: [record('store_id', 'STR-000001', [
      'store_id', 'name', 'technology', ...material,
    ])],
    trust_zones: [record('trust_zone_id', 'TRZ-000001', [
      'trust_zone_id', 'name', 'classification', ...material,
    ])],
    system_boundaries: [record('boundary_id', 'BND-000001', [
      'boundary_id', 'name', 'inside', 'outside', 'external_actors',
      ...material,
    ])],
    responsibilities: [record('responsibility_id', 'RSP-000001', [
      'responsibility_id', 'owner_id', 'statement', ...material,
    ])],
    interfaces: [record('interface_id', 'IFC-000001', [
      'interface_id', 'provider_id', 'consumer_ids', 'direction', 'protocol',
      'contract', 'errors', 'compatibility', ...material,
    ])],
    data_ownership: [record('data_id', 'DAT-000001', [
      'data_id', 'authoritative_owner_id', 'authoritative_store_id',
      'write_authority', 'readers', 'creation', 'mutation_rules', 'retention',
      'access_controls', ...material,
    ])],
    runtime_topology: [record('topology_id', 'TOP-000001', [
      'topology_id', 'runtime', 'nodes', 'connections', 'trust_zone_ids',
      ...material,
    ], {
      nodes: [record('node_id', 'NOD-000001', [
        'node_id', 'name', 'runtime', 'responsibility_ids', 'deployment_id',
      ])],
      connections: [],
    })],
    quality_scenarios: [record('quality_id', 'QLT-000001', [
      'quality_id', 'stimulus', 'source', 'environment', 'artifact',
      'response', 'measure', ...material,
    ])],
    failure_handling: [record('failure_id', 'FLR-000001', [
      'failure_id', 'condition', 'detection', 'containment', 'recovery',
      'recovery_objective', ...material,
    ])],
    security_boundaries: [record('security_id', 'SEC-000001', [
      'security_id', 'trust_zone_id', 'threat', 'control',
      'enforcement_point', 'verification', ...material,
    ])],
    deployment: [record('deployment_id', 'DEP-000001', [
      'deployment_id', 'environment', 'artifact', 'strategy', 'migration',
      'rollback_trigger', 'rollback_procedure', ...material,
    ])],
    observability: [record('observation_id', 'OBS-000001', [
      'observation_id', 'signal', 'instrumentation', 'owner_id',
      'alert_condition', 'runbook', ...material,
    ])],
    requirement_coverage: {},
    risks: [record('risk_id', 'RSK-000001', [
      'risk_id', 'condition', 'impact', 'likelihood', 'mitigation', 'owner_id',
      ...material,
    ])],
    decisions: [],
    blocking_unknowns: [record('unknown_id', 'UNK-000001', [
      'unknown_id', 'question', 'evidence_needed', 'affected_record_ids',
      'resolution_owner', ...material,
    ])],
  };
}

function highLevelDesignMachine() {
  const material = ['source_refs', 'requirement_refs'];
  return {
    schema_version: '1.0',
    artifact_type: 'high-level-design',
    high_level_design_id: 'HLD-CMP-001',
    upstream_artifacts: [],
    id_ledger: { high_water_marks: {}, retired_ids: [] },
    evidence_sources: [record('source_id', 'SRC-000001', [
      'source_id', 'kind', 'artifact_id', 'locator', 'content_hash',
    ])],
    components: [record('component_id', 'CMP-000001', [
      'component_id', 'name', 'purpose', 'responsibilities', ...material,
    ], {
      responsibilities: [record(
        'component_responsibility_id',
        'CRS-000001',
        [
          'component_responsibility_id', 'statement',
          'architecture_responsibility_refs',
        ],
      )],
    })],
    dependencies: [record('dependency_id', 'DEP-000001', [
      'dependency_id', 'consumer_component_id', 'provider_component_id',
      'direction', 'rationale', 'interface_allocation_id', ...material,
    ])],
    interface_allocations: [record(
      'interface_allocation_id',
      'IAL-000001',
      [
        'interface_allocation_id', 'dependency_id',
        'architecture_interface_ref', 'provider_component_id',
        'consumer_component_id', 'contract_responsibility', ...material,
      ],
    )],
    data_ownership_refs: [record('data_ownership_ref_id', 'DOR-000001', [
      'data_ownership_ref_id', 'architecture_data_ref', 'owner_component_id',
      'writer_component_ids', 'reader_component_ids', ...material,
    ])],
    data_flows: [record('data_flow_id', 'DFL-000001', [
      'data_flow_id', 'name', 'data_ownership_ref_ids', 'hops', ...material,
    ], {
      hops: [record('hop_id', 'HOP-000001', [
        'hop_id', 'ordinal', 'from_component_id', 'to_component_id',
        'interface_allocation_id',
      ])],
    })],
    sequences: [record('sequence_id', 'SEQ-000001', [
      'sequence_id', 'name', 'trigger', 'participant_component_ids', 'steps',
      'failure_branches', ...material,
    ], {
      steps: [record('step_id', 'STP-000001', [
        'step_id', 'ordinal', 'caller_component_id', 'callee_component_id',
        'interface_allocation_id', 'request', 'response', 'failure_branch_ids',
      ])],
      failure_branches: [record(
        'failure_branch_id',
        'FBR-000001',
        [
          'failure_branch_id', 'from_step_id', 'condition',
          'handler_component_id', 'action', 'outcome',
        ],
      )],
    })],
    requirement_coverage: [],
    responsibility_coverage: [],
    decisions: [],
    blocking_unknowns: [record('unknown_id', 'UNK-000001', [
      'unknown_id', 'question', 'evidence_needed', 'affected_record_ids',
      'resolution_owner', ...material,
    ])],
  };
}

function detailedDesignMachine() {
  const material = ['source_refs', 'requirement_refs', 'responsibility_refs'];
  return {
    schema_version: '1.0',
    artifact_type: 'detailed-design',
    detailed_design_id: 'DLD-SYS-001',
    upstream_artifacts: [],
    id_ledger: { high_water_marks: {}, retired_ids: [] },
    evidence_sources: [record('source_id', 'SRC-000001', [
      'source_id', 'kind', 'artifact_id', 'locator', 'content_hash',
    ])],
    source_layout: record('layout_id', 'LAY-000001', [
      'layout_id', 'manifest_path', 'approved_new_file_roots', ...material,
    ]),
    files: [record('file_id', 'FIL-000001', [
      'file_id', 'path', 'change_kind', 'source_layout_id', 'symbol_ids',
      ...material,
    ])],
    symbols: [record('symbol_id', 'SYM-000001', [
      'symbol_id', 'file_id', 'qualified_name', 'symbol_kind', 'change_kind',
      'signature_id', 'behavior_ids', 'transaction_ids', 'concurrency_ids',
      ...material,
    ])],
    signatures: [record('signature_id', 'SIG-000001', [
      'signature_id', 'symbol_id', 'inputs', 'outputs', 'throws', ...material,
    ])],
    behaviors: [record('behavior_id', 'BEH-000001', [
      'behavior_id', 'symbol_id', 'preconditions', 'postconditions',
      'invariants', 'algorithm', 'state_transition_ids', 'error_mapping_ids',
      ...material,
    ])],
    state_transitions: [record('transition_id', 'STA-000001', [
      'transition_id', 'symbol_id', 'from_state', 'event', 'guard', 'to_state',
      'side_effects', ...material,
    ])],
    error_mappings: [record('error_id', 'ERR-000001', [
      'error_id', 'symbol_id', 'condition', 'internal_error', 'external_error',
      'retryable', 'recovery', ...material,
    ])],
    transactions: [record('transaction_id', 'TXN-000001', [
      'transaction_id', 'symbol_ids', 'boundary', 'isolation', 'atomicity',
      'idempotency', 'commit_condition', 'rollback', ...material,
    ])],
    dependency_changes: [record('dependency_id', 'DEP-000001', [
      'dependency_id', 'manifest_path', 'change_kind', 'package_name',
      'from_version', 'to_version', 'reason', 'symbol_ids', ...material,
    ])],
    security_changes: [record('security_id', 'SEC-000001', [
      'security_id', 'enforcement_file_id', 'enforcement_symbol_id', 'threat',
      'control', 'verification', ...material,
    ])],
    observability_changes: [record('observation_id', 'OBS-000001', [
      'observation_id', 'instrumentation_file_id', 'instrumentation_symbol_id',
      'signal', 'fields', 'privacy', 'alert_condition', 'runbook', ...material,
    ])],
    migrations: [record('migration_id', 'MIG-000001', [
      'migration_id', 'migration_file_id', 'target_ids', 'preconditions',
      'forward_algorithm', 'compatibility_window', 'rollback_trigger',
      'rollback_algorithm', 'verification', ...material,
    ])],
    concurrency_policies: [record('concurrency_id', 'CON-000001', [
      'concurrency_id', 'scope_symbol_ids', 'mode', 'strategy', 'ordering',
      'conflict_detection', 'retry', 'deadlock_handling', ...material,
    ])],
    requirement_coverage: [],
    responsibility_coverage: [],
    decisions: [],
    blocking_unknowns: [record('unknown_id', 'UNK-000001', [
      'unknown_id', 'question', 'evidence_needed', 'affected_record_ids',
      'resolution_owner', ...material,
    ])],
  };
}

function testSpecMachine() {
  return {
    schema_version: '1.0',
    artifact_type: 'test-spec',
    test_spec_id: 'TEST-SYS-001',
    upstream_artifacts: [],
    id_ledger: { high_water_marks: {}, retired_ids: [] },
    evidence_sources: [record('source_id', 'SRC-000001', [
      'source_id', 'kind', 'artifact_id', 'locator', 'content_hash',
    ])],
    fixtures: [record('fixture_id', 'FIX-000001', [
      'fixture_id', 'name', 'kind', 'locator', 'integrity_hash', 'source_refs',
    ])],
    schedule_fixtures: [record('schedule_id', 'SCH-000001', [
      'schedule_id', 'name', 'participants', 'interleaving', 'barriers',
      'source_refs',
    ])],
    fault_injections: [record('fault_id', 'FLT-000001', [
      'fault_id', 'injection_point', 'trigger', 'failure_mode', 'reset',
      'source_refs',
    ])],
    cases: [record('case_id', 'TCS-000001', [
      'case_id', 'name', 'target', 'level', 'command', 'red_observation', 'configuration', 'setup',
      'action', 'oracle', 'teardown', 'fixture_refs', 'schedule_fixture_refs',
      'fault_injection_refs', 'behavior_refs', 'failure_branch_refs',
      'concurrency_rule_refs', 'security_boundary_refs', 'migration_rule_refs',
      'rollback_rule_refs', 'determinism', 'evidence', 'source_refs',
      'requirement_refs',
    ], {
      red_observation: {
        expected_exit_code: 1,
        assertion_id: 'TEST-SYS-001#TCS-000001::red',
        operator: 'strict-not-equal',
        expected_value: 'ready',
        observed_value: 'missing',
      },
      setup: [record('step_id', 'STP-000001', [
        'step_id', 'sequence', 'operation', 'inputs',
      ])],
      teardown: [record('step_id', 'STP-000002', [
        'step_id', 'sequence', 'operation', 'inputs',
      ])],
    })],
    coverage: {
      requirements: [], behaviors: [], failure_branches: [],
      concurrency_rules: [], security_boundaries: [], migration_rules: [],
      rollback_rules: [],
    },
    decisions: [],
    blocking_unknowns: [record('unknown_id', 'UNK-000001', [
      'unknown_id', 'question', 'evidence_needed', 'affected_case_ids',
      'resolution_owner', 'source_refs', 'requirement_refs',
    ])],
  };
}

function executionPlanMachine() {
  const hash = `sha256:${'a'.repeat(64)}`;
  const qualified = (artifact_id, record_id) => ({ artifact_id, record_id });
  const command = (name) => ({
    executable: '/usr/bin/env',
    arguments: ['node', name],
    working_directory: 'tests',
    executable_source_id: 'SRC-000001',
  });
  const requirementRef = qualified('REQ-ORD-001', 'REQ-ORD-001');
  const fileRef = qualified('DLD-SYS-001', 'FIL-000001');
  const symbolRef = qualified('DLD-SYS-001', 'SYM-000001');
  const testRef = qualified('TEST-SYS-001', 'TCS-000001');
  const assertionId = 'TEST-SYS-001#TCS-000001::red';
  return {
    schema_version: '1.0',
    artifact_type: 'execution-plan',
    execution_plan_id: 'PLAN-SYS-001',
    upstream_artifacts: [
      { artifact_id: 'REQ-ORD-001', artifact_type: 'requirements', status: 'approved', content_hash: hash },
      { artifact_id: 'DLD-SYS-001', artifact_type: 'detailed-design', status: 'ready', content_hash: hash },
      { artifact_id: 'TEST-SYS-001', artifact_type: 'test-spec', status: 'ready', content_hash: hash },
    ],
    id_ledger: {
      high_water_marks: { PLAN: 1, SRC: 1, TSK: 1, UNK: 1 },
      retired_ids: [],
    },
    evidence_sources: [{
      source_id: 'SRC-000001',
      kind: 'artifact',
      artifact_id: 'DLD-SYS-001',
      locator: { kind: 'record', value: 'FIL-000001' },
      content_hash: hash,
    }],
    tasks: [{
      artifact_id: 'TASK-SYS-001',
      task_id: 'TSK-000001',
      title: 'Implement the projected design slice',
      dependency_ids: [],
      upstream_bindings: [
        { artifact_id: 'REQ-ORD-001', content_hash: hash },
        { artifact_id: 'DLD-SYS-001', content_hash: hash },
        { artifact_id: 'TEST-SYS-001', content_hash: hash },
      ],
      preconditions: ['Every bound registered artifact is current.'],
      authorized_writes: [{
        path: 'src/fixture.mjs',
        symbols: ['Fixture.run'],
        operation: 'modify',
        file_ref: fileRef,
        symbol_refs: [symbolRef],
      }],
      red: {
        command: command('fixture-red.mjs'),
        assertion_ref: testRef,
        assertion_id: assertionId,
        expected_failing_observation: {
          expected_exit_code: 1,
          assertion_id: assertionId,
          operator: 'strict-not-equal',
          expected_value: 'expected',
          observed_value: 'missing',
        },
      },
      green: { minimal_action: 'Implement only Fixture.run.' },
      verifications: [{
        command: command('fixture-verify.mjs'),
        expected_observation: 'Exit 0 with one passing assertion.',
      }],
      resource_claims: [{ resource: 'fixture:source', lock: 'exclusive' }],
      rollback: {
        trigger: 'Verification fails.',
        actions: ['Restore the authorized file.'],
        command: command('fixture-rollback.mjs'),
        expected_observation: 'Baseline exits 0.',
      },
      completion_evidence: [{
        claim: 'The fixture slice is complete.',
        command: command('fixture-verify.mjs'),
        expected_observation: 'Captured exit 0 and assertion summary.',
      }],
      source_refs: ['SRC-000001'],
      requirement_refs: [requirementRef],
      design_refs: [fileRef, symbolRef],
      test_refs: [testRef],
    }],
    coverage: {
      requirements: [{ upstream_ref: requirementRef, task_ids: ['TSK-000001'] }],
      designs: [
        { upstream_ref: fileRef, task_ids: ['TSK-000001'] },
        { upstream_ref: symbolRef, task_ids: ['TSK-000001'] },
      ],
      tests: [{ upstream_ref: testRef, task_ids: ['TSK-000001'] }],
    },
    blocking_unknowns: [{
      unknown_id: 'UNK-000001',
      question: 'Which implementation evidence closes the blocker?',
      evidence_needed: 'A registered repository observation.',
      affected_task_ids: ['TSK-000001'],
      resolution_owner: qualified('ARCH-ARC-001', 'ACT-000001'),
      source_refs: ['SRC-000001'],
      requirement_refs: [requirementRef],
    }],
  };
}

const PROBE_DIMENSIONS = Object.freeze([
  'public_interface_reach',
  'data_model_reach',
  'deployment_topology_reach',
  'module_boundary_reach',
]);

function probe(trueDimensions) {
  return Object.fromEntries(PROBE_DIMENSIONS.map((dimension, index) => [
    dimension,
    {
      value: trueDimensions.includes(dimension),
      state: 'observed',
      source: `lib/fixture.mjs:${index + 1}`,
    },
  ]));
}

function decisionNode(overrides = {}) {
  return {
    decision_id: 'DEC-000001',
    question: 'Which track does this increment take?',
    options: [
      { label: 'light', rejected_reason: null },
      { label: 'full_chain', rejected_reason: 'No probe dimension is true.' },
    ],
    chosen: 'light',
    rationale: 'Every impact probe dimension is observed false.',
    provenance: 'user-decided',
    fact_refs: ['public_interface_reach'],
    ...overrides,
  };
}

export function incrementIntentMachine({ track = 'light' } = {}) {
  const fullChain = track === 'full_chain';
  return {
    schema_version: '1.0',
    artifact_type: 'increment-intent',
    intent: 'Bind one increment behavior to the fixture runtime.',
    non_goals: ['Changing the full-chain authoring phases.'],
    impact_probe: probe(fullChain ? ['public_interface_reach'] : []),
    track_decision: {
      value: track,
      reason: fullChain ? 'REQUIRES_FULL_CHAIN' : null,
      decision_ref: 'DEC-000001',
    },
    acceptance: [{
      acceptance_id: 'ACC-000001',
      given: 'A registered increment fixture.',
      when: 'The projector reads the Machine block.',
      then: 'The projection exposes one acceptance record.',
    }],
    decisions: [decisionNode(fullChain
      ? {
        options: [
          { label: 'light', rejected_reason: 'One probe dimension is true.' },
          { label: 'full_chain', rejected_reason: null },
        ],
        chosen: 'full_chain',
        rationale: 'The public interface reach probe observed a true value.',
      }
      : {})],
    blocking_questions: fullChain
      ? [{
        question_id: 'BQ-000001',
        question: 'Which architecture artifact absorbs the interface change?',
        reason: 'REQUIRES_FULL_CHAIN',
        fact_refs: ['public_interface_reach'],
      }]
      : [],
  };
}

export function incrementDesignMachine({ blocked = false } = {}) {
  const hash = `sha256:${'a'.repeat(64)}`;
  return {
    schema_version: '1.0',
    artifact_type: 'increment-design',
    upstream_refs: [
      {
        artifact_id: 'PROF-SYS-001',
        artifact_type: 'project-profile',
        status: 'ready',
        content_hash: hash,
      },
      {
        artifact_id: 'INT-INC-001',
        artifact_type: 'increment-intent',
        status: 'approved',
        content_hash: hash,
      },
    ],
    delta_scope: [{
      path: 'lib/fixture.mjs',
      symbol: 'runFixture',
      change_kind: 'modify',
      acceptance_refs: ['ACC-000001'],
      rationale: 'The module boundary probe observed this exact file.',
    }],
    red_bindings: blocked ? [] : [{
      acceptance_id: 'ACC-000001',
      command: 'node --test tests/unit/fixture.test.mjs',
      expected_exit_code: 1,
      red_observation: {
        assertion_id: 'DSN-INC-001#ACC-000001::red',
        operator: 'strict-not-equal',
        expected_value: 'observed',
        observed_value: 'missing',
      },
    }],
    decisions: [decisionNode({
      question: 'Which boundary carries the increment change?',
      options: [
        { label: 'one file', rejected_reason: null },
        { label: 'whole module', rejected_reason: 'Wider than the intent.' },
      ],
      chosen: 'one file',
      rationale: 'The intent names exactly one observed module boundary.',
      provenance: 'recommended-accepted',
      fact_refs: ['lib/fixture.mjs:1'],
    })],
    blocking_questions: blocked
      ? [{
        question_id: 'BQ-000001',
        question: 'Which harness observes the RED exit code here?',
        affected_acceptance_ids: ['ACC-000001'],
        fact_refs: ['lib/fixture.mjs:1'],
      }]
      : [],
  };
}

export function machineFixture(artifactType, options = {}) {
  if (artifactType === 'increment-intent') {
    return incrementIntentMachine(options);
  }
  if (artifactType === 'increment-design') {
    return incrementDesignMachine(options);
  }
  if (artifactType === 'project-profile') return profileMachine(options);
  if (artifactType === 'requirements') {
    const document = requirementsDocument({
      includeQuality: true,
      includeUncertainty: true,
    });
    for (const [conceptId, conceptKind, canonicalLabel] of [
      ['MET-000001', 'metric', 'latency_metric'],
      ['RDX-000001', 'redaction', 'masked_value'],
    ]) {
      document.concept_catalog[conceptId] = {
        concept_kind: conceptKind,
        canonical_label: canonicalLabel,
        source_state: 'approved',
        source_refs: [{ kind: 'approved', source_id: 'APR-000001' }],
      };
    }
    document.goals[0].qualifiers.push(
      { qualifier_kind: 'scope', concept: 'MET-000001' },
      { qualifier_kind: 'scope', concept: 'RDX-000001' },
    );
    return document;
  }
  if (artifactType === 'architecture') return architectureMachine();
  if (artifactType === 'high-level-design') return highLevelDesignMachine();
  if (artifactType === 'detailed-design') return detailedDesignMachine();
  if (artifactType === 'test-spec') return testSpecMachine();
  if (artifactType === 'execution-plan') return executionPlanMachine();
  throw new Error(`Unsupported fixture type: ${artifactType}`);
}

export function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function sourceText(artifactType, machine, {
  artifactId = META[artifactType].artifactId,
  declaredStatus = META[artifactType].declaredStatus,
  heading = META[artifactType].heading,
  blockLabel = 'json',
  projectId = 'catalog-project',
  relations = {},
  machineJson = JSON.stringify(machine, null, 2),
} = {}) {
  const completeRelations = {
    depends_on: [],
    satisfies: [],
    verified_by: [],
    implemented_by: [],
    supersedes: [],
    ...META[artifactType].relations,
    ...relations,
  };
  return `---\nschema_version: "1.0"\nartifact_id: ${artifactId}\nartifact_type: ${artifactType}\nproject_id: ${projectId}\nstatus: ${declaredStatus}\ndepends_on: ${JSON.stringify(completeRelations.depends_on)}\nsatisfies: ${JSON.stringify(completeRelations.satisfies)}\nverified_by: ${JSON.stringify(completeRelations.verified_by)}\nimplemented_by: ${JSON.stringify(completeRelations.implemented_by)}\nsupersedes: ${JSON.stringify(completeRelations.supersedes)}\n---\n# Fixture\n\n## ${heading}\n\`\`\`${blockLabel}\n${machineJson}\n\`\`\`\n`;
}

export function registeredFixture(artifactType, options = {}) {
  const machine = options.machine ?? machineFixture(
    artifactType,
    artifactType === 'project-profile'
      ? { profileMode: options.profileMode }
      : undefined,
  );
  const text = options.sourceText ?? sourceText(artifactType, machine, options);
  const bytes = new TextEncoder().encode(text);
  const artifactId = options.artifactId ?? META[artifactType].artifactId;
  const relations = {
    depends_on: [],
    satisfies: [],
    verified_by: [],
    implemented_by: [],
    supersedes: [],
    ...META[artifactType].relations,
    ...options.relations,
  };
  const node = {
    artifact_id: artifactId,
    artifact_type: artifactType,
    status: options.effectiveStatus ?? options.declaredStatus
      ?? META[artifactType].declaredStatus,
    path: `.ai-sdlc/artifacts/${artifactId}.md`,
    content_hash: sha256(bytes),
    ...relations,
  };
  const manifest = {
    schema_version: '1.0',
    project_id: options.projectId ?? 'catalog-project',
    workflow_state: 'DISCOVERY',
    artifacts: { [artifactId]: structuredClone(node) },
    edges: [],
    approvals: options.approvals ?? [],
    invalidations: [],
    execution_state: {
      active_tasks: [],
      completed_tasks: [],
    },
  };
  return { bytes, machine, node, manifest, text };
}

export const ARTIFACT_TYPES = Object.freeze(Object.keys(META));
