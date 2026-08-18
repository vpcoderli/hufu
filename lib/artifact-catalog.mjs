import { createHash } from 'node:crypto';

import * as commonmark from 'commonmark';

import { parseFrontmatter } from './frontmatter.mjs';
import {
  assertValidManifestSnapshot,
} from './manifest.mjs';
import { assertSafeRepositoryPath } from './path-safety.mjs';
import {
  PROJECT_PROFILE_TOP_LEVEL_KEYS,
  validateProjectProfile,
} from './project-profile.mjs';
import { validateRequirements } from './requirements.mjs';

const PROJECTION_VERSION = 'ai-sdlc/catalog-projection/1';
const MAX_MARKDOWN_BYTES = 4 * 1024 * 1024;
const MAX_MACHINE_JSON_BYTES = 2 * 1024 * 1024;
const MAX_JSON_DEPTH = 128;
const MAX_JSON_NODES = 100_000;
const MAX_CONTAINER_ENTRIES = 10_000;
const HASH_PATTERN = /^sha256:[a-f0-9]{64}$/;
const ARTIFACT_STATUSES = new Set([
  'draft', 'approval-required', 'approved', 'stale', 'ready', 'in-progress',
  'implemented', 'completed', 'verified', 'delivered', 'blocked', 'superseded',
]);
const DECLARED_STATUS_POLICY = Object.freeze({
  'project-profile': new Set(['ready']),
  requirements: new Set(['approval-required']),
  architecture: new Set(['blocked', 'approval-required']),
  'high-level-design': new Set(['blocked', 'ready']),
  'detailed-design': new Set(['blocked', 'ready']),
  'test-spec': new Set(['blocked', 'ready']),
  'execution-plan': new Set(['blocked', 'ready']),
  'increment-intent': new Set(['blocked', 'approval-required']),
  'increment-design': new Set(['blocked', 'approval-required']),
});
const VALID_RECEIPTS = new WeakSet();
const RECEIPT_AUTHORITIES = new WeakMap();
const RECEIPT_MACHINES = new WeakMap();
const ARTIFACT_ID_PATTERNS = Object.freeze({
  'project-profile': /^PROF-[A-Z]{3}-[0-9]{3}$/,
  requirements: /^REQ-[A-Z]{3}-[0-9]{3}$/,
  architecture: /^ARCH-[A-Z]{3}-[0-9]{3}$/,
  'high-level-design': /^HLD-[A-Z]{3}-[0-9]{3}$/,
  'detailed-design': /^DLD-[A-Z]{3}-[0-9]{3}$/,
  'test-spec': /^TEST-[A-Z]{3}-[0-9]{3}$/,
  'execution-plan': /^PLAN-[A-Z]{3}-[0-9]{3}$/,
  'increment-intent': /^INT-[A-Z]{3}-[0-9]{3}$/,
  'increment-design': /^DSN-[A-Z]{3}-[0-9]{3}$/,
});
const INCREMENT_PROBE_DIMENSIONS = Object.freeze([
  'public_interface_reach',
  'data_model_reach',
  'deployment_topology_reach',
  'module_boundary_reach',
]);
const DECISION_KEYS = Object.freeze([
  'decision_id', 'question', 'options', 'chosen', 'rationale', 'provenance',
  'fact_refs',
]);
const DECISION_PROVENANCE = new Set([
  'user-decided', 'recommended-accepted', 'agent-observed',
]);
const DECISION_ID_PATTERN = /^DEC-[0-9]{6}$/;
// Requirements carries the same closed decision node, validated by its own
// independent runtime in lib/requirements.mjs.
const DECISION_BEARING_LABELS = Object.freeze({
  architecture: 'Architecture',
  'high-level-design': 'High-Level Design',
  'detailed-design': 'Detailed Design',
  'test-spec': 'Test Spec',
});
const INCREMENT_QUESTION_ID_PATTERN = /^BQ-[0-9]{6}$/;
const ACCEPTANCE_ID_PATTERN = /^ACC-[0-9]{6}$/;
const INCREMENT_COMMAND_PATTERN = /^\S+( \S+)*$/;
const INCREMENT_CHANGE_KINDS = new Set(['create', 'modify', 'delete']);
const FULL_CHAIN_REASON = 'REQUIRES_FULL_CHAIN';
const INCREMENT_UPSTREAM_POSITIONS = Object.freeze([
  Object.freeze({
    artifactType: 'project-profile',
    status: 'ready',
    idPattern: /^PROF-[A-Z]{3}-[0-9]{3}$/,
  }),
  Object.freeze({
    artifactType: 'increment-intent',
    status: 'approved',
    idPattern: /^INT-[A-Z]{3}-[0-9]{3}$/,
  }),
]);
const FRONTMATTER_KEYS = Object.freeze([
  'schema_version',
  'artifact_id',
  'artifact_type',
  'project_id',
  'status',
  'depends_on',
  'satisfies',
  'verified_by',
  'implemented_by',
  'supersedes',
]);
const RELATION_KEYS = Object.freeze([
  'depends_on',
  'satisfies',
  'verified_by',
  'implemented_by',
  'supersedes',
]);
const NODE_KEYS = Object.freeze([
  'artifact_id',
  'artifact_type',
  'status',
  'path',
  'content_hash',
  ...RELATION_KEYS,
]);

class DuplicateObjectKeyError extends Error {}
class JsonResourceLimitError extends Error {}

function descriptor(containerPattern, mode, identity, idPattern, kind, keys) {
  return { containerPattern, mode, identity, idPattern, kind, keys };
}

const MATERIAL_REFS = Object.freeze(['source_refs', 'requirement_refs']);
const DLD_REFS = Object.freeze([
  'source_refs', 'requirement_refs', 'responsibility_refs',
]);

