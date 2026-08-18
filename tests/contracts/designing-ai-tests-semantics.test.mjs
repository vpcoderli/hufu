import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test, { after } from 'node:test';
import { fileURLToPath } from 'node:url';

import * as artifactCatalog from '../../lib/artifact-catalog.mjs';
import { projectRegisteredArtifact } from '../../lib/artifact-catalog.mjs';
import * as catalogContext from '../../lib/catalog-context.mjs';
import { parseFrontmatter } from '../../lib/frontmatter.mjs';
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
import { requirementsDocument } from '../helpers/requirements-v38.mjs';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const skillPath = path.join(packageRoot, 'skills/designing-ai-tests/SKILL.md');
const referencePath = path.join(
  packageRoot,
  'skills/designing-ai-tests/references/test-spec-contract.md',
);

const LOCAL_RECORD_PREFIXES = ['SRC', 'FIX', 'SCH', 'FLT', 'TCS', 'STP', 'DEC', 'UNK'];
const ID_PREFIXES = ['TEST', ...LOCAL_RECORD_PREFIXES];
const ID_FIELD_PREFIXES = {
  'Root.test_spec_id': 'TEST',
  'Evidence source.source_id': 'SRC',
  'Fixture.fixture_id': 'FIX',
  'Schedule fixture.schedule_id': 'SCH',
  'Fault injection.fault_id': 'FLT',
  'Test case.case_id': 'TCS',
  'Step.step_id': 'STP',
  'Decision node.decision_id': 'DEC',
  'Blocking unknown.unknown_id': 'UNK',
  'Command.executable_source_id': 'SRC',
  'Fixture.source_refs': 'SRC',
  'Schedule fixture.source_refs': 'SRC',
  'Fault injection.source_refs': 'SRC',
  'Test case.source_refs': 'SRC',
  'Blocking unknown.source_refs': 'SRC',
  'Test case.fixture_refs': 'FIX',
  'Test case.schedule_fixture_refs': 'SCH',
  'Test case.fault_injection_refs': 'FLT',
  'Coverage entry.case_ids': 'TCS',
  'Blocking unknown.affected_case_ids': 'TCS',
  'ID ledger.retired_ids': LOCAL_RECORD_PREFIXES,
};
const EVIDENCE_LOCATOR_KINDS = ['record', 'field', 'approval'];
const FIXTURE_KINDS = ['data', 'service', 'identity', 'clock'];
const EVIDENCE_SOURCE_KINDS = [
  'project-profile',
  'requirements',
  'architecture',
  'high-level-design',
  'detailed-design',
];
const RESOLUTION_MATRIX = freezeDeep({
  'Target.upstream_ref': {
    REQ: ['requirements'],
    BEH: ['detailed-design'],
    FBR: ['high-level-design'],
    ERR: ['detailed-design'],
    CON: ['detailed-design'],
    SEC: ['detailed-design'],
    MIG: ['detailed-design'],
    TXN: ['detailed-design'],
  },
  'Oracle.basis_ref': {
    REQ: ['requirements'],
    IFC: ['architecture'],
    QLT: ['architecture'],
    FBR: ['high-level-design'],
  },
  'Test case.requirement_refs': { REQ: ['requirements'] },
  'Test case.behavior_refs': { BEH: ['detailed-design'] },
  'Test case.failure_branch_refs': {
    FBR: ['high-level-design'],
    ERR: ['detailed-design'],
  },
  'Test case.concurrency_rule_refs': { CON: ['detailed-design'] },
  'Test case.security_boundary_refs': { SEC: ['detailed-design'] },
  'Test case.migration_rule_refs': { MIG: ['detailed-design'] },
  'Test case.rollback_rule_refs': {
    MIG: ['detailed-design'],
    TXN: ['detailed-design'],
  },
  'Blocking unknown.requirement_refs': { REQ: ['requirements'] },
  'Blocking unknown.resolution_owner': { ACT: ['architecture'] },
});
const INHERITANCE_MATRIX = {
  Target: 'Test case',
  Command: 'Test case',
  Configuration: 'Test case',
  Step: 'Test case',
  Action: 'Test case',
  Oracle: 'Test case',
  Determinism: 'Test case',
  Evidence: 'Test case',
};
const COVERAGE_RELATION = {
  operator: 'iff',
  domains: {
    requirements: 'requirement_refs',
    behaviors: 'behavior_refs',
    failure_branches: 'failure_branch_refs',
    concurrency_rules: 'concurrency_rule_refs',
    security_boundaries: 'security_boundary_refs',
    migration_rules: 'migration_rule_refs',
    rollback_rules: 'rollback_rule_refs',
  },
};
const COVERAGE_PAIR_POLICY = {
  requirements: [{ artifact_type: 'requirements', semantic_kind: 'requirement' }],
  behaviors: [{ artifact_type: 'detailed-design', semantic_kind: 'behavior' }],
  failure_branches: [
    { artifact_type: 'high-level-design', semantic_kind: 'failure-branch' },
    { artifact_type: 'detailed-design', semantic_kind: 'error-mapping' },
  ],
  concurrency_rules: [
    { artifact_type: 'detailed-design', semantic_kind: 'concurrency-rule' },
  ],
  security_boundaries: [
    { artifact_type: 'detailed-design', semantic_kind: 'security-boundary' },
  ],
  migration_rules: [
    { artifact_type: 'detailed-design', semantic_kind: 'migration-rule' },
  ],
  rollback_rules: [
    { artifact_type: 'detailed-design', semantic_kind: 'migration-rule' },
    { artifact_type: 'detailed-design', semantic_kind: 'transaction-rule' },
  ],
};
const OBSERVATION_POINTS = new Set([
  'public-interface',
  'persisted-output',
  'emitted-event',
  'externally-visible-state',
]);
const UNICODE_SEPARATOR_CONFUSABLES = /[\u2044\u2215\u2216\u29f5\u29f8\ufe68\uff0f\uff3c]/u;
const UNICODE_SEPARATOR_CONFUSABLE_CASES = [
  ['U+2044', '\u2044'],
  ['U+2215', '\u2215'],
  ['U+2216', '\u2216'],
  ['U+29F5', '\u29f5'],
  ['U+29F8', '\u29f8'],
  ['U+FE68', '\ufe68'],
  ['U+FF0F', '\uff0f'],
  ['U+FF3C', '\uff3c'],
];
const ARTIFACT_ID_PATTERNS = {
  'project-profile': /^PROF-[A-Z]{3}-[0-9]{3}$/,
  requirements: /^REQ-[A-Z]{3}-[0-9]{3}$/,
  architecture: /^ARCH-[A-Z]{3}-[0-9]{3}$/,
  'high-level-design': /^HLD-[A-Z]{3}-[0-9]{3}$/,
  'detailed-design': /^DLD-[A-Z]{3}-[0-9]{3}$/,
};
const TEST_SPEC_ID_PATTERN = /^TEST-[A-Z]{3}-[0-9]{3}$/;
const LOCAL_ID_PATTERNS = {
  SRC: /^SRC-[0-9]{6}$/,
  FIX: /^FIX-[0-9]{6}$/,
  SCH: /^SCH-[0-9]{6}$/,
  FLT: /^FLT-[0-9]{6}$/,
  TCS: /^TCS-[0-9]{6}$/,
  STP: /^STP-[0-9]{6}$/,
  DEC: /^DEC-[0-9]{6}$/,
  UNK: /^UNK-[0-9]{6}$/,
};
const LOCAL_RECORD_ID_PATTERN = /^(?:SRC|FIX|SCH|FLT|TCS|STP|DEC|UNK)-[0-9]{6}$/;
const UPSTREAM_RECORD_ID_PATTERN = /^(?:ACT|BEH|FBR|ERR|CON|SEC|MIG|TXN|IFC|QLT)-[0-9]{6}$/;
const SHAPES = {
  Root: ['schema_version', 'artifact_type', 'test_spec_id', 'upstream_artifacts', 'id_ledger', 'evidence_sources', 'fixtures', 'schedule_fixtures', 'fault_injections', 'cases', 'coverage', 'decisions', 'blocking_unknowns'],
  'Upstream artifact': ['artifact_id', 'artifact_type', 'status', 'content_hash'],
  'ID ledger': ['high_water_marks', 'retired_ids'],
  'High-water marks': ID_PREFIXES,
  'Evidence source': ['source_id', 'kind', 'artifact_id', 'locator', 'content_hash'],
  'Evidence locator': ['kind', 'value'],
  Fixture: ['fixture_id', 'name', 'kind', 'locator', 'integrity_hash', 'source_refs'],
  'Schedule fixture': ['schedule_id', 'name', 'participants', 'interleaving', 'barriers', 'source_refs'],
  'Fault injection': ['fault_id', 'injection_point', 'trigger', 'failure_mode', 'reset', 'source_refs'],
  'Test case': ['case_id', 'name', 'target', 'level', 'command', 'red_observation', 'configuration', 'setup', 'action', 'oracle', 'teardown', 'fixture_refs', 'schedule_fixture_refs', 'fault_injection_refs', 'behavior_refs', 'failure_branch_refs', 'concurrency_rule_refs', 'security_boundary_refs', 'migration_rule_refs', 'rollback_rule_refs', 'determinism', 'evidence', 'source_refs', 'requirement_refs'],
  Target: ['kind', 'upstream_ref', 'public_locator'],
  Command: ['executable', 'executable_source_id', 'arguments', 'working_directory'],
  'RED observation': ['expected_exit_code', 'assertion_id', 'operator', 'expected_value', 'observed_value'],
  Configuration: ['files', 'environment', 'options'],
  Step: ['step_id', 'sequence', 'operation', 'inputs'],
  Action: ['operation', 'inputs'],
  Oracle: ['observation', 'observation_point', 'comparator', 'expected', 'basis_ref'],
  Determinism: ['clock', 'randomness', 'scheduling', 'external_io', 'repeat_policy'],
  Evidence: ['captures', 'redactions', 'retention'],
  Coverage: Object.keys(COVERAGE_RELATION.domains),
  'Coverage entry': ['upstream_ref', 'case_ids'],
  'Qualified record reference': ['artifact_id', 'record_id'],
  'Decision node': ['decision_id', 'question', 'options', 'chosen', 'rationale', 'provenance', 'fact_refs'],
  'Decision option': ['label', 'rejected_reason'],
  'Blocking unknown': ['unknown_id', 'question', 'evidence_needed', 'affected_case_ids', 'resolution_owner', 'source_refs', 'requirement_refs'],
};

