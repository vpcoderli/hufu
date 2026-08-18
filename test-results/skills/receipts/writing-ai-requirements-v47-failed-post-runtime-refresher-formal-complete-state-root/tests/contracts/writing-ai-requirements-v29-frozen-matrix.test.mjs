import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, rm } from 'node:fs/promises';
import test, { after } from 'node:test';
import { fileURLToPath } from 'node:url';

import Ajv2020 from 'ajv/dist/2020.js';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const recordPath = new URL(
  '../../test-results/skills/writing-ai-requirements-v29-frozen-runtime.json',
  import.meta.url,
);

function concept(conceptKind, conceptId) {
  return { concept_kind: conceptKind, concept_id: conceptId };
}

function sourceRef(kind = 'scenario', sourceId = 'SRC-000001') {
  return { kind, source_id: sourceId };
}

function frame(
  semanticClassification,
  subject,
  lemma,
  object,
  {
    polarity = 'positive',
    qualifiers = [],
    sourceState = 'approved',
  } = {},
) {
  return {
    semantic_classification: semanticClassification,
    subject,
    predicate: { lemma, polarity },
    object,
    qualifiers,
    source_state: sourceState,
    source_refs: [sourceRef()],
  };
}

function quality() {
  return {
    kind: 'quality',
    quality_id: 'QLT-000001',
    target: concept('outcome', 'CPT-000003'),
    attribute: 'response_time',
    operator: '<=',
    threshold: 250,
    unit: 'milliseconds',
    measurement: {
      start_event: concept('event', 'CPT-000017'),
      end_event: concept('event', 'CPT-000018'),
      load_value: 100,
      load_unit: 'requests_per_second',
      population: concept('request', 'CPT-000002'),
      percentile: 95,
    },
    source_state: 'approved',
    source_refs: [sourceRef()],
  };
}

function document({
  includeQuality = true,
  includeUncertainty = true,
} = {}) {
  const actor = concept('actor', 'CPT-000001');
  const request = concept('request', 'CPT-000002');
  const outcome = concept('outcome', 'CPT-000003');
  const entity = concept('domain_entity', 'CPT-000004');
  const value = {
    schema_version: '3.2',
    artifact_type: 'requirements',
    goals: [
      frame('product_behavior', request, 'produces', outcome),
    ],
    non_goals: [
      frame(
        'non_goal',
        concept('rule', 'CPT-000007'),
        'selects',
        concept('unknown', 'CPT-000008'),
        { polarity: 'negative' },
      ),
    ],
    global_constraints: [
      frame(
        'product_rule',
        concept('rule', 'CPT-000005'),
        'prohibits',
        concept('value', 'CPT-000006'),
        { sourceState: 'observed' },
      ),
    ],
    terminology: [{
      term_id: 'TRM-000001',
      definition: frame(
        'definition',
        concept('outcome', 'CPT-000009'),
        'defines',
        concept('outcome', 'CPT-000010'),
        { sourceState: 'observed' },
      ),
    }],
    assumptions: [],
    blocking_questions: [],
    requirements: [{
      requirement_id: 'REQ-ORD-001',
      statement: frame('product_behavior', request, 'produces', outcome),
      actor: frame(
        'actor',
        actor,
        'acts_as',
        concept('actor', 'CPT-000011'),
      ),
      preconditions: [
        frame(
          'precondition',
          entity,
          'exists',
          concept('state', 'CPT-000012'),
        ),
      ],
      trigger: frame('trigger', actor, 'initiates', request),
      outcomes: [
        frame('outcome', request, 'produces', outcome),
      ],
      failure_behavior: [
        frame(
          'failure_behavior',
          concept('outcome', 'CPT-000013'),
          'preserves',
          concept('state', 'CPT-000014'),
        ),
      ],
      constraints: [{
        kind: 'behavioral',
        statement: frame(
          'product_rule',
          concept('rule', 'CPT-000015'),
          'requires',
          concept('state', 'CPT-000016'),
        ),
      }],
      quality: includeQuality ? quality() : null,
      acceptance: [{
        given: frame(
          'precondition',
          entity,
          'exists',
          concept('state', 'CPT-000012'),
        ),
        when: frame('trigger', actor, 'initiates', request),
        then: frame('outcome', request, 'produces', outcome),
      }],
      blocking: false,
    }],
  };
  if (includeUncertainty) {
    value.assumptions.push({
      assumption_id: 'ASM-ORD-001',
      statement: frame(
        'assumption',
        concept('unknown', 'CPT-000019'),
        'assumes',
        concept('unknown', 'CPT-000020'),
        { sourceState: 'unknown' },
      ),
      impact: frame(
        'assumption_impact',
        concept('unknown', 'CPT-000019'),
        'blocks',
        concept('state', 'CPT-000021'),
        { sourceState: 'unknown' },
      ),
      blocking: true,
    });
    value.blocking_questions.push({
      question_id: 'BQ-ORD-001',
      question: frame(
        'question',
        concept('unknown', 'CPT-000022'),
        'requires_resolution',
        concept('unknown', 'CPT-000023'),
        { sourceState: 'unknown' },
      ),
      impact: frame(
        'question_impact',
        concept('unknown', 'CPT-000023'),
        'changes',
        concept('rule', 'CPT-000015'),
        { sourceState: 'unknown' },
      ),
      resolves: ['REQ-ORD-001'],
    });
  }
  return value;
}

