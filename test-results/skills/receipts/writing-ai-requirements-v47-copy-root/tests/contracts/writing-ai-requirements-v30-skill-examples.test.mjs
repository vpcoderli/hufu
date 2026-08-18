import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import Ajv2020 from 'ajv/dist/2020.js';

import {
  validateRequirements,
} from '../../lib/requirements.mjs';
import {
  requirementsDocument,
} from '../helpers/requirements-v37.mjs';

const [schema, design, skill] = await Promise.all([
  readFile(
    new URL('../../schemas/requirements.schema.json', import.meta.url),
    'utf8',
  ).then(JSON.parse),
  readFile(
    new URL(
      '../../docs/superpowers/specs/'
      + '2026-07-30-writing-ai-requirements-v33-generated-label-policy-design.md',
      import.meta.url,
    ),
    'utf8',
  ),
  readFile(
    new URL('../../skills/writing-ai-requirements/SKILL.md', import.meta.url),
    'utf8',
  ),
]);
const validateSchema = new Ajv2020({
  allErrors: true,
  strict: false,
}).compile(schema);

function jsonAfterHeading(markdown, heading) {
  const start = markdown.indexOf(heading);
  assert.notEqual(start, -1, heading);
  const tail = markdown.slice(start + heading.length);
  const match = tail.match(/```json\n([\s\S]*?)\n```/);
  assert.notEqual(match, null, `${heading} JSON`);
  return JSON.parse(match[1]);
}

function assertBothLayers(document, id) {
  const accepted = validateSchema(document);
  const summary = (validateSchema.errors ?? [])
    .slice(0, 3)
    .map((error) => `${error.instancePath}:${error.message}`)
    .join('|');
  assert.equal(
    accepted,
    true,
    `${id}:schema:${summary}`,
  );
  assert.deepEqual(validateRequirements(document), [], `${id}:runtime`);
}

test('current design canonical label is executable authoritative Machine data', () => {
  const label = jsonAfterHeading(design, '## Canonical label');
  const document = requirementsDocument({
    includeQuality: true,
    includeUncertainty: true,
  });
  document.concept_catalog['RQS-000001'].canonical_label = label;
  assert.equal(label, 'cancellation_request');
  assertBothLayers(document, 'design-catalog');
});

test('current design quality example exactly matches real Schema and runtime', () => {
  const document = requirementsDocument({
    includeQuality: true,
    includeUncertainty: true,
  });
  const quality = document.requirements[0].quality;
  assert.match(design, /local quality/i);
  assert.equal(quality.kind, 'quality');
  assert.equal(Object.hasOwn(quality, 'claim'), false);
  assert.equal(Object.hasOwn(quality, 'quality_claim'), false);
  assertBothLayers(document, 'design-quality');
});

test('Skill teaches schema 3.7 catalog authority and honest graph layering', () => {
  for (const phrase of [
    'Machine `schema_version` is `"3.7"`',
    '`concept_catalog` is authoritative',
    'Schema validates closed local fields',
    'Runtime resolves the graph',
    'unused',
    'duplicate catalog',
    'Codex',
    'Claude',
    'Gemini',
  ]) {
    assert.equal(skill.includes(phrase), true, phrase);
  }
  assert.equal(skill.includes('Machine `schema_version` is `"3.4"`'), false);
});

test('Skill catalog and frame example executes in both required layers', () => {
  const example = jsonAfterHeading(skill, '### Catalog and frame example');
  const document = requirementsDocument({
    includeQuality: true,
    includeUncertainty: true,
  });
  document.concept_catalog['RQS-000001'] = example.catalog_entry;
  document.requirements[0].statement = example.frame;
  assert.equal(typeof example.frame.subject, 'string');
  assert.equal(typeof example.frame.object, 'string');
  assertBothLayers(document, 'skill-catalog-frame');
});

test('Skill quality example requires kind quality and contains no claim', () => {
  const quality = jsonAfterHeading(skill, '### Quality example');
  const document = requirementsDocument({
    includeQuality: true,
    includeUncertainty: true,
  });
  document.requirements[0].quality = quality;
  assert.equal(quality.kind, 'quality');
  assert.equal(
    Object.keys(quality).some((key) => key.includes('claim')),
    false,
  );
  assertBothLayers(document, 'skill-quality');
});