const hash = (digit) => `sha256:${digit.repeat(64)}`;
const sha256 = (bytes) => `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
const FIXTURE_SNAPSHOT_BYTES = Buffer.from('{"queue":[]}\n', 'utf8');
const FIXTURE_SNAPSHOT_HASH = sha256(FIXTURE_SNAPSHOT_BYTES);
const ISSUED_FIXTURE_BYTE_AUTHORITIES = new WeakSet();
const FIXTURE_BYTES_BY_AUTHORITY = new WeakMap();

function issueFixtureByteAuthority(entries) {
  const bytesByLocator = new Map();
  for (const [locator, bytes] of entries) {
    assertString(locator, 'Fixture byte authority locator');
    assert.ok(bytes instanceof Uint8Array, 'Fixture byte authority must receive bytes');
    assert.ok(!bytesByLocator.has(locator), 'Fixture byte authority locators must be unique');
    bytesByLocator.set(locator, new Uint8Array(bytes));
  }
  assert.ok(bytesByLocator.size > 0, 'Fixture byte authority must be nonempty');
  const authority = freezeDeep({
    authority_version: 'ai-sdlc/fixture-byte-authority/1',
    status: 'ready',
    reason_code: null,
    locators: [...bytesByLocator.keys()],
  });
  FIXTURE_BYTES_BY_AUTHORITY.set(authority, bytesByLocator);
  ISSUED_FIXTURE_BYTE_AUTHORITIES.add(authority);
  return authority;
}

function resolveFixtureSnapshot(authority, locator) {
  assert.ok(
    ISSUED_FIXTURE_BYTE_AUTHORITIES.has(authority),
    'fixture bytes require an independently issued fixture-byte authority',
  );
  assertExactKeys(
    authority,
    ['authority_version', 'status', 'reason_code', 'locators'],
    'Fixture byte authority',
  );
  assert.equal(authority.authority_version, 'ai-sdlc/fixture-byte-authority/1');
  assert.equal(authority.status, 'ready');
  assert.equal(authority.reason_code, null);
  assertStringArray(authority.locators, 'Fixture byte authority.locators', { nonempty: true });
  const bytes = FIXTURE_BYTES_BY_AUTHORITY.get(authority).get(locator);
  assert.notEqual(
    bytes,
    undefined,
    `Fixture locator is absent from external snapshot registry: ${locator}`,
  );
  return new Uint8Array(bytes);
}

const READY_FIXTURE_BYTE_AUTHORITY = issueFixtureByteAuthority([
  ['tests/fixtures/queue.json', FIXTURE_SNAPSHOT_BYTES],
]);
const qualified = (artifactId, recordId) => ({
  artifact_id: artifactId,
  record_id: recordId,
});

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

function prefixOf(id) {
  return id.slice(0, id.indexOf('-'));
}

function isPlainObject(value) {
  return value !== null
    && typeof value === 'object'
    && !Array.isArray(value)
    && Object.getPrototypeOf(value) === Object.prototype;
}

function assertExactKeys(value, shape, label) {
  assert.ok(isPlainObject(value), `${label} must be a plain object`);
  assert.deepEqual(
    Object.keys(value).sort(),
    [...shape].sort(),
    `${label} exact keys`,
  );
}

function assertString(value, label) {
  assert.equal(typeof value, 'string', `${label} must be a string`);
  assert.notEqual(value.trim(), '', `${label} must be nonempty`);
}

function assertDenseArray(value, label) {
  assert.ok(Array.isArray(value), `${label} must be an array`);
  for (let index = 0; index < value.length; index += 1) {
    assert.ok(Object.hasOwn(value, index), `${label} must be dense`);
  }
}

function assertStringArray(value, label) {
  assertDenseArray(value, label);
  for (const item of value) assertString(item, `${label} item`);
  assert.equal(new Set(value).size, value.length, `${label} must be unique`);
}

function assertLocalId(value, prefix, label) {
  assertString(value, label);
  assert.match(value, LOCAL_ID_PATTERNS[prefix], `${label} must use ${prefix}`);
}

function assertLocalIdArray(value, prefix, label) {
  assertStringArray(value, label);
  for (const id of value) assertLocalId(id, prefix, `${label} item`);
}

function assertNormalizedRepoRelativePosix(value, label) {
  assertString(value, label);
  assert.ok(!path.posix.isAbsolute(value), `${label} must be repository-relative`);
  assert.ok(!/^[A-Za-z]:/.test(value), `${label} must be repository-relative`);
  assert.ok(
    value.split('/').every((part) => !part.includes(':')),
    `${label} must not contain a colon-bearing segment`,
  );
  assert.ok(!value.includes('\\'), `${label} must use POSIX separators`);
  assert.ok(
    !UNICODE_SEPARATOR_CONFUSABLES.test(value),
    `${label} must not contain a Unicode separator confusable`,
  );
  assert.ok(!value.includes('\0'), `${label} must not contain NUL`);
  assert.equal(value.normalize('NFC'), value, `${label} must be NFC-normalized`);
  assert.notEqual(value, '.', `${label} must not be dot`);
  assert.equal(path.posix.normalize(value), value, `${label} must be normalized`);
  assert.ok(
    value.split('/').every((part) => part !== '' && part !== '.' && part !== '..'),
    `${label} must stay inside the repository`,
  );
}

function assertNormalizedWorkingDirectory(value) {
  assertNormalizedRepoRelativePosix(value, 'Command.working_directory');
}

function refKey(reference) {
  return `${reference.artifact_id}\u0000${reference.record_id}`;
}

function assertQualified(reference, label) {
  assertExactKeys(reference, SHAPES['Qualified record reference'], label);
  assertString(reference.artifact_id, `${label}.artifact_id`);
  assertString(reference.record_id, `${label}.record_id`);
}

function assertQualifiedArray(value, label) {
  assertDenseArray(value, label);
  for (const reference of value) assertQualified(reference, `${label} item`);
  assert.equal(
    new Set(value.map(refKey)).size,
    value.length,
    `${label} must contain unique qualified references`,
  );
}

function checkClosedShapesAndTypes(document) {
  assertExactKeys(document, SHAPES.Root, 'Root');
  assert.equal(document.schema_version, '1.0', 'schema_version must equal 1.0');
  assert.equal(document.artifact_type, 'test-spec', 'artifact_type must equal test-spec');
  assert.match(document.test_spec_id, TEST_SPEC_ID_PATTERN, `invalid Test Spec ID: ${document.test_spec_id}`);

  assertDenseArray(document.upstream_artifacts, 'upstream_artifacts');
  assert.ok(document.upstream_artifacts.length > 0, 'upstream_artifacts must contain 1..n records');
  for (const record of document.upstream_artifacts) {
    assertExactKeys(record, SHAPES['Upstream artifact'], 'Upstream artifact');
    for (const key of SHAPES['Upstream artifact']) {
      assertString(record[key], `Upstream artifact.${key}`);
    }
  }

  assertExactKeys(document.id_ledger, SHAPES['ID ledger'], 'ID ledger');
  assertExactKeys(document.id_ledger.high_water_marks, SHAPES['High-water marks'], 'High-water marks');
  for (const value of Object.values(document.id_ledger.high_water_marks)) {
    assert.ok(Number.isSafeInteger(value) && value >= 0, 'high-water must be a nonnegative integer');
  }
  assertStringArray(document.id_ledger.retired_ids, 'retired_ids');

  assertDenseArray(document.evidence_sources, 'evidence_sources');
  assert.ok(document.evidence_sources.length > 0, 'evidence_sources must contain 1..n records');
  for (const record of document.evidence_sources) {
    assertExactKeys(record, SHAPES['Evidence source'], 'Evidence source');
    for (const key of ['source_id', 'kind', 'artifact_id', 'content_hash']) {
      assertString(record[key], `Evidence source.${key}`);
    }
    assertExactKeys(record.locator, SHAPES['Evidence locator'], 'Evidence locator');
    assertString(record.locator.kind, 'Evidence locator.kind');
    assertString(record.locator.value, 'Evidence locator.value');
  }

  assertDenseArray(document.fixtures, 'fixtures');
  for (const record of document.fixtures) {
    assertExactKeys(record, SHAPES.Fixture, 'Fixture');
    for (const key of ['fixture_id', 'name', 'kind', 'locator', 'integrity_hash']) {
      assertString(record[key], `Fixture.${key}`);
    }
    assert.ok(FIXTURE_KINDS.includes(record.kind), `invalid Fixture kind: ${record.kind}`);
    assertNormalizedRepoRelativePosix(record.locator, 'Fixture.locator');
    assert.match(record.integrity_hash, /^sha256:[a-f0-9]{64}$/, 'Fixture.integrity_hash must be exact sha256');
    assertStringArray(record.source_refs, 'Fixture.source_refs');
  }

  assertDenseArray(document.schedule_fixtures, 'schedule_fixtures');
  for (const record of document.schedule_fixtures) {
    assertExactKeys(record, SHAPES['Schedule fixture'], 'Schedule fixture');
    for (const key of ['schedule_id', 'name']) {
      assertString(record[key], `Schedule fixture.${key}`);
    }
    for (const key of ['participants', 'interleaving', 'barriers', 'source_refs']) {
      assertStringArray(record[key], `Schedule fixture.${key}`);
    }
    assert.ok(record.participants.length > 0, 'Schedule fixture.participants must be nonempty');
    assert.ok(record.interleaving.length > 0, 'Schedule fixture.interleaving must be nonempty');
  }

  assertDenseArray(document.fault_injections, 'fault_injections');
  for (const record of document.fault_injections) {
    assertExactKeys(record, SHAPES['Fault injection'], 'Fault injection');
    for (const key of ['fault_id', 'injection_point', 'trigger', 'failure_mode', 'reset']) {
      assertString(record[key], `Fault injection.${key}`);
    }
    assertStringArray(record.source_refs, 'Fault injection.source_refs');
  }

  assertDenseArray(document.cases, 'cases');
  assert.ok(document.cases.length > 0, 'cases must contain 1..n records');
  for (const record of document.cases) {
    assertExactKeys(record, SHAPES['Test case'], 'Test case');
    for (const key of ['case_id', 'name', 'level']) assertString(record[key], `Test case.${key}`);
    assertExactKeys(record.target, SHAPES.Target, 'Target');
    assertString(record.target.kind, 'Target.kind');
    assertQualified(record.target.upstream_ref, 'Target.upstream_ref');
    assertString(record.target.public_locator, 'Target.public_locator');
    assertExactKeys(record.command, SHAPES.Command, 'Command');
    assertString(record.command.executable, 'Command.executable');
    assert.ok(path.posix.isAbsolute(record.command.executable), 'Command.executable must be absolute');
    assertLocalId(record.command.executable_source_id, 'SRC', 'Command.executable_source_id');
    assertStringArray(record.command.arguments, 'Command.arguments');
    assertNormalizedWorkingDirectory(record.command.working_directory);
    assertExactKeys(record.red_observation, SHAPES['RED observation'], 'RED observation');
    assert.ok(
      Number.isSafeInteger(record.red_observation.expected_exit_code)
      && record.red_observation.expected_exit_code !== 0,
      'RED observation expected_exit_code must be a nonzero safe integer',
    );
    assert.equal(
      record.red_observation.operator,
      'strict-not-equal',
      'RED observation operator must be strict-not-equal',
    );
    assert.notDeepEqual(
      record.red_observation.expected_value,
      record.red_observation.observed_value,
      'RED observation expected and observed values must disagree',
    );
    assertExactKeys(record.configuration, SHAPES.Configuration, 'Configuration');
    for (const key of SHAPES.Configuration) assertStringArray(record.configuration[key], `Configuration.${key}`);
    for (const [field, steps] of [['setup', record.setup], ['teardown', record.teardown]]) {
      assertDenseArray(steps, field);
      let priorSequence = 0;
      const sequences = new Set();
      for (const step of steps) {
        assertExactKeys(step, SHAPES.Step, 'Step');
        assertLocalId(step.step_id, 'STP', 'Step.step_id');
        assert.ok(Number.isSafeInteger(step.sequence) && step.sequence > 0, 'Step.sequence must be positive');
        assert.ok(step.sequence > priorSequence, `${field} Step.sequence must be strictly increasing`);
        assert.ok(!sequences.has(step.sequence), `${field} Step.sequence must be unique`);
        sequences.add(step.sequence);
        priorSequence = step.sequence;
        assertString(step.operation, 'Step.operation');
        assertStringArray(step.inputs, 'Step.inputs');
      }
    }
    assertExactKeys(record.action, SHAPES.Action, 'Action');
    assertString(record.action.operation, 'Action.operation');
    assertStringArray(record.action.inputs, 'Action.inputs');
    assertExactKeys(record.oracle, SHAPES.Oracle, 'Oracle');
    for (const key of ['observation', 'observation_point', 'comparator', 'expected']) {
      assertString(record.oracle[key], `Oracle.${key}`);
    }
    assertQualified(record.oracle.basis_ref, 'Oracle.basis_ref');
    assertStringArray(record.fixture_refs, 'Test case.fixture_refs');
    assertStringArray(record.schedule_fixture_refs, 'Test case.schedule_fixture_refs');
    assertStringArray(record.fault_injection_refs, 'Test case.fault_injection_refs');
    for (const field of Object.values(COVERAGE_RELATION.domains)) {
      assertQualifiedArray(record[field], `Test case.${field}`);
    }
    assert.ok(
      record.requirement_refs.length > 0,
      'requirement_refs must contain 1..n references',
    );
    assertExactKeys(record.determinism, SHAPES.Determinism, 'Determinism');
    for (const key of SHAPES.Determinism) assertString(record.determinism[key], `Determinism.${key}`);
    assertExactKeys(record.evidence, SHAPES.Evidence, 'Evidence');
    assertStringArray(record.evidence.captures, 'Evidence.captures');
    assertStringArray(record.evidence.redactions, 'Evidence.redactions');
    assertString(record.evidence.retention, 'Evidence.retention');
    assertStringArray(record.source_refs, 'Test case.source_refs');
  }

  assertExactKeys(document.coverage, SHAPES.Coverage, 'Coverage');
  for (const domain of SHAPES.Coverage) {
    assertDenseArray(document.coverage[domain], `Coverage.${domain}`);
    for (const entry of document.coverage[domain]) {
      assertExactKeys(entry, SHAPES['Coverage entry'], 'Coverage entry');
      assertQualified(entry.upstream_ref, 'Coverage entry.upstream_ref');
      assertStringArray(entry.case_ids, 'Coverage entry.case_ids');
      assert.ok(
        entry.case_ids.length > 0,
        `Coverage entry.case_ids must contain 1..n IDs; missing ${domain} coverage`,
      );
    }
  }

  assertDenseArray(document.blocking_unknowns, 'blocking_unknowns');
  for (const record of document.blocking_unknowns) {
    assertExactKeys(record, SHAPES['Blocking unknown'], 'Blocking unknown');
    for (const key of ['unknown_id', 'question', 'evidence_needed']) {
      assertString(record[key], `Blocking unknown.${key}`);
    }
    assertStringArray(record.affected_case_ids, 'Blocking unknown.affected_case_ids');
    assertQualified(record.resolution_owner, 'Blocking unknown.resolution_owner');
    assertStringArray(record.source_refs, 'Blocking unknown.source_refs');
    assertQualifiedArray(record.requirement_refs, 'Blocking unknown.requirement_refs');
    assert.ok(
      record.requirement_refs.length > 0,
      'requirement_refs must contain 1..n references',
    );
  }
}

const temporaryRoots = [];
const ISSUED_PUBLIC_CONTEXTS = new WeakSet();
const ISSUED_EXECUTABLE_AUTHORITIES = new WeakSet();

after(async () => {
  await Promise.all(temporaryRoots.map((root) => rm(root, {
    recursive: true,
    force: true,
  })));
});

function freezeDeep(value, seen = new Set()) {
  if (value === null || typeof value !== 'object' || seen.has(value)) return value;
  seen.add(value);
  for (const key of Reflect.ownKeys(value)) freezeDeep(value[key], seen);
  return Object.freeze(value);
}

function issueExecutableAuthority(entries) {
  assert.ok(Array.isArray(entries) && entries.length > 0);
  const sourceIds = new Set();
  const closedEntries = entries.map(({ source_id: sourceId, executable }) => {
    assertLocalId(sourceId, 'SRC', 'Executable authority source_id');
    assertString(executable, 'Executable authority executable');
    assert.ok(path.posix.isAbsolute(executable), 'Executable authority executable must be absolute');
    assert.ok(!sourceIds.has(sourceId), 'Executable authority source_id must be unique');
    sourceIds.add(sourceId);
    return { source_id: sourceId, executable };
  });
  const authority = freezeDeep({
    authority_version: 'ai-sdlc/executable-authority/1',
    status: 'ready',
    reason_code: null,
    entries: closedEntries,
  });
  ISSUED_EXECUTABLE_AUTHORITIES.add(authority);
  return authority;
}

const READY_EXECUTABLE_AUTHORITY = issueExecutableAuthority([
  { source_id: 'SRC-000001', executable: '/usr/local/bin/node' },
]);

async function installFixture(root, artifactType, artifactId, relations, machine) {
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

function addCoverageRecordToMachine(machine, recordId, semanticKind) {
  if (semanticKind === 'failure-branch') {
    const records = machine.sequences[0].failure_branches;
    records.push({ ...structuredClone(records[0]), failure_branch_id: recordId });
    return;
  }
  const [container, identity] = {
    behavior: ['behaviors', 'behavior_id'],
    'error-mapping': ['error_mappings', 'error_id'],
    'concurrency-rule': ['concurrency_policies', 'concurrency_id'],
    'security-boundary': ['security_changes', 'security_id'],
    'migration-rule': ['migrations', 'migration_id'],
    'transaction-rule': ['transactions', 'transaction_id'],
  }[semanticKind] ?? [];
  assert.notEqual(container, undefined, `unsupported semantic kind: ${semanticKind}`);
  const records = machine[container];
  records.push({ ...structuredClone(records[0]), [identity]: recordId });
}

async function stableTestAuthority({ addition, unicodeProfile = false } = {}) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ai-sdlc-test-context-'));
  temporaryRoots.push(root);
  await initProject(root, 'catalog-project');
  const fixtures = new Map();

  const profile = machineFixture('project-profile');
  if (unicodeProfile) {
    profile.root = { value: 'é😀', state: 'observed', source: 'fixture' };
  }
  fixtures.set('PROF-SYS-001', await installFixture(
    root, 'project-profile', 'PROF-SYS-001', {}, profile,
  ));

  const requirements = requirementsDocument({
    includeQuality: true,
    includeUncertainty: true,
    requirementId: 'REQ-SYS-001',
  });
  fixtures.set('REQ-SYS-001', await installFixture(
    root,
    'requirements',
    'REQ-SYS-001',
    { depends_on: ['PROF-SYS-001'] },
    requirements,
  ));
  let manifest = await loadManifest(root);
  approveArtifact(
    manifest,
    'REQ-SYS-001',
    'semantic-fixture-reviewer',
    'approved exact full Markdown bytes',
  );
  await saveManifest(root, manifest);

  const architecture = machineFixture('architecture');
  architecture.architecture_id = 'ARCH-SYS-001';
  fixtures.set('ARCH-SYS-001', await installFixture(
    root,
    'architecture',
    'ARCH-SYS-001',
    {
      depends_on: ['PROF-SYS-001', 'REQ-SYS-001'],
      satisfies: ['REQ-SYS-001'],
    },
    architecture,
  ));
  manifest = await loadManifest(root);
  approveArtifact(
    manifest,
    'ARCH-SYS-001',
    'semantic-fixture-reviewer',
    'approved exact full Markdown bytes',
  );
  await saveManifest(root, manifest);

  const highLevelDesign = machineFixture('high-level-design');
  highLevelDesign.high_level_design_id = 'HLD-SYS-001';
  if (addition?.artifactId === 'HLD-SYS-001') {
    addCoverageRecordToMachine(highLevelDesign, addition.recordId, addition.kind);
  }
  fixtures.set('HLD-SYS-001', await installFixture(
    root,
    'high-level-design',
    'HLD-SYS-001',
    {
      depends_on: ['PROF-SYS-001', 'REQ-SYS-001', 'ARCH-SYS-001'],
      satisfies: ['REQ-SYS-001'],
    },
    highLevelDesign,
  ));

  const auxiliaryDesign = machineFixture('detailed-design');
  auxiliaryDesign.detailed_design_id = 'DLD-AUX-001';
  auxiliaryDesign.behaviors[0].algorithm = ['write an auxiliary audit projection'];
  for (const container of [
    'error_mappings',
    'transactions',
    'security_changes',
    'migrations',
    'concurrency_policies',
  ]) auxiliaryDesign[container] = [];
  fixtures.set('DLD-AUX-001', await installFixture(
    root,
    'detailed-design',
    'DLD-AUX-001',
    {
      depends_on: ['PROF-SYS-001', 'REQ-SYS-001', 'ARCH-SYS-001', 'HLD-SYS-001'],
      satisfies: ['REQ-SYS-001'],
    },
    auxiliaryDesign,
  ));

  const detailedDesign = machineFixture('detailed-design');
  detailedDesign.behaviors[0].algorithm = [
    'read private attempt counter and branch through retry loop',
  ];
  if (addition?.artifactId === 'DLD-SYS-001') {
    addCoverageRecordToMachine(detailedDesign, addition.recordId, addition.kind);
  }
  fixtures.set('DLD-SYS-001', await installFixture(
    root,
    'detailed-design',
    'DLD-SYS-001',
    {
      depends_on: ['PROF-SYS-001', 'REQ-SYS-001', 'ARCH-SYS-001', 'HLD-SYS-001'],
      satisfies: ['REQ-SYS-001'],
    },
    detailedDesign,
  ));

  const authoringContext = await catalogContext.createStableAuthoringContext({
    root,
    expectedSkill: 'designing-ai-tests',
  });
  ISSUED_PUBLIC_CONTEXTS.add(authoringContext);
  return { root, authoringContext, fixtures };
}

const baseAuthority = await stableTestAuthority();

function context({
  authoringContext = baseAuthority.authoringContext,
  runtimeExecutableAuthority = READY_EXECUTABLE_AUTHORITY,
  fixtureByteAuthority = READY_FIXTURE_BYTE_AUTHORITY,
} = {}) {
  return {
    authoringContext,
    runtimeExecutableAuthority,
    fixtureByteAuthority,
  };
}

function bindDocumentHash(document, authoringContext, artifactId) {
  const currentHash = authoringContext.ordered_projections
    .find((row) => row.artifact_id === artifactId).artifact_content_hash;
  document.upstream_artifacts
    .find(({ artifact_id }) => artifact_id === artifactId)
    .content_hash = currentHash;
  document.evidence_sources
    .filter(({ artifact_id }) => artifact_id === artifactId)
    .forEach((source) => { source.content_hash = currentHash; });
}

function localRecords(document) {
  return [
    { id: document.test_spec_id, record: document },
    ...document.evidence_sources.map((record) => ({ id: record.source_id, record })),
    ...document.fixtures.map((record) => ({ id: record.fixture_id, record })),
    ...document.schedule_fixtures.map((record) => ({ id: record.schedule_id, record })),
    ...document.fault_injections.map((record) => ({ id: record.fault_id, record })),
    ...document.cases.map((record) => ({ id: record.case_id, record })),
    ...document.cases.flatMap((record) => [
      ...record.setup.map((step) => ({ id: step.step_id, record: step })),
      ...record.teardown.map((step) => ({ id: step.step_id, record: step })),
    ]),
    ...document.blocking_unknowns.map((record) => ({ id: record.unknown_id, record })),
  ];
}

function checkLocalIdBindings(document) {
  for (const record of document.evidence_sources) assertLocalId(record.source_id, 'SRC', 'Evidence source.source_id');
  for (const record of document.fixtures) assertLocalId(record.fixture_id, 'FIX', 'Fixture.fixture_id');
  for (const record of document.schedule_fixtures) assertLocalId(record.schedule_id, 'SCH', 'Schedule fixture.schedule_id');
  for (const record of document.fault_injections) assertLocalId(record.fault_id, 'FLT', 'Fault injection.fault_id');
  for (const record of document.cases) {
    assertLocalId(record.case_id, 'TCS', 'Test case.case_id');
    assert.equal(
      record.red_observation.assertion_id,
      `${document.test_spec_id}#${record.case_id}::red`,
      'RED observation assertion identity must bind the Test Spec and Test case',
    );
    assertLocalId(record.command.executable_source_id, 'SRC', 'Command.executable_source_id');
    assertLocalIdArray(record.source_refs, 'SRC', 'Test case.source_refs');
    assertLocalIdArray(record.fixture_refs, 'FIX', 'Test case.fixture_refs');
    assertLocalIdArray(record.schedule_fixture_refs, 'SCH', 'Test case.schedule_fixture_refs');
    assertLocalIdArray(record.fault_injection_refs, 'FLT', 'Test case.fault_injection_refs');
    for (const step of [...record.setup, ...record.teardown]) {
      assertLocalId(step.step_id, 'STP', 'Step.step_id');
    }
  }
  for (const record of document.fixtures) assertLocalIdArray(record.source_refs, 'SRC', 'Fixture.source_refs');
  for (const record of document.schedule_fixtures) assertLocalIdArray(record.source_refs, 'SRC', 'Schedule fixture.source_refs');
  for (const record of document.fault_injections) assertLocalIdArray(record.source_refs, 'SRC', 'Fault injection.source_refs');
  for (const record of document.blocking_unknowns) {
    assertLocalId(record.unknown_id, 'UNK', 'Blocking unknown.unknown_id');
    assertLocalIdArray(record.affected_case_ids, 'TCS', 'Blocking unknown.affected_case_ids');
    assertLocalIdArray(record.source_refs, 'SRC', 'Blocking unknown.source_refs');
  }
  for (const domain of Object.values(document.coverage)) {
    for (const entry of domain) assertLocalIdArray(entry.case_ids, 'TCS', 'Coverage entry.case_ids');
  }
}

