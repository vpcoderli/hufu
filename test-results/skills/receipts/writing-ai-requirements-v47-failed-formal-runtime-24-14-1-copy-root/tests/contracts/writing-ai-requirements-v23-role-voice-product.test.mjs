import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import { validateRequirements } from '../../lib/requirements.mjs';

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

const REPORTED_TECHNOLOGY_ROLE_CHOICES = [
  'Redpanda powers cancellation processing',
  'Cancellation processing is powered by Firestore',
  'Terraform provisions the infrastructure',
  'Docker provides the runtime',
  'Firestore is the platform',
  'The platform requires Redpanda',
  'The runtime is Docker',
  'The data platform is Snowflake',
];

const UNSEEN_TECHNOLOGY_ROLE_CHOICES = [
  'sunforge powers eligibility checks',
  'Eligibility checks are powered by glassriver',
  'starling core provisions the infrastructure',
  'cobalt weave provides the runtime',
  'moonrail is the platform',
  'The platform requires emberlane',
  'The runtime is northgate',
  'The data platform is cloudharbor',
  'The system uses sunforge as the runtime',
  'The workflow selects glassriver as the platform',
];

const NEGATIVE_TECHNOLOGY_ROLE_BOUNDARIES = [
  'sunforge does not power eligibility checks',
  'Eligibility checks are not powered by glassriver',
  'starling core does not provision the infrastructure',
  'cobalt weave does not provide the runtime',
  'moonrail is not the platform',
  'The platform does not require emberlane',
  'The runtime is not northgate',
  'The data platform is not cloudharbor',
];

const REPORTED_PRODUCT_BEHAVIORS = [
  'The user uses saved preferences',
  'The customer selects express delivery',
  'The actor chooses email delivery',
  'The requester includes supporting evidence',
  'The user utilizes stored credit',
  'The actor employs delegated authority',
  'Use the shipping address',
  'Choose a delivery window',
];

const UNSEEN_PRODUCT_BEHAVIORS = [
  'The operator uses remembered settings',
  'The account owner selects overnight delivery',
  'The approver chooses deferred review',
  'The subscriber includes corroborating material',
  'Use an approved destination',
  'Choose the next review window',
];

function architectureErrors(value, validate = validateRequirements) {
  return validate(value).filter(
    (error) => /architecture|implementation/i.test(error),
  );
}

function assertRoleVoiceProductMatrix(validate, label) {
  for (const [field, machineField] of Object.entries(MACHINE_TEXT_FIELDS)) {
    for (const text of [
      ...REPORTED_TECHNOLOGY_ROLE_CHOICES,
      ...UNSEEN_TECHNOLOGY_ROLE_CHOICES,
    ]) {
      const value = validRequirements();
      machineField.set(value, text);
      assert.notDeepEqual(
        architectureErrors(value, validate),
        [],
        `${label}:technology:${field}:${text}`,
      );
    }
    for (const text of [
      ...REPORTED_PRODUCT_BEHAVIORS,
      ...UNSEEN_PRODUCT_BEHAVIORS,
    ]) {
      const value = validRequirements();
      machineField.set(value, text);
      value.semantic_declarations = [{
        path: machineField.path,
        classification: 'product_behavior',
        source_state: 'approved',
        source_refs: ['scenario:user-request'],
      }];
      assert.deepEqual(
        architectureErrors(value, validate),
        [],
        `${label}:boundary:${field}:${text}`,
      );
    }
    for (const text of NEGATIVE_TECHNOLOGY_ROLE_BOUNDARIES) {
      const value = validRequirements();
      machineField.set(value, text);
      assert.deepEqual(
        architectureErrors(value, validate),
        [],
        `${label}:boundary:${field}:${text}`,
      );
    }
  }
}

test('current runtime contains reviewed technology names but no arbitrary holdouts', async () => {
  const production = (
    await readFile(new URL('../../lib/requirements.mjs', import.meta.url), 'utf8')
  ).toLowerCase();
  for (const reviewed of [
    'redpanda',
    'firestore',
    'terraform',
    'snowflake',
  ]) {
    assert.equal(production.includes(reviewed), true, reviewed);
  }
  for (const holdout of [
    'sunforge',
    'glassriver',
    'starling core',
    'cobalt weave',
    'moonrail',
    'emberlane',
    'northgate',
    'cloudharbor',
  ]) {
    assert.equal(production.includes(holdout), false, holdout);
  }
});

test('the Skill teaches open product grammar and technology role voice', async () => {
  const skill = await readFile(
    new URL(
      '../../test-results/skills/snapshots/'
        + 'writing-ai-requirements-v25-SKILL.md',
      import.meta.url,
    ),
    'utf8',
  );
  assert.match(
    skill,
    /determiner-led\s+imperatives.*finite subject-led\s+role-free invocations.*product behavior/is,
  );
  assert.match(
    skill,
    /finite subject-led role-free selections.*semantic_declarations.*fails\s+closed\s+as\s+architecture/is,
  );
  assert.match(
    skill,
    /technology agents.*passive\s+providers.*reverse\s+role\s+bindings.*architectural/is,
  );
});

test('current runtime fails closed on the historical v23 machine shape', () => {
  const errors = validateRequirements(validRequirements());
  assert.match(errors.join('\n'), /schema_version must be "3\.7"/);
  assert.match(errors.join('\n'), /subject|predicate|semantic_classification/);
});

export { assertRoleVoiceProductMatrix };