function registrySource() {
  return {
    'project-profile': {
      heading: 'Machine Profile',
      contractVersion: 'project-profile/1',
      machineIdentity: null,
      rootKeys: [...PROJECT_PROFILE_TOP_LEVEL_KEYS],
      records: [],
    },
    requirements: {
      heading: 'Machine Requirements',
      contractVersion: '3.8',
      machineIdentity: '/requirements/0/requirement_id',
      rootKeys: [
        'schema_version', 'artifact_type', 'concept_catalog', 'goals',
        'non_goals', 'global_constraints', 'terminology', 'assumptions',
        'decisions', 'blocking_questions', 'requirements',
      ],
      records: [
        descriptor(
          '/requirements', 'array', 'requirement_id',
          /^REQ-[A-Z]{3}-[0-9]{3}$/, 'requirement',
          [
            'requirement_id', 'statement', 'actor', 'preconditions', 'trigger',
            'outcomes', 'failure_behavior', 'constraints', 'quality',
            'acceptance', 'blocking',
          ],
        ),
        {
          ...descriptor(
            '/concept_catalog', 'map', '$key', null, null,
            ['concept_kind', 'canonical_label', 'source_state', 'source_refs'],
          ),
          prefixKinds: {
            ACT: 'actor', ENT: 'domain-entity', STA: 'state', EVT: 'event',
            MET: 'metric', VAL: 'value', RUL: 'rule', RQS: 'request',
            OUT: 'outcome', UNK: 'unknown-concept', RDX: 'redaction',
          },
        },
        descriptor(
          '/terminology', 'map', '$key', /^TRM-[0-9]{6}$/, 'term',
          ['definition'],
        ),
        descriptor(
          '/assumptions', 'map', '$key', /^ASM-[A-Z]{3}-[0-9]{3}$/,
          'assumption', ['statement', 'impact', 'blocking'],
        ),
        descriptor(
          '/blocking_questions', 'map', '$key', /^BQ-[A-Z]{3}-[0-9]{3}$/,
          'blocking-question', ['question', 'impact', 'resolves'],
        ),
        descriptor('/decisions', 'array', 'decision_id', /^DEC-[0-9]{6}$/, 'decision', [...DECISION_KEYS]),
        {
          ...descriptor(
            '/requirements/*/quality', 'optional-single', 'quality_id',
            /^QLT-[0-9]{6}$/, 'quality-requirement',
            [
              'kind', 'quality_id', 'target', 'attribute', 'operator',
              'threshold', 'unit', 'measurement', 'source_state', 'source_refs',
            ],
          ),
          constants: { kind: 'quality' },
        },
      ],
    },
    architecture: {
      heading: 'Machine Architecture',
      contractVersion: '1.0',
      machineIdentity: '/architecture_id',
      rootKeys: [
        'schema_version', 'artifact_type', 'architecture_id', 'id_ledger',
        'evidence_sources', 'decision_brief', 'actors', 'stores', 'trust_zones',
        'system_boundaries', 'responsibilities', 'interfaces', 'data_ownership',
        'runtime_topology', 'quality_scenarios', 'failure_handling',
        'security_boundaries', 'deployment', 'observability',
        'requirement_coverage', 'risks', 'decisions', 'blocking_unknowns',
      ],
      records: [
        descriptor('/evidence_sources', 'array', 'source_id', /^SRC-[0-9]{6}$/, 'evidence-source', ['source_id', 'kind', 'artifact_id', 'locator', 'content_hash']),
        descriptor('/decision_brief', 'single', 'decision_id', /^DEC-[0-9]{6}$/, 'decision', ['decision_id', 'chosen_option', 'rejected_alternatives', 'tradeoffs', 'approval_question', ...MATERIAL_REFS]),
        descriptor('/actors', 'array', 'actor_id', /^ACT-[0-9]{6}$/, 'actor', ['actor_id', 'name', 'kind', ...MATERIAL_REFS]),
        descriptor('/stores', 'array', 'store_id', /^STR-[0-9]{6}$/, 'store', ['store_id', 'name', 'technology', ...MATERIAL_REFS]),
        descriptor('/trust_zones', 'array', 'trust_zone_id', /^TRZ-[0-9]{6}$/, 'trust-zone', ['trust_zone_id', 'name', 'classification', ...MATERIAL_REFS]),
        descriptor('/system_boundaries', 'array', 'boundary_id', /^BND-[0-9]{6}$/, 'system-boundary', ['boundary_id', 'name', 'inside', 'outside', 'external_actors', ...MATERIAL_REFS]),
        descriptor('/responsibilities', 'array', 'responsibility_id', /^RSP-[0-9]{6}$/, 'responsibility', ['responsibility_id', 'owner_id', 'statement', ...MATERIAL_REFS]),
        descriptor('/interfaces', 'array', 'interface_id', /^IFC-[0-9]{6}$/, 'interface-contract', ['interface_id', 'provider_id', 'consumer_ids', 'direction', 'protocol', 'contract', 'errors', 'compatibility', ...MATERIAL_REFS]),
        descriptor('/data_ownership', 'array', 'data_id', /^DAT-[0-9]{6}$/, 'data-ownership', ['data_id', 'authoritative_owner_id', 'authoritative_store_id', 'write_authority', 'readers', 'creation', 'mutation_rules', 'retention', 'access_controls', ...MATERIAL_REFS]),
        descriptor('/runtime_topology', 'array', 'topology_id', /^TOP-[0-9]{6}$/, 'runtime-topology', ['topology_id', 'runtime', 'nodes', 'connections', 'trust_zone_ids', ...MATERIAL_REFS]),
        descriptor('/runtime_topology/*/nodes', 'array', 'node_id', /^NOD-[0-9]{6}$/, 'runtime-node', ['node_id', 'name', 'runtime', 'responsibility_ids', 'deployment_id']),
        descriptor('/quality_scenarios', 'array', 'quality_id', /^QLT-[0-9]{6}$/, 'quality-contract', ['quality_id', 'stimulus', 'source', 'environment', 'artifact', 'response', 'measure', ...MATERIAL_REFS]),
        descriptor('/failure_handling', 'array', 'failure_id', /^FLR-[0-9]{6}$/, 'failure-handling', ['failure_id', 'condition', 'detection', 'containment', 'recovery', 'recovery_objective', ...MATERIAL_REFS]),
        descriptor('/security_boundaries', 'array', 'security_id', /^SEC-[0-9]{6}$/, 'security-boundary', ['security_id', 'trust_zone_id', 'threat', 'control', 'enforcement_point', 'verification', ...MATERIAL_REFS]),
        descriptor('/deployment', 'array', 'deployment_id', /^DEP-[0-9]{6}$/, 'deployment', ['deployment_id', 'environment', 'artifact', 'strategy', 'migration', 'rollback_trigger', 'rollback_procedure', ...MATERIAL_REFS]),
        descriptor('/observability', 'array', 'observation_id', /^OBS-[0-9]{6}$/, 'observability', ['observation_id', 'signal', 'instrumentation', 'owner_id', 'alert_condition', 'runbook', ...MATERIAL_REFS]),
        descriptor('/risks', 'array', 'risk_id', /^RSK-[0-9]{6}$/, 'risk', ['risk_id', 'condition', 'impact', 'likelihood', 'mitigation', 'owner_id', ...MATERIAL_REFS]),
        descriptor('/decisions', 'array', 'decision_id', /^DEC-[0-9]{6}$/, 'decision', [...DECISION_KEYS]),
        descriptor('/blocking_unknowns', 'array', 'unknown_id', /^UNK-[0-9]{6}$/, 'blocking-unknown', ['unknown_id', 'question', 'evidence_needed', 'affected_record_ids', 'resolution_owner', ...MATERIAL_REFS]),
      ],
    },
    'high-level-design': {
      heading: 'Machine High-Level Design',
      contractVersion: '1.0',
      machineIdentity: '/high_level_design_id',
      rootKeys: [
        'schema_version', 'artifact_type', 'high_level_design_id',
        'upstream_artifacts', 'id_ledger', 'evidence_sources', 'components',
        'dependencies', 'interface_allocations', 'data_ownership_refs',
        'data_flows', 'sequences', 'requirement_coverage',
        'responsibility_coverage', 'decisions', 'blocking_unknowns',
      ],
      records: [
        descriptor('/evidence_sources', 'array', 'source_id', /^SRC-[0-9]{6}$/, 'evidence-source', ['source_id', 'kind', 'artifact_id', 'locator', 'content_hash']),
        descriptor('/components', 'array', 'component_id', /^CMP-[0-9]{6}$/, 'component', ['component_id', 'name', 'purpose', 'responsibilities', ...MATERIAL_REFS]),
        descriptor('/components/*/responsibilities', 'array', 'component_responsibility_id', /^CRS-[0-9]{6}$/, 'component-responsibility', ['component_responsibility_id', 'statement', 'architecture_responsibility_refs']),
        descriptor('/dependencies', 'array', 'dependency_id', /^DEP-[0-9]{6}$/, 'dependency', ['dependency_id', 'consumer_component_id', 'provider_component_id', 'direction', 'rationale', 'interface_allocation_id', ...MATERIAL_REFS]),
        descriptor('/interface_allocations', 'array', 'interface_allocation_id', /^IAL-[0-9]{6}$/, 'interface-allocation', ['interface_allocation_id', 'dependency_id', 'architecture_interface_ref', 'provider_component_id', 'consumer_component_id', 'contract_responsibility', ...MATERIAL_REFS]),
        descriptor('/data_ownership_refs', 'array', 'data_ownership_ref_id', /^DOR-[0-9]{6}$/, 'data-ownership-reference', ['data_ownership_ref_id', 'architecture_data_ref', 'owner_component_id', 'writer_component_ids', 'reader_component_ids', ...MATERIAL_REFS]),
        descriptor('/data_flows', 'array', 'data_flow_id', /^DFL-[0-9]{6}$/, 'data-flow', ['data_flow_id', 'name', 'data_ownership_ref_ids', 'hops', ...MATERIAL_REFS]),
        descriptor('/data_flows/*/hops', 'array', 'hop_id', /^HOP-[0-9]{6}$/, 'data-flow-hop', ['hop_id', 'ordinal', 'from_component_id', 'to_component_id', 'interface_allocation_id']),
        descriptor('/sequences', 'array', 'sequence_id', /^SEQ-[0-9]{6}$/, 'sequence', ['sequence_id', 'name', 'trigger', 'participant_component_ids', 'steps', 'failure_branches', ...MATERIAL_REFS]),
        descriptor('/sequences/*/steps', 'array', 'step_id', /^STP-[0-9]{6}$/, 'sequence-step', ['step_id', 'ordinal', 'caller_component_id', 'callee_component_id', 'interface_allocation_id', 'request', 'response', 'failure_branch_ids']),
        descriptor('/sequences/*/failure_branches', 'array', 'failure_branch_id', /^FBR-[0-9]{6}$/, 'failure-branch', ['failure_branch_id', 'from_step_id', 'condition', 'handler_component_id', 'action', 'outcome']),
        descriptor('/decisions', 'array', 'decision_id', /^DEC-[0-9]{6}$/, 'decision', [...DECISION_KEYS]),
        descriptor('/blocking_unknowns', 'array', 'unknown_id', /^UNK-[0-9]{6}$/, 'blocking-unknown', ['unknown_id', 'question', 'evidence_needed', 'affected_record_ids', 'resolution_owner', ...MATERIAL_REFS]),
      ],
    },
    'detailed-design': {
      heading: 'Machine Detailed Design',
      contractVersion: '1.0',
      machineIdentity: '/detailed_design_id',
      rootKeys: [
        'schema_version', 'artifact_type', 'detailed_design_id',
        'upstream_artifacts', 'id_ledger', 'evidence_sources', 'source_layout',
        'files', 'symbols', 'signatures', 'behaviors', 'state_transitions',
        'error_mappings', 'transactions', 'dependency_changes',
        'security_changes', 'observability_changes', 'migrations',
        'concurrency_policies', 'requirement_coverage',
        'responsibility_coverage', 'decisions', 'blocking_unknowns',
      ],
      records: [
        descriptor('/evidence_sources', 'array', 'source_id', /^SRC-[0-9]{6}$/, 'evidence-source', ['source_id', 'kind', 'artifact_id', 'locator', 'content_hash']),
        descriptor('/source_layout', 'single', 'layout_id', /^LAY-[0-9]{6}$/, 'source-layout', ['layout_id', 'manifest_path', 'approved_new_file_roots', ...DLD_REFS]),
        descriptor('/files', 'array', 'file_id', /^FIL-[0-9]{6}$/, 'file-change', ['file_id', 'path', 'change_kind', 'source_layout_id', 'symbol_ids', ...DLD_REFS]),
        descriptor('/symbols', 'array', 'symbol_id', /^SYM-[0-9]{6}$/, 'symbol-change', ['symbol_id', 'file_id', 'qualified_name', 'symbol_kind', 'change_kind', 'signature_id', 'behavior_ids', 'transaction_ids', 'concurrency_ids', ...DLD_REFS]),
        descriptor('/signatures', 'array', 'signature_id', /^SIG-[0-9]{6}$/, 'signature', ['signature_id', 'symbol_id', 'inputs', 'outputs', 'throws', ...DLD_REFS]),
        descriptor('/behaviors', 'array', 'behavior_id', /^BEH-[0-9]{6}$/, 'behavior', ['behavior_id', 'symbol_id', 'preconditions', 'postconditions', 'invariants', 'algorithm', 'state_transition_ids', 'error_mapping_ids', ...DLD_REFS]),
        descriptor('/state_transitions', 'array', 'transition_id', /^STA-[0-9]{6}$/, 'state-transition', ['transition_id', 'symbol_id', 'from_state', 'event', 'guard', 'to_state', 'side_effects', ...DLD_REFS]),
        descriptor('/error_mappings', 'array', 'error_id', /^ERR-[0-9]{6}$/, 'error-mapping', ['error_id', 'symbol_id', 'condition', 'internal_error', 'external_error', 'retryable', 'recovery', ...DLD_REFS]),
        descriptor('/transactions', 'array', 'transaction_id', /^TXN-[0-9]{6}$/, 'transaction-rule', ['transaction_id', 'symbol_ids', 'boundary', 'isolation', 'atomicity', 'idempotency', 'commit_condition', 'rollback', ...DLD_REFS]),
        descriptor('/dependency_changes', 'array', 'dependency_id', /^DEP-[0-9]{6}$/, 'dependency-change', ['dependency_id', 'manifest_path', 'change_kind', 'package_name', 'from_version', 'to_version', 'reason', 'symbol_ids', ...DLD_REFS]),
        descriptor('/security_changes', 'array', 'security_id', /^SEC-[0-9]{6}$/, 'security-boundary', ['security_id', 'enforcement_file_id', 'enforcement_symbol_id', 'threat', 'control', 'verification', ...DLD_REFS]),
        descriptor('/observability_changes', 'array', 'observation_id', /^OBS-[0-9]{6}$/, 'observability-change', ['observation_id', 'instrumentation_file_id', 'instrumentation_symbol_id', 'signal', 'fields', 'privacy', 'alert_condition', 'runbook', ...DLD_REFS]),
        descriptor('/migrations', 'array', 'migration_id', /^MIG-[0-9]{6}$/, 'migration-rule', ['migration_id', 'migration_file_id', 'target_ids', 'preconditions', 'forward_algorithm', 'compatibility_window', 'rollback_trigger', 'rollback_algorithm', 'verification', ...DLD_REFS]),
        descriptor('/concurrency_policies', 'array', 'concurrency_id', /^CON-[0-9]{6}$/, 'concurrency-rule', ['concurrency_id', 'scope_symbol_ids', 'mode', 'strategy', 'ordering', 'conflict_detection', 'retry', 'deadlock_handling', ...DLD_REFS]),
        descriptor('/decisions', 'array', 'decision_id', /^DEC-[0-9]{6}$/, 'decision', [...DECISION_KEYS]),
        descriptor('/blocking_unknowns', 'array', 'unknown_id', /^UNK-[0-9]{6}$/, 'blocking-unknown', ['unknown_id', 'question', 'evidence_needed', 'affected_record_ids', 'resolution_owner', ...DLD_REFS]),
      ],
    },
    'test-spec': {
      heading: 'Machine Test Spec',
      contractVersion: '1.0',
      machineIdentity: '/test_spec_id',
      rootKeys: [
        'schema_version', 'artifact_type', 'test_spec_id',
        'upstream_artifacts', 'id_ledger', 'evidence_sources', 'fixtures',
        'schedule_fixtures', 'fault_injections', 'cases', 'coverage',
        'decisions', 'blocking_unknowns',
      ],
      records: [
        descriptor('/evidence_sources', 'array', 'source_id', /^SRC-[0-9]{6}$/, 'evidence-source', ['source_id', 'kind', 'artifact_id', 'locator', 'content_hash']),
        descriptor('/fixtures', 'array', 'fixture_id', /^FIX-[0-9]{6}$/, 'fixture', ['fixture_id', 'name', 'kind', 'locator', 'integrity_hash', 'source_refs']),
        descriptor('/schedule_fixtures', 'array', 'schedule_id', /^SCH-[0-9]{6}$/, 'schedule-fixture', ['schedule_id', 'name', 'participants', 'interleaving', 'barriers', 'source_refs']),
        descriptor('/fault_injections', 'array', 'fault_id', /^FLT-[0-9]{6}$/, 'fault-injection', ['fault_id', 'injection_point', 'trigger', 'failure_mode', 'reset', 'source_refs']),
        descriptor('/cases', 'array', 'case_id', /^TCS-[0-9]{6}$/, 'test-case', ['case_id', 'name', 'target', 'level', 'command', 'red_observation', 'configuration', 'setup', 'action', 'oracle', 'teardown', 'fixture_refs', 'schedule_fixture_refs', 'fault_injection_refs', 'behavior_refs', 'failure_branch_refs', 'concurrency_rule_refs', 'security_boundary_refs', 'migration_rule_refs', 'rollback_rule_refs', 'determinism', 'evidence', 'source_refs', 'requirement_refs']),
        descriptor('/cases/*/setup', 'array', 'step_id', /^STP-[0-9]{6}$/, 'step', ['step_id', 'sequence', 'operation', 'inputs']),
        descriptor('/cases/*/teardown', 'array', 'step_id', /^STP-[0-9]{6}$/, 'step', ['step_id', 'sequence', 'operation', 'inputs']),
        descriptor('/decisions', 'array', 'decision_id', /^DEC-[0-9]{6}$/, 'decision', [...DECISION_KEYS]),
        descriptor('/blocking_unknowns', 'array', 'unknown_id', /^UNK-[0-9]{6}$/, 'blocking-unknown', ['unknown_id', 'question', 'evidence_needed', 'affected_case_ids', 'resolution_owner', 'source_refs', 'requirement_refs']),
      ],
    },
    'execution-plan': {
      heading: 'Machine Execution Plan',
      contractVersion: '1.0',
      machineIdentity: '/execution_plan_id',
      rootKeys: [
        'schema_version', 'artifact_type', 'execution_plan_id',
        'upstream_artifacts', 'id_ledger', 'evidence_sources', 'tasks',
        'coverage', 'blocking_unknowns',
      ],
      records: [
        descriptor('/evidence_sources', 'array', 'source_id', /^SRC-[0-9]{6}$/, 'evidence-source', ['source_id', 'kind', 'artifact_id', 'locator', 'content_hash']),
        descriptor('/tasks', 'array', 'task_id', /^TSK-[0-9]{6}$/, 'task', ['artifact_id', 'task_id', 'title', 'dependency_ids', 'upstream_bindings', 'preconditions', 'authorized_writes', 'red', 'green', 'verifications', 'resource_claims', 'rollback', 'completion_evidence', 'source_refs', 'requirement_refs', 'design_refs', 'test_refs']),
        descriptor('/blocking_unknowns', 'array', 'unknown_id', /^UNK-[0-9]{6}$/, 'blocking-unknown', ['unknown_id', 'question', 'evidence_needed', 'affected_task_ids', 'resolution_owner', 'source_refs', 'requirement_refs']),
      ],
    },
    'increment-intent': {
      heading: 'Machine Increment Intent',
      contractVersion: '1.0',
      machineIdentity: null,
      rootKeys: [
        'schema_version', 'artifact_type', 'intent', 'non_goals',
        'impact_probe', 'track_decision', 'acceptance', 'decisions',
        'blocking_questions',
      ],
      records: [
        descriptor('/acceptance', 'array', 'acceptance_id', /^ACC-[0-9]{6}$/, 'acceptance-criterion', ['acceptance_id', 'given', 'when', 'then']),
        descriptor('/decisions', 'array', 'decision_id', /^DEC-[0-9]{6}$/, 'decision', [...DECISION_KEYS]),
        descriptor('/blocking_questions', 'array', 'question_id', /^BQ-[0-9]{6}$/, 'blocking-question', ['question_id', 'question', 'reason', 'fact_refs']),
      ],
    },
    'increment-design': {
      heading: 'Machine Increment Design',
      contractVersion: '1.0',
      machineIdentity: null,
      rootKeys: [
        'schema_version', 'artifact_type', 'upstream_refs', 'delta_scope',
        'red_bindings', 'decisions', 'blocking_questions',
      ],
      records: [
        descriptor('/decisions', 'array', 'decision_id', /^DEC-[0-9]{6}$/, 'decision', [...DECISION_KEYS]),
        descriptor('/blocking_questions', 'array', 'question_id', /^BQ-[0-9]{6}$/, 'blocking-question', ['question_id', 'question', 'affected_acceptance_ids', 'fact_refs']),
      ],
    },
  };
}

