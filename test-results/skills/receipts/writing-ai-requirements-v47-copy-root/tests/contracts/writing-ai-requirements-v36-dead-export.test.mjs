import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import * as currentRequirements from '../../lib/requirements.mjs';
import * as currentReplay from '../helpers/frozen-requirements-runtime.mjs';

async function dataUrlModule(version) {
  const bytes = await readFile(new URL(
    '../../test-results/skills/snapshots/'
      + `writing-ai-requirements-v${version}-replay-verifier.mjs`,
    import.meta.url,
  ));
  return import(`data:text/javascript;base64,${bytes.toString('base64')}`);
}

test('v36 current validator keeps five public exports', () => {
  assert.deepEqual(Object.keys(currentRequirements).sort(), [
    'assertRequirementsApprovalReadySource',
    'assertValidRequirementsArtifactSource',
    'assertValidRequirementsSource',
    'parseRequirements',
    'validateRequirements',
  ]);
});

test('mutable replay helper grants authority only to v37', () => {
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
      `v${version}`,
    );
  }
  assert.equal(
    currentReplay.frozenRequirementsExecutionPolicy(37).version,
    37,
  );
});

test('immutable v25-v34 verifiers retain only their own authority', async () => {
  const versions = [25, 26, 27, 28, 29, 30, 31, 32, 33, 34];
  const verifiers = await Promise.all(versions.map(dataUrlModule));
  for (const [index, verifier] of verifiers.entries()) {
    const ownVersion = versions[index];
    for (const version of [...versions, 35, 36, 37]) {
      const policy = verifier.frozenRequirementsExecutionPolicy(version);
      if (version === ownVersion) {
        assert.equal(policy.version, ownVersion, `v${ownVersion}`);
      } else {
        assert.equal(policy, undefined, `v${ownVersion}->v${version}`);
      }
    }
  }
});

test('v36 freezes exactly ten inputs, eight runtime modules, and two generator inputs', async () => {
  const record = JSON.parse(await readFile(new URL(
    '../../test-results/skills/'
      + 'writing-ai-requirements-v36-frozen-runtime.json',
    import.meta.url,
  )));
  assert.equal(Object.keys(record.frozen_inputs).length, 10);
  assert.equal(Object.keys(record.generation_sources).length, 2);
  assert.equal(record.expected.runtime_modules, 8);
  assert.equal(record.expected.current_version, 36);
});
