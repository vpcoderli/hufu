import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test, { after } from 'node:test';
import { fileURLToPath } from 'node:url';

import { parseFrontmatter } from '../../lib/frontmatter.mjs';
import {
  createStableAuthoringContext,
} from '../../lib/catalog-context.mjs';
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
const skillPath = path.join(packageRoot, 'skills/designing-ai-components/SKILL.md');
const referencePath = path.join(
  packageRoot,
  'skills/designing-ai-components/references/high-level-design-contract.md',
);

const ID_PREFIXES = [
  'HLD', 'SRC', 'CMP', 'CRS', 'DEP', 'IAL', 'DOR', 'DFL', 'HOP', 'SEQ',
  'STP', 'FBR', 'DEC', 'UNK',
];
const ROOT_KEYS = [
  'schema_version', 'artifact_type', 'high_level_design_id',
  'upstream_artifacts', 'id_ledger', 'evidence_sources', 'components',
  'dependencies', 'interface_allocations', 'data_ownership_refs', 'data_flows',
  'sequences', 'requirement_coverage', 'responsibility_coverage', 'decisions',
  'blocking_unknowns',
];
const UPSTREAM_KEYS = ['artifact_id', 'artifact_type', 'status', 'content_hash'];
const EVIDENCE_KEYS = ['source_id', 'kind', 'artifact_id', 'locator', 'content_hash'];
const EVIDENCE_LOCATOR_KEYS = ['kind', 'value'];
const COMPONENT_KEYS = [
  'component_id', 'name', 'purpose', 'responsibilities', 'source_refs',
  'requirement_refs',
];
const COMPONENT_RESPONSIBILITY_KEYS = [
  'component_responsibility_id', 'statement',
  'architecture_responsibility_refs',
];
const DEPENDENCY_KEYS = [
  'dependency_id', 'consumer_component_id', 'provider_component_id',
  'direction', 'rationale', 'interface_allocation_id', 'source_refs',
  'requirement_refs',
];
const INTERFACE_ALLOCATION_KEYS = [
  'interface_allocation_id', 'dependency_id', 'architecture_interface_ref',
  'provider_component_id', 'consumer_component_id',
  'contract_responsibility', 'source_refs', 'requirement_refs',
];
const DATA_OWNERSHIP_KEYS = [
  'data_ownership_ref_id', 'architecture_data_ref', 'owner_component_id',
  'writer_component_ids', 'reader_component_ids', 'source_refs',
  'requirement_refs',
];
const DATA_FLOW_KEYS = [
  'data_flow_id', 'name', 'data_ownership_ref_ids', 'hops', 'source_refs',
  'requirement_refs',
];
const HOP_KEYS = [
  'hop_id', 'ordinal', 'from_component_id', 'to_component_id',
  'interface_allocation_id',
];
const SEQUENCE_KEYS = [
  'sequence_id', 'name', 'trigger', 'participant_component_ids', 'steps',
  'failure_branches', 'source_refs', 'requirement_refs',
];
const STEP_KEYS = [
  'step_id', 'ordinal', 'caller_component_id', 'callee_component_id',
  'interface_allocation_id', 'request', 'response', 'failure_branch_ids',
];
const FAILURE_BRANCH_KEYS = [
  'failure_branch_id', 'from_step_id', 'condition', 'handler_component_id',
  'action', 'outcome',
];
const COVERAGE_ENTRY_KEYS = ['upstream_ref', 'record_ids'];
const BLOCKER_KEYS = [
  'unknown_id', 'question', 'evidence_needed', 'affected_record_ids',
  'resolution_owner', 'source_refs', 'requirement_refs',
];
const QUALIFIED_REF_KEYS = ['artifact_id', 'record_id'];
const SHA256 = /^sha256:[a-f0-9]{64}$/;
const HLD_ID = /^HLD-[A-Z]{3}-[0-9]{3}$/;
const ROOT_CONSTANTS = {
  schema_version: '1.0',
  artifact_type: 'high-level-design',
};
const MANDATORY_ROOT_COLLECTIONS = [
  'upstream_artifacts', 'evidence_sources', 'components', 'dependencies',
  'interface_allocations', 'data_ownership_refs', 'data_flows', 'sequences',
  'requirement_coverage', 'responsibility_coverage',
];
const ARTIFACT_ID_FORMATS = {
  'project-profile': '^PROF-[A-Z]{3}-[0-9]{3}$',
  architecture: '^ARCH-[A-Z]{3}-[0-9]{3}$',
  requirements: '^REQ-[A-Z]{3}-[0-9]{3}$',
  'high-level-design': '^HLD-[A-Z]{3}-[0-9]{3}$',
};
const LOCAL_ID_FORMATS = {
  SRC: '^SRC-[0-9]{6}$',
  CMP: '^CMP-[0-9]{6}$',
  CRS: '^CRS-[0-9]{6}$',
  DEP: '^DEP-[0-9]{6}$',
  IAL: '^IAL-[0-9]{6}$',
  DOR: '^DOR-[0-9]{6}$',
  DFL: '^DFL-[0-9]{6}$',
  HOP: '^HOP-[0-9]{6}$',
  SEQ: '^SEQ-[0-9]{6}$',
  STP: '^STP-[0-9]{6}$',
  FBR: '^FBR-[0-9]{6}$',
  DEC: '^DEC-[0-9]{6}$',
  UNK: '^UNK-[0-9]{6}$',
};
const RETIRABLE_LOCAL_PREFIXES = Object.keys(LOCAL_ID_FORMATS);
const IDENTITY_FIELD_PREFIXES = {
  'Root.high_level_design_id': 'HLD',
  'Evidence source.source_id': 'SRC',
  'Component.component_id': 'CMP',
  'Component responsibility.component_responsibility_id': 'CRS',
  'Dependency.dependency_id': 'DEP',
  'Interface allocation.interface_allocation_id': 'IAL',
  'Data ownership reference.data_ownership_ref_id': 'DOR',
  'Data flow.data_flow_id': 'DFL',
  'Data-flow hop.hop_id': 'HOP',
  'Sequence.sequence_id': 'SEQ',
  'Sequence step.step_id': 'STP',
  'Sequence failure branch.failure_branch_id': 'FBR',
  'Decision node.decision_id': 'DEC',
  'Blocking unknown.unknown_id': 'UNK',
};
const UPSTREAM_STATUS_POLICY = {
  'project-profile': 'ready',
  architecture: 'approved',
  requirements: 'approved',
};
const EVIDENCE_KINDS = ['profile', 'architecture', 'requirement', 'approval'];
const EVIDENCE_KIND_TYPE_POLICY = {
  profile: {
    artifact_types: ['project-profile'],
    authority: 'registered-artifact',
  },
  architecture: {
    artifact_types: ['architecture'],
    authority: 'registered-artifact',
  },
  requirement: {
    artifact_types: ['requirements'],
    authority: 'registered-artifact',
  },
  approval: {
    artifact_types: ['architecture', 'requirements'],
    authority: 'manifest-approval',
  },
};
const EVIDENCE_LOCATOR_KIND_POLICY = {
  profile: 'field',
  architecture: 'record',
  requirement: 'record',
  approval: 'approval',
};
const ARCHITECTURE_CATALOG_KIND_POLICY = {
  SRC: 'evidence-source',
  DEC: 'decision',
  ACT: 'actor',
  STR: 'store',
  TRZ: 'trust-zone',
  BND: 'system-boundary',
  RSP: 'responsibility',
  IFC: 'interface-contract',
  DAT: 'data-ownership',
  TOP: 'runtime-topology',
  NOD: 'runtime-node',
  QLT: 'quality-contract',
  FLR: 'failure-handling',
  SEC: 'security-boundary',
  DEP: 'deployment',
  OBS: 'observability',
  RSK: 'risk',
  UNK: 'blocking-unknown',
};

const MATERIAL_COLLECTIONS = new Map([
  ['components', 'component_id'],
  ['dependencies', 'dependency_id'],
  ['interface_allocations', 'interface_allocation_id'],
  ['data_ownership_refs', 'data_ownership_ref_id'],
  ['data_flows', 'data_flow_id'],
  ['sequences', 'sequence_id'],
  ['blocking_unknowns', 'unknown_id'],
]);
const RESOLUTION_MATRIX = {
  'Material.source_refs': ['SRC'],
  'Component responsibility.architecture_responsibility_refs': ['RSP'],
  'Dependency.consumer_component_id': ['CMP'],
  'Dependency.provider_component_id': ['CMP'],
  'Dependency.interface_allocation_id': ['IAL'],
  'Interface allocation.dependency_id': ['DEP'],
  'Interface allocation.architecture_interface_ref': ['IFC'],
  'Interface allocation.provider_component_id': ['CMP'],
  'Interface allocation.consumer_component_id': ['CMP'],
  'Data ownership reference.architecture_data_ref': ['DAT'],
  'Data ownership reference.owner_component_id': ['CMP'],
  'Data ownership reference.writer_component_ids': ['CMP'],
  'Data ownership reference.reader_component_ids': ['CMP'],
  'Data flow.data_ownership_ref_ids': ['DOR'],
  'Data-flow hop.from_component_id': ['CMP'],
  'Data-flow hop.to_component_id': ['CMP'],
  'Data-flow hop.interface_allocation_id': ['IAL'],
  'Sequence.participant_component_ids': ['CMP'],
  'Sequence step.caller_component_id': ['CMP'],
  'Sequence step.callee_component_id': ['CMP'],
  'Sequence step.interface_allocation_id': ['IAL'],
  'Sequence step.failure_branch_ids': ['FBR'],
  'Sequence failure branch.from_step_id': ['STP'],
  'Sequence failure branch.handler_component_id': ['CMP'],
  'Material.requirement_refs': ['REQ'],
  'Requirement coverage.upstream_ref': ['REQ'],
  'Responsibility coverage.upstream_ref': ['RSP'],
  'Requirement coverage.record_ids': [
    'CMP', 'DEP', 'IAL', 'DOR', 'DFL', 'SEQ', 'UNK',
  ],
  'Responsibility coverage.record_ids': ['CRS'],
  'Blocking unknown.affected_record_ids': [
    'CMP', 'DEP', 'IAL', 'DOR', 'DFL', 'SEQ', 'UNK',
  ],
  'Blocking unknown.resolution_owner': ['ACT'],
};
const CROSS_ARTIFACT_FIELDS = new Set([
  'Component responsibility.architecture_responsibility_refs',
  'Interface allocation.architecture_interface_ref',
  'Data ownership reference.architecture_data_ref',
  'Material.requirement_refs',
  'Requirement coverage.upstream_ref',
  'Responsibility coverage.upstream_ref',
  'Blocking unknown.resolution_owner',
]);
const QUALIFIED_REFERENCE_ARTIFACT_TYPES = {
  'Component responsibility.architecture_responsibility_refs': 'architecture',
  'Interface allocation.architecture_interface_ref': 'architecture',
  'Data ownership reference.architecture_data_ref': 'architecture',
  'Material.requirement_refs': 'requirements',
  'Requirement coverage.upstream_ref': 'requirements',
  'Responsibility coverage.upstream_ref': 'architecture',
  'Blocking unknown.resolution_owner': 'architecture',
};
const INHERITANCE_MATRIX = {
  'Component responsibility': 'Component',
  'Data-flow hop': 'Data flow',
  'Sequence step': 'Sequence',
  'Sequence failure branch': 'Sequence',
};
const COVERAGE_RELATION = {
  operator: 'iff',
  domains: {
    requirement_coverage: 'material.requirement_refs',
    responsibility_coverage:
      'component responsibility.architecture_responsibility_refs',
  },
};
const DEPENDENCY_DIRECTION = {
  value: 'consumer-to-provider',
  source: 'consumer_component_id',
  target: 'provider_component_id',
};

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