function deepFreeze(value, seen = new Set()) {
  if (value === null || typeof value !== 'object' || seen.has(value)) return value;
  seen.add(value);
  for (const key of Reflect.ownKeys(value)) deepFreeze(value[key], seen);
  return Object.freeze(value);
}

export const CATALOG_PROJECTOR_REGISTRY = deepFreeze(registrySource());

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function assertValidUnicode(value, path) {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code >= 0xd800 && code <= 0xdbff) {
      const low = value.charCodeAt(index + 1);
      if (!(low >= 0xdc00 && low <= 0xdfff)) {
        throw new TypeError(`Invalid Unicode surrogate at ${path}`);
      }
      index += 1;
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      throw new TypeError(`Invalid Unicode surrogate at ${path}`);
    }
  }
}

function ownEnumerableDataEntries(value, path) {
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) {
    throw new TypeError(`JCS object at ${path} must be ordinary`);
  }
  const entries = [];
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key !== 'string') {
      throw new TypeError(`JCS object at ${path} cannot have symbol keys`);
    }
    assertValidUnicode(key, `${path} key`);
    const property = Object.getOwnPropertyDescriptor(value, key);
    if (!property?.enumerable || !Object.hasOwn(property, 'value')) {
      throw new TypeError(`JCS object at ${path} must use enumerable data properties`);
    }
    entries.push([key, property.value]);
  }
  return entries;
}

function jcsValue(value, path, ancestors) {
  if (value === null) return 'null';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'string') {
    assertValidUnicode(value, path);
    return JSON.stringify(value);
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new TypeError(`JCS number at ${path} must be finite`);
    }
    return JSON.stringify(value);
  }
  if (typeof value !== 'object') {
    throw new TypeError(`Unsupported JCS value at ${path}`);
  }
  if (ancestors.has(value)) throw new TypeError(`Cyclic JCS value at ${path}`);
  ancestors.add(value);
  try {
    if (Array.isArray(value)) {
      if (Object.getPrototypeOf(value) !== Array.prototype) {
        throw new TypeError(`JCS array at ${path} must be ordinary`);
      }
      const keys = Reflect.ownKeys(value);
      if (keys.length !== value.length + 1 || keys.at(-1) !== 'length') {
        throw new TypeError(`JCS array at ${path} must be dense`);
      }
      const items = [];
      for (let index = 0; index < value.length; index += 1) {
        if (keys[index] !== String(index)) {
          throw new TypeError(`JCS array at ${path} must be dense`);
        }
        const property = Object.getOwnPropertyDescriptor(value, String(index));
        if (!property?.enumerable || !Object.hasOwn(property, 'value')) {
          throw new TypeError(`JCS array at ${path} must use data elements`);
        }
        items.push(jcsValue(property.value, `${path}/${index}`, ancestors));
      }
      return `[${items.join(',')}]`;
    }
    const entries = ownEnumerableDataEntries(value, path)
      .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0));
    return `{${entries.map(([key, item]) => (
      `${JSON.stringify(key)}:${jcsValue(item, `${path}/${key}`, ancestors)}`
    )).join(',')}}`;
  } finally {
    ancestors.delete(value);
  }
}

