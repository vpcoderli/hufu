import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { parseFrontmatter } from '../../lib/frontmatter.mjs';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const skillPath = path.join(
  packageRoot,
  'skills/designing-ai-architecture/SKILL.md',
);
const referencePath = path.join(
  packageRoot,
  'skills/designing-ai-architecture/references/machine-architecture-contract.md',
);

const ID_PREFIXES = [
  'ARCH', 'SRC', 'DEC', 'ACT', 'STR', 'TRZ', 'BND', 'RSP', 'IFC', 'DAT',
  'TOP', 'NOD', 'QLT', 'FLR', 'SEC', 'DEP', 'OBS', 'RSK', 'UNK',
];
const MATERIAL_PREFIXES = [
  'DEC', 'ACT', 'STR', 'TRZ', 'BND', 'RSP', 'IFC', 'DAT', 'TOP', 'NOD',
  'QLT', 'FLR', 'SEC', 'DEP', 'OBS', 'RSK', 'UNK',
];
const RESOLUTION_MATRIX = {
  'System boundary.inside': ['NOD', 'STR'],
  'System boundary.outside': ['ACT', 'NOD', 'STR'],
  'System boundary.external_actors': ['ACT'],
  'Responsibility.owner_id': ['ACT'],
  'Interface.provider_id': ['NOD'],
  'Interface.consumer_ids': ['NOD'],
  'Data ownership.authoritative_owner_id': ['ACT'],
  'Data ownership.authoritative_store_id': ['STR'],
  'Data ownership.write_authority': ['ACT'],
  'Data ownership.readers': ['ACT'],
  'Runtime topology.trust_zone_ids': ['TRZ'],
  'Runtime node.responsibility_ids': ['RSP'],
  'Runtime node.deployment_id': ['DEP'],
  'Runtime connection.source_node_id': ['NOD'],
  'Runtime connection.target_node_id': ['NOD'],
  'Runtime connection.interface_id': ['IFC'],
  'Security boundary.trust_zone_id': ['TRZ'],
  'Observability.owner_id': ['ACT'],
  'Risk.owner_id': ['ACT'],
  'Blocking unknown.affected_record_ids': MATERIAL_PREFIXES,
  'Blocking unknown.resolution_owner': ['ACT'],
};
const INHERITANCE_MATRIX = {
  'Interface error': 'Interface',
  Compatibility: 'Interface',
  'Runtime node': 'Runtime topology',
  'Runtime connection': 'Runtime topology',
  Measure: 'Quality scenario',
};
const COVERAGE_RELATION = {
  left: 'record_id in requirement_coverage[REQ]',
  operator: 'iff',
  right: 'REQ in record.requirement_refs',
};
const MATERIAL_COLLECTIONS = new Map([
  ['actors', 'actor_id'],
  ['stores', 'store_id'],
  ['trust_zones', 'trust_zone_id'],
  ['system_boundaries', 'boundary_id'],
  ['responsibilities', 'responsibility_id'],
  ['interfaces', 'interface_id'],
  ['data_ownership', 'data_id'],
  ['runtime_topology', 'topology_id'],
  ['quality_scenarios', 'quality_id'],
  ['failure_handling', 'failure_id'],
  ['security_boundaries', 'security_id'],
  ['deployment', 'deployment_id'],
  ['observability', 'observation_id'],
  ['risks', 'risk_id'],
  ['blocking_unknowns', 'unknown_id'],
]);

function machineContract(text) {
  const matches = [
    ...text.matchAll(
      /(?:^|\n)## Skill Contract\s*\n+```yaml\s*\n([\s\S]*?)\n```(?:\n|$)/g,
    ),
  ];
  assert.equal(matches.length, 1, 'must have exactly one Skill Contract block');
  return parseFrontmatter(`---\n${matches[0][1]}\n---\n`)
    .attributes.skill_contract;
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
  const matches = [
    ...text.matchAll(
      new RegExp(
        `(?:^|\\n)### ${escaped}\\s*\\n+\`\`\`json\\s*\\n([\\s\\S]*?)\\n\`\`\`(?:\\n|$)`,
        'g',
      ),
    ),
  ];
  assert.equal(matches.length, 1, `${title} must have one JSON contract`);
  return JSON.parse(matches[0][1]);
}