function ref(artifactId, recordId) {
  return { artifact_id: artifactId, record_id: recordId };
}

function refKey(value) {
  return `${value.artifact_id}\u0000${value.record_id}`;
}

function assertPlainObject(value, label) {
  assert.ok(
    value !== null
      && typeof value === 'object'
      && !Array.isArray(value)
      && Object.getPrototypeOf(value) === Object.prototype,
    `${label} must be an ordinary object`,
  );
}

function assertExactKeys(record, keys, label) {
  assertPlainObject(record, label);
  assert.deepEqual(
    Object.keys(record).sort(),
    [...keys].sort(),
    `${label} must be closed`,
  );
}

function assertString(value, label) {
  assert.equal(typeof value, 'string', `${label} must be a string`);
  assert.ok(value.length > 0, `${label} must be nonempty`);
}

function assertStringFields(record, fields, label) {
  for (const field of fields) assertString(record[field], `${label}.${field}`);
}

function assertStringArray(value, label, { nonempty = false } = {}) {
  assert.ok(Array.isArray(value), `${label} must be an array`);
  if (nonempty) assert.ok(value.length > 0, `${label} must be nonempty`);
  for (const member of value) assertString(member, `${label} member`);
  assert.equal(new Set(value).size, value.length, `${label} must be unique`);
}

function assertQualifiedRef(value, label, registry) {
  if (typeof value === 'string') {
    assert.fail(`naked cross-artifact record ID: ${value}`);
  }
  assertExactKeys(value, QUALIFIED_REF_KEYS, `${label} qualified record reference`);
  assertStringFields(value, QUALIFIED_REF_KEYS, label);
}

function assertQualifiedRefArray(value, label, registry) {
  assert.ok(Array.isArray(value), `${label} must be an array`);
  assert.ok(value.length > 0, `${label} must be nonempty`);
  for (const member of value) assertQualifiedRef(member, label, registry);
  assert.equal(
    new Set(value.map(refKey)).size,
    value.length,
    `${label} must be unique`,
  );
}

function assertMaterialShape(record, keys, label, registry) {
  assertExactKeys(record, keys, label);
  assertStringArray(record.source_refs, `${label}.source_refs`, { nonempty: true });
  assertQualifiedRefArray(
    record.requirement_refs,
    `${label}.requirement_refs`,
    registry,
  );
}

function assertExactShapes(document, registry) {
  assertExactKeys(document, ROOT_KEYS, 'Root');
  assertStringFields(
    document,
    ['schema_version', 'artifact_type', 'high_level_design_id'],
    'Root',
  );
  for (const [field, expected] of Object.entries(ROOT_CONSTANTS)) {
    assert.equal(document[field], expected, `Root.${field} must equal ${expected}`);
  }
  for (const field of MANDATORY_ROOT_COLLECTIONS) {
    assert.ok(Array.isArray(document[field]), `${field} must be an array`);
    assert.ok(document[field].length > 0, `${field} must be nonempty`);
  }

  assert.ok(Array.isArray(document.upstream_artifacts), 'upstream_artifacts must be an array');
  for (const upstream of document.upstream_artifacts) {
    assertExactKeys(upstream, UPSTREAM_KEYS, 'Upstream artifact');
    assertStringFields(upstream, UPSTREAM_KEYS, 'Upstream artifact');
  }

  assertExactKeys(document.id_ledger, ['high_water_marks', 'retired_ids'], 'ID ledger');
  assertExactKeys(document.id_ledger.high_water_marks, ID_PREFIXES, 'High-water marks');
  for (const value of Object.values(document.id_ledger.high_water_marks)) {
    assert.ok(Number.isInteger(value) && value >= 0, 'high-water mark must be a nonnegative integer');
  }
  assertStringArray(document.id_ledger.retired_ids, 'retired_ids');

  assert.ok(Array.isArray(document.evidence_sources), 'evidence_sources must be an array');
  for (const source of document.evidence_sources) {
    assertExactKeys(source, EVIDENCE_KEYS, 'Evidence source');
    assertStringFields(
      source,
      EVIDENCE_KEYS.filter((field) => field !== 'locator'),
      'Evidence source',
    );
    assertExactKeys(source.locator, EVIDENCE_LOCATOR_KEYS, 'Evidence locator');
    assertStringFields(source.locator, EVIDENCE_LOCATOR_KEYS, 'Evidence locator');
  }

  assert.ok(Array.isArray(document.components), 'components must be an array');
  for (const component of document.components) {
    assertMaterialShape(component, COMPONENT_KEYS, 'Component', registry);
    assertStringFields(component, ['component_id', 'name', 'purpose'], 'Component');
    assert.ok(
      Array.isArray(component.responsibilities)
        && component.responsibilities.length > 0,
      'Component.responsibilities must contain 1..n records',
    );
    for (const responsibility of component.responsibilities) {
      assertExactKeys(
        responsibility,
        COMPONENT_RESPONSIBILITY_KEYS,
        'Component responsibility',
      );
      assertStringFields(
        responsibility,
        ['component_responsibility_id', 'statement'],
        'Component responsibility',
      );
      assertQualifiedRefArray(
        responsibility.architecture_responsibility_refs,
        'Component responsibility.architecture_responsibility_refs',
        registry,
      );
    }
  }

  for (const dependency of document.dependencies) {
    assertMaterialShape(dependency, DEPENDENCY_KEYS, 'Dependency', registry);
    assertStringFields(
      dependency,
      DEPENDENCY_KEYS.filter((key) => !['source_refs', 'requirement_refs'].includes(key)),
      'Dependency',
    );
  }
  for (const allocation of document.interface_allocations) {
    assertMaterialShape(
      allocation,
      INTERFACE_ALLOCATION_KEYS,
      'Interface allocation',
      registry,
    );
    assertStringFields(
      allocation,
      [
        'interface_allocation_id', 'dependency_id', 'provider_component_id',
        'consumer_component_id', 'contract_responsibility',
      ],
      'Interface allocation',
    );
    assertQualifiedRef(
      allocation.architecture_interface_ref,
      'Interface allocation.architecture_interface_ref',
      registry,
    );
  }
  for (const ownership of document.data_ownership_refs) {
    assertMaterialShape(
      ownership,
      DATA_OWNERSHIP_KEYS,
      'Data ownership reference',
      registry,
    );
    assertStringFields(
      ownership,
      ['data_ownership_ref_id', 'owner_component_id'],
      'Data ownership reference',
    );
    assertQualifiedRef(
      ownership.architecture_data_ref,
      'Data ownership reference.architecture_data_ref',
      registry,
    );
    assertStringArray(ownership.writer_component_ids, 'writer_component_ids', { nonempty: true });
    assertStringArray(ownership.reader_component_ids, 'reader_component_ids', { nonempty: true });
  }
  for (const flow of document.data_flows) {
    assertMaterialShape(flow, DATA_FLOW_KEYS, 'Data flow', registry);
    assertStringFields(flow, ['data_flow_id', 'name'], 'Data flow');
    assertStringArray(flow.data_ownership_ref_ids, 'data_ownership_ref_ids', { nonempty: true });
    assert.ok(Array.isArray(flow.hops) && flow.hops.length > 0, 'Data flow.hops must be nonempty');
    for (const hop of flow.hops) {
      assertExactKeys(hop, HOP_KEYS, 'Data-flow hop');
      assertStringFields(
        hop,
        ['hop_id', 'from_component_id', 'to_component_id', 'interface_allocation_id'],
        'Data-flow hop',
      );
      assert.ok(Number.isInteger(hop.ordinal) && hop.ordinal > 0, 'Data-flow hop.ordinal must be positive integer');
    }
  }
  for (const sequence of document.sequences) {
    assertMaterialShape(sequence, SEQUENCE_KEYS, 'Sequence', registry);
    assertStringFields(sequence, ['sequence_id', 'name', 'trigger'], 'Sequence');
    assertStringArray(sequence.participant_component_ids, 'participant_component_ids', { nonempty: true });
    assert.ok(
      sequence.participant_component_ids.length >= 2,
      'Sequence.participant_component_ids must contain 2..n IDs',
    );
    assert.ok(Array.isArray(sequence.steps) && sequence.steps.length > 0, 'Sequence.steps must be nonempty');
    assert.ok(
      Array.isArray(sequence.failure_branches)
        && sequence.failure_branches.length > 0,
      'Sequence.failure_branches must contain 1..n records',
    );
    for (const step of sequence.steps) {
      assertExactKeys(step, STEP_KEYS, 'Sequence step');
      assertStringFields(
        step,
        [
          'step_id', 'caller_component_id', 'callee_component_id',
          'interface_allocation_id', 'request', 'response',
        ],
        'Sequence step',
      );
      assert.ok(Number.isInteger(step.ordinal) && step.ordinal > 0, 'Sequence step.ordinal must be positive integer');
      assertStringArray(step.failure_branch_ids, 'failure_branch_ids');
    }
    for (const branch of sequence.failure_branches) {
      assertExactKeys(branch, FAILURE_BRANCH_KEYS, 'Sequence failure branch');
      assertStringFields(branch, FAILURE_BRANCH_KEYS, 'Sequence failure branch');
    }
  }

  for (const [label, entries] of [
    ['Requirement coverage', document.requirement_coverage],
    ['Responsibility coverage', document.responsibility_coverage],
  ]) {
    assert.ok(Array.isArray(entries), `${label} must be an array`);
    for (const entry of entries) {
      assertExactKeys(entry, COVERAGE_ENTRY_KEYS, 'Coverage entry');
      assertQualifiedRef(entry.upstream_ref, `${label}.upstream_ref`, registry);
      assertStringArray(entry.record_ids, `${label}.record_ids`, { nonempty: true });
    }
  }

  assert.ok(Array.isArray(document.blocking_unknowns), 'blocking_unknowns must be an array');
  for (const blocker of document.blocking_unknowns) {
    assertMaterialShape(blocker, BLOCKER_KEYS, 'Blocking unknown', registry);
    assertStringFields(
      blocker,
      ['unknown_id', 'question', 'evidence_needed'],
      'Blocking unknown',
    );
    assertStringArray(blocker.affected_record_ids, 'affected_record_ids', { nonempty: true });
    assertQualifiedRef(
      blocker.resolution_owner,
      'Blocking unknown.resolution_owner',
      registry,
    );
  }
}

