import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import Ajv2020 from 'ajv/dist/2020.js';

import { validateRequirements } from '../../lib/requirements.mjs';
import {
  requirementsDocument as v28Document,
} from '../helpers/requirements-v28.mjs';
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

test('successor schema rejects the mutable v28 proposition fixture', () => {
  const legacy = v28Document({
    includeQuality: true,
    includeUncertainty: true,
  });
  assert.equal(validateSchema(legacy), false);
  assert.notDeepEqual(validateRequirements(legacy), []);
});

test('current proposition fixture uses catalog IDs and correlated closed sources', () => {
  const current = currentDocument({
    includeQuality: true,
    includeUncertainty: true,
  });
  assert.equal(validateSchema(current), true);
  assert.deepEqual(validateRequirements(current), []);
  assert.equal(current.goals[0].subject, 'RQS-000001');
  assert.equal(
    current.concept_catalog['RQS-000001'].concept_kind,
    'request',
  );
  assert.deepEqual(current.goals[0].source_refs, [{
    kind: 'scenario',
    source_id: 'SCN-000001',
  }]);
});

test('current runtime does not contain v27 token or semantic parser exports', async () => {
  const source = await readFile(
    new URL('../../lib/requirements.mjs', import.meta.url),
    'utf8',
  );
  assert.doesNotMatch(source, /classifyClause|tokenizeClause|semanticParser/);
  assert.deepEqual(
    [...source.matchAll(/^export function\s+([A-Za-z0-9_]+)/gm)]
      .map((match) => match[1])
      .sort(),
    [
      'assertRequirementsApprovalReadySource',
      'assertValidRequirementsArtifactSource',
      'assertValidRequirementsSource',
      'parseRequirements',
      'validateRequirements',
    ],
  );
});