function materialRecords(document) {
  const records = [{
    id: document.decision_brief.decision_id,
    record: document.decision_brief,
  }];
  for (const [collection, idField] of MATERIAL_COLLECTIONS) {
    for (const record of document[collection]) {
      records.push({ id: record[idField], record });
    }
  }
  return records;
}

function referenceValues(document) {
  return {
    'System boundary.inside': document.system_boundaries.flatMap((r) => r.inside),
    'System boundary.outside': document.system_boundaries.flatMap((r) => r.outside),
    'System boundary.external_actors': document.system_boundaries.flatMap((r) => r.external_actors),
    'Responsibility.owner_id': document.responsibilities.map((r) => r.owner_id),
    'Interface.provider_id': document.interfaces.map((r) => r.provider_id),
    'Interface.consumer_ids': document.interfaces.flatMap((r) => r.consumer_ids),
    'Data ownership.authoritative_owner_id': document.data_ownership.map((r) => r.authoritative_owner_id),
    'Data ownership.authoritative_store_id': document.data_ownership.map((r) => r.authoritative_store_id),
    'Data ownership.write_authority': document.data_ownership.flatMap((r) => r.write_authority),
    'Data ownership.readers': document.data_ownership.flatMap((r) => r.readers),
    'Runtime topology.trust_zone_ids': document.runtime_topology.flatMap((r) => r.trust_zone_ids),
    'Runtime node.responsibility_ids': document.runtime_topology.flatMap((r) => r.nodes.flatMap((n) => n.responsibility_ids)),
    'Runtime node.deployment_id': document.runtime_topology.flatMap((r) => r.nodes.map((n) => n.deployment_id)),
    'Runtime connection.source_node_id': document.runtime_topology.flatMap((r) => r.connections.map((c) => c.source_node_id)),
    'Runtime connection.target_node_id': document.runtime_topology.flatMap((r) => r.connections.map((c) => c.target_node_id)),
    'Runtime connection.interface_id': document.runtime_topology.flatMap((r) => r.connections.map((c) => c.interface_id)),
    'Security boundary.trust_zone_id': document.security_boundaries.map((r) => r.trust_zone_id),
    'Observability.owner_id': document.observability.map((r) => r.owner_id),
    'Risk.owner_id': document.risks.map((r) => r.owner_id),
    'Blocking unknown.affected_record_ids': document.blocking_unknowns.flatMap((r) => r.affected_record_ids),
    'Blocking unknown.resolution_owner': document.blocking_unknowns.map((r) => r.resolution_owner),
  };
}

// This deterministic checker tests only the documented instruction example. It
// is not a production schema or runtime validator.
function checkInstructionExample(document, activeRequirements, resolutionMatrix) {
  const materials = materialRecords(document);
  const activeIds = new Set([
    document.architecture_id,
    ...document.evidence_sources.map((record) => record.source_id),
    ...materials.map(({ id }) => id),
    ...document.runtime_topology.flatMap((record) => record.nodes.map((node) => node.node_id)),
  ]);
  const expectedCount = 1
    + document.evidence_sources.length
    + materials.length
    + document.runtime_topology.reduce((sum, record) => sum + record.nodes.length, 0);
  assert.equal(activeIds.size, expectedCount, 'duplicate active ID');

  assert.deepEqual(Object.keys(document.id_ledger.high_water_marks), ID_PREFIXES);
  const retired = new Set(document.id_ledger.retired_ids);
  assert.equal(retired.size, document.id_ledger.retired_ids.length, 'duplicate retired ID');
  for (const id of activeIds) {
    const [prefix] = id.split('-');
    const suffix = Number(id.slice(id.lastIndexOf('-') + 1));
    assert.ok(ID_PREFIXES.includes(prefix), `unknown prefix: ${prefix}`);
    assert.ok(suffix <= document.id_ledger.high_water_marks[prefix], `above high-water: ${id}`);
    assert.ok(!retired.has(id), `ID reuse: ${id}`);
  }

  for (const [field, values] of Object.entries(referenceValues(document))) {
    const allowed = resolutionMatrix[field];
    assert.notEqual(allowed, undefined, `missing resolution rule: ${field}`);
    for (const value of values) {
      const [prefix] = value.split('-');
      assert.ok(allowed.includes(prefix), `wrong-kind reference: ${field}`);
      assert.ok(activeIds.has(value), `dangling reference: ${field}`);
    }
  }

  assert.deepEqual(Object.keys(document.requirement_coverage), activeRequirements);
  const materialIds = new Set(materials.map(({ id }) => id));
  for (const [requirementId, recordIds] of Object.entries(document.requirement_coverage)) {
    assert.equal(new Set(recordIds).size, recordIds.length, 'duplicate coverage value');
    for (const recordId of recordIds) {
      assert.ok(materialIds.has(recordId), `invalid coverage record: ${recordId}`);
    }
    for (const { id, record } of materials) {
      assert.equal(
        recordIds.includes(id),
        record.requirement_refs.includes(requirementId),
        `coverage mismatch: ${requirementId}/${id}`,
      );
    }
  }
  return true;
}