function materialRecords(document) {
  return [...MATERIAL_COLLECTIONS].flatMap(([collection, idField]) => (
    document[collection].map((record) => ({ id: record[idField], record }))
  ));
}

function componentResponsibilities(document) {
  return document.components.flatMap((component) => (
    component.responsibilities.map((record) => ({
      id: record.component_responsibility_id,
      record,
    }))
  ));
}

function nestedIds(document) {
  return [
    ...componentResponsibilities(document).map(({ id }) => id),
    ...document.data_flows.flatMap((record) => record.hops.map((child) => child.hop_id)),
    ...document.sequences.flatMap((record) => [
      ...record.steps.map((child) => child.step_id),
      ...record.failure_branches.map((child) => child.failure_branch_id),
    ]),
  ];
}

function identityFieldValues(document) {
  return {
    'Root.high_level_design_id': [document.high_level_design_id],
    'Evidence source.source_id': document.evidence_sources.map((r) => r.source_id),
    'Component.component_id': document.components.map((r) => r.component_id),
    'Component responsibility.component_responsibility_id': document.components.flatMap(
      (r) => r.responsibilities.map((c) => c.component_responsibility_id),
    ),
    'Dependency.dependency_id': document.dependencies.map((r) => r.dependency_id),
    'Interface allocation.interface_allocation_id': document.interface_allocations.map(
      (r) => r.interface_allocation_id,
    ),
    'Data ownership reference.data_ownership_ref_id': document.data_ownership_refs.map(
      (r) => r.data_ownership_ref_id,
    ),
    'Data flow.data_flow_id': document.data_flows.map((r) => r.data_flow_id),
    'Data-flow hop.hop_id': document.data_flows.flatMap(
      (r) => r.hops.map((c) => c.hop_id),
    ),
    'Sequence.sequence_id': document.sequences.map((r) => r.sequence_id),
    'Sequence step.step_id': document.sequences.flatMap(
      (r) => r.steps.map((c) => c.step_id),
    ),
    'Sequence failure branch.failure_branch_id': document.sequences.flatMap(
      (r) => r.failure_branches.map((c) => c.failure_branch_id),
    ),
    'Decision node.decision_id': document.decisions.map((r) => r.decision_id),
    'Blocking unknown.unknown_id': document.blocking_unknowns.map((r) => r.unknown_id),
  };
}

function referenceValues(document) {
  return {
    'Material.source_refs': materialRecords(document).flatMap(({ record }) => record.source_refs),
    'Component responsibility.architecture_responsibility_refs': document.components.flatMap((r) => r.responsibilities.flatMap((c) => c.architecture_responsibility_refs)),
    'Dependency.consumer_component_id': document.dependencies.map((r) => r.consumer_component_id),
    'Dependency.provider_component_id': document.dependencies.map((r) => r.provider_component_id),
    'Dependency.interface_allocation_id': document.dependencies.map((r) => r.interface_allocation_id),
    'Interface allocation.dependency_id': document.interface_allocations.map((r) => r.dependency_id),
    'Interface allocation.architecture_interface_ref': document.interface_allocations.map((r) => r.architecture_interface_ref),
    'Interface allocation.provider_component_id': document.interface_allocations.map((r) => r.provider_component_id),
    'Interface allocation.consumer_component_id': document.interface_allocations.map((r) => r.consumer_component_id),
    'Data ownership reference.architecture_data_ref': document.data_ownership_refs.map((r) => r.architecture_data_ref),
    'Data ownership reference.owner_component_id': document.data_ownership_refs.map((r) => r.owner_component_id),
    'Data ownership reference.writer_component_ids': document.data_ownership_refs.flatMap((r) => r.writer_component_ids),
    'Data ownership reference.reader_component_ids': document.data_ownership_refs.flatMap((r) => r.reader_component_ids),
    'Data flow.data_ownership_ref_ids': document.data_flows.flatMap((r) => r.data_ownership_ref_ids),
    'Data-flow hop.from_component_id': document.data_flows.flatMap((r) => r.hops.map((c) => c.from_component_id)),
    'Data-flow hop.to_component_id': document.data_flows.flatMap((r) => r.hops.map((c) => c.to_component_id)),
    'Data-flow hop.interface_allocation_id': document.data_flows.flatMap((r) => r.hops.map((c) => c.interface_allocation_id)),
    'Sequence.participant_component_ids': document.sequences.flatMap((r) => r.participant_component_ids),
    'Sequence step.caller_component_id': document.sequences.flatMap((r) => r.steps.map((c) => c.caller_component_id)),
    'Sequence step.callee_component_id': document.sequences.flatMap((r) => r.steps.map((c) => c.callee_component_id)),
    'Sequence step.interface_allocation_id': document.sequences.flatMap((r) => r.steps.map((c) => c.interface_allocation_id)),
    'Sequence step.failure_branch_ids': document.sequences.flatMap((r) => r.steps.flatMap((c) => c.failure_branch_ids)),
    'Sequence failure branch.from_step_id': document.sequences.flatMap((r) => r.failure_branches.map((c) => c.from_step_id)),
    'Sequence failure branch.handler_component_id': document.sequences.flatMap((r) => r.failure_branches.map((c) => c.handler_component_id)),
    'Material.requirement_refs': materialRecords(document).flatMap(({ record }) => record.requirement_refs),
    'Requirement coverage.upstream_ref': document.requirement_coverage.map((entry) => entry.upstream_ref),
    'Responsibility coverage.upstream_ref': document.responsibility_coverage.map((entry) => entry.upstream_ref),
    'Requirement coverage.record_ids': document.requirement_coverage.flatMap((entry) => entry.record_ids),
    'Responsibility coverage.record_ids': document.responsibility_coverage.flatMap((entry) => entry.record_ids),
    'Blocking unknown.affected_record_ids': document.blocking_unknowns.flatMap((r) => r.affected_record_ids),
    'Blocking unknown.resolution_owner': document.blocking_unknowns.map((r) => r.resolution_owner),
  };
}

function assertAcyclic(dependencies) {
  const edges = new Map();
  for (const dependency of dependencies) {
    const targets = edges.get(dependency.consumer_component_id) ?? [];
    targets.push(dependency.provider_component_id);
    edges.set(dependency.consumer_component_id, targets);
  }
  const visiting = new Set();
  const visited = new Set();
  function visit(componentId) {
    assert.ok(!visiting.has(componentId), 'dependency cycle');
    if (visited.has(componentId)) return;
    visiting.add(componentId);
    for (const target of edges.get(componentId) ?? []) visit(target);
    visiting.delete(componentId);
    visited.add(componentId);
  }
  for (const componentId of edges.keys()) visit(componentId);
}

function assertCoverage(entries, expectedRefs, localRecords, refsField, label) {
  const expectedKeys = expectedRefs.map(refKey).sort();
  assert.deepEqual(
    entries.map((entry) => refKey(entry.upstream_ref)).sort(),
    expectedKeys,
    `${label} domain`,
  );
  const localIds = new Set(localRecords.map(({ id }) => id));
  for (const entry of entries) {
    const coveredIds = entry.record_ids;
    for (const recordId of coveredIds) {
      assert.ok(localIds.has(recordId), `invalid ${label} record: ${recordId}`);
    }
    for (const { id, record } of localRecords) {
      assert.equal(
        coveredIds.includes(id),
        record[refsField].some((recordRef) => refKey(recordRef) === refKey(entry.upstream_ref)),
        `${label} mismatch: ${entry.upstream_ref.record_id}/${id}`,
      );
    }
  }
}