const FRAME_POSITIONS = Object.freeze([
  (value) => value.goals[0],
  (value) => value.non_goals[0],
  (value) => value.global_constraints[0],
  (value) => value.terminology[0].definition,
  (value) => value.assumptions[0].statement,
  (value) => value.assumptions[0].impact,
  (value) => value.blocking_questions[0].question,
  (value) => value.blocking_questions[0].impact,
  (value) => value.requirements[0].statement,
  (value) => value.requirements[0].actor,
  (value) => value.requirements[0].preconditions[0],
  (value) => value.requirements[0].trigger,
  (value) => value.requirements[0].outcomes[0],
  (value) => value.requirements[0].failure_behavior[0],
  (value) => value.requirements[0].constraints[0].statement,
  (value) => value.requirements[0].acceptance[0].given,
  (value) => value.requirements[0].acceptance[0].when,
  (value) => value.requirements[0].acceptance[0].then,
]);

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

let environmentPromise;

async function environment() {
  if (environmentPromise !== undefined) return environmentPromise;
  environmentPromise = (async () => {
    const record = JSON.parse(await readFile(recordPath));
    const verifierBytes = await readFile(new URL(
      `../../${record.replay_verifier.path}`,
      import.meta.url,
    ));
    assert.equal(sha256(verifierBytes), record.replay_verifier.sha256);
    assert.equal(verifierBytes.length, record.replay_verifier.byte_length);
    const verifier = await import(
      `data:text/javascript;base64,${verifierBytes.toString('base64')}`
    );
    const policy = verifier.frozenRequirementsExecutionPolicy(29);
    assert.equal(policy.version, 29);
    for (let version = 2; version <= 28; version += 1) {
      assert.equal(verifier.frozenRequirementsExecutionPolicy(version), undefined);
    }
    const schemaBytes = await readFile(new URL(
      `../../${record.frozen_inputs.schema.path}`,
      import.meta.url,
    ));
    assert.equal(sha256(schemaBytes), record.frozen_inputs.schema.sha256);
    const validateSchema = new Ajv2020({
      allErrors: true,
      strict: false,
    }).compile(JSON.parse(schemaBytes));
    const runtime = await verifier.frozenRequirementsRuntime(
      packageRoot,
      29,
      record.frozen_inputs,
    );
    return { policy, record, runtime, validateSchema };
  })();
  return environmentPromise;
}

after(async () => {
  if (environmentPromise === undefined) return;
  const { runtime } = await environmentPromise;
  await rm(runtime.root, { recursive: true, force: true });
});

function runtimeAccepted(runtime, value) {
  return runtime.validator.validateRequirements(value).length === 0;
}