function authoritativeProjectionRows(model) {
  const stableContext = model.authoringContext;
  assert.ok(
    ISSUED_PUBLIC_CONTEXTS.has(stableContext),
    'authoringContext must be the exact object returned by public createStableAuthoringContext',
  );
  assert.equal(
    stableContext?.context_version,
    'ai-sdlc/authoring-context/1',
    'public stable authoring context is required',
  );
  assert.equal(
    stableContext.expected_skill,
    'designing-ai-tests',
    'stable authoring context targets the wrong skill',
  );
  assert.deepEqual(
    stableContext.ordered_projections.map(({ artifact_id }) => artifact_id),
    stableContext.ordered_artifact_ids,
    'ordered projections must match ordered artifact IDs',
  );
  const rows = new Map();
  for (const row of stableContext.ordered_projections) {
    assert.equal(row.artifact_id, row.projection.artifact_id);
    assert.equal(row.artifact_type, row.projection.artifact_type);
    assert.equal(row.artifact_content_hash, row.projection.artifact_content_hash);
    rows.set(row.artifact_id, row);
  }
  return rows;
}

function deriveCoverageRefs(projectionsByArtifact, upstreamArtifacts) {
  const derived = Object.fromEntries(
    Object.keys(COVERAGE_RELATION.domains).map((domain) => [domain, []]),
  );
  for (const upstream of upstreamArtifacts) {
    const row = projectionsByArtifact.get(upstream.artifact_id);
    assert.notEqual(row, undefined, `missing selected Projection v1 row: ${upstream.artifact_id}`);
    for (const [recordId, record] of Object.entries(row.projection.records)) {
      for (const [domain, pairs] of Object.entries(COVERAGE_PAIR_POLICY)) {
        if (pairs.some((pair) => (
          pair.artifact_type === row.projection.artifact_type
          && pair.semantic_kind === record.kind
        ))) {
          derived[domain].push(qualified(upstream.artifact_id, recordId));
        }
      }
    }
  }
  return derived;
}

function resolveEvidenceLocator(evidenceSource, projectionsByArtifact) {
  const row = projectionsByArtifact.get(evidenceSource.artifact_id);
  assert.notEqual(row, undefined, 'Evidence source artifact projection is not attested');
  const { kind, value } = evidenceSource.locator;
  assert.ok(EVIDENCE_LOCATOR_KINDS.includes(kind), `invalid Evidence locator kind: ${kind}`);
  if (kind === 'approval') {
    assert.equal(value, evidenceSource.artifact_id, 'Approval locator names a different artifact');
    assert.ok(
      ['requirements', 'architecture'].includes(row.projection.artifact_type),
      'Approval locator requires an approval-gated artifact',
    );
    assert.equal(row.projection.effective_status, 'approved', 'Approval locator is not approved');
    return row.projection.artifact_content_hash;
  }
  const collection = kind === 'record'
    ? row.projection.records
    : row.projection.fields;
  assert.ok(
    Object.hasOwn(collection, value),
    `Evidence locator ${kind} does not resolve: ${value}`,
  );
  return collection[value];
}

function qualifiedReferenceValues(document) {
  return [
    ['Target.upstream_ref', document.cases.map((r) => r.target.upstream_ref)],
    ['Oracle.basis_ref', document.cases.map((r) => r.oracle.basis_ref)],
    ['Test case.requirement_refs', document.cases.flatMap((r) => r.requirement_refs)],
    ['Test case.behavior_refs', document.cases.flatMap((r) => r.behavior_refs)],
    ['Test case.failure_branch_refs', document.cases.flatMap((r) => r.failure_branch_refs)],
    ['Test case.concurrency_rule_refs', document.cases.flatMap((r) => r.concurrency_rule_refs)],
    ['Test case.security_boundary_refs', document.cases.flatMap((r) => r.security_boundary_refs)],
    ['Test case.migration_rule_refs', document.cases.flatMap((r) => r.migration_rule_refs)],
    ['Test case.rollback_rule_refs', document.cases.flatMap((r) => r.rollback_rule_refs)],
    ['Blocking unknown.requirement_refs', document.blocking_unknowns.flatMap((r) => r.requirement_refs)],
    ['Blocking unknown.resolution_owner', document.blocking_unknowns.map((r) => r.resolution_owner)],
  ];
}

function resolveQualified(reference, field, upstreamById, projectionsByArtifact) {
  const allowedByPrefix = RESOLUTION_MATRIX[field];
  assert.notEqual(allowedByPrefix, undefined, `missing resolution rule: ${field}`);
  const prefix = prefixOf(reference.record_id);
  const recordIdPattern = prefix === 'REQ'
    ? ARTIFACT_ID_PATTERNS.requirements
    : UPSTREAM_RECORD_ID_PATTERN;
  assert.match(
    reference.record_id,
    recordIdPattern,
    `invalid qualified record ID: ${reference.record_id}`,
  );
  if (prefix === 'REQ') {
    assert.equal(
      reference.record_id,
      reference.artifact_id,
      `Requirement record_id must equal artifact_id: ${reference.artifact_id}/${reference.record_id}`,
    );
  }
  assert.ok(Object.hasOwn(allowedByPrefix, prefix), `wrong-kind reference: ${field}`);
  const selectedUpstream = upstreamById.get(reference.artifact_id);
  assert.notEqual(
    selectedUpstream,
    undefined,
    `qualified reference artifact is not selected upstream: ${field}`,
  );
  assert.ok(
    allowedByPrefix[prefix].includes(selectedUpstream.artifact_type),
    `wrong artifact type for qualified reference: ${field}`,
  );
  const record = projectionsByArtifact.get(reference.artifact_id)
    ?.projection.records[reference.record_id];
  assert.notEqual(
    record,
    undefined,
    `wrong artifact or dangling record: ${field}`,
  );
  if (field === 'Blocking unknown.resolution_owner') {
    assert.equal(
      record.kind,
      'actor',
      'resolution_owner must resolve to an Architecture Actor',
    );
  }
  return record;
}