export function canonicalizeJcs(value) {
  return jcsValue(value, '$', new Set());
}

export function canonicalizeJcsBytes(value) {
  return new TextEncoder().encode(canonicalizeJcs(value));
}

class StrictJsonParser {
  constructor(source) {
    this.source = source;
    this.index = 0;
    this.nodes = 0;
  }

  parse() {
    this.skipWhitespace();
    const value = this.parseValue(0);
    this.skipWhitespace();
    if (this.index !== this.source.length) this.invalid();
    return value;
  }

  invalid() {
    throw new SyntaxError('invalid JSON');
  }

  current() {
    return this.source[this.index];
  }

  skipWhitespace() {
    while (' \n\r\t'.includes(this.current())) this.index += 1;
  }

  parseValue(depth) {
    this.nodes += 1;
    if (this.nodes > MAX_JSON_NODES) {
      throw new JsonResourceLimitError('Machine JSON exceeds the node limit');
    }
    const character = this.current();
    if (character === '{') return this.parseObject(depth);
    if (character === '[') return this.parseArray(depth);
    if (character === '"') return this.parseString();
    if (character === '-' || this.isDigit(character)) return this.parseNumber();
    if (character === 't') return this.parseLiteral('true', true);
    if (character === 'f') return this.parseLiteral('false', false);
    if (character === 'n') return this.parseLiteral('null', null);
    return this.invalid();
  }

  parseObject(depth) {
    if (depth >= MAX_JSON_DEPTH) {
      throw new JsonResourceLimitError('Machine JSON exceeds the nesting depth');
    }
    this.index += 1;
    this.skipWhitespace();
    const value = {};
    const keys = new Set();
    let entries = 0;
    if (this.current() === '}') {
      this.index += 1;
      return value;
    }
    while (true) {
      if (this.current() !== '"') this.invalid();
      const key = this.parseString();
      if (keys.has(key)) throw new DuplicateObjectKeyError();
      keys.add(key);
      entries += 1;
      if (entries > MAX_CONTAINER_ENTRIES) {
        throw new JsonResourceLimitError('Machine JSON exceeds the member limit');
      }
      this.skipWhitespace();
      if (this.current() !== ':') this.invalid();
      this.index += 1;
      this.skipWhitespace();
      const item = this.parseValue(depth + 1);
      Object.defineProperty(value, key, {
        configurable: true,
        enumerable: true,
        value: item,
        writable: true,
      });
      this.skipWhitespace();
      if (this.current() === '}') {
        this.index += 1;
        return value;
      }
      if (this.current() !== ',') this.invalid();
      this.index += 1;
      this.skipWhitespace();
    }
  }

  parseArray(depth) {
    if (depth >= MAX_JSON_DEPTH) {
      throw new JsonResourceLimitError('Machine JSON exceeds the nesting depth');
    }
    this.index += 1;
    this.skipWhitespace();
    const value = [];
    if (this.current() === ']') {
      this.index += 1;
      return value;
    }
    while (true) {
      if (value.length >= MAX_CONTAINER_ENTRIES) {
        throw new JsonResourceLimitError('Machine JSON exceeds the entry limit');
      }
      value.push(this.parseValue(depth + 1));
      this.skipWhitespace();
      if (this.current() === ']') {
        this.index += 1;
        return value;
      }
      if (this.current() !== ',') this.invalid();
      this.index += 1;
      this.skipWhitespace();
    }
  }

  parseString() {
    this.index += 1;
    let value = '';
    while (this.index < this.source.length) {
      const character = this.current();
      const code = this.source.charCodeAt(this.index);
      if (character === '"') {
        this.index += 1;
        return value;
      }
      if (character === '\\') {
        value += this.parseEscape();
        continue;
      }
      if (code < 0x20) this.invalid();
      if (code >= 0xd800 && code <= 0xdbff) {
        const low = this.source.charCodeAt(this.index + 1);
        if (!(low >= 0xdc00 && low <= 0xdfff)) this.invalid();
        value += this.source.slice(this.index, this.index + 2);
        this.index += 2;
        continue;
      }
      if (code >= 0xdc00 && code <= 0xdfff) this.invalid();
      value += character;
      this.index += 1;
    }
    return this.invalid();
  }

  parseEscape() {
    this.index += 1;
    const character = this.current();
    const escapes = {
      '"': '"', '\\': '\\', '/': '/', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t',
    };
    if (Object.hasOwn(escapes, character)) {
      this.index += 1;
      return escapes[character];
    }
    if (character !== 'u') return this.invalid();
    const first = this.parseUnicodeEscape();
    if (first >= 0xd800 && first <= 0xdbff) {
      if (this.current() !== '\\' || this.source[this.index + 1] !== 'u') {
        return this.invalid();
      }
      this.index += 1;
      const second = this.parseUnicodeEscape();
      if (second < 0xdc00 || second > 0xdfff) return this.invalid();
      return String.fromCharCode(first, second);
    }
    if (first >= 0xdc00 && first <= 0xdfff) return this.invalid();
    return String.fromCharCode(first);
  }

  parseUnicodeEscape() {
    if (this.current() !== 'u') return this.invalid();
    this.index += 1;
    let value = 0;
    for (let offset = 0; offset < 4; offset += 1) {
      const digit = this.hexValue(this.current());
      if (digit === -1) return this.invalid();
      value = (value * 16) + digit;
      this.index += 1;
    }
    return value;
  }

  parseNumber() {
    const start = this.index;
    if (this.current() === '-') this.index += 1;
    if (this.current() === '0') {
      this.index += 1;
      if (this.isDigit(this.current())) this.invalid();
    } else {
      if (!this.isOneToNine(this.current())) this.invalid();
      this.index += 1;
      while (this.isDigit(this.current())) this.index += 1;
    }
    if (this.current() === '.') {
      this.index += 1;
      if (!this.isDigit(this.current())) this.invalid();
      while (this.isDigit(this.current())) this.index += 1;
    }
    if (this.current() === 'e' || this.current() === 'E') {
      this.index += 1;
      if (this.current() === '+' || this.current() === '-') this.index += 1;
      if (!this.isDigit(this.current())) this.invalid();
      while (this.isDigit(this.current())) this.index += 1;
    }
    const value = Number(this.source.slice(start, this.index));
    if (!Number.isFinite(value)) this.invalid();
    return value;
  }

  parseLiteral(token, value) {
    if (this.source.slice(this.index, this.index + token.length) !== token) {
      return this.invalid();
    }
    this.index += token.length;
    return value;
  }

  isDigit(character) {
    return character >= '0' && character <= '9';
  }

  isOneToNine(character) {
    return character >= '1' && character <= '9';
  }

  hexValue(character) {
    if (character >= '0' && character <= '9') return character.charCodeAt(0) - 48;
    if (character >= 'a' && character <= 'f') return character.charCodeAt(0) - 87;
    if (character >= 'A' && character <= 'F') return character.charCodeAt(0) - 55;
    return -1;
  }
}

function assertExactKeys(value, expected, label) {
  if (
    value === null
    || typeof value !== 'object'
    || Array.isArray(value)
    || Object.getPrototypeOf(value) !== Object.prototype
  ) {
    throw new TypeError(`${label} must be an ordinary object`);
  }
  const actual = Reflect.ownKeys(value);
  if (
    actual.length !== expected.length
    || actual.some((key) => typeof key !== 'string' || !expected.includes(key))
  ) {
    throw new Error(`${label} has an invalid closed shape`);
  }
  for (const key of expected) ownDataValue(value, key, label);
}

function assertConsistentLineEndings(source) {
  if (/\r(?!\n)/.test(source)) {
    throw new Error('Machine Markdown uses an invalid line ending');
  }
  if (source.includes('\r\n') && /(^|[^\r])\n/.test(source)) {
    throw new Error('Machine Markdown cannot mix LF and CRLF line endings');
  }
}

function headingText(node) {
  let result = '';
  for (let child = node.firstChild; child !== null; child = child.next) {
    if (typeof child.literal === 'string') result += child.literal;
  }
  return result;
}

function extractMachineJson(body, heading) {
  const rawLines = body.split(/\r?\n/);
  const line = (index) => rawLines[index];
  const candidates = [];
  const document = new commonmark.Parser().parse(body);
  const walker = document.walker();
  let event;
  while ((event = walker.next()) !== null) {
    if (
      event.entering
      && event.node.type === 'heading'
      && /^Machine\b/i.test(headingText(event.node).trim())
    ) candidates.push(event.node);
  }
  if (candidates.length !== 1) {
    throw new Error(`Artifact must contain one exact unindented ## ${heading} heading`);
  }
  const headingNode = candidates[0];
  const headingIndex = headingNode.sourcepos[0][0] - 1;
  if (
    headingNode.parent !== document
    || headingNode.level !== 2
    || line(headingIndex) !== `## ${heading}`
  ) {
    throw new Error(`Artifact must contain one exact unindented ## ${heading} heading`);
  }
  const blockNode = headingNode.next;
  if (blockNode === null || blockNode.type !== 'code_block') {
    throw new Error('Machine heading must have a CommonMark fenced-code sibling');
  }
  const openIndex = blockNode.sourcepos[0][0] - 1;
  for (let index = headingIndex + 1; index < openIndex; index += 1) {
    if (!/^[ \t]*$/.test(line(index))) {
      throw new Error('Machine heading and fenced block may contain only blank lines');
    }
  }
  if (blockNode.info !== 'json' || line(openIndex) !== '```json') {
    throw new Error('Machine heading must be followed only by blank lines and an unindented json fence');
  }
  const closeIndex = blockNode.sourcepos[1][0] - 1;
  if (closeIndex <= openIndex || line(closeIndex) !== '```') {
    throw new Error('Machine JSON fence is not closed by one exact unindented fence');
  }
  const payload = rawLines.slice(openIndex + 1, closeIndex).join('\n');
  if (Buffer.byteLength(payload, 'utf8') > MAX_MACHINE_JSON_BYTES) {
    throw new JsonResourceLimitError('Machine JSON exceeds the byte limit');
  }
  return payload;
}