// This checker exercises only the documented instruction model. It first
// enforces every instantiated closed shape and type. It is not a runtime schema
// or artifact-graph content validator.
function checkInstructionExample(
  document,
  status,
  authoringContext,
  matrix,
) {
  assert.equal(
    authoringContext.context_version,
    'ai-sdlc/authoring-context/1',
    'projector-issued authoring context required',
  );
  assert.equal(authoringContext.expected_skill, 'designing-ai-components');
  const expectedUpstreamIds = authoringContext.ordered_artifact_ids;
  const projectionById = new Map(authoringContext.ordered_projections.map(
    (entry) => [entry.artifact_id, entry.projection],
  ));
  const expectedRequirementRefs = authoringContext.ordered_projections
    .filter((entry) => entry.artifact_type === 'requirements')
    .flatMap((entry) => Object.entries(entry.projection.records)
      .filter(([, descriptor]) => descriptor.kind === 'requirement')
      .map(([recordId]) => ref(entry.artifact_id, recordId)));
  assertExactShapes(document);
  assert.match(
    document.high_level_design_id,
    HLD_ID,
    'malformed HLD artifact ID; ID field prefix mismatch: Root.high_level_design_id',
  );
  const idsByField = identityFieldValues(document);
  assert.deepEqual(
    Object.keys(idsByField),
    Object.keys(IDENTITY_FIELD_PREFIXES),
    'identity field policy mismatch',
  );
  for (const [field, values] of Object.entries(idsByField)) {
    if (field === 'Root.high_level_design_id') continue;
    const expectedPrefix = IDENTITY_FIELD_PREFIXES[field];
    const expectedFormat = new RegExp(LOCAL_ID_FORMATS[expectedPrefix]);
    for (const value of values) {
      assert.match(
        value,
        expectedFormat,
        `ID field prefix mismatch: ${field}; malformed local ID: ${value}`,
      );
    }
  }

  const materials = materialRecords(document);
  const activeIds = new Set([
    document.high_level_design_id,
    ...document.evidence_sources.map((record) => record.source_id),
    ...materials.map(({ id }) => id),
    ...nestedIds(document),
  ]);
  const expectedCount = 1 + document.evidence_sources.length
    + materials.length + nestedIds(document).length;
  assert.equal(activeIds.size, expectedCount, 'duplicate active ID');
  const retired = new Set(document.id_ledger.retired_ids);
  assert.equal(retired.size, document.id_ledger.retired_ids.length, 'duplicate retired ID');
  for (const id of activeIds) {
    const [prefix] = id.split('-');
    if (id !== document.high_level_design_id) {
      const format = LOCAL_ID_FORMATS[prefix];
      assert.notEqual(format, undefined, `unknown prefix: ${prefix}`);
      assert.match(id, new RegExp(format), `malformed local ID: ${id}`);
    }
    const suffix = Number(id.slice(id.lastIndexOf('-') + 1));
    assert.ok(ID_PREFIXES.includes(prefix), `unknown prefix: ${prefix}`);
    assert.ok(suffix <= document.id_ledger.high_water_marks[prefix], `above high-water: ${id}`);
    assert.ok(!retired.has(id), `ID reuse: ${id}`);
  }
  for (const id of retired) {
    const formatMatch = /^([A-Z]{3})-[0-9]{6}$/.exec(id);
    assert.notEqual(formatMatch, null, `malformed retired ID: ${id}`);
    const prefix = formatMatch[1];
    assert.ok(
      RETIRABLE_LOCAL_PREFIXES.includes(prefix),
      `unsupported retired ID prefix: ${prefix}`,
    );
    const suffix = Number(id.slice(id.lastIndexOf('-') + 1));
    assert.ok(
      suffix <= document.id_ledger.high_water_marks[prefix],
      `retired ID above high-water: ${id}`,
    );
    assert.ok(!activeIds.has(id), `ID reuse: ${id}`);
  }

  const upstreamById = new Map();
  const recordsByArtifact = new Map();
  for (const upstream of document.upstream_artifacts) {
    const requiredStatus = UPSTREAM_STATUS_POLICY[upstream.artifact_type];
    assert.notEqual(requiredStatus, undefined, `unsupported upstream type: ${upstream.artifact_type}`);
    assert.match(
      upstream.artifact_id,
      new RegExp(ARTIFACT_ID_FORMATS[upstream.artifact_type]),
      `malformed artifact ID: ${upstream.artifact_id}`,
    );
    assert.equal(upstream.status, requiredStatus, `invalid upstream status: ${upstream.artifact_id}`);
    assert.match(upstream.content_hash, SHA256, `malformed hash: ${upstream.artifact_id}`);
    const projection = projectionById.get(upstream.artifact_id);
    assert.notEqual(projection, undefined, `unregistered upstream: ${upstream.artifact_id}`);
    assert.equal(upstream.artifact_type, projection.artifact_type, `upstream type mismatch: ${upstream.artifact_id}`);
    assert.equal(upstream.status, projection.effective_status, `upstream status mismatch: ${upstream.artifact_id}`);
    assert.equal(
      upstream.content_hash,
      projection.artifact_content_hash,
      `stale hash: ${upstream.artifact_id}`,
    );
    recordsByArtifact.set(upstream.artifact_id, projection.records);
    assert.ok(!upstreamById.has(upstream.artifact_id), `duplicate upstream: ${upstream.artifact_id}`);
    upstreamById.set(upstream.artifact_id, upstream);
  }
  assert.deepEqual([...upstreamById.keys()], expectedUpstreamIds, 'upstream set mismatch');
  for (const source of document.evidence_sources) {
    const policy = EVIDENCE_KIND_TYPE_POLICY[source.kind];
    assert.notEqual(policy, undefined, `invalid evidence kind: ${source.kind}`);
    const upstream = upstreamById.get(source.artifact_id);
    assert.notEqual(upstream, undefined, `evidence outside upstream set: ${source.source_id}`);
    assert.equal(source.content_hash, upstream.content_hash, `evidence hash mismatch: ${source.source_id}`);
    assert.ok(
      policy.artifact_types.includes(upstream.artifact_type),
      `evidence kind/type mismatch: ${source.source_id}`,
    );
    const expectedLocatorKind = EVIDENCE_LOCATOR_KIND_POLICY[source.kind];
    assert.equal(
      source.locator.kind,
      expectedLocatorKind,
      `evidence locator kind mismatch: ${source.source_id}`,
    );
    const projection = projectionById.get(source.artifact_id);
    if (expectedLocatorKind === 'field') {
      assert.ok(
        Object.hasOwn(projection.fields, source.locator.value),
        `unregistered profile field locator: ${source.source_id}`,
      );
    } else if (expectedLocatorKind === 'record') {
      assert.ok(
        Object.hasOwn(recordsByArtifact.get(source.artifact_id), source.locator.value),
        `unregistered artifact record locator: ${source.source_id}`,
      );
    } else {
      assert.equal(source.locator.value, source.artifact_id,
        `unregistered approval authority: ${source.source_id}`);
      assert.ok(['requirements', 'architecture'].includes(projection.artifact_type));
      assert.equal(projection.effective_status, 'approved');
    }
  }

  for (const [field, values] of Object.entries(referenceValues(document))) {
    const allowed = matrix[field];
    assert.notEqual(allowed, undefined, `missing resolution rule: ${field}`);
    for (const value of values) {
      if (CROSS_ARTIFACT_FIELDS.has(field)) {
        const [prefix] = value.record_id.split('-');
        assert.ok(allowed.includes(prefix), `wrong-kind reference: ${field}`);
        const upstream = upstreamById.get(value.artifact_id);
        assert.notEqual(upstream, undefined, `cross-artifact ref outside upstream set: ${field}`);
        assert.equal(
          upstream.artifact_type,
          QUALIFIED_REFERENCE_ARTIFACT_TYPES[field],
          `qualified reference artifact type mismatch: ${field}`,
        );
        assert.ok(
          Object.hasOwn(recordsByArtifact.get(value.artifact_id), value.record_id),
          `dangling qualified reference: ${field}`,
        );
      } else {
        const [prefix] = value.split('-');
        assert.ok(allowed.includes(prefix), `wrong-kind reference: ${field}`);
        if (!activeIds.has(value)) {
          if (field === 'Interface allocation.dependency_id') {
            assert.fail(`allocation without edge: ${value}`);
          }
          if (field === 'Dependency.interface_allocation_id') {
            assert.fail(`dependency without allocation: ${value}`);
          }
          assert.fail(`dangling reference: ${field}`);
        }
      }
    }
  }

  for (const { record } of materials) {
    for (const sourceRef of record.source_refs) {
      assert.ok(activeIds.has(sourceRef) && sourceRef.startsWith('SRC-'), `dangling source ref: ${sourceRef}`);
    }
  }

  const dependencies = new Map(document.dependencies.map((record) => [record.dependency_id, record]));
  const allocations = new Map(document.interface_allocations.map((record) => [record.interface_allocation_id, record]));
  assert.equal(
    new Set(document.interface_allocations.map((record) => record.dependency_id)).size,
    document.interface_allocations.length,
    'multiple allocations for dependency edge',
  );
  for (const dependency of document.dependencies) {
    assert.equal(dependency.direction, 'consumer-to-provider', 'wrong dependency direction');
    const allocation = allocations.get(dependency.interface_allocation_id);
    assert.notEqual(allocation, undefined, `dependency without allocation: ${dependency.dependency_id}`);
    assert.equal(allocation.dependency_id, dependency.dependency_id, 'dependency/allocation reverse mismatch');
    assert.equal(allocation.provider_component_id, dependency.provider_component_id, 'dependency provider mismatch');
    assert.equal(allocation.consumer_component_id, dependency.consumer_component_id, 'dependency consumer mismatch');
  }
  for (const allocation of document.interface_allocations) {
    const dependency = dependencies.get(allocation.dependency_id);
    assert.notEqual(dependency, undefined, `allocation without edge: ${allocation.interface_allocation_id}`);
    assert.equal(dependency.interface_allocation_id, allocation.interface_allocation_id, 'allocation/dependency reverse mismatch');
    assert.equal(dependency.provider_component_id, allocation.provider_component_id, 'allocation provider mismatch');
    assert.equal(dependency.consumer_component_id, allocation.consumer_component_id, 'allocation consumer mismatch');
  }
  assertAcyclic(document.dependencies);

  for (const flow of document.data_flows) {
    assert.deepEqual(flow.hops.map((hop) => hop.ordinal), flow.hops.map((_, index) => index + 1), 'unordered data flow');
    for (const hop of flow.hops) {
      const allocation = allocations.get(hop.interface_allocation_id);
      assert.equal(allocation.consumer_component_id, hop.from_component_id, 'data flow bypasses allocation');
      assert.equal(allocation.provider_component_id, hop.to_component_id, 'data flow reverses allocation');
      assert.ok(dependencies.has(allocation.dependency_id), 'data flow bypasses dependency DAG');
    }
  }

  for (const sequence of document.sequences) {
    assert.ok(sequence.failure_branches.length > 0, 'missing failure branch');
    assert.deepEqual(sequence.steps.map((step) => step.ordinal), sequence.steps.map((_, index) => index + 1), 'unordered sequence');
    const branches = new Map(sequence.failure_branches.map((branch) => [branch.failure_branch_id, branch]));
    const steps = new Map(sequence.steps.map((step) => [step.step_id, step]));
    for (const step of sequence.steps) {
      const allocation = allocations.get(step.interface_allocation_id);
      assert.equal(allocation.consumer_component_id, step.caller_component_id, 'sequence bypasses interface allocation');
      assert.equal(allocation.provider_component_id, step.callee_component_id, 'sequence reverses interface allocation');
      const dependency = dependencies.get(allocation.dependency_id);
      assert.equal(dependency.consumer_component_id, step.caller_component_id, 'sequence bypasses dependency DAG');
      assert.equal(dependency.provider_component_id, step.callee_component_id, 'sequence reverses dependency DAG');
      for (const branchId of step.failure_branch_ids) {
        assert.equal(branches.get(branchId).from_step_id, step.step_id, 'failure branch source mismatch');
      }
    }
    for (const branch of sequence.failure_branches) {
      assert.ok(steps.get(branch.from_step_id).failure_branch_ids.includes(branch.failure_branch_id), 'unlinked failure branch');
    }
    const usedParticipants = new Set([
      ...sequence.steps.flatMap((step) => [step.caller_component_id, step.callee_component_id]),
      ...sequence.failure_branches.map((branch) => branch.handler_component_id),
    ]);
    assert.deepEqual(new Set(sequence.participant_component_ids), usedParticipants, 'sequence participant mismatch');
  }

  assertCoverage(
    document.requirement_coverage,
    expectedRequirementRefs,
    materials,
    'requirement_refs',
    'requirement coverage',
  );
  assertCoverage(
    document.responsibility_coverage,
    [...upstreamById.values()]
      .filter((upstream) => upstream.artifact_type === 'architecture')
      .flatMap((upstream) => Object.entries(recordsByArtifact.get(upstream.artifact_id))
        .filter(([, descriptor]) => descriptor.kind === 'responsibility')
        .map(([recordId]) => recordId)
        .map((recordId) => ref(upstream.artifact_id, recordId))),
    componentResponsibilities(document),
    'architecture_responsibility_refs',
    'responsibility coverage',
  );

  assert.equal(status, document.blocking_unknowns.length > 0 ? 'blocked' : 'ready');
  return true;
}