// This checks the documented model, not product artifacts or runtime schemas.
function checkInstructionExample(document, status, model) {
  checkClosedShapesAndTypes(document);
  checkLocalIdBindings(document);
  const records = localRecords(document);
  const activeIds = new Set(records.map(({ id }) => id));
  assert.equal(activeIds.size, records.length, 'duplicate active ID');
  assert.deepEqual(Object.keys(document.id_ledger.high_water_marks), ID_PREFIXES);

  const retired = new Set(document.id_ledger.retired_ids);
  assert.equal(retired.size, document.id_ledger.retired_ids.length, 'duplicate retired ID');
  for (const id of activeIds) {
    const prefix = prefixOf(id);
    if (prefix === 'TEST') {
      assert.match(id, TEST_SPEC_ID_PATTERN, `invalid Test Spec ID: ${id}`);
    } else {
      assert.match(id, LOCAL_RECORD_ID_PATTERN, `invalid local ID: ${id}`);
    }
    const suffix = Number(id.slice(id.lastIndexOf('-') + 1));
    assert.ok(ID_PREFIXES.includes(prefix), `unknown local prefix: ${prefix}`);
    assert.ok(suffix <= document.id_ledger.high_water_marks[prefix], `above high-water: ${id}`);
    assert.ok(!retired.has(id), `ID reuse: ${id}`);
  }
  for (const id of retired) {
    const retiredPrefix = prefixOf(id);
    assert.ok(
      LOCAL_RECORD_PREFIXES.includes(retiredPrefix),
      `retired_ids may contain only local record families: ${id}`,
    );
    assert.match(id, LOCAL_ID_PATTERNS[retiredPrefix], `invalid retired ID: ${id}`);
    const suffix = Number(id.slice(id.lastIndexOf('-') + 1));
    assert.ok(
      suffix <= document.id_ledger.high_water_marks[retiredPrefix],
      `retired ID suffix exceeds high-water: ${id}`,
    );
  }

  for (const upstream of document.upstream_artifacts) {
    const idPattern = ARTIFACT_ID_PATTERNS[upstream.artifact_type];
    assert.notEqual(idPattern, undefined, `unsupported upstream artifact type: ${upstream.artifact_type}`);
    assert.match(
      upstream.artifact_id,
      idPattern,
      `invalid ${upstream.artifact_type} artifact ID: ${upstream.artifact_id}`,
    );
  }
  const projectionsByArtifact = authoritativeProjectionRows(model);
  assert.deepEqual(
    document.upstream_artifacts.map((record) => record.artifact_id),
    model.authoringContext.ordered_artifact_ids,
    'upstream_artifacts must equal the independently selected ordered artifact set',
  );
  const upstreamById = new Map();
  for (const upstream of document.upstream_artifacts) {
    assert.ok(!upstreamById.has(upstream.artifact_id), 'duplicate upstream artifact');
    upstreamById.set(upstream.artifact_id, upstream);
    const row = projectionsByArtifact.get(upstream.artifact_id);
    assert.notEqual(row, undefined, `unregistered upstream: ${upstream.artifact_id}`);
    assert.equal(upstream.artifact_type, row.projection.artifact_type);
    assert.equal(upstream.status, row.projection.effective_status);
    assert.match(upstream.content_hash, /^sha256:[a-f0-9]{64}$/);
    assert.equal(
      upstream.content_hash,
      row.projection.artifact_content_hash,
      `upstream current hash mismatch: ${upstream.artifact_id}`,
    );
  }
  const derivedCoverageRefs = deriveCoverageRefs(
    projectionsByArtifact,
    document.upstream_artifacts,
  );

  for (const evidenceSource of document.evidence_sources) {
    const upstream = upstreamById.get(evidenceSource.artifact_id);
    assert.notEqual(upstream, undefined, 'Evidence source artifact is not an upstream');
    assert.ok(
      EVIDENCE_SOURCE_KINDS.includes(evidenceSource.kind),
      `invalid Evidence source kind: ${evidenceSource.kind}`,
    );
    assert.equal(
      evidenceSource.kind,
      upstream.artifact_type,
      'Evidence source kind must equal upstream artifact_type',
    );
    assert.match(evidenceSource.content_hash, /^sha256:[a-f0-9]{64}$/);
    assert.equal(
      evidenceSource.content_hash,
      upstream.content_hash,
      `Evidence source current hash mismatch: ${evidenceSource.source_id}`,
    );
    resolveEvidenceLocator(evidenceSource, projectionsByArtifact);
  }

  for (const fixture of document.fixtures) {
    const snapshotBytes = resolveFixtureSnapshot(
      model.fixtureByteAuthority,
      fixture.locator,
    );
    assert.equal(
      fixture.integrity_hash,
      sha256(snapshotBytes),
      `Fixture integrity_hash does not match snapshot bytes: ${fixture.fixture_id}`,
    );
  }

  for (const [field, values] of qualifiedReferenceValues(document)) {
    for (const value of values) {
      resolveQualified(value, field, upstreamById, projectionsByArtifact);
    }
  }

  const evidenceIds = new Set(document.evidence_sources.map((r) => r.source_id));
  const evidenceById = new Map(document.evidence_sources.map((r) => [r.source_id, r]));
  for (const record of [
    ...document.fixtures,
    ...document.schedule_fixtures,
    ...document.fault_injections,
    ...document.cases,
    ...document.blocking_unknowns,
  ]) {
    assert.ok(record.source_refs.length > 0, 'source_refs must be nonempty');
    assert.equal(new Set(record.source_refs).size, record.source_refs.length);
    for (const sourceRef of record.source_refs) {
      assert.ok(evidenceIds.has(sourceRef), `dangling source_ref: ${sourceRef}`);
    }
  }

  const validLevels = new Set([
    'unit', 'component', 'integration', 'contract', 'system', 'acceptance',
    'migration', 'security', 'concurrency', 'fault', 'failure', 'error',
  ]);
  const fixtureIds = new Set(document.fixtures.map((record) => record.fixture_id));
  const scheduleIds = new Set(document.schedule_fixtures.map((record) => record.schedule_id));
  const faultIds = new Set(document.fault_injections.map((record) => record.fault_id));
  const publicExecutableAuthority = model.authoringContext.authority_receipts.executable;
  assert.equal(
    publicExecutableAuthority?.authority_version,
    'ai-sdlc/executable-authority/1',
    'public executable authority receipt is missing',
  );
  assert.equal(
    publicExecutableAuthority.status,
    'blocked',
    'public context executable authority must preserve its unavailable boundary',
  );
  assert.equal(
    publicExecutableAuthority.reason_code,
    'EXECUTABLE_AUTHORITY_UNAVAILABLE',
  );
  assert.deepEqual(publicExecutableAuthority.entries, []);

  let executablesBySourceId;
  let executableAuthorityUnavailable = false;
  const runtimeExecutableAuthority = model.runtimeExecutableAuthority;
  if (runtimeExecutableAuthority === null || runtimeExecutableAuthority === undefined) {
    executableAuthorityUnavailable = true;
    assert.equal(
      status,
      'blocked',
      `executable authority is unavailable: ${publicExecutableAuthority.reason_code}`,
    );
    assert.ok(
      document.blocking_unknowns.length > 0,
      'blocked executable authority requires at least one valid blocker',
    );
  } else {
    assert.ok(
      ISSUED_EXECUTABLE_AUTHORITIES.has(runtimeExecutableAuthority),
      'runtime executable authority must be an independently issued closed receipt',
    );
    assertExactKeys(
      runtimeExecutableAuthority,
      ['authority_version', 'status', 'reason_code', 'entries'],
      'Runtime executable authority',
    );
    assert.equal(
      runtimeExecutableAuthority.authority_version,
      'ai-sdlc/executable-authority/1',
    );
    assert.equal(runtimeExecutableAuthority.status, 'ready');
    assert.equal(runtimeExecutableAuthority.reason_code, null);
    assertDenseArray(runtimeExecutableAuthority.entries, 'Runtime executable authority.entries');
    assert.ok(runtimeExecutableAuthority.entries.length > 0);
    for (const entry of runtimeExecutableAuthority.entries) {
      assertExactKeys(entry, ['source_id', 'executable'], 'Runtime executable authority entry');
    }
    executablesBySourceId = new Map(
      runtimeExecutableAuthority.entries
        .map((entry) => [entry.source_id, entry.executable]),
    );
  }
  for (const testCase of document.cases) {
    assert.ok(validLevels.has(testCase.level), `invalid level: ${testCase.level}`);
    assert.ok(OBSERVATION_POINTS.has(testCase.oracle.observation_point), 'oracle is not independently observable');
    assert.ok(
      testCase.source_refs.includes(testCase.command.executable_source_id),
      'Command executable_source_id must be available to its Test case',
    );
    const executableEvidence = evidenceById.get(testCase.command.executable_source_id);
    assert.notEqual(executableEvidence, undefined, 'Command executable_source_id is dangling');
    resolveEvidenceLocator(executableEvidence, projectionsByArtifact);
    if (executablesBySourceId !== undefined) {
      assert.equal(
        executablesBySourceId.get(testCase.command.executable_source_id),
        testCase.command.executable,
        'Command executable must equal its executable-authority receipt entry',
      );
    }
    const targetRecord = resolveQualified(
      testCase.target.upstream_ref,
      'Target.upstream_ref',
      upstreamById,
      projectionsByArtifact,
    );
    assert.equal(
      targetRecord.kind,
      testCase.target.kind,
      'target kind mismatch',
    );
    for (const fixtureRef of testCase.fixture_refs) {
      assert.ok(fixtureIds.has(fixtureRef), `dangling fixture_ref: ${fixtureRef}`);
    }
    for (const scheduleRef of testCase.schedule_fixture_refs) {
      assert.ok(scheduleIds.has(scheduleRef), `dangling schedule_fixture_ref: ${scheduleRef}`);
    }
    for (const faultRef of testCase.fault_injection_refs) {
      assert.ok(faultIds.has(faultRef), `dangling fault_injection_ref: ${faultRef}`);
    }
    const oracleBasis = resolveQualified(
      testCase.oracle.basis_ref,
      'Oracle.basis_ref',
      upstreamById,
      projectionsByArtifact,
    );
    const oracleUpstream = upstreamById.get(testCase.oracle.basis_ref.artifact_id);
    const expectedOracleKind = {
      REQ: 'requirement',
      IFC: 'interface-contract',
      QLT: 'quality-contract',
      FBR: 'failure-branch',
    }[prefixOf(testCase.oracle.basis_ref.record_id)];
    assert.equal(
      oracleBasis.kind,
      expectedOracleKind,
      'oracle basis prefix must match its authority record kind',
    );
    if (oracleUpstream.artifact_type === 'requirements') {
      assert.equal(oracleUpstream.status, 'approved', 'oracle Requirement authority must be approved');
    } else {
      assert.ok(
        ['architecture', 'high-level-design'].includes(oracleUpstream.artifact_type),
        'oracle contract authority must be Architecture or HLD',
      );
      assert.equal(
        oracleUpstream.status,
        oracleUpstream.artifact_type === 'architecture' ? 'approved' : 'ready',
        'oracle contract authority has the wrong lifecycle status',
      );
      assert.ok(
        !Object.hasOwn(oracleBasis, 'implementation_algorithm'),
        'oracle basis must not contain an implementation algorithm',
      );
    }
    const hasConcurrencyRisk = testCase.level === 'concurrency'
      || targetRecord.kind === 'concurrency-rule'
      || testCase.concurrency_rule_refs.length > 0;
    if (hasConcurrencyRisk) {
      assert.ok(
        testCase.schedule_fixture_refs.length > 0,
        'concurrency risk requires a nonempty schedule_fixture_refs',
      );
    }
    const hasFaultRisk = ['fault', 'failure', 'error'].includes(testCase.level)
      || ['failure-branch', 'error-mapping'].includes(targetRecord.kind)
      || testCase.failure_branch_refs.length > 0;
    if (hasFaultRisk) {
      assert.ok(
        testCase.fault_injection_refs.length > 0,
        'fault risk requires a nonempty fault_injection_refs',
      );
    }
    if (hasConcurrencyRisk || hasFaultRisk) {
      assert.ok(testCase.setup.length > 0, 'risk case setup must contain 1..n Steps');
      assert.ok(testCase.teardown.length > 0, 'risk case teardown must contain 1..n Steps');
    }
  }

  const caseIds = new Set(document.cases.map((record) => record.case_id));
  for (const [domain, refField] of Object.entries(COVERAGE_RELATION.domains)) {
    const expectedUpstream = derivedCoverageRefs[domain];
    const entries = document.coverage[domain];
    const byQualifiedRef = new Map();
    for (const entry of entries) {
      resolveQualified(
        entry.upstream_ref,
        `Test case.${refField}`,
        upstreamById,
        projectionsByArtifact,
      );
      const key = refKey(entry.upstream_ref);
      assert.ok(!byQualifiedRef.has(key), `duplicate ${domain} coverage entry`);
      byQualifiedRef.set(key, entry);
    }
    for (const upstreamRef of expectedUpstream) {
      const entry = byQualifiedRef.get(refKey(upstreamRef));
      assert.notEqual(
        entry,
        undefined,
        `missing ${domain} coverage entry: ${upstreamRef.artifact_id}/${upstreamRef.record_id}`,
      );
      const coveringCases = entry.case_ids;
      assert.ok(coveringCases.length > 0, `missing ${domain} coverage: ${upstreamRef.artifact_id}/${upstreamRef.record_id}`);
      for (const caseId of coveringCases) {
        assert.ok(caseIds.has(caseId), `dangling coverage case: ${caseId}`);
      }
      for (const testCase of document.cases) {
        assert.equal(
          coveringCases.includes(testCase.case_id),
          testCase[refField].some((reference) => refKey(reference) === refKey(upstreamRef)),
          `coverage mismatch: ${domain}/${upstreamRef.artifact_id}/${upstreamRef.record_id}/${testCase.case_id}`,
        );
      }
    }
    assert.equal(entries.length, expectedUpstream.length, `${domain} coverage domain mismatch`);
  }

  for (const testCase of document.cases) {
    assert.ok(testCase.requirement_refs.length > 0, 'requirement_refs must be nonempty');
    for (const requirementRef of testCase.requirement_refs) {
      assert.ok(
        projectionsByArtifact.get(requirementRef.artifact_id)?.projection.artifact_type
          === 'requirements',
        `extra requirement_ref: ${requirementRef.artifact_id}`,
      );
    }
  }

  for (const blocker of document.blocking_unknowns) {
    for (const caseId of blocker.affected_case_ids) {
      assert.ok(caseIds.has(caseId), `dangling affected_case_id: ${caseId}`);
    }
  }

  if (executableAuthorityUnavailable) {
    for (const testCase of document.cases) {
      assert.ok(
        document.blocking_unknowns.some((blocker) => (
          blocker.affected_case_ids.includes(testCase.case_id)
          && blocker.source_refs.includes(testCase.command.executable_source_id)
          && blocker.evidence_needed.includes('ai-sdlc/executable-authority/1')
        )),
        `blocker does not bind the executable-authority gap: ${testCase.case_id}/${testCase.command.executable_source_id}`,
      );
    }
  }

  assert.ok(['ready', 'blocked'].includes(status), 'status must be blocked or ready');
  assert.equal(
    status === 'blocked',
    document.blocking_unknowns.length > 0,
    'status and blockers must be biconditional',
  );
  return true;
}