function representativeArchitecture() {
  const sourceRefs = ['SRC-000001'];
  const requirementRefs = ['REQ-ARC-001'];
  const material = (record) => ({ ...record, source_refs: sourceRefs, requirement_refs: requirementRefs });
  const coverageIds = [
    'DEC-000001', 'ACT-000001', 'STR-000001', 'TRZ-000001', 'BND-000001',
    'RSP-000001', 'IFC-000001', 'DAT-000001', 'TOP-000001', 'QLT-000001',
    'FLR-000001', 'SEC-000001', 'DEP-000001', 'OBS-000001', 'RSK-000001',
    'UNK-000001',
  ];
  return {
    schema_version: '1.0',
    artifact_type: 'architecture',
    architecture_id: 'ARCH-ARC-001',
    id_ledger: {
      high_water_marks: Object.fromEntries(ID_PREFIXES.map((prefix) => [prefix, prefix === 'NOD' ? 2 : 1])),
      retired_ids: [],
    },
    evidence_sources: [{ source_id: 'SRC-000001' }],
    decision_brief: material({ decision_id: 'DEC-000001' }),
    actors: [material({ actor_id: 'ACT-000001' })],
    stores: [material({ store_id: 'STR-000001' })],
    trust_zones: [material({ trust_zone_id: 'TRZ-000001' })],
    system_boundaries: [material({ boundary_id: 'BND-000001', inside: ['NOD-000001', 'STR-000001'], outside: ['ACT-000001', 'NOD-000002'], external_actors: ['ACT-000001'] })],
    responsibilities: [material({ responsibility_id: 'RSP-000001', owner_id: 'ACT-000001' })],
    interfaces: [material({ interface_id: 'IFC-000001', provider_id: 'NOD-000001', consumer_ids: ['NOD-000002'] })],
    data_ownership: [material({ data_id: 'DAT-000001', authoritative_owner_id: 'ACT-000001', authoritative_store_id: 'STR-000001', write_authority: ['ACT-000001'], readers: ['ACT-000001'] })],
    runtime_topology: [material({
      topology_id: 'TOP-000001',
      trust_zone_ids: ['TRZ-000001'],
      nodes: [
        { node_id: 'NOD-000001', responsibility_ids: ['RSP-000001'], deployment_id: 'DEP-000001' },
        { node_id: 'NOD-000002', responsibility_ids: ['RSP-000001'], deployment_id: 'DEP-000001' },
      ],
      connections: [{ source_node_id: 'NOD-000001', target_node_id: 'NOD-000002', interface_id: 'IFC-000001' }],
    })],
    quality_scenarios: [material({ quality_id: 'QLT-000001' })],
    failure_handling: [material({ failure_id: 'FLR-000001' })],
    security_boundaries: [material({ security_id: 'SEC-000001', trust_zone_id: 'TRZ-000001' })],
    deployment: [material({ deployment_id: 'DEP-000001' })],
    observability: [material({ observation_id: 'OBS-000001', owner_id: 'ACT-000001' })],
    risks: [material({ risk_id: 'RSK-000001', owner_id: 'ACT-000001' })],
    decisions: [],
    blocking_unknowns: [material({ unknown_id: 'UNK-000001', affected_record_ids: ['IFC-000001'], resolution_owner: 'ACT-000001' })],
    requirement_coverage: { 'REQ-ARC-001': coverageIds },
  };
}

