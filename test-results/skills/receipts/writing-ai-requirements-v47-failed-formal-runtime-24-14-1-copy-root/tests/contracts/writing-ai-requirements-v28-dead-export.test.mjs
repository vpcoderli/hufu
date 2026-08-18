import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import * as currentRequirements from '../../lib/requirements.mjs';
import * as currentReplay from '../helpers/frozen-requirements-runtime.mjs';

async function dataUrlModule(relative) {
  const bytes = await readFile(new URL(`../../${relative}`, import.meta.url));
  return import(`data:text/javascript;base64,${bytes.toString('base64')}`);
}

test('v28 current validator has only the five live proposition-frame exports', () => {
  assert.deepEqual(Object.keys(currentRequirements).sort(), [
    'assertRequirementsApprovalReadySource',
    'assertValidRequirementsArtifactSource',
    'assertValidRequirementsSource',
    'parseRequirements',
    'validateRequirements',
  ]);
});

test('current source has no historical prose-classifier heuristics', async () => {
  const source = await readFile(
    new URL('../../lib/requirements.mjs', import.meta.url),
    'utf8',
  );
  for (const deadProtocol of [
    'semantic_declarations',
    'ARCHITECTURE_TERMS',
    'TECHNOLOGY_NAMES',
    'CamelCase',
    'camelCase',
    'NFKC',
    'splitClause',
    'splitAtomic',
    'canonical-marker',
    'tokens',
  ]) {
    assert.equal(source.includes(deadProtocol), false, deadProtocol);
  }
});

test('v36 current replay helper exposes only current authority', () => {
  assert.deepEqual(Object.keys(currentReplay).sort(), [
    'frozenRequirementsExecutionPolicy',
    'frozenRequirementsRuntime',
    'frozenRuntimeDependencyClosure',
    'frozenSchema',
  ]);
  for (let version = 2; version <= 36; version += 1) {
    assert.equal(
      currentReplay.frozenRequirementsExecutionPolicy(version),
      undefined,
    );
  }
  assert.equal(
    currentReplay.frozenRequirementsExecutionPolicy(37).version,
    37,
  );
});

test('immutable v25, v26, and v27 verifiers retain historical authority', async () => {
  const [v25, v26, v27] = await Promise.all([
    dataUrlModule(
      'test-results/skills/snapshots/'
      + 'writing-ai-requirements-v25-replay-verifier.mjs',
    ),
    dataUrlModule(
      'test-results/skills/snapshots/'
      + 'writing-ai-requirements-v26-replay-verifier.mjs',
    ),
    dataUrlModule(
      'test-results/skills/snapshots/'
      + 'writing-ai-requirements-v27-replay-verifier.mjs',
    ),
  ]);
  assert.equal(v25.frozenRequirementsExecutionPolicy(25).version, 25);
  assert.equal(v25.frozenRequirementsExecutionPolicy(26), undefined);
  assert.equal(v25.frozenRequirementsExecutionPolicy(27), undefined);
  assert.equal(v25.frozenRequirementsExecutionPolicy(28), undefined);
  assert.equal(v26.frozenRequirementsExecutionPolicy(25), undefined);
  assert.equal(v26.frozenRequirementsExecutionPolicy(26).version, 26);
  assert.equal(v26.frozenRequirementsExecutionPolicy(27), undefined);
  assert.equal(v26.frozenRequirementsExecutionPolicy(28), undefined);
  assert.equal(v27.frozenRequirementsExecutionPolicy(26), undefined);
  assert.equal(v27.frozenRequirementsExecutionPolicy(27).version, 27);
  assert.equal(v27.frozenRequirementsExecutionPolicy(28), undefined);
});
