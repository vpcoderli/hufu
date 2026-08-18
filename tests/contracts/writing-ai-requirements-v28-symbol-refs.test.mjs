import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import Ajv2020 from 'ajv/dist/2020.js';

import { validateRequirements } from '../../lib/requirements.mjs';
import {
  requirementsDocument,
} from '../helpers/requirements-v38.mjs';

const schema = JSON.parse(await readFile(
  new URL('../../schemas/requirements.schema.json', import.meta.url),
));
const validateSchema = new Ajv2020({
  allErrors: true,
  strict: false,
}).compile(schema);

function assertRejected(value, name) {
  assert.equal(validateSchema(value), false, `schema:${name}`);
  assert.notDeepEqual(validateRequirements(value), [], `runtime:${name}`);
}

test('current schema replaces repeated v29 concepts with catalog IDs', () => {
  const value = requirementsDocument();
  assert.equal(value.goals[0].object, 'OUT-000001');
  assert.equal(value.concept_catalog['OUT-000001'].concept_kind, 'outcome');
  assert.equal(validateSchema(value), true);
  assert.deepEqual(validateRequirements(value), []);

  for (const [name, mutate] of [
    ['object-ref', (d) => {
      d.goals[0].object = { concept_kind: 'outcome', concept_id: 'CPT-000003' };
    }],
    ['phrase', (d) => { d.goals[0].object = 'if_approved'; }],
    ['technology-alias', (d) => { d.goals[0].object = 'postgresql'; }],
    ['unicode', (d) => { d.goals[0].object = 'OUT-０００００１'; }],
  ]) {
    const invalid = requirementsDocument();
    mutate(invalid);
    assertRejected(invalid, name);
  }
});

test('current schema keeps complete ID-only conditional and temporal qualifiers', () => {
  for (const qualifier of [
    { qualifier_kind: 'condition_ref', reference: 'REQ-ORD-999' },
    {
      qualifier_kind: 'temporal_ref',
      relation: 'after',
      reference: 'REQ-ORD-999',
    },
  ]) {
    const invalid = requirementsDocument();
    invalid.goals[0].qualifiers = [qualifier];
    assertRejected(invalid, qualifier.qualifier_kind);
  }

  const valid = requirementsDocument({ includeQuality: true });
  valid.goals[0].qualifiers = [{
    qualifier_kind: 'temporal',
    relation: 'after',
    event: 'EVT-000001',
  }];
  assert.equal(validateSchema(valid), true);
  assert.deepEqual(validateRequirements(valid), []);
});

test('current schema keeps quality as a single local node rather than matched arrays', () => {
  const value = requirementsDocument({ includeQuality: true });
  assert.equal(value.requirements[0].quality.kind, 'quality');
  assert.equal(validateSchema(value), true);
  assert.deepEqual(validateRequirements(value), []);

  const legacy = requirementsDocument({ includeQuality: true });
  legacy.global_constraints.push({
    ...structuredClone(legacy.global_constraints[0]),
    semantic_classification: 'quality_claim',
  });
  assertRejected(legacy, 'legacy-quality-claim');
});

test('v28 frozen authority remains byte-addressed outside current production', async () => {
  const record = JSON.parse(await readFile(
    new URL(
      '../../test-results/skills/writing-ai-requirements-v28-frozen-runtime.json',
      import.meta.url,
    ),
  ));
  assert.equal(record.expected.current_version, 28);
  assert.equal(record.expected.frozen_inputs, 10);
  assert.equal(record.expected.runtime_modules, 8);
  assert.match(record.frozen_inputs.schema.sha256, /^sha256:[0-9a-f]{64}$/);
  assert.match(record.replay_verifier.sha256, /^sha256:[0-9a-f]{64}$/);
});
