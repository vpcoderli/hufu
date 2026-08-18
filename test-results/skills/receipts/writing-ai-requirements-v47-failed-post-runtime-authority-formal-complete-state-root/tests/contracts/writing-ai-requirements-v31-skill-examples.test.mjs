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
  assert.equal(
    validateSchema(document),
    true,
    `${id}:schema:${JSON.stringify(validateSchema.errors)}`,
  );
  assert.deepEqual(validateRequirements(document), [], `${id}:runtime`);
}

test('v32 design canonical-label example is executable Machine data', () => {
  const label = jsonAfterHeading(design, '## Canonical label');
  const document = requirementsDocument({
    includeQuality: true,
    includeUncertainty: true,
  });
  document.concept_catalog['RQS-000001'].canonical_label = label;
  assert.equal(label, 'cancellation_request');
  assertBothLayers(document, 'design-label');
});

test('Skill teaches strict schema 3.7 and the non-leaking duplicate boundary', () => {
  for (const phrase of [
    'Machine `schema_version` is `"3.7"`',
    'duplicate object key',
    'never includes the key or value',
    '`canonical_label` is one lowercase ASCII',
    'one lowercase ASCII',
    'raw underscore',
    'underscore-to-space',
    'compact',
    'approved audit source',
    'policy SHA-256',
    'Codex',
    'Claude',
    'Gemini',
  ]) {
    assert.equal(skill.includes(phrase), true, phrase);
  }
  assert.equal(skill.includes('Machine `schema_version` is `"3.4"`'), false);
  assert.equal(skill.includes('lexical_class'), false);
  assert.ok(skill.trim().split(/\s+/).length <= 700);
});

test('Skill canonical-label catalog/frame example executes in both layers', () => {
  const example = jsonAfterHeading(skill, '### Catalog and frame example');
  const document = requirementsDocument({
    includeQuality: true,
    includeUncertainty: true,
  });
  document.concept_catalog['RQS-000001'] = example.catalog_entry;
  document.requirements[0].statement = example.frame;
  assert.equal(example.catalog_entry.canonical_label, 'cancellation_request');
  assertBothLayers(document, 'skill-catalog-frame');
});

test('Skill quality example remains one exact local node with no claim', () => {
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
