import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import { parseFrontmatter } from '../../lib/frontmatter.mjs';
import {
  assertValidRequirementsArtifactSource,
} from '../../lib/requirements.mjs';
import {
  artifactSource,
  requirementsDocument,
} from '../helpers/requirements-v37.mjs';

const EXACT_FRONTMATTER_KEYS = [
  'artifact_id',
  'artifact_type',
  'depends_on',
  'implemented_by',
  'project_id',
  'satisfies',
  'schema_version',
  'status',
  'supersedes',
  'verified_by',
];

test('current artifactSource returns a production-validated exact-ten artifact', () => {
  const document = requirementsDocument({
    includeQuality: true,
    includeUncertainty: true,
  });
  const source = artifactSource(document);
  const { attributes } = parseFrontmatter(source);
  assert.deepEqual(Object.keys(attributes).sort(), EXACT_FRONTMATTER_KEYS);
  assert.equal(attributes.status, 'approval-required');
  assert.equal(attributes.artifact_id, 'REQ-ORD-001');
  assert.equal(document.requirements.length, 1);
  assert.equal(
    document.requirements[0].requirement_id,
    attributes.artifact_id,
  );
  assert.doesNotThrow(
    () => assertValidRequirementsArtifactSource(source),
  );
});

test('current canonical helper calls the production artifact validator', async () => {
  const source = await readFile(
    new URL('../helpers/requirements-v37.mjs', import.meta.url),
    'utf8',
  );
  assert.match(
    source,
    /import\s*\{\s*assertValidRequirementsArtifactSource,\s*\}\s*from\s*'\.\.\/\.\.\/lib\/requirements\.mjs'/,
  );
  assert.match(
    source,
    /export function artifactSource[\s\S]*assertValidRequirementsArtifactSource\(source\);[\s\S]*return source;/,
  );
  assert.doesNotMatch(
    source,
    /validate\s*=\s*false|skipValidation|uncheckedArtifactSource/,
  );
});
