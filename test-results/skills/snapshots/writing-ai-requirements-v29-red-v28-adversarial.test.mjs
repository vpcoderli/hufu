import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { constants as FS_CONSTANTS } from 'node:fs';
import { lstat, open, realpath, rm } from 'node:fs/promises';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import Ajv2020 from 'ajv/dist/2020.js';

import {
  concept,
  requirementsDocument,
} from '../../../tests/helpers/requirements-v28.mjs';
import {
  validateRequirements as currentValidateRequirements,
} from '../../../lib/requirements.mjs';

const packageRoot = fileURLToPath(new URL('../../..', import.meta.url));
const runtimeRecordIdentity = {
  path: 'test-results/skills/writing-ai-requirements-v28-frozen-runtime.json',
  sha256:
    'sha256:ffd07da74cbc5c864d4af3d7a9ec65023669bcf81758312c3947e87c1f9f61da',
  byte_length: 3750,
  mtime_ms: 1785314356077.1782,
  mtime: '2026-07-29T08:39:16.077Z',
};
const v28DesignIdentity = {
  path:
    'docs/superpowers/specs/'
    + '2026-07-29-writing-ai-requirements-v28-symbol-refs-design.md',
  sha256:
    'sha256:edd81a1533c4ddb34fea137ff2fc3d0c4d2fb22a2c7215ed18a6343a8e16773c',
  byte_length: 9558,
  mtime_ms: 1785312534773.6255,
  mtime: '2026-07-29T08:08:54.774Z',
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
    assert.ok(Number.isInteger(FS_CONSTANTS.O_NOFOLLOW));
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

function canonicalV28() {
  return requirementsDocument({
    includeQuality: true,
    includeUncertainty: true,
  });
}

function buildCases(definitions) {
  return definitions.map(([id, mutate]) => {
    const value = canonicalV28();
    mutate(value);
    return { id, value };
  });
}

const PHRASE_ALIAS_CASES = buildCases([
  ['phrase-user-if-approved-then-delete', (value) => {
    value.goals[0].object.symbol = 'user_if_approved_then_delete';
  }],
  ['phrase-request-and-result', (value) => {
    value.goals[0].object.symbol = 'request_and_result';
  }],
  ['connector-however', (value) => {
    value.goals[0].object.symbol = 'however';
  }],
  ['connector-otherwise', (value) => {
    value.goals[0].object.symbol = 'otherwise';
  }],
  ['connector-provided-that', (value) => {
    value.goals[0].object.symbol = 'provided_that';
  }],
  ['connector-once', (value) => {
    value.goals[0].object.symbol = 'once';
  }],
  ['alias-postgres-compatible', (value) => {
    value.goals[0].object.symbol = 'postgres_compatible';
  }],
  ['alias-aws-s3', (value) => {
    value.goals[0].object.symbol = 'aws_s3';
  }],
  ['alias-k8s', (value) => {
    value.goals[0].object.symbol = 'k8s';
  }],
  ['alias-rabbit', (value) => {
    value.goals[0].object.symbol = 'rabbit';
  }],
  ['alias-rabbit-mq', (value) => {
    value.goals[0].object.symbol = 'rabbit_mq';
  }],
  ['alias-postgresql-wire', (value) => {
    value.goals[0].object.symbol = 'postgresql_wire';
  }],
]);

const SECRET_CASES = buildCases([
  ['secret-bearer-source', (value) => {
    value.goals[0].source_refs = ['Bearer abcdefghijklmnop'];
  }],
  ['secret-basic-source', (value) => {
    value.non_goals[0].source_refs = ['Authorization: Basic dXNlcjpwYXNz'];
  }],
  ['secret-sk-proj-source', (value) => {
    value.global_constraints[0].source_refs =
      ['sk-proj-abcdefgh12345678'];
  }],
  ['secret-ghp-term', (value) => {
    value.terminology[0].term = 'ghp_abcdefghijklmnopqrstuvwxyz';
  }],
  ['secret-xoxb-source', (value) => {
    value.requirements[0].statement.source_refs =
      ['xoxb-1234567890-abcdefghijkl'];
  }],
  ['secret-aws-source', (value) => {
    value.assumptions[0].statement.source_refs =
      ['AKIA1234567890ABCDEF'];
  }],
  ['secret-pem-source', (value) => {
    value.blocking_questions[0].question.source_refs = [
      '-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----',
    ];
  }],
]);

const QUALITY_REFERENCE_CASES = buildCases([
  ['quality-unmatched-claim', (value) => {
    value.requirements[0].constraints.pop();
  }],
  ['quality-duplicate-match', (value) => {
    value.requirements[0].constraints.push(
      structuredClone(value.requirements[0].constraints.at(-1)),
    );
  }],
  ['quality-duplicate-claim', (value) => {
    value.global_constraints.push(
      structuredClone(value.global_constraints.at(-1)),
    );
  }],
  ['dangling-condition-requirement', (value) => {
    value.goals[0].qualifiers.push({
      qualifier_kind: 'condition_ref',
      reference: 'REQ-ORD-999',
    });
  }],
  ['dangling-condition-assumption', (value) => {
    value.goals[0].qualifiers.push({
      qualifier_kind: 'condition_ref',
      reference: 'ASM-ORD-999',
    });
  }],
  ['dangling-temporal-requirement', (value) => {
    value.goals[0].qualifiers.push({
      qualifier_kind: 'temporal_ref',
      relation: 'after',
      reference: 'REQ-ORD-999',
    });
  }],
]);

const DEFINITION_CASES = buildCases([
  ['definition-quality-subject', (value) => {
    value.terminology[0].definition.subject =
      concept('quality_attribute', 'security');
  }],
  ['definition-quality-object', (value) => {
    value.terminology[0].definition.object =
      concept('quality_attribute', 'security');
  }],
]);

let environmentPromise;

async function environment() {
  if (environmentPromise !== undefined) return environmentPromise;
  environmentPromise = (async () => {
    const runtimeRecord = JSON.parse(
      await stableBytes(runtimeRecordIdentity),
    );
    const verifierBytes = await stableBytes(runtimeRecord.replay_verifier);
    const verifier = await import(
      `data:text/javascript;base64,${verifierBytes.toString('base64')}`
    );
    const policy = verifier.frozenRequirementsExecutionPolicy(28);
    assert.equal(policy.version, 28);
    assert.equal(Object.keys(runtimeRecord.frozen_inputs).length, 10);
    assert.equal(Object.keys(policy.inputs).length, 10);
    assert.equal(Object.keys(policy.runtime_bundle).length, 8);
    for (let version = 2; version <= 27; version += 1) {
      assert.equal(
        verifier.frozenRequirementsExecutionPolicy(version),
        undefined,
      );
    }
    const validateSchema = new Ajv2020({
      allErrors: true,
      strict: false,
    }).compile(JSON.parse(
      await stableBytes(runtimeRecord.frozen_inputs.schema),
    ));
    const frozen = await verifier.frozenRequirementsRuntime(
      packageRoot,
      28,
      runtimeRecord.frozen_inputs,
    );
    const v28Design = (
      await stableBytes(v28DesignIdentity)
    ).toString('utf8');
    return {
      frozen,
      policy,
      runtimeRecord,
      v28Design,
      validateSchema,
    };
  })();
  return environmentPromise;
}

after(async () => {
  if (environmentPromise === undefined) return;
  const { frozen } = await environmentPromise;
  await rm(frozen.root, { recursive: true, force: true });
});

function outcomes(cases, validateSchema, frozenValidator) {
  return cases.map(({ id, value }) => ({
    id,
    schemaAccepted: validateSchema(value),
    currentAccepted: currentValidateRequirements(value).length === 0,
    frozenAccepted: frozenValidator.validateRequirements(value).length === 0,
  }));
}

function wrongAcceptances(result) {
  return result.filter((item) => (
    item.schemaAccepted
    || item.currentAccepted
    || item.frozenAccepted
  ));
}

function parityMismatches(result) {
  return result.filter((item) => (
    new Set([
      item.schemaAccepted,
      item.currentAccepted,
      item.frozenAccepted,
    ]).size !== 1
  ));
}

test('v29 RED stable-loads exact v28 10/8 authority and current v28', async () => {
  const { frozen, policy, runtimeRecord } = await environment();
  assert.equal(policy.version, 28);
  assert.equal(Object.keys(runtimeRecord.frozen_inputs).length, 10);
  assert.equal(frozen.closure.length, 8);
  assert.deepEqual(frozen.closure, Object.keys(policy.runtime_bundle).sort());
  assert.equal(currentValidateRequirements(canonicalV28()).length, 0);
});

test('v29 RED executes exactly 27 serialized adversarial cases', () => {
  assert.equal(PHRASE_ALIAS_CASES.length, 12);
  assert.equal(SECRET_CASES.length, 7);
  assert.equal(QUALITY_REFERENCE_CASES.length, 6);
  assert.equal(DEFINITION_CASES.length, 2);
  assert.equal(
    PHRASE_ALIAS_CASES.length
      + SECRET_CASES.length
      + QUALITY_REFERENCE_CASES.length
      + DEFINITION_CASES.length,
    27,
  );
});

test('v29 RED rejects all twelve phrase and alias symbols', async () => {
  const { frozen, validateSchema } = await environment();
  const result = outcomes(
    PHRASE_ALIAS_CASES,
    validateSchema,
    frozen.validator,
  );
  assert.deepEqual(wrongAcceptances(result), []);
  assert.deepEqual(parityMismatches(result), []);
});

test('v29 RED has seven-case Schema/current/frozen secret parity', async () => {
  const { frozen, validateSchema } = await environment();
  const result = outcomes(SECRET_CASES, validateSchema, frozen.validator);
  assert.deepEqual(wrongAcceptances(result), []);
  assert.deepEqual(parityMismatches(result), []);
});

test('v29 RED structurally rejects quality and dangling-ref cases', async () => {
  const { frozen, validateSchema } = await environment();
  const result = outcomes(
    QUALITY_REFERENCE_CASES,
    validateSchema,
    frozen.validator,
  );
  assert.deepEqual(wrongAcceptances(result), []);
  assert.deepEqual(parityMismatches(result), []);
});

test('v29 RED binds both definition outcomes and removes design mismatch', async () => {
  const { frozen, v28Design, validateSchema } = await environment();
  const result = outcomes(DEFINITION_CASES, validateSchema, frozen.validator);
  assert.deepEqual(wrongAcceptances(result), []);
  const definitionRow = v28Design
    .split('\n')
    .find((line) => line.startsWith('| definition |'));
  assert.notEqual(definitionRow, undefined);
  assert.equal(
    (definitionRow.match(/quality_attribute/g) ?? []).length,
    0,
    definitionRow,
  );
});
