import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import Ajv2020 from 'ajv/dist/2020.js';

const packageRoot = fileURLToPath(new URL('../../..', import.meta.url));
const IDENTITIES = Object.freeze({
  runtimeRecord: {
    path: 'test-results/skills/writing-ai-requirements-v31-frozen-runtime.json',
    sha256: 'sha256:2ccafcc1abc58ce157f5c1c9721ba2de15744b384c36bf034464cccd224d6d73',
    byte_length: 3765,
  },
  verifier: {
    path: 'test-results/skills/snapshots/writing-ai-requirements-v31-replay-verifier.mjs',
    sha256: 'sha256:895aa510e1df13c7848b333b1b7cf810f22ff9efaae78d9a0b47aa5b2aa7cbd8',
    byte_length: 20788,
  },
  helper: {
    path: 'tests/helpers/requirements-v31.mjs',
    sha256: 'sha256:a73a2cb189f25d286a65c51c6cdf1be12177eaccde6490a07c2a001dadfb4faa',
    byte_length: 8945,
  },
  raw: {
    path: 'test-results/skills/raw/writing-ai-requirements-v31-attempt-1-green.md',
    sha256: 'sha256:0bf511b69b8cdecfc70df35f023073bb444e4602f8aa28d1c24922a3e32df1bb',
    byte_length: 35827,
  },
  correction: {
    path: 'test-results/skills/writing-ai-requirements-v31-canonical-label-semantic-correction.json',
    sha256: 'sha256:c101e39af392873c957fb30dcc37bed130925e8e1e2163f465d4007c08b7c824',
    byte_length: 2094,
  },
});

const ATTACKS = Object.freeze([
  ['authorization-policy', { modifier: 'authorization', head: 'policy' }],
  ['customer-produce', { modifier: 'customer', head: 'produce' }],
  ['pro-duces', { modifier: 'pro', head: 'duces' }],
  ['bear-er', { modifier: 'bear', head: 'er' }],
  ['to-ken', { modifier: 'to', head: 'ken' }],
  ['pri-vate', { modifier: 'pri', head: 'vate' }],
]);

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

async function exactBytes(identity) {
  const bytes = await readFile(path.join(packageRoot, identity.path));
  if (identity.sha256 !== null) assert.equal(sha256(bytes), identity.sha256);
  if (identity.byte_length !== null) {
    assert.equal(bytes.length, identity.byte_length);
  }
  return bytes;
}

let environmentPromise;

async function environment() {
  if (environmentPromise !== undefined) return environmentPromise;
  environmentPromise = (async () => {
    const record = JSON.parse(await exactBytes(IDENTITIES.runtimeRecord));
    const verifierBytes = await exactBytes(IDENTITIES.verifier);
    const verifier = await import(
      `data:text/javascript;base64,${verifierBytes.toString('base64')}`
    );
    const helperSource = (await exactBytes(IDENTITIES.helper))
      .toString('utf8')
      .replace(
        /^import \{\n  assertValidRequirementsArtifactSource,\n\} from '\.\.\/\.\.\/lib\/requirements\.mjs';\n\n/,
        '',
      );
    const fixture = await import(
      `data:text/javascript;base64,${Buffer.from(helperSource).toString('base64')}`
    );
    const schemaBytes = await exactBytes(record.frozen_inputs.schema);
    const validateSchema = new Ajv2020({
      allErrors: true,
      strict: false,
    }).compile(JSON.parse(schemaBytes));

    // These are independent exact-byte loads. The first records what was the
    // pre-production current v31 closure (all ten bytes matched its snapshot);
    // the second is the true historical v31 execution authority.
    const preproductionCurrent = await verifier.frozenRequirementsRuntime(
      packageRoot,
      31,
      record.frozen_inputs,
    );
    const trueFrozen = await verifier.frozenRequirementsRuntime(
      packageRoot,
      31,
      record.frozen_inputs,
    );
    return {
      fixture,
      preproductionCurrent,
      record,
      trueFrozen,
      validateSchema,
      verifier,
    };
  })();
  return environmentPromise;
}

after(async () => {
  if (environmentPromise === undefined) return;
  const { preproductionCurrent, trueFrozen } = await environmentPromise;
  await Promise.all([
    rm(preproductionCurrent.root, { recursive: true, force: true }),
    rm(trueFrozen.root, { recursive: true, force: true }),
  ]);
});