function representativeTestSpec() {
  const stableContext = context().authoringContext;
  const contentHash = (artifactId) => stableContext.ordered_projections
    .find((row) => row.artifact_id === artifactId).artifact_content_hash;
  const sourceRefs = ['SRC-000001', 'SRC-000005', 'SRC-000006'];
  const requirementRefs = [qualified('REQ-SYS-001', 'REQ-SYS-001')];
  const common = (record) => ({ ...record, source_refs: sourceRefs, requirement_refs: requirementRefs });
  const testCase = (record) => common({
    name: record.case_id,
    target: {
      kind: 'behavior',
      upstream_ref: qualified('DLD-SYS-001', 'BEH-000001'),
      public_locator: 'POST /jobs',
    },
    level: 'integration',
    command: {
      executable: '/usr/local/bin/node',
      executable_source_id: 'SRC-000001',
      arguments: ['--test', 'tests/jobs.test.mjs'],
      working_directory: 'tests',
    },
    red_observation: {
      expected_exit_code: 1,
      assertion_id: `TEST-SYS-001#${record.case_id}::red`,
      operator: 'strict-not-equal',
      expected_value: 'ready',
      observed_value: 'missing',
    },
    configuration: {
      files: ['config/test.json'],
      environment: ['TZ=UTC'],
      options: ['network=disabled'],
    },
    setup: [{
      step_id: `STP-${String(Number(record.case_id.slice(-6)) * 2 - 1).padStart(6, '0')}`,
      sequence: 1,
      operation: 'seed one pending job',
      inputs: ['fixture:queue'],
    }],
    action: { operation: 'submit the public job request', inputs: ['request:valid-job'] },
    oracle: {
      observation: 'public response and persisted job state',
      observation_point: 'public-interface',
      comparator: 'deep-equal',
      expected: 'response 202 and one persisted pending job',
      basis_ref: qualified('REQ-SYS-001', 'REQ-SYS-001'),
    },
    teardown: [{
      step_id: `STP-${String(Number(record.case_id.slice(-6)) * 2).padStart(6, '0')}`,
      sequence: 1,
      operation: 'delete test tenant',
      inputs: ['tenant:test'],
    }],
    fixture_refs: ['FIX-000001'],
    schedule_fixture_refs: [],
    fault_injection_refs: [],
    behavior_refs: [qualified('DLD-SYS-001', 'BEH-000001')],
    failure_branch_refs: [],
    concurrency_rule_refs: [],
    security_boundary_refs: [],
    migration_rule_refs: [],
    rollback_rule_refs: [],
    determinism: {
      clock: 'fixed:2030-01-01T00:00:00Z',
      randomness: 'seed:42',
      scheduling: 'barrier-controlled',
      external_io: 'hermetic-fixtures',
      repeat_policy: '3 identical runs',
    },
    evidence: {
      captures: ['exit-code', 'response', 'database-row'],
      redactions: ['authorization'],
      retention: 'attach to execution report',
    },
    ...record,
  });

  return {
    schema_version: '1.0',
    artifact_type: 'test-spec',
    test_spec_id: 'TEST-SYS-001',
    upstream_artifacts: [
      { artifact_id: 'PROF-SYS-001', artifact_type: 'project-profile', status: 'ready', content_hash: contentHash('PROF-SYS-001') },
      { artifact_id: 'REQ-SYS-001', artifact_type: 'requirements', status: 'approved', content_hash: contentHash('REQ-SYS-001') },
      { artifact_id: 'ARCH-SYS-001', artifact_type: 'architecture', status: 'approved', content_hash: contentHash('ARCH-SYS-001') },
      { artifact_id: 'HLD-SYS-001', artifact_type: 'high-level-design', status: 'ready', content_hash: contentHash('HLD-SYS-001') },
      { artifact_id: 'DLD-AUX-001', artifact_type: 'detailed-design', status: 'ready', content_hash: contentHash('DLD-AUX-001') },
      { artifact_id: 'DLD-SYS-001', artifact_type: 'detailed-design', status: 'ready', content_hash: contentHash('DLD-SYS-001') },
    ],
    id_ledger: {
      high_water_marks: { TEST: 1, SRC: 6, FIX: 1, SCH: 1, FLT: 1, TCS: 3, STP: 6, DEC: 0, UNK: 0 },
      retired_ids: [],
    },
    evidence_sources: [
      { source_id: 'SRC-000001', kind: 'project-profile', artifact_id: 'PROF-SYS-001', locator: { kind: 'field', value: '/mode/value' }, content_hash: contentHash('PROF-SYS-001') },
      { source_id: 'SRC-000002', kind: 'requirements', artifact_id: 'REQ-SYS-001', locator: { kind: 'approval', value: 'REQ-SYS-001' }, content_hash: contentHash('REQ-SYS-001') },
      { source_id: 'SRC-000003', kind: 'architecture', artifact_id: 'ARCH-SYS-001', locator: { kind: 'approval', value: 'ARCH-SYS-001' }, content_hash: contentHash('ARCH-SYS-001') },
      { source_id: 'SRC-000004', kind: 'high-level-design', artifact_id: 'HLD-SYS-001', locator: { kind: 'record', value: 'FBR-000001' }, content_hash: contentHash('HLD-SYS-001') },
      { source_id: 'SRC-000005', kind: 'detailed-design', artifact_id: 'DLD-SYS-001', locator: { kind: 'record', value: 'BEH-000001' }, content_hash: contentHash('DLD-SYS-001') },
      { source_id: 'SRC-000006', kind: 'detailed-design', artifact_id: 'DLD-AUX-001', locator: { kind: 'record', value: 'BEH-000001' }, content_hash: contentHash('DLD-AUX-001') },
    ],
    fixtures: [{
      fixture_id: 'FIX-000001',
      name: 'queue',
      kind: 'data',
      locator: 'tests/fixtures/queue.json',
      integrity_hash: FIXTURE_SNAPSHOT_HASH,
      source_refs: ['SRC-000001'],
    }],
    schedule_fixtures: [{
      schedule_id: 'SCH-000001',
      name: 'two-submitters-one-winner',
      participants: ['request:a', 'request:b'],
      interleaving: ['a:read-empty', 'b:read-empty', 'a:claim', 'b:conflict'],
      barriers: ['after-read-before-claim'],
      source_refs: ['SRC-000005'],
    }],
    fault_injections: [{
      fault_id: 'FLT-000001',
      injection_point: 'job store boundary',
      trigger: 'first write',
      failure_mode: 'timeout',
      reset: 'restore in-memory adapter',
      source_refs: ['SRC-000005'],
    }],
    cases: [
      testCase({ case_id: 'TCS-000001' }),
      testCase({
        case_id: 'TCS-000002',
        level: 'concurrency',
        action: { operation: 'release two public requests at one barrier', inputs: ['request:a', 'request:b'] },
        oracle: {
          observation: 'public results and persisted ownership',
          observation_point: 'persisted-output',
          comparator: 'set-equal',
          expected: 'one owner and one conflict result without lost update',
          basis_ref: qualified('HLD-SYS-001', 'FBR-000001'),
        },
        schedule_fixture_refs: ['SCH-000001'],
        fault_injection_refs: ['FLT-000001'],
        failure_branch_refs: [
          qualified('HLD-SYS-001', 'FBR-000001'),
          qualified('DLD-SYS-001', 'ERR-000001'),
        ],
        concurrency_rule_refs: [qualified('DLD-SYS-001', 'CON-000001')],
        security_boundary_refs: [qualified('DLD-SYS-001', 'SEC-000001')],
      }),
      testCase({
        case_id: 'TCS-000003',
        level: 'migration',
        action: { operation: 'run migration and documented rollback command', inputs: ['fixture:legacy-row'] },
        oracle: {
          observation: 'schema version and public read result',
          observation_point: 'externally-visible-state',
          comparator: 'equal',
          expected: 'original schema and readable legacy row after rollback',
          basis_ref: qualified('ARCH-SYS-001', 'QLT-000001'),
        },
        behavior_refs: [
          qualified('DLD-SYS-001', 'BEH-000001'),
          qualified('DLD-AUX-001', 'BEH-000001'),
        ],
        migration_rule_refs: [qualified('DLD-SYS-001', 'MIG-000001')],
        rollback_rule_refs: [
          qualified('DLD-SYS-001', 'MIG-000001'),
          qualified('DLD-SYS-001', 'TXN-000001'),
        ],
      }),
    ],
    coverage: {
      requirements: [{
        upstream_ref: qualified('REQ-SYS-001', 'REQ-SYS-001'),
        case_ids: ['TCS-000001', 'TCS-000002', 'TCS-000003'],
      }],
      behaviors: [
        {
          upstream_ref: qualified('DLD-SYS-001', 'BEH-000001'),
          case_ids: ['TCS-000001', 'TCS-000002', 'TCS-000003'],
        },
        {
          upstream_ref: qualified('DLD-AUX-001', 'BEH-000001'),
          case_ids: ['TCS-000003'],
        },
      ],
      failure_branches: [
        { upstream_ref: qualified('HLD-SYS-001', 'FBR-000001'), case_ids: ['TCS-000002'] },
        { upstream_ref: qualified('DLD-SYS-001', 'ERR-000001'), case_ids: ['TCS-000002'] },
      ],
      concurrency_rules: [{
        upstream_ref: qualified('DLD-SYS-001', 'CON-000001'), case_ids: ['TCS-000002'],
      }],
      security_boundaries: [{
        upstream_ref: qualified('DLD-SYS-001', 'SEC-000001'), case_ids: ['TCS-000002'],
      }],
      migration_rules: [{
        upstream_ref: qualified('DLD-SYS-001', 'MIG-000001'), case_ids: ['TCS-000003'],
      }],
      rollback_rules: [
        { upstream_ref: qualified('DLD-SYS-001', 'MIG-000001'), case_ids: ['TCS-000003'] },
        { upstream_ref: qualified('DLD-SYS-001', 'TXN-000001'), case_ids: ['TCS-000003'] },
      ],
    },
    decisions: [],
    blocking_unknowns: [],
  };
}

test('entry is router-only and discovery metadata is runtime-neutral', async () => {
  const text = await readFile(skillPath, 'utf8');
  const { attributes } = parseFrontmatter(text);

  assert.deepEqual(Object.keys(attributes), ['name', 'description']);
  assert.equal(attributes.name, 'designing-ai-tests');
  assert.equal(
    attributes.description,
    'Use when the router explicitly returns invoke-skill with next_skill designing-ai-tests.',
  );
  assert.match(text, /Enter only when.*`action: invoke-skill`.*`next_skill: designing-ai-tests`/is);
  assert.match(text, /missing artifact.*allocate.*new stable artifact ID/is);
  assert.match(text, /draft or stale artifact.*preserve.*router-selected artifact ID and path/is);
  assert.match(text, /Codex, Claude, and Gemini/);
});

test('relations bind every exact upstream so invalidation propagates', async () => {
  const text = await readFile(skillPath, 'utf8');

  assert.match(
    text,
    /`depends_on`.*exactly.*current Profile.*every active approved Requirement.*current approved Architecture.*routed ready High-Level Design.*routed ready Detailed Design.*no other/is,
  );
  assert.match(text, /upstream invalidation.*propagates.*Test Spec.*`stale`/is);
  assert.match(text, /`satisfies`.*exactly.*active approved Requirement set/is);
  assert.match(text, /`verified_by`.*`implemented_by`.*`supersedes`.*empty.*registered relationship/is);
});

test('blocked and ready gates fail closed', async () => {
  const text = await readFile(skillPath, 'utf8');

  assert.match(text, /nonempty `blocking_unknowns`.*if and only if.*`status: blocked`/is);
  assert.match(text, /empty `blocking_unknowns`.*if and only if.*`status: ready`/is);
  assert.match(text, /any.*reference.*identity.*oracle.*determinism.*coverage.*gap.*`status: blocked`/is);
});

test('lifecycle registers, validates, routes, and stops without product code', async () => {
  const text = await readFile(skillPath, 'utf8');
  const contract = machineContract(text);

  assert.deepEqual(contract.validators, [
    '<absolute-artifact-graph> register <root> <absolute-artifact-path>',
    '<absolute-artifact-graph> validate <root>',
    '<absolute-artifact-graph> route <root>',
  ]);
  assert.match(text, /register.*validate.*route.*stop/is);
  assert.match(text, /Do not edit product source|Never edit product source/is);
});

test('SKILL loads the direct closed reference and limits validation claims', async () => {
  const skill = await readFile(skillPath, 'utf8');
  const reference = await readFile(referencePath, 'utf8');

  assert.match(
    skill,
    /read \[Test Spec Contract\]\(references\/test-spec-contract\.md\).*before authoring/is,
  );
  assert.match(
    `${skill}\n${reference}`,
    /artifact-graph validate.*only.*graph.*lifecycle.*not.*Test Spec.*content-schema/is,
  );
  assert.match(
    `${skill}\n${reference}`,
    /cross-artifact.*`artifact_id`.*`record_id`.*naked.*invalid/is,
  );
  assert.match(
    `${skill}\n${reference}`,
    /Evidence source.*content hash.*exact.*current.*upstream/is,
  );
});

test('reference closes the root, cases, execution records, and evidence', async () => {
  const text = await readFile(referencePath, 'utf8');
  const expected = new Map(Object.entries(SHAPES));

  for (const [label, keys] of expected) {
    assert.deepEqual(closedKeys(text, label), keys, label);
  }
  assert.match(text, /unknown keys.*forbidden/is);
  assert.match(text, /types and cardinalities/is);
});

test('reference defines stable identity, resolution, inheritance, and coverage iff', async () => {
  const text = await readFile(referencePath, 'utf8');

  assert.ok(text.includes('^TEST-[A-Z]{3}-[0-9]{3}$'));
  assert.deepEqual(exactValues(text, 'ID prefixes'), ID_PREFIXES);
  assert.deepEqual(jsonContract(text, 'ID field prefixes'), ID_FIELD_PREFIXES);
  assert.deepEqual(exactValues(text, 'Evidence source kinds'), EVIDENCE_SOURCE_KINDS);
  assert.deepEqual(exactValues(text, 'Evidence locator kinds'), EVIDENCE_LOCATOR_KINDS);
  assert.deepEqual(exactValues(text, 'Fixture kinds'), FIXTURE_KINDS);
  assert.deepEqual(jsonContract(text, 'Coverage pair policy'), COVERAGE_PAIR_POLICY);
  assert.deepEqual(jsonContract(text, 'Resolution matrix'), RESOLUTION_MATRIX);
  assert.deepEqual(jsonContract(text, 'Inheritance matrix'), INHERITANCE_MATRIX);
  assert.deepEqual(jsonContract(text, 'Coverage relation'), COVERAGE_RELATION);
  assert.match(text, /IDs are unique.*never reused/is);
  assert.match(text, /repair.*preserve.*entire `id_ledger`/is);
  assert.match(text, /deleted.*`retired_ids`.*never reused/is);
  assert.match(
    text,
    /`retired_ids`.*only.*local record.*never.*TEST.*suffix.*high-water/is,
  );
});