async function assertBoth(value, expected, label) {
  const { runtime, validateSchema } = await environment();
  assert.equal(validateSchema(value), expected, `schema:${label}`);
  assert.equal(runtimeAccepted(runtime, value), expected, `runtime:${label}`);
}

test('true frozen v29 uses one data-URL verifier and exact 10/8 closure', async () => {
  const { policy, record, runtime } = await environment();
  assert.equal(Object.keys(record.frozen_inputs).length, 10);
  assert.equal(runtime.closure.length, 8);
  assert.deepEqual(runtime.closure, Object.keys(policy.runtime_bundle).sort());
  assert.equal(record.expected.current_version, 29);
});

test('true frozen v29 rejects all 15 formal adversarial cases', async () => {
  const cases = [
    ['schema31', (v) => { v.schema_version = '3.1'; }],
    ['root-extra', (v) => { v.extra = true; }],
    ['symbol', (v) => { v.goals[0].object.symbol = 'outcome'; }],
    ['tokens', (v) => { v.goals[0].object.tokens = ['outcome']; }],
    ['name', (v) => { v.goals[0].object.name = 'outcome'; }],
    ['label', (v) => { v.goals[0].object.label = 'outcome'; }],
    ['text', (v) => { v.goals[0].object.text = 'outcome'; }],
    ['source-string', (v) => { v.goals[0].source_refs = ['scenario:v28']; }],
    ['source-empty', (v) => { v.goals[0].source_refs = []; }],
    ['condition-ref', (v) => {
      v.goals[0].qualifiers = [{
        qualifier_kind: 'condition_ref',
        reference: 'REQ-ORD-999',
      }];
    }],
    ['temporal-ref', (v) => {
      v.goals[0].qualifiers = [{
        qualifier_kind: 'temporal_ref',
        relation: 'after',
        reference: 'REQ-ORD-999',
      }];
    }],
    ['quality-array', (v) => { v.requirements[0].quality = [quality()]; }],
    ['legacy-quality-claim', (v) => {
      v.global_constraints[0].semantic_classification = 'quality_claim';
    }],
    ['definition-quality-kind', (v) => {
      v.terminology[0].definition.object.concept_kind = 'quality_attribute';
    }],
    ['unicode-id', (v) => {
      v.goals[0].object.concept_id = 'CPT-０００００１';
    }],
  ];
  assert.equal(cases.length, 15);
  for (const [name, mutate] of cases) {
    const value = document();
    mutate(value);
    await assertBoth(value, false, name);
  }
});

test('true frozen v29 executes the 66/36 opaque concept-position matrix', async () => {
  const positions = FRAME_POSITIONS.flatMap((getFrame) => [
    (value) => getFrame(value).subject,
    (value) => getFrame(value).object,
  ]);
  assert.equal(positions.length, 36);
  let accepts = 0;
  for (const [index, getConcept] of positions.entries()) {
    const canonical = document();
    await assertBoth(canonical, true, `position-canonical:${index}`);
    accepts += 1;
    if (index < 30) {
      const alternate = document();
      getConcept(alternate).concept_id =
        `CPT-${String(900000 + index).padStart(6, '0')}`;
      await assertBoth(alternate, true, `position-alternate:${index}`);
      accepts += 1;
    }
  }
  let rejects = 0;
  for (const [index, getConcept] of positions.entries()) {
    const invalid = document();
    getConcept(invalid).concept_id = `alias_${index}`;
    await assertBoth(invalid, false, `position-invalid:${index}`);
    rejects += 1;
  }
  assert.deepEqual({ accepts, rejects }, { accepts: 66, rejects: 36 });
});

