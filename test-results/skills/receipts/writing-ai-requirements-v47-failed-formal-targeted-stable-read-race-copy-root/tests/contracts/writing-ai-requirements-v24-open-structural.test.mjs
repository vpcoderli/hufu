import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  readFile,
  rm,
  stat,
} from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { validateRequirements } from '../../lib/requirements.mjs';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));

function source(text, sourceState = 'approved') {
  return {
    text,
    source_state: sourceState,
    source_refs: ['scenario:user-request'],
  };
}

function validRequirements() {
  return {
    schema_version: '1.0',
    artifact_type: 'requirements',
    goals: [source('Allow an eligible actor to request cancellation')],
    non_goals: [source('Selecting implementation mechanisms')],
    global_constraints: [
      source('Do not persist unsanitized command output', 'observed'),
    ],
    terminology: [{
      term: 'cancellation request',
      definition: 'An observable request to cancel an order',
      source_state: 'approved',
      source_refs: ['scenario:user-request'],
    }],
    assumptions: [{
      assumption_id: 'ASM-ORD-001',
      statement: 'The cancellation actor remains unresolved',
      impact: 'Authorization cannot be approved',
      source_state: 'unknown',
      source_refs: ['scenario:user-request'],
      blocking: true,
    }],
    blocking_questions: [{
      question_id: 'BQ-ORD-001',
      question: 'Who may request cancellation?',
      impact: 'The answer changes authorization behavior',
      source_refs: ['scenario:user-request'],
      resolves: ['REQ-ORD-001'],
    }],
    requirements: [{
      requirement_id: 'REQ-ORD-001',
      statement: 'The system reports one observable cancellation result',
      actor: 'Cancellation requester',
      preconditions: ['The order exists'],
      trigger: 'The actor requests cancellation',
      outcomes: ['The request is accepted or rejected'],
      failure_behavior: ['A rejection preserves the prior observable state'],
      constraints: [{
        kind: 'behavioral',
        statement: 'Authorization rules require explicit approval',
      }],
      acceptance: [{
        given: 'An existing order and an approved actor',
        when: 'The actor requests cancellation',
        then: 'Exactly one accepted or rejected result is observable',
      }],
      source_state: 'approved',
      source_refs: ['scenario:user-request'],
      blocking: true,
    }],
  };
}

const MACHINE_TEXT_FIELDS = {
  goals: {
    path: '$.goals[0].text',
    set(value, text) { value.goals[0].text = text; },
  },
  non_goals: {
    path: '$.non_goals[0].text',
    set(value, text) { value.non_goals[0].text = text; },
  },
  global_constraints: {
    path: '$.global_constraints[0].text',
    set(value, text) { value.global_constraints[0].text = text; },
  },
  terminology: {
    path: '$.terminology[0].definition',
    set(value, text) { value.terminology[0].definition = text; },
  },
  assumptions: {
    path: '$.assumptions[0].statement',
    set(value, text) { value.assumptions[0].statement = text; },
  },
  blocking_questions: {
    path: '$.blocking_questions[0].question',
    set(value, text) { value.blocking_questions[0].question = text; },
  },
  requirements: {
    path: '$.requirements[0].statement',
    set(value, text) { value.requirements[0].statement = text; },
  },
};

const REPORTED_SELECTION_CHOICES = [
  'The system uses Redpanda',
  'The application selects Snowflake',
  'The workflow adopts Terraform',
  'The worker utilizes Docker',
  'The system employs Elasticsearch',
  'The platform leverages CockroachDB',
];

const REPORTED_STRUCTURAL_CHOICES = [
  'QuasarDB serves as the runtime',
  'Vector search is driven by Pinecone',
  'ClickHouse underpins analytics processing',
  'The runtime consists of Deno',
];