function hash(character) {
  return `sha256:${character.repeat(64)}`;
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
  return fixture;
}

async function stableRegisteredArtifacts({ extraResponsibility = false } = {}) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ai-sdlc-hld-context-'));
  temporaryRoots.push(root);
  await initProject(root, 'catalog-project');
  await installFixture(
    root, 'project-profile', 'PROF-CMP-001', {},
  );
  await installFixture(
    root,
    'requirements',
    'REQ-CMP-001',
    { depends_on: ['PROF-CMP-001'] },
    (machine) => replaceStringDeep(machine, 'REQ-ORD-001', 'REQ-CMP-001'),
  );
  let manifest = await loadManifest(root);
  approveArtifact(
    manifest,
    'REQ-CMP-001',
    'semantic-fixture-reviewer',
    'approved exact full Markdown bytes',
  );
  await saveManifest(root, manifest);
  await installFixture(
    root,
    'architecture',
    'ARCH-CMP-001',
    {
      depends_on: ['PROF-CMP-001', 'REQ-CMP-001'],
      satisfies: ['REQ-CMP-001'],
    },
    (machine) => {
      machine.architecture_id = 'ARCH-CMP-001';
      machine.responsibilities.push({
        ...structuredClone(machine.responsibilities[0]),
        responsibility_id: 'RSP-000002',
        statement: 'Persist the approved record.',
      });
      if (extraResponsibility) {
        machine.responsibilities.push({
          ...structuredClone(machine.responsibilities[0]),
          responsibility_id: 'RSP-000003',
          statement: 'Audit the approved record.',
        });
      }
    },
  );
  manifest = await loadManifest(root);
  approveArtifact(
    manifest,
    'ARCH-CMP-001',
    'semantic-fixture-reviewer',
    'approved exact full Markdown bytes',
  );
  await saveManifest(root, manifest);
  return {
    root,
    context: await createStableAuthoringContext({
      root,
      expectedSkill: 'designing-ai-components',
    }),
  };
}

const baseAuthority = await stableRegisteredArtifacts();
const expandedAuthority = await stableRegisteredArtifacts({
  extraResponsibility: true,
});

function registeredArtifacts({ extraResponsibility = false } = {}) {
  return extraResponsibility
    ? expandedAuthority.context
    : baseAuthority.context;
}

async function rejectStaleApprovalLedger() {
  const fixture = await stableRegisteredArtifacts();
  const manifest = await loadManifest(fixture.root);
  manifest.approvals.find(
    (approval) => approval.artifact_id === 'ARCH-CMP-001',
  ).content_hash = hash('0');
  await writeFile(
    path.join(fixture.root, '.ai-sdlc/manifest.json'),
    `${JSON.stringify(manifest, null, 2)}\n`,
  );
  return createStableAuthoringContext({
    root: fixture.root,
    expectedSkill: 'designing-ai-components',
  });
}

function representativeHighLevelDesign() {
  const profileId = 'PROF-CMP-001';
  const architectureId = 'ARCH-CMP-001';
  const requirementId = 'REQ-CMP-001';
  const requirementRef = ref(requirementId, requirementId);
  const context = registeredArtifacts();
  const registered = Object.fromEntries(context.ordered_projections.map(
    (entry) => [entry.artifact_id, entry],
  ));
  const profileHash = registered[profileId].artifact_content_hash;
  const architectureHash = registered[architectureId].artifact_content_hash;
  const requirementHash = registered[requirementId].artifact_content_hash;
  const sourceRefs = [
    'SRC-000001', 'SRC-000002', 'SRC-000003', 'SRC-000004',
  ];
  const material = (record) => ({
    ...record,
    source_refs: [...sourceRefs],
    requirement_refs: [structuredClone(requirementRef)],
  });
  const coverageIds = [
    'CMP-000001', 'CMP-000002', 'DEP-000001', 'IAL-000001', 'DOR-000001',
    'DFL-000001', 'SEQ-000001',
  ];
  return {
    schema_version: '1.0',
    artifact_type: 'high-level-design',
    high_level_design_id: 'HLD-CMP-001',
    upstream_artifacts: [
      { artifact_id: profileId, artifact_type: 'project-profile', status: 'ready', content_hash: profileHash },
      { artifact_id: requirementId, artifact_type: 'requirements', status: 'approved', content_hash: requirementHash },
      { artifact_id: architectureId, artifact_type: 'architecture', status: 'approved', content_hash: architectureHash },
    ],
    id_ledger: {
      high_water_marks: Object.fromEntries(ID_PREFIXES.map((prefix) => [prefix, prefix === 'SRC' ? 4 : ['CMP', 'CRS'].includes(prefix) ? 2 : 1])),
      retired_ids: [],
    },
    evidence_sources: [
      { source_id: 'SRC-000003', kind: 'profile', artifact_id: profileId, locator: { kind: 'field', value: '/source_layout/value' }, content_hash: profileHash },
      { source_id: 'SRC-000001', kind: 'architecture', artifact_id: architectureId, locator: { kind: 'record', value: 'RSP-000001' }, content_hash: architectureHash },
      { source_id: 'SRC-000002', kind: 'requirement', artifact_id: requirementId, locator: { kind: 'record', value: 'REQ-CMP-001' }, content_hash: requirementHash },
      { source_id: 'SRC-000004', kind: 'approval', artifact_id: architectureId, locator: { kind: 'approval', value: architectureId }, content_hash: architectureHash },
    ],
    components: [
      material({
        component_id: 'CMP-000001',
        name: 'Request adapter',
        purpose: 'Accept requests and delegate persistence.',
        responsibilities: [{
          component_responsibility_id: 'CRS-000001',
          statement: 'Accept the approved request.',
          architecture_responsibility_refs: [ref(architectureId, 'RSP-000001')],
        }],
      }),
      material({
        component_id: 'CMP-000002',
        name: 'Record service',
        purpose: 'Own and persist the approved record.',
        responsibilities: [{
          component_responsibility_id: 'CRS-000002',
          statement: 'Persist the approved record.',
          architecture_responsibility_refs: [ref(architectureId, 'RSP-000002')],
        }],
      }),
    ],
    dependencies: [material({
      dependency_id: 'DEP-000001',
      consumer_component_id: 'CMP-000001',
      provider_component_id: 'CMP-000002',
      direction: 'consumer-to-provider',
      rationale: 'The request adapter consumes persistence.',
      interface_allocation_id: 'IAL-000001',
    })],
    interface_allocations: [material({
      interface_allocation_id: 'IAL-000001',
      dependency_id: 'DEP-000001',
      architecture_interface_ref: ref(architectureId, 'IFC-000001'),
      provider_component_id: 'CMP-000002',
      consumer_component_id: 'CMP-000001',
      contract_responsibility: 'Persist one validated record.',
    })],
    data_ownership_refs: [material({
      data_ownership_ref_id: 'DOR-000001',
      architecture_data_ref: ref(architectureId, 'DAT-000001'),
      owner_component_id: 'CMP-000002',
      writer_component_ids: ['CMP-000002'],
      reader_component_ids: ['CMP-000001'],
    })],
    data_flows: [material({
      data_flow_id: 'DFL-000001',
      name: 'Request persistence',
      data_ownership_ref_ids: ['DOR-000001'],
      hops: [{
        hop_id: 'HOP-000001',
        ordinal: 1,
        from_component_id: 'CMP-000001',
        to_component_id: 'CMP-000002',
        interface_allocation_id: 'IAL-000001',
      }],
    })],
    sequences: [material({
      sequence_id: 'SEQ-000001',
      name: 'Persist request',
      trigger: 'A valid request arrives.',
      participant_component_ids: ['CMP-000001', 'CMP-000002'],
      steps: [{
        step_id: 'STP-000001',
        ordinal: 1,
        caller_component_id: 'CMP-000001',
        callee_component_id: 'CMP-000002',
        interface_allocation_id: 'IAL-000001',
        request: 'Persist the validated record.',
        response: 'Return the durable record identity.',
        failure_branch_ids: ['FBR-000001'],
      }],
      failure_branches: [{
        failure_branch_id: 'FBR-000001',
        from_step_id: 'STP-000001',
        condition: 'Persistence rejects the write.',
        handler_component_id: 'CMP-000001',
        action: 'Map the failure to the public error.',
        outcome: 'The caller observes a stable failure response.',
      }],
    })],
    requirement_coverage: [{
      upstream_ref: structuredClone(requirementRef),
      record_ids: coverageIds,
    }],
    responsibility_coverage: [
      { upstream_ref: ref(architectureId, 'RSP-000001'), record_ids: ['CRS-000001'] },
      { upstream_ref: ref(architectureId, 'RSP-000002'), record_ids: ['CRS-000002'] },
    ],
    decisions: [],
    blocking_unknowns: [],
  };
}

