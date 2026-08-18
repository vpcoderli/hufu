import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import Ajv2020 from 'ajv/dist/2020.js';

import { validateRequirements } from '../../lib/requirements.mjs';

function leaf(
  text,
  semanticClassification,
  sourceState = 'approved',
) {
  return {
    text,
    semantic_classification: semanticClassification,
    source_state: sourceState,
    source_refs: ['scenario:v26-contract'],
  };
}

function qualityConstraint() {
  return {
    kind: 'quality',
    attribute: 'response_time',
    operator: '<=',
    threshold: 2,
    unit: leaf('seconds', 'measurement_unit'),
    measurement_start: leaf(
      'cancellation request received',
      'measurement_boundary',
    ),
    measurement_end: leaf(
      'cancellation result observable',
      'measurement_boundary',
    ),
    load_value: 100,
    load_unit: leaf('requests per second', 'measurement_unit'),
    population: leaf(
      'accepted cancellation requests',
      'measurement_population',
    ),
    percentile: 95,
  };
}

function validRequirements() {
  return {
    schema_version: '2.0',
    artifact_type: 'requirements',
    goals: [
      leaf(
        'Allow an eligible actor to request order cancellation',
        'product_behavior',
      ),
    ],
    non_goals: [
      leaf('Selecting implementation mechanisms', 'non_goal'),
    ],
    global_constraints: [
      leaf(
        'Do not persist unsanitized command output',
        'product_rule',
        'observed',
      ),
    ],
    terminology: [{
      term: 'cancellation request',
      definition: leaf(
        'An observable request to cancel an order',
        'definition',
      ),
    }],
    assumptions: [{
      assumption_id: 'ASM-ORD-001',
      statement: leaf(
        'The cancellation actor remains unresolved',
        'assumption',
        'unknown',
      ),
      impact: leaf(
        'Authorization cannot be approved',
        'assumption_impact',
        'unknown',
      ),
      blocking: true,
    }],
    blocking_questions: [{
      question_id: 'BQ-ORD-001',
      question: leaf(
        'Who may request cancellation?',
        'question',
        'unknown',
      ),
      impact: leaf(
        'The answer changes authorization behavior',
        'question_impact',
        'unknown',
      ),
      resolves: ['REQ-ORD-001'],
    }],
    requirements: [{
      requirement_id: 'REQ-ORD-001',
      statement: leaf(
        'The system reports one observable cancellation result',
        'product_behavior',
      ),
      actor: leaf('Cancellation requester', 'actor'),
      preconditions: [
        leaf('The order exists', 'precondition'),
      ],
      trigger: leaf('The actor requests cancellation', 'trigger'),
      outcomes: [
        leaf('The request is accepted or rejected', 'outcome'),
      ],
      failure_behavior: [
        leaf(
          'A rejection preserves the prior observable state',
          'failure_behavior',
        ),
      ],
      constraints: [{
        kind: 'behavioral',
        statement: leaf(
          'Authorization rules require explicit approval',
          'product_rule',
        ),
      }],
      acceptance: [{
        given: leaf(
          'An existing order and an approved actor',
          'precondition',
        ),
        when: leaf('The actor requests cancellation', 'trigger'),
        then: leaf(
          'Exactly one accepted or rejected result is observable',
          'outcome',
        ),
      }],
      blocking: true,
    }],
  };
}

