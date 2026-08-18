import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import Ajv2020 from 'ajv/dist/2020.js';

import { validateRequirements } from '../../lib/requirements.mjs';
import {
  requirementsDocument as v29Document,
} from '../helpers/requirements-v29.mjs';
import {
  requirementsDocument as currentDocument,
} from '../helpers/requirements-v37.mjs';

const schema = JSON.parse(await readFile(
  new URL('../../schemas/requirements.schema.json', import.meta.url),
));
const validateSchema = new Ajv2020({
  allErrors: true,
  strict: false,
}).compile(schema);

test('current successor rejects the complete v29 machine shape', () => {
  for (const value of [
    v29Document(),
    v29Document({ includeQuality: true, includeUncertainty: true }),
  ]) {
    assert.equal(validateSchema(value), false);
    assert.notDeepEqual(validateRequirements(value), []);
  }
});

test('current shape resolves ID-only references through its catalog', () => {
  const value = currentDocument({
    includeQuality: true,
    includeUncertainty: true,
  });
  assert.equal(value.schema_version, '3.7');
  assert.equal(value.goals[0].subject, 'RQS-000001');
  assert.equal(value.concept_catalog['RQS-000001'].concept_kind, 'request');
  assert.deepEqual(value.goals[0].source_refs, [{
    kind: 'scenario',
    source_id: 'SCN-000001',
  }]);
  assert.equal(validateSchema(value), true);
  assert.deepEqual(validateRequirements(value), []);
});

test('Machine artifacts retain frontmatter schema 1.0 under machine 3.7', async () => {
  const helper = await import('../helpers/requirements-v37.mjs');
  const source = helper.artifactSource(currentDocument());
  assert.match(source, /schema_version: "1\.0"/);
  assert.match(source, /"schema_version": "3\.7"/);
});

test('v29 frozen authority remains byte-addressed outside current production', async () => {
  const record = JSON.parse(await readFile(
    new URL(
      '../../test-results/skills/writing-ai-requirements-v29-frozen-runtime.json',
      import.meta.url,
    ),
  ));
  assert.equal(record.expected.current_version, 29);
  assert.equal(record.expected.frozen_inputs, 10);
  assert.equal(record.expected.runtime_modules, 8);
  assert.match(record.frozen_inputs.schema.sha256, /^sha256:[0-9a-f]{64}$/);
  assert.match(record.replay_verifier.sha256, /^sha256:[0-9a-f]{64}$/);
});
