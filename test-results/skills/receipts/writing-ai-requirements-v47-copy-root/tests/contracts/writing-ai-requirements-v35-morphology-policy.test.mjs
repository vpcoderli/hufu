import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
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
const V34_IDENTITIES = Object.freeze([
  Object.freeze({
    path:
      'test-results/skills/raw/'
      + 'writing-ai-requirements-v34-attempt-1-green.md',
    sha256:
      'sha256:818f32f5f2bda07ab93be4bfe33f45ec3cb9f367f541b6c371aa024fb24c7e7b',
    byteLength: 36083,
  }),
  Object.freeze({
    path:
      'test-results/skills/results/'
      + 'writing-ai-requirements-v34-attempt-1-result.json',
    sha256:
      'sha256:edc39611356965deb84bb59fdf5b2091e314df2d22212ff7e75eb6d706c3c97c',
    byteLength: 937,
  }),
  Object.freeze({
    path: 'test-results/skills/writing-ai-requirements-v34.json',
    sha256:
      'sha256:5a44d363c385723e36412af3917844037f248e63ee9a22b80e6ce4cdeb41314e',
    byteLength: 4949,
  }),
  Object.freeze({
    path: 'test-results/skills/writing-ai-requirements-v34-frozen-runtime.json',
    sha256:
      'sha256:7ee1088d2711fd98fa564977c5d3ef1bbb7a58986c7cd88e8885a36479b48563',
    byteLength: 4395,
  }),
]);
const CASES = Object.freeze([
  Object.freeze({
    base: 'stop',
    third_person_singular: ['stops'],
    past: ['stopped'],
    gerund: ['stopping'],
    wrong: ['stoped', 'stoping'],
  }),
  Object.freeze({
    base: 'run',
    third_person_singular: ['runs'],
    past: ['ran'],
    gerund: ['running'],
    wrong: ['runed', 'runing'],
  }),
  Object.freeze({
    base: 'plan',
    third_person_singular: ['plans'],
    past: ['planned'],
    gerund: ['planning'],
    wrong: ['planed', 'planing'],
  }),
]);

function absolute(relative) {
  return path.join(packageRoot, relative);
}

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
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

function addCase(policy, entry, { withOverride }) {
  policy.reviewed_verb_bases.push(entry.base);
  if (withOverride) {
    policy.verb_form_overrides[entry.base] = {
      third_person_singular: [...entry.third_person_singular],
      past: [...entry.past],
      gerund: [...entry.gerund],
      additional: [],
    };
  }
}

test('v34 evaluator evidence and all ten frozen inputs remain byte-bound', async () => {
  for (const identity of V34_IDENTITIES) {
    const bytes = await readFile(absolute(identity.path));
    assert.equal(sha256(bytes), identity.sha256, identity.path);
    assert.equal(bytes.length, identity.byteLength, identity.path);
  }
  const record = JSON.parse(await readFile(absolute(
    'test-results/skills/writing-ai-requirements-v34-frozen-runtime.json',
  )));
  assert.equal(Object.keys(record.frozen_inputs).length, 10);
  for (const identity of [
    ...Object.values(record.frozen_inputs),
    record.replay_verifier,
  ]) {
    const bytes = await readFile(absolute(identity.path));
    assert.equal(sha256(bytes), identity.sha256, identity.path);
    assert.equal(bytes.length, identity.byte_length, identity.path);
  }
});

test('the unmodified current reviewed policy is a valid control', async () => {
  const policy = await currentPolicy();
  assert.equal(validatePolicy(policy), policy);
  assert.doesNotThrow(() => generatedPolicy(policy, 'sha256:control'));
});

for (const entry of CASES) {
  test(`${entry.base} missing override uses the fixed map structure error`, async () => {
    const policy = await currentPolicy();
    addCase(policy, entry, { withOverride: false });
    assert.throws(
      () => validatePolicy(policy),
      {
        name: 'Error',
        message:
          'Policy structure error: verb_form_overrides keys '
          + 'must exactly match reviewed keys',
      },
    );
  });

  test(`${entry.base} with audited explicit forms generates safely`, async () => {
    const policy = await currentPolicy();
    addCase(policy, entry, { withOverride: true });
    validatePolicy(policy);
    const generated = generatedPolicy(policy, 'sha256:test');
    for (const form of [
      entry.base,
      ...entry.third_person_singular,
      ...entry.past,
      ...entry.gerund,
    ]) {
      assert.ok(generated.runtimeVerbForms.includes(form), form);
    }
    for (const wrong of entry.wrong) {
      assert.ok(!generated.runtimeVerbForms.includes(wrong), wrong);
    }
  });
}
