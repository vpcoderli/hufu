import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test, { after } from 'node:test';
import { fileURLToPath } from 'node:url';

import { parseFrontmatter } from '../../lib/frontmatter.mjs';
import { createStableAuthoringContext } from '../../lib/catalog-context.mjs';
import { approveArtifact } from '../../lib/graph.mjs';
import {
  initProject,
  loadManifest,
  registerArtifact,
  saveManifest,
} from '../../lib/manifest.mjs';
import {
  machineFixture,
  registeredFixture,
} from '../helpers/artifact-catalog-fixtures.mjs';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const skillPath = path.join(packageRoot, 'skills/designing-ai-implementation/SKILL.md');
const referencePath = path.join(
  packageRoot,
  'skills/designing-ai-implementation/references/detailed-design-contract.md',
);

const ID_PREFIXES = [
  'DLD', 'SRC', 'LAY', 'FIL', 'SYM', 'SIG', 'BEH', 'STA', 'ERR', 'TXN',
  'DEP', 'SEC', 'OBS', 'MIG', 'CON', 'DEC', 'UNK',
];
const MATERIAL_PREFIXES = [
  'LAY', 'FIL', 'SYM', 'SIG', 'BEH', 'STA', 'ERR', 'TXN', 'DEP', 'SEC',
  'OBS', 'MIG', 'CON', 'UNK',
];
const ARTIFACT_ID_FORMATS = {
  'project-profile': '^PROF-[A-Z]{3}-[0-9]{3}$',
  requirements: '^REQ-[A-Z]{3}-[0-9]{3}$',
  architecture: '^ARCH-[A-Z]{3}-[0-9]{3}$',
  'high-level-design': '^HLD-[A-Z]{3}-[0-9]{3}$',
  'detailed-design': '^DLD-[A-Z]{3}-[0-9]{3}$',
};
const LOCAL_ID_FORMATS = Object.fromEntries(
  ID_PREFIXES.filter((prefix) => prefix !== 'DLD')
    .map((prefix) => [prefix, `^${prefix}-[0-9]{6}$`]),
);
const PRIMARY_ID_PREFIX_POLICY = {
  'ID ledger.retired_ids': ID_PREFIXES.filter((prefix) => prefix !== 'DLD'),
  'Evidence source.source_id': ['SRC'],
  'Source layout.layout_id': ['LAY'],
  'File change.file_id': ['FIL'],
  'Symbol change.symbol_id': ['SYM'],
  'Signature.signature_id': ['SIG'],
  'Behavior.behavior_id': ['BEH'],
  'State transition.transition_id': ['STA'],
  'Error mapping.error_id': ['ERR'],
  'Transaction.transaction_id': ['TXN'],
  'Dependency change.dependency_id': ['DEP'],
  'Security change.security_id': ['SEC'],
  'Observability change.observation_id': ['OBS'],
  'Migration.migration_id': ['MIG'],
  'Concurrency policy.concurrency_id': ['CON'],
  'Decision node.decision_id': ['DEC'],
  'Blocking unknown.unknown_id': ['UNK'],
  'Material.source_refs': ['SRC'],
  'Coverage entry.record_ids': MATERIAL_PREFIXES,
  'Qualified requirement record_id': ['REQ'],
  'Qualified responsibility record_id': ['CRS'],
  'Resolution owner.record_id': ['ACT'],
};
const ENUM_POLICY = {
  'File change.change_kind': ['create', 'modify', 'delete'],
  'Symbol change.change_kind': ['add', 'modify', 'delete'],
  'Symbol change.symbol_kind': [
    'function', 'method', 'class', 'type', 'constant', 'module', 'schema',
    'migration', 'configuration',
  ],
  'Dependency change.change_kind': ['create', 'modify'],
  'Concurrency policy.mode': ['none', 'policy'],
};
const SHAPES = {
  Root: ['schema_version', 'artifact_type', 'detailed_design_id', 'upstream_artifacts', 'id_ledger', 'evidence_sources', 'source_layout', 'files', 'symbols', 'signatures', 'behaviors', 'state_transitions', 'error_mappings', 'transactions', 'dependency_changes', 'security_changes', 'observability_changes', 'migrations', 'concurrency_policies', 'requirement_coverage', 'responsibility_coverage', 'decisions', 'blocking_unknowns'],
  'Upstream artifact': ['artifact_id', 'artifact_type', 'status', 'content_hash'],
  'Qualified record reference': ['artifact_id', 'record_id'],
  'Coverage entry': ['upstream_ref', 'record_ids'],
  'ID ledger': ['high_water_marks', 'retired_ids'],
  'High-water marks': ID_PREFIXES,
  'Evidence source': ['source_id', 'kind', 'artifact_id', 'locator', 'content_hash'],
  'Evidence locator': ['kind', 'value'],
  'Source layout': ['layout_id', 'manifest_path', 'approved_new_file_roots', 'source_refs', 'requirement_refs', 'responsibility_refs'],
  'File change': ['file_id', 'path', 'change_kind', 'source_layout_id', 'symbol_ids', 'source_refs', 'requirement_refs', 'responsibility_refs'],
  'Symbol change': ['symbol_id', 'file_id', 'qualified_name', 'symbol_kind', 'change_kind', 'signature_id', 'behavior_ids', 'transaction_ids', 'concurrency_ids', 'source_refs', 'requirement_refs', 'responsibility_refs'],
  Signature: ['signature_id', 'symbol_id', 'inputs', 'outputs', 'throws', 'source_refs', 'requirement_refs', 'responsibility_refs'],
  'Signature input': ['name', 'type', 'required', 'validation'],
  'Signature output': ['type', 'meaning'],
  Behavior: ['behavior_id', 'symbol_id', 'preconditions', 'postconditions', 'invariants', 'algorithm', 'state_transition_ids', 'error_mapping_ids', 'source_refs', 'requirement_refs', 'responsibility_refs'],
  'State transition': ['transition_id', 'symbol_id', 'from_state', 'event', 'guard', 'to_state', 'side_effects', 'source_refs', 'requirement_refs', 'responsibility_refs'],
  'Error mapping': ['error_id', 'symbol_id', 'condition', 'internal_error', 'external_error', 'retryable', 'recovery', 'source_refs', 'requirement_refs', 'responsibility_refs'],
  Transaction: ['transaction_id', 'symbol_ids', 'boundary', 'isolation', 'atomicity', 'idempotency', 'commit_condition', 'rollback', 'source_refs', 'requirement_refs', 'responsibility_refs'],
  'Dependency change': ['dependency_id', 'manifest_path', 'change_kind', 'package_name', 'from_version', 'to_version', 'reason', 'symbol_ids', 'source_refs', 'requirement_refs', 'responsibility_refs'],
  'Security change': ['security_id', 'enforcement_file_id', 'enforcement_symbol_id', 'threat', 'control', 'verification', 'source_refs', 'requirement_refs', 'responsibility_refs'],
  'Observability change': ['observation_id', 'instrumentation_file_id', 'instrumentation_symbol_id', 'signal', 'fields', 'privacy', 'alert_condition', 'runbook', 'source_refs', 'requirement_refs', 'responsibility_refs'],
  Migration: ['migration_id', 'migration_file_id', 'target_ids', 'preconditions', 'forward_algorithm', 'compatibility_window', 'rollback_trigger', 'rollback_algorithm', 'verification', 'source_refs', 'requirement_refs', 'responsibility_refs'],
  'Concurrency policy': ['concurrency_id', 'scope_symbol_ids', 'mode', 'strategy', 'ordering', 'conflict_detection', 'retry', 'deadlock_handling', 'source_refs', 'requirement_refs', 'responsibility_refs'],
  'Decision node': ['decision_id', 'question', 'options', 'chosen', 'rationale', 'provenance', 'fact_refs'],
  'Decision option': ['label', 'rejected_reason'],
  'Blocking unknown': ['unknown_id', 'question', 'evidence_needed', 'affected_record_ids', 'resolution_owner', 'source_refs', 'requirement_refs', 'responsibility_refs'],
};
const RESOLUTION_MATRIX = {
  'File change.source_layout_id': ['LAY'],
  'File change.symbol_ids': ['SYM'],
  'Symbol change.file_id': ['FIL'],
  'Symbol change.signature_id': ['SIG'],
  'Symbol change.behavior_ids': ['BEH'],
  'Symbol change.transaction_ids': ['TXN'],
  'Symbol change.concurrency_ids': ['CON'],
  'Signature.symbol_id': ['SYM'],
  'Behavior.symbol_id': ['SYM'],
  'Behavior.state_transition_ids': ['STA'],
  'Behavior.error_mapping_ids': ['ERR'],
  'State transition.symbol_id': ['SYM'],
  'Error mapping.symbol_id': ['SYM'],
  'Transaction.symbol_ids': ['SYM'],
  'Dependency change.symbol_ids': ['SYM'],
  'Security change.enforcement_file_id': ['FIL'],
  'Security change.enforcement_symbol_id': ['SYM'],
  'Observability change.instrumentation_file_id': ['FIL'],
  'Observability change.instrumentation_symbol_id': ['SYM'],
  'Migration.migration_file_id': ['FIL'],
  'Migration.target_ids': ['FIL', 'SYM', 'TXN'],
  'Concurrency policy.scope_symbol_ids': ['SYM'],
  'Blocking unknown.affected_record_ids': MATERIAL_PREFIXES,
};
const INHERITANCE_MATRIX = {
  'Signature input': 'Signature',
  'Signature output': 'Signature',
};
const COVERAGE_RELATIONS = {
  requirement: {
    left: 'record_id in coverage_entry.record_ids',
    operator: 'iff',
    right: 'coverage_entry.upstream_ref in record.requirement_refs',
  },
  responsibility: {
    left: 'record_id in coverage_entry.record_ids',
    operator: 'iff',
    right: 'coverage_entry.upstream_ref in record.responsibility_refs',
  },
};
const EVIDENCE_KIND_POLICY = {
  profile: { artifact_type: 'project-profile', status: 'ready' },
  requirement: { artifact_type: 'requirements', status: 'approved' },
  architecture: { artifact_type: 'architecture', status: 'approved' },
  'high-level-design': { artifact_type: 'high-level-design', status: 'ready' },
};
const EVIDENCE_LOCATOR_POLICY = {
  profile: ['field', 'repository-locator'],
  requirement: ['record', 'approval'],
  architecture: ['record', 'approval'],
  'high-level-design': ['record'],
};
const HLD_CATALOG_KIND_POLICY = {
  SRC: 'evidence-source',
  CMP: 'component',
  CRS: 'component-responsibility',
  DEP: 'dependency',
  IAL: 'interface-allocation',
  DOR: 'data-ownership-reference',
  DFL: 'data-flow',
  HOP: 'data-flow-hop',
  SEQ: 'sequence',
  STP: 'sequence-step',
  FBR: 'sequence-failure-branch',
  UNK: 'blocking-unknown',
};
const REQUIRED_ROOT_COLLECTIONS = [
  'upstream_artifacts',
  'evidence_sources',
  'files',
  'symbols',
  'signatures',
  'behaviors',
  'concurrency_policies',
  'requirement_coverage',
  'responsibility_coverage',
];
const MATERIAL_COLLECTIONS = [
  ['files', 'file_id', 'File change', 'FIL'],
  ['symbols', 'symbol_id', 'Symbol change', 'SYM'],
  ['signatures', 'signature_id', 'Signature', 'SIG'],
  ['behaviors', 'behavior_id', 'Behavior', 'BEH'],
  ['state_transitions', 'transition_id', 'State transition', 'STA'],
  ['error_mappings', 'error_id', 'Error mapping', 'ERR'],
  ['transactions', 'transaction_id', 'Transaction', 'TXN'],
  ['dependency_changes', 'dependency_id', 'Dependency change', 'DEP'],
  ['security_changes', 'security_id', 'Security change', 'SEC'],
  ['observability_changes', 'observation_id', 'Observability change', 'OBS'],
  ['migrations', 'migration_id', 'Migration', 'MIG'],
  ['concurrency_policies', 'concurrency_id', 'Concurrency policy', 'CON'],
  ['blocking_unknowns', 'unknown_id', 'Blocking unknown', 'UNK'],
];