function parseMachine(payload) {
  try {
    const value = new StrictJsonParser(payload).parse();
    if (value === null || typeof value !== 'object' || Array.isArray(value)) {
      throw new TypeError('Machine JSON root must be an object');
    }
    return value;
  } catch (error) {
    if (error instanceof DuplicateObjectKeyError) {
      throw new Error('Machine JSON contains a duplicate object key');
    }
    if (error instanceof JsonResourceLimitError || error instanceof TypeError) {
      throw error;
    }
    throw new Error('Machine JSON is invalid');
  }
}

function ownDataValue(object, key, label) {
  const property = Object.getOwnPropertyDescriptor(object, key);
  if (
    property === undefined
    || !property.enumerable
    || !Object.hasOwn(property, 'value')
  ) {
    throw new TypeError(`${label}.${key} must be an enumerable data property`);
  }
  return property.value;
}

function assertStringArray(value, label, { unique = false } = {}) {
  if (Object.getPrototypeOf(value) !== Array.prototype) {
    throw new TypeError(`${label} must be an ordinary string array`);
  }
  const keys = Reflect.ownKeys(value);
  if (keys.length !== value.length + 1 || keys.at(-1) !== 'length') {
    throw new TypeError(`${label} must be a dense ordinary string array`);
  }
  const result = [];
  for (let index = 0; index < value.length; index += 1) {
    if (keys[index] !== String(index)) {
      throw new TypeError(`${label} must be a dense ordinary string array`);
    }
    const item = ownDataValue(value, String(index), label);
    if (typeof item !== 'string' || item.length === 0) {
      throw new TypeError(`${label} must be a nonempty string array`);
    }
    result.push(item);
  }
  if (unique && new Set(result).size !== result.length) {
    throw new Error(`${label} must contain unique values`);
  }
  return result;
}

function equalJson(left, right) {
  return canonicalizeJcs(left) === canonicalizeJcs(right);
}

function validateManifestNode(node) {
  if (
    node === null
    || typeof node !== 'object'
    || Array.isArray(node)
    || Object.getPrototypeOf(node) !== Object.prototype
  ) {
    throw new TypeError('Registered node snapshot must be an ordinary object');
  }
  const keys = Reflect.ownKeys(node);
  if (
    keys.length !== NODE_KEYS.length
    || keys.some((key) => typeof key !== 'string' || !NODE_KEYS.includes(key))
  ) throw new Error('Registered node snapshot has an invalid closed shape');
  const snapshot = {};
  for (const key of NODE_KEYS) {
    snapshot[key] = ownDataValue(node, key, 'Registered node snapshot');
  }
  for (const key of ['artifact_id', 'artifact_type', 'status', 'path']) {
    if (typeof snapshot[key] !== 'string' || snapshot[key].length === 0) {
      throw new TypeError(`Registered node snapshot ${key} must be a nonempty string`);
    }
  }
  if (
    typeof snapshot.content_hash !== 'string'
    || !HASH_PATTERN.test(snapshot.content_hash)
  ) {
    throw new Error('Registered content hash is invalid');
  }
  for (const relation of RELATION_KEYS) {
    snapshot[relation] = assertStringArray(
      snapshot[relation],
      `Registered ${relation}`,
      { unique: true },
    );
  }
  try {
    structuredClone(node);
  } catch {
    throw new TypeError('Registered node snapshot must not be a Proxy');
  }
  return deepFreeze(snapshot);
}

function validateFrontmatter(attributes, node, manifestProjectId) {
  assertExactKeys(attributes, FRONTMATTER_KEYS, 'Artifact frontmatter');
  if (attributes.schema_version !== '1.0') {
    throw new Error('Artifact frontmatter schema version is unsupported');
  }
  if (attributes.artifact_id !== node.artifact_id) {
    throw new Error('Frontmatter artifact_id disagrees with registered identity');
  }
  if (attributes.artifact_type !== node.artifact_type) {
    throw new Error('Frontmatter artifact_type disagrees with registered identity');
  }
  if (attributes.project_id !== manifestProjectId) {
    throw new Error('Frontmatter project_id disagrees with Manifest project');
  }
  if (typeof attributes.status !== 'string' || attributes.status.length === 0) {
    throw new Error('Frontmatter declared status is invalid');
  }
  if (!ARTIFACT_STATUSES.has(attributes.status)) {
    throw new Error('Frontmatter declared status is unsupported');
  }
  if (!DECLARED_STATUS_POLICY[node.artifact_type]?.has(attributes.status)) {
    throw new Error('Frontmatter declared status is invalid for its artifact type');
  }
  if (!ARTIFACT_STATUSES.has(node.status)) {
    throw new Error('Registered effective status is unsupported');
  }
  for (const relation of RELATION_KEYS) {
    const declared = assertStringArray(
      attributes[relation],
      `Frontmatter ${relation}`,
      { unique: true },
    );
    if (!equalJson(declared, node[relation])) {
      throw new Error(`Frontmatter relation ${relation} disagrees with registered node`);
    }
  }
}

function valueAtPointer(root, pointer) {
  if (pointer === '') return root;
  let value = root;
  for (const raw of pointer.slice(1).split('/')) {
    const token = raw.replace(/~1/g, '/').replace(/~0/g, '~');
    if (value === null || typeof value !== 'object' || !Object.hasOwn(value, token)) {
      return undefined;
    }
    value = value[token];
  }
  return value;
}

function validateMachine(machine, config, node, declaredStatus) {
  const artifactType = node.artifact_type;
  const artifactId = node.artifact_id;
  assertExactKeys(machine, config.rootKeys, `${artifactType} Machine root`);
  if (artifactType === 'project-profile') {
    const errors = validateProjectProfile(machine);
    if (errors.length > 0) {
      throw new Error(`Machine Profile validation failed: ${errors.join('; ')}`);
    }
    return;
  }
  if (artifactType === 'requirements') {
    const errors = validateRequirements(machine);
    if (errors.length > 0) {
      throw new Error(`Machine Requirements validation failed: ${errors.join('; ')}`);
    }
  } else {
    if (machine.schema_version !== config.contractVersion) {
      throw new Error(`${artifactType} Machine schema version is unsupported`);
    }
    if (machine.artifact_type !== artifactType) {
      throw new Error(`${artifactType} Machine artifact_type is invalid`);
    }
  }
  if (config.machineIdentity !== null) {
    const identity = valueAtPointer(machine, config.machineIdentity);
    if (identity !== artifactId) {
      throw new Error(`${artifactType} Machine identity disagrees with frontmatter`);
    }
  }
  if (artifactType === 'execution-plan') {
    validateExecutionPlanProjectionShape(machine);
  }
  if (artifactType === 'increment-intent') {
    validateIncrementIntentProjectionShape(machine, declaredStatus);
  }
  if (artifactType === 'increment-design') {
    validateIncrementDesignProjectionShape(machine, node, declaredStatus);
  }
  if (Object.hasOwn(DECISION_BEARING_LABELS, artifactType)) {
    validateUniqueDecisions(
      machine.decisions,
      `${DECISION_BEARING_LABELS[artifactType]} decision`,
      { minimum: 0 },
    );
  }
}

function assertMachineArray(value, label) {
  if (!Array.isArray(value)) throw new TypeError(`${label} must be an array`);
}

function validateExecutionPlanProjectionShape(machine) {
  assertMachineArray(machine.upstream_artifacts, 'Execution Plan upstream_artifacts');
  assertMachineArray(machine.evidence_sources, 'Execution Plan evidence_sources');
  assertMachineArray(machine.tasks, 'Execution Plan tasks');
  assertMachineArray(machine.blocking_unknowns, 'Execution Plan blocking_unknowns');
  if (
    machine.coverage === null
    || typeof machine.coverage !== 'object'
    || Array.isArray(machine.coverage)
  ) throw new TypeError('Execution Plan coverage must be an object');
  assertExactKeys(
    machine.coverage,
    ['requirements', 'designs', 'tests'],
    'Execution Plan coverage',
  );
  for (const domain of ['requirements', 'designs', 'tests']) {
    assertMachineArray(machine.coverage[domain], `Execution Plan coverage.${domain}`);
  }
  for (const [index, task] of machine.tasks.entries()) {
    if (task === null || typeof task !== 'object' || Array.isArray(task)) {
      throw new TypeError(`Execution Plan task ${index} must be an object`);
    }
    if (
      typeof task.artifact_id !== 'string'
      || !/^TASK-[A-Z0-9]+-[0-9]{3}$/.test(task.artifact_id)
    ) {
      throw new Error(`Execution Plan task ${index}.artifact_id is invalid`);
    }
    for (const key of [
      'dependency_ids', 'upstream_bindings', 'preconditions',
      'authorized_writes', 'verifications', 'resource_claims',
      'completion_evidence', 'source_refs', 'requirement_refs', 'design_refs',
      'test_refs',
    ]) {
      assertMachineArray(task[key], `Execution Plan task ${index}.${key}`);
    }
  }
}

function assertDenseArray(value, label, { minimum = 0 } = {}) {
  if (!Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype) {
    throw new TypeError(`${label} must be an ordinary array`);
  }
  const keys = Reflect.ownKeys(value);
  if (keys.length !== value.length + 1 || keys.at(-1) !== 'length') {
    throw new TypeError(`${label} must be a dense ordinary array`);
  }
  for (let index = 0; index < value.length; index += 1) {
    if (keys[index] !== String(index)) {
      throw new TypeError(`${label} must be a dense ordinary array`);
    }
    ownDataValue(value, String(index), label);
  }
  if (value.length < minimum) {
    throw new Error(`${label} must carry at least ${minimum} entries`);
  }
}

function assertNonemptyString(value, label) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new TypeError(`${label} must be a nonempty string`);
  }
}

function assertPatternedId(value, pattern, label) {
  if (typeof value !== 'string' || !pattern.test(value)) {
    throw new Error(`${label} identity is invalid`);
  }
}