test('entry is authorized only by the router and preserves routed identity', async () => {
  const text = await readFile(skillPath, 'utf8');
  const { attributes } = parseFrontmatter(text);

  assert.equal(
    attributes.description,
    'Use when the router explicitly returns invoke-skill with next_skill designing-ai-architecture.',
  );
  assert.match(
    text,
    /Enter only when.*`action: invoke-skill`.*`next_skill: designing-ai-architecture`/is,
  );
  assert.match(text, /missing artifact.*allocate.*new stable artifact ID/is);
  assert.match(
    text,
    /draft or stale artifact.*preserve.*router-selected artifact ID and path/is,
  );
});

test('frontmatter relations and coverage have one exact Requirements domain', async () => {
  const text = await readFile(skillPath, 'utf8');

  assert.match(
    text,
    /`depends_on`.*exactly.*current Profile.*every active approved\s+Requirement.*no other/is,
  );
  assert.match(
    text,
    /`satisfies`.*exactly.*same active\s+approved Requirement set/is,
  );
  assert.match(
    text,
    /`verified_by`.*`implemented_by`.*`supersedes`.*empty.*registered relationship/is,
  );
  assert.match(
    text,
    /`domain\(requirement_coverage\) = active-approved-requirement-IDs = satisfies = depends_on - \{current-profile-ID\}`/,
  );
});

test('blocking unknowns fail closed before the approval-required state', async () => {
  const text = await readFile(skillPath, 'utf8');

  assert.match(
    text,
    /nonempty `blocking_unknowns`.*`status: blocked`.*never.*`approval-required`.*approve/is,
  );
  assert.match(
    text,
    /empty `blocking_unknowns`.*complete requirement coverage.*`status: approval-required`/is,
  );
  assert.match(text, /otherwise.*`status: blocked`/is);
});

test('authoring stops after route and cannot approve its own artifact', async () => {
  const text = await readFile(skillPath, 'utf8');
  const contract = machineContract(text);

  assert.deepEqual(contract.validators, [
    '<absolute-artifact-graph> register <root> <absolute-artifact-path>',
    '<absolute-artifact-graph> validate <root>',
    '<absolute-artifact-graph> route <root>',
  ]);
  assert.ok(contract.validators.every((command) => !command.includes('approve')));
  assert.match(text, /authoring skill never invokes `artifact-graph approve`/i);
  assert.match(
    text,
    /independent\s+control flow.*explicit human approver.*reason.*artifact ID.*content hash/is,
  );
  assert.match(text, /model.*must not.*approver/is);
});

test('SKILL links the closed reference and limits graph validation claims', async () => {
  const skill = await readFile(skillPath, 'utf8');
  const reference = await readFile(referencePath, 'utf8');

  assert.match(
    skill,
    /read \[Machine Architecture Contract\]\(references\/machine-architecture-contract\.md\).*before authoring/is,
  );
  assert.match(
    `${skill}\n${reference}`,
    /artifact-graph validate.*only.*graph.*lifecycle.*not.*Machine Architecture.*content-schema/is,
  );
});