function withClosedEvidenceLocators(document) {
  const closed = structuredClone(document);
  const locators = {
    profile: { kind: 'field', value: '/source_layout/value' },
    architecture: { kind: 'record', value: 'RSP-000001' },
    requirement: { kind: 'record', value: 'REQ-CMP-001' },
    approval: { kind: 'approval', value: 'ARCH-CMP-001' },
  };
  for (const source of closed.evidence_sources) {
    source.locator = structuredClone(locators[source.kind]);
  }
  return closed;
}

function addBlockingUnknown(document, unknownId) {
  document.blocking_unknowns.push({
    unknown_id: unknownId,
    question: 'Who resolves the dependency decision?',
    evidence_needed: 'A qualified Architecture Actor decision owner.',
    affected_record_ids: ['DEP-000001'],
    resolution_owner: ref('ARCH-CMP-001', 'ACT-000001'),
    source_refs: ['SRC-000001', 'SRC-000002'],
    requirement_refs: [ref('REQ-CMP-001', 'REQ-CMP-001')],
  });
  const [prefix] = unknownId.split('-');
  if (Object.hasOwn(document.id_ledger.high_water_marks, prefix)) {
    document.id_ledger.high_water_marks[prefix] = Math.max(
      document.id_ledger.high_water_marks[prefix],
      Number(unknownId.slice(unknownId.lastIndexOf('-') + 1)),
    );
  }
  document.requirement_coverage[0].record_ids.push(unknownId);
}

function check(document, status = 'ready') {
  return checkInstructionExample(
    document,
    status,
    registeredArtifacts(),
    RESOLUTION_MATRIX,
  );
}

test('HLD authority is a routed context of full Markdown projections', () => {
  const authority = registeredArtifacts();
  assert.equal(authority.context_version, 'ai-sdlc/authoring-context/1');
  assert.equal(authority.expected_skill, 'designing-ai-components');
  assert.deepEqual(authority.ordered_artifact_ids, [
    'PROF-CMP-001', 'REQ-CMP-001', 'ARCH-CMP-001',
  ]);
  for (const entry of authority.ordered_projections) {
    assert.equal(entry.artifact_content_hash, entry.projection.artifact_content_hash);
    assert.match(entry.projection.machine_heading, /^Machine /);
  }
});

test('entry is router-only and exact upstream relationships propagate invalidation', async () => {
  const text = await readFile(skillPath, 'utf8');
  const { attributes } = parseFrontmatter(text);

  assert.deepEqual(Object.keys(attributes), ['name', 'description']);
  assert.equal(
    attributes.description,
    'Use when the router explicitly returns invoke-skill with next_skill designing-ai-components.',
  );
  assert.match(text, /Enter only when.*`action: invoke-skill`.*`next_skill: designing-ai-components`/is);
  assert.match(text, /missing artifact.*allocate.*new stable artifact ID/is);
  assert.match(text, /draft or stale artifact.*preserve.*router-selected artifact ID and path/is);
  assert.match(text, /`depends_on`.*exactly.*ready Project Profile.*every active.*approved Requirement.*approved.*Architecture.*no other/is);
  assert.match(text, /upstream_artifacts.*equal.*`depends_on`.*exact.*current.*content hash/is);
  assert.match(text, /invalidation.*Project Profile.*Architecture.*Requirement.*propagate.*stale/is);
});

test('status fails closed and authoring registers, validates, routes, and stops', async () => {
  const text = await readFile(skillPath, 'utf8');
  const contract = machineContract(text);

  assert.match(text, /any.*coverage.*reference.*identity.*dependency.*sequence.*gap.*`status: blocked`/is);
  assert.match(text, /`status: ready`.*only.*complete.*`blocking_unknowns`.*empty/is);
  assert.match(text, /root constants.*`schema_version`.*`artifact_type`/is);
  assert.match(text, /mandatory.*1\.\.n.*root\s+collections.*nonempty/is);
  assert.match(text, /approval evidence.*registered Manifest approval authority/is);
  assert.match(text, /each ID-bearing field.*exact declared prefix/is);
  assert.match(
    text,
    /Evidence locator.*closed.*`\{kind, value\}`.*registered.*field.*record.*approval authority/is,
  );
  assert.deepEqual(contract.validators, [
    '<absolute-artifact-graph> register <root> <absolute-artifact-path>',
    '<absolute-artifact-graph> validate <root>',
    '<absolute-artifact-graph> route <root>',
  ]);
  assert.match(text, /route after validation and stop/is);
  assert.doesNotMatch(text, /artifact-graph approve/);
});

test('SKILL links the closed reference and limits graph validation claims', async () => {
  const skill = await readFile(skillPath, 'utf8');
  const reference = await readFile(referencePath, 'utf8');

  assert.match(skill, /read \[Machine High-Level Design Contract\]\(references\/high-level-design-contract\.md\).*before authoring/is);
  assert.match(`${skill}\n${reference}`, /artifact-graph validate.*only.*graph.*lifecycle.*not.*Machine High-Level Design.*content-schema/is);
  assert.match(skill, /Codex.*Claude.*Gemini.*invocation only/is);
});

test('reference closes upstream identity, qualified refs, coverage, and all records', async () => {
  const text = await readFile(referencePath, 'utf8');
  const expected = new Map([
    ['Root', ROOT_KEYS],
    ['Upstream artifact', UPSTREAM_KEYS],
    ['Qualified record reference', QUALIFIED_REF_KEYS],
    ['ID ledger', ['high_water_marks', 'retired_ids']],
    ['Evidence source', EVIDENCE_KEYS],
    ['Evidence locator', EVIDENCE_LOCATOR_KEYS],
    ['Component', COMPONENT_KEYS],
    ['Component responsibility', COMPONENT_RESPONSIBILITY_KEYS],
    ['Dependency', DEPENDENCY_KEYS],
    ['Interface allocation', INTERFACE_ALLOCATION_KEYS],
    ['Data ownership reference', DATA_OWNERSHIP_KEYS],
    ['Data flow', DATA_FLOW_KEYS],
    ['Data-flow hop', HOP_KEYS],
    ['Sequence', SEQUENCE_KEYS],
    ['Sequence step', STEP_KEYS],
    ['Sequence failure branch', FAILURE_BRANCH_KEYS],
    ['Coverage entry', COVERAGE_ENTRY_KEYS],
    ['Decision node', ['decision_id', 'question', 'options', 'chosen', 'rationale', 'provenance', 'fact_refs']],
    ['Decision option', ['label', 'rejected_reason']],
    ['Blocking unknown', BLOCKER_KEYS],
  ]);

  for (const [label, keys] of expected) assert.deepEqual(closedKeys(text, label), keys, label);
  assert.deepEqual(closedKeys(text, 'High-water marks'), ID_PREFIXES);
  assert.deepEqual(exactValues(text, 'ID prefixes'), ID_PREFIXES);
  assert.match(text, /unknown keys.*forbidden/is);
  assert.match(text, /naked.*cross-artifact.*invalid/is);
  assert.match(text, /ordered.*sequence.*failure branch/is);
});

test('reference defines exact resolution, inheritance, direction, and coverage contracts', async () => {
  const text = await readFile(referencePath, 'utf8');

  assert.deepEqual(jsonContract(text, 'Resolution matrix'), RESOLUTION_MATRIX);
  assert.deepEqual(jsonContract(text, 'Inheritance matrix'), INHERITANCE_MATRIX);
  assert.deepEqual(jsonContract(text, 'Dependency direction'), DEPENDENCY_DIRECTION);
  assert.deepEqual(jsonContract(text, 'Coverage relation'), COVERAGE_RELATION);
  assert.deepEqual(jsonContract(text, 'Root constants'), ROOT_CONSTANTS);
  assert.deepEqual(
    exactValues(text, 'Mandatory root collections'),
    MANDATORY_ROOT_COLLECTIONS,
  );
  assert.deepEqual(jsonContract(text, 'Artifact ID formats'), ARTIFACT_ID_FORMATS);
  assert.deepEqual(jsonContract(text, 'Local ID formats'), LOCAL_ID_FORMATS);
  assert.deepEqual(
    jsonContract(text, 'Identity field prefixes'),
    IDENTITY_FIELD_PREFIXES,
  );
  assert.deepEqual(
    exactValues(text, 'Retirable local ID prefixes'),
    RETIRABLE_LOCAL_PREFIXES,
  );
  assert.deepEqual(jsonContract(text, 'Upstream status policy'), UPSTREAM_STATUS_POLICY);
  assert.deepEqual(
    jsonContract(text, 'Qualified reference artifact types'),
    QUALIFIED_REFERENCE_ARTIFACT_TYPES,
  );
  assert.deepEqual(exactValues(text, 'Evidence source kinds'), EVIDENCE_KINDS);
  assert.deepEqual(
    jsonContract(text, 'Evidence kind/type policy'),
    EVIDENCE_KIND_TYPE_POLICY,
  );
  assert.deepEqual(
    jsonContract(text, 'Evidence locator kind policy'),
    EVIDENCE_LOCATOR_KIND_POLICY,
  );
  assert.deepEqual(
    jsonContract(text, 'Architecture projection kind policy'),
    ARCHITECTURE_CATALOG_KIND_POLICY,
  );
  assert.match(text, /repair.*preserve.*entire `id_ledger`/is);
  assert.match(text, /deleted.*`retired_ids`.*never reused/is);
  assert.match(text, /qualified Architecture Actor.*`resolution_owner`/is);
  assert.match(text, /bidirectional.*iff/is);
  assert.match(
    text,
    /projector-issued.*context.*Manifest.*revision.*full Markdown.*only.*authority.*projection.*derived/is,
  );
  assert.match(text, /Reject caller maps.*source bytes.*hashes.*records.*approvals.*expected upstream/is);
  assert.match(text, /semantic kind.*`responsibility`.*parallel domain.*never.*authority/is);
});

