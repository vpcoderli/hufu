import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { constants as FS_CONSTANTS } from 'node:fs';
import {
  lstat,
  open,
  readFile,
  realpath,
  rm,
} from 'node:fs/promises';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import Ajv2020 from 'ajv/dist/2020.js';

const packageRoot = fileURLToPath(new URL('../../..', import.meta.url));
const identities = Object.freeze({
  record: {
    path: 'test-results/skills/writing-ai-requirements-v30-frozen-runtime.json',
    sha256: 'sha256:3859dde901fb64c20999b373b965063839bcaa50c548628aee12d348456f61ad',
    byte_length: 3765,
  },
  v30Helper: {
    path:
      'test-results/skills/snapshots/'
      + 'writing-ai-requirements-v31-v30-red-helper.mjs',
    sha256: 'sha256:7d59c391499b2edde2f1853f98fcf179e2cd454e473931326cee48ceacdeba16',
    byte_length: 8929,
  },
  v31Helper: {
    path: 'tests/helpers/requirements-v31.mjs',
    sha256: 'sha256:a73a2cb189f25d286a65c51c6cdf1be12177eaccde6490a07c2a001dadfb4faa',
    byte_length: 8945,
  },
  strictContract: {
    path: 'tests/contracts/writing-ai-requirements-v31-strict-json.test.mjs',
    sha256: 'sha256:52f1798071fdbfbabc61a3afeb5a9afe5d669c8ec87e6190205aec3766010a1b',
    byte_length: 7236,
  },
  labelContract: {
    path: 'tests/contracts/writing-ai-requirements-v31-fixed-label.test.mjs',
    sha256: 'sha256:2372229843ad9e9e98e40d003aba72744bd27e3c12cbdfb69b536de8ca38be61',
    byte_length: 4413,
  },
  skillContract: {
    path: 'tests/contracts/writing-ai-requirements-v31-skill-examples.test.mjs',
    sha256: 'sha256:a8002ce0c82134f88869caf034b1075a5cc6296d66e457db39119bba8dc654a0',
    byte_length: 3610,
  },
  artifactContract: {
    path: 'tests/contracts/writing-ai-requirements-v31-artifact-helper.test.mjs',
    sha256: 'sha256:4f558ea049e34fdaee3cffb93a4b1f4e3889f83313279e162644e002a196a48c',
    byte_length: 1864,
  },
  design: {
    path:
      'docs/superpowers/specs/'
      + '2026-07-29-writing-ai-requirements-v31-strict-json-label-design.md',
    sha256: 'sha256:752333d8553bd1f41a3449e5512824cca905f60355322fa6a6fed588b5fc3bdf',
    byte_length: 7754,
  },
  plan: {
    path:
      'docs/superpowers/plans/'
      + '2026-07-29-writing-ai-requirements-v31.md',
    sha256: 'sha256:dab2df5327b57fc4816668831718d7c9f3b1f1b062bb452c46361e0748794cc3',
    byte_length: 12357,
  },
  correction: {
    path:
      'test-results/skills/'
      + 'writing-ai-requirements-v30-production-red-stability-correction.json',
    sha256: 'sha256:7eda01279e2054638ca2f1899460eb7f0fa2cd7164767042eeedc64d2c96a187',
    byte_length: 1971,
  },
  rebound: {
    path:
      'test-results/skills/'
      + 'writing-ai-requirements-v31-v30-production-red-rebound.json',
    sha256: 'sha256:64a036329035ed68045984fe51223b738beb429160b2a5bf0c516eda07d1e3de',
    byte_length: 2422,
  },
});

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
    await handle.close();
    handle = undefined;
    return bytes;
  } finally {
    await handle?.close().catch(() => {});
  }
}

function helperModule(bytes) {
  const source = bytes.toString('utf8').replace(
    /^import \{\n  assertValidRequirementsArtifactSource,\n\} from '\.\.\/\.\.\/lib\/requirements\.mjs';\n\n/,
    '',
  );
  return import(
    `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`
  );
}