test('reference closes the Machine Architecture root and every nested record', async () => {
  const text = await readFile(referencePath, 'utf8');
  const expected = new Map([
    ['Root', ['schema_version', 'artifact_type', 'architecture_id', 'id_ledger', 'evidence_sources', 'decision_brief', 'actors', 'stores', 'trust_zones', 'system_boundaries', 'responsibilities', 'interfaces', 'data_ownership', 'runtime_topology', 'quality_scenarios', 'failure_handling', 'security_boundaries', 'deployment', 'observability', 'requirement_coverage', 'risks', 'decisions', 'blocking_unknowns']],
    ['ID ledger', ['high_water_marks', 'retired_ids']],
    ['Evidence source', ['source_id', 'kind', 'artifact_id', 'locator', 'content_hash']],
    ['Decision brief', ['decision_id', 'chosen_option', 'rejected_alternatives', 'tradeoffs', 'approval_question', 'source_refs', 'requirement_refs']],
    ['Actor', ['actor_id', 'name', 'kind', 'source_refs', 'requirement_refs']],
    ['Store', ['store_id', 'name', 'technology', 'source_refs', 'requirement_refs']],
    ['Trust zone', ['trust_zone_id', 'name', 'classification', 'source_refs', 'requirement_refs']],
    ['System boundary', ['boundary_id', 'name', 'inside', 'outside', 'external_actors', 'source_refs', 'requirement_refs']],
    ['Responsibility', ['responsibility_id', 'owner_id', 'statement', 'source_refs', 'requirement_refs']],
    ['Interface', ['interface_id', 'provider_id', 'consumer_ids', 'direction', 'protocol', 'contract', 'errors', 'compatibility', 'source_refs', 'requirement_refs']],
    ['Interface error', ['code', 'meaning', 'retryable']],
    ['Compatibility', ['versioning', 'backward_compatibility']],
    ['Data ownership', ['data_id', 'authoritative_owner_id', 'authoritative_store_id', 'write_authority', 'readers', 'creation', 'mutation_rules', 'retention', 'access_controls', 'source_refs', 'requirement_refs']],
    ['Runtime topology', ['topology_id', 'runtime', 'nodes', 'connections', 'trust_zone_ids', 'source_refs', 'requirement_refs']],
    ['Runtime node', ['node_id', 'name', 'runtime', 'responsibility_ids', 'deployment_id']],
    ['Runtime connection', ['source_node_id', 'target_node_id', 'interface_id']],
    ['Quality scenario', ['quality_id', 'stimulus', 'source', 'environment', 'artifact', 'response', 'measure', 'source_refs', 'requirement_refs']],
    ['Measure', ['metric', 'operator', 'threshold', 'unit', 'measurement_method']],
    ['Failure handling', ['failure_id', 'condition', 'detection', 'containment', 'recovery', 'recovery_objective', 'source_refs', 'requirement_refs']],
    ['Security boundary', ['security_id', 'trust_zone_id', 'threat', 'control', 'enforcement_point', 'verification', 'source_refs', 'requirement_refs']],
    ['Deployment', ['deployment_id', 'environment', 'artifact', 'strategy', 'migration', 'rollback_trigger', 'rollback_procedure', 'source_refs', 'requirement_refs']],
    ['Observability', ['observation_id', 'signal', 'instrumentation', 'owner_id', 'alert_condition', 'runbook', 'source_refs', 'requirement_refs']],
    ['Risk', ['risk_id', 'condition', 'impact', 'likelihood', 'mitigation', 'owner_id', 'source_refs', 'requirement_refs']],
    ['Decision node', ['decision_id', 'question', 'options', 'chosen', 'rationale', 'provenance', 'fact_refs']],
    ['Decision option', ['label', 'rejected_reason']],
    ['Blocking unknown', ['unknown_id', 'question', 'evidence_needed', 'affected_record_ids', 'resolution_owner', 'source_refs', 'requirement_refs']],
  ]);

  for (const [label, keys] of expected) {
    assert.deepEqual(closedKeys(text, label), keys, label);
  }
  assert.match(text, /unknown keys.*forbidden/is);
  assert.match(text, /types and cardinalities/is);
});

test('reference makes IDs and evidence references stable and resolvable', async () => {
  const text = await readFile(referencePath, 'utf8');

  assert.ok(text.includes('^ARCH-[A-Z]{3}-[0-9]{3}$'));
  assert.deepEqual(exactValues(text, 'ID prefixes'), ID_PREFIXES);
  assert.deepEqual(closedKeys(text, 'High-water marks'), ID_PREFIXES);
  assert.match(text, /IDs are unique.*never reused/is);
  assert.match(
    text,
    /`source_refs`.*nonempty array.*unique `SRC-\*`\s+strings.*resolve\s+to\s+exactly\s+one `evidence_sources`/is,
  );
  assert.match(
    text,
    /`requirement_refs`.*nonempty array.*unique active approved\s+Requirement IDs.*resolve\s+to\s+registered Requirement\s+artifacts/is,
  );
});

