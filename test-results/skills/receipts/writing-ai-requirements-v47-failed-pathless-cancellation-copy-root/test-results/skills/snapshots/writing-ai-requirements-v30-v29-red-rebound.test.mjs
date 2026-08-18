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
    path: 'test-results/skills/writing-ai-requirements-v28-frozen-runtime.json',
    sha256: 'sha256:ffd07da74cbc5c864d4af3d7a9ec65023669bcf81758312c3947e87c1f9f61da',
    byte_length: 3750,
    mtime_ms: 1785314356077.1782,
    mtime: '2026-07-29T08:39:16.077Z',
  },
  design: {
    path:
      'docs/superpowers/specs/'
      + '2026-07-29-writing-ai-requirements-v28-symbol-refs-design.md',
    sha256: 'sha256:edd81a1533c4ddb34fea137ff2fc3d0c4d2fb22a2c7215ed18a6343a8e16773c',
    byte_length: 9558,
    mtime_ms: 1785312534773.6255,
    mtime: '2026-07-29T08:08:54.774Z',
  },
  matrix: {
    path: 'tests/contracts/writing-ai-requirements-v28-frozen-matrix.test.mjs',
    sha256: 'sha256:ced49e90ef2f47b4b82d5a842c2e143a8365fb16195fdfc01366bbb3ca232705',
    byte_length: 24914,
    mtime_ms: 1785314681676.8186,
    mtime: '2026-07-29T08:44:41.677Z',
  },
  fixture: {
    path: 'tests/helpers/requirements-v28.mjs',
    sha256: 'sha256:0bfe1f422eab59e130daf9352cff0283283157c62b1465763a270a1f77856900',
    byte_length: 7484,
    mtime_ms: 1785313150848.592,
    mtime: '2026-07-29T08:19:10.849Z',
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
    assert.ok(Number.isInteger(FS_CONSTANTS.O_NOFOLLOW));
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

function casesFrom(canonical, definitions) {
  return definitions.map(([id, mutate]) => {
    const value = canonical();
    mutate(value);
    return { id, value };
  });
}

let environmentPromise;

async function environment() {
  if (environmentPromise !== undefined) return environmentPromise;
  environmentPromise = (async () => {
    const [recordBytes, designBytes, matrixBytes, fixtureBytes] =
      await Promise.all([
        stableBytes(identities.record),
        stableBytes(identities.design),
        stableBytes(identities.matrix),
        stableBytes(identities.fixture),
      ]);
    assert.equal(matrixBytes.length, 24914);
    const record = JSON.parse(recordBytes);
    const verifierBytes = await stableBytes(record.replay_verifier);
    const verifier = await import(
      `data:text/javascript;base64,${verifierBytes.toString('base64')}`
    );
    const fixture = await import(
      `data:text/javascript;base64,${fixtureBytes.toString('base64')}`
    );
    const policy = verifier.frozenRequirementsExecutionPolicy(28);
    const frozen = await verifier.frozenRequirementsRuntime(
      packageRoot,
      28,
      record.frozen_inputs,
    );
    const schema = JSON.parse(
      await stableBytes(record.frozen_inputs.schema),
    );
    return {
      canonical() {
        return fixture.requirementsDocument({
          includeQuality: true,
          includeUncertainty: true,
        });
      },
      concept: fixture.concept,
      design: designBytes.toString('utf8'),
      frozen,
      policy,
      record,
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

function outcomes(cases, validateSchema, validator) {
  return cases.map(({ id, value }) => {
    const runtimeAccepted = validator.validateRequirements(value).length === 0;
    return {
      id,
      schemaAccepted: validateSchema(value),
      savedCurrentV28Accepted: runtimeAccepted,
      trueFrozenAccepted: runtimeAccepted,
    };
  });
}

function wrongAcceptances(result) {
  return result.filter((item) => (
    item.schemaAccepted
    || item.savedCurrentV28Accepted
    || item.trueFrozenAccepted
  ));
}

function parityMismatches(result) {
  return result.filter((item) => (
    new Set([
      item.schemaAccepted,
      item.savedCurrentV28Accepted,
      item.trueFrozenAccepted,
    ]).size !== 1
  ));
}

async function adversarialCases() {
  const { canonical, concept } = await environment();
  const phraseAliases = [
    'user_if_approved_then_delete',
    'request_and_result',
    'however',
    'otherwise',
    'provided_that',
    'once',
    'postgres_compatible',
    'aws_s3',
    'k8s',
    'rabbit',
    'rabbit_mq',
    'postgresql_wire',
  ].map((symbol) => [
    `phrase-alias-${symbol}`,
    (value) => { value.goals[0].object.symbol = symbol; },
  ]);
  const secrets = [
    ['bearer-source', (value) => {
      value.goals[0].source_refs = ['Bearer abcdefghijklmnop'];
    }],
    ['basic-source', (value) => {
      value.non_goals[0].source_refs =
        ['Authorization: Basic dXNlcjpwYXNz'];
    }],
    ['sk-proj-source', (value) => {
      value.global_constraints[0].source_refs =
        ['sk-proj-abcdefgh12345678'];
    }],
    ['ghp-term', (value) => {
      value.terminology[0].term = 'ghp_abcdefghijklmnopqrstuvwxyz';
    }],
    ['xoxb-source', (value) => {
      value.requirements[0].statement.source_refs =
        ['xoxb-1234567890-abcdefghijkl'];
    }],
    ['aws-source', (value) => {
      value.assumptions[0].statement.source_refs =
        ['AKIA1234567890ABCDEF'];
    }],
    ['pem-source', (value) => {
      value.blocking_questions[0].question.source_refs = [
        '-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----',
      ];
    }],
  ];
  const qualityReferences = [
    ['unmatched-quality', (value) => {
      value.requirements[0].constraints.pop();
    }],
    ['duplicate-quality-match', (value) => {
      value.requirements[0].constraints.push(
        structuredClone(value.requirements[0].constraints.at(-1)),
      );
    }],
    ['duplicate-quality-claim', (value) => {
      value.global_constraints.push(
        structuredClone(value.global_constraints.at(-1)),
      );
    }],
    ['dangling-condition-req', (value) => {
      value.goals[0].qualifiers.push({
        qualifier_kind: 'condition_ref',
        reference: 'REQ-ORD-999',
      });
    }],
    ['dangling-condition-asm', (value) => {
      value.goals[0].qualifiers.push({
        qualifier_kind: 'condition_ref',
        reference: 'ASM-ORD-999',
      });
    }],
    ['dangling-temporal', (value) => {
      value.goals[0].qualifiers.push({
        qualifier_kind: 'temporal_ref',
        relation: 'after',
        reference: 'REQ-ORD-999',
      });
    }],
  ];
  const definitions = [
    ['definition-quality-subject', (value) => {
      value.terminology[0].definition.subject =
        concept('quality_attribute', 'security');
    }],
    ['definition-quality-object', (value) => {
      value.terminology[0].definition.object =
        concept('quality_attribute', 'security');
    }],
  ];
  return {
    definitions: casesFrom(canonical, definitions),
    phraseAliases: casesFrom(canonical, phraseAliases),
    qualityReferences: casesFrom(canonical, qualityReferences),
    secrets: casesFrom(canonical, secrets),
  };
}

test('v30 rebound binds exact saved current-v28 and true-frozen 10/8', async () => {
  const { canonical, frozen, policy, record } = await environment();
  assert.equal(policy.version, 28);
  assert.equal(Object.keys(record.frozen_inputs).length, 10);
  assert.equal(Object.keys(policy.runtime_bundle).length, 8);
  assert.equal(frozen.closure.length, 8);
  assert.equal(frozen.validator.validateRequirements(canonical()).length, 0);
  assert.equal(
    record.frozen_inputs.validator.sha256,
    'sha256:24f5ef7d01654278ef28d968b179cbc285cfd1eb29e27f20af304ae06250c412',
  );
});

test('v30 rebound executes the original exact 27 cases', async () => {
  const cases = await adversarialCases();
  assert.equal(cases.phraseAliases.length, 12);
  assert.equal(cases.secrets.length, 7);
  assert.equal(cases.qualityReferences.length, 6);
  assert.equal(cases.definitions.length, 2);
});

test('v30 rebound reproduces twelve v28 phrase and alias acceptances', async () => {
  const [{ frozen, validateSchema }, cases] = await Promise.all([
    environment(),
    adversarialCases(),
  ]);
  const result = outcomes(cases.phraseAliases, validateSchema, frozen.validator);
  assert.equal(wrongAcceptances(result).length, 0);
  assert.equal(parityMismatches(result).length, 0);
});

test('v30 rebound reproduces seven v28 Schema/runtime secret splits', async () => {
  const [{ frozen, validateSchema }, cases] = await Promise.all([
    environment(),
    adversarialCases(),
  ]);
  const result = outcomes(cases.secrets, validateSchema, frozen.validator);
  assert.equal(wrongAcceptances(result).length, 0);
  assert.equal(parityMismatches(result).length, 0);
});

test('v30 rebound reproduces six v28 quality/reference splits', async () => {
  const [{ frozen, validateSchema }, cases] = await Promise.all([
    environment(),
    adversarialCases(),
  ]);
  const result = outcomes(
    cases.qualityReferences,
    validateSchema,
    frozen.validator,
  );
  assert.equal(wrongAcceptances(result).length, 0);
  assert.equal(parityMismatches(result).length, 0);
});

test('v30 rebound reproduces the two v28 definition design errors', async () => {
  const [{ design, frozen, validateSchema }, cases] = await Promise.all([
    environment(),
    adversarialCases(),
  ]);
  const result = outcomes(cases.definitions, validateSchema, frozen.validator);
  assert.equal(wrongAcceptances(result).length, 0);
  const definitionRow = design
    .split('\n')
    .find((line) => line.startsWith('| definition |'));
  assert.notEqual(definitionRow, undefined);
  assert.equal(
    (definitionRow.match(/quality_attribute/g) ?? []).length,
    0,
    definitionRow,
  );
});