function validateDecisionNode(node, label) {
  assertExactKeys(node, DECISION_KEYS, label);
  assertPatternedId(node.decision_id, DECISION_ID_PATTERN, label);
  assertNonemptyString(node.question, `${label} question`);
  assertNonemptyString(node.rationale, `${label} rationale`);
  if (
    typeof node.provenance !== 'string'
    || !DECISION_PROVENANCE.has(node.provenance)
  ) throw new Error(`${label} provenance is unsupported`);
  assertStringArray(node.fact_refs, `${label} fact_refs`, { unique: true });
  for (const reference of node.fact_refs) {
    assertNonemptyString(reference, `${label} fact_refs item`);
  }
  assertDenseArray(node.options, `${label} options`, { minimum: 2 });
  assertNonemptyString(node.chosen, `${label} chosen`);
  const labels = [];
  for (const option of node.options) {
    assertExactKeys(option, ['label', 'rejected_reason'], `${label} option`);
    assertNonemptyString(option.label, `${label} option label`);
    labels.push(option.label);
  }
  if (new Set(labels).size !== labels.length) {
    throw new Error(`${label} options must carry unique labels`);
  }
  if (labels.filter((entry) => entry === node.chosen).length !== 1) {
    throw new Error(`${label} chosen must name exactly one option`);
  }
  for (const option of node.options) {
    if (option.label === node.chosen) {
      if (option.rejected_reason !== null) {
        throw new Error(`${label} option rejected_reason must be null when chosen`);
      }
    } else {
      assertNonemptyString(
        option.rejected_reason,
        `${label} option rejected_reason`,
      );
    }
  }
}

function validateUniqueDecisions(decisions, label, { minimum }) {
  assertDenseArray(decisions, `${label}s`, { minimum });
  const decisionIds = new Set();
  for (const decision of decisions) {
    validateDecisionNode(decision, label);
    if (decisionIds.has(decision.decision_id)) {
      throw new Error(`${label} identity is duplicated`);
    }
    decisionIds.add(decision.decision_id);
  }
  return decisionIds;
}

function validateIncrementIntentProjectionShape(machine, declaredStatus) {
  assertNonemptyString(machine.intent, 'Increment Intent intent');
  assertStringArray(machine.non_goals, 'Increment Intent non_goals', {
    unique: true,
  });
  for (const nonGoal of machine.non_goals) {
    assertNonemptyString(nonGoal, 'Increment Intent non_goals item');
  }
  if (machine.non_goals.length === 0) {
    throw new Error('Increment Intent non_goals must carry at least one entry');
  }

  assertExactKeys(
    machine.impact_probe,
    INCREMENT_PROBE_DIMENSIONS,
    'Increment Intent impact_probe',
  );
  const trueDimensions = new Set();
  for (const dimension of INCREMENT_PROBE_DIMENSIONS) {
    const triple = machine.impact_probe[dimension];
    assertExactKeys(
      triple,
      ['value', 'state', 'source'],
      'Increment Intent impact_probe triple',
    );
    if (typeof triple.value !== 'boolean') {
      throw new TypeError('Increment Intent impact_probe value must be a boolean');
    }
    if (triple.state !== 'observed') {
      throw new Error('Increment Intent impact_probe state must be observed');
    }
    assertNonemptyString(triple.source, 'Increment Intent impact_probe source');
    if (triple.value) trueDimensions.add(dimension);
  }

  const track = machine.track_decision;
  assertExactKeys(
    track,
    ['value', 'reason', 'decision_ref'],
    'Increment Intent track_decision',
  );
  if (track.value !== 'light' && track.value !== 'full_chain') {
    throw new Error('Increment Intent track_decision value is unsupported');
  }
  const expectedReason = track.value === 'full_chain' ? FULL_CHAIN_REASON : null;
  if (track.reason !== expectedReason) {
    throw new Error('Increment Intent track_decision reason disagrees with its track');
  }

  assertDenseArray(machine.acceptance, 'Increment Intent acceptance', {
    minimum: 1,
  });
  const acceptanceIds = new Set();
  for (const criterion of machine.acceptance) {
    assertExactKeys(
      criterion,
      ['acceptance_id', 'given', 'when', 'then'],
      'Increment Intent acceptance',
    );
    assertPatternedId(
      criterion.acceptance_id,
      ACCEPTANCE_ID_PATTERN,
      'Increment Intent acceptance',
    );
    for (const clause of ['given', 'when', 'then']) {
      assertNonemptyString(
        criterion[clause],
        `Increment Intent acceptance ${clause}`,
      );
    }
    if (acceptanceIds.has(criterion.acceptance_id)) {
      throw new Error('Increment Intent acceptance identity is duplicated');
    }
    acceptanceIds.add(criterion.acceptance_id);
  }

  const decisionIds = validateUniqueDecisions(
    machine.decisions,
    'Increment Intent decision',
    { minimum: 1 },
  );
  if (
    typeof track.decision_ref !== 'string'
    || !decisionIds.has(track.decision_ref)
  ) throw new Error('Increment Intent track_decision decision_ref does not resolve');
  const trackNode = machine.decisions.find(
    (decision) => decision.decision_id === track.decision_ref,
  );
  if (trackNode.chosen !== track.value) {
    throw new Error('Increment Intent track_decision disagrees with its decision');
  }

  assertDenseArray(
    machine.blocking_questions,
    'Increment Intent blocking_questions',
  );
  const questionIds = new Set();
  const blockedDimensions = new Set();
  for (const question of machine.blocking_questions) {
    assertExactKeys(
      question,
      ['question_id', 'question', 'reason', 'fact_refs'],
      'Increment Intent blocking question',
    );
    assertPatternedId(
      question.question_id,
      INCREMENT_QUESTION_ID_PATTERN,
      'Increment Intent blocking question',
    );
    assertNonemptyString(
      question.question,
      'Increment Intent blocking question text',
    );
    if (question.reason !== FULL_CHAIN_REASON) {
      throw new Error('Increment Intent blocking question reason is unsupported');
    }
    assertStringArray(
      question.fact_refs,
      'Increment Intent blocking question fact_refs',
      { unique: true },
    );
    if (
      question.fact_refs.length !== 1
      || !INCREMENT_PROBE_DIMENSIONS.includes(question.fact_refs[0])
    ) {
      throw new Error(
        'Increment Intent blocking question fact_refs must name one probe dimension',
      );
    }
    if (questionIds.has(question.question_id)) {
      throw new Error('Increment Intent blocking question identity is duplicated');
    }
    questionIds.add(question.question_id);
    blockedDimensions.add(question.fact_refs[0]);
  }

  const blocked = machine.blocking_questions.length > 0;
  if (blocked !== (track.value === 'full_chain')) {
    throw new Error(
      'Increment Intent blocking_questions disagree with the track decision',
    );
  }
  if (
    blockedDimensions.size !== machine.blocking_questions.length
    || blockedDimensions.size !== trueDimensions.size
    || [...trueDimensions].some((dimension) => !blockedDimensions.has(dimension))
  ) {
    throw new Error(
      'Increment Intent blocking_questions do not match the true probe dimensions',
    );
  }
  if (declaredStatus !== (blocked ? 'blocked' : 'approval-required')) {
    throw new Error(
      'Increment Intent declared status disagrees with its blocking_questions',
    );
  }
}

function validateIncrementDesignUpstream(machine, node) {
  assertDenseArray(machine.upstream_refs, 'Increment Design upstream_refs');
  if (machine.upstream_refs.length !== INCREMENT_UPSTREAM_POSITIONS.length) {
    throw new Error('Increment Design upstream_refs must bind exactly two artifacts');
  }
  const upstreamIds = [];
  for (const [index, expected] of INCREMENT_UPSTREAM_POSITIONS.entries()) {
    const ref = machine.upstream_refs[index];
    assertExactKeys(
      ref,
      ['artifact_id', 'artifact_type', 'status', 'content_hash'],
      'Increment Design upstream ref',
    );
    if (ref.artifact_type !== expected.artifactType) {
      throw new Error(
        'Increment Design upstream artifact_type is invalid for its position',
      );
    }
    assertPatternedId(
      ref.artifact_id,
      expected.idPattern,
      'Increment Design upstream artifact_id',
    );
    if (ref.status !== expected.status) {
      throw new Error('Increment Design upstream status is invalid for its type');
    }
    if (
      typeof ref.content_hash !== 'string'
      || !HASH_PATTERN.test(ref.content_hash)
    ) throw new Error('Increment Design upstream content hash is invalid');
    upstreamIds.push(ref.artifact_id);
  }
  if (!equalJson(upstreamIds, node.depends_on)) {
    throw new Error(
      'Increment Design upstream_refs disagree with registered depends_on',
    );
  }
}