function machineContract(text) {
  const matches = [...text.matchAll(
    /(?:^|\n)## Skill Contract\s*\n+```yaml\s*\n([\s\S]*?)\n```(?:\n|$)/g,
  )];
  assert.equal(matches.length, 1, 'must have exactly one Skill Contract block');
  return parseFrontmatter(`---\n${matches[0][1]}\n---\n`).attributes.skill_contract;
}

function closedKeys(text, label) {
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = text.match(
    new RegExp(`^- \\*\\*${escaped}\\*\\* — exact keys: ([^\\n]+)$`, 'm'),
  );
  assert.notEqual(match, null, `${label} must declare exact keys`);
  return [...match[1].matchAll(/`([^`]+)`/g)].map((entry) => entry[1]);
}

function exactValues(text, label) {
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = text.match(
    new RegExp(`^- \\*\\*${escaped}\\*\\* — exact values: ([^\\n]+)$`, 'm'),
  );
  assert.notEqual(match, null, `${label} must declare exact values`);
  return [...match[1].matchAll(/`([^`]+)`/g)].map((entry) => entry[1]);
}

function jsonContract(text, title) {
  const escaped = title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const matches = [...text.matchAll(new RegExp(
    `(?:^|\\n)### ${escaped}\\s*\\n+\`\`\`json\\s*\\n([\\s\\S]*?)\\n\`\`\`(?:\\n|$)`,
    'g',
  ))];
  assert.equal(matches.length, 1, `${title} must have one JSON contract`);
  return JSON.parse(matches[0][1]);
}

function hash(digit) {
  return `sha256:${digit.repeat(64)}`;
}

function qualified(artifact_id, record_id) {
  return { artifact_id, record_id };
}

function qualifiedKey(ref) {
  return `${ref.artifact_id}#${ref.record_id}`;
}

function prefixOf(id) {
  return id.slice(0, id.indexOf('-'));
}

function assertClosed(label, value) {
  assert.ok(value !== null && typeof value === 'object' && !Array.isArray(value), `${label} must be an object`);
  assert.deepEqual(
    Object.keys(value).sort(),
    [...SHAPES[label]].sort(),
    `${label} exact keys`,
  );
}

function assertString(value, label) {
  assert.equal(typeof value, 'string', `${label} must be a string`);
  assert.notEqual(value, '', `${label} must be nonempty`);
}

function assertStringArray(value, label, { nonempty = false } = {}) {
  assert.ok(Array.isArray(value), `${label} must be an array`);
  if (nonempty) assert.ok(value.length > 0, `${label} must be nonempty`);
  assert.equal(new Set(value).size, value.length, `${label} must be unique`);
  value.forEach((entry) => assertString(entry, `${label} member`));
}

function assertNonemptyArray(value, label) {
  assert.ok(
    Array.isArray(value) && value.length > 0,
    `cardinality: ${label}; ${label} must be nonempty (1..n)`,
  );
}

function assertArtifactId(value, artifactType) {
  const format = ARTIFACT_ID_FORMATS[artifactType];
  assert.notEqual(format, undefined, `unsupported artifact type: ${artifactType}`);
  assert.match(value, new RegExp(format), `malformed artifact ID: ${value}`);
}

function assertKnownArtifactId(value) {
  assert.ok(
    Object.values(ARTIFACT_ID_FORMATS).some((format) => new RegExp(format).test(value)),
    `malformed artifact ID: ${value}`,
  );
}

function assertLocalId(value, expectedPrefixes, label = 'local ID') {
  const format = LOCAL_ID_FORMATS[prefixOf(value)];
  assert.notEqual(format, undefined, `unknown local ID prefix: ${value}`);
  assert.match(value, new RegExp(format), `malformed local ID: ${value}`);
  if (expectedPrefixes !== undefined) {
    const allowed = Array.isArray(expectedPrefixes) ? expectedPrefixes : [expectedPrefixes];
    assert.ok(allowed.includes(prefixOf(value)), `wrong local ID prefix: ${label}`);
  }
}

function assertEnum(value, label) {
  const compatibility = label === 'Concurrency policy.mode' ? '; unspecified concurrency' : '';
  assert.ok(ENUM_POLICY[label].includes(value), `invalid enum: ${label}${compatibility}`);
}

function assertQualifiedRef(value, label) {
  assertClosed('Qualified record reference', value);
  assertString(value.artifact_id, `${label}.artifact_id`);
  assertString(value.record_id, `${label}.record_id`);
  assertKnownArtifactId(value.artifact_id);
}

function assertQualifiedArray(value, label) {
  assert.ok(Array.isArray(value) && value.length > 0, `${label} must be a nonempty array`);
  value.forEach((entry) => assertQualifiedRef(entry, label));
  assert.equal(new Set(value.map(qualifiedKey)).size, value.length, `${label} must be unique`);
}

function assertMaterial(record, label) {
  assertStringArray(record.source_refs, `${label}.source_refs`, { nonempty: true });
  record.source_refs.forEach((id) => assertLocalId(id, 'SRC', `${label}.source_refs`));
  assertQualifiedArray(record.requirement_refs, `${label}.requirement_refs`);
  assertQualifiedArray(record.responsibility_refs, `${label}.responsibility_refs`);
}

function assertClosedDocument(document) {
  assertClosed('Root', document);
  assert.equal(document.schema_version, '1.0', 'root constant: schema_version');
  assert.equal(document.artifact_type, 'detailed-design', 'root constant: artifact_type');
  assertString(document.detailed_design_id, 'detailed_design_id');
  assertArtifactId(document.detailed_design_id, document.artifact_type);

  for (const collection of REQUIRED_ROOT_COLLECTIONS) {
    assertNonemptyArray(document[collection], collection);
  }

  for (const record of document.upstream_artifacts) {
    assertClosed('Upstream artifact', record);
    for (const field of ['artifact_id', 'artifact_type', 'status', 'content_hash']) {
      assertString(record[field], `Upstream artifact.${field}`);
    }
    assertArtifactId(record.artifact_id, record.artifact_type);
    assert.match(record.content_hash, /^sha256:[a-f0-9]{64}$/);
  }

  assertClosed('ID ledger', document.id_ledger);
  assertClosed('High-water marks', document.id_ledger.high_water_marks);
  for (const value of Object.values(document.id_ledger.high_water_marks)) {
    assert.ok(Number.isInteger(value) && value >= 0, 'high-water must be a nonnegative integer');
  }
  assertStringArray(document.id_ledger.retired_ids, 'retired_ids');

  for (const record of document.evidence_sources) {
    assertClosed('Evidence source', record);
    for (const field of ['source_id', 'kind', 'artifact_id', 'content_hash']) {
      assertString(record[field], `Evidence source.${field}`);
    }
    assertClosed('Evidence locator', record.locator);
    assertString(record.locator.kind, 'Evidence locator.kind');
    assertString(record.locator.value, 'Evidence locator.value');
    assertLocalId(record.source_id, 'SRC', 'Evidence source.source_id');
    assertKnownArtifactId(record.artifact_id);
    assert.match(record.content_hash, /^sha256:[a-f0-9]{64}$/);
  }

  assertClosed('Source layout', document.source_layout);
  assertString(document.source_layout.layout_id, 'Source layout.layout_id');
  assertString(document.source_layout.manifest_path, 'Source layout.manifest_path');
  assertLocalId(document.source_layout.layout_id, 'LAY', 'Source layout.layout_id');
  assertStringArray(document.source_layout.approved_new_file_roots, 'Source layout.approved_new_file_roots', { nonempty: true });
  assertMaterial(document.source_layout, 'Source layout');

  for (const [collection, idField, label, expectedPrefix] of MATERIAL_COLLECTIONS) {
    assert.ok(Array.isArray(document[collection]), `${collection} must be an array`);
    for (const record of document[collection]) {
      assertClosed(label, record);
      assertString(record[idField], `${label}.${idField}`);
      assertLocalId(record[idField], expectedPrefix, `${label}.${idField}`);
      assertMaterial(record, label);
    }
  }

  for (const file of document.files) {
    ['path', 'change_kind', 'source_layout_id'].forEach((field) => assertString(file[field], `File change.${field}`));
    assertEnum(file.change_kind, 'File change.change_kind');
    assertStringArray(file.symbol_ids, 'File change.symbol_ids', { nonempty: true });
  }
  for (const symbol of document.symbols) {
    ['file_id', 'qualified_name', 'symbol_kind', 'change_kind', 'signature_id']
      .forEach((field) => assertString(symbol[field], `Symbol change.${field}`));
    assertEnum(symbol.change_kind, 'Symbol change.change_kind');
    assertEnum(symbol.symbol_kind, 'Symbol change.symbol_kind');
    ['behavior_ids', 'transaction_ids', 'concurrency_ids']
      .forEach((field) => assertStringArray(symbol[field], `Symbol change.${field}`, { nonempty: field !== 'transaction_ids' }));
  }
  for (const signature of document.signatures) {
    assertString(signature.symbol_id, 'Signature.symbol_id');
    assert.ok(Array.isArray(signature.inputs));
    for (const input of signature.inputs) {
      assertClosed('Signature input', input);
      ['name', 'type', 'validation'].forEach((field) => assertString(input[field], `Signature input.${field}`));
      assert.equal(typeof input.required, 'boolean');
    }
    assertNonemptyArray(signature.outputs, 'Signature.outputs');
    for (const output of signature.outputs) {
      assertClosed('Signature output', output);
      assertString(output.type, 'Signature output.type');
      assertString(output.meaning, 'Signature output.meaning');
    }
    assertStringArray(signature.throws, 'Signature.throws');
  }
  for (const behavior of document.behaviors) {
    assertString(behavior.symbol_id, 'Behavior.symbol_id');
    ['preconditions', 'postconditions', 'invariants', 'algorithm']
      .forEach((field) => assertStringArray(behavior[field], `Behavior.${field}`, { nonempty: true }));
    assertStringArray(behavior.state_transition_ids, 'Behavior.state_transition_ids');
    assertStringArray(behavior.error_mapping_ids, 'Behavior.error_mapping_ids');
  }
  for (const transition of document.state_transitions) {
    ['symbol_id', 'from_state', 'event', 'guard', 'to_state']
      .forEach((field) => assertString(transition[field], `State transition.${field}`));
    assertStringArray(transition.side_effects, 'State transition.side_effects');
  }
  for (const error of document.error_mappings) {
    ['symbol_id', 'condition', 'internal_error', 'external_error', 'recovery']
      .forEach((field) => assertString(error[field], `Error mapping.${field}`));
    assert.equal(typeof error.retryable, 'boolean');
  }
  for (const transaction of document.transactions) {
    assertStringArray(transaction.symbol_ids, 'Transaction.symbol_ids', { nonempty: true });
    ['boundary', 'isolation', 'atomicity', 'idempotency', 'commit_condition', 'rollback']
      .forEach((field) => assertString(transaction[field], `Transaction.${field}`));
  }
  for (const dependency of document.dependency_changes) {
    ['manifest_path', 'change_kind', 'package_name', 'from_version', 'to_version', 'reason']
      .forEach((field) => assertString(dependency[field], `Dependency change.${field}`));
    assertEnum(dependency.change_kind, 'Dependency change.change_kind');
    assertStringArray(dependency.symbol_ids, 'Dependency change.symbol_ids', { nonempty: true });
  }
  for (const security of document.security_changes) {
    ['enforcement_file_id', 'enforcement_symbol_id', 'threat', 'control', 'verification']
      .forEach((field) => assertString(security[field], `Security change.${field}`));
  }
  for (const observation of document.observability_changes) {
    ['instrumentation_file_id', 'instrumentation_symbol_id', 'signal', 'privacy', 'alert_condition', 'runbook']
      .forEach((field) => assertString(observation[field], `Observability change.${field}`));
    assertStringArray(observation.fields, 'Observability change.fields', { nonempty: true });
  }
  for (const migration of document.migrations) {
    assertString(migration.migration_file_id, 'Migration.migration_file_id');
    assertStringArray(migration.target_ids, 'Migration.target_ids', { nonempty: true });
    ['preconditions', 'forward_algorithm', 'compatibility_window', 'rollback_trigger', 'rollback_algorithm', 'verification']
      .forEach((field) => assertString(migration[field], `Migration.${field}`));
  }
  for (const policy of document.concurrency_policies) {
    assertStringArray(policy.scope_symbol_ids, 'Concurrency policy.scope_symbol_ids', { nonempty: true });
    ['mode', 'strategy', 'ordering', 'conflict_detection', 'retry', 'deadlock_handling']
      .forEach((field) => assertString(policy[field], `Concurrency policy.${field}`));
    assertEnum(policy.mode, 'Concurrency policy.mode');
  }
  for (const blocker of document.blocking_unknowns) {
    assertString(blocker.question, 'Blocking unknown.question');
    assertString(blocker.evidence_needed, 'Blocking unknown.evidence_needed');
    assertStringArray(blocker.affected_record_ids, 'Blocking unknown.affected_record_ids', { nonempty: true });
    assertQualifiedRef(blocker.resolution_owner, 'Blocking unknown.resolution_owner');
  }
  for (const [name, entries] of [
    ['requirement_coverage', document.requirement_coverage],
    ['responsibility_coverage', document.responsibility_coverage],
  ]) {
    assert.ok(Array.isArray(entries) && entries.length > 0, `${name} must be a nonempty array`);
    for (const entry of entries) {
      assertClosed('Coverage entry', entry);
      assertQualifiedRef(entry.upstream_ref, `${name}.upstream_ref`);
      assertStringArray(entry.record_ids, `${name}.record_ids`, { nonempty: true });
    }
  }
}