const FIELD_CASES = {
  goal_product_behavior: {
    allowed: ['product_behavior', 'product_state', 'product_rule'],
    get(value) { return value.goals[0]; },
  },
  non_goal: {
    allowed: ['non_goal'],
    get(value) { return value.non_goals[0]; },
  },
  global_constraint: {
    allowed: ['product_rule', 'quality_claim'],
    get(value) { return value.global_constraints[0]; },
  },
  definition: {
    allowed: ['definition'],
    get(value) { return value.terminology[0].definition; },
  },
  assumption: {
    allowed: ['assumption'],
    get(value) { return value.assumptions[0].statement; },
  },
  assumption_impact: {
    allowed: ['assumption_impact'],
    get(value) { return value.assumptions[0].impact; },
  },
  question: {
    allowed: ['question'],
    get(value) { return value.blocking_questions[0].question; },
  },
  question_impact: {
    allowed: ['question_impact'],
    get(value) { return value.blocking_questions[0].impact; },
  },
  requirement_statement: {
    allowed: ['product_behavior', 'product_state', 'product_rule'],
    get(value) { return value.requirements[0].statement; },
  },
  actor: {
    allowed: ['actor'],
    get(value) { return value.requirements[0].actor; },
  },
  precondition: {
    allowed: ['precondition'],
    get(value) { return value.requirements[0].preconditions[0]; },
  },
  trigger: {
    allowed: ['trigger'],
    get(value) { return value.requirements[0].trigger; },
  },
  outcome: {
    allowed: ['outcome'],
    get(value) { return value.requirements[0].outcomes[0]; },
  },
  failure_behavior: {
    allowed: ['failure_behavior'],
    get(value) { return value.requirements[0].failure_behavior[0]; },
  },
  product_rule: {
    allowed: ['product_rule'],
    get(value) { return value.requirements[0].constraints[0].statement; },
  },
  acceptance_given: {
    allowed: ['precondition'],
    get(value) { return value.requirements[0].acceptance[0].given; },
  },
  acceptance_when: {
    allowed: ['trigger'],
    get(value) { return value.requirements[0].acceptance[0].when; },
  },
  acceptance_then: {
    allowed: ['outcome'],
    get(value) { return value.requirements[0].acceptance[0].then; },
  },
  measurement_unit: {
    allowed: ['measurement_unit'],
    prepare(value) {
      value.requirements[0].constraints = [qualityConstraint()];
    },
    get(value) { return value.requirements[0].constraints[0].unit; },
  },
  measurement_boundary: {
    allowed: ['measurement_boundary'],
    prepare(value) {
      value.requirements[0].constraints = [qualityConstraint()];
    },
    get(value) {
      return value.requirements[0].constraints[0].measurement_start;
    },
  },
  measurement_population: {
    allowed: ['measurement_population'],
    prepare(value) {
      value.requirements[0].constraints = [qualityConstraint()];
    },
    get(value) {
      return value.requirements[0].constraints[0].population;
    },
  },
};

const ALL_CLASSIFICATIONS = [
  'product_behavior',
  'product_state',
  'product_rule',
  'quality_claim',
  'definition',
  'assumption',
  'assumption_impact',
  'question',
  'question_impact',
  'non_goal',
  'actor',
  'precondition',
  'trigger',
  'outcome',
  'failure_behavior',
  'measurement_unit',
  'measurement_boundary',
  'measurement_population',
];

let schemaValidator;

async function schema() {
  if (schemaValidator !== undefined) return schemaValidator;
  schemaValidator = new Ajv2020({
    allErrors: true,
    strict: false,
  }).compile(JSON.parse(await readFile(
    new URL('../../schemas/requirements.schema.json', import.meta.url),
  )));
  return schemaValidator;
}

function acceptedByRuntime(value) {
  return validateRequirements(value).length === 0;
}

test('schema 2.0 and runtime accept the closed atomic requirements document', async () => {
  const value = validRequirements();
  const validateSchema = await schema();
  assert.equal(validateSchema(value), true, JSON.stringify(validateSchema.errors));
  assert.deepEqual(validateRequirements(value), []);
});

test('every prose field directly restricts semantic classification', async () => {
  const validateSchema = await schema();
  let calls = 0;
  for (const [name, field] of Object.entries(FIELD_CASES)) {
    for (const classification of ALL_CLASSIFICATIONS) {
      const value = validRequirements();
      field.prepare?.(value);
      field.get(value).semantic_classification = classification;
      const expected = field.allowed.includes(classification);
      assert.equal(validateSchema(value), expected, `schema:${name}:${classification}`);
      assert.equal(
        acceptedByRuntime(value),
        expected,
        `runtime:${name}:${classification}:${validateRequirements(value).join('|')}`,
      );
      calls += 1;
    }
  }
  assert.equal(calls, 378);
});

