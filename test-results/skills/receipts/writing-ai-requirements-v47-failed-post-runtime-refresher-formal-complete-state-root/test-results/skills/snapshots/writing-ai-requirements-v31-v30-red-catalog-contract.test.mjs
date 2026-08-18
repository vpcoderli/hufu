import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import Ajv2020 from 'ajv/dist/2020.js';

import {
  catalogEntry,
  requirementsDocument,
  sourceRef,
} from '../helpers/requirements-v30.mjs';
import {
  validateRequirements,
} from '../../lib/requirements.mjs';

const schema = JSON.parse(await readFile(
  new URL('../../schemas/requirements.schema.json', import.meta.url),
));
const validateSchema = new Ajv2020({
  allErrors: true,
  strict: false,
}).compile(schema);

function canonical() {
  return requirementsDocument({
    includeQuality: true,
    includeUncertainty: true,
  });
}

function assertStructuralAccepted(value, id) {
  const accepted = validateSchema(value);
  const summary = (validateSchema.errors ?? [])
    .slice(0, 3)
    .map((error) => `${error.instancePath}:${error.message}`)
    .join('|');
  assert.equal(
    accepted,
    true,
    `${id}:${summary}`,
  );
}

function assertStructuralRejected(value, id) {
  assert.equal(validateSchema(value), false, id);
}

function assertRuntimeAccepted(value, id) {
  assert.deepEqual(validateRequirements(value), [], id);
}

function runtimeErrors(value) {
  return validateRequirements(value).join('\n');
}

test('schema 3.3 canonical catalog artifact passes both required layers', () => {
  const value = canonical();
  assert.equal(value.schema_version, '3.3');
  assert.equal(Array.isArray(value.concept_catalog), false);
  assert.equal(Object.keys(value.requirements).length, 1);
  assertStructuralAccepted(value, 'canonical-structural');
  assertRuntimeAccepted(value, 'canonical-graph');
});

test('catalog ID prefix directly matches its closed concept kind', () => {
  const valid = canonical();
  assert.deepEqual(valid.concept_catalog['RQS-000001'], {
    concept_kind: 'request',
    canonical_label: [
      { lexeme: 'cancellation', lexical_class: 'noun' },
      { lexeme: 'request', lexical_class: 'noun' },
    ],
    source_state: 'approved',
    source_refs: [
      { kind: 'scenario', source_id: 'SCN-000001' },
    ],
  });
  assertStructuralAccepted(valid, 'catalog-baseline');

  for (const [id, mutate] of [
    ['wrong-prefix-kind', (value) => {
      value.concept_catalog['RQS-000001'].concept_kind = 'outcome';
    }],
    ['generic-cpt-key', (value) => {
      value.concept_catalog['CPT-000001'] =
        value.concept_catalog['RQS-000001'];
      delete value.concept_catalog['RQS-000001'];
    }],
    ['short-id', (value) => {
      value.concept_catalog['ACT-00001'] =
        value.concept_catalog['ACT-000001'];
      delete value.concept_catalog['ACT-000001'];
    }],
    ['unicode-digits', (value) => {
      value.concept_catalog['ACT-０００００１'] =
        value.concept_catalog['ACT-000001'];
      delete value.concept_catalog['ACT-000001'];
    }],
    ['extra-entry-field', (value) => {
      value.concept_catalog['ACT-000001'].alias = 'customer';
    }],
  ]) {
    const value = canonical();
    mutate(value);
    assertStructuralRejected(value, id);
  }
});

test('canonical labels are one-to-six closed noun or adjective lexemes', () => {
  assertStructuralAccepted(canonical(), 'label-baseline');
  for (const [id, mutate] of [
    ['empty-label', (value) => {
      value.concept_catalog['ACT-000001'].canonical_label = [];
    }],
    ['seven-items', (value) => {
      value.concept_catalog['ACT-000001'].canonical_label =
        Array.from({ length: 7 }, (_, index) => ({
          lexeme: `label${index}`,
          lexical_class: 'noun',
        }));
    }],
    ['underscore-phrase', (value) => {
      value.concept_catalog['ACT-000001']
        .canonical_label[0].lexeme = 'customer_request';
    }],
    ['unicode', (value) => {
      value.concept_catalog['ACT-000001']
        .canonical_label[0].lexeme = 'ｃustomer';
    }],
    ['verb-class', (value) => {
      value.concept_catalog['ACT-000001']
        .canonical_label[0].lexical_class = 'verb';
    }],
    ['extra-token-field', (value) => {
      value.concept_catalog['ACT-000001']
        .canonical_label[0].meaning = 'human';
    }],
  ]) {
    const value = canonical();
    mutate(value);
    assertStructuralRejected(value, id);
  }
});

test('labels reject grammar, predicates, conditions, and reviewed technology', () => {
  assertStructuralAccepted(canonical(), 'forbidden-label-baseline');
  for (const lexeme of [
    'and',
    'if',
    'unless',
    'before',
    'produces',
    'requires',
    'initiates',
    'postgres',
    'kubernetes',
    'k8s',
    'aws',
    's3',
  ]) {
    const value = canonical();
    value.concept_catalog['ACT-000001']
      .canonical_label[0].lexeme = lexeme;
    assertStructuralRejected(value, lexeme);
  }
});

