import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  ARTIFACT_STATUSES,
  ARTIFACT_TYPES,
  WORKFLOW_STATES,
} from '../../lib/manifest.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));

async function readJson(relativePath) {
  return JSON.parse(
    await readFile(path.join(root, relativePath), 'utf8'),
  );
}

const manifestSchema = await readJson('schemas/manifest.schema.json');
const artifactSchema = await readJson('schemas/artifact.schema.json');

function standaloneArtifactContract() {
  const {
    $schema,
    $id,
    ...contract
  } = artifactSchema;
  return contract;
}

function requiredFields(schema) {
  return [...schema.required].sort();
}

test('embeds the standalone artifact contract behind a local reference', () => {
  assert.equal(
    manifestSchema.properties.artifacts.additionalProperties.$ref,
    '#/$defs/artifact',
  );
  assert.deepEqual(
    manifestSchema.$defs.artifact,
    standaloneArtifactContract(),
  );
});

test('schema enums mirror the runtime allowlists', () => {
  assert.deepEqual(
    manifestSchema.properties.workflow_state.enum,
    [...WORKFLOW_STATES],
  );
  for (const contract of [
    artifactSchema,
    manifestSchema.$defs.artifact,
  ]) {
    assert.deepEqual(
      contract.properties.artifact_type.enum,
      [...ARTIFACT_TYPES],
    );
    assert.deepEqual(
      contract.properties.status.enum,
      [...ARTIFACT_STATUSES],
    );
  }
});

test('documents that Manifest status is authoritative mutable workflow state', () => {
  for (const contract of [
    artifactSchema,
    manifestSchema.$defs.artifact,
  ]) {
    assert.match(contract.$comment, /Manifest status/i);
    assert.match(contract.$comment, /authoritative/i);
    assert.match(contract.$comment, /workflow/i);
  }
});

test('documents that audit referential closure is enforced at runtime', () => {
  assert.match(manifestSchema.$comment, /audit/i);
  assert.match(manifestSchema.$comment, /reference/i);
  assert.match(manifestSchema.$comment, /runtime/i);
});

test('permits runtime extensions while constraining keys, relations, and paths', () => {
  assert.equal(manifestSchema.additionalProperties, true);
  assert.equal(artifactSchema.additionalProperties, true);
  assert.equal(manifestSchema.$defs.artifact.additionalProperties, true);

  const artifactIdPattern = new RegExp(
    artifactSchema.properties.artifact_id.pattern,
  );
  assert.equal(artifactIdPattern.test('REQ-SYS-001'), true);
  assert.equal(artifactIdPattern.test('req-sys-001'), false);
  assert.equal(
    manifestSchema.properties.artifacts.propertyNames.pattern,
    artifactSchema.properties.artifact_id.pattern,
  );

  for (const relation of [
    'depends_on',
    'satisfies',
    'verified_by',
    'implemented_by',
    'supersedes',
  ]) {
    assert.equal(
      artifactSchema.properties[relation].items.pattern,
      artifactSchema.properties.artifact_id.pattern,
      relation,
    );
  }

  const pathPattern = new RegExp(artifactSchema.properties.path.pattern);
  assert.equal(
    pathPattern.test('.ai-sdlc/artifacts/REQ-SYS-001.md'),
    true,
  );
  for (const unsafePath of [
    '',
    '/absolute.md',
    '.',
    '..',
    'artifacts/./one.md',
    'artifacts/../one.md',
    'artifacts//one.md',
    'artifacts/',
    'C:\\absolute.md',
    'artifacts/\0one.md',
  ]) {
    assert.equal(pathPattern.test(unsafePath), false, unsafePath);
  }

  assert.match(manifestSchema.$comment, /key.*artifact_id/i);
  assert.match(manifestSchema.$comment, /unique/i);
  assert.match(manifestSchema.$comment, /path/i);
  assert.match(manifestSchema.$comment, /hash.*file|file.*hash/i);
});

test('constrains approval and invalidation records and execution state', () => {
  const approvals = manifestSchema.properties.approvals.items;
  assert.deepEqual(requiredFields(approvals), [
    'approved_by',
    'artifact_id',
    'content_hash',
    'reason',
  ]);
  const actorPattern = new RegExp(approvals.properties.approved_by.pattern);
  assert.equal(actorPattern.test('reviewer'), true);
  assert.equal(actorPattern.test('   '), false);
  const approvalIdPattern = new RegExp(
    approvals.properties.artifact_id.pattern,
  );
  assert.equal(approvalIdPattern.test('REQ-SYS-001'), true);
  assert.equal(approvalIdPattern.test('not-an-id'), false);
  const approvalHashPattern = new RegExp(
    approvals.properties.content_hash.pattern,
  );
  assert.equal(
    approvalHashPattern.test(`sha256:${'a'.repeat(64)}`),
    true,
  );
  assert.equal(approvalHashPattern.test('not-a-hash'), false);

  const invalidations = manifestSchema.properties.invalidations.items;
  assert.deepEqual(requiredFields(invalidations), [
    'affected',
    'reason',
    'source',
  ]);
  const reasonPattern = new RegExp(invalidations.properties.reason.pattern);
  assert.equal(reasonPattern.test('requirement changed'), true);
  assert.equal(reasonPattern.test('\t'), false);
  assert.equal(
    invalidations.properties.affected.items.pattern,
    artifactSchema.properties.artifact_id.pattern,
  );
  const invalidationIdPattern = new RegExp(
    invalidations.properties.source.pattern,
  );
  assert.equal(invalidationIdPattern.test('REQ-SYS-001'), true);
  assert.equal(invalidationIdPattern.test('not-an-id'), false);

  const executionState = manifestSchema.properties.execution_state;
  assert.deepEqual(requiredFields(executionState), [
    'active_tasks',
    'completed_tasks',
  ]);
  assert.equal(
    executionState.properties.active_tasks.items.type,
    'string',
  );
  assert.equal(
    executionState.properties.completed_tasks.items.type,
    'string',
  );
});

test('checked-in fixture content_hash matches artifact raw bytes', async () => {
  const fixtureManifest = await readJson(
    'tests/fixtures/valid-project/.ai-sdlc/manifest.json',
  );
  const artifactBytes = await readFile(path.join(
    root,
    'tests/fixtures/valid-project/.ai-sdlc/artifacts/REQ-SYS-001.md',
  ));
  const actualHash = `sha256:${
    createHash('sha256').update(artifactBytes).digest('hex')
  }`;

  assert.equal(
    fixtureManifest.artifacts['REQ-SYS-001'].content_hash,
    actualHash,
  );
});