function materialRecords(document) {
  const records = [{ id: document.source_layout.layout_id, record: document.source_layout }];
  for (const [collection, idField] of MATERIAL_COLLECTIONS) {
    for (const record of document[collection]) records.push({ id: record[idField], record });
  }
  return records;
}

function referenceValues(document) {
  return {
    'File change.source_layout_id': document.files.map((r) => r.source_layout_id),
    'File change.symbol_ids': document.files.flatMap((r) => r.symbol_ids),
    'Symbol change.file_id': document.symbols.map((r) => r.file_id),
    'Symbol change.signature_id': document.symbols.map((r) => r.signature_id),
    'Symbol change.behavior_ids': document.symbols.flatMap((r) => r.behavior_ids),
    'Symbol change.transaction_ids': document.symbols.flatMap((r) => r.transaction_ids),
    'Symbol change.concurrency_ids': document.symbols.flatMap((r) => r.concurrency_ids),
    'Signature.symbol_id': document.signatures.map((r) => r.symbol_id),
    'Behavior.symbol_id': document.behaviors.map((r) => r.symbol_id),
    'Behavior.state_transition_ids': document.behaviors.flatMap((r) => r.state_transition_ids),
    'Behavior.error_mapping_ids': document.behaviors.flatMap((r) => r.error_mapping_ids),
    'State transition.symbol_id': document.state_transitions.map((r) => r.symbol_id),
    'Error mapping.symbol_id': document.error_mappings.map((r) => r.symbol_id),
    'Transaction.symbol_ids': document.transactions.flatMap((r) => r.symbol_ids),
    'Dependency change.symbol_ids': document.dependency_changes.flatMap((r) => r.symbol_ids),
    'Security change.enforcement_file_id': document.security_changes.map((r) => r.enforcement_file_id),
    'Security change.enforcement_symbol_id': document.security_changes.map((r) => r.enforcement_symbol_id),
    'Observability change.instrumentation_file_id': document.observability_changes.map((r) => r.instrumentation_file_id),
    'Observability change.instrumentation_symbol_id': document.observability_changes.map((r) => r.instrumentation_symbol_id),
    'Migration.migration_file_id': document.migrations.map((r) => r.migration_file_id),
    'Migration.target_ids': document.migrations.flatMap((r) => r.target_ids),
    'Concurrency policy.scope_symbol_ids': document.concurrency_policies.flatMap((r) => r.scope_symbol_ids),
    'Blocking unknown.affected_record_ids': document.blocking_unknowns.flatMap((r) => r.affected_record_ids),
  };
}

function isSafeRepositoryPath(value) {
  return typeof value === 'string'
    && value.length > 0
    && value.normalize('NFC') === value
    && !value.startsWith('/')
    && !value.includes(':')
    && !value.includes('\\')
    && !/[\u0000-\u001f\u007f]/u.test(value)
    && !/[\u2044\u2215\u29f8\uff0f]/u.test(value)
    && !value.endsWith('/')
    && value.split('/').every((part) => part !== '' && part !== '.' && part !== '..');
}

function assertSameIds(actual, expected, label) {
  assert.deepEqual([...actual].sort(), [...expected].sort(), label);
}

function replaceStringDeep(value, from, to) {
  if (Array.isArray(value)) {
    for (let index = 0; index < value.length; index += 1) {
      if (value[index] === from) value[index] = to;
      else replaceStringDeep(value[index], from, to);
    }
  } else if (value !== null && typeof value === 'object') {
    for (const key of Object.keys(value)) {
      if (value[key] === from) value[key] = to;
      else replaceStringDeep(value[key], from, to);
    }
  }
}

const temporaryRoots = [];
after(async () => {
  await Promise.all(temporaryRoots.map((root) => rm(root, {
    recursive: true,
    force: true,
  })));
});

async function installFixture(root, artifactType, artifactId, relations, mutate) {
  const machine = structuredClone(machineFixture(artifactType));
  mutate?.(machine);
  const fixture = registeredFixture(artifactType, {
    artifactId,
    machine,
    relations,
  });
  const file = path.join(root, `${artifactId}.md`);
  await writeFile(file, fixture.bytes);
  await registerArtifact(root, file);
}

async function buildDldAuthoringContext({ extraHldResponsibility = false } = {}) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ai-sdlc-dld-context-'));
  temporaryRoots.push(root);
  await initProject(root, 'catalog-project');
  await installFixture(root, 'project-profile', 'PROF-SYS-001', {});
  await installFixture(
    root,
    'requirements',
    'REQ-SYS-001',
    { depends_on: ['PROF-SYS-001'] },
    (machine) => replaceStringDeep(machine, 'REQ-ORD-001', 'REQ-SYS-001'),
  );
  let manifest = await loadManifest(root);
  approveArtifact(manifest, 'REQ-SYS-001', 'semantic-reviewer', 'approved exact Markdown');
  await saveManifest(root, manifest);
  await installFixture(
    root,
    'architecture',
    'ARCH-SYS-001',
    {
      depends_on: ['PROF-SYS-001', 'REQ-SYS-001'],
      satisfies: ['REQ-SYS-001'],
    },
    (machine) => { machine.architecture_id = 'ARCH-SYS-001'; },
  );
  manifest = await loadManifest(root);
  approveArtifact(manifest, 'ARCH-SYS-001', 'semantic-reviewer', 'approved exact Markdown');
  await saveManifest(root, manifest);
  for (const artifactId of ['HLD-SYS-001', 'HLD-SYS-002']) {
    await installFixture(
      root,
      'high-level-design',
      artifactId,
      {
        depends_on: [
          'PROF-SYS-001', 'REQ-SYS-001', 'ARCH-SYS-001',
        ],
        satisfies: ['REQ-SYS-001'],
      },
      (machine) => {
        machine.high_level_design_id = artifactId;
        if (extraHldResponsibility && artifactId === 'HLD-SYS-001') {
          machine.components[0].responsibilities.push({
            ...structuredClone(machine.components[0].responsibilities[0]),
            component_responsibility_id: 'CRS-000002',
            statement: 'Audit the approved record.',
          });
        }
      },
    );
  }
  return {
    root,
    context: await createStableAuthoringContext({
      root,
      expectedSkill: 'designing-ai-implementation',
    }),
  };
}

const baseDldAuthority = await buildDldAuthoringContext();
const expandedDldAuthority = await buildDldAuthoringContext({
  extraHldResponsibility: true,
});

function context({ extraHldResponsibility = false } = {}) {
  return {
    status: 'ready',
    satisfies: ['REQ-SYS-001'],
    authoringContext: extraHldResponsibility
      ? expandedDldAuthority.context
      : baseDldAuthority.context,
    repositorySnapshot: new Map([
      ['src/orders/service.ts', new Set(['OrdersService.create'])],
      ['package.json', new Set()],
    ]),
  };
}

function registeredSnapshotContext() {
  return context();
}

test('DLD catalog authority is a phase-policy context of full Markdown projections', () => {
  const model = context();
  assert.equal(
    model.authoringContext.context_version,
    'ai-sdlc/authoring-context/1',
  );
  assert.deepEqual(model.authoringContext.ordered_artifact_ids, [
    'PROF-SYS-001',
    'REQ-SYS-001',
    'ARCH-SYS-001',
    'HLD-SYS-001',
    'HLD-SYS-002',
  ]);
});