const UNSEEN_STRUCTURAL_CHOICES = [
  'AuroraLake functions as the database',
  'The retrieval layer is orchestrated by MeridianMesh',
  'LumenStack anchors audit storage',
  'The message broker is composed of ZephyrGrid',
  'CopperTrail operates as the queue',
  'Eligibility processing is coordinated by HarborStone',
  'NorthWind sustains event delivery',
  'The data platform is assembled from RiverGlass',
];

const NEGATIVE_STRUCTURAL_BOUNDARIES = [
  'QuasarDB does not serve as the runtime',
  'Vector search is not driven by Pinecone',
  'ClickHouse does not underpin analytics processing',
  'The runtime does not consist of Deno',
  'AuroraLake is prohibited from functioning as the database',
  'The retrieval layer is not orchestrated by MeridianMesh',
  'LumenStack cannot anchor audit storage',
  'The message broker is not composed of ZephyrGrid',
];

const DECLARED_PRODUCT_BEHAVIORS = [
  'The user uses saved preferences',
  'The customer selects express delivery',
  'The actor chooses email delivery',
  'The requester includes supporting evidence',
  'The user utilizes stored credit',
  'The actor employs delegated authority',
  'The operator uses remembered settings',
  'The account owner selects overnight delivery',
  'The approver chooses deferred review',
  'The subscriber includes corroborating material',
  'MemberID anchors a saved preference',
  'PrimaryCustomer serves as the primary contact',
];

const IMPLICIT_PRODUCT_IMPERATIVES = [
  'Use the shipping address',
  'Choose a delivery window',
  'Use an approved destination',
  'Choose the next review window',
];

const REJECTED_CHOICES = [
  ...REPORTED_SELECTION_CHOICES,
  ...REPORTED_STRUCTURAL_CHOICES,
  ...UNSEEN_STRUCTURAL_CHOICES,
];
const EXPECTED_CALLS_PER_RUNTIME = Object.keys(MACHINE_TEXT_FIELDS).length * (
  REJECTED_CHOICES.length
  + NEGATIVE_STRUCTURAL_BOUNDARIES.length
  + DECLARED_PRODUCT_BEHAVIORS.length
  + IMPLICIT_PRODUCT_IMPERATIVES.length
);

function productDeclaration(semanticPath) {
  return {
    path: semanticPath,
    classification: 'product_behavior',
    source_state: 'approved',
    source_refs: ['scenario:user-request'],
  };
}

function architectureErrors(errors) {
  return errors.filter(
    (error) => /architecture|implementation/i.test(error),
  );
}

function executeOpenStructuralMatrix(validate, label) {
  let calls = 0;
  const mismatches = [];
  const checkedValidate = (value) => {
    calls += 1;
    return validate(value);
  };
  for (const [field, machineField] of Object.entries(MACHINE_TEXT_FIELDS)) {
    for (const text of REJECTED_CHOICES) {
      const value = validRequirements();
      machineField.set(value, text);
      const errors = checkedValidate(value);
      if (architectureErrors(errors).length === 0) {
        mismatches.push(`${label}:expected-architecture:${field}:${text}`);
      }
    }
    for (const text of NEGATIVE_STRUCTURAL_BOUNDARIES) {
      const value = validRequirements();
      machineField.set(value, text);
      const errors = checkedValidate(value);
      if (errors.length !== 0) {
        mismatches.push(
          `${label}:expected-valid-negative:${field}:${text}:${errors.join('|')}`,
        );
      }
    }
    for (const text of DECLARED_PRODUCT_BEHAVIORS) {
      const value = validRequirements();
      machineField.set(value, text);
      value.semantic_declarations = [
        productDeclaration(machineField.path),
      ];
      const errors = checkedValidate(value);
      if (errors.length !== 0) {
        mismatches.push(
          `${label}:expected-declared-product:${field}:${text}:${errors.join('|')}`,
        );
      }
    }
    for (const text of IMPLICIT_PRODUCT_IMPERATIVES) {
      const value = validRequirements();
      machineField.set(value, text);
      const errors = checkedValidate(value);
      if (errors.length !== 0) {
        mismatches.push(
          `${label}:expected-product-imperative:${field}:${text}:${errors.join('|')}`,
        );
      }
    }
  }
  return { calls, mismatches };
}