test('Profile, artifact IDs, Evidence kinds, and artifact-type-qualified refs fail closed', () => {
  const missingProfile = representativeHighLevelDesign();
  missingProfile.upstream_artifacts.shift();
  assert.throws(() => check(missingProfile), /upstream set mismatch/);

  const forgedRequirement = representativeHighLevelDesign();
  forgedRequirement.components[0].requirement_refs = [
    ref('ARCH-CMP-001', 'REQ-CMP-001'),
  ];
  assert.throws(
    () => check(forgedRequirement),
    /qualified reference artifact type mismatch: Material\.requirement_refs/,
  );

  const shortId = representativeHighLevelDesign();
  shortId.high_level_design_id = 'HLD-CMP-1';
  assert.throws(() => check(shortId), /malformed HLD artifact ID/);

  const illegalEvidenceKind = representativeHighLevelDesign();
  illegalEvidenceKind.evidence_sources[0].kind = 'repository';
  assert.throws(() => check(illegalEvidenceKind), /invalid evidence kind: repository/);
});

test('root constants are exact rather than merely nonempty', () => {
  for (const [field, invalidValue] of [
    ['schema_version', '2.0'],
    ['artifact_type', 'architecture'],
  ]) {
    const invalidRoot = representativeHighLevelDesign();
    invalidRoot[field] = invalidValue;
    assert.throws(
      () => check(invalidRoot),
      new RegExp(`Root\\.${field} must equal`),
      field,
    );
  }
});

test('ready models reject every empty mandatory 1..n collection', () => {
  const vacuousReady = representativeHighLevelDesign();
  for (const field of [
    'components', 'dependencies', 'interface_allocations',
    'data_ownership_refs', 'data_flows', 'sequences',
    'requirement_coverage', 'responsibility_coverage',
  ]) vacuousReady[field] = [];
  assert.throws(() => check(vacuousReady), /components must be nonempty/);

  for (const field of MANDATORY_ROOT_COLLECTIONS) {
    const emptyDomain = representativeHighLevelDesign();
    emptyDomain[field] = [];
    assert.throws(
      () => check(emptyDomain),
      new RegExp(`${field} must be nonempty`),
      field,
    );
  }

  const emptyResponsibilities = representativeHighLevelDesign();
  emptyResponsibilities.components[0].responsibilities = [];
  assert.throws(
    () => check(emptyResponsibilities),
    /Component\.responsibilities must contain 1\.\.n/,
  );

  const oneParticipant = representativeHighLevelDesign();
  oneParticipant.sequences[0].participant_component_ids = ['CMP-000001'];
  assert.throws(
    () => check(oneParticipant),
    /Sequence\.participant_component_ids must contain 2\.\.n/,
  );

  const emptyFailureBranches = representativeHighLevelDesign();
  emptyFailureBranches.sequences[0].failure_branches = [];
  emptyFailureBranches.sequences[0].steps[0].failure_branch_ids = [];
  assert.throws(
    () => check(emptyFailureBranches),
    /Sequence\.failure_branches must contain 1\.\.n/,
  );
});

test('active local IDs require their complete six-digit format', () => {
  const malformedLocalId = representativeHighLevelDesign();
  malformedLocalId.evidence_sources[0].source_id = 'SRC-x-1';
  for (const { record } of materialRecords(malformedLocalId)) {
    record.source_refs = record.source_refs.map((sourceId) => (
      sourceId === 'SRC-000003' ? 'SRC-x-1' : sourceId
    ));
  }
  assert.throws(
    () => check(malformedLocalId),
    /malformed local ID: SRC-x-1/,
  );
});

test('Evidence kind/type policy requires a registered approval authority', () => {
  const approvalTypeBypass = representativeHighLevelDesign();
  approvalTypeBypass.evidence_sources[0].kind = 'approval';
  assert.throws(
    () => check(approvalTypeBypass),
    /evidence kind\/type mismatch: SRC-000003/,
  );

  const fakeApproval = representativeHighLevelDesign();
  const fakeApprovalSource = fakeApproval.evidence_sources.find(
    (source) => source.source_id === 'SRC-000001',
  );
  fakeApprovalSource.kind = 'approval';
  fakeApprovalSource.locator = {
    kind: 'approval',
    value: 'fabricated',
  };
  assert.throws(
    () => check(fakeApproval),
    /unregistered approval authority: SRC-000001/,
  );
});

const wrongIdentityFieldCases = [
  {
    field: 'Root.high_level_design_id',
    wrongId: 'ARCH-CMP-001',
    mutate: (document, value) => { document.high_level_design_id = value; },
  },
  {
    field: 'Evidence source.source_id',
    wrongId: 'CMP-000999',
    mutate: (document, value) => { document.evidence_sources[0].source_id = value; },
  },
  {
    field: 'Component.component_id',
    wrongId: 'DEP-000999',
    mutate: (document, value) => { document.components[0].component_id = value; },
  },
  {
    field: 'Component responsibility.component_responsibility_id',
    wrongId: 'CMP-000999',
    mutate: (document, value) => {
      document.components[0].responsibilities[0].component_responsibility_id = value;
    },
  },
  {
    field: 'Dependency.dependency_id',
    wrongId: 'CMP-000999',
    mutate: (document, value) => { document.dependencies[0].dependency_id = value; },
  },
  {
    field: 'Interface allocation.interface_allocation_id',
    wrongId: 'DEP-000999',
    mutate: (document, value) => {
      document.interface_allocations[0].interface_allocation_id = value;
    },
  },
  {
    field: 'Data ownership reference.data_ownership_ref_id',
    wrongId: 'DFL-000999',
    mutate: (document, value) => {
      document.data_ownership_refs[0].data_ownership_ref_id = value;
    },
  },
  {
    field: 'Data flow.data_flow_id',
    wrongId: 'DOR-000999',
    mutate: (document, value) => { document.data_flows[0].data_flow_id = value; },
  },
  {
    field: 'Data-flow hop.hop_id',
    wrongId: 'STP-000999',
    mutate: (document, value) => { document.data_flows[0].hops[0].hop_id = value; },
  },
  {
    field: 'Sequence.sequence_id',
    wrongId: 'FBR-000999',
    mutate: (document, value) => { document.sequences[0].sequence_id = value; },
  },
  {
    field: 'Sequence step.step_id',
    wrongId: 'HOP-000999',
    mutate: (document, value) => { document.sequences[0].steps[0].step_id = value; },
  },
  {
    field: 'Sequence failure branch.failure_branch_id',
    wrongId: 'STP-000999',
    mutate: (document, value) => {
      document.sequences[0].failure_branches[0].failure_branch_id = value;
    },
  },
  {
    field: 'Blocking unknown.unknown_id',
    wrongId: 'CMP-000999',
    mutate: (document, value) => addBlockingUnknown(document, value),
    status: 'blocked',
  },
];

for (const {
  field, wrongId, mutate, status = 'ready',
} of wrongIdentityFieldCases) {
  test(`${field} rejects a valid ID from the wrong record class`, () => {
    const wrongIdentity = representativeHighLevelDesign();
    mutate(wrongIdentity, wrongId);
    const [prefix] = wrongId.split('-');
    if (Object.hasOwn(wrongIdentity.id_ledger.high_water_marks, prefix)) {
      wrongIdentity.id_ledger.high_water_marks[prefix] = 999;
    }
    const escapedField = field.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    assert.throws(
      () => check(wrongIdentity, status),
      new RegExp(`ID field prefix mismatch: ${escapedField}`),
    );
  });
}

for (const { field, mutate } of [
  {
    field: 'Material.source_refs',
    mutate: (document) => { document.components[0].source_refs[0] = 'CMP-000001'; },
  },
  {
    field: 'Requirement coverage.record_ids',
    mutate: (document) => { document.requirement_coverage[0].record_ids[0] = 'CRS-000001'; },
  },
  {
    field: 'Responsibility coverage.record_ids',
    mutate: (document) => { document.responsibility_coverage[0].record_ids[0] = 'CMP-000001'; },
  },
]) {
  test(`${field} rejects a valid local ID of the wrong field type`, () => {
    const wrongLocalRef = representativeHighLevelDesign();
    mutate(wrongLocalRef);
    const escapedField = field.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    assert.throws(
      () => check(wrongLocalRef),
      new RegExp(`wrong-kind reference: ${escapedField}`),
    );
  });
}

test('well-formed inactive local IDs may be retired', () => {
  const retired = representativeHighLevelDesign();
  retired.id_ledger.retired_ids = ['CMP-000003'];
  retired.id_ledger.high_water_marks.CMP = 3;
  assert.equal(check(retired), true);
});