test('reference requires an independent observable oracle and complete risk coverage', async () => {
  const text = await readFile(referencePath, 'utf8');

  assert.match(text, /oracle.*observable result.*must not.*implementation algorithm/is);
  assert.match(
    text,
    /authority-based.*approved Requirement.*non-algorithmic Architecture\/HLD contract.*never.*Detailed Design/is,
  );
  for (const obligation of [
    /failure\s+branch/i,
    /concurrency\s+rule/i,
    /security\s+boundary/i,
    /migration\s+rule/i,
    /rollback\s+rule/i,
  ]) assert.match(text, obligation);
  assert.match(text, /fixture.*fault injection.*setup.*action.*teardown/is);
  assert.match(text, /concurrency.*nonempty `schedule_fixture_refs`.*interleaving/is);
  assert.match(text, /failure.*nonempty `fault_injection_refs`/is);
  assert.match(text, /level.*resolved target.*coverage refs.*jointly.*risk obligations/is);
  assert.match(text, /deleting.*refs.*cannot.*evade/is);
  assert.match(text, /command.*configuration.*determinism.*evidence/is);
  assert.match(text, /`executable_source_id`.*separate executable-authority.*exact absolute executable/is);
  assert.match(text, /working_directory.*normalized.*repository-relative.*POSIX/is);
  assert.match(text, /working_directory.*\^\[A-Za-z\]:.*uppercase.*lowercase.*drive-relative.*invalid/is);
  assert.match(
    text,
    /Fixture locator.*normalized.*repository-relative.*POSIX.*external.*snapshot registry.*bytes.*computed SHA-256/is,
  );
  assert.match(text, /setup.*teardown.*sequence.*strictly increasing.*unique/is);
  assert.match(
    text,
    /concurrency.*fault.*failure.*error.*setup.*1\.\.n.*teardown.*1\.\.n/is,
  );
  for (const authorityRule of [
    /public stable authoring context/i,
    /full registered Markdown/i,
    /artifact_content_hash/i,
    /projector-issued/i,
  ]) assert.match(text, authorityRule);
  assert.match(text, /derive.*coverage authority/is);
  assert.match(text, /Coverage pair\s+policy.*semantic kinds/is);
  assert.match(text, /caller-supplied `coverageRefs`.*no authority/is);
  assert.match(text, /bidirectional.*iff/is);
});

test('TEST consumes only the public stable authoring context and projector-issued Markdown projections', async () => {
  const skill = await readFile(skillPath, 'utf8');
  const reference = await readFile(referencePath, 'utf8');
  const contract = `${skill}\n${reference}`;

  assert.match(contract, /public stable authoring context/is);
  assert.match(contract, /`createStableAuthoringContext`|`artifact-graph context`/is);
  assert.match(contract, /full registered Markdown.*artifact_content_hash/is);
  assert.match(contract, /ordered_artifact_ids.*ordered_projections/is);
  assert.match(contract, /candidate-supplied.*(?:catalog|projection|hash).*(?:no|never).*authority/is);
  assert.match(contract, /RFC 6901/is);
  assert.match(contract, /exact frozen object.*same invocation/is);
  assert.match(contract, /caller-owned.*`projectionReceipts`.*`manifestSnapshot`.*forbidden.*authority/is);
  assert.match(contract, /independent closed runtime issuer/is);
  assert.match(contract, /immutable internal consumer policy.*caller-provided resolution matrix/is);
  assert.match(contract, /independent.*fixture-byte.*authority issuer/is);
  assert.match(contract, /caller-owned mutable Map.*synchronized injection.*no authority/is);
  assert.match(contract, /no independent.*ready receipt.*candidate must be `blocked`.*valid blocker/is);
  assert.match(
    contract,
    /affected_case_ids.*executable_source_id.*source_refs.*ai-sdlc\/executable-authority\/1.*evidence_needed/is,
  );
  assert.match(contract, /all eight members.*both path boundaries/is);
  for (const codePoint of [
    'U+2044', 'U+2215', 'U+2216', 'U+29F5',
    'U+29F8', 'U+FE68', 'U+FF0F', 'U+FF3C',
  ]) assert.ok(contract.includes(codePoint), codePoint);
  assert.equal(typeof catalogContext.createStableAuthoringContext, 'function');
  assert.equal(Object.hasOwn(artifactCatalog, 'createStableAuthoringContext'), false);
  assert.equal(Object.hasOwn(artifactCatalog, 'createAuthoringContextReceipt'), false);
  assert.equal(Object.hasOwn(catalogContext, 'createAuthoringContextReceipt'), false);
});

test('coverage authority is the artifact-type and semantic-kind pair', async () => {
  const reference = await readFile(referencePath, 'utf8');

  assert.match(reference, /artifact_type.*semantic kind/is);
  assert.match(
    reference,
    /Architecture.*`security-boundary`.*must\s+not.*Test Spec.*`security_boundaries`/is,
  );
});

test('caller resolution matrix cannot legalize an Architecture security record', () => {
  assert.ok(Object.isFrozen(RESOLUTION_MATRIX));
  assert.ok(Object.isFrozen(RESOLUTION_MATRIX['Test case.security_boundary_refs']));
  assert.ok(Object.isFrozen(RESOLUTION_MATRIX['Test case.security_boundary_refs'].SEC));
  const document = representativeTestSpec();
  document.cases[0].security_boundary_refs = [
    qualified('ARCH-SYS-001', 'SEC-000001'),
  ];
  const forgedMatrix = structuredClone(RESOLUTION_MATRIX);
  forgedMatrix['Test case.security_boundary_refs'].SEC = [
    'architecture',
    'detailed-design',
  ];

  assert.throws(
    () => checkInstructionExample(document, 'ready', context(), forgedMatrix),
    /wrong artifact type for qualified reference: Test case\.security_boundary_refs/,
  );
});

test('representative model passes and status changes only for a valid blocker', () => {
  const document = representativeTestSpec();
  const model = context();

  assert.equal(checkInstructionExample(document, 'ready', model), true);

  const blocked = structuredClone(document);
  blocked.id_ledger.high_water_marks.UNK = 1;
  blocked.blocking_unknowns.push({
    unknown_id: 'UNK-000001',
    question: 'Which scheduler is authoritative?',
    evidence_needed: 'approved concurrency decision',
    affected_case_ids: ['TCS-000002'],
    resolution_owner: qualified('ARCH-SYS-001', 'ACT-000001'),
    source_refs: ['SRC-000003'],
    requirement_refs: [qualified('REQ-SYS-001', 'REQ-SYS-001')],
  });
  assert.equal(checkInstructionExample(blocked, 'blocked', model), true);
  assert.throws(
    () => checkInstructionExample(blocked, 'ready', model),
    /status and blockers must be biconditional/,
  );

  const falselyBlocked = representativeTestSpec();
  assert.throws(
    () => checkInstructionExample(falselyBlocked, 'blocked', model),
    /status and blockers must be biconditional/,
  );
});

test('caller cannot synchronously shrink candidate, projections, receipts, and Manifest authority', () => {
  const document = representativeTestSpec();
  const forgedContext = structuredClone(baseAuthority.authoringContext);
  const model = context({ authoringContext: forgedContext });
  document.upstream_artifacts = document.upstream_artifacts
    .filter(({ artifact_id }) => artifact_id !== 'DLD-AUX-001');
  document.evidence_sources = document.evidence_sources
    .filter(({ artifact_id }) => artifact_id !== 'DLD-AUX-001');
  for (const record of [
    ...document.fixtures,
    ...document.schedule_fixtures,
    ...document.fault_injections,
    ...document.cases,
  ]) record.source_refs = record.source_refs.filter((id) => id !== 'SRC-000006');
  document.cases[2].behavior_refs = document.cases[2].behavior_refs
    .filter(({ artifact_id }) => artifact_id !== 'DLD-AUX-001');
  document.coverage.behaviors = document.coverage.behaviors
    .filter(({ upstream_ref }) => upstream_ref.artifact_id !== 'DLD-AUX-001');

  forgedContext.ordered_artifact_ids = forgedContext.ordered_artifact_ids
    .filter((artifactId) => artifactId !== 'DLD-AUX-001');
  forgedContext.ordered_projections = forgedContext.ordered_projections
    .filter(({ artifact_id }) => artifact_id !== 'DLD-AUX-001');
  model.projectionReceipts = new Map(
    forgedContext.ordered_projections.map((row) => [row.artifact_id, row]),
  );
  model.manifestSnapshot = {
    artifacts: Object.fromEntries(
      forgedContext.ordered_projections.map((row) => [row.artifact_id, row]),
    ),
  };

  assert.throws(
    () => checkInstructionExample(document, 'ready', model),
    /exact object returned by public createStableAuthoringContext/,
  );
});

test('oracle independence comes from authority, not lexical similarity', () => {
  const lexicalMatch = representativeTestSpec();
  lexicalMatch.cases[0].oracle.expected = lexicalMatch.cases[0].action.operation;
  assert.equal(
    checkInstructionExample(lexicalMatch, 'ready', context()),
    true,
  );

  const detailedDesignBasis = representativeTestSpec();
  detailedDesignBasis.cases[0].oracle.expected =
    'the accepted request becomes externally visible as pending';
  detailedDesignBasis.cases[0].oracle.basis_ref =
    qualified('DLD-SYS-001', 'BEH-000001');
  assert.throws(
    () => checkInstructionExample(detailedDesignBasis, 'ready', context()),
    /wrong-kind reference: Oracle\.basis_ref/,
  );

  const wrongArtifactType = representativeTestSpec();
  wrongArtifactType.cases[0].oracle.basis_ref =
    qualified('DLD-SYS-001', 'QLT-000001');
  assert.throws(
    () => checkInstructionExample(wrongArtifactType, 'ready', context()),
    /wrong artifact type for qualified reference: Oracle\.basis_ref/,
  );

  const fictitiousHldInterface = representativeTestSpec();
  fictitiousHldInterface.cases[0].oracle.basis_ref =
    qualified('HLD-SYS-001', 'IFC-000001');
  assert.throws(
    () => checkInstructionExample(fictitiousHldInterface, 'ready', context()),
    /wrong artifact type for qualified reference: Oracle\.basis_ref/,
  );
});

test('risk obligations survive deletion of coverage refs', () => {
  const concurrencyLevel = representativeTestSpec();
  concurrencyLevel.cases[1].concurrency_rule_refs = [];
  concurrencyLevel.cases[1].schedule_fixture_refs = [];
  assert.throws(
    () => checkInstructionExample(concurrencyLevel, 'ready', context()),
    /concurrency risk requires a nonempty schedule_fixture_refs/,
  );

  const errorTarget = representativeTestSpec();
  errorTarget.cases[0].target = {
    kind: 'error-mapping',
    upstream_ref: qualified('DLD-SYS-001', 'ERR-000001'),
    public_locator: 'POST /jobs',
  };
  errorTarget.cases[0].failure_branch_refs = [];
  errorTarget.cases[0].fault_injection_refs = [];
  assert.throws(
    () => checkInstructionExample(errorTarget, 'ready', context()),
    /fault risk requires a nonempty fault_injection_refs/,
  );
});

test('risk obligations combine case level, resolved target kind, and coverage refs', () => {
  const concurrencyTarget = representativeTestSpec();
  concurrencyTarget.cases[0].target = {
    kind: 'concurrency-rule',
    upstream_ref: qualified('DLD-SYS-001', 'CON-000001'),
    public_locator: 'POST /jobs',
  };
  concurrencyTarget.cases[0].schedule_fixture_refs = [];
  assert.throws(
    () => checkInstructionExample(concurrencyTarget, 'ready', context()),
    /concurrency risk requires a nonempty schedule_fixture_refs/,
  );

  for (const level of ['fault', 'failure', 'error']) {
    const levelRisk = representativeTestSpec();
    levelRisk.cases[0].level = level;
    levelRisk.cases[0].fault_injection_refs = [];
    assert.throws(
      () => checkInstructionExample(levelRisk, 'ready', context()),
      /fault risk requires a nonempty fault_injection_refs/,
    );
  }
});

test('checker requires explicit schedules and fault injections for risk coverage', () => {
  const missingSchedule = representativeTestSpec();
  missingSchedule.cases[1].schedule_fixture_refs = [];
  assert.throws(
    () => checkInstructionExample(missingSchedule, 'ready', context()),
    /concurrency risk requires a nonempty schedule_fixture_refs/,
  );

  const missingFault = representativeTestSpec();
  missingFault.cases[1].fault_injection_refs = [];
  assert.throws(
    () => checkInstructionExample(missingFault, 'ready', context()),
    /fault risk requires a nonempty fault_injection_refs/,
  );
});

test('checker enforces root constants, 1..n cardinalities, and complete ID formats', () => {
  for (const [field, value, message] of [
    ['schema_version', '2.0', /schema_version must equal 1\.0/],
    ['artifact_type', 'tests', /artifact_type must equal test-spec/],
    ['test_spec_id', 'TEST-x-1', /invalid Test Spec ID: TEST-x-1/],
  ]) {
    const document = representativeTestSpec();
    document[field] = value;
    assert.throws(
      () => checkInstructionExample(document, 'ready', context()),
      message,
    );
  }

  const malformedSource = representativeTestSpec();
  malformedSource.evidence_sources[0].source_id = 'SRC-x-1';
  assert.throws(
    () => checkInstructionExample(malformedSource, 'ready', context()),
    /Evidence source\.source_id must use SRC/,
  );

  const malformedUpstream = representativeTestSpec();
  malformedUpstream.upstream_artifacts[0].artifact_id = 'PROF-x-1';
  assert.throws(
    () => checkInstructionExample(malformedUpstream, 'ready', context()),
    /invalid project-profile artifact ID: PROF-x-1/,
  );

  for (const field of ['upstream_artifacts', 'evidence_sources', 'cases']) {
    const document = representativeTestSpec();
    document[field] = [];
    assert.throws(
      () => checkInstructionExample(document, 'ready', context()),
      new RegExp(`${field} must contain 1\\.\\.n records`),
    );
  }

  const emptyCoverageCases = representativeTestSpec();
  emptyCoverageCases.coverage.requirements[0].case_ids = [];
  assert.throws(
    () => checkInstructionExample(emptyCoverageCases, 'ready', context()),
    /Coverage entry.case_ids must contain 1\.\.n IDs/,
  );

  const blockerWithoutRequirement = representativeTestSpec();
  blockerWithoutRequirement.id_ledger.high_water_marks.UNK = 1;
  blockerWithoutRequirement.blocking_unknowns.push({
    unknown_id: 'UNK-000001',
    question: 'Which scheduler is authoritative?',
    evidence_needed: 'approved concurrency decision',
    affected_case_ids: ['TCS-000002'],
    resolution_owner: qualified('ARCH-SYS-001', 'ACT-000001'),
    source_refs: ['SRC-000003'],
    requirement_refs: [],
  });
  assert.throws(
    () => checkInstructionExample(blockerWithoutRequirement, 'blocked', context()),
    /requirement_refs must contain 1\.\.n references/,
  );

  const caseWithoutRequirement = representativeTestSpec();
  caseWithoutRequirement.cases[0].requirement_refs = [];
  assert.throws(
    () => checkInstructionExample(caseWithoutRequirement, 'ready', context()),
    /requirement_refs must contain 1\.\.n references/,
  );
});