test('true frozen v29 executes exactly 84 qualifier decisions', async () => {
  const qualifiers = [];
  const conceptKinds = [
    'actor',
    'domain_entity',
    'state',
    'event',
    'metric',
    'value',
    'rule',
    'request',
    'outcome',
    'unknown',
    'redaction',
  ];
  conceptKinds.forEach((conceptKind, index) => qualifiers.push({
    qualifier_kind: 'scope',
    concept: concept(conceptKind, `CPT-${String(100100 + index).padStart(6, '0')}`),
  }));
  for (const operator of ['exactly', 'at_least', 'at_most']) {
    for (const cardinality of [0, 1, 10]) {
      qualifiers.push({
        qualifier_kind: 'cardinality',
        operator,
        value: cardinality,
      });
    }
  }
  for (const operator of ['lt', 'lte', 'eq', 'gte', 'gt']) {
    for (const unit of ['count', 'milliseconds']) {
      qualifiers.push({
        qualifier_kind: 'comparison',
        operator,
        value: 1,
        unit,
      });
    }
  }
  for (const relation of ['if', 'unless']) {
    for (const operator of ['is', 'is_not']) {
      for (const suffix of [1, 2]) {
        qualifiers.push({
          qualifier_kind: 'condition',
          relation,
          condition: {
            subject: concept('state', `CPT-20000${suffix}`),
            operator,
            object: concept('state', `CPT-20001${suffix}`),
          },
        });
      }
    }
  }
  for (const relation of ['before', 'after', 'during', 'until']) {
    qualifiers.push({
      qualifier_kind: 'temporal',
      relation,
      event: concept('event', 'CPT-300001'),
    });
  }
  assert.equal(qualifiers.length, 42);
  let accepts = 0;
  let rejects = 0;
  for (const [index, qualifier] of qualifiers.entries()) {
    const valid = document();
    valid.goals[0].qualifiers = [structuredClone(qualifier)];
    await assertBoth(valid, true, `qualifier-valid:${index}`);
    accepts += 1;
    const invalid = document();
    invalid.goals[0].qualifiers = [{
      ...structuredClone(qualifier),
      reference: 'REQ-ORD-999',
    }];
    await assertBoth(invalid, false, `qualifier-extra:${index}`);
    rejects += 1;
  }
  assert.deepEqual(
    { accepts, rejects, total: accepts + rejects },
    { accepts: 42, rejects: 42, total: 84 },
  );
});

test('true frozen v29 rejects all 19 runtime descriptor attacks', async () => {
  const attacks = [
    (v) => Object.setPrototypeOf(v, null),
    (v) => Object.setPrototypeOf(v.goals[0], null),
    (v) => Object.setPrototypeOf(v.goals[0].object, null),
    (v) => Object.setPrototypeOf(v.goals[0].predicate, null),
    (v) => Object.setPrototypeOf(v.goals[0].source_refs[0], null),
    (v) => Object.setPrototypeOf(v.requirements[0].quality, null),
    (v) => Object.setPrototypeOf(v.requirements[0].quality.measurement, null),
    (v) => { v[Symbol('root')] = true; },
    (v) => { v.goals[0][Symbol('frame')] = true; },
    (v) => { v.goals[0].object[Symbol('concept')] = true; },
    (v) => { v.goals[Symbol('array')] = true; },
    (v) => { v.goals = new Array(1); },
    (v) => { v.goals.extra = true; },
    (v) => Object.defineProperty(v, 'goals', {
      enumerable: true,
      get() {
        throw new Error('blocked');
      },
    }),
    (v) => Object.defineProperty(v.goals[0], 'object', {
      enumerable: true,
      get() {
        throw new Error('blocked');
      },
    }),
    (v) => Object.defineProperty(v.goals[0].object, 'concept_id', {
      configurable: true,
      enumerable: false,
      value: 'CPT-000003',
      writable: true,
    }),
    (v) => Object.defineProperty(v.goals[0].object, 'concept_id', {
      configurable: true,
      enumerable: true,
      value: 'CPT-000003',
      writable: false,
    }),
    (v) => Object.defineProperty(v.goals[0].object, 'concept_id', {
      configurable: false,
      enumerable: true,
      value: 'CPT-000003',
      writable: true,
    }),
    (v) => Object.freeze(v.goals[0]),
  ];
  assert.equal(attacks.length, 19);
  const { runtime } = await environment();
  for (const [index, mutate] of attacks.entries()) {
    const value = document();
    mutate(value);
    assert.equal(runtimeAccepted(runtime, value), false, `descriptor:${index}`);
  }
});

