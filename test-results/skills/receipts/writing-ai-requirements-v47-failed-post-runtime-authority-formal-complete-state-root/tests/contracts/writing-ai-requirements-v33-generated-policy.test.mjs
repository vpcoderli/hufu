import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import test from 'node:test';

import Ajv2020 from 'ajv/dist/2020.js';

import {
  parseRequirements,
  validateRequirements,
} from '../../lib/requirements.mjs';
import {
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

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function canonical() {
  const document = requirementsDocument({
    includeQuality: true,
    includeUncertainty: true,
  });
  document.schema_version = schema.properties.schema_version.const;
  for (const entry of Object.values(document.concept_catalog)) {
    entry.source_state = 'approved';
    entry.source_refs = [{
      kind: 'approved',
      source_id: 'APR-000001',
    }];
  }
  document.concept_catalog['STA-000001'].canonical_label = 'current_state';
  document.concept_catalog['UNK-000001'].canonical_label = 'unresolved_choice';
  return document;
}

function assertRejectsBoth(label, name = label) {
  const document = canonical();
  document.concept_catalog['ACT-000001'].canonical_label = label;
  assert.equal(validateSchema(document), false, `schema:${name}`);
  assert.notDeepEqual(validateRequirements(document), [], `runtime:${name}`);
}

test('v37 generator byte-binds one strict policy source to Schema and runtime', async () => {
  const checked = spawnSync(
    process.execPath,
    ['scripts/generate-requirements-label-policy.mjs', '--check'],
    {
      cwd: new URL('../..', import.meta.url),
      encoding: 'utf8',
    },
  );
  assert.equal(checked.status, 0, checked.stderr);

  const [policyBytes, schemaBytes, runtimeBytes] = await Promise.all([
    readFile(new URL(
      '../../policies/requirements-label-policy-v37.json',
      import.meta.url,
    )),
    readFile(new URL('../../schemas/requirements.schema.json', import.meta.url)),
    readFile(new URL('../../lib/requirements.mjs', import.meta.url)),
  ]);
  const policy = JSON.parse(policyBytes);
  const digest = sha256(policyBytes);
  assert.equal(policy.policy_version, 37);
  assert.equal(policy.machine_schema_version, '3.7');
  assert.equal(schemaBytes.includes(Buffer.from(digest)), true);
  assert.equal(runtimeBytes.includes(Buffer.from(digest)), true);
});

test('generated morphology rejects formal and unseen reviewed verb forms', () => {
  for (const label of [
    'produced',
    'producing',
    'reported',
    'reporting',
    'deleted',
    'deleting',
    'accepted',
    'accepting',
    'exposed',
    'exposing',
    'preserved',
    'preserving',
    'changed',
    'changing',
    'permitted',
    'permitting',
    'chose',
    'choosing',
    'had',
    'having',
    'was',
    'being',
  ]) {
    assertRejectsBoth(label);
  }
});

test('closed historical technology policy rejects formal aliases', () => {
  for (const label of [
    'redpanda',
    'red_panda',
    'firestore',
    'fire_store',
    'elasticsearch',
    'elastic_search',
    'snowflake',
    'snow_flake',
    'terraform',
    'terra_form',
  ]) {
    assertRejectsBoth(label);
  }
});

test('closed secret-family policy rejects reviewed prefix labels', () => {
  for (const label of [
    'ghp_value',
    'xoxb_value',
    'akia_value',
    'skproj_value',
    'openai_value',
    'basic_value',
    'private_value',
    'key_value',
    'token_value',
    'password_value',
    'credential_value',
  ]) {
    assertRejectsBoth(label);
  }
});

test('catalog labels require approved state and at least one APR source', () => {
  for (const [name, state, refs] of [
    ['observed-apr', 'observed', [{
      kind: 'approved',
      source_id: 'APR-000001',
    }]],
    ['assumed-apr', 'assumed', [{
      kind: 'approved',
      source_id: 'APR-000001',
    }]],
    ['approved-scenario', 'approved', [{
      kind: 'scenario',
      source_id: 'SCN-000001',
    }]],
  ]) {
    const document = canonical();
    document.concept_catalog['ACT-000001'].source_state = state;
    document.concept_catalog['ACT-000001'].source_refs = refs;
    assert.equal(validateSchema(document), false, `schema:${name}`);
    assert.notDeepEqual(
      validateRequirements(document),
      [],
      `runtime:${name}`,
    );
  }
});

test('approved APR labels and unknown closed-policy controls remain valid', () => {
  for (const label of ['customer', 'customer_profile', 'novelwidget']) {
    const document = canonical();
    document.concept_catalog['ACT-000001'].canonical_label = label;
    assert.equal(
      validateSchema(document),
      true,
      `${label}:${JSON.stringify(validateSchema.errors)}`,
    );
    assert.deepEqual(validateRequirements(document), [], label);
  }
});

test('strict decoded duplicate-key parsing remains authoritative', () => {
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