function validateIncrementDesignProjectionShape(machine, node, declaredStatus) {
  validateIncrementDesignUpstream(machine, node);

  assertDenseArray(machine.delta_scope, 'Increment Design delta_scope', {
    minimum: 1,
  });
  const referenced = new Set();
  const boundaries = new Set();
  for (const entry of machine.delta_scope) {
    assertExactKeys(
      entry,
      ['path', 'symbol', 'change_kind', 'acceptance_refs', 'rationale'],
      'Increment Design delta_scope entry',
    );
    assertSafeRepositoryPath(entry.path, 'Increment Design delta_scope path');
    if (entry.symbol !== null) {
      assertNonemptyString(entry.symbol, 'Increment Design delta_scope symbol');
    }
    if (
      typeof entry.change_kind !== 'string'
      || !INCREMENT_CHANGE_KINDS.has(entry.change_kind)
    ) throw new Error('Increment Design delta_scope change_kind is unsupported');
    assertStringArray(
      entry.acceptance_refs,
      'Increment Design delta_scope acceptance_refs',
      { unique: true },
    );
    if (entry.acceptance_refs.length === 0) {
      throw new Error(
        'Increment Design delta_scope acceptance_refs must name one acceptance',
      );
    }
    for (const reference of entry.acceptance_refs) {
      assertPatternedId(
        reference,
        ACCEPTANCE_ID_PATTERN,
        'Increment Design delta_scope acceptance_refs',
      );
      referenced.add(reference);
    }
    assertNonemptyString(
      entry.rationale,
      'Increment Design delta_scope rationale',
    );
    if (entry.rationale === entry.path) {
      throw new Error(
        'Increment Design delta_scope rationale must not restate its path',
      );
    }
    const boundary = canonicalizeJcs(entry);
    if (boundaries.has(boundary)) {
      throw new Error('Increment Design delta_scope entries must be unique');
    }
    boundaries.add(boundary);
  }

  assertDenseArray(machine.red_bindings, 'Increment Design red_bindings');
  const bound = new Set();
  for (const binding of machine.red_bindings) {
    assertExactKeys(
      binding,
      ['acceptance_id', 'command', 'expected_exit_code', 'red_observation'],
      'Increment Design red binding',
    );
    assertPatternedId(
      binding.acceptance_id,
      ACCEPTANCE_ID_PATTERN,
      'Increment Design red binding acceptance',
    );
    assertNonemptyString(
      binding.command,
      'Increment Design red binding command',
    );
    /*
     * A red binding command must round-trip its own single-space split: no
     * leading or trailing space, no consecutive spaces, and no tab or other
     * whitespace inside a token. Plan materialization binds the Task's
     * structured RED command to this string by exact token sequence, so a
     * command that does not round-trip would let two different argument
     * vectors claim the same binding.
     */
    if (!INCREMENT_COMMAND_PATTERN.test(binding.command)) {
      throw new Error(
        'Increment Design red binding command is not a single-space token sequence',
      );
    }
    if (
      typeof binding.expected_exit_code !== 'number'
      || !Number.isSafeInteger(binding.expected_exit_code)
      || binding.expected_exit_code === 0
    ) {
      throw new Error(
        'Increment Design red binding expected_exit_code must be a nonzero integer',
      );
    }
    const observation = binding.red_observation;
    assertExactKeys(
      observation,
      ['assertion_id', 'operator', 'expected_value', 'observed_value'],
      'Increment Design red observation',
    );
    if (observation.operator !== 'strict-not-equal') {
      throw new Error('Increment Design red observation operator is unsupported');
    }
    if (
      observation.assertion_id
      !== `${node.artifact_id}#${binding.acceptance_id}::red`
    ) {
      throw new Error(
        'Increment Design red observation assertion_id is not derived from its binding',
      );
    }
    if (equalJson(observation.expected_value, observation.observed_value)) {
      throw new Error('Increment Design red observation values must be unequal');
    }
    if (bound.has(binding.acceptance_id)) {
      throw new Error('Increment Design red binding acceptance is duplicated');
    }
    bound.add(binding.acceptance_id);
  }

  validateUniqueDecisions(
    machine.decisions,
    'Increment Design decision',
    { minimum: 0 },
  );

  assertDenseArray(
    machine.blocking_questions,
    'Increment Design blocking_questions',
  );
  const questionIds = new Set();
  const blockedAcceptance = new Set();
  for (const question of machine.blocking_questions) {
    assertExactKeys(
      question,
      ['question_id', 'question', 'affected_acceptance_ids', 'fact_refs'],
      'Increment Design blocking question',
    );
    assertPatternedId(
      question.question_id,
      INCREMENT_QUESTION_ID_PATTERN,
      'Increment Design blocking question',
    );
    assertNonemptyString(
      question.question,
      'Increment Design blocking question text',
    );
    assertStringArray(
      question.affected_acceptance_ids,
      'Increment Design blocking question affected_acceptance_ids',
      { unique: true },
    );
    if (question.affected_acceptance_ids.length === 0) {
      throw new Error(
        'Increment Design blocking question affected_acceptance_ids must name one acceptance',
      );
    }
    for (const reference of question.affected_acceptance_ids) {
      assertPatternedId(
        reference,
        ACCEPTANCE_ID_PATTERN,
        'Increment Design blocking question affected_acceptance_ids',
      );
      blockedAcceptance.add(reference);
    }
    assertStringArray(
      question.fact_refs,
      'Increment Design blocking question fact_refs',
      { unique: true },
    );
    for (const reference of question.fact_refs) {
      assertNonemptyString(
        reference,
        'Increment Design blocking question fact_refs item',
      );
    }
    if (questionIds.has(question.question_id)) {
      throw new Error('Increment Design blocking question identity is duplicated');
    }
    questionIds.add(question.question_id);
  }

  for (const acceptanceId of bound) {
    if (!referenced.has(acceptanceId)) {
      throw new Error(
        'Increment Design red binding covers an acceptance no boundary serves',
      );
    }
    if (blockedAcceptance.has(acceptanceId)) {
      throw new Error(
        'Increment Design acceptance coverage cannot be bound and blocked at once',
      );
    }
  }
  // A blocking question may name an acceptance with no delta_scope entry: the
  // contract sanctions blocking on a write boundary that cannot yet be safely
  // scoped, which is exactly the case where no boundary can exist for it.
  for (const acceptanceId of referenced) {
    if (!bound.has(acceptanceId) && !blockedAcceptance.has(acceptanceId)) {
      throw new Error(
        'Increment Design acceptance coverage is missing a red binding',
      );
    }
  }
  if (
    declaredStatus
      !== (machine.blocking_questions.length > 0 ? 'blocked' : 'approval-required')
  ) {
    throw new Error(
      'Increment Design declared status disagrees with its blocking_questions',
    );
  }
}

export function escapeJsonPointerToken(token) {
  return String(token).replace(/~/g, '~0').replace(/\//g, '~1');
}

function collectPrimitiveFields(value, pointer, fields) {
  if (
    value === null
    || typeof value === 'string'
    || typeof value === 'boolean'
    || typeof value === 'number'
  ) {
    Object.defineProperty(fields, pointer, {
      configurable: true,
      enumerable: true,
      value,
      writable: true,
    });
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => {
      collectPrimitiveFields(item, `${pointer}/${index}`, fields);
    });
    return;
  }
  for (const key of Object.keys(value)) {
    collectPrimitiveFields(
      value[key],
      `${pointer}/${escapeJsonPointerToken(key)}`,
      fields,
    );
  }
}

function cloneJson(value) {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(cloneJson);
  const copy = {};
  for (const key of Object.keys(value)) {
    Object.defineProperty(copy, key, {
      configurable: true,
      enumerable: true,
      value: cloneJson(value[key]),
      writable: true,
    });
  }
  return copy;
}

function recordKind(id, specification) {
  if (specification.prefixKinds !== undefined) {
    const prefix = id.match(/^([A-Z]+)-/)?.[1];
    const kind = specification.prefixKinds[prefix];
    if (kind === undefined || !new RegExp(`^${prefix}-[0-9]{6}$`).test(id)) {
      throw new Error('Owned record identity has a wrong prefix or container');
    }
    return kind;
  }
  if (!specification.idPattern.test(id)) {
    throw new Error('Owned record identity has a wrong prefix or container');
  }
  return specification.kind;
}

function addRecord(records, activeIds, specification, value, pointer, mapKey) {
  assertExactKeys(value, specification.keys, `Owned record at ${pointer}`);
  const id = specification.identity === '$key'
    ? mapKey
    : value[specification.identity];
  if (typeof id !== 'string' || id.length === 0) {
    throw new Error('Owned record has an incomplete identity');
  }
  const kind = recordKind(id, specification);
  if (specification.constants !== undefined) {
    for (const [key, expected] of Object.entries(specification.constants)) {
      if (value[key] !== expected) {
        throw new Error(`Owned record at ${pointer} has an invalid ${key}`);
      }
    }
  }
  if (activeIds.has(id)) {
    throw new Error(`Duplicate owned-record ownership for ${id}`);
  }
  activeIds.add(id);
  Object.defineProperty(records, id, {
    configurable: true,
    enumerable: true,
    value: {
      kind,
      pointer,
      value: cloneJson(value),
    },
    writable: true,
  });
}

function projectTerminal(records, activeIds, specification, value, pointer) {
  if (specification.mode === 'optional-single' && value === null) return;
  if (specification.mode === 'single' || specification.mode === 'optional-single') {
    addRecord(records, activeIds, specification, value, pointer);
    return;
  }
  if (specification.mode === 'array') {
    if (!Array.isArray(value)) throw new TypeError(`Owned container ${pointer} must be an array`);
    value.forEach((item, index) => {
      addRecord(records, activeIds, specification, item, `${pointer}/${index}`);
    });
    return;
  }
  if (specification.mode === 'map') {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) {
      throw new TypeError(`Owned container ${pointer} must be a map`);
    }
    for (const [key, item] of Object.entries(value)) {
      addRecord(
        records,
        activeIds,
        specification,
        item,
        `${pointer}/${escapeJsonPointerToken(key)}`,
        key,
      );
    }
    return;
  }
  throw new Error('Frozen projector has an unsupported selector mode');
}

function visitSelector(records, activeIds, specification, current, tokens, pointer) {
  if (tokens.length === 0) {
    projectTerminal(records, activeIds, specification, current, pointer);
    return;
  }
  const [token, ...remaining] = tokens;
  if (token === '*') {
    if (!Array.isArray(current)) {
      throw new TypeError(`Owned selector parent ${pointer} must be an array`);
    }
    current.forEach((item, index) => {
      visitSelector(
        records,
        activeIds,
        specification,
        item,
        remaining,
        `${pointer}/${index}`,
      );
    });
    return;
  }
  if (current === null || typeof current !== 'object' || !Object.hasOwn(current, token)) {
    throw new Error(`Owned selector is missing ${pointer}/${token}`);
  }
  visitSelector(
    records,
    activeIds,
    specification,
    current[token],
    remaining,
    `${pointer}/${escapeJsonPointerToken(token)}`,
  );
}

function projectRecords(machine, specifications) {
  const records = {};
  const activeIds = new Set();
  for (const specification of specifications) {
    const tokens = specification.containerPattern.slice(1).split('/');
    visitSelector(records, activeIds, specification, machine, tokens, '');
  }
  return records;
}

