import assert from 'node:assert/strict';
import test from 'node:test';

import { projectRegisteredArtifact } from '../../lib/artifact-catalog.mjs';
import { validateRequirements } from '../../lib/requirements.mjs';
import {
  machineFixture,
  registeredFixture,
} from '../helpers/artifact-catalog-fixtures.mjs';
import { requirementsDocument } from '../helpers/requirements-v38.mjs';

// The closed decision node is implemented twice on purpose: lib/artifact-catalog.mjs
// validates it for the catalog-projected Machine contracts and lib/requirements.mjs
// validates it inside its own independent Requirements runtime. Neither imports the
// other, so this battery is the only thing that keeps the two shapes from drifting.
// Every case must be accepted or rejected identically by both implementations.

function node(overrides = {}) {
  return {
    decision_id: 'DEC-000042',
    question: 'Which store owns the ledger of record?',
    options: [
      { label: 'primary', rejected_reason: null },
      { label: 'replica', rejected_reason: 'A replica cannot accept writes.' },
    ],
    chosen: 'primary',
    rationale: 'The primary store already holds write authority.',
    provenance: 'user-decided',
    fact_refs: ['lib/artifact-catalog.mjs:1'],
    ...overrides,
  };
}

function option(overrides = {}) {
  return { label: 'replica', rejected_reason: 'A replica cannot accept writes.', ...overrides };
}

function catalogAccepts(decisions) {
  const machine = machineFixture('test-spec');
  machine.decisions = decisions;
  try {
    const fixture = registeredFixture('test-spec', { machine });
    projectRegisteredArtifact({
      sourceBytes: fixture.bytes,
      manifestNodeSnapshot: fixture.node,
      manifestProjectId: fixture.manifest.project_id,
    });
    return true;
  } catch {
    return false;
  }
}

function requirementsAccepts(decisions) {
  const document = requirementsDocument({
    includeQuality: true,
    includeUncertainty: true,
  });
  document.decisions = decisions;
  return validateRequirements(document).length === 0;
}

const CASES = [
  ['empty decisions array', [], true],
  ['canonical decision node', [node()], true],
  ['recommended-accepted provenance', [node({ provenance: 'recommended-accepted' })], true],
  ['agent-observed provenance', [node({ provenance: 'agent-observed' })], true],
  ['empty fact_refs', [node({ fact_refs: [] })], true],
  ['three options with one chosen', [node({
    options: [
      option({ label: 'primary', rejected_reason: null }),
      option(),
      option({ label: 'external', rejected_reason: 'Adds a third trust zone.' }),
    ],
  })], true],
  ['two distinct decisions', [node(), node({ decision_id: 'DEC-000043' })], true],

  ['duplicate decision identity', [node(), node()], false],
  ['unknown node key', [{ ...node(), owner: 'platform' }], false],
  ['missing fact_refs key', [(() => {
    const value = node();
    delete value.fact_refs;
    return value;
  })()], false],
  ['missing rationale key', [(() => {
    const value = node();
    delete value.rationale;
    return value;
  })()], false],
  ['short decision identity', [node({ decision_id: 'DEC-42' })], false],
  ['unprefixed decision identity', [node({ decision_id: '000042' })], false],
  ['lowercase decision identity', [node({ decision_id: 'dec-000042' })], false],
  ['nonstring decision identity', [node({ decision_id: 42 })], false],
  ['empty question', [node({ question: '' })], false],
  ['whitespace question', [node({ question: '   ' })], false],
  ['nonstring question', [node({ question: null })], false],
  ['empty rationale', [node({ rationale: '' })], false],
  ['unknown provenance', [node({ provenance: 'inferred' })], false],
  ['nonstring provenance', [node({ provenance: null })], false],
  ['single option', [node({ options: [option({ label: 'primary', rejected_reason: null })] })], false],
  ['no options', [node({ options: [] })], false],
  ['options is not an array', [node({ options: {} })], false],
  ['duplicate option labels', [node({
    options: [option({ label: 'primary', rejected_reason: null }), option({ label: 'primary' })],
  })], false],
  ['chosen names no option', [node({ chosen: 'tertiary' })], false],
  ['empty chosen', [node({ chosen: '' })], false],
  ['chosen option carries a rejected_reason', [node({
    options: [option({ label: 'primary', rejected_reason: 'Still rejected.' }), option()],
  })], false],
  ['rejected option carries a null reason', [node({
    options: [option({ label: 'primary', rejected_reason: null }), option({ rejected_reason: null })],
  })], false],
  ['rejected option carries an empty reason', [node({
    options: [option({ label: 'primary', rejected_reason: null }), option({ rejected_reason: '' })],
  })], false],
  ['empty option label', [node({
    options: [option({ label: 'primary', rejected_reason: null }), option({ label: '' })],
  })], false],
  ['unknown option key', [node({
    options: [option({ label: 'primary', rejected_reason: null }), { ...option(), weight: 1 }],
  })], false],
  ['option missing rejected_reason', [node({
    options: [option({ label: 'primary', rejected_reason: null }), { label: 'replica' }],
  })], false],
  ['option is not an object', [node({
    options: [option({ label: 'primary', rejected_reason: null }), 'replica'],
  })], false],
  ['duplicate fact_refs', [node({ fact_refs: ['lib/a.mjs:1', 'lib/a.mjs:1'] })], false],
  ['empty fact_refs member', [node({ fact_refs: [''] })], false],
  ['nonstring fact_refs member', [node({ fact_refs: [1] })], false],
  ['fact_refs is not an array', [node({ fact_refs: 'lib/a.mjs:1' })], false],
  ['decisions is not an array', {}, false],
  ['decision node is not an object', ['DEC-000042'], false],
];

test('both independent decision runtimes agree on the whole closed-shape battery', () => {
  for (const [name, decisions, expected] of CASES) {
    assert.equal(catalogAccepts(decisions), expected, `catalog:${name}`);
    assert.equal(requirementsAccepts(decisions), expected, `requirements:${name}`);
  }
});

test('the battery exercises both outcomes and every decision node key', () => {
  assert.ok(CASES.some(([, , expected]) => expected === true));
  assert.ok(CASES.some(([, , expected]) => expected === false));
  assert.equal(new Set(CASES.map(([name]) => name)).size, CASES.length);
  for (const key of [
    'decision_id', 'question', 'options', 'chosen', 'rationale', 'provenance',
    'fact_refs', 'rejected_reason', 'label',
  ]) {
    assert.ok(
      CASES.some(([name]) => name.includes(key.replace('_', ' ')) || name.includes(key)),
      key,
    );
  }
});

test('the Requirements runtime alone applies its house secret sanitization', () => {
  const secret = [node({ rationale: 'The token AKIAIOSFODNN7EXAMPLE stays in place.' })];
  assert.equal(catalogAccepts(secret), true);
  assert.equal(requirementsAccepts(secret), false);
});