test('checker binds every local ID field to its exact prefix including retired IDs', () => {
  const mutations = [
    ['Evidence source.source_id', (document) => { document.evidence_sources[0].source_id = 'FIX-000001'; }, /Evidence source\.source_id must use SRC/],
    ['Fixture.fixture_id', (document) => { document.fixtures[0].fixture_id = 'SRC-000001'; }, /Fixture\.fixture_id must use FIX/],
    ['Schedule fixture.schedule_id', (document) => { document.schedule_fixtures[0].schedule_id = 'FLT-000001'; }, /Schedule fixture\.schedule_id must use SCH/],
    ['Fault injection.fault_id', (document) => { document.fault_injections[0].fault_id = 'SCH-000001'; }, /Fault injection\.fault_id must use FLT/],
    ['Test case.case_id', (document) => { document.cases[0].case_id = 'UNK-000001'; }, /Test case\.case_id must use TCS/],
    ['Step.step_id', (document) => { document.cases[0].setup[0].step_id = 'TCS-000001'; }, /Step\.step_id must use STP/],
    ['Command.executable_source_id', (document) => { document.cases[0].command.executable_source_id = 'FIX-000001'; }, /Command\.executable_source_id must use SRC/],
    ['Test case.fixture_refs', (document) => { document.cases[0].fixture_refs = ['SRC-000001']; }, /Test case\.fixture_refs item must use FIX/],
    ['Coverage entry.case_ids', (document) => { document.coverage.requirements[0].case_ids = ['UNK-000001']; }, /Coverage entry\.case_ids item must use TCS/],
  ];
  for (const [label, mutate, expected] of mutations) {
    const document = representativeTestSpec();
    mutate(document);
    assert.throws(
      () => checkInstructionExample(document, 'ready', context()),
      expected,
      label,
    );
  }

  const wrongRetiredPrefix = representativeTestSpec();
  wrongRetiredPrefix.id_ledger.retired_ids = ['ACT-000001'];
  assert.throws(
    () => checkInstructionExample(wrongRetiredPrefix, 'ready', context()),
    /retired_ids may contain only local record families/,
  );

  const retiredArtifact = representativeTestSpec();
  retiredArtifact.id_ledger.retired_ids = ['TEST-OLD-001'];
  assert.throws(
    () => checkInstructionExample(retiredArtifact, 'ready', context()),
    /retired_ids may contain only local record families/,
  );

  const retiredAboveHighWater = representativeTestSpec();
  retiredAboveHighWater.id_ledger.retired_ids = ['FIX-999999'];
  assert.throws(
    () => checkInstructionExample(retiredAboveHighWater, 'ready', context()),
    /retired ID suffix exceeds high-water/,
  );
});

test('checker resolves closed Evidence locators to real records, fields, and approvals', async () => {
  assert.equal(
    checkInstructionExample(representativeTestSpec(), 'ready', context()),
    true,
  );

  for (const [locator, expected] of [
    [{ kind: 'fabricated', value: 'anything' }, /invalid Evidence locator kind: fabricated/],
    [{ kind: 'path', value: 'src/private.mjs' }, /invalid Evidence locator kind: path/],
    [{ kind: 'record', value: 'src/private.mjs' }, /Evidence locator record does not resolve/],
    [{ kind: 'field', value: 'missing.executable' }, /Evidence locator field does not resolve/],
    [{ kind: 'approval', value: 'ARCH-SYS-001' }, /Approval locator names a different artifact/],
  ]) {
    const document = representativeTestSpec();
    document.evidence_sources[0].locator = locator;
    assert.throws(
      () => checkInstructionExample(document, 'ready', context()),
      expected,
    );
  }

  const staleAuthority = await stableTestAuthority();
  const staleManifest = await loadManifest(staleAuthority.root);
  staleManifest.approvals
    .find(({ artifact_id }) => artifact_id === 'REQ-SYS-001')
    .content_hash = hash('9');
  await writeFile(
    path.join(staleAuthority.root, '.ai-sdlc/manifest.json'),
    `${JSON.stringify(staleManifest, null, 2)}\n`,
  );
  await assert.rejects(
    catalogContext.createStableAuthoringContext({
      root: staleAuthority.root,
      expectedSkill: 'designing-ai-tests',
    }),
    /route|approval/i,
  );
});

test('checker closes Fixture kind/hash and Step identity/order', () => {
  for (const [mutate, expected] of [
    [(document) => { document.fixtures[0].kind = 'fabricated'; }, /invalid Fixture kind: fabricated/],
    [(document) => { document.fixtures[0].integrity_hash = 'sha256:not-a-hash'; }, /Fixture\.integrity_hash must be exact sha256/],
  ]) {
    const document = representativeTestSpec();
    mutate(document);
    assert.throws(
      () => checkInstructionExample(document, 'ready', context()),
      expected,
    );
  }

  for (const field of ['setup', 'teardown']) {
    const duplicate = representativeTestSpec();
    const first = duplicate.cases[0][field][0];
    duplicate.cases[0][field].push({
      ...structuredClone(first),
      step_id: field === 'setup' ? 'STP-000007' : 'STP-000008',
    });
    duplicate.id_ledger.high_water_marks.STP = 8;
    assert.throws(
      () => checkInstructionExample(duplicate, 'ready', context()),
      new RegExp(`${field} Step\\.sequence must be strictly increasing`),
    );

    const descending = representativeTestSpec();
    descending.cases[0][field][0].sequence = 2;
    descending.cases[0][field].push({
      ...structuredClone(descending.cases[0][field][0]),
      step_id: field === 'setup' ? 'STP-000007' : 'STP-000008',
      sequence: 1,
    });
    descending.id_ledger.high_water_marks.STP = 8;
    assert.throws(
      () => checkInstructionExample(descending, 'ready', context()),
      new RegExp(`${field} Step\\.sequence must be strictly increasing`),
    );
  }
});

test('checker resolves Fixture locators through an external byte snapshot registry', () => {
  assert.equal(
    checkInstructionExample(representativeTestSpec(), 'ready', context()),
    true,
  );

  for (const [locator, expected] of [
    ['../missing.json', /Fixture\.locator must stay inside the repository/],
    ['/outside/queue.json', /Fixture\.locator must be repository-relative/],
    ['tests/fi:xtures/queue.json', /colon-bearing segment/],
    ['tests∕fixtures/queue.json', /Unicode separator confusable/],
    ['tests⧵fixtures/queue.json', /Unicode separator confusable/],
    ['tests﹨fixtures/queue.json', /Unicode separator confusable/],
    ['tests∖fixtures/queue.json', /Unicode separator confusable/],
    ['te\u0301sts/fixtures/queue.json', /NFC-normalized/],
    ['tests/fixtures/missing.json', /absent from external snapshot registry/],
  ]) {
    const document = representativeTestSpec();
    document.fixtures[0].locator = locator;
    assert.throws(
      () => checkInstructionExample(document, 'ready', context()),
      expected,
      locator,
    );
  }

  for (const [codePoint, separator] of UNICODE_SEPARATOR_CONFUSABLE_CASES) {
    const document = representativeTestSpec();
    document.fixtures[0].locator = `tests${separator}fixtures/queue.json`;
    assert.throws(
      () => checkInstructionExample(document, 'ready', context()),
      /Unicode separator confusable/,
      `Fixture.locator ${codePoint}`,
    );
  }

  const arbitraryWellFormedHash = representativeTestSpec();
  arbitraryWellFormedHash.fixtures[0].integrity_hash = hash('9');
  assert.throws(
    () => checkInstructionExample(arbitraryWellFormedHash, 'ready', context()),
    /Fixture integrity_hash does not match snapshot bytes/,
  );

  const candidateCannotBootstrapRegistry = representativeTestSpec();
  candidateCannotBootstrapRegistry.fixtures[0].locator = 'tests/fixtures/candidate-only.json';
  candidateCannotBootstrapRegistry.fixtures[0].integrity_hash = hash('8');
  assert.throws(
    () => checkInstructionExample(candidateCannotBootstrapRegistry, 'ready', context()),
    /absent from external snapshot registry/,
  );

  const synchronizedCandidate = representativeTestSpec();
  const synchronizedBytes = Buffer.from('{"candidate":true}\n', 'utf8');
  synchronizedCandidate.fixtures[0].locator = 'tests/fixtures/candidate-only.json';
  synchronizedCandidate.fixtures[0].integrity_hash = sha256(synchronizedBytes);
  const synchronizedCallerMap = context();
  synchronizedCallerMap.fixtureSnapshots = new Map([
    ['tests/fixtures/candidate-only.json', synchronizedBytes],
  ]);
  assert.throws(
    () => checkInstructionExample(
      synchronizedCandidate,
      'ready',
      synchronizedCallerMap,
    ),
    /absent from external snapshot registry/,
  );

  const nonByteRegistry = context({
    fixtureByteAuthority: structuredClone(READY_FIXTURE_BYTE_AUTHORITY),
  });
  assert.throws(
    () => checkInstructionExample(representativeTestSpec(), 'ready', nonByteRegistry),
    /independently issued fixture-byte authority/,
  );
});

test('checker requires setup and teardown for every classified risk case', () => {
  for (const level of ['concurrency', 'fault', 'failure', 'error']) {
    for (const field of ['setup', 'teardown']) {
      const document = representativeTestSpec();
      document.cases[0].level = level;
      if (level === 'concurrency') {
        document.cases[0].schedule_fixture_refs = ['SCH-000001'];
      } else {
        document.cases[0].fault_injection_refs = ['FLT-000001'];
      }
      document.cases[0][field] = [];
      assert.throws(
        () => checkInstructionExample(document, 'ready', context()),
        new RegExp(`risk case ${field} must contain 1\\.\\.n Steps`),
        `${level}/${field}`,
      );
    }
  }
});

test('checker binds commands to resolved executable Evidence and safe paths', () => {
  const blockedAuthority = context({ runtimeExecutableAuthority: null });
  assert.throws(
    () => checkInstructionExample(
      representativeTestSpec(),
      'ready',
      blockedAuthority,
    ),
    /executable authority is unavailable: EXECUTABLE_AUTHORITY_UNAVAILABLE/,
  );

  const blockedCandidate = representativeTestSpec();
  blockedCandidate.id_ledger.high_water_marks.UNK = 1;
  blockedCandidate.blocking_unknowns = [{
    unknown_id: 'UNK-000001',
    question: 'Which independently observed executable is authoritative?',
    evidence_needed: 'independently issued ai-sdlc/executable-authority/1 receipt',
    affected_case_ids: ['TCS-000001', 'TCS-000002', 'TCS-000003'],
    resolution_owner: qualified('ARCH-SYS-001', 'ACT-000001'),
    source_refs: ['SRC-000001'],
    requirement_refs: [qualified('REQ-SYS-001', 'REQ-SYS-001')],
  }];
  assert.equal(
    checkInstructionExample(
      blockedCandidate,
      'blocked',
      blockedAuthority,
    ),
    true,
  );

  const unrelatedBlocker = representativeTestSpec();
  unrelatedBlocker.id_ledger.high_water_marks.UNK = 1;
  unrelatedBlocker.blocking_unknowns = [{
    unknown_id: 'UNK-000001',
    question: 'Which scheduler ordering should the concurrency case use?',
    evidence_needed: 'approved concurrency scheduling decision',
    affected_case_ids: ['TCS-000002'],
    resolution_owner: qualified('ARCH-SYS-001', 'ACT-000001'),
    source_refs: ['SRC-000003'],
    requirement_refs: [qualified('REQ-SYS-001', 'REQ-SYS-001')],
  }];
  assert.throws(
    () => checkInstructionExample(
      unrelatedBlocker,
      'blocked',
      blockedAuthority,
    ),
    /blocker does not bind the executable-authority gap/,
  );

  const forgedRuntimeAuthority = context({
    runtimeExecutableAuthority: structuredClone(READY_EXECUTABLE_AUTHORITY),
  });
  assert.throws(
    () => checkInstructionExample(
      representativeTestSpec(),
      'ready',
      forgedRuntimeAuthority,
    ),
    /independently issued closed receipt/,
  );

  const unavailable = representativeTestSpec();
  unavailable.cases[0].source_refs = ['SRC-000005', 'SRC-000006'];
  assert.throws(
    () => checkInstructionExample(unavailable, 'ready', context()),
    /executable_source_id must be available/,
  );

  const mismatched = representativeTestSpec();
  mismatched.cases[0].command.executable = '/usr/bin/python3';
  assert.throws(
    () => checkInstructionExample(mismatched, 'ready', context()),
    /executable must equal its executable-authority receipt entry/,
  );

  const relativeExecutable = representativeTestSpec();
  relativeExecutable.cases[0].command.executable = 'node';
  assert.throws(
    () => checkInstructionExample(relativeExecutable, 'ready', context()),
    /Command\.executable must be absolute/,
  );

  for (const workingDirectory of [
    '../outside', '/absolute', 'tests\\unit', '.', 'tests/./unit',
    'tests//unit', 'tests/unit/', 'tests/fi:xtures', 'tests∕unit',
    'tests⧵unit', 'tests﹨unit', 'tests∖unit', 'te\u0301sts/unit',
  ]) {
    const document = representativeTestSpec();
    document.cases[0].command.working_directory = workingDirectory;
    assert.throws(
      () => checkInstructionExample(document, 'ready', context()),
      /working_directory/,
      workingDirectory,
    );
  }

  for (const [codePoint, separator] of UNICODE_SEPARATOR_CONFUSABLE_CASES) {
    const document = representativeTestSpec();
    document.cases[0].command.working_directory = `tests${separator}unit`;
    assert.throws(
      () => checkInstructionExample(document, 'ready', context()),
      /Unicode separator confusable/,
      `Command.working_directory ${codePoint}`,
    );
  }
});

