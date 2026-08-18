import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import Ajv2020 from 'ajv/dist/2020.js';

import {
  parseRequirements,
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

function assertRejectsBoth(label, name = label) {
  const document = canonical();
  document.concept_catalog['ACT-000001'].canonical_label = label;
  assert.equal(validateSchema(document), false, `schema:${name}`);
  assert.notDeepEqual(validateRequirements(document), [], `runtime:${name}`);
}

test('schema 3.7 accepts one canonical string with at most two segments', () => {
  const document = canonical();
  assert.equal(document.schema_version, '3.7');
  assert.equal(
    document.concept_catalog['RQS-000001'].canonical_label,
    'cancellation_request',
  );
  assert.equal(validateSchema(document), true, JSON.stringify(
    validateSchema.errors,
  ));
  assert.deepEqual(validateRequirements(document), []);

  document.concept_catalog['ACT-000001'].canonical_label = 'customer';
  assert.equal(validateSchema(document), true);
  assert.deepEqual(validateRequirements(document), []);
});

test('canonical_label has no composable metadata or third segment', () => {
  for (const [name, label] of [
    ['old-object', { modifier: 'cancellation', head: 'request' }],
    ['old-array', [{ lexeme: 'customer', lexical_class: 'noun' }]],
    ['three-segments', 'customer_cancellation_request'],
    ['leading-underscore', '_customer'],
    ['trailing-underscore', 'customer_'],
    ['uppercase', 'Customer'],
    ['long-segment', `a${'b'.repeat(32)}`],
  ]) {
    assertRejectsBoth(label, name);
  }
});

test('six formal authorization, verb, and secret reconstruction attacks fail', () => {
  for (const label of [
    'authorization_policy',
    'customer_produce',
    'pro_duces',
    'bear_er',
    'to_ken',
    'pri_vate',
  ]) {
    assertRejectsBoth(label);
  }
});

test('reviewed grammar, verb inflections, secrets, and technologies fail', () => {
  for (const label of [
    'customer_and',
    'customer_unless',
    'allow',
    'allows',
    'accept',
    'accepts',
    'delete',
    'deletes',
    'requires_resolution',
    'acts_as',
    'bearer_session',
    'credential_value',
    'private_material',
    'password_value',
    'postgres',
    'post_gres',
    'rabbit_mq',
    'node_js',
    'docker_runtime',
  ]) {
    assertRejectsBoth(label);
  }
});

test('runtime scans raw, spaced, and compact forms without false metadata', () => {
  for (const label of [
    'sk_live1234567890abcdef',
    'bear_er',
    'post_gres',
    'pro_duces',
  ]) {
    assertRejectsBoth(label);
  }
});

test('global label uniqueness uses the canonical string only', () => {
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

test('strict decoded duplicate-key parser remains authoritative in v32', () => {
  const raw = `## Machine Requirements
\`\`\`json
{"schema_version":"3.7","schema_\\u0076ersion":"3.7"}
\`\`\`
`;
  assert.throws(
    () => parseRequirements(raw),
    {
      message: 'Machine Requirements JSON contains a duplicate object key',
    },
  );
});
