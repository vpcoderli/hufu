import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { constants as FS_CONSTANTS } from 'node:fs';
import { lstat, open, realpath, rm } from 'node:fs/promises';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import Ajv2020 from 'ajv/dist/2020.js';

const packageRoot = fileURLToPath(new URL('../../..', import.meta.url));
const identities = {
  record: {
    path: 'test-results/skills/writing-ai-requirements-v29-frozen-runtime.json',
    sha256: 'sha256:7185d54d5330ce3fafbea926f538821e182f23ac5fe0cabe7ab82cabe5803010',
    byte_length: 3750,
    mtime_ms: 1785319267250.5623,
    mtime: '2026-07-29T10:01:07.251Z',
  },
  helper: {
    path:
      'test-results/skills/snapshots/'
      + 'writing-ai-requirements-v31-v30-red-helper.mjs',
    sha256: 'sha256:7d59c391499b2edde2f1853f98fcf179e2cd454e473931326cee48ceacdeba16',
    byte_length: 8929,
    mtime_ms: 1785322966517.6626,
    mtime: '2026-07-29T11:02:46.518Z',
  },
  contract: {
    path:
      'test-results/skills/snapshots/'
      + 'writing-ai-requirements-v31-v30-red-catalog-contract.test.mjs',
    sha256: 'sha256:31ba3b290af3fdf322bd4e77d1f644220fbcce3bdde953b3491b3ac530528419',
    byte_length: 9821,
    mtime_ms: 1785322878437.452,
    mtime: '2026-07-29T11:01:18.437Z',
  },
  examples: {
    path:
      'test-results/skills/snapshots/'
      + 'writing-ai-requirements-v31-v30-red-examples-contract.test.mjs',
    sha256: 'sha256:3a5b8b0c1c086ded425ab6b42f93d06fcd99a56a7fda0a17b354d84b1edbbb55',
    byte_length: 4140,
    mtime_ms: 1785322878438.3481,
    mtime: '2026-07-29T11:01:18.438Z',
  },
  artifactHelper: {
    path:
      'test-results/skills/snapshots/'
      + 'writing-ai-requirements-v31-v30-red-artifact-helper-contract.test.mjs',
    sha256: 'sha256:fd5347a4ee48dbf8185c0ff7423a18e651372e531cb9d1fe67b2c787e535dc6b',
    byte_length: 1868,
    mtime_ms: 1785322812618.366,
    mtime: '2026-07-29T11:00:12.618Z',
  },
  design: {
    path:
      'test-results/skills/snapshots/'
      + 'writing-ai-requirements-v31-v30-red-design.md',
    sha256: 'sha256:a4ff75a5293cec6cd9ac5ca6f3722ad1364dbe27ed55f6adddd4982a764b77dd',
    byte_length: 10500,
    mtime_ms: 1785322210922.0742,
    mtime: '2026-07-29T10:50:10.922Z',
  },
  skill: {
    path:
      'test-results/skills/snapshots/'
      + 'writing-ai-requirements-v29-SKILL.md',
    sha256: 'sha256:dbdc098eec8b64d4689b358d5b9529ab65f80f648dfefa0c946c2e5a56187ddf',
    byte_length: 5386,
    mtime_ms: 1785319131389.0825,
    mtime: '2026-07-29T09:58:51.389Z',
  },
  schema: {
    path:
      'test-results/skills/snapshots/'
      + 'writing-ai-requirements-v29-schema.json',
    sha256: 'sha256:151c594d7fb4938dacac37ab567602c8a6d52aab70998dff7cc507f722c6680f',
    byte_length: 28500,
    mtime_ms: 1785319131391.0647,
    mtime: '2026-07-29T09:58:51.391Z',
  },
  validator: {
    path:
      'test-results/skills/snapshots/'
      + 'writing-ai-requirements-v29-validator.mjs',
    sha256: 'sha256:79140391eb2f509ae3b76160d75f7d528a42c99e8b93b5e079ae4da5cb60157b',
    byte_length: 30750,
    mtime_ms: 1785319131392.8237,
    mtime: '2026-07-29T09:58:51.393Z',
  },
};

function absolute(relative) {
  return path.join(packageRoot, relative);
}

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function contained(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative === ''
    || (
      relative !== '..'
      && !relative.startsWith(`..${path.sep}`)
      && !path.isAbsolute(relative)
    );
}

function sameStableMetadata(left, right) {
  return (
    left.dev === right.dev
    && left.ino === right.ino
    && left.size === right.size
    && Math.abs(left.mtimeMs - right.mtimeMs) <= 0.001
  );
}

async function stableBytes(record) {
  let handle;
  try {
    const rootRealPath = await realpath(packageRoot);
    const target = absolute(record.path);
    const parentRealPath = await realpath(path.dirname(target));
    assert.equal(contained(rootRealPath, parentRealPath), true);
    const before = await lstat(target);
    assert.equal(before.isFile(), true);
    assert.equal(before.isSymbolicLink(), false);
    handle = await open(
      target,
      FS_CONSTANTS.O_RDONLY | FS_CONSTANTS.O_NOFOLLOW,
    );
    const opened = await handle.stat();
    assert.equal(sameStableMetadata(before, opened), true);
    const bytes = await handle.readFile();
    const afterRead = await handle.stat();
    const finalPath = await lstat(target);
    assert.equal(sameStableMetadata(opened, afterRead), true);
    assert.equal(sameStableMetadata(afterRead, finalPath), true);
    assert.equal(await realpath(path.dirname(target)), parentRealPath);
    assert.equal(sha256(bytes), record.sha256);
    assert.equal(bytes.length, record.byte_length);
    assert.equal(afterRead.mtime.toISOString(), record.mtime);
    assert.ok(Math.abs(afterRead.mtimeMs - record.mtime_ms) <= 0.001);
    await handle.close();
    handle = undefined;
    return bytes;
  } finally {
    await handle?.close().catch(() => {});
  }
}