test('checker rejects fabricated or mismatched Evidence source kinds', () => {
  const fabricated = representativeTestSpec();
  fabricated.evidence_sources[0].kind = 'fabricated';
  assert.throws(
    () => checkInstructionExample(fabricated, 'ready', context()),
    /invalid Evidence source kind: fabricated/,
  );

  const mismatched = representativeTestSpec();
  mismatched.evidence_sources[0].kind = 'architecture';
  assert.throws(
    () => checkInstructionExample(mismatched, 'ready', context()),
    /Evidence source kind must equal upstream artifact_type/,
  );
});

test('checker rejects missing failure and concurrency coverage', () => {
  for (const domain of ['failure_branches', 'concurrency_rules']) {
    const document = representativeTestSpec();
    document.coverage[domain][0].case_ids = [];

    assert.throws(
      () => checkInstructionExample(document, 'ready', context()),
      new RegExp(`missing ${domain} coverage`),
    );
  }
});

test('checker rejects ambiguous naked and incomplete cross-artifact references', () => {
  const ambiguous = representativeTestSpec();
  ambiguous.cases[0].behavior_refs = ['BEH-000001'];
  assert.throws(
    () => checkInstructionExample(ambiguous, 'ready', context()),
    /Test case\.behavior_refs item must be a plain object/,
  );

  const incomplete = representativeTestSpec();
  incomplete.cases[0].behavior_refs = [{ record_id: 'BEH-000001' }];
  assert.throws(
    () => checkInstructionExample(incomplete, 'ready', context()),
    /Test case\.behavior_refs item exact keys/,
  );

  const incompleteOracle = representativeTestSpec();
  delete incompleteOracle.cases[0].oracle.expected;
  assert.throws(
    () => checkInstructionExample(incompleteOracle, 'ready', context()),
    /Oracle exact keys/,
  );
});

test('checker rejects a record qualified with the wrong upstream artifact', () => {
  const document = representativeTestSpec();
  document.cases[1].failure_branch_refs[0] =
    qualified('DLD-SYS-001', 'FBR-000001');

  assert.throws(
    () => checkInstructionExample(document, 'ready', context()),
    /wrong artifact type for qualified reference: Test case\.failure_branch_refs/,
  );
});

test('checker rejects wrong-kind and dangling qualified records', () => {
  const wrongKind = representativeTestSpec();
  wrongKind.cases[0].behavior_refs = [qualified('DLD-SYS-001', 'ERR-000001')];
  assert.throws(
    () => checkInstructionExample(wrongKind, 'ready', context()),
    /wrong-kind reference: Test case\.behavior_refs/,
  );

  const dangling = representativeTestSpec();
  dangling.cases[0].behavior_refs = [qualified('DLD-SYS-001', 'BEH-999999')];
  assert.throws(
    () => checkInstructionExample(dangling, 'ready', context()),
    /wrong artifact or dangling record: Test case\.behavior_refs/,
  );
});

test('checker binds well-formed upstream and Evidence hashes to current hashes', () => {
  const oracleAuthorityMismatch = representativeTestSpec();
  oracleAuthorityMismatch.upstream_artifacts[1].content_hash = hash('9');
  assert.throws(
    () => checkInstructionExample(oracleAuthorityMismatch, 'ready', context()),
    /upstream current hash mismatch: REQ-SYS-001/,
  );

  const upstreamMismatch = representativeTestSpec();
  upstreamMismatch.upstream_artifacts
    .find(({ artifact_id }) => artifact_id === 'DLD-SYS-001')
    .content_hash = hash('9');
  assert.throws(
    () => checkInstructionExample(upstreamMismatch, 'ready', context()),
    /upstream current hash mismatch: DLD-SYS-001/,
  );

  const evidenceMismatch = representativeTestSpec();
  evidenceMismatch.evidence_sources[4].content_hash = hash('9');
  assert.throws(
    () => checkInstructionExample(evidenceMismatch, 'ready', context()),
    /Evidence source current hash mismatch: SRC-000005/,
  );
});

test('same local ID in two upstream artifacts resolves by the exact pair', () => {
  const document = representativeTestSpec();
  assert.equal(document.coverage.behaviors.length, 2);
  assert.equal(document.coverage.behaviors[0].upstream_ref.record_id, 'BEH-000001');
  assert.equal(document.coverage.behaviors[1].upstream_ref.record_id, 'BEH-000001');
  assert.notEqual(
    document.coverage.behaviors[0].upstream_ref.artifact_id,
    document.coverage.behaviors[1].upstream_ref.artifact_id,
  );
  assert.equal(checkInstructionExample(document, 'ready', context()), true);

  document.cases[2].behavior_refs = [qualified('DLD-SYS-001', 'BEH-000001')];
  assert.throws(
    () => checkInstructionExample(document, 'ready', context()),
    /coverage mismatch: behaviors\/DLD-AUX-001\/BEH-000001\/TCS-000003/,
  );
});

test('checker rejects duplicate IDs, coverage mismatch, and ID reuse', () => {
  const duplicate = representativeTestSpec();
  duplicate.cases[1].case_id = duplicate.cases[0].case_id;
  duplicate.cases[1].red_observation.assertion_id =
    duplicate.cases[0].red_observation.assertion_id;
  assert.throws(
    () => checkInstructionExample(duplicate, 'ready', context()),
    /duplicate active ID/,
  );

  const mismatch = representativeTestSpec();
  mismatch.coverage.behaviors[0].case_ids = ['TCS-000001', 'TCS-000002'];
  assert.throws(
    () => checkInstructionExample(mismatch, 'ready', context()),
    /coverage mismatch: behaviors\/DLD-SYS-001\/BEH-000001\/TCS-000003/,
  );

  const reused = representativeTestSpec();
  reused.id_ledger.retired_ids = ['TCS-000001'];
  assert.throws(
    () => checkInstructionExample(reused, 'ready', context()),
    /ID reuse: TCS-000001/,
  );
});

test('coverage domain is derived from selected full-Markdown Projection v1 receipts', async () => {
  const additions = [
    ['DLD-SYS-001', 'BEH-000002', 'behavior', 'behaviors'],
    ['HLD-SYS-001', 'FBR-000002', 'failure-branch', 'failure_branches'],
    ['DLD-SYS-001', 'ERR-000002', 'error-mapping', 'failure_branches'],
    ['DLD-SYS-001', 'CON-000002', 'concurrency-rule', 'concurrency_rules'],
    ['DLD-SYS-001', 'SEC-000002', 'security-boundary', 'security_boundaries'],
    ['DLD-SYS-001', 'MIG-000002', 'migration-rule', 'migration_rules'],
    ['DLD-SYS-001', 'TXN-000002', 'transaction-rule', 'rollback_rules'],
  ];
  for (const [artifactId, recordId, kind, domain] of additions) {
    const document = representativeTestSpec();
    const expandedAuthority = await stableTestAuthority({
      addition: { artifactId, recordId, kind },
    });
    const model = context({ authoringContext: expandedAuthority.authoringContext });
    assert.ok(!Object.hasOwn(model, 'coverageRefs'), 'parallel coverageRefs must not exist');
    bindDocumentHash(document, expandedAuthority.authoringContext, artifactId);

    assert.throws(
      () => checkInstructionExample(document, 'ready', model),
      new RegExp(`missing ${domain} coverage entry: ${artifactId}/${recordId}`),
      `${artifactId}/${recordId}`,
    );
  }

  const forgedParallelInventory = context();
  forgedParallelInventory.coverageRefs = Object.fromEntries(
    Object.keys(COVERAGE_RELATION.domains).map((domain) => [domain, []]),
  );
  assert.equal(
    checkInstructionExample(
      representativeTestSpec(),
      'ready',
      forgedParallelInventory,
    ),
    true,
    'candidate parallel coverage inventory must have no authority',
  );

  const model = context();
  const derived = deriveCoverageRefs(
    authoritativeProjectionRows(model),
    representativeTestSpec().upstream_artifacts,
  );
  const architectureProjection = model.authoringContext.ordered_projections
    .find(({ artifact_id }) => artifact_id === 'ARCH-SYS-001').projection;
  assert.ok(
    Object.hasOwn(
      architectureProjection.records,
      'SEC-000001',
    ),
    'fixture must include an Architecture security-boundary record',
  );
  assert.deepEqual(derived.security_boundaries, [
    qualified('DLD-SYS-001', 'SEC-000001'),
  ]);
});

test('upstreams require full registered Markdown hashes and projector-issued receipts', async () => {
  const fixture = baseAuthority.fixtures.get('DLD-SYS-001');
  assert.throws(
    () => projectRegisteredArtifact({
      sourceBytes: Buffer.concat([Buffer.from(fixture.bytes), Buffer.from('\n')]),
      manifestNodeSnapshot: fixture.node,
      manifestProjectId: fixture.manifest.project_id,
    }),
    /Full Markdown content hash does not match registered authority/,
  );

  const forgedReceiptModel = context({
    authoringContext: structuredClone(baseAuthority.authoringContext),
  });
  assert.throws(
    () => checkInstructionExample(
      representativeTestSpec(),
      'ready',
      forgedReceiptModel,
    ),
    /exact object returned by public createStableAuthoringContext/,
  );

  const duplicateMachine = machineFixture('detailed-design');
  const duplicateJson = JSON.stringify(duplicateMachine, null, 2)
    .replace('{\n', '{\n  "schema_version": "1.0",\n');
  const duplicateFixture = registeredFixture('detailed-design', {
    machine: duplicateMachine,
    machineJson: duplicateJson,
  });
  assert.throws(
    () => projectRegisteredArtifact({
      sourceBytes: duplicateFixture.bytes,
      manifestNodeSnapshot: duplicateFixture.node,
      manifestProjectId: duplicateFixture.manifest.project_id,
    }),
    /Machine JSON contains a duplicate object key/,
  );

  for (const rawValue of ['"\\ud800"', '1e400']) {
    const profile = machineFixture('project-profile');
    const machineJson = JSON.stringify(profile, null, 2)
      .replace('"existing"', rawValue);
    const invalidFixture = registeredFixture('project-profile', {
      machine: profile,
      machineJson,
    });
    assert.throws(
      () => projectRegisteredArtifact({
        sourceBytes: invalidFixture.bytes,
        manifestNodeSnapshot: invalidFixture.node,
        manifestProjectId: invalidFixture.manifest.project_id,
      }),
      /Machine JSON is invalid|valid Unicode|finite/,
    );
  }

  const unicodeDocument = representativeTestSpec();
  const unicodeAuthority = await stableTestAuthority({ unicodeProfile: true });
  const unicodeModel = context({ authoringContext: unicodeAuthority.authoringContext });
  bindDocumentHash(unicodeDocument, unicodeAuthority.authoringContext, 'PROF-SYS-001');
  assert.equal(
    checkInstructionExample(unicodeDocument, 'ready', unicodeModel),
    true,
    'valid Unicode scalar values must remain projectable',
  );
});

test('working directories reject Windows drive designators', () => {
  for (const workingDirectory of ['C:/outside/repo', 'c:/outside/repo', 'C:outside']) {
    const document = representativeTestSpec();
    document.cases[0].command.working_directory = workingDirectory;
    assert.throws(
      () => checkInstructionExample(document, 'ready', context()),
      /working_directory must be repository-relative/,
      workingDirectory,
    );
  }
});

test('projected Markdown rejects complete unknown or malformed owned-record IDs', () => {
  for (const recordId of ['XYZ-000001', 'SEC-x']) {
    const machine = machineFixture('detailed-design');
    machine.security_changes[0].security_id = recordId;
    const fixture = registeredFixture('detailed-design', { machine });
    assert.throws(
      () => projectRegisteredArtifact({
        sourceBytes: fixture.bytes,
        manifestNodeSnapshot: fixture.node,
        manifestProjectId: fixture.manifest.project_id,
      }),
      /Owned record identity has a wrong prefix or container/,
      recordId,
    );
  }
});

test('Requirement projections and qualified refs use artifact-level identity', () => {
  const document = representativeTestSpec();
  const model = context();
  for (const testCase of document.cases) {
    testCase.requirement_refs = [
      ...testCase.requirement_refs,
      qualified('REQ-SYS-001', 'REQ-OTH-001'),
    ];
  }
  document.coverage.requirements.push({
    upstream_ref: qualified('REQ-SYS-001', 'REQ-OTH-001'),
    case_ids: document.cases.map(({ case_id }) => case_id),
  });

  assert.throws(
    () => checkInstructionExample(document, 'ready', model),
    /Requirement record_id must equal artifact_id: REQ-SYS-001\/REQ-OTH-001/,
  );

  const requirements = requirementsDocument({
    includeQuality: true,
    includeUncertainty: true,
    requirementId: 'REQ-SYS-001',
  });
  requirements.requirements.push({
    ...structuredClone(requirements.requirements[0]),
    requirement_id: 'REQ-OTH-001',
  });
  const invalidFixture = registeredFixture('requirements', {
    artifactId: 'REQ-SYS-001',
    machine: requirements,
    effectiveStatus: 'approved',
  });
  assert.throws(
    () => projectRegisteredArtifact({
      sourceBytes: invalidFixture.bytes,
      manifestNodeSnapshot: invalidFixture.node,
      manifestProjectId: invalidFixture.manifest.project_id,
    }),
    /requirements must contain exactly one requirement/,
  );
});

test('blocker resolution owners must resolve to an actual Architecture Actor', () => {
  const document = representativeTestSpec();
  const model = context();
  document.blocking_unknowns = [{
    unknown_id: 'UNK-000001',
    question: 'Who approves the unresolved test boundary?',
    evidence_needed: 'Architecture Actor decision',
    affected_case_ids: ['TCS-000001'],
    resolution_owner: qualified('ARCH-SYS-001', 'QLT-000001'),
    source_refs: ['SRC-000003'],
    requirement_refs: [qualified('REQ-SYS-001', 'REQ-SYS-001')],
  }];
  document.id_ledger.high_water_marks.UNK = 1;

  assert.throws(
    () => checkInstructionExample(document, 'blocked', model),
    /wrong-kind reference: Blocking unknown\.resolution_owner/,
  );

  const upstreamById = new Map(
    representativeTestSpec().upstream_artifacts
      .map((upstream) => [upstream.artifact_id, upstream]),
  );
  assert.throws(
    () => resolveQualified(
      qualified('ARCH-SYS-001', 'QLT-000001'),
      'Blocking unknown.resolution_owner',
      upstreamById,
      authoritativeProjectionRows(model),
    ),
    /wrong-kind reference: Blocking unknown\.resolution_owner/,
  );
});
