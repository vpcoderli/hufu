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

test('the ordinary current policy remains a valid control', async () => {
  const policy = await policyCopy();
  assert.equal(validatePolicy(policy), policy);
  assert.doesNotThrow(() => generatedPolicy(policy, 'sha256:control'));
});

test('a non-enumerable unknown policy-root key is rejected', async () => {
  const policy = await policyCopy();
  Object.defineProperty(policy, 'hidden_root', {
    value: true,
    enumerable: false,
  });
  assert.throws(
    () => validatePolicy(policy),
    /policy has unknown or missing own keys/,
  );
});

test('a symbol policy-root key is rejected', async () => {
  const policy = await policyCopy();
  policy[Symbol('hidden-root')] = true;
  assert.throws(
    () => validatePolicy(policy),
    /policy has unknown or missing own keys/,
  );
});

test('an accessor policy-root field is rejected without invocation', async () => {
  const policy = await policyCopy();
  let getterCalls = 0;
  Object.defineProperty(policy, 'policy_version', {
    configurable: true,
    enumerable: true,
    get() {
      getterCalls += 1;
      return 35;
    },
  });
  assert.throws(
    () => validatePolicy(policy),
    /policy must use enumerable data properties/,
  );
  assert.equal(getterCalls, 0);
});

test('a non-enumerable unknown override-map key is rejected', async () => {
  const policy = await policyCopy();
  Object.defineProperty(policy.verb_form_overrides, 'hidden_override', {
    value: policy.verb_form_overrides.allow,
    enumerable: false,
  });
  assert.throws(
    () => validatePolicy(policy),
    /verb_form_overrides has unknown or missing own keys/,
  );
});

test('a symbol override-map key is rejected', async () => {
  const policy = await policyCopy();
  policy.verb_form_overrides[Symbol('hidden-override')] =
    policy.verb_form_overrides.allow;
  assert.throws(
    () => validatePolicy(policy),
    /verb_form_overrides has unknown or missing own keys/,
  );
});

test('an accessor reviewed-base override is rejected without invocation', async () => {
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
  assert.throws(
    () => validatePolicy(policy),
    /verb_form_overrides must use enumerable data properties/,
  );
  assert.equal(getterCalls, 0);
});

test('a non-enumerable unknown single-override key is rejected', async () => {
  const policy = await policyCopy();
  Object.defineProperty(policy.verb_form_overrides.allow, 'hidden_form', {
    value: [],
    enumerable: false,
  });
  assert.throws(
    () => validatePolicy(policy),
    /override for allow has unknown or missing own keys/,
  );
});

test('a symbol single-override key is rejected', async () => {
  const policy = await policyCopy();
  policy.verb_form_overrides.allow[Symbol('hidden-form')] = [];
  assert.throws(
    () => validatePolicy(policy),
    /override for allow has unknown or missing own keys/,
  );
});

test('an accessor override field is rejected without invocation', async () => {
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
  assert.throws(
    () => validatePolicy(policy),
    /override for allow must use enumerable data properties/,
  );
  assert.equal(getterCalls, 0);
});
