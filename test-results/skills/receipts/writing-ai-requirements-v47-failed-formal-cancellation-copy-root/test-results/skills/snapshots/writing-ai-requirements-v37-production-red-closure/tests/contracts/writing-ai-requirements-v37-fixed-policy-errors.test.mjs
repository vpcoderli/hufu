import assert from 'node:assert/strict';
import {
  readFile,
  readdir,
} from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  generatedPolicy,
  parsePolicyBytes,
  validatePolicy,
} from '../../scripts/generate-requirements-label-policy.mjs';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const ERRORS = Object.freeze({
  policyOrdinary:
    'Policy structure error: policy must be an ordinary object',
  policyKeys:
    'Policy structure error: policy keys must exactly match reviewed keys',
  policyData:
    'Policy structure error: policy fields must be enumerable data properties',
  mapOrdinary:
    'Policy structure error: verb_form_overrides must be an ordinary object',
  mapKeys:
    'Policy structure error: verb_form_overrides keys must exactly match reviewed keys',
  mapData:
    'Policy structure error: verb_form_overrides fields must be enumerable data properties',
  overrideOrdinary:
    'Policy structure error: verb override must be an ordinary object',
  overrideKeys:
    'Policy structure error: verb override keys must exactly match reviewed keys',
  overrideData:
    'Policy structure error: verb override fields must be enumerable data properties',
});

function absolute(relative) {
  return path.join(packageRoot, relative);
}

async function currentPolicy() {
  const candidates = (await readdir(absolute('policies')))
    .map((name) => {
      const match = /^requirements-label-policy-v(\d+)\.json$/.exec(name);
      return match === null
        ? undefined
        : { name, version: Number(match[1]) };
    })
    .filter((candidate) => candidate !== undefined)
    .sort((left, right) => right.version - left.version);
  assert.ok(candidates.length > 0);
  return parsePolicyBytes(await readFile(
    absolute(`policies/${candidates[0].name}`),
  ));
}

async function policyCopy() {
  return structuredClone(await currentPolicy());
}

function thrownMessage(run, expected, forbidden = []) {
  let captured;
  try {
    run();
  } catch (error) {
    captured = error;
  }
  assert.notEqual(captured, undefined);
  assert.equal(captured.constructor, Error);
  assert.equal(captured.message, expected);
  assert.doesNotMatch(captured.message, /[\r\n]/);
  for (const fragment of forbidden) {
    assert.equal(captured.message.includes(fragment), false, fragment);
  }
}

test('the ordinary current policy remains a valid control', async () => {
  const policy = await policyCopy();
  assert.equal(validatePolicy(policy), policy);
  assert.doesNotThrow(() => generatedPolicy(policy, 'sha256:control'));
});

test('unknown non-enumerable map key is fixed and non-disclosing', async () => {
  const policy = await policyCopy();
  Object.defineProperty(
    policy.verb_form_overrides,
    'SECRET_TOKEN\nFORGED_LOG_LINE',
    {
      value: policy.verb_form_overrides.allow,
      enumerable: false,
    },
  );
  thrownMessage(
    () => validatePolicy(policy),
    ERRORS.mapKeys,
    ['SECRET_TOKEN', 'FORGED_LOG_LINE'],
  );
});

test('map symbol description is fixed and non-disclosing', async () => {
  const policy = await policyCopy();
  policy.verb_form_overrides[
    Symbol('SECRET_TOKEN\nFORGED_SYMBOL_LINE')
  ] = policy.verb_form_overrides.allow;
  thrownMessage(
    () => validatePolicy(policy),
    ERRORS.mapKeys,
    ['SECRET_TOKEN', 'FORGED_SYMBOL_LINE'],
  );
});

for (const [name, value, forbidden] of [
  ['null', null, []],
  ['array', [], []],
  ['string primitive', 'SECRET_TOKEN\nFORGED_VALUE', [
    'SECRET_TOKEN',
    'FORGED_VALUE',
  ]],
  ['number primitive', 37, []],
]) {
  test(`override map ${name} uses the fixed ordinary-object error`, async () => {
    const policy = await policyCopy();
    policy.verb_form_overrides = value;
    thrownMessage(
      () => validatePolicy(policy),
      ERRORS.mapOrdinary,
      forbidden,
    );
  });
}

test('missing map key uses the fixed structural error', async () => {
  const policy = await policyCopy();
  delete policy.verb_form_overrides.allow;
  thrownMessage(
    () => validatePolicy(policy),
    ERRORS.mapKeys,
    ['allow'],
  );
});