// This deterministic checker validates only the documented representative model.
// It is not a production schema or runtime validator.
function checkInstructionExample(document, model, resolutionMatrix) {
  assertClosedDocument(document);

  for (const legacyAuthority of [
    'knownPaths', 'knownSymbols', 'upstreams', 'sourceBytesByArtifact',
    'authorityHashes', 'requirementRefs', 'dependsOn',
  ]) {
    assert.equal(
      Object.hasOwn(model, legacyAuthority),
      false,
      `caller authority map forbidden: ${legacyAuthority}`,
    );
  }
  const authoringContext = model.authoringContext;
  assert.equal(authoringContext.context_version, 'ai-sdlc/authoring-context/1');
  assert.equal(authoringContext.expected_skill, 'designing-ai-implementation');
  const projectionById = new Map(authoringContext.ordered_projections.map(
    (entry) => [entry.artifact_id, entry.projection],
  ));
  const hldCatalogs = new Map(authoringContext.ordered_projections
    .filter((entry) => entry.artifact_type === 'high-level-design')
    .map((entry) => [entry.artifact_id, entry.projection.records]));
  assert.ok(model.repositorySnapshot instanceof Map, 'missing registered repository snapshot');
  for (const [repositoryPath, symbols] of model.repositorySnapshot) {
    assert.ok(isSafeRepositoryPath(repositoryPath), `unsafe registered repository path: ${repositoryPath}`);
    assert.ok(symbols instanceof Set, `repository snapshot symbols must be an exact set: ${repositoryPath}`);
    symbols.forEach((symbol) => assertString(symbol, `repository snapshot symbol: ${repositoryPath}`));
  }

  assert.deepEqual(
    document.upstream_artifacts.map((r) => r.artifact_id),
    authoringContext.ordered_artifact_ids,
    'upstream set mismatch',
  );
  for (const upstream of document.upstream_artifacts) {
    const current = projectionById.get(upstream.artifact_id);
    assert.notEqual(current, undefined, `unknown upstream artifact: ${upstream.artifact_id}`);
    assert.equal(upstream.artifact_type, current.artifact_type, `wrong upstream type: ${upstream.artifact_id}`);
    assert.equal(upstream.status, current.effective_status, `wrong upstream status: ${upstream.artifact_id}`);
    assert.equal(
      upstream.content_hash,
      current.artifact_content_hash,
      `stale upstream hash: ${upstream.artifact_id}`,
    );
  }
  for (const source of document.evidence_sources) {
    const upstream = projectionById.get(source.artifact_id);
    assert.notEqual(upstream, undefined, `evidence artifact is not upstream: ${source.artifact_id}`);
    const policy = EVIDENCE_KIND_POLICY[source.kind];
    assert.notEqual(policy, undefined, `unknown evidence kind: ${source.kind}`);
    assert.equal(upstream.artifact_type, policy.artifact_type, `evidence kind mismatch: ${source.source_id}`);
    assert.equal(upstream.effective_status, policy.status, `evidence kind mismatch: ${source.source_id}`);
    assert.equal(
      source.content_hash,
      upstream.artifact_content_hash,
      `stale evidence hash: ${source.source_id}`,
    );
    const locatorKinds = new Set(Object.values(EVIDENCE_LOCATOR_POLICY).flat());
    assert.ok(
      locatorKinds.has(source.locator.kind),
      `unknown evidence locator kind: ${source.locator.kind}`,
    );
    assert.ok(
      EVIDENCE_LOCATOR_POLICY[source.kind].includes(source.locator.kind),
      `incompatible evidence locator: ${source.source_id}`,
    );
    if (source.locator.kind === 'field') {
      assert.ok(
        Object.hasOwn(upstream.fields, source.locator.value),
        `unregistered evidence profile field: ${source.locator.value}`,
      );
    } else if (source.locator.kind === 'record') {
      assert.ok(
        Object.hasOwn(upstream.records, source.locator.value),
        `unregistered evidence artifact record: ${source.locator.value}`,
      );
    } else if (source.locator.kind === 'repository-locator') {
      assert.ok(
        isSafeRepositoryPath(source.locator.value),
        `unsafe evidence repository locator: ${source.locator.value}`,
      );
      assert.ok(
        model.repositorySnapshot.has(source.locator.value),
        `unregistered evidence repository locator: ${source.locator.value}`,
      );
    } else {
      assert.equal(upstream.effective_status, 'approved', `unapproved evidence locator: ${source.source_id}`);
      assert.equal(source.locator.value, source.artifact_id,
        `unregistered evidence approval: ${source.locator.value}`);
    }
  }
  const evidenceArtifacts = new Set(document.evidence_sources.map((source) => source.artifact_id));
  for (const upstream of document.upstream_artifacts) {
    assert.ok(evidenceArtifacts.has(upstream.artifact_id), `evidence coverage missing: ${upstream.artifact_id}`);
  }

  const materials = materialRecords(document);
  const activeIds = new Set([
    document.detailed_design_id,
    ...document.evidence_sources.map((record) => record.source_id),
    ...materials.map(({ id }) => id),
  ]);
  assert.equal(activeIds.size, 1 + document.evidence_sources.length + materials.length, 'duplicate active ID');
  const retired = new Set(document.id_ledger.retired_ids);
  assert.equal(retired.size, document.id_ledger.retired_ids.length, 'duplicate retired ID');
  for (const id of retired) {
    assert.notEqual(prefixOf(id), 'DLD', `retired ID must use a local prefix: ${id}`);
    assertLocalId(id, PRIMARY_ID_PREFIX_POLICY['ID ledger.retired_ids'], 'ID ledger.retired_ids');
    const suffix = Number(id.slice(id.lastIndexOf('-') + 1));
    assert.ok(
      suffix <= document.id_ledger.high_water_marks[prefixOf(id)],
      `retired ID above high-water: ${id}`,
    );
  }
  for (const id of activeIds) {
    const prefix = prefixOf(id);
    if (prefix === 'DLD') assertArtifactId(id, 'detailed-design');
    else assertLocalId(id);
    const suffix = Number(id.slice(id.lastIndexOf('-') + 1));
    assert.ok(ID_PREFIXES.includes(prefix), `unknown prefix: ${prefix}`);
    assert.ok(suffix <= document.id_ledger.high_water_marks[prefix], `above high-water: ${id}`);
    assert.ok(!retired.has(id), `ID reuse: ${id}`);
  }

  const resolveQualified = (ref, expectedType, expectedRecordKind, expectedIdPrefix, label) => {
    assertQualifiedRef(ref, label);
    assert.ok(
      expectedIdPrefix.includes(prefixOf(ref.record_id)),
      `wrong qualified record prefix: ${label}`,
    );
    const upstream = projectionById.get(ref.artifact_id);
    assert.notEqual(upstream, undefined, `wrong artifact: ${ref.artifact_id}`);
    assert.equal(upstream.artifact_type, expectedType, `wrong artifact kind: ${label}`);
    assert.equal(upstream.records[ref.record_id]?.kind, expectedRecordKind,
      `record does not belong to artifact: ${qualifiedKey(ref)}`);
  };
  const sources = new Set(document.evidence_sources.map((record) => record.source_id));
  for (const { record } of materials) {
    assert.ok(record.source_refs.every((id) => sources.has(id)), 'dangling source_refs');
    record.requirement_refs.forEach((ref) => resolveQualified(ref, 'requirements', 'requirement', ['REQ'], 'requirement_refs'));
    record.responsibility_refs.forEach((ref) => resolveQualified(ref, 'high-level-design', 'component-responsibility', ['CRS'], 'responsibility_refs'));
  }
  for (const blocker of document.blocking_unknowns) {
    resolveQualified(blocker.resolution_owner, 'architecture', 'actor', ['ACT'], 'resolution_owner');
  }

  const seenPaths = new Set();
  assert.ok(
    isSafeRepositoryPath(document.source_layout.manifest_path),
    `unsafe source layout manifest path: ${document.source_layout.manifest_path}`,
  );
  for (const root of document.source_layout.approved_new_file_roots) {
    assert.ok(isSafeRepositoryPath(root), `unsafe approved new-file root: ${root}`);
  }
  for (const dependency of document.dependency_changes) {
    assert.ok(
      isSafeRepositoryPath(dependency.manifest_path),
      `unsafe dependency manifest path: ${dependency.manifest_path}`,
    );
    const exists = model.repositorySnapshot.has(dependency.manifest_path);
    if (dependency.change_kind === 'create') {
      assert.ok(!exists, `dependency create target already exists: ${dependency.manifest_path}`);
    } else {
      assert.ok(exists, `dependency modify target does not exist: ${dependency.manifest_path}`);
    }
  }
  for (const file of document.files) {
    assert.ok(isSafeRepositoryPath(file.path), `unsafe path: ${file.path}`);
    assert.ok(!seenPaths.has(file.path), `conflicting write: ${file.path}`);
    seenPaths.add(file.path);
    if (file.change_kind === 'create') {
      assert.ok(!model.repositorySnapshot.has(file.path), `create target already exists: ${file.path}`);
      assert.ok(document.source_layout.approved_new_file_roots.some(
        (root) => file.path === root || file.path.startsWith(`${root}/`),
      ), `new path outside approved source layout: ${file.path}`);
    } else {
      assert.ok(
        model.repositorySnapshot.has(file.path),
        `${file.change_kind} target does not exist: ${file.path}; unknown path: ${file.path}`,
      );
    }
  }
  const symbolOperationMatrix = {
    create: ['add'],
    modify: ['add', 'modify', 'delete'],
    delete: ['delete'],
  };
  for (const symbol of document.symbols) {
    const file = document.files.find((record) => record.file_id === symbol.file_id);
    if (file !== undefined) {
      assert.ok(
        symbolOperationMatrix[file.change_kind].includes(symbol.change_kind),
        `incompatible File/Symbol operation: ${file.change_kind}/${symbol.change_kind}`,
      );
    }
  }
  const seenSymbols = new Set();
  for (const symbol of document.symbols) {
    const file = document.files.find((record) => record.file_id === symbol.file_id);
    if (file !== undefined) {
      const identity = `${file.path}#${symbol.qualified_name}`;
      assert.ok(!seenSymbols.has(identity), `conflicting symbol write: ${identity}`);
      seenSymbols.add(identity);
      const exists = model.repositorySnapshot.get(file.path)?.has(symbol.qualified_name) === true;
      if (symbol.change_kind === 'add') {
        assert.ok(!exists, `add symbol target already exists: ${identity}`);
      } else {
        assert.ok(
          exists,
          `${symbol.change_kind} symbol target does not exist: ${identity}; unknown symbol: ${identity}`,
        );
      }
    }
  }

  for (const policy of document.concurrency_policies) {
    assert.ok(['none', 'policy'].includes(policy.mode), 'unspecified concurrency');
    const details = ['strategy', 'ordering', 'conflict_detection', 'retry', 'deadlock_handling'];
    if (policy.mode === 'none') {
      details.forEach((field) => assert.equal(policy[field], 'not-applicable', `incomplete none concurrency: ${field}`));
    } else {
      details.forEach((field) => assert.notEqual(policy[field], 'not-applicable', `incomplete concurrency policy: ${field}`));
    }
  }

  for (const [field, values] of Object.entries(referenceValues(document))) {
    const allowed = resolutionMatrix[field];
    assert.notEqual(allowed, undefined, `missing resolution rule: ${field}`);
    for (const value of values) {
      assertLocalId(value);
      assert.ok(allowed.includes(prefixOf(value)), `wrong-kind reference: ${field}`);
      assert.ok(activeIds.has(value), `dangling reference: ${field}`);
    }
  }

  for (const file of document.files) {
    assertSameIds(
      file.symbol_ids,
      document.symbols.filter((r) => r.file_id === file.file_id).map((r) => r.symbol_id),
      `file/symbol mismatch: ${file.file_id}`,
    );
  }
  for (const symbol of document.symbols) {
    const signature = document.signatures.find((record) => record.signature_id === symbol.signature_id);
    assert.equal(
      signature?.symbol_id,
      symbol.symbol_id,
      `symbol/signature ownership mismatch: ${symbol.symbol_id}`,
    );
    assertSameIds(
      symbol.behavior_ids,
      document.behaviors.filter((r) => r.symbol_id === symbol.symbol_id).map((r) => r.behavior_id),
      `symbol/behavior mismatch: ${symbol.symbol_id}`,
    );
    assertSameIds(
      symbol.transaction_ids,
      document.transactions.filter((r) => r.symbol_ids.includes(symbol.symbol_id)).map((r) => r.transaction_id),
      `symbol/transaction mismatch: ${symbol.symbol_id}`,
    );
    assertSameIds(
      symbol.concurrency_ids,
      document.concurrency_policies
        .filter((r) => r.scope_symbol_ids.includes(symbol.symbol_id))
        .map((r) => r.concurrency_id),
      `symbol/concurrency mismatch: ${symbol.symbol_id}`,
    );
  }
  for (const signature of document.signatures) {
    const owners = document.symbols.filter((symbol) => symbol.signature_id === signature.signature_id);
    assert.equal(owners.length, 1, `symbol/signature ownership mismatch: ${signature.signature_id}`);
    assert.equal(
      owners[0].symbol_id,
      signature.symbol_id,
      `symbol/signature ownership mismatch: ${signature.signature_id}`,
    );
  }
  for (const security of document.security_changes) {
    const symbol = document.symbols.find(
      (record) => record.symbol_id === security.enforcement_symbol_id,
    );
    assert.equal(
      symbol?.file_id,
      security.enforcement_file_id,
      `security file/symbol ownership mismatch: ${security.security_id}`,
    );
  }
  for (const observation of document.observability_changes) {
    const symbol = document.symbols.find(
      (record) => record.symbol_id === observation.instrumentation_symbol_id,
    );
    assert.equal(
      symbol?.file_id,
      observation.instrumentation_file_id,
      `observability file/symbol ownership mismatch: ${observation.observation_id}`,
    );
  }
  for (const behavior of document.behaviors) {
    assertSameIds(
      behavior.state_transition_ids,
      document.state_transitions.filter((r) => r.symbol_id === behavior.symbol_id).map((r) => r.transition_id),
      `behavior/state same-symbol mismatch: ${behavior.behavior_id}`,
    );
    assertSameIds(
      behavior.error_mapping_ids,
      document.error_mappings.filter((r) => r.symbol_id === behavior.symbol_id).map((r) => r.error_id),
      `behavior/error same-symbol mismatch: ${behavior.behavior_id}`,
    );
  }

  const materialIds = new Set(materials.map(({ id }) => id));
  const checkCoverage = (name, expectedRefs, refsField) => {
    const entries = document[name];
    assertSameIds(entries.map((entry) => qualifiedKey(entry.upstream_ref)), expectedRefs.map(qualifiedKey), `${name} domain mismatch`);
    for (const entry of entries) {
      entry.record_ids.forEach((id) => {
        assertLocalId(id, MATERIAL_PREFIXES, `${name}.record_ids`);
        assert.ok(materialIds.has(id), `invalid coverage record: ${id}`);
      });
      for (const { id, record } of materials) {
        assert.equal(
          entry.record_ids.includes(id),
          record[refsField].some((ref) => qualifiedKey(ref) === qualifiedKey(entry.upstream_ref)),
          `coverage mismatch: ${qualifiedKey(entry.upstream_ref)}/${id}`,
        );
      }
    }
  };
  const requirementRefs = authoringContext.ordered_projections
    .filter((entry) => entry.artifact_type === 'requirements')
    .flatMap((entry) => Object.entries(entry.projection.records)
      .filter(([, descriptor]) => descriptor.kind === 'requirement')
      .map(([recordId]) => qualified(entry.artifact_id, recordId)));
  checkCoverage('requirement_coverage', requirementRefs, 'requirement_refs');
  const responsibilityRefs = authoringContext.ordered_projections
    .filter((entry) => entry.artifact_type === 'high-level-design')
    .flatMap((entry) => Object.entries(entry.projection.records)
      .filter(([, descriptor]) => descriptor.kind === 'component-responsibility')
      .map(([recordId]) => qualified(entry.artifact_id, recordId)));
  checkCoverage('responsibility_coverage', responsibilityRefs, 'responsibility_refs');

  assert.equal(model.status, document.blocking_unknowns.length === 0 ? 'ready' : 'blocked', 'status gate');
  return true;
}