for (const { retiredId, expected } of [
  { retiredId: 'not-an-id', expected: /malformed retired ID: not-an-id/ },
  { retiredId: 'XYZ-000001', expected: /unsupported retired ID prefix: XYZ/ },
]) {
  test(`retired_ids rejects ${retiredId}`, () => {
    const retired = representativeHighLevelDesign();
    retired.id_ledger.retired_ids = [retiredId];
    assert.throws(() => check(retired), expected);
  });
}

test('closed Evidence locators resolve registered fields, records, and approvals', () => {
  assert.equal(check(withClosedEvidenceLocators(representativeHighLevelDesign())), true);
});

test('opaque and fabricated Evidence locators fail closed', () => {
  const opaque = representativeHighLevelDesign();
  opaque.evidence_sources[0].locator = 'source_layout';
  assert.throws(() => check(opaque), /Evidence locator must be an ordinary object/);

  const fabricatedProfile = withClosedEvidenceLocators(representativeHighLevelDesign());
  fabricatedProfile.evidence_sources[0].locator.value = 'fabricated';
  assert.throws(
    () => check(fabricatedProfile),
    /unregistered profile field locator: SRC-000003/,
  );

  const pathInsteadOfRecord = withClosedEvidenceLocators(representativeHighLevelDesign());
  pathInsteadOfRecord.evidence_sources.find(
    (source) => source.kind === 'architecture',
  ).locator.value = 'responsibilities/RSP-000001';
  assert.throws(
    () => check(pathInsteadOfRecord),
    /unregistered artifact record locator: SRC-000001/,
  );

  const wrongLocatorKind = withClosedEvidenceLocators(representativeHighLevelDesign());
  wrongLocatorKind.evidence_sources.find(
    (source) => source.kind === 'requirement',
  ).locator.kind = 'profile-field';
  assert.throws(
    () => check(wrongLocatorKind),
    /evidence locator kind mismatch: SRC-000002/,
  );

  const fabricatedApproval = withClosedEvidenceLocators(representativeHighLevelDesign());
  fabricatedApproval.evidence_sources.find(
    (source) => source.kind === 'approval',
  ).locator.value = 'fabricated';
  assert.throws(
    () => check(fabricatedApproval),
    /unregistered approval authority: SRC-000004/,
  );
});

test('representative closed DAG and sequence pass and original semantic defects fail', () => {
  const valid = representativeHighLevelDesign();
  assert.equal(check(valid), true);

  const cycle = structuredClone(valid);
  cycle.dependencies.push({ ...structuredClone(cycle.dependencies[0]), dependency_id: 'DEP-000002', consumer_component_id: 'CMP-000002', provider_component_id: 'CMP-000001', interface_allocation_id: 'IAL-000002' });
  cycle.interface_allocations.push({ ...structuredClone(cycle.interface_allocations[0]), interface_allocation_id: 'IAL-000002', dependency_id: 'DEP-000002', provider_component_id: 'CMP-000001', consumer_component_id: 'CMP-000002' });
  cycle.id_ledger.high_water_marks.DEP = 2;
  cycle.id_ledger.high_water_marks.IAL = 2;
  cycle.requirement_coverage[0].record_ids.push('DEP-000002', 'IAL-000002');
  assert.throws(() => check(cycle), /dependency cycle/);

  const wrongKind = structuredClone(valid);
  wrongKind.dependencies[0].consumer_component_id = 'IAL-000001';
  assert.throws(() => check(wrongKind), /wrong-kind reference: Dependency\.consumer_component_id/);

  const dangling = structuredClone(valid);
  dangling.dependencies[0].consumer_component_id = 'CMP-999999';
  assert.throws(() => check(dangling), /dangling reference: Dependency\.consumer_component_id/);

  const wrongDirection = structuredClone(valid);
  wrongDirection.dependencies[0].direction = 'provider-to-consumer';
  assert.throws(() => check(wrongDirection), /wrong dependency direction/);

  const coverageMismatch = structuredClone(valid);
  coverageMismatch.requirement_coverage[0].record_ids = coverageMismatch.requirement_coverage[0].record_ids.filter((id) => id !== 'DEP-000001');
  assert.throws(() => check(coverageMismatch), /requirement coverage mismatch: REQ-CMP-001\/DEP-000001/);

  const responsibilityCoverageMismatch = structuredClone(valid);
  responsibilityCoverageMismatch.responsibility_coverage[0].record_ids = ['CRS-000002'];
  assert.throws(() => check(responsibilityCoverageMismatch), /responsibility coverage mismatch: RSP-000001\/CRS-000001/);

  const staleHash = structuredClone(valid);
  staleHash.upstream_artifacts.find(
    (upstream) => upstream.artifact_id === 'ARCH-CMP-001',
  ).content_hash = hash('d');
  assert.throws(() => check(staleHash), /stale hash: ARCH-CMP-001/);

  const missingFailure = structuredClone(valid);
  missingFailure.sequences[0].failure_branches = [];
  missingFailure.sequences[0].steps[0].failure_branch_ids = [];
  assert.throws(
    () => check(missingFailure),
    /Sequence\.failure_branches must contain 1\.\.n/,
  );

  const reused = structuredClone(valid);
  reused.id_ledger.retired_ids = ['CMP-000001'];
  assert.throws(() => check(reused), /ID reuse: CMP-000001/);
});

test('dependency-allocation iff and sequence calls cannot bypass the DAG', () => {
  const allocationWithoutEdge = representativeHighLevelDesign();
  allocationWithoutEdge.interface_allocations.push({
    ...structuredClone(allocationWithoutEdge.interface_allocations[0]),
    interface_allocation_id: 'IAL-000002',
    dependency_id: 'DEP-000999',
  });
  allocationWithoutEdge.id_ledger.high_water_marks.IAL = 2;
  allocationWithoutEdge.requirement_coverage[0].record_ids.push('IAL-000002');
  assert.throws(() => check(allocationWithoutEdge), /allocation without edge/);

  const reverseMismatch = representativeHighLevelDesign();
  reverseMismatch.interface_allocations[0].provider_component_id = 'CMP-000001';
  reverseMismatch.interface_allocations[0].consumer_component_id = 'CMP-000002';
  assert.throws(() => check(reverseMismatch), /dependency provider mismatch|allocation provider mismatch/);

  const sequenceBypass = representativeHighLevelDesign();
  sequenceBypass.sequences[0].steps[0].caller_component_id = 'CMP-000002';
  sequenceBypass.sequences[0].steps[0].callee_component_id = 'CMP-000001';
  assert.throws(() => check(sequenceBypass), /sequence (?:bypasses|reverses)/);
});

test('qualified refs reject naked ambiguity and resolution owners reject role strings', () => {
  const ambiguous = representativeHighLevelDesign();
  ambiguous.components[0].responsibilities[0].architecture_responsibility_refs = ['RSP-000001'];
  assert.throws(() => check(ambiguous), /naked cross-artifact record ID: RSP-000001/);

  const naked = representativeHighLevelDesign();
  naked.interface_allocations[0].architecture_interface_ref = 'IFC-000001';
  assert.throws(() => check(naked), /naked cross-artifact record ID: IFC-000001/);

  const blocked = representativeHighLevelDesign();
  blocked.blocking_unknowns.push({
    unknown_id: 'UNK-000001',
    question: 'Who resolves the dependency decision?',
    evidence_needed: 'A qualified Architecture Actor decision owner.',
    affected_record_ids: ['DEP-000001'],
    resolution_owner: ref('ARCH-CMP-001', 'ACT-000001'),
    source_refs: ['SRC-000001', 'SRC-000002'],
    requirement_refs: [ref('REQ-CMP-001', 'REQ-CMP-001')],
  });
  blocked.id_ledger.high_water_marks.UNK = 1;
  blocked.requirement_coverage[0].record_ids.push('UNK-000001');
  assert.equal(check(blocked, 'blocked'), true);
  blocked.blocking_unknowns[0].resolution_owner = 'architecture-owner';
  assert.throws(() => check(blocked, 'blocked'), /naked cross-artifact record ID: architecture-owner/);
});

test('checker rejects an incomplete exact shape before domain semantics', () => {
  const incomplete = representativeHighLevelDesign();
  delete incomplete.interface_allocations[0].contract_responsibility;
  assert.throws(() => check(incomplete), /Interface allocation must be closed/);

  const wrongType = representativeHighLevelDesign();
  wrongType.sequences[0].steps[0].ordinal = '1';
  assert.throws(() => check(wrongType), /Sequence step\.ordinal must be positive integer/);
});

test('current Architecture catalog additions expand the responsibility coverage domain', () => {
  const document = representativeHighLevelDesign();
  const authority = registeredArtifacts({ extraResponsibility: true });
  const current = authority.ordered_projections.find(
    (entry) => entry.artifact_id === 'ARCH-CMP-001',
  );
  document.upstream_artifacts.find(
    (upstream) => upstream.artifact_id === 'ARCH-CMP-001',
  ).content_hash = current.artifact_content_hash;
  for (const source of document.evidence_sources) {
    if (source.artifact_id === 'ARCH-CMP-001') {
      source.content_hash = current.artifact_content_hash;
    }
  }

  assert.throws(
    () => checkInstructionExample(
      document,
      'ready',
      authority,
      RESOLUTION_MATRIX,
    ),
    /responsibility coverage domain/,
  );
});

test('candidate source, hash, and upstream shrink cannot redefine routed authority', () => {
  const document = representativeHighLevelDesign();
  document.upstream_artifacts = document.upstream_artifacts.filter(
    (upstream) => upstream.artifact_id !== 'REQ-CMP-001',
  );
  document.evidence_sources = document.evidence_sources.filter(
    (source) => source.artifact_id !== 'REQ-CMP-001',
  );

  assert.throws(
    () => checkInstructionExample(
      document,
      'ready',
      registeredArtifacts(),
      RESOLUTION_MATRIX,
    ),
    /upstream set mismatch/,
  );
});

test('approval evidence is admitted only by the full Manifest approval ledger', async () => {
  await assert.rejects(
    rejectStaleApprovalLedger(),
    /route|approval|hash/i,
  );
});
