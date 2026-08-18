import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import * as currentRequirements from '../../lib/requirements.mjs';
import * as currentReplay from '../helpers/frozen-requirements-runtime.mjs';

async function dataUrlModule(relative) {
  const bytes = await readFile(new URL(`../../${relative}`, import.meta.url));
  return import(`data:text/javascript;base64,${bytes.toString('base64')}`);
}

test('v32 current validator has only five live exports and no legacy protocol', async () => {
  assert.deepEqual(Object.keys(currentRequirements).sort(), [
    'assertRequirementsApprovalReadySource',
    'assertValidRequirementsArtifactSource',
    'assertValidRequirementsSource',
    'parseRequirements',
    'validateRequirements',
  ]);
  const source = await readFile(
    new URL('../../lib/requirements.mjs', import.meta.url),
    'utf8',
  );
  for (const deadProtocol of [
    'semantic_declarations',
    'quality_attribute',
    'quality_claim',
    'condition_ref',
    'temporal_ref',
    'KNOWN_TECHNOLOGY_SYMBOLS',
    'FORBIDDEN_ORDINARY_SYMBOLS',
    'symbol',
    'tokens',
  ]) {
    assert.equal(source.includes(deadProtocol), false, deadProtocol);
  }
});

test('mutable replay helper exposes only v37 execution authority', () => {
  assert.deepEqual(Object.keys(currentReplay).sort(), [
    'frozenRequirementsExecutionPolicy',
    'frozenRequirementsRuntime',
    'frozenRuntimeDependencyClosure',
    'frozenSchema',
  ]);
  for (let version = 2; version <= 36; version += 1) {
    assert.equal(currentReplay.frozenRequirementsExecutionPolicy(version), undefined);
  }
  assert.equal(
    currentReplay.frozenRequirementsExecutionPolicy(37).version,
    37,
  );
});

test('immutable v25-v31 verifiers retain only their own historical authority', async () => {
  const versions = [25, 26, 27, 28, 29, 30, 31];
  const verifiers = await Promise.all(versions.map((version) => dataUrlModule(
    'test-results/skills/snapshots/'
      + `writing-ai-requirements-v${version}-replay-verifier.mjs`,
  )));
  for (const [index, verifier] of verifiers.entries()) {
    const ownVersion = versions[index];
    for (const version of [...versions, 32]) {
      const policy = verifier.frozenRequirementsExecutionPolicy(version);
      if (version === ownVersion) {
        assert.equal(policy.version, ownVersion, `v${ownVersion}`);
      } else {
        assert.equal(policy, undefined, `v${ownVersion}->v${version}`);
      }
    }
  }
});

test('immutable v25-v31 records preserve 8-module version isolation', async () => {
  for (const version of [25, 26]) {
    const invocation = JSON.parse(await readFile(new URL(
      `../../test-results/skills/invocations/writing-ai-requirements-v${version}-attempt-1-invocation.json`,
      import.meta.url,
    )));
    assert.equal(invocation.trusted_execution_policy.version, version);
    assert.equal(
      Object.keys(invocation.trusted_execution_policy.runtime_bundle).length,
      8,
    );
    assert.match(invocation.replay_verifier.sha256, /^sha256:[0-9a-f]{64}$/);
  }
  for (const version of [27, 28, 29, 30, 31]) {
    const record = JSON.parse(await readFile(new URL(
      `../../test-results/skills/writing-ai-requirements-v${version}-frozen-runtime.json`,
      import.meta.url,
    )));
    assert.equal(record.expected.frozen_inputs, 10, `v${version}:inputs`);
    assert.equal(record.expected.runtime_modules, 8, `v${version}:runtime`);
    if (version >= 28) {
      assert.equal(record.expected.current_version, version, `v${version}:version`);
    } else {
      assert.match(record.replay_verifier.path, /v27-replay-verifier/);
    }
    assert.match(record.replay_verifier.sha256, /^sha256:[0-9a-f]{64}$/);
  }
});