test('source kind and identity prefixes correlate and arrays are unique', () => {
  const valid = canonical();
  valid.concept_catalog['ACT-000001'].source_refs = [
    sourceRef('observed', 'OBS-000001'),
    sourceRef('approved', 'APR-000001'),
    sourceRef('scenario', 'SCN-000001'),
    sourceRef('profile', 'PRF-000001'),
  ];
  assertStructuralAccepted(valid, 'four-source-kinds');

  for (const [id, refs] of [
    ['kind-prefix-mismatch', [sourceRef('observed', 'SCN-000001')]],
    ['generic-source-id', [sourceRef('scenario', 'SRC-000001')]],
    ['duplicate-source', [
      sourceRef('scenario', 'SCN-000001'),
      sourceRef('scenario', 'SCN-000001'),
    ]],
    ['empty-source', []],
  ]) {
    const value = canonical();
    value.goals[0].source_refs = refs;
    assertStructuralRejected(value, id);
  }
});

test('terminology assumptions and questions are identity-keyed maps', () => {
  const value = canonical();
  assert.deepEqual(Object.keys(value.terminology), ['TRM-000001']);
  assert.deepEqual(Object.keys(value.assumptions), ['ASM-ORD-001']);
  assert.deepEqual(Object.keys(value.blocking_questions), ['BQ-ORD-001']);
  assert.equal(
    Object.hasOwn(value.terminology['TRM-000001'], 'term_id'),
    false,
  );
  assert.equal(
    Object.hasOwn(value.assumptions['ASM-ORD-001'], 'assumption_id'),
    false,
  );
  assert.equal(
    Object.hasOwn(
      value.blocking_questions['BQ-ORD-001'],
      'question_id',
    ),
    false,
  );
  assertStructuralAccepted(value, 'identity-maps');

  for (const [collection, invalidId] of [
    ['terminology', 'TRM-00001'],
    ['assumptions', 'ASM-ORD-0001'],
    ['blocking_questions', 'BQ-ＯＲＤ-001'],
  ]) {
    const invalid = canonical();
    const [key] = Object.keys(invalid[collection]);
    invalid[collection][invalidId] = invalid[collection][key];
    delete invalid[collection][key];
    assertStructuralRejected(invalid, `${collection}-key`);
  }
});

test('quality is null or one exact kind-quality node with no claim', () => {
  const withoutQuality = requirementsDocument({
    includeUncertainty: true,
  });
  const withQuality = canonical();
  assert.equal(withoutQuality.requirements[0].quality, null);
  assert.equal(withQuality.requirements[0].quality.kind, 'quality');
  assert.equal(
    Object.hasOwn(withQuality.requirements[0].quality, 'claim'),
    false,
  );
  assertStructuralAccepted(withoutQuality, 'quality-null');
  assertRuntimeAccepted(withoutQuality, 'quality-null-runtime');
  assertStructuralAccepted(withQuality, 'quality-node');
  assertRuntimeAccepted(withQuality, 'quality-node-runtime');

  for (const [id, mutate] of [
    ['missing-kind', (value) => {
      delete value.requirements[0].quality.kind;
    }],
    ['wrong-kind', (value) => {
      value.requirements[0].quality.kind = 'quality_claim';
    }],
    ['claim-property', (value) => {
      value.requirements[0].quality.claim = 'QLT-000001';
    }],
    ['quality-array', (value) => {
      value.requirements[0].quality = [value.requirements[0].quality];
    }],
  ]) {
    const value = canonical();
    mutate(value);
    assertStructuralRejected(value, id);
  }
});

test('well-shaped dangling references expose the intentional validation layers', () => {
  const value = canonical();
  value.goals[0].subject = 'RQS-999999';
  assertStructuralAccepted(value, 'dangling-is-structurally-valid');
  assert.match(runtimeErrors(value), /RQS-999999.*catalog|catalog.*RQS-999999/i);
});

test('runtime graph audit enforces field kinds, no orphans, and unique meaning', () => {
  const wrongKind = canonical();
  wrongKind.goals[0].subject = 'OUT-000001';
  assertStructuralAccepted(wrongKind, 'wrong-kind-structural');
  assert.match(runtimeErrors(wrongKind), /subject.*request|kind.*subject/i);

  const orphan = canonical();
  orphan.concept_catalog['MET-000099'] =
    catalogEntry('metric', ['orphan', 'metric']);
  assertStructuralAccepted(orphan, 'orphan-structural');
  assert.match(runtimeErrors(orphan), /MET-000099.*unused|unused.*MET-000099/i);

  const duplicateMeaning = canonical();
  duplicateMeaning.concept_catalog['OUT-000099'] =
    structuredClone(duplicateMeaning.concept_catalog['OUT-000001']);
  duplicateMeaning.goals[0].object = 'OUT-000099';
  assertStructuralAccepted(duplicateMeaning, 'duplicate-label-structural');
  assert.match(
    runtimeErrors(duplicateMeaning),
    /canonical.label.*duplicate|duplicate.*canonical.label/i,
  );
});

test('frame and qualifier references never repeat kind or label', () => {
  const value = canonical();
  assert.equal(typeof value.goals[0].subject, 'string');
  assert.equal(typeof value.goals[0].object, 'string');
  value.goals[0].qualifiers = [{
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
  }];
  assertStructuralAccepted(value, 'id-only-qualifiers');
  assertRuntimeAccepted(value, 'id-only-qualifiers-runtime');
});