export function projectRegisteredArtifact(request) {
  assertExactKeys(
    request,
    ['sourceBytes', 'manifestNodeSnapshot', 'manifestProjectId'],
    'Projection request',
  );
  const sourceBytes = ownDataValue(request, 'sourceBytes', 'Projection request');
  const manifestNodeSnapshot = ownDataValue(
    request,
    'manifestNodeSnapshot',
    'Projection request',
  );
  const manifestProjectId = ownDataValue(
    request,
    'manifestProjectId',
    'Projection request',
  );
  if (!(sourceBytes instanceof Uint8Array)) {
    throw new TypeError('Full Markdown source must be a Uint8Array');
  }
  const bytes = new Uint8Array(sourceBytes);
  const node = validateManifestNode(manifestNodeSnapshot);

  const artifactContentHash = sha256(bytes);
  if (artifactContentHash !== node.content_hash) {
    throw new Error('Full Markdown content hash does not match registered authority');
  }
  if (bytes.byteLength > MAX_MARKDOWN_BYTES) {
    throw new JsonResourceLimitError('Full Markdown source exceeds the size limit');
  }

  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    throw new Error('UTF-8 BOM is forbidden');
  }
  let source;
  try {
    source = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new Error('Full Markdown source is not valid UTF-8');
  }

  if (typeof manifestProjectId !== 'string' || manifestProjectId.length === 0) {
    throw new TypeError('Manifest project ID snapshot is invalid');
  }
  assertConsistentLineEndings(source);
  const { attributes, body } = parseFrontmatter(source);
  validateFrontmatter(attributes, node, manifestProjectId);
  const config = CATALOG_PROJECTOR_REGISTRY[node.artifact_type];
  if (config === undefined) throw new Error('Registered artifact type is not projectable');
  if (!ARTIFACT_ID_PATTERNS[node.artifact_type].test(node.artifact_id)) {
    throw new Error('Registered artifact identity is invalid for its type');
  }
  const payload = extractMachineJson(body, config.heading);
  const machine = parseMachine(payload);
  validateMachine(machine, config, node, attributes.status);

  const fields = {};
  collectPrimitiveFields(machine, '', fields);
  const records = projectRecords(machine, config.records);
  const projection = deepFreeze({
    artifact_content_hash: artifactContentHash,
    artifact_id: node.artifact_id,
    artifact_type: node.artifact_type,
    declared_status: attributes.status,
    effective_status: node.status,
    fields,
    machine_contract_version: config.contractVersion,
    machine_heading: config.heading,
    projection_version: PROJECTION_VERSION,
    records,
  });
  const projectionBytes = canonicalizeJcsBytes(projection);
  const projectionHash = sha256(projectionBytes);
  const receipt = {
    projection,
    get projectionBytes() {
      return new Uint8Array(projectionBytes);
    },
    projectionHash,
  };
  Object.freeze(receipt);
  VALID_RECEIPTS.add(receipt);
  RECEIPT_MACHINES.set(receipt, deepFreeze(cloneJson(machine)));
  RECEIPT_AUTHORITIES.set(receipt, deepFreeze({
    manifestProjectId,
    manifestNodeSnapshot: node,
  }));
  return receipt;
}

function receiptProjection(receipt) {
  if (!VALID_RECEIPTS.has(receipt)) {
    throw new TypeError('A projector-issued Projection v1 receipt is required');
  }
  const projection = receipt?.projection;
  if (
    projection === null
    || typeof projection !== 'object'
    || projection.projection_version !== PROJECTION_VERSION
  ) throw new TypeError('A Projection v1 receipt is required');
  return projection;
}

export function getRegisteredArtifactMachine(receipt) {
  receiptProjection(receipt);
  return RECEIPT_MACHINES.get(receipt);
}

export function resolveContentLocator(receipt, locator) {
  const projection = receiptProjection(receipt);
  assertExactKeys(locator, ['kind', 'value'], 'Catalog locator');
  if (typeof locator.value !== 'string' || locator.value.length === 0) {
    throw new TypeError('Catalog locator value must be a nonempty string');
  }
  if (locator.kind === 'record') {
    if (!Object.hasOwn(projection.records, locator.value)) {
      throw new Error('Catalog record locator does not resolve');
    }
    return projection.records[locator.value];
  }
  if (locator.kind === 'field') {
    if (!Object.hasOwn(projection.fields, locator.value)) {
      throw new Error('Catalog field locator does not resolve');
    }
    return projection.fields[locator.value];
  }
  throw new Error('Content locator kind is unsupported');
}

/*
 * The artifact types whose approved status is backed by a hash-bound record
 * in the Manifest approval ledger, and which therefore have an approval a
 * receipt can be re-verified against. Both tracks' gates are here: the light
 * track's Increment Intent and Increment Design reach 'approved' through the
 * identical approval transaction the full chain's Requirements and
 * Architecture do. Exported so the four call sites that decide "is this
 * receipt approval-bearing" (lib/router.mjs, lib/catalog-context.mjs, and
 * both in lib/execution-plan.mjs) read one list instead of four literals -
 * omitting a gate from any one of them silently drops the re-verification
 * for that gate.
 */
export const APPROVAL_BEARING_ARTIFACT_TYPES = Object.freeze([
  'requirements',
  'architecture',
  'increment-intent',
  'increment-design',
]);

/*
 * additionalCurrentStatuses defaults to none, so every existing caller
 * (lib/router.mjs, lib/catalog-context.mjs, and the evidence-source call in
 * lib/execution-plan.mjs) is byte-identical to before this parameter
 * existed: it still requires a literally 'approved' status on both the
 * projection and the live Manifest node. Only
 * lib/execution-plan.mjs's validatePhaseApprovalAuthority passes a
 * non-default value, and only for the one receipt whose artifact_type is
 * the track's own verification-authority type once workflow_state is
 * DELIVERED - the same 'verified' drift lib/graph.mjs's
 * designApprovalPresent and lib/authoring-phase-policy.mjs's
 * selectAuthoringUpstreamArtifactIds already accept for the identical
 * reason (finalizeDelivery only ever moves that one type off 'approved',
 * and its original approval record still matches: content_hash is
 * unchanged by verification, and the approval-ledger match below still
 * runs in full).
 */
export function resolveApprovalLocator(
  receipt,
  locator,
  manifestSnapshot,
  additionalCurrentStatuses = [],
) {
  const projection = receiptProjection(receipt);
  assertExactKeys(locator, ['kind', 'value'], 'Approval locator');
  if (locator.kind !== 'approval' || locator.value !== projection.artifact_id) {
    throw new Error('Approval locator names a different artifact');
  }
  assertValidManifestSnapshot(manifestSnapshot);
  const authority = RECEIPT_AUTHORITIES.get(receipt);
  if (manifestSnapshot.project_id !== authority.manifestProjectId) {
    throw new Error('Manifest project does not match the projection authority');
  }
  const artifacts = ownDataValue(
    manifestSnapshot,
    'artifacts',
    'Manifest approval snapshot',
  );
  const approvals = ownDataValue(
    manifestSnapshot,
    'approvals',
    'Manifest approval snapshot',
  );
  if (
    artifacts === null
    || typeof artifacts !== 'object'
    || Array.isArray(artifacts)
    || Object.getPrototypeOf(artifacts) !== Object.prototype
  ) throw new TypeError('Manifest artifacts snapshot must be an ordinary object');
  if (!Object.hasOwn(artifacts, projection.artifact_id)) {
    throw new Error('Approval snapshot does not contain the projected artifact');
  }
  const manifestNodeSnapshot = validateManifestNode(ownDataValue(
    artifacts,
    projection.artifact_id,
    'Manifest artifacts snapshot',
  ));
  if (
    manifestNodeSnapshot.artifact_id !== projection.artifact_id
    || manifestNodeSnapshot.artifact_type !== projection.artifact_type
    || manifestNodeSnapshot.content_hash !== projection.artifact_content_hash
    || manifestNodeSnapshot.status !== projection.effective_status
    || !equalJson(
      manifestNodeSnapshot,
      authority.manifestNodeSnapshot,
    )
  ) throw new Error('Approval snapshot does not match projected bytes');
  if (!APPROVAL_BEARING_ARTIFACT_TYPES.includes(projection.artifact_type)) {
    throw new Error('Only an approval-gated artifact type is approval-bearing');
  }
  const currentStatuses = ['approved', ...additionalCurrentStatuses];
  if (
    !currentStatuses.includes(projection.effective_status)
    || !currentStatuses.includes(manifestNodeSnapshot.status)
  ) throw new Error('Approval locator requires effective approved status');
  if (Object.getPrototypeOf(approvals) !== Array.prototype) {
    throw new TypeError('Manifest approval ledger snapshot must be an ordinary array');
  }
  const approvalKeys = ['artifact_id', 'approved_by', 'reason', 'content_hash'];
  const matching = [];
  for (let index = 0; index < approvals.length; index += 1) {
    if (!Object.hasOwn(approvals, index)) {
      throw new TypeError('Manifest approval ledger snapshot must be dense');
    }
    const approval = ownDataValue(
      approvals,
      String(index),
      'Manifest approval ledger snapshot',
    );
    if (
      approval === null
      || typeof approval !== 'object'
      || Array.isArray(approval)
      || Object.getPrototypeOf(approval) !== Object.prototype
    ) throw new TypeError('Manifest approval record must be an ordinary object');
    const values = {};
    for (const key of approvalKeys) {
      values[key] = ownDataValue(approval, key, 'Manifest approval record');
    }
    if (
      typeof values.artifact_id !== 'string'
      || typeof values.approved_by !== 'string'
      || values.approved_by.trim() === ''
      || typeof values.reason !== 'string'
      || values.reason.trim() === ''
      || !HASH_PATTERN.test(values.content_hash)
    ) throw new Error('Manifest approval record is invalid');
    if (!Object.hasOwn(artifacts, values.artifact_id)) {
      throw new Error('Manifest approval record references an unregistered artifact');
    }
    const approvedNode = validateManifestNode(ownDataValue(
      artifacts,
      values.artifact_id,
      'Manifest artifacts snapshot',
    ));
    if (approvedNode.artifact_id !== values.artifact_id) {
      throw new Error('Manifest approval record artifact identity is inconsistent');
    }
    if (
      values.artifact_id === projection.artifact_id
      && values.content_hash === projection.artifact_content_hash
    ) matching.push(values);
  }
  if (matching.length !== 1) {
    throw new Error('Approval locator requires one exact-hash approval');
  }
  return deepFreeze(cloneJson(matching[0]));
}