function machineSource(raw) {
  return `## Machine Requirements
\`\`\`json
${raw}
\`\`\`
`;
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
      30,
      runtimeRecord.frozen_inputs,
    );
    const schema = JSON.parse(await stableBytes(
      runtimeRecord.frozen_inputs.schema,
    ));
    return {
      frozen,
      policy: verifier.frozenRequirementsExecutionPolicy(30),
      records,
      runtimeRecord,
      v30: await helperModule(records.v30Helper),
      v31: await helperModule(records.v31Helper),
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

test('v31 RED binds exact v30 10/8 authority and all pre-production inputs', async () => {
  const { frozen, policy, runtimeRecord } = await environment();
  assert.equal(policy.version, 30);
  assert.equal(Object.keys(runtimeRecord.frozen_inputs).length, 10);
  assert.equal(Object.keys(policy.runtime_bundle).length, 8);
  assert.equal(frozen.closure.length, 8);
  assert.equal(Object.keys(identities).length, 11);
});

test('v31 RED binds the stable v30 production-RED rebound', async () => {
  const { records } = await environment();
  const correction = JSON.parse(records.correction);
  const rebound = JSON.parse(records.rebound);
  assert.equal(correction.status, 'append_only_historical_correction');
  assert.equal(rebound.tests, 6);
  assert.equal(rebound.pass, 2);
  assert.equal(rebound.fail, 4);
  assert.equal(rebound.skipped, 0);
  assert.equal(rebound.todo, 0);
});

test('v31 RED rejects raw duplicate keys before JSON overwrite', async () => {
  const { frozen, v30 } = await environment();
  const document = v30.requirementsDocument({
    includeQuality: true,
    includeUncertainty: true,
  });
  const raw = JSON.stringify(document).replace(
    '"source_id":"SCN-000001"',
    '"source_id":"Bearer DO_NOT_LEAK","source_id":"SCN-000001"',
  );
  assert.throws(
    () => frozen.validator.parseRequirements(machineSource(raw)),
    /duplicate object key/,
  );
});

test('v31 RED rejects unpaired surrogate escapes before validation', async () => {
  const { frozen } = await environment();
  assert.throws(
    () => frozen.validator.parseRequirements(
      machineSource(String.raw`{"value":"\uD800"}`),
    ),
    /invalid/,
  );
});

test('v31 RED accepts one canonical schema 3.4 fixed-label catalog', async () => {
  const { frozen, v31, validateSchema } = await environment();
  const document = v31.requirementsDocument({
    includeQuality: true,
    includeUncertainty: true,
  });
  assert.equal(validateSchema(document), true);
  assert.deepEqual(frozen.validator.validateRequirements(document), []);
});

test('v31 RED rejects all three formal unsafe label shapes', async () => {
  const { frozen, v30, validateSchema } = await environment();
  const labels = [
    [
      ['customer', 'noun'],
      ['deletes', 'noun'],
      ['order', 'noun'],
    ],
    [
      ['rabbit', 'noun'],
      ['mq', 'noun'],
    ],
    [
      ['bearer', 'noun'],
      ['abcd', 'noun'],
    ],
  ];
  for (const label of labels) {
    const document = v30.requirementsDocument({
      includeQuality: true,
      includeUncertainty: true,
    });
    document.concept_catalog['ACT-000001'].canonical_label =
      label.map(([lexeme, lexicalClass]) => ({
        lexeme,
        lexical_class: lexicalClass,
      }));
    assert.equal(validateSchema(document), false);
    assert.notDeepEqual(frozen.validator.validateRequirements(document), []);
  }
});

test('v31 RED visible-label uniqueness ignores lexical metadata', async () => {
  const { frozen, v30, validateSchema } = await environment();
  const document = v30.requirementsDocument({
    includeQuality: true,
    includeUncertainty: true,
  });
  document.concept_catalog['ACT-000099'] = structuredClone(
    document.concept_catalog['ACT-000001'],
  );
  document.concept_catalog['ACT-000099'].canonical_label[0].lexical_class =
    'adjective';
  document.concept_catalog['ACT-000099'].source_state = 'observed';
  document.concept_catalog['ACT-000099'].source_refs = [{
    kind: 'profile',
    source_id: 'PRF-000099',
  }];
  document.requirements[0].actor.subject = 'ACT-000099';
  assert.equal(validateSchema(document), true);
  assert.match(
    frozen.validator.validateRequirements(document).join('\n'),
    /duplicate canonical label.*customer/i,
  );
});
