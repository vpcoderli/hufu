import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import Ajv2020 from 'ajv/dist/2020.js';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const RECORD = Object.freeze({
  path: 'test-results/skills/writing-ai-requirements-v35-frozen-runtime.json',
  sha256: 'sha256:0e64a026630ca76a6e39ac6af4b55bbd34190f85d43ff75caf07b07043fc044d',
  byte_length: 4397,
});
const HELPER = Object.freeze({
  path: 'tests/helpers/requirements-v35.mjs',
  sha256: 'sha256:89809e404fc4a6c57d3a870191e885fa04a1a0f2ab9bd5f169627a9269ea75f7',
  byte_length: 8657,
});
const GENERATION_SOURCES = Object.freeze({
  policy: Object.freeze({
    path:
      'test-results/skills/snapshots/'
      + 'writing-ai-requirements-v36-production-red-closure/'
      + 'policies/requirements-label-policy-v35.json',
    sha256:
      'sha256:57959fbf87475f0941b3844fd99a56b3186387f9128c7e07778cec91c2bc2c77',
    byte_length: 5951,
  }),
  generator: Object.freeze({
    path:
      'test-results/skills/snapshots/'
      + 'writing-ai-requirements-v36-production-red-closure/'
      + 'scripts/generate-requirements-label-policy.mjs',
    sha256:
      'sha256:b06865c086bf9ebda5c1f216d63aeff1757fa50aa7122a47625c06e64ff2d87e',
    byte_length: 11507,
  }),
});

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
    const runtimeRecord = JSON.parse(await exactBytes(RECORD));
    const verifierBytes = await exactBytes(runtimeRecord.replay_verifier);
    const verifier = await import(
      `data:text/javascript;base64,${verifierBytes.toString('base64')}`
    );
    const frozen = await verifier.frozenRequirementsRuntime(
      packageRoot,
      35,
      runtimeRecord.frozen_inputs,
    );
    const helperSource = (await exactBytes(HELPER)).toString('utf8').replace(
      /^import \{\n  assertValidRequirementsArtifactSource,\n\} from '\.\.\/\.\.\/lib\/requirements\.mjs';\n\n/,
      '',
    );
    const fixture = await import(
      `data:text/javascript;base64,${Buffer.from(helperSource).toString('base64')}`
    );
    const schemaBytes = await exactBytes(runtimeRecord.frozen_inputs.schema);
    const validateSchema = new Ajv2020({
      allErrors: true,
      strict: false,
    }).compile(JSON.parse(schemaBytes));
    return {
      fixture,
      frozen,
      policy: verifier.frozenRequirementsExecutionPolicy(35),
      runtimeRecord,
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

function canonical(fixture) {
  return fixture.requirementsDocument({
    includeQuality: true,
    includeUncertainty: true,
  });
}

function machineSource(raw) {
  return `## Machine Requirements
\`\`\`json
${raw}
\`\`\`
`;
}

test('true frozen v35 uses one exact 10/8 data-URL authority', async () => {
  const { frozen, policy, runtimeRecord } = await environment();
  assert.equal(policy.version, 35);
  assert.equal(Object.keys(runtimeRecord.frozen_inputs).length, 10);
  assert.equal(Object.keys(runtimeRecord.generation_sources).length, 2);
  assert.equal(
    runtimeRecord.generation_sources.policy.sha256,
    GENERATION_SOURCES.policy.sha256,
  );
  assert.equal(
    runtimeRecord.generation_sources.generator.sha256,
    GENERATION_SOURCES.generator.sha256,
  );
  await Promise.all(
    Object.values(GENERATION_SOURCES).map(exactBytes),
  );
  assert.equal(Object.keys(policy.runtime_bundle).length, 8);
  assert.equal(frozen.closure.length, 8);
  assert.equal(
    frozen.closure.includes('lib/requirements.mjs'),
    true,
  );
});

test('true frozen v35 executes strict raw JSON grammar and duplicate audit', async () => {
  const { frozen } = await environment();
  const parsed = frozen.validator.parseRequirements(machineSource(String.raw`{
    "unicode":"\u4F60\u597D \uD83D\uDE00",
    "array":[-12.5e+2,true,false,null,{"value":0}],
    "__proto__":{"safe":true},
    "constructor":7
  }`));
  assert.equal(parsed.unicode, '你好 😀');
  assert.deepEqual(parsed.array, [-1250, true, false, null, { value: 0 }]);
  assert.equal(Object.hasOwn(parsed, '__proto__'), true);
  assert.equal(Object.getPrototypeOf(parsed), Object.prototype);
  assert.throws(
    () => frozen.validator.parseRequirements(machineSource(
      '{"\\u0073ensitive":1,"sensitive":2}',
    )),
    (error) => (
      error.message
      === 'Machine Requirements JSON contains a duplicate object key'
      && !error.message.includes('sensitive')
    ),
  );
  for (const raw of [
    String.raw`{"value":"\uD800"}`,
    '{"value":01}',
    '{"value":true}false',
  ]) {
    assert.throws(
      () => frozen.validator.parseRequirements(machineSource(raw)),
      /Machine Requirements JSON is invalid/,
    );
  }
});

test('true frozen v35 accepts the canonical 3.7 catalog artifact', async () => {
  const { fixture, frozen, validateSchema } = await environment();
  const document = canonical(fixture);
  assert.equal(validateSchema(document), true);
  assert.deepEqual(frozen.validator.validateRequirements(document), []);
});

test('true frozen v35 closes catalog, labels, sources, maps, and quality', async () => {
  const { fixture, frozen, validateSchema } = await environment();
  const mutations = [
    (d) => { d.concept_catalog['RQS-000001'].concept_kind = 'outcome'; },
    (d) => { d.concept_catalog['ACT-000001'].canonical_label = []; },
    (d) => { d.concept_catalog['ACT-000001'].canonical_label = 'customer_unless'; },
    (d) => { d.concept_catalog['ACT-000001'].canonical_label = 'docker'; },
    (d) => { d.concept_catalog['ACT-000001'].canonical_label = 'three_word_label'; },
    (d) => { d.goals[0].source_refs = [fixture.sourceRef('observed')]; },
    (d) => {
      d.goals[0].source_refs = [
        fixture.sourceRef(),
        fixture.sourceRef(),
      ];
    },
    (d) => { d.terminology['TRM-00001'] = d.terminology['TRM-000001']; },
    (d) => { d.assumptions['ASM-ORD-0001'] = d.assumptions['ASM-ORD-001']; },
    (d) => { d.blocking_questions['BQ-ＯＲＤ-001'] = {}; },
    (d) => { d.requirements[0].quality.kind = 'quality_claim'; },
    (d) => { d.requirements[0].quality.claim = 'QLT-000001'; },
  ];
  for (const [index, mutate] of mutations.entries()) {
    const document = canonical(fixture);
    mutate(document);
    assert.equal(validateSchema(document), false, `schema:${index}`);
    assert.notDeepEqual(
      frozen.validator.validateRequirements(document),
      [],
      `runtime:${index}`,
    );
  }
});

test('true frozen v35 rejects six reconstruction attacks in both layers', async () => {
  const { fixture, frozen, validateSchema } = await environment();
  for (const label of [
    'authorization_policy',
    'customer_produce',
    'pro_duces',
    'bear_er',
    'to_ken',
    'pri_vate',
  ]) {
    const document = canonical(fixture);
    document.concept_catalog['ACT-000001'].canonical_label = label;
    assert.equal(validateSchema(document), false, `schema:${label}`);
    assert.notDeepEqual(
      frozen.validator.validateRequirements(document),
      [],
      `runtime:${label}`,
    );
  }
});

test('true frozen v35 preserves intentional Schema/runtime graph layering', async () => {
  const { fixture, frozen, validateSchema } = await environment();
  const cases = [
    ['dangling', (d) => { d.goals[0].subject = 'RQS-999999'; }, /catalog/i],
    ['wrong-kind', (d) => { d.goals[0].subject = 'OUT-000001'; }, /subject.*request/i],
    ['orphan', (d) => {
      d.concept_catalog['MET-000099'] =
        fixture.catalogEntry('metric', ['orphan', 'metric']);
    }, /unused/i],
    ['duplicate-label', (d) => {
      d.concept_catalog['OUT-000099'] =
        structuredClone(d.concept_catalog['OUT-000001']);
      d.goals[0].object = 'OUT-000099';
    }, /duplicate/i],
  ];
  for (const [id, mutate, expected] of cases) {
    const document = canonical(fixture);
    mutate(document);
    assert.equal(validateSchema(document), true, `schema:${id}`);
    assert.match(
      frozen.validator.validateRequirements(document).join('\n'),
      expected,
      `runtime:${id}`,
    );
  }
});

test('true frozen v35 audits every frame family through catalog kinds', async () => {
  const { fixture, frozen, validateSchema } = await environment();
  const cases = [
    [(d) => d.goals[0], 'OUT-000001'],
    [(d) => d.non_goals[0], 'ACT-000001'],
    [(d) => d.global_constraints[0], 'OUT-000001'],
    [(d) => d.terminology['TRM-000001'].definition, 'ACT-000001'],
    [(d) => d.assumptions['ASM-ORD-001'].statement, 'ACT-000001'],
    [(d) => d.assumptions['ASM-ORD-001'].impact, 'ACT-000001'],
    [(d) => d.blocking_questions['BQ-ORD-001'].question, 'ACT-000001'],
    [(d) => d.blocking_questions['BQ-ORD-001'].impact, 'ACT-000001'],
    [(d) => d.requirements[0].statement, 'OUT-000001'],
    [(d) => d.requirements[0].actor, 'OUT-000001'],
    [(d) => d.requirements[0].preconditions[0], 'EVT-000001'],
    [(d) => d.requirements[0].trigger, 'OUT-000001'],
    [(d) => d.requirements[0].outcomes[0], 'ACT-000001'],
    [(d) => d.requirements[0].failure_behavior[0], 'ACT-000001'],
    [(d) => d.requirements[0].constraints[0].statement, 'OUT-000001'],
    [(d) => d.requirements[0].acceptance[0].given, 'EVT-000001'],
    [(d) => d.requirements[0].acceptance[0].when, 'OUT-000001'],
    [(d) => d.requirements[0].acceptance[0].then, 'ACT-000001'],
  ];
  for (const [index, [locate, wrongId]] of cases.entries()) {
    const document = canonical(fixture);
    locate(document).subject = wrongId;
    assert.equal(validateSchema(document), true, `schema:${index}`);
    assert.notDeepEqual(
      frozen.validator.validateRequirements(document),
      [],
      `runtime:${index}`,
    );
  }
});

test('true frozen v35 audits ID-only qualifiers and quality roles', async () => {
  const { fixture, frozen, validateSchema } = await environment();
  const valid = canonical(fixture);
  valid.goals[0].qualifiers = [{
    qualifier_kind: 'condition',
    relation: 'if',
    condition: {
      subject: 'STA-000001',
      operator: 'is',
      object: 'STA-000004',
    },
  }, {
    qualifier_kind: 'temporal',
    relation: 'after',
    event: 'EVT-000001',
  }];
  assert.equal(validateSchema(valid), true);
  assert.deepEqual(frozen.validator.validateRequirements(valid), []);

  for (const mutate of [
    (d) => { d.goals[0].qualifiers[0].condition.subject = 'ACT-000001'; },
    (d) => { d.goals[0].qualifiers[1].event = 'STA-000001'; },
    (d) => { d.requirements[0].quality.target = 'ACT-000001'; },
    (d) => {
      d.requirements[0].quality.measurement.start_event = 'STA-000001';
    },
    (d) => {
      d.requirements[0].quality.measurement.population = 'STA-000001';
    },
  ]) {
    const document = structuredClone(valid);
    mutate(document);
    assert.equal(validateSchema(document), true);
    assert.notDeepEqual(frozen.validator.validateRequirements(document), []);
  }
});

test('true frozen v35 rejects hostile JavaScript containers independently', async () => {
  const { fixture, frozen } = await environment();
  const attacks = [
    (d) => { Object.setPrototypeOf(d.concept_catalog['ACT-000001'], null); },
    (d) => { d.goals[0][Symbol('hidden')] = true; },
    (d) => { Object.defineProperty(d.goals[0].predicate, 'lemma', {
      configurable: true,
      enumerable: true,
      value: 'produces',
      writable: false,
    }); },
    (d) => { d.goals.extra = true; },
    (d) => { d.goals = new Array(1); },
  ];
  for (const mutate of attacks) {
    const document = canonical(fixture);
    mutate(document);
    assert.notDeepEqual(frozen.validator.validateRequirements(document), []);
  }
});

test('true frozen v35 artifact validator binds exact-ten frontmatter', async () => {
  const { fixture, frozen } = await environment();
  const document = fixture.requirementsDocument();
  const source = `---
schema_version: "1.0"
artifact_id: REQ-ORD-001
artifact_type: requirements
project_id: orders
status: approval-required
depends_on: ["PROF-SYS-001"]
satisfies: []
verified_by: []
implemented_by: []
supersedes: []
---
# Requirements

## Machine Requirements
\`\`\`json
${JSON.stringify(document, null, 2)}
\`\`\`
`;
  assert.doesNotThrow(
    () => frozen.validator.assertValidRequirementsArtifactSource(source),
  );
});
