import assert from 'node:assert/strict';
import test from 'node:test';

import {
  assertRequirementsApprovalReadySource,
  assertValidRequirementsArtifactSource,
  parseRequirements,
  validateRequirements,
} from '../../lib/requirements.mjs';
import {
  requirementsDocument,
  sourceRef,
} from '../helpers/requirements-v38.mjs';

function machineSource(document) {
  return [
    '# Requirements',
    '',
    '## Machine Requirements',
    '',
    '```json',
    JSON.stringify(document, null, 2),
    '```',
    '',
  ].join('\n');
}

function artifactSource(document, overrides = {}) {
  const attributes = {
    schema_version: '1.0',
    artifact_id: document.requirements[0].requirement_id,
    artifact_type: 'requirements',
    project_id: 'orders',
    status: 'approval-required',
    depends_on: ['PROF-SYS-001'],
    satisfies: [],
    verified_by: [],
    implemented_by: [],
    supersedes: [],
    ...overrides,
  };
  return [
    '---',
    ...Object.entries(attributes).map(
      ([key, value]) => `${key}: ${JSON.stringify(value)}`,
    ),
    '---',
    machineSource(document),
  ].join('\n');
}

test('parses exactly one Machine Requirements JSON block', () => {
  const value = requirementsDocument();
  const source = machineSource(value);
  assert.deepEqual(parseRequirements(source), value);
  assert.throws(
    () => parseRequirements(`${source}${source}`),
    /exactly one Machine Requirements JSON block/,
  );
  assert.throws(
    () => parseRequirements('## Machine Requirements\n\n```json\n{\n```'),
    /invalid/,
  );
});

test('accepts schema 3.8 with null or one local quality node', () => {
  assert.deepEqual(validateRequirements(requirementsDocument()), []);
  assert.deepEqual(
    validateRequirements(requirementsDocument({
      includeQuality: true,
      includeUncertainty: true,
    })),
    [],
  );
});

test('older schemas, prose leaves, display text, and side tables fail closed', () => {
  for (const version of ['1.0', '2.0', '3.1', '3.2', '3.7']) {
    const value = requirementsDocument();
    value.schema_version = version;
    assert.match(validateRequirements(value).join('\n'), /3\.8/);
  }
  for (const mutate of [
    (value) => { value.semantic_declarations = []; },
    (value) => { value.goals[0].text = 'The system reports a result'; },
    (value) => { value.goals[0].display_text = 'The system reports a result'; },
    (value) => { value.requirements[0].statement = 'The system reports a result'; },
  ]) {
    const value = requirementsDocument();
    mutate(value);
    assert.notDeepEqual(validateRequirements(value), []);
  }
});

test('frames use exact closed fields and ID-only catalog references', () => {
  const value = requirementsDocument();
  assert.deepEqual(Object.keys(value.goals[0]).sort(), [
    'object',
    'predicate',
    'qualifiers',
    'semantic_classification',
    'source_refs',
    'source_state',
    'subject',
  ]);
  assert.equal(value.goals[0].subject, 'RQS-000001');
  assert.deepEqual(
    Object.keys(value.concept_catalog['RQS-000001']).sort(),
    ['canonical_label', 'concept_kind', 'source_refs', 'source_state'],
  );
  for (const mutate of [
    (frame) => { delete frame.predicate; },
    (frame) => { frame.extra = true; },
    (frame) => { frame.subject = { concept_id: 'RQS-000001' }; },
    (frame) => { frame.object = ['OUT-000001']; },
  ]) {
    const invalid = requirementsDocument();
    mutate(invalid.goals[0]);
    assert.notDeepEqual(validateRequirements(invalid), []);
  }
});

test('field classification, resolved concept kind, predicate, and source state are local', () => {
  for (const mutate of [
    (value) => { value.goals[0].semantic_classification = 'actor'; },
    (value) => { value.goals[0].subject = 'OUT-000001'; },
    (value) => { value.goals[0].predicate.lemma = 'acts_as'; },
    (value) => { value.non_goals[0].predicate.polarity = 'positive'; },
    (value) => { value.requirements[0].actor.object = 'OUT-000001'; },
    (value) => {
      value.blocking_questions['BQ-ORD-001'].question.source_state = 'approved';
    },
  ]) {
    const value = requirementsDocument({
      includeQuality: true,
      includeUncertainty: true,
    });
    mutate(value);
    assert.notDeepEqual(validateRequirements(value), []);
  }
});