function canonical(fixture) {
  return fixture.requirementsDocument({
    includeQuality: true,
    includeUncertainty: true,
  });
}

function attacked(fixture, label) {
  const document = canonical(fixture);
  document.concept_catalog['ACT-000001'].canonical_label = label;
  return document;
}

async function contaminatedArtifact() {
  const raw = (await exactBytes(IDENTITIES.raw)).toString('utf8');
  const blocks = [
    ...raw.matchAll(/## Machine Requirements\s*```json\s*([\s\S]*?)\s*```/g),
  ];
  assert.equal(blocks.length, 5);
  const document = JSON.parse(blocks[2][1]);
  assert.deepEqual(
    Object.entries(document.concept_catalog)
      .filter(([, entry]) => entry.canonical_label.modifier === 'authorization')
      .map(([conceptId]) => conceptId),
    ['RUL-000001', 'UNK-000002', 'OUT-000001'],
  );
  return document;
}

test('v32 RED binds exact v31 10/8 authority and append-only correction', async () => {
  const { record, preproductionCurrent, trueFrozen, verifier } =
    await environment();
  const correction = JSON.parse(await exactBytes(IDENTITIES.correction));
  assert.equal(Object.keys(record.frozen_inputs).length, 10);
  assert.equal(preproductionCurrent.closure.length, 8);
  assert.equal(trueFrozen.closure.length, 8);
  assert.equal(verifier.frozenRequirementsExecutionPolicy(31).version, 31);
  assert.equal(correction.status, 'semantic_failure');
  assert.equal(correction.immutability.append_only_correction, true);
});

test('v32 RED keeps strict decoded duplicate-key rejection green', async () => {
  const { preproductionCurrent, trueFrozen } = await environment();
  const source = `## Machine Requirements
\`\`\`json
{"schema_version":"3.4","schema_\\u0076ersion":"3.4"}
\`\`\`
`;
  for (const runtime of [preproductionCurrent, trueFrozen]) {
    assert.throws(
      () => runtime.validator.parseRequirements(source),
      {
        message: 'Machine Requirements JSON contains a duplicate object key',
      },
    );
  }
});

test('v32 RED control confirms ordinary v31 artifact is accepted', async () => {
  const {
    fixture,
    preproductionCurrent,
    trueFrozen,
    validateSchema,
  } = await environment();
  const document = canonical(fixture);
  assert.equal(validateSchema(document), true);
  assert.deepEqual(
    preproductionCurrent.validator.validateRequirements(document),
    [],
  );
  assert.deepEqual(trueFrozen.validator.validateRequirements(document), []);
});

for (const [name, label] of ATTACKS) {
  test(`v32 RED Schema rejects ${name}`, async () => {
    const { fixture, validateSchema } = await environment();
    assert.equal(validateSchema(attacked(fixture, label)), false);
  });

  test(`v32 RED pre-production current rejects ${name}`, async () => {
    const { fixture, preproductionCurrent } = await environment();
    assert.notDeepEqual(
      preproductionCurrent.validator.validateRequirements(
        attacked(fixture, label),
      ),
      [],
    );
  });

  test(`v32 RED true frozen v31 rejects ${name}`, async () => {
    const { fixture, trueFrozen } = await environment();
    assert.notDeepEqual(
      trueFrozen.validator.validateRequirements(attacked(fixture, label)),
      [],
    );
  });
}

test('v32 RED Schema rejects the contaminated v31 evaluator artifact', async () => {
  const { validateSchema } = await environment();
  assert.equal(validateSchema(await contaminatedArtifact()), false);
});

test('v32 RED pre-production current rejects contaminated evaluator raw', async () => {
  const { preproductionCurrent } = await environment();
  assert.notDeepEqual(
    preproductionCurrent.validator.validateRequirements(
      await contaminatedArtifact(),
    ),
    [],
  );
});

test('v32 RED true frozen v31 rejects contaminated evaluator raw', async () => {
  const { trueFrozen } = await environment();
  assert.notDeepEqual(
    trueFrozen.validator.validateRequirements(await contaminatedArtifact()),
    [],
  );
});