test('true frozen v29 executes exactly 28 redaction decisions', async () => {
  const invalidIds = [
    '[REDACTED:openai-api-key]',
    'redacted_secret',
    'CPT-00001',
    'CPT-0000001',
    'cpt-000001',
    'ＣＰＴ-000001',
    'CPT-٠٠٠٠٠١',
    'Bearer abcdefghijklmnop',
    'sk-proj-abcdefghijklmnop',
    'ghp_abcdefghijklmnopqrstuvwxyz1234567890',
    'redaction',
    'secret',
    'CPT-ABCDEF',
    'CPT-99999X',
  ];
  let accepts = 0;
  let rejects = 0;
  for (let index = 0; index < 14; index += 1) {
    const valid = document();
    valid.requirements[0].failure_behavior[0].object =
      concept('redaction', `CPT-${String(800000 + index).padStart(6, '0')}`);
    await assertBoth(valid, true, `redaction-valid:${index}`);
    accepts += 1;
    const invalid = document();
    invalid.requirements[0].failure_behavior[0].object =
      concept('redaction', invalidIds[index]);
    await assertBoth(invalid, false, `redaction-invalid:${index}`);
    rejects += 1;
  }
  assert.deepEqual(
    { accepts, rejects, total: accepts + rejects },
    { accepts: 14, rejects: 14, total: 28 },
  );
});

test('true frozen v29 rejects all 12 phrase and alias concept IDs', async () => {
  const aliases = [
    'user_if_approved_then_delete',
    'aws_s3',
    'postgresql',
    'kafka',
    'response_time',
    'secure',
    'CPT-00001',
    'CPT-0000001',
    'cpt-000001',
    'CPT-０００００１',
    'CPT-٠٠٠٠٠١',
    'ＣＰＴ-000001',
  ];
  assert.equal(aliases.length, 12);
  for (const [index, alias] of aliases.entries()) {
    const value = document();
    value.goals[0].object.concept_id = alias;
    await assertBoth(value, false, `alias:${index}`);
  }
});

test('true frozen v29 rejects all seven secret placements', async () => {
  const cases = [
    (v) => { v.goals[0].object.concept_id = 'Bearer abcdefghijklmnop'; },
    (v) => { v.goals[0].source_refs[0].source_id = 'sk-proj-abcdefghijklmnop'; },
    (v) => {
      v.terminology[0].term_id =
        'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.signature';
    },
    (v) => { v.requirements[0].requirement_id = 'postgres://u:p@host/db'; },
    (v) => {
      v.assumptions[0].assumption_id =
        'ghp_abcdefghijklmnopqrstuvwxyz1234567890';
    },
    (v) => { v.blocking_questions[0].question_id = 'Bearer short'; },
    (v) => { v.requirements[0].quality.quality_id = 'sk-secret'; },
  ];
  assert.equal(cases.length, 7);
  for (const [index, mutate] of cases.entries()) {
    const value = document();
    mutate(value);
    await assertBoth(value, false, `secret:${index}`);
  }
});

test('true frozen v29 rejects all six legacy quality/ref shapes', async () => {
  const cases = [
    (v) => { delete v.requirements[0].quality; },
    (v) => { v.requirements[0].quality = [quality(), quality()]; },
    (v) => { v.requirements[0].quality.measurement = [quality().measurement]; },
    (v) => {
      v.global_constraints.push({
        ...structuredClone(v.global_constraints[0]),
        semantic_classification: 'quality_claim',
      });
    },
    (v) => {
      v.requirements[0].constraints.push({
        kind: 'quality',
        attribute: 'response_time',
      });
    },
    (v) => { v.requirements[0].quality_claims = [quality()]; },
  ];
  assert.equal(cases.length, 6);
  for (const [index, mutate] of cases.entries()) {
    const value = document();
    mutate(value);
    await assertBoth(value, false, `quality:${index}`);
  }
});