test('reference specifies coding-relevant boundaries and fail-closed coverage', async () => {
  const text = await readFile(referencePath, 'utf8');

  assert.match(text, /data ownership.*authoritative.*write\s+authority.*only.*mutate/is);
  assert.match(text, /interface.*errors.*compatibility/is);
  assert.match(text, /quality scenario.*stimulus.*measure/is);
  assert.match(text, /failure.*detection.*recovery/is);
  assert.match(text, /security.*trust\s+boundary.*control/is);
  assert.match(text, /deployment.*rollback\s+trigger.*rollback\s+procedure/is);
  assert.match(text, /observability.*owner.*alert.*runbook/is);
  assert.match(text, /risk.*owner.*mitigation/is);
  assert.match(
    text,
    /`domain\(requirement_coverage\) = active-approved-requirement-IDs = satisfies = depends_on - \{current-profile-ID\}`/,
  );
  assert.match(
    text,
    /coverage value.*nonempty array.*record IDs.*blocking unknown/is,
  );
});

test('reference defines exact resolution, inheritance, and coverage contracts', async () => {
  const text = await readFile(referencePath, 'utf8');

  assert.deepEqual(jsonContract(text, 'Resolution matrix'), RESOLUTION_MATRIX);
  assert.deepEqual(jsonContract(text, 'Inheritance matrix'), INHERITANCE_MATRIX);
  assert.deepEqual(jsonContract(text, 'Coverage relation'), COVERAGE_RELATION);
  assert.match(text, /other material records.*own.*nonempty `source_refs`.*`requirement_refs`/is);
  assert.match(text, /repair.*preserve.*entire `id_ledger`/is);
  assert.match(text, /allocate.*greater than.*high-water/is);
  assert.match(text, /deleted.*`retired_ids`.*never reused/is);
});

test('evidence authority cannot be created from an informal session decision', async () => {
  const skill = await readFile(skillPath, 'utf8');
  const reference = await readFile(referencePath, 'utf8');

  assert.doesNotMatch(skill, /explicit human input/i);
  assert.match(
    reference,
    /approval\s+evidence.*Manifest approval entry.*`artifact_id`.*`content_hash`.*approved registered artifact/is,
  );
  assert.match(
    reference,
    /new session decision.*approved Requirement.*formal approval record.*never.*direct evidence.*fact/is,
  );
});

test('instruction example checker rejects wrong-kind, dangling, coverage, and reuse defects', async () => {
  const reference = await readFile(referencePath, 'utf8');
  const matrix = jsonContract(reference, 'Resolution matrix');
  const valid = representativeArchitecture();

  assert.equal(checkInstructionExample(valid, ['REQ-ARC-001'], matrix), true);

  const wrongKind = structuredClone(valid);
  wrongKind.responsibilities[0].owner_id = 'STR-000001';
  assert.throws(
    () => checkInstructionExample(wrongKind, ['REQ-ARC-001'], matrix),
    /wrong-kind reference: Responsibility\.owner_id/,
  );

  const dangling = structuredClone(valid);
  dangling.responsibilities[0].owner_id = 'ACT-000999';
  assert.throws(
    () => checkInstructionExample(dangling, ['REQ-ARC-001'], matrix),
    /dangling reference: Responsibility\.owner_id/,
  );

  const coverageMismatch = structuredClone(valid);
  coverageMismatch.requirement_coverage['REQ-ARC-001'] =
    coverageMismatch.requirement_coverage['REQ-ARC-001']
      .filter((id) => id !== 'RSP-000001');
  assert.throws(
    () => checkInstructionExample(coverageMismatch, ['REQ-ARC-001'], matrix),
    /coverage mismatch: REQ-ARC-001\/RSP-000001/,
  );

  const reused = structuredClone(valid);
  reused.id_ledger.retired_ids = ['ACT-000001'];
  assert.throws(
    () => checkInstructionExample(reused, ['REQ-ARC-001'], matrix),
    /ID reuse: ACT-000001/,
  );
});