test('catalog identifiers and correlated source references reject phrases and secrets', () => {
  const valid = requirementsDocument();
  valid.goals[0].object = 'UNK-000001';
  valid.goals[0].source_refs = [sourceRef('profile', 'PRF-999999')];
  assert.deepEqual(validateRequirements(valid), []);

  for (const mutate of [
    (value) => { value.goals[0].object = 'aws_s3'; },
    (value) => { value.goals[0].object = 'OUT-０００００１'; },
    (value) => { value.goals[0].source_refs = ['scenario:v28']; },
    (value) => {
      value.goals[0].source_refs = ['Bearer abcdefghijklmnop'];
    },
    (value) => {
      value.goals[0].source_refs = [{
        kind: 'scenario',
        source_id: 'SCN-000001',
        label: 'hidden',
      }];
    },
  ]) {
    const invalid = requirementsDocument();
    mutate(invalid);
    assert.notDeepEqual(validateRequirements(invalid), []);
  }
});

test('quality and measurement form one inseparable local node', () => {
  const measured = requirementsDocument({ includeQuality: true });
  assert.deepEqual(validateRequirements(measured), []);

  for (const mutate of [
    (value) => { delete value.requirements[0].quality; },
    (value) => { value.requirements[0].quality = [value.requirements[0].quality]; },
    (value) => { delete value.requirements[0].quality.measurement; },
    (value) => {
      value.requirements[0].constraints.push({
        kind: 'quality',
        attribute: 'response_time',
      });
    },
    (value) => { value.global_constraints[0].semantic_classification = 'quality_claim'; },
  ]) {
    const invalid = requirementsDocument({ includeQuality: true });
    mutate(invalid);
    assert.notDeepEqual(validateRequirements(invalid), []);
  }
});

test('conditions and temporal relations embed ID-only local operands', () => {
  const value = requirementsDocument({ includeQuality: true });
  value.goals[0].qualifiers.push({
    qualifier_kind: 'condition',
    relation: 'if',
    condition: {
      subject: 'STA-000001',
      operator: 'is',
      object: 'STA-000004',
    },
  }, {
    qualifier_kind: 'temporal',
    relation: 'after',
    event: 'EVT-000001',
  });
  assert.deepEqual(validateRequirements(value), []);

  for (const qualifier of [
    { qualifier_kind: 'condition_ref', reference: 'REQ-ORD-001' },
    {
      qualifier_kind: 'temporal_ref',
      relation: 'after',
      reference: 'REQ-ORD-001',
    },
    {
      qualifier_kind: 'condition',
      relation: 'if',
      condition: { operator: 'is' },
    },
  ]) {
    const invalid = requirementsDocument();
    invalid.goals[0].qualifiers = [qualifier];
    assert.notDeepEqual(validateRequirements(invalid), []);
  }
});

test('exact-width node IDs and one Requirement are enforced locally', () => {
  const invalidId = requirementsDocument({ includeUncertainty: true });
  invalidId.requirements[0].requirement_id = 'REQ-AWS3-001';
  assert.match(validateRequirements(invalidId).join('\n'), /requirement_id/);

  const duplicate = requirementsDocument();
  duplicate.requirements.push(structuredClone(duplicate.requirements[0]));
  assert.match(validateRequirements(duplicate).join('\n'), /exactly one/);

  const danglingResolution = requirementsDocument({ includeUncertainty: true });
  danglingResolution.blocking_questions['BQ-ORD-001'].resolves = ['REQ-ORD-999'];
  assert.match(
    validateRequirements(danglingResolution).join('\n'),
    /registered Requirement or assumption/,
  );

  const assumptionResolution = requirementsDocument({ includeUncertainty: true });
  assumptionResolution.blocking_questions['BQ-ORD-001'].resolves = [
    'ASM-ORD-001',
  ];
  assert.deepEqual(validateRequirements(assumptionResolution), []);

  const duplicateResolution = requirementsDocument({ includeUncertainty: true });
  duplicateResolution.blocking_questions['BQ-ORD-001'].resolves = [
    'REQ-ORD-001',
    'REQ-ORD-001',
  ];
  assert.match(validateRequirements(duplicateResolution).join('\n'), /duplicate/);
});

test('frontmatter remains envelope 1.0 and binds the sole node ID', () => {
  const value = requirementsDocument();
  assert.doesNotThrow(
    () => assertValidRequirementsArtifactSource(artifactSource(value)),
  );
  assert.throws(
    () => assertValidRequirementsArtifactSource(
      artifactSource(value, { schema_version: '3.2' }),
    ),
    /frontmatter/,
  );
  assert.throws(
    () => assertValidRequirementsArtifactSource(
      artifactSource(value, { artifact_id: 'REQ-ORD-999' }),
    ),
    /sole requirement_id/,
  );
});

test('approval readiness rejects blockers and accepts resolved documents', () => {
  const blocked = requirementsDocument({
    blocking: true,
    includeUncertainty: true,
  });
  assert.throws(
    () => assertRequirementsApprovalReadySource(machineSource(blocked)),
    /approval blocked/,
  );
  assert.doesNotThrow(
    () => assertRequirementsApprovalReadySource(
      machineSource(requirementsDocument()),
    ),
  );
});