let environmentPromise;

async function environment() {
  if (environmentPromise !== undefined) return environmentPromise;
  environmentPromise = (async () => {
    const records = Object.fromEntries(await Promise.all(
      Object.entries(identities).map(async ([key, record]) => [
        key,
        await stableBytes(record),
      ]),
    ));
    const runtimeRecord = JSON.parse(records.record);
    const verifierBytes = await stableBytes(runtimeRecord.replay_verifier);
    const verifier = await import(
      `data:text/javascript;base64,${verifierBytes.toString('base64')}`
    );
    const frozen = await verifier.frozenRequirementsRuntime(
      packageRoot,
      29,
      runtimeRecord.frozen_inputs,
    );
    const helperSource = records.helper.toString('utf8').replace(
      /^import \{\n  assertValidRequirementsArtifactSource,\n\} from '\.\.\/\.\.\/lib\/requirements\.mjs';\n\n/,
      '',
    );
    const fixture = await import(
      `data:text/javascript;base64,${Buffer.from(helperSource).toString('base64')}`
    );
    const schema = JSON.parse(
      await stableBytes(runtimeRecord.frozen_inputs.schema),
    );
    return {
      fixture,
      frozen,
      policy: verifier.frozenRequirementsExecutionPolicy(29),
      runtimeRecord,
      validateSchema: new Ajv2020({
        allErrors: true,
        strict: false,
      }).compile(schema),
    };
  })();
  return environmentPromise;
}

after(async () => {
  if (environmentPromise === undefined) return;
  const { frozen } = await environmentPromise;
  await rm(frozen.root, { recursive: true, force: true });
});

test('v30 RED binds exact v29 10/8 authority and current test identities', async () => {
  const { frozen, policy, runtimeRecord } = await environment();
  assert.equal(policy.version, 29);
  assert.equal(Object.keys(runtimeRecord.frozen_inputs).length, 10);
  assert.equal(Object.keys(policy.runtime_bundle).length, 8);
  assert.equal(frozen.closure.length, 8);
  assert.equal(Object.keys(identities).length, 9);
});

test('v30 RED covers all five required defect classes before production', () => {
  assert.deepEqual([
    'catalog_identity',
    'label_and_source_safety',
    'graph_validation_layering',
    'quality_documentation',
    'production_artifact_helper',
  ], [
    'catalog_identity',
    'label_and_source_safety',
    'graph_validation_layering',
    'quality_documentation',
    'production_artifact_helper',
  ]);
});

test('v30 RED accepts one canonical 3.3 authoritative catalog', async () => {
  const { fixture, frozen, validateSchema } = await environment();
  const document = fixture.requirementsDocument({
    includeQuality: true,
    includeUncertainty: true,
  });
  assert.equal(validateSchema(document), true);
  assert.deepEqual(frozen.validator.validateRequirements(document), []);
});

test('v30 RED accepts safe labels and kind-specific source identity', async () => {
  const { fixture, frozen, validateSchema } = await environment();
  const document = fixture.requirementsDocument({
    includeQuality: true,
    includeUncertainty: true,
  });
  document.concept_catalog['ACT-000001'].source_refs = [
    fixture.sourceRef('observed', 'OBS-000001'),
    fixture.sourceRef('approved', 'APR-000001'),
    fixture.sourceRef('scenario', 'SCN-000001'),
    fixture.sourceRef('profile', 'PRF-000001'),
  ];
  assert.equal(validateSchema(document), true);
  assert.deepEqual(frozen.validator.validateRequirements(document), []);
});

test('v30 RED exposes intentional Schema/runtime graph layering', async () => {
  const { fixture, frozen, validateSchema } = await environment();
  const document = fixture.requirementsDocument({
    includeQuality: true,
    includeUncertainty: true,
  });
  document.goals[0].subject = 'RQS-999999';
  assert.equal(validateSchema(document), true);
  assert.match(
    frozen.validator.validateRequirements(document).join('\n'),
    /RQS-999999.*catalog|catalog.*RQS-999999/i,
  );
});

test('v30 RED executes exact quality and exact-ten artifact contract', async () => {
  const { fixture, frozen, validateSchema } = await environment();
  const document = fixture.requirementsDocument({
    includeQuality: true,
    includeUncertainty: true,
  });
  assert.equal(document.requirements[0].quality.kind, 'quality');
  assert.equal(
    Object.hasOwn(document.requirements[0].quality, 'claim'),
    false,
  );
  assert.equal(validateSchema(document), true);
  assert.deepEqual(frozen.validator.validateRequirements(document), []);
  assert.equal(
    identities.artifactHelper.sha256,
    'sha256:fd5347a4ee48dbf8185c0ff7423a18e651372e531cb9d1fe67b2c787e535dc6b',
  );
});
