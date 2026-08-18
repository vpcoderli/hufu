import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import Ajv2020 from 'ajv/dist/2020.js';

import {
  validateRequirements,
} from '../../lib/requirements.mjs';
import {
  catalogEntry,
  requirementsDocument,
} from '../helpers/requirements-v37.mjs';

const schema = JSON.parse(await readFile(
  new URL('../../schemas/requirements.schema.json', import.meta.url),
  'utf8',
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

function assertLocalReject(mutate, name) {
  const document = canonical();
  mutate(document);
  assert.equal(validateSchema(document), false, `schema:${name}`);
  assert.notDeepEqual(validateRequirements(document), [], `runtime:${name}`);
}

test('schema 3.7 canonical strings pass both required layers', () => {
  const document = canonical();
  assert.equal(validateSchema(document), true, JSON.stringify(
    validateSchema.errors,
  ));
  assert.deepEqual(validateRequirements(document), []);
  assert.equal(document.schema_version, '3.7');
});

test('canonical_label is exactly one one-or-two-segment string', () => {
  const document = canonical();
  assert.equal(
    document.concept_catalog['RQS-000001'].canonical_label,
    'cancellation_request',
  );
  document.concept_catalog['ACT-000001'].canonical_label = 'customer';
  assert.equal(validateSchema(document), true);
  assert.deepEqual(validateRequirements(document), []);

  for (const [name, label] of [
    ['array', [{ lexeme: 'customer', lexical_class: 'noun' }]],
    ['old-object', { modifier: null, head: 'customer' }],
    ['extra-third-token', 'customer_deletes_order'],
    ['uppercase', 'Customer'],
    ['empty-segment', 'customer__request'],
  ]) {
    assertLocalReject((d) => {
      d.concept_catalog['ACT-000001'].canonical_label = label;
    }, name);
  }
});

test('Schema and runtime reject reviewed grammar, verbs, technology, and secret prefixes', () => {
  const denied = [
    'and',
    'unless',
    'produces',
    'delete',
    'deletes',
    'rabbit',
    'mq',
    'node',
    'js',
    'docker',
    'bearer',
    'authorization',
    'token',
    'secret',
    'password',
    'credential',
    'private',
    'ssh',
    'sk',
    'pk',
  ];
  for (const token of denied) {
    assertLocalReject((document) => {
      document.concept_catalog['ACT-000001'].canonical_label = token;
    }, token);
  }
});

test('formal split verb, technology, and secret labels fail closed', () => {
  for (const [name, label] of [
    ['customer-deletes-order', 'customer_deletes_order'],
    ['rabbit-mq', 'rabbit_mq'],
    ['bearer-abcd', 'bearer_abcd'],
    ['pro-duces', 'pro_duces'],
    ['bear-er', 'bear_er'],
    ['to-ken', 'to_ken'],
    ['pri-vate', 'pri_vate'],
  ]) {
    assertLocalReject((document) => {
      document.concept_catalog['ACT-000001'].canonical_label = label;
    }, name);
  }
});

test('runtime scans visible-space, underscore, and compact label forms', () => {
  const document = canonical();
  document.concept_catalog['ACT-000001'].canonical_label = 'post_gres';
  assert.equal(validateSchema(document), false);
  assert.match(
    validateRequirements(document).join('\n'),
    /known technology|canonical_label/i,
  );
});

test('global label uniqueness uses canonical string only', () => {
  const document = canonical();
  document.concept_catalog['ACT-000099'] = catalogEntry(
    'actor',
    ['customer'],
    {
      sourceState: 'approved',
      sourceRefs: [{ kind: 'approved', source_id: 'APR-000099' }],
    },
  );
  document.requirements[0].actor.object = 'ACT-000099';
  assert.equal(validateSchema(document), true);
  assert.match(
    validateRequirements(document).join('\n'),
    /duplicate canonical label.*customer/i,
  );
});