test('true frozen v29 executes eight inline-relation holdouts', async () => {
  const accepted = [
    {
      qualifier_kind: 'condition',
      relation: 'if',
      condition: {
        subject: concept('state', 'CPT-000012'),
        operator: 'is',
        object: concept('state', 'CPT-000016'),
      },
    },
    {
      qualifier_kind: 'condition',
      relation: 'unless',
      condition: {
        subject: concept('state', 'CPT-000012'),
        operator: 'is_not',
        object: concept('state', 'CPT-000016'),
      },
    },
    {
      qualifier_kind: 'temporal',
      relation: 'before',
      event: concept('event', 'CPT-000017'),
    },
    {
      qualifier_kind: 'temporal',
      relation: 'until',
      event: concept('event', 'CPT-000018'),
    },
  ];
  const rejected = [
    { qualifier_kind: 'condition_ref', reference: 'REQ-ORD-999' },
    {
      qualifier_kind: 'temporal_ref',
      relation: 'after',
      reference: 'REQ-ORD-999',
    },
    {
      qualifier_kind: 'condition',
      relation: 'if',
      condition: { operator: 'is' },
    },
    {
      qualifier_kind: 'temporal',
      relation: 'after',
      event: concept('state', 'CPT-000017'),
    },
  ];
  for (const [index, qualifier] of accepted.entries()) {
    const value = document();
    value.goals[0].qualifiers = [qualifier];
    await assertBoth(value, true, `inline-valid:${index}`);
  }
  for (const [index, qualifier] of rejected.entries()) {
    const value = document();
    value.goals[0].qualifiers = [qualifier];
    await assertBoth(value, false, `inline-invalid:${index}`);
  }
  assert.equal(accepted.length + rejected.length, 8);
});

test('true frozen v29 executes ten exact-width ID holdouts', async () => {
  const accepted = [
    (v) => { v.goals[0].object.concept_id = 'CPT-999999'; },
    (v) => { v.goals[0].source_refs[0].source_id = 'SRC-999999'; },
    (v) => { v.terminology[0].term_id = 'TRM-999999'; },
    (v) => { v.requirements[0].quality.quality_id = 'QLT-999999'; },
    (v) => { v.requirements[0].requirement_id = 'REQ-ZZZ-999'; },
  ];
  const rejected = [
    (v) => { v.goals[0].object.concept_id = 'CPT-99999'; },
    (v) => { v.goals[0].source_refs[0].source_id = 'SRC-9999999'; },
    (v) => { v.terminology[0].term_id = 'trm-999999'; },
    (v) => { v.requirements[0].quality.quality_id = 'QLT-９９９９９９'; },
    (v) => { v.requirements[0].requirement_id = 'REQ-AWS3-999'; },
  ];
  for (const [index, mutate] of accepted.entries()) {
    const value = document();
    mutate(value);
    await assertBoth(value, true, `id-valid:${index}`);
  }
  for (const [index, mutate] of rejected.entries()) {
    const value = document();
    mutate(value);
    await assertBoth(value, false, `id-invalid:${index}`);
  }
  assert.equal(accepted.length + rejected.length, 10);
});

test('true frozen v29 executes eight closed-source holdouts', async () => {
  for (const [index, kind] of [
    'observed',
    'approved',
    'scenario',
    'profile',
  ].entries()) {
    const value = document();
    value.goals[0].source_refs = [sourceRef(kind, `SRC-10000${index}`)];
    await assertBoth(value, true, `source-valid:${kind}`);
  }
  const invalid = [
    ['repository', 'SRC-000001'],
    ['scenario', 'SRC-00001'],
    ['scenario', 'SRC-０００００１'],
    ['scenario', 'postgres://u:p@host/db'],
  ];
  for (const [index, [kind, sourceId]] of invalid.entries()) {
    const value = document();
    value.goals[0].source_refs = [sourceRef(kind, sourceId)];
    await assertBoth(value, false, `source-invalid:${index}`);
  }
  assert.equal(4 + invalid.length, 8);
});

test('true frozen v29 rejects both definition quality-kind roles', async () => {
  for (const role of ['subject', 'object']) {
    const value = document();
    value.terminology[0].definition[role] = {
      concept_kind: 'quality_attribute',
      concept_id: 'CPT-000025',
    };
    await assertBoth(value, false, `definition:${role}`);
  }
});
