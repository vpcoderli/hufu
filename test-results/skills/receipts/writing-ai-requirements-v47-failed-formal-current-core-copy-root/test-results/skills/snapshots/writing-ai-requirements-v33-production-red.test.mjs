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
    path: 'test-results/skills/writing-ai-requirements-v32-frozen-runtime.json',
    sha256: 'sha256:1157254d6be8d6fcc3b00963cabf34c8e56b90c64d6bb29410e3e4c3f800e411',
    byte_length: 3763,
  },
  verifier: {
    path: 'test-results/skills/snapshots/writing-ai-requirements-v32-replay-verifier.mjs',
    sha256: 'sha256:eaef109a5c61ded70217f1004d50a01390a359777d624f5b45d7309d64c4ddb8',
    byte_length: 20788,
  },
  helper: {
    path: 'tests/helpers/requirements-v32.mjs',
    sha256: 'sha256:52ed611260daf7e6ce47e34a34a20a9cf82436d9af1f4b5a37d10feb608ff9d4',
    byte_length: 8866,
  },
  correction: {
    path: 'test-results/skills/writing-ai-requirements-v32-generated-policy-semantic-correction.json',
    sha256: 'sha256:0191bc148581a89114eba04daba8ec393d3a1057380fb9f9f4edb089663fc725',
    byte_length: 3164,
  },
});

const FORMAL_LABELS = Object.freeze([
  'produced',
  'producing',
  'reported',
  'reporting',
  'deleted',
  'deleting',
  'accepted',
  'accepting',
  'redpanda',
  'red_panda',
  'firestore',
  'fire_store',
  'elasticsearch',
  'elastic_search',
  'snowflake',
  'snow_flake',
  'terraform',
  'terra_form',
  'ghp_value',
  'xoxb_value',
  'akia_value',
  'skproj_value',
]);

const PROVENANCE_NEGATIVES = Object.freeze([
  ['observed-apr', 'observed', { kind: 'approved', source_id: 'APR-000001' }],
  ['assumed-apr', 'assumed', { kind: 'approved', source_id: 'APR-000001' }],
  ['approved-scenario', 'approved', {
    kind: 'scenario',
    source_id: 'SCN-000001',
  }],
]);

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

async function exactBytes(identity) {
  const bytes = await readFile(path.join(packageRoot, identity.path));
  assert.equal(sha256(bytes), identity.sha256);
  assert.equal(bytes.length, identity.byte_length);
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
    const preproductionCurrent = await verifier.frozenRequirementsRuntime(
      packageRoot,
      32,
      record.frozen_inputs,
    );
    const trueFrozen = await verifier.frozenRequirementsRuntime(
      packageRoot,
      32,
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

function withLabel(fixture, label) {
  const document = canonical(fixture);
  document.concept_catalog['ACT-000001'].canonical_label = label;
  return document;
}

function withProvenance(fixture, sourceState, sourceRef) {
  const document = canonical(fixture);
  document.concept_catalog['ACT-000001'].source_state = sourceState;
  document.concept_catalog['ACT-000001'].source_refs = [sourceRef];
  return document;
}

test('v33 RED binds exact v32 10/8 authority and append-only correction', async () => {
  const { record, preproductionCurrent, trueFrozen, verifier } =
    await environment();
  const correction = JSON.parse(await exactBytes(IDENTITIES.correction));
  assert.equal(Object.keys(record.frozen_inputs).length, 10);
  assert.equal(preproductionCurrent.closure.length, 8);
  assert.equal(trueFrozen.closure.length, 8);
  assert.equal(verifier.frozenRequirementsExecutionPolicy(32).version, 32);
  assert.equal(correction.status, 'semantic_failure');
  assert.equal(correction.immutability.append_only_correction, true);
});

test('v33 RED keeps strict decoded duplicate-key rejection green', async () => {
  const { preproductionCurrent, trueFrozen } = await environment();
  const source = `## Machine Requirements
\`\`\`json
{"schema_version":"3.5","schema_\\u0076ersion":"3.5"}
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

test('v33 RED control confirms ordinary v32 artifact is accepted', async () => {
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

for (const label of FORMAL_LABELS) {
  test(`v33 RED Schema rejects reviewed label ${label}`, async () => {
    const { fixture, validateSchema } = await environment();
    assert.equal(validateSchema(withLabel(fixture, label)), false);
  });

  test(`v33 RED pre-production current rejects reviewed label ${label}`, async () => {
    const { fixture, preproductionCurrent } = await environment();
    assert.notDeepEqual(
      preproductionCurrent.validator.validateRequirements(
        withLabel(fixture, label),
      ),
      [],
    );
  });

  test(`v33 RED true frozen v32 rejects reviewed label ${label}`, async () => {
    const { fixture, trueFrozen } = await environment();
    assert.notDeepEqual(
      trueFrozen.validator.validateRequirements(withLabel(fixture, label)),
      [],
    );
  });
}

for (const [name, sourceState, sourceRef] of PROVENANCE_NEGATIVES) {
  test(`v33 RED Schema rejects catalog provenance ${name}`, async () => {
    const { fixture, validateSchema } = await environment();
    assert.equal(
      validateSchema(withProvenance(fixture, sourceState, sourceRef)),
      false,
    );
  });

  test(`v33 RED pre-production current rejects provenance ${name}`, async () => {
    const { fixture, preproductionCurrent } = await environment();
    assert.notDeepEqual(
      preproductionCurrent.validator.validateRequirements(
        withProvenance(fixture, sourceState, sourceRef),
      ),
      [],
    );
  });

  test(`v33 RED true frozen v32 rejects provenance ${name}`, async () => {
    const { fixture, trueFrozen } = await environment();
    assert.notDeepEqual(
      trueFrozen.validator.validateRequirements(
        withProvenance(fixture, sourceState, sourceRef),
      ),
      [],
    );
  });
}

test('v33 RED Schema accepts approved catalog provenance control', async () => {
  const { fixture, validateSchema } = await environment();
  assert.equal(
    validateSchema(withProvenance(
      fixture,
      'approved',
      { kind: 'approved', source_id: 'APR-000001' },
    )),
    true,
  );
});

test('v33 RED pre-production current accepts approved provenance control', async () => {
  const { fixture, preproductionCurrent } = await environment();
  assert.deepEqual(
    preproductionCurrent.validator.validateRequirements(withProvenance(
      fixture,
      'approved',
      { kind: 'approved', source_id: 'APR-000001' },
    )),
    [],
  );
});

test('v33 RED true frozen v32 accepts approved provenance control', async () => {
  const { fixture, trueFrozen } = await environment();
  assert.deepEqual(
    trueFrozen.validator.validateRequirements(withProvenance(
      fixture,
      'approved',
      { kind: 'approved', source_id: 'APR-000001' },
    )),
    [],
  );
});