test('current protocol rejects v1 strings and every declaration side table', async () => {
  const validateSchema = await schema();
  const cases = [];

  const v1 = validRequirements();
  v1.schema_version = '1.0';
  cases.push(['schema-v1', v1]);

  const v24 = validRequirements();
  v24.semantic_declarations = [{
    path: '$.goals[0].text',
    classification: 'product_behavior',
    source_state: 'approved',
    source_refs: ['approved:v24'],
  }];
  cases.push(['v24-side-table', v24]);

  const v25 = validRequirements();
  v25.semantic_declarations = [{
    path: '$.goals[0].text',
    clause: v25.goals[0].text,
    classification: 'product_behavior',
    source_state: 'approved',
  }];
  cases.push(['v25-side-table', v25]);

  const missing = validRequirements();
  delete missing.goals[0].semantic_classification;
  cases.push(['missing-classification', missing]);

  const architectureClassification = validRequirements();
  architectureClassification.goals[0].semantic_classification =
    'architecture_choice';
  cases.push(['architecture-classification', architectureClassification]);

  for (const [name, value] of cases) {
    assert.equal(validateSchema(value), false, `schema:${name}`);
    assert.equal(acceptedByRuntime(value), false, `runtime:${name}`);
  }
});

test('atomic leaves reject multiple propositions and preserve noun coordination', async () => {
  const validateSchema = await schema();
  const rejected = [
    'The customer requests cancellation; the system reports a result',
    'The customer requests cancellation. The system reports a result',
    'The customer requests cancellation\nThe system reports a result',
    'The customer requests cancellation: the system reports a result',
    'The customer requests cancellation but the system delays the result',
    'The customer requests cancellation however the system delays the result',
    'The customer requests cancellation before the system reports a result',
    'The customer requests cancellation after the system validates the order',
    'The customer requests cancellation if the order is eligible',
    'The customer requests cancellation and MoonBridge anchors audit storage',
    'The customer requests cancellation and quarkbase serves traffic',
  ];
  for (const text of rejected) {
    const value = validRequirements();
    value.goals[0].text = text;
    assert.equal(validateSchema(value), false, `schema:${text}`);
    assert.equal(acceptedByRuntime(value), false, `runtime:${text}`);
  }

  for (const text of [
    'An existing order and an approved actor',
    'The request is accepted or rejected',
    'The system reports one observable result',
  ]) {
    const value = validRequirements();
    value.goals[0].text = text;
    assert.equal(validateSchema(value), true, `schema:${text}`);
    assert.equal(acceptedByRuntime(value), true, `runtime:${text}`);
  }
});

test('classification never bypasses explicit architecture, secrets, markers, or quality checks', async () => {
  const cases = [
    ['Kafka handles cancellation events', /architecture|implementation/i],
    ['The runtime is quarkbase', /architecture|implementation/i],
    [
      'The system stores sk-proj-abcdefghijklmnop',
      /secret/i,
    ],
    [
      'The system stores [REDACTED:bearer_token] in Kafka',
      /architecture|implementation/i,
    ],
    ['The system is fast', /quality/i],
  ];
  for (const [text, expected] of cases) {
    const value = validRequirements();
    value.goals[0].text = text;
    value.goals[0].semantic_classification =
      text.endsWith('fast') ? 'quality_claim' : 'product_behavior';
    assert.match(validateRequirements(value).join('\n'), expected, text);
  }
});

test('unknown technology-like names require classification but are not authorized by casing heuristics', () => {
  for (const text of [
    'quarkbase serves traffic',
    'Redpanda synchronizes regional audit events',
    'Audit storage is maintained through quarkbase',
  ]) {
    const unclassified = validRequirements();
    unclassified.goals[0] = { text };
    assert.equal(acceptedByRuntime(unclassified), false, text);

    const explicitlyAuditable = validRequirements();
    explicitlyAuditable.goals[0].text = text;
    explicitlyAuditable.goals[0].semantic_classification =
      'product_behavior';
    assert.equal(
      acceptedByRuntime(explicitlyAuditable),
      true,
      `${text}:${validateRequirements(explicitlyAuditable).join('|')}`,
    );
  }
});

export {
  FIELD_CASES,
  leaf,
  qualityConstraint,
  validRequirements,
};