function representativeDetailedDesign() {
  const authority = context().authoringContext;
  const authorityHashes = new Map(authority.ordered_projections.map(
    (entry) => [entry.artifact_id, entry.artifact_content_hash],
  ));
  const requirementRefs = [qualified('REQ-SYS-001', 'REQ-SYS-001')];
  const responsibilityRefs = [
    qualified('HLD-SYS-001', 'CRS-000001'),
    qualified('HLD-SYS-002', 'CRS-000001'),
  ];
  const sourceRefs = [
    'SRC-000001', 'SRC-000002', 'SRC-000003', 'SRC-000004', 'SRC-000005',
    'SRC-000006', 'SRC-000007',
  ];
  const material = (record) => ({
    ...record,
    source_refs: sourceRefs,
    requirement_refs: structuredClone(requirementRefs),
    responsibility_refs: structuredClone(responsibilityRefs),
  });
  const coverageIds = [
    'LAY-000001', 'FIL-000001', 'FIL-000002', 'SYM-000001', 'SYM-000002',
    'SIG-000001', 'SIG-000002', 'BEH-000001', 'BEH-000002', 'STA-000001',
    'ERR-000001', 'TXN-000001', 'DEP-000001', 'SEC-000001', 'OBS-000001',
    'MIG-000001', 'CON-000001', 'CON-000002',
  ];
  return {
    schema_version: '1.0',
    artifact_type: 'detailed-design',
    detailed_design_id: 'DLD-SYS-001',
    upstream_artifacts: [
      { artifact_id: 'PROF-SYS-001', artifact_type: 'project-profile', status: 'ready', content_hash: authorityHashes.get('PROF-SYS-001') },
      { artifact_id: 'REQ-SYS-001', artifact_type: 'requirements', status: 'approved', content_hash: authorityHashes.get('REQ-SYS-001') },
      { artifact_id: 'ARCH-SYS-001', artifact_type: 'architecture', status: 'approved', content_hash: authorityHashes.get('ARCH-SYS-001') },
      { artifact_id: 'HLD-SYS-001', artifact_type: 'high-level-design', status: 'ready', content_hash: authorityHashes.get('HLD-SYS-001') },
      { artifact_id: 'HLD-SYS-002', artifact_type: 'high-level-design', status: 'ready', content_hash: authorityHashes.get('HLD-SYS-002') },
    ],
    id_ledger: {
      high_water_marks: Object.fromEntries(ID_PREFIXES.map(
        (prefix) => [prefix, prefix === 'SRC' ? 7 : ['FIL', 'SYM', 'SIG', 'BEH', 'CON'].includes(prefix) ? 2 : 1],
      )),
      retired_ids: [],
    },
    evidence_sources: [
      { source_id: 'SRC-000001', kind: 'profile', artifact_id: 'PROF-SYS-001', locator: { kind: 'field', value: '/source_layout/value' }, content_hash: authorityHashes.get('PROF-SYS-001') },
      { source_id: 'SRC-000002', kind: 'requirement', artifact_id: 'REQ-SYS-001', locator: { kind: 'record', value: 'REQ-SYS-001' }, content_hash: authorityHashes.get('REQ-SYS-001') },
      { source_id: 'SRC-000003', kind: 'architecture', artifact_id: 'ARCH-SYS-001', locator: { kind: 'record', value: 'ACT-000001' }, content_hash: authorityHashes.get('ARCH-SYS-001') },
      { source_id: 'SRC-000004', kind: 'high-level-design', artifact_id: 'HLD-SYS-001', locator: { kind: 'record', value: 'CRS-000001' }, content_hash: authorityHashes.get('HLD-SYS-001') },
      { source_id: 'SRC-000005', kind: 'high-level-design', artifact_id: 'HLD-SYS-002', locator: { kind: 'record', value: 'CRS-000001' }, content_hash: authorityHashes.get('HLD-SYS-002') },
      { source_id: 'SRC-000006', kind: 'profile', artifact_id: 'PROF-SYS-001', locator: { kind: 'repository-locator', value: 'src/orders/service.ts' }, content_hash: authorityHashes.get('PROF-SYS-001') },
      { source_id: 'SRC-000007', kind: 'requirement', artifact_id: 'REQ-SYS-001', locator: { kind: 'approval', value: 'REQ-SYS-001' }, content_hash: authorityHashes.get('REQ-SYS-001') },
    ],
    source_layout: material({ layout_id: 'LAY-000001', manifest_path: '.ai-sdlc/source-layout.json', approved_new_file_roots: ['src/orders'] }),
    files: [
      material({ file_id: 'FIL-000001', path: 'src/orders/service.ts', change_kind: 'modify', source_layout_id: 'LAY-000001', symbol_ids: ['SYM-000001'] }),
      material({ file_id: 'FIL-000002', path: 'src/orders/order-policy.ts', change_kind: 'create', source_layout_id: 'LAY-000001', symbol_ids: ['SYM-000002'] }),
    ],
    symbols: [
      material({ symbol_id: 'SYM-000001', file_id: 'FIL-000001', qualified_name: 'OrdersService.create', symbol_kind: 'method', change_kind: 'modify', signature_id: 'SIG-000001', behavior_ids: ['BEH-000001'], transaction_ids: ['TXN-000001'], concurrency_ids: ['CON-000001'] }),
      material({ symbol_id: 'SYM-000002', file_id: 'FIL-000002', qualified_name: 'evaluateOrderPolicy', symbol_kind: 'function', change_kind: 'add', signature_id: 'SIG-000002', behavior_ids: ['BEH-000002'], transaction_ids: [], concurrency_ids: ['CON-000002'] }),
    ],
    signatures: [
      material({ signature_id: 'SIG-000001', symbol_id: 'SYM-000001', inputs: [{ name: 'command', type: 'CreateOrderCommand', required: true, validation: 'schema-valid' }], outputs: [{ type: 'Promise<Order>', meaning: 'persisted order' }], throws: ['OrderConflictError'] }),
      material({ signature_id: 'SIG-000002', symbol_id: 'SYM-000002', inputs: [{ name: 'order', type: 'OrderDraft', required: true, validation: 'normalized' }], outputs: [{ type: 'PolicyDecision', meaning: 'allow or reject' }], throws: [] }),
    ],
    behaviors: [
      material({ behavior_id: 'BEH-000001', symbol_id: 'SYM-000001', preconditions: ['command is valid'], postconditions: ['order is committed'], invariants: ['one order per idempotency key'], algorithm: ['validate', 'persist atomically', 'return order'], state_transition_ids: ['STA-000001'], error_mapping_ids: ['ERR-000001'] }),
      material({ behavior_id: 'BEH-000002', symbol_id: 'SYM-000002', preconditions: ['order is normalized'], postconditions: ['decision is deterministic'], invariants: ['no persistence'], algorithm: ['evaluate policy predicates', 'return decision'], state_transition_ids: [], error_mapping_ids: [] }),
    ],
    state_transitions: [material({ transition_id: 'STA-000001', symbol_id: 'SYM-000001', from_state: 'pending', event: 'commit', guard: 'version unchanged', to_state: 'created', side_effects: ['emit order-created'] })],
    error_mappings: [material({ error_id: 'ERR-000001', symbol_id: 'SYM-000001', condition: 'version changed', internal_error: 'VersionConflict', external_error: 'ORDER_CONFLICT', retryable: true, recovery: 'caller retries once' })],
    transactions: [material({ transaction_id: 'TXN-000001', symbol_ids: ['SYM-000001'], boundary: 'create order', isolation: 'repeatable-read', atomicity: 'order and outbox commit together', idempotency: 'command key is unique', commit_condition: 'order and outbox writes succeed', rollback: 'rollback both writes' })],
    dependency_changes: [material({ dependency_id: 'DEP-000001', manifest_path: 'package.json', change_kind: 'modify', package_name: 'order-policy', from_version: 'absent', to_version: '1.0.0', reason: 'shared policy evaluation', symbol_ids: ['SYM-000002'] })],
    security_changes: [material({ security_id: 'SEC-000001', enforcement_file_id: 'FIL-000001', enforcement_symbol_id: 'SYM-000001', threat: 'cross-tenant write', control: 'tenant authorization before persistence', verification: 'deny mismatched tenant' })],
    observability_changes: [material({ observation_id: 'OBS-000001', instrumentation_file_id: 'FIL-000001', instrumentation_symbol_id: 'SYM-000001', signal: 'order_create_total', fields: ['result', 'tenant_hash'], privacy: 'hash tenant and omit payload', alert_condition: 'conflicts exceed threshold', runbook: 'docs/runbooks/order-conflicts.md' })],
    migrations: [material({ migration_id: 'MIG-000001', migration_file_id: 'FIL-000002', target_ids: ['TXN-000001'], preconditions: 'orders table exists', forward_algorithm: 'add idempotency index', compatibility_window: 'one release', rollback_trigger: 'conflict rate exceeds threshold', rollback_algorithm: 'drop new index', verification: 'query index catalog and sample writes' })],
    concurrency_policies: [
      material({ concurrency_id: 'CON-000001', scope_symbol_ids: ['SYM-000001'], mode: 'policy', strategy: 'optimistic version check', ordering: 'compare version before commit', conflict_detection: 'reject changed version', retry: 'caller retries once', deadlock_handling: 'not possible without locks' }),
      material({ concurrency_id: 'CON-000002', scope_symbol_ids: ['SYM-000002'], mode: 'none', strategy: 'not-applicable', ordering: 'not-applicable', conflict_detection: 'not-applicable', retry: 'not-applicable', deadlock_handling: 'not-applicable' }),
    ],
    requirement_coverage: [{ upstream_ref: structuredClone(requirementRefs[0]), record_ids: [...coverageIds] }],
    responsibility_coverage: responsibilityRefs.map((upstream_ref) => ({ upstream_ref: structuredClone(upstream_ref), record_ids: [...coverageIds] })),
    decisions: [],
    blocking_unknowns: [],
  };
}

function structuredEvidenceDetailedDesign() {
  return representativeDetailedDesign();
}

test('entry, exact relations, status, lifecycle, and validation boundaries remain closed', async () => {
  const text = await readFile(skillPath, 'utf8');
  const reference = await readFile(referencePath, 'utf8');
  const { attributes } = parseFrontmatter(text);
  assert.deepEqual(Object.keys(attributes), ['name', 'description']);
  assert.equal(attributes.description, 'Use when the router explicitly returns invoke-skill with next_skill designing-ai-implementation.');
  assert.match(text, /Enter only when.*`action: invoke-skill`.*`next_skill: designing-ai-implementation`/is);
  assert.match(text, /missing artifact.*allocate.*new stable artifact ID/is);
  assert.match(text, /draft or stale artifact.*preserve.*router-selected artifact ID and path/is);
  assert.match(text, /Codex.*Claude.*Gemini/is);
  assert.match(text, /`depends_on`.*exactly.*current Profile.*every active approved Requirement.*current approved Architecture.*every current ready High-Level Design.*no other/is);
  assert.match(text, /coverage, reference, identity, path, symbol, safety, concurrency, evidence, or decision gap.*`status: blocked`/is);
  assert.match(text, /empty `blocking_unknowns`.*complete closed contract.*`status: ready`/is);
  assert.match(text, /never edit product source|do not edit product source/i);
  assert.deepEqual(machineContract(text).validators, [
    '<absolute-artifact-graph> register <root> <absolute-artifact-path>',
    '<absolute-artifact-graph> validate <root>',
    '<absolute-artifact-graph> route <root>',
  ]);
  assert.match(`${text}\n${reference}`, /artifact-graph validate.*only.*graph.*lifecycle.*not.*Detailed Design.*content-schema/is);
});