test('extra hostile map key uses the fixed structural error', async () => {
  const policy = await policyCopy();
  policy.verb_form_overrides['SECRET_TOKEN\nFORGED_EXTRA'] =
    policy.verb_form_overrides.allow;
  thrownMessage(
    () => validatePolicy(policy),
    ERRORS.mapKeys,
    ['SECRET_TOKEN', 'FORGED_EXTRA'],
  );
});

test('override-map accessor fails without getter invocation', async () => {
  const policy = await policyCopy();
  const original = policy.verb_form_overrides.allow;
  let getterCalls = 0;
  Object.defineProperty(policy.verb_form_overrides, 'allow', {
    configurable: true,
    enumerable: true,
    get() {
      getterCalls += 1;
      return original;
    },
  });
  let captured;
  try {
    validatePolicy(policy);
  } catch (error) {
    captured = error;
  }
  assert.equal(getterCalls, 0);
  assert.notEqual(captured, undefined);
  thrownMessage(() => { throw captured; }, ERRORS.mapData);
});

for (const [name, value] of [
  ['null', null],
  ['array', []],
]) {
  test(`single override ${name} uses a fixed base-free error`, async () => {
    const policy = await policyCopy();
    policy.verb_form_overrides.allow = value;
    thrownMessage(
      () => validatePolicy(policy),
      ERRORS.overrideOrdinary,
      ['allow'],
    );
  });
}

test('single override missing key uses the fixed structural error', async () => {
  const policy = await policyCopy();
  delete policy.verb_form_overrides.allow.past;
  thrownMessage(
    () => validatePolicy(policy),
    ERRORS.overrideKeys,
    ['allow', 'past'],
  );
});

test('single override extra hostile key uses the fixed structural error', async () => {
  const policy = await policyCopy();
  policy.verb_form_overrides.allow['SECRET_TOKEN\nFORGED_FORM'] = [];
  thrownMessage(
    () => validatePolicy(policy),
    ERRORS.overrideKeys,
    ['allow', 'SECRET_TOKEN', 'FORGED_FORM'],
  );
});

test('single-override accessor fails without getter invocation', async () => {
  const policy = await policyCopy();
  const original = policy.verb_form_overrides.allow.past;
  let getterCalls = 0;
  Object.defineProperty(policy.verb_form_overrides.allow, 'past', {
    configurable: true,
    enumerable: true,
    get() {
      getterCalls += 1;
      return original;
    },
  });
  let captured;
  try {
    validatePolicy(policy);
  } catch (error) {
    captured = error;
  }
  assert.equal(getterCalls, 0);
  assert.notEqual(captured, undefined);
  thrownMessage(() => { throw captured; }, ERRORS.overrideData);
});

test('root extra hostile key uses the fixed structural error', async () => {
  const policy = await policyCopy();
  policy['SECRET_TOKEN\nFORGED_ROOT'] = true;
  thrownMessage(
    () => validatePolicy(policy),
    ERRORS.policyKeys,
    ['SECRET_TOKEN', 'FORGED_ROOT'],
  );
});

test('root missing key uses the fixed structural error', async () => {
  const policy = await policyCopy();
  delete policy.policy_kind;
  thrownMessage(
    () => validatePolicy(policy),
    ERRORS.policyKeys,
    ['policy_kind'],
  );
});

test('root symbol description is fixed and non-disclosing', async () => {
  const policy = await policyCopy();
  policy[Symbol('SECRET_TOKEN\nFORGED_ROOT_SYMBOL')] = true;
  thrownMessage(
    () => validatePolicy(policy),
    ERRORS.policyKeys,
    ['SECRET_TOKEN', 'FORGED_ROOT_SYMBOL'],
  );
});

test('root accessor fails without getter invocation', async () => {
  const policy = await policyCopy();
  let getterCalls = 0;
  Object.defineProperty(policy, 'policy_version', {
    configurable: true,
    enumerable: true,
    get() {
      getterCalls += 1;
      return 37;
    },
  });
  let captured;
  try {
    validatePolicy(policy);
  } catch (error) {
    captured = error;
  }
  assert.equal(getterCalls, 0);
  assert.notEqual(captured, undefined);
  thrownMessage(() => { throw captured; }, ERRORS.policyData);
});

test('null root uses the fixed ordinary-object error', () => {
  thrownMessage(
    () => validatePolicy(null),
    ERRORS.policyOrdinary,
  );
});