async function frozenV24Runtime(t) {
  const helperBytes = await readFile(path.join(
    packageRoot,
    'test-results/skills/snapshots/writing-ai-requirements-v24-replay-verifier.mjs',
  ));
  assert.equal(
    createHash('sha256').update(helperBytes).digest('hex'),
    '0d5f40d1e6efa8313aad21181f1fe958290d05817c9384daa38e0887de925eff',
  );
  assert.equal(helperBytes.length, 23666);
  const helperUrl =
    `data:text/javascript;base64,${helperBytes.toString('base64')}`;
  assert.equal(helperUrl.startsWith('data:text/javascript;base64,'), true);
  const helper = await import(helperUrl);
  const policy = helper.frozenRequirementsExecutionPolicy(24);
  assert.equal(policy.version, 24);
  const frozenInputs = Object.fromEntries(await Promise.all(
    Object.entries(policy.inputs).map(async ([key, record]) => {
      const metadata = await stat(path.join(packageRoot, record.path));
      return [key, {
        ...record,
        mtime_ms: metadata.mtimeMs,
        mtime: metadata.mtime.toISOString(),
      }];
    }),
  ));
  const runtime = await helper.frozenRequirementsRuntime(
    packageRoot,
    24,
    frozenInputs,
  );
  t.after(() => rm(runtime.root, { recursive: true, force: true }));
  return runtime;
}

test('v24 complete matrix executes against its actual data-URL frozen runtime while current runtime rejects v1', async (t) => {
  const runtime = await frozenV24Runtime(t);
  const frozen = executeOpenStructuralMatrix(
    runtime.validator.validateRequirements,
    'frozen-v24',
  );
  assert.equal(frozen.calls, EXPECTED_CALLS_PER_RUNTIME);
  assert.equal(frozen.calls, 294);
  assert.deepEqual(frozen.mismatches, []);
  const currentErrors = validateRequirements(validRequirements());
  assert.match(currentErrors.join('\n'), /schema_version must be "3\.7"/);
  assert.match(
    currentErrors.join('\n'),
    /subject|predicate|semantic_classification/,
  );
});

test('current runtime enumerates reviewed technologies but not arbitrary names or prose predicates', async () => {
  const production = (
    await readFile(new URL('../../lib/requirements.mjs', import.meta.url), 'utf8')
  ).toLowerCase();
  for (const reviewedName of [
    'redpanda',
    'snowflake',
    'terraform',
    'deno',
    'elasticsearch',
  ]) {
    assert.equal(production.includes(reviewedName), true, reviewedName);
  }
  for (const forbiddenName of [
    'cockroachdb',
    'quasardb',
    'pinecone',
    'clickhouse',
    'auroralake',
    'meridianmesh',
    'lumenstack',
    'zephyrgrid',
    'coppertrail',
    'harborstone',
    'northwind',
    'riverglass',
  ]) {
    assert.equal(production.includes(forbiddenName), false, forbiddenName);
  }
  const structuralClassifier = production.slice(
    production.indexOf('const structural_technology_targets'),
    production.indexOf('const architecture_actions'),
  );
  for (const forbiddenPredicate of [
    'serves',
    'driven',
    'underpins',
    'consists',
    'orchestrated',
    'anchors',
    'composed',
    'operates',
    'coordinated',
    'sustains',
    'assembled',
  ]) {
    assert.equal(
      structuralClassifier.includes(forbiddenPredicate),
      false,
      forbiddenPredicate,
    );
  }
});

export {
  EXPECTED_CALLS_PER_RUNTIME,
  executeOpenStructuralMatrix,
};