test('SKILL requires qualified cross-artifact refs and exact-current upstream hashes', async () => {
  const text = await readFile(skillPath, 'utf8');
  assert.match(text, /upstream_artifacts.*equal.*`depends_on`.*exact current content hash/is);
  assert.match(text, /closed.*`artifact_id`.*`record_id`.*naked.*invalid/is);
  assert.match(text, /resolution owner.*qualified.*Architecture Actor/is);
  assert.match(text, /## Detailed Design Contract[\s\S]*exact file[\s\S]*concurrency/i);
});

test('reference closes every instantiated root, nested, qualified-ref, and coverage shape', async () => {
  const text = await readFile(referencePath, 'utf8');
  for (const [label, keys] of Object.entries(SHAPES)) {
    assert.deepEqual(closedKeys(text, label), keys, label);
  }
  assert.match(text, /unknown keys.*forbidden/is);
  assert.match(text, /types and cardinalities/is);
});

test('reference defines local resolution, inherited refs, qualified coverage iff, and stable IDs', async () => {
  const text = await readFile(referencePath, 'utf8');
  assert.ok(text.includes('^DLD-[A-Z]{3}-[0-9]{3}$'));
  assert.deepEqual(exactValues(text, 'ID prefixes'), ID_PREFIXES);
  assert.deepEqual(jsonContract(text, 'Resolution matrix'), RESOLUTION_MATRIX);
  assert.deepEqual(jsonContract(text, 'Inheritance matrix'), INHERITANCE_MATRIX);
  assert.deepEqual(jsonContract(text, 'Coverage relations'), COVERAGE_RELATIONS);
  assert.deepEqual(jsonContract(text, 'Evidence kind policy'), EVIDENCE_KIND_POLICY);
  assert.deepEqual(jsonContract(text, 'Evidence locator policy'), EVIDENCE_LOCATOR_POLICY);
  assert.deepEqual(jsonContract(text, 'HLD projection kind policy'), HLD_CATALOG_KIND_POLICY);
  assert.deepEqual(jsonContract(text, 'Artifact ID formats'), ARTIFACT_ID_FORMATS);
  assert.deepEqual(jsonContract(text, 'Local ID formats'), LOCAL_ID_FORMATS);
  assert.deepEqual(jsonContract(text, 'Primary ID prefix policy'), PRIMARY_ID_PREFIX_POLICY);
  assert.deepEqual(jsonContract(text, 'Enum policy'), ENUM_POLICY);
  assert.match(text, /cross-artifact.*Qualified record reference.*naked.*forbidden/is);
  assert.match(text, /repair.*preserve.*entire `id_ledger`/is);
  assert.match(text, /deleted.*`retired_ids`.*never reused/is);
  assert.match(text, /created File.*only added Symbols.*deleted File.*only deleted Symbols.*modified File.*added, modified, or deleted Symbols/is);
  assert.match(
    text,
    /projector-issued.*context.*Manifest.*revision.*Full Markdown.*only.*authority.*projection.*derived/is,
  );
  assert.match(text, /reject.*caller maps.*source.*hash.*records.*approvals.*expected upstream/is);
  assert.match(text, /semantic kind.*`component-responsibility`.*parallel coverage domain.*authority/is);
});

test('checker executes root constants and every required root 1..n cardinality', () => {
  const wrongSchema = representativeDetailedDesign();
  wrongSchema.schema_version = '2.0';
  assert.throws(() => checkInstructionExample(wrongSchema, context(), RESOLUTION_MATRIX));

  const wrongArtifactType = representativeDetailedDesign();
  wrongArtifactType.artifact_type = 'implementation';
  assert.throws(() => checkInstructionExample(wrongArtifactType, context(), RESOLUTION_MATRIX));

  for (const collection of REQUIRED_ROOT_COLLECTIONS) {
    const document = representativeDetailedDesign();
    document[collection] = [];
    assert.throws(
      () => checkInstructionExample(document, context(), RESOLUTION_MATRIX),
      new RegExp(`cardinality: ${collection}`),
    );
  }
});

test('current ready HLD catalog additions expand the responsibility coverage domain', () => {
  const document = representativeDetailedDesign();
  const model = context({ extraHldResponsibility: true });
  const current = model.authoringContext.ordered_projections.find(
    (entry) => entry.artifact_id === 'HLD-SYS-001',
  );
  document.upstream_artifacts.find(
    (upstream) => upstream.artifact_id === 'HLD-SYS-001',
  ).content_hash = current.artifact_content_hash;
  for (const source of document.evidence_sources) {
    if (source.artifact_id === 'HLD-SYS-001') {
      source.content_hash = current.artifact_content_hash;
    }
  }

  assert.throws(
    () => checkInstructionExample(document, model, RESOLUTION_MATRIX),
    /responsibility_coverage domain mismatch/,
  );
});

test('candidate source, hash, and upstream shrink cannot redefine DLD authority', () => {
  const document = representativeDetailedDesign();
  document.upstream_artifacts = document.upstream_artifacts.filter(
    (upstream) => upstream.artifact_id !== 'HLD-SYS-002',
  );
  document.evidence_sources = document.evidence_sources.filter(
    (source) => source.artifact_id !== 'HLD-SYS-002',
  );

  assert.throws(
    () => checkInstructionExample(document, context(), RESOLUTION_MATRIX),
    /upstream set mismatch/,
  );
});

test('checker executes every nested 1..n cardinality declared by the contract', () => {
  const mutations = [
    [(doc) => { doc.source_layout.approved_new_file_roots = []; }, /Source layout\.approved_new_file_roots must be nonempty/],
    [(doc) => { doc.files[0].symbol_ids = []; }, /File change\.symbol_ids must be nonempty/],
    [(doc) => { doc.symbols[0].behavior_ids = []; }, /Symbol change\.behavior_ids must be nonempty/],
    [(doc) => { doc.symbols[0].concurrency_ids = []; }, /Symbol change\.concurrency_ids must be nonempty/],
    [(doc) => { doc.signatures[0].outputs = []; }, /Signature\.outputs must be nonempty/],
    [(doc) => { doc.behaviors[0].algorithm = []; }, /Behavior\.algorithm must be nonempty/],
    [(doc) => { doc.transactions[0].symbol_ids = []; }, /Transaction\.symbol_ids must be nonempty/],
    [(doc) => { doc.dependency_changes[0].symbol_ids = []; }, /Dependency change\.symbol_ids must be nonempty/],
    [(doc) => { doc.observability_changes[0].fields = []; }, /Observability change\.fields must be nonempty/],
    [(doc) => { doc.migrations[0].target_ids = []; }, /Migration\.target_ids must be nonempty/],
    [(doc) => { doc.concurrency_policies[0].scope_symbol_ids = []; }, /Concurrency policy\.scope_symbol_ids must be nonempty/],
    [(doc) => { doc.requirement_coverage[0].record_ids = []; }, /requirement_coverage\.record_ids must be nonempty/],
  ];
  for (const [mutate, error] of mutations) {
    const document = representativeDetailedDesign();
    mutate(document);
    assert.throws(() => checkInstructionExample(document, context(), RESOLUTION_MATRIX), error);
  }
});

test('checker rejects incomplete artifact IDs and non-six-digit local IDs', () => {
  const malformedArtifact = representativeDetailedDesign();
  malformedArtifact.detailed_design_id = 'DLD-x-1';
  assert.throws(
    () => checkInstructionExample(malformedArtifact, context(), RESOLUTION_MATRIX),
    /malformed artifact ID: DLD-x-1/,
  );

  const malformedLocal = representativeDetailedDesign();
  malformedLocal.evidence_sources[0].source_id = 'SRC-x-1';
  assert.throws(
    () => checkInstructionExample(malformedLocal, context(), RESOLUTION_MATRIX),
    /malformed local ID: SRC-x-1/,
  );
});

test('every primary, aggregate, nested, and retired ID uses its declared prefix', () => {
  const wrongEvidenceId = representativeDetailedDesign();
  wrongEvidenceId.evidence_sources[0].source_id = 'FIL-000003';
  wrongEvidenceId.id_ledger.high_water_marks.FIL = 3;
  assert.throws(
    () => checkInstructionExample(wrongEvidenceId, context(), RESOLUTION_MATRIX),
    /wrong local ID prefix: Evidence source\.source_id/,
  );

  const wrongFileId = representativeDetailedDesign();
  wrongFileId.files[0].file_id = 'SYM-000003';
  wrongFileId.id_ledger.high_water_marks.SYM = 3;
  assert.throws(
    () => checkInstructionExample(wrongFileId, context(), RESOLUTION_MATRIX),
    /wrong local ID prefix: File change\.file_id/,
  );

  const wrongSignatureId = representativeDetailedDesign();
  wrongSignatureId.signatures[0].signature_id = 'BEH-000003';
  wrongSignatureId.id_ledger.high_water_marks.BEH = 3;
  assert.throws(
    () => checkInstructionExample(wrongSignatureId, context(), RESOLUTION_MATRIX),
    /wrong local ID prefix: Signature\.signature_id/,
  );

  const wrongSourceRef = representativeDetailedDesign();
  wrongSourceRef.source_layout.source_refs = ['FIL-000001'];
  assert.throws(
    () => checkInstructionExample(wrongSourceRef, context(), RESOLUTION_MATRIX),
    /wrong local ID prefix: Source layout\.source_refs/,
  );

  const wrongCoverageId = representativeDetailedDesign();
  wrongCoverageId.requirement_coverage[0].record_ids[0] = 'SRC-000001';
  assert.throws(
    () => checkInstructionExample(wrongCoverageId, context(), RESOLUTION_MATRIX),
    /wrong local ID prefix: requirement_coverage\.record_ids/,
  );

  const wrongNestedRef = representativeDetailedDesign();
  wrongNestedRef.signatures[0].symbol_id = 'FIL-000001';
  assert.throws(
    () => checkInstructionExample(wrongNestedRef, context(), RESOLUTION_MATRIX),
    /wrong-kind reference: Signature\.symbol_id/,
  );

  const artifactIdInRetiredLocals = representativeDetailedDesign();
  artifactIdInRetiredLocals.id_ledger.retired_ids = ['DLD-OLD-001'];
  assert.throws(
    () => checkInstructionExample(artifactIdInRetiredLocals, context(), RESOLUTION_MATRIX),
    /retired ID must use a local prefix: DLD-OLD-001/,
  );
});

test('checker executes every directly declared Detailed Design enum', () => {
  const mutations = [
    [(doc) => { doc.files[0].change_kind = 'rename'; }, /invalid enum: File change\.change_kind/],
    [(doc) => { doc.symbols[0].change_kind = 'rename'; }, /invalid enum: Symbol change\.change_kind/],
    [(doc) => { doc.symbols[0].symbol_kind = 'procedure'; }, /invalid enum: Symbol change\.symbol_kind/],
    [(doc) => { doc.dependency_changes[0].change_kind = 'delete'; }, /invalid enum: Dependency change\.change_kind/],
    [(doc) => { doc.concurrency_policies[0].mode = 'unspecified'; }, /invalid enum: Concurrency policy\.mode/],
  ];
  for (const [mutate, error] of mutations) {
    const document = representativeDetailedDesign();
    mutate(document);
    assert.throws(() => checkInstructionExample(document, context(), RESOLUTION_MATRIX), error);
  }
});

test('one registered repository snapshot is the only path, symbol, and locator authority', () => {
  const model = registeredSnapshotContext();
  assert.ok(model.repositorySnapshot instanceof Map);
  assert.equal(Object.hasOwn(model, 'knownPaths'), false);
  assert.equal(Object.hasOwn(model, 'knownSymbols'), false);
  assert.equal(Object.hasOwn(model, 'upstreams'), false);
  assert.equal(model.repositorySnapshot.has('src/orders/order-policy.ts'), false);
  assert.equal(
    [...model.repositorySnapshot.values()].some(
      (symbols) => symbols.has('evaluateOrderPolicy'),
    ),
    false,
  );
  assert.equal(checkInstructionExample(representativeDetailedDesign(), model, RESOLUTION_MATRIX), true);

  const driveRelativeSnapshot = registeredSnapshotContext();
  driveRelativeSnapshot.repositorySnapshot.set('C:outside.ts', new Set());
  assert.throws(
    () => checkInstructionExample(
      representativeDetailedDesign(),
      driveRelativeSnapshot,
      RESOLUTION_MATRIX,
    ),
    /unsafe registered repository path: C:outside\.ts/,
  );
});

test('checker rejects three independently injected contradictory repository authorities', () => {
  const mutations = [
    [
      (model) => { model.knownPaths = new Set(['src/orders/order-policy.ts']); },
      /caller authority map forbidden: knownPaths/,
    ],
    [
      (model) => {
        model.knownSymbols = new Map([
          ['src/orders/order-policy.ts', new Set(['evaluateOrderPolicy'])],
        ]);
      },
      /caller authority map forbidden: knownSymbols/,
    ],
    [
      (model) => {
        model.upstreams = new Map();
      },
      /caller authority map forbidden: upstreams/,
    ],
  ];
  for (const [mutate, error] of mutations) {
    const model = registeredSnapshotContext();
    mutate(model);
    assert.throws(
      () => checkInstructionExample(representativeDetailedDesign(), model, RESOLUTION_MATRIX),
      error,
    );
  }
});

test('evidence kinds are closed and bound to the selected artifact type and status', () => {
  const fabricated = representativeDetailedDesign();
  fabricated.evidence_sources[0].kind = 'fabricated';
  assert.throws(
    () => checkInstructionExample(fabricated, context(), RESOLUTION_MATRIX),
    /unknown evidence kind: fabricated/,
  );

  const wrongKindForArtifact = representativeDetailedDesign();
  wrongKindForArtifact.evidence_sources[0].kind = 'requirement';
  assert.throws(
    () => checkInstructionExample(wrongKindForArtifact, context(), RESOLUTION_MATRIX),
    /evidence kind mismatch: SRC-000001/,
  );

  const missingForUpstream = representativeDetailedDesign();
  missingForUpstream.evidence_sources = missingForUpstream.evidence_sources.filter(
    (source) => source.artifact_id !== 'HLD-SYS-002',
  );
  for (const { record } of materialRecords(missingForUpstream)) {
    record.source_refs = record.source_refs.filter((id) => id !== 'SRC-000005');
  }
  assert.throws(
    () => checkInstructionExample(missingForUpstream, context(), RESOLUTION_MATRIX),
    /evidence coverage missing: HLD-SYS-002/,
  );
});

test('closed Evidence locators resolve registered fields, records, repository paths, and approvals', () => {
  assert.equal(
    checkInstructionExample(structuredEvidenceDetailedDesign(), context(), RESOLUTION_MATRIX),
    true,
  );

  const inventedKind = structuredEvidenceDetailedDesign();
  inventedKind.evidence_sources[0].locator.kind = 'fabricated';
  assert.throws(
    () => checkInstructionExample(inventedKind, context(), RESOLUTION_MATRIX),
    /unknown evidence locator kind: fabricated/,
  );

  const fabricatedRecord = structuredEvidenceDetailedDesign();
  fabricatedRecord.evidence_sources[1].locator.value = 'FAB-000001';
  assert.throws(
    () => checkInstructionExample(fabricatedRecord, context(), RESOLUTION_MATRIX),
    /unregistered evidence artifact record: FAB-000001/,
  );

  const unsafeRepositoryPath = structuredEvidenceDetailedDesign();
  unsafeRepositoryPath.evidence_sources[5].locator.value = '../outside.ts';
  assert.throws(
    () => checkInstructionExample(unsafeRepositoryPath, context(), RESOLUTION_MATRIX),
    /unsafe evidence repository locator: \.\.\/outside\.ts/,
  );

  const driveRelativeRepositoryPath = structuredEvidenceDetailedDesign();
  driveRelativeRepositoryPath.evidence_sources[5].locator.value = 'C:outside.ts';
  assert.throws(
    () => checkInstructionExample(driveRelativeRepositoryPath, context(), RESOLUTION_MATRIX),
    /unsafe evidence repository locator: C:outside\.ts/,
  );

  const missingRepositoryPath = structuredEvidenceDetailedDesign();
  missingRepositoryPath.evidence_sources[5].locator.value = 'src/orders/missing.ts';
  assert.throws(
    () => checkInstructionExample(missingRepositoryPath, context(), RESOLUTION_MATRIX),
    /unregistered evidence repository locator: src\/orders\/missing\.ts/,
  );

  const incompatibleLocator = structuredEvidenceDetailedDesign();
  incompatibleLocator.evidence_sources[1].locator = {
    kind: 'field',
    value: '/source_layout/value',
  };
  assert.throws(
    () => checkInstructionExample(incompatibleLocator, context(), RESOLUTION_MATRIX),
    /incompatible evidence locator: SRC-000002/,
  );

  const unapprovedLocator = structuredEvidenceDetailedDesign();
  unapprovedLocator.evidence_sources[3].locator = {
    kind: 'approval',
    value: 'REQ-SYS-001',
  };
  assert.throws(
    () => checkInstructionExample(unapprovedLocator, context(), RESOLUTION_MATRIX),
    /incompatible evidence locator: SRC-000004/,
  );
});

test('representative model is fully closed and disambiguates equal CRS IDs from two HLDs', () => {
  const document = representativeDetailedDesign();
  const model = context();
  assert.equal(document.responsibility_coverage.length, 2);
  assert.equal(document.responsibility_coverage[0].upstream_ref.record_id, 'CRS-000001');
  assert.equal(document.responsibility_coverage[1].upstream_ref.record_id, 'CRS-000001');
  assert.notEqual(
    document.responsibility_coverage[0].upstream_ref.artifact_id,
    document.responsibility_coverage[1].upstream_ref.artifact_id,
  );
  assert.equal(checkInstructionExample(document, model, RESOLUTION_MATRIX), true);
});

test('checker rejects an incomplete exact-key shape before domain semantics', () => {
  const document = representativeDetailedDesign();
  delete document.files[0].change_kind;
  assert.throws(
    () => checkInstructionExample(document, context(), RESOLUTION_MATRIX),
    /File change exact keys/,
  );
});

test('checker rejects naked cross-artifact IDs, wrong artifacts, and stale well-formed hashes', () => {
  const naked = representativeDetailedDesign();
  naked.files[0].responsibility_refs[0] = 'CRS-000001';
  assert.throws(() => checkInstructionExample(naked, context(), RESOLUTION_MATRIX), /Qualified record reference must be an object/);

  const wrongArtifact = representativeDetailedDesign();
  wrongArtifact.files[0].responsibility_refs[0].artifact_id = 'ARCH-SYS-001';
  assert.throws(() => checkInstructionExample(wrongArtifact, context(), RESOLUTION_MATRIX), /wrong artifact kind: responsibility_refs/);

  const staleHash = representativeDetailedDesign();
  staleHash.upstream_artifacts[3].content_hash = hash('9');
  assert.throws(() => checkInstructionExample(staleHash, context(), RESOLUTION_MATRIX), /stale upstream hash: HLD-SYS-001/);
});

test('resolution owner must be a qualified Architecture ACT reference', () => {
  const blocked = representativeDetailedDesign();
  blocked.id_ledger.high_water_marks.UNK = 1;
  blocked.blocking_unknowns.push({
    unknown_id: 'UNK-000001',
    question: 'Who owns the rollout decision?',
    evidence_needed: 'approved owner assignment',
    affected_record_ids: ['MIG-000001'],
    resolution_owner: qualified('ARCH-SYS-001', 'ACT-000001'),
    source_refs: ['SRC-000003'],
    requirement_refs: [qualified('REQ-SYS-001', 'REQ-SYS-001')],
    responsibility_refs: [
      qualified('HLD-SYS-001', 'CRS-000001'),
      qualified('HLD-SYS-002', 'CRS-000001'),
    ],
  });
  blocked.requirement_coverage[0].record_ids.push('UNK-000001');
  blocked.responsibility_coverage.forEach((entry) => entry.record_ids.push('UNK-000001'));
  const blockedContext = { ...context(), status: 'blocked' };
  assert.equal(checkInstructionExample(blocked, blockedContext, RESOLUTION_MATRIX), true);

  blocked.blocking_unknowns[0].resolution_owner = 'ACT-000001';
  assert.throws(() => checkInstructionExample(blocked, blockedContext, RESOLUTION_MATRIX), /Qualified record reference must be an object/);
});

test('checker rejects unsafe paths, unknown symbols, conflicting writes, and unspecified concurrency', () => {
  const mutations = [
    [(doc) => { doc.files[1].path = '../outside.ts'; }, /unsafe path: \.\.\/outside\.ts/],
    [(doc) => { doc.files[1].path = 'C:outside.ts'; }, /unsafe path: C:outside\.ts/],
    [(doc) => { doc.files[1].path = 'src/file.ts:stream'; }, /unsafe path: src\/file\.ts:stream/],
    [(doc) => { doc.files[1].path = 'src∕outside.ts'; }, /unsafe path: src∕outside\.ts/],
    [(doc) => { doc.files[1].path = 'src/cafe\u0301.ts'; }, /unsafe path/],
    [(doc) => { doc.symbols[0].qualified_name = 'OrdersService.missing'; }, /unknown symbol/],
    [(doc) => { doc.files[1].path = 'src\/orders\/service.ts'; }, /conflicting write/],
    [(doc) => { doc.concurrency_policies[0].mode = 'unspecified'; }, /unspecified concurrency/],
  ];
  for (const [mutate, error] of mutations) {
    const document = representativeDetailedDesign();
    mutate(document);
    assert.throws(() => checkInstructionExample(document, context(), RESOLUTION_MATRIX), error);
  }
});

test('source layout manifest path uses the complete File path safety rule', () => {
  for (const unsafe of [
    '../outside.json',
    '/absolute/layout.json',
    'C:layout.json',
    'c:/layout.json',
    'config\\layout.json',
    'config/layout.json:stream',
    'config∕layout.json',
    'config/./layout.json',
    'config//layout.json',
    'config/',
  ]) {
    const document = representativeDetailedDesign();
    document.source_layout.manifest_path = unsafe;
    assert.throws(
      () => checkInstructionExample(document, context(), RESOLUTION_MATRIX),
      /unsafe source layout manifest path/,
      unsafe,
    );
  }
});

test('every approved new-file root uses the complete File path safety rule', () => {
  for (const unsafe of [
    '../outside',
    '/absolute/root',
    'C:outside',
    'c:/outside',
    'src\\orders',
    'src/orders:stream',
    'src∕orders',
    'src/./orders',
    'src//orders',
    'src/orders/',
  ]) {
    const document = representativeDetailedDesign();
    document.source_layout.approved_new_file_roots = [unsafe];
    assert.throws(
      () => checkInstructionExample(document, context(), RESOLUTION_MATRIX),
      /unsafe approved new-file root/,
      unsafe,
    );
  }
});

test('every Dependency change manifest path uses the complete File path safety rule', () => {
  for (const unsafe of [
    '../outside/package.json',
    '/absolute/package.json',
    'C:package.json',
    'c:/package.json',
    'config\\package.json',
    'config/package.json:stream',
    'config∕package.json',
    'config/./package.json',
    'config//package.json',
    'config/',
  ]) {
    const document = representativeDetailedDesign();
    document.dependency_changes[0].manifest_path = unsafe;
    assert.throws(
      () => checkInstructionExample(document, context(), RESOLUTION_MATRIX),
      /unsafe dependency manifest path/,
      unsafe,
    );
  }
});

test('repository existence is enforced by each File and Symbol operation', () => {
  const createExistingFile = representativeDetailedDesign();
  const createExistingFileContext = context();
  createExistingFileContext.repositorySnapshot.set('src/orders/order-policy.ts', new Set());
  assert.throws(
    () => checkInstructionExample(createExistingFile, createExistingFileContext, RESOLUTION_MATRIX),
    /create target already exists: src\/orders\/order-policy\.ts/,
  );

  const modifyMissingFile = representativeDetailedDesign();
  modifyMissingFile.files[0].path = 'src/orders/missing.ts';
  assert.throws(
    () => checkInstructionExample(modifyMissingFile, context(), RESOLUTION_MATRIX),
    /modify target does not exist: src\/orders\/missing\.ts/,
  );

  const addExistingSymbol = representativeDetailedDesign();
  addExistingSymbol.symbols[0].change_kind = 'add';
  assert.throws(
    () => checkInstructionExample(addExistingSymbol, context(), RESOLUTION_MATRIX),
    /add symbol target already exists: src\/orders\/service\.ts#OrdersService\.create/,
  );

  const modifyMissingSymbol = representativeDetailedDesign();
  modifyMissingSymbol.symbols[0].qualified_name = 'OrdersService.missing';
  assert.throws(
    () => checkInstructionExample(modifyMissingSymbol, context(), RESOLUTION_MATRIX),
    /modify symbol target does not exist: src\/orders\/service\.ts#OrdersService\.missing/,
  );
});

test('File and owned Symbol operations obey the closed compatibility matrix', () => {
  const invalidMutations = [
    [(doc) => { doc.symbols[1].change_kind = 'modify'; }, /incompatible File\/Symbol operation: create\/modify/],
    [(doc) => { doc.symbols[1].change_kind = 'delete'; }, /incompatible File\/Symbol operation: create\/delete/],
    [(doc) => { doc.files[0].change_kind = 'delete'; doc.symbols[0].change_kind = 'add'; }, /incompatible File\/Symbol operation: delete\/add/],
    [(doc) => { doc.files[0].change_kind = 'delete'; }, /incompatible File\/Symbol operation: delete\/modify/],
  ];
  for (const [mutate, error] of invalidMutations) {
    const document = representativeDetailedDesign();
    mutate(document);
    assert.throws(() => checkInstructionExample(document, context(), RESOLUTION_MATRIX), error);
  }

  const addToModifiedFile = representativeDetailedDesign();
  addToModifiedFile.symbols[0].qualified_name = 'OrdersService.newMethod';
  addToModifiedFile.symbols[0].change_kind = 'add';
  assert.equal(checkInstructionExample(addToModifiedFile, context(), RESOLUTION_MATRIX), true);

  const deleteFromModifiedFile = representativeDetailedDesign();
  deleteFromModifiedFile.symbols[0].change_kind = 'delete';
  assert.equal(checkInstructionExample(deleteFromModifiedFile, context(), RESOLUTION_MATRIX), true);

  const deleteWithFile = representativeDetailedDesign();
  deleteWithFile.files[0].change_kind = 'delete';
  deleteWithFile.symbols[0].change_kind = 'delete';
  assert.equal(checkInstructionExample(deleteWithFile, context(), RESOLUTION_MATRIX), true);
});

test('Dependency change create and modify use the same registered snapshot', () => {
  const validModify = representativeDetailedDesign();
  assert.equal(
    checkInstructionExample(validModify, registeredSnapshotContext(), RESOLUTION_MATRIX),
    true,
  );

  const createExisting = representativeDetailedDesign();
  createExisting.dependency_changes[0].change_kind = 'create';
  assert.throws(
    () => checkInstructionExample(createExisting, registeredSnapshotContext(), RESOLUTION_MATRIX),
    /dependency create target already exists: package\.json/,
  );

  const createAbsent = representativeDetailedDesign();
  createAbsent.dependency_changes[0].change_kind = 'create';
  createAbsent.dependency_changes[0].manifest_path = 'config/new-package.json';
  assert.equal(
    checkInstructionExample(createAbsent, registeredSnapshotContext(), RESOLUTION_MATRIX),
    true,
  );

  const modifyMissing = representativeDetailedDesign();
  modifyMissing.dependency_changes[0].manifest_path = 'config/missing-package.json';
  assert.throws(
    () => checkInstructionExample(modifyMissing, registeredSnapshotContext(), RESOLUTION_MATRIX),
    /dependency modify target does not exist: config\/missing-package\.json/,
  );
});

test('checker rejects dangling or wrong-kind local refs, coverage mismatch, and ID reuse', () => {
  const mutations = [
    [(doc) => { doc.symbols[0].file_id = 'BEH-000001'; }, /wrong-kind reference: Symbol change\.file_id/],
    [(doc) => { doc.symbols[0].file_id = 'FIL-000999'; }, /dangling reference: Symbol change\.file_id/],
    [(doc) => { doc.requirement_coverage[0].record_ids = doc.requirement_coverage[0].record_ids.filter((id) => id !== 'BEH-000001'); }, /coverage mismatch/],
    [(doc) => { doc.id_ledger.retired_ids = ['SYM-000001']; }, /ID reuse: SYM-000001/],
  ];
  for (const [mutate, error] of mutations) {
    const document = representativeDetailedDesign();
    mutate(document);
    assert.throws(() => checkInstructionExample(document, context(), RESOLUTION_MATRIX), error);
  }
});

test('retired local IDs cannot exceed their preserved family high-water mark', () => {
  const aboveHighWater = representativeDetailedDesign();
  aboveHighWater.id_ledger.retired_ids = ['FIL-999999'];
  assert.throws(
    () => checkInstructionExample(aboveHighWater, context(), RESOLUTION_MATRIX),
    /retired ID above high-water: FIL-999999/,
  );

  const validRetirement = representativeDetailedDesign();
  validRetirement.id_ledger.retired_ids = ['UNK-000001'];
  assert.equal(checkInstructionExample(validRetirement, context(), RESOLUTION_MATRIX), true);
});

test('behavior state and error relations are bidirectional and same-symbol', () => {
  const wrongStateOwner = representativeDetailedDesign();
  wrongStateOwner.state_transitions[0].symbol_id = 'SYM-000002';
  assert.throws(() => checkInstructionExample(wrongStateOwner, context(), RESOLUTION_MATRIX), /behavior\/state same-symbol mismatch/);

  const wrongErrorOwner = representativeDetailedDesign();
  wrongErrorOwner.error_mappings[0].symbol_id = 'SYM-000002';
  assert.throws(() => checkInstructionExample(wrongErrorOwner, context(), RESOLUTION_MATRIX), /behavior\/error same-symbol mismatch/);

  const missingReverseState = representativeDetailedDesign();
  missingReverseState.behaviors[0].state_transition_ids = [];
  assert.throws(() => checkInstructionExample(missingReverseState, context(), RESOLUTION_MATRIX), /behavior\/state same-symbol mismatch/);

  const missingReverseError = representativeDetailedDesign();
  missingReverseError.behaviors[0].error_mapping_ids = [];
  assert.throws(() => checkInstructionExample(missingReverseError, context(), RESOLUTION_MATRIX), /behavior\/error same-symbol mismatch/);
});

test('symbol and transaction relations reject either one-sided direction', () => {
  const missingFromSymbol = representativeDetailedDesign();
  missingFromSymbol.symbols[0].transaction_ids = [];
  assert.throws(() => checkInstructionExample(missingFromSymbol, context(), RESOLUTION_MATRIX), /symbol\/transaction mismatch/);

  const missingFromTransaction = representativeDetailedDesign();
  missingFromTransaction.transactions[0].symbol_ids = ['SYM-000002'];
  assert.throws(() => checkInstructionExample(missingFromTransaction, context(), RESOLUTION_MATRIX), /symbol\/transaction mismatch/);
});

test('file and symbol relations reject both directions and ownership mismatch', () => {
  const missingFromFile = representativeDetailedDesign();
  missingFromFile.files[0].symbol_ids = ['SYM-000002'];
  assert.throws(() => checkInstructionExample(missingFromFile, context(), RESOLUTION_MATRIX), /file\/symbol mismatch/);

  const symbolPointsElsewhere = representativeDetailedDesign();
  symbolPointsElsewhere.symbols[0].file_id = 'FIL-000002';
  symbolPointsElsewhere.symbols[0].change_kind = 'add';
  assert.throws(() => checkInstructionExample(symbolPointsElsewhere, context(), RESOLUTION_MATRIX), /file\/symbol mismatch/);

  const fileClaimsForeignSymbol = representativeDetailedDesign();
  fileClaimsForeignSymbol.files[0].symbol_ids.push('SYM-000002');
  assert.throws(() => checkInstructionExample(fileClaimsForeignSymbol, context(), RESOLUTION_MATRIX), /file\/symbol mismatch/);
});

test('symbol and signature ownership is biconditional and exactly one-to-one', () => {
  const swappedSignatureOwners = representativeDetailedDesign();
  swappedSignatureOwners.signatures[0].symbol_id = 'SYM-000002';
  swappedSignatureOwners.signatures[1].symbol_id = 'SYM-000001';
  assert.throws(
    () => checkInstructionExample(swappedSignatureOwners, context(), RESOLUTION_MATRIX),
    /symbol\/signature ownership mismatch/,
  );

  const missingReverseOwnership = representativeDetailedDesign();
  missingReverseOwnership.signatures[0].symbol_id = 'SYM-000002';
  assert.throws(
    () => checkInstructionExample(missingReverseOwnership, context(), RESOLUTION_MATRIX),
    /symbol\/signature ownership mismatch/,
  );

  const duplicateForwardOwnership = representativeDetailedDesign();
  duplicateForwardOwnership.symbols[1].signature_id = 'SIG-000001';
  assert.throws(
    () => checkInstructionExample(duplicateForwardOwnership, context(), RESOLUTION_MATRIX),
    /symbol\/signature ownership mismatch/,
  );
});

test('symbol and concurrency relations reject both directions and ownership mismatch', () => {
  const missingFromSymbol = representativeDetailedDesign();
  missingFromSymbol.symbols[0].concurrency_ids = ['CON-000002'];
  assert.throws(() => checkInstructionExample(missingFromSymbol, context(), RESOLUTION_MATRIX), /symbol\/concurrency mismatch/);

  const missingFromPolicy = representativeDetailedDesign();
  missingFromPolicy.concurrency_policies[0].scope_symbol_ids = ['SYM-000002'];
  assert.throws(() => checkInstructionExample(missingFromPolicy, context(), RESOLUTION_MATRIX), /symbol\/concurrency mismatch/);

  const policyClaimsForeignSymbol = representativeDetailedDesign();
  policyClaimsForeignSymbol.concurrency_policies[0].scope_symbol_ids.push('SYM-000002');
  assert.throws(() => checkInstructionExample(policyClaimsForeignSymbol, context(), RESOLUTION_MATRIX), /symbol\/concurrency mismatch/);
});

test('Security and Observability file/symbol pairs must share the same owner relation', () => {
  const foreignSecuritySymbol = representativeDetailedDesign();
  foreignSecuritySymbol.security_changes[0].enforcement_symbol_id = 'SYM-000002';
  assert.throws(
    () => checkInstructionExample(foreignSecuritySymbol, context(), RESOLUTION_MATRIX),
    /security file\/symbol ownership mismatch: SEC-000001/,
  );

  const foreignObservationSymbol = representativeDetailedDesign();
  foreignObservationSymbol.observability_changes[0].instrumentation_symbol_id = 'SYM-000002';
  assert.throws(
    () => checkInstructionExample(foreignObservationSymbol, context(), RESOLUTION_MATRIX),
    /observability file\/symbol ownership mismatch: OBS-000001/,
  );
});
