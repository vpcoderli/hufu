import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { sanitizeStream } from '../../lib/project-profile.mjs';
import { validateRequirements } from '../../lib/requirements.mjs';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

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
  goals: (value, text) => { value.goals[0].text = text; },
  non_goals: (value, text) => { value.non_goals[0].text = text; },
  global_constraints: (value, text) => {
    value.global_constraints[0].text = text;
  },
  terminology: (value, text) => {
    value.terminology[0].definition = text;
  },
  assumptions: (value, text) => {
    value.assumptions[0].statement = text;
  },
  blocking_questions: (value, text) => {
    value.blocking_questions[0].question = text;
  },
  requirements: (value, text) => {
    value.requirements[0].statement = text;
  },
};

const ALL_FREE_TEXT_FIELDS = {
  ...MACHINE_TEXT_FIELDS,
  goal_source_ref: (value, text) => {
    value.goals[0].source_refs[0] = text;
  },
  non_goal_source_ref: (value, text) => {
    value.non_goals[0].source_refs[0] = text;
  },
  global_constraint_source_ref: (value, text) => {
    value.global_constraints[0].source_refs[0] = text;
  },
  terminology_term: (value, text) => {
    value.terminology[0].term = text;
  },
  terminology_source_ref: (value, text) => {
    value.terminology[0].source_refs[0] = text;
  },
  assumption_impact: (value, text) => {
    value.assumptions[0].impact = text;
  },
  assumption_source_ref: (value, text) => {
    value.assumptions[0].source_refs[0] = text;
  },
  question_impact: (value, text) => {
    value.blocking_questions[0].impact = text;
  },
  question_source_ref: (value, text) => {
    value.blocking_questions[0].source_refs[0] = text;
  },
  requirement_actor: (value, text) => {
    value.requirements[0].actor = text;
  },
  requirement_precondition: (value, text) => {
    value.requirements[0].preconditions[0] = text;
  },
  requirement_trigger: (value, text) => {
    value.requirements[0].trigger = text;
  },
  requirement_outcome: (value, text) => {
    value.requirements[0].outcomes[0] = text;
  },
  requirement_failure: (value, text) => {
    value.requirements[0].failure_behavior[0] = text;
  },
  requirement_constraint: (value, text) => {
    value.requirements[0].constraints[0].statement = text;
  },
  acceptance_given: (value, text) => {
    value.requirements[0].acceptance[0].given = text;
  },
  acceptance_when: (value, text) => {
    value.requirements[0].acceptance[0].when = text;
  },
  acceptance_then: (value, text) => {
    value.requirements[0].acceptance[0].then = text;
  },
  requirement_source_ref: (value, text) => {
    value.requirements[0].source_refs[0] = text;
  },
};

function architectureErrors(value, validate = validateRequirements) {
  return validate(value).filter(
    (error) => /architecture|implementation/i.test(error),
  );
}

function qualityErrors(value, validate = validateRequirements) {
  return validate(value).filter(
    (error) => /quality|measur|reliab|availab|secur|scal|fast/i.test(error),
  );
}

function qualityConstraint(attribute) {
  return {
    kind: 'quality',
    attribute,
    operator: '<=',
    threshold: 250,
    unit: 'ms',
    measurement_start: 'Cancellation request accepted',
    measurement_end: 'Cancellation result observable',
    load_value: 100,
    load_unit: 'requests/s',
    population: 'Cancellation requests',
    percentile: 95,
  };
}

test('current runtime fails closed on every historical v19 machine document', () => {
  const errors = validateRequirements(validRequirements());
  assert.match(errors.join('\n'), /schema_version must be "3\.7"/);
  assert.match(errors.join('\n'), /subject|predicate|semantic_classification/);
});

test('core sanitizer removes reviewed bare secret families with stable idempotent markers', () => {
  const cases = [
    ['prefix sk-proj-abcdefghijklmnop, suffix', 'openai-api-key'],
    ['(sk-proj-qrstuvwxyzABCDEF)', 'openai-api-key'],
    ['prefix ghp_abcdefghijklmnopqrstuvwxyz1234567890) suffix', 'github-token'],
    ['[ghp_ABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890]', 'github-token'],
    ['prefix xoxb-1234567890-abcdefghijkl; suffix', 'slack-token'],
    ['xoxb-ABCDEFGHIJ-1234567890.', 'slack-token'],
    ['prefix AKIAABCDEFGHIJKLMNOP. suffix', 'aws-access-key-id'],
    ['[AKIA1234567890ABCDEF]', 'aws-access-key-id'],
    ['Authorization: bAsIc dXNlcjpwYXNz, next', 'basic-auth'],
    ['authorization:\tBASIC\tYWxpY2U6c2VjcmV0)', 'basic-auth'],
    [
      'before\n-----BEGIN PRIVATE KEY-----\nYWJjZGVmZ2hpamts\n-----END PRIVATE KEY-----\nafter',
      'private-key',
    ],
    [
      '-----BEGIN RSA PRIVATE KEY-----\nYWJjZGVmZ2hpamts\n-----END RSA PRIVATE KEY-----',
      'private-key',
    ],
    [
      '-----BEGIN OPENSSH PRIVATE KEY-----\nYWJjZGVmZ2hpamts\n-----END OPENSSH PRIVATE KEY-----',
      'private-key',
    ],
  ];
  for (const [raw, reason] of cases) {
    const once = sanitizeStream(raw);
    assert.equal(once.redacted, true, raw);
    assert.deepEqual(once.redaction_reason, [reason], raw);
    assert.equal(once.value.includes(`[REDACTED:${reason}]`), true, raw);
    assert.notEqual(once.value, raw, raw);
    assert.deepEqual(sanitizeStream(once.value), once, raw);
  }
  for (const safe of [
    'Project code sk-proj',
    'SK-PROJ-abcdefghijklmnop is not a format-valid OpenAI key',
    'prefixsk-proj-abcdefghijklmnop has no token boundary',
    'GitHub prefix ghp_',
    'GHP_ABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890 is case-invalid',
    'Slack label xoxb-not-a-token',
    'XOXB-1234567890-abcdefghijkl is case-invalid',
    'The word AKIAs is ordinary text',
    'akiaabcdefghijklmnop is case-invalid',
    'AKIAABCDEFGHIJKLMNO is one character short',
    'AKIAABCDEFGHIJKLMNOPQ is one character long',
    'Basic authentication is unsupported',
    'Basic dXNlcjpwYXNz lacks an Authorization header',
    '-----BEGIN PUBLIC KEY-----',
  ]) {
    assert.equal(sanitizeStream(safe).value, safe, safe);
  }
});

test('current runtime rejects every historical free-text location before secret interpretation', () => {
  const rawSecrets = [
    'sk-proj-abcdefghijklmnop',
    'ghp_abcdefghijklmnopqrstuvwxyz1234567890',
    'xoxb-1234567890-abcdefghijkl',
    'AKIAABCDEFGHIJKLMNOP',
    'Authorization: Basic dXNlcjpwYXNz',
    '-----BEGIN PRIVATE KEY-----\nYWJjZGVmZ2hpamts\n-----END PRIVATE KEY-----',
  ];
  for (const [field, setText] of Object.entries(ALL_FREE_TEXT_FIELDS)) {
    for (const secret of rawSecrets) {
      const value = validRequirements();
      setText(value, `Observed ${secret}.`);
      assert.match(validateRequirements(value).join('\n'), /3\.3|subject/);
    }
    for (const marker of [
      '[REDACTED:openai-api-key]',
      '[REDACTED:github-token]',
      '[REDACTED:slack-token]',
      '[REDACTED:aws-access-key-id]',
      '[REDACTED:basic-auth]',
      '[REDACTED:private-key]',
    ]) {
      const value = validRequirements();
      setText(value, `Observed ${marker}.`);
      assert.match(validateRequirements(value).join('\n'), /3\.3|subject/);
    }
  }
});

test('fresh frozen v19 runtime executes the complete semantic and secret matrix', async () => {
  const invocation = JSON.parse(await readFile(path.join(
    packageRoot,
    'test-results/skills/invocations/writing-ai-requirements-v19-attempt-1-invocation.json',
  ), 'utf8'));
  const verifierBytes = await readFile(path.join(
    packageRoot,
    invocation.replay_verifier.path,
  ));
  assert.equal(sha256(verifierBytes), invocation.replay_verifier.sha256);
  assert.equal(
    verifierBytes.length,
    invocation.replay_verifier.byte_length,
  );
  const verifier = await import(
    `data:text/javascript;base64,${verifierBytes.toString('base64')}`
  );
  const runtime = await verifier.frozenRequirementsRuntime(
    packageRoot,
    19,
    invocation.frozen_inputs,
  );
  try {
    assert.deepEqual(runtime.closure, [
      'lib/approval-transaction.mjs',
      'lib/frontmatter.mjs',
      'lib/graph.mjs',
      'lib/manifest.mjs',
      'lib/project-profile.mjs',
      'lib/requirements.mjs',
      'lib/router.mjs',
      'scripts/artifact-graph.mjs',
    ]);
    const validateFrozen = runtime.validator.validateRequirements;
    const sanitizeFrozen = runtime.projectProfile.sanitizeStream;

    const structuralRejected = [
      'Store cancellation state in SQLite',
      'Persist cancellation state in Cassandra',
      'Publish cancellation events through NATS',
      'Invoke gRPC',
      'Implement cancellation in TypeScript',
      'Run cancellation on Kubernetes',
      'Use Oracle',
      'Choose RocksDB as the state store',
      'Use CockroachDB',
      'Publish cancellation events via MQTT',
      'Run cancellation on OpenShift',
      'Store cancellation state in EventLog',
      'pErSiSt cancellation state IN sQlItE',
      'Implement cancellation in Python',
      'Implement cancellation in Rust',
      'Publish cancellation events through Pulsar',
      'Store cancellation state in Neo4j',
      'Run cancellation worker on Azure',
      'Choose FoundationDB as the state store',
      'Use Python',
      'Use Rust',
      'Use Pulsar',
      'Choose Azure as the runtime',
      'Invoke Lambda',
    ];
    const structuralAccepted = [
      'Do not store cancellation state in SQLite',
      'Do not persist cancellation state in Cassandra',
      'Do not publish cancellation events through NATS',
      'Do not invoke gRPC',
      'Do not implement cancellation in TypeScript',
      'Do not run cancellation on Kubernetes',
      'Do not use Oracle',
      'Do not choose RocksDB as the state store',
      'Use the cancellation reason selected by the requester',
      'Store the cancellation reason selected by the requester',
      'Run cancellation eligibility checks',
      'Use Order',
      'Choose Cancellation as the requested outcome',
      'Implement cancellation policy in Policy',
      'Run cancellation review on Schedule',
      'Store the cancellation reason in History',
    ];
    for (const [field, setText] of Object.entries(MACHINE_TEXT_FIELDS)) {
      for (const text of structuralRejected) {
        const value = validRequirements();
        setText(value, text);
        assert.notDeepEqual(
          architectureErrors(value, validateFrozen),
          [],
          `frozen ${field}: ${text}`,
        );
      }
      for (const text of structuralAccepted) {
        const value = validRequirements();
        setText(value, text);
        assert.deepEqual(
          architectureErrors(value, validateFrozen),
          [],
          `frozen ${field}: ${text}`,
        );
      }
    }

    const rhsRejected = [
      'Do not use Kafka and connect to PostgreSQL',
      'Do not use Kafka and emit cancellation events to SQS',
      'Do not choose Redis and dispatch cancellation jobs to Kafka',
      'Never persist cancellation state in PostgreSQL and retrieve cancellation state from DynamoDB',
      'Without using Kafka and connect to PostgreSQL',
      'Connect to PostgreSQL',
      'Use Kafka',
      'Include PostgreSQL',
      'Kafka is permitted',
    ];
    const rhsAccepted = [
      'Do not use Redis and Kafka',
      'Do not use Redis and Kafka and PostgreSQL',
      'Do not connect to PostgreSQL',
      'Avoid Kafka',
      'Exclude PostgreSQL',
      'Kafka is not permitted',
    ];
    for (const [field, setText] of Object.entries(MACHINE_TEXT_FIELDS)) {
      for (const text of rhsRejected) {
        const value = validRequirements();
        setText(value, text);
        assert.notDeepEqual(
          architectureErrors(value, validateFrozen),
          [],
          `frozen ${field}: ${text}`,
        );
      }
      for (const text of rhsAccepted) {
        const value = validRequirements();
        setText(value, text);
        assert.deepEqual(
          architectureErrors(value, validateFrozen),
          [],
          `frozen ${field}: ${text}`,
        );
      }
    }

    const coordinatedCases = [
      {
        text: 'Cancellation must be reliable and highly available',
        present: ['reliability'],
        second: 'availability',
      },
      {
        text: 'Cancellation must be secure and available',
        present: ['security'],
        second: 'availability',
      },
      {
        text: 'Cancellation MUST be RELIABLE and HIGHLY AVAILABLE',
        present: ['reliability'],
        second: 'availability',
      },
      {
        text: 'Cancellation is reliable and available',
        present: ['reliability'],
        second: 'availability',
      },
      {
        text: 'Cancellation must be reliable, secure, and highly available',
        present: ['reliability', 'security'],
        second: 'availability',
      },
    ];
    for (const [field, setText] of Object.entries(MACHINE_TEXT_FIELDS)) {
      for (const { text, present, second } of coordinatedCases) {
        const incomplete = validRequirements();
        incomplete.requirements[0].constraints =
          present.map(qualityConstraint);
        setText(incomplete, text);
        assert.notDeepEqual(
          qualityErrors(incomplete, validateFrozen),
          [],
          `frozen ${field}: ${text} must require ${second}`,
        );

        const complete = validRequirements();
        complete.requirements[0].constraints = [
          ...present.map(qualityConstraint),
          qualityConstraint(second),
        ];
        setText(complete, text);
        assert.deepEqual(
          qualityErrors(complete, validateFrozen),
          [],
          `frozen ${field}: ${text}`,
        );
      }
    }

    const qualityAccepted = [
      'Reliability cannot be required',
      'The system cannot be fast',
      'Reliability and availability are not required',
      'Cancellation should not be secure and scalable',
      'Use current and available cancellation reasons',
      'Show approved and available options',
    ];
    const qualityRejected = [
      'Reliability must be required',
      'The system must be fast',
      'Reliability and availability are required',
      'Cancellation should be secure and scalable',
    ];
    for (const [field, setText] of Object.entries(MACHINE_TEXT_FIELDS)) {
      for (const text of qualityAccepted) {
        const value = validRequirements();
        setText(value, text);
        assert.deepEqual(
          qualityErrors(value, validateFrozen),
          [],
          `frozen ${field}: ${text}`,
        );
      }
      for (const text of qualityRejected) {
        const value = validRequirements();
        setText(value, text);
        assert.notDeepEqual(
          qualityErrors(value, validateFrozen),
          [],
          `frozen ${field}: ${text}`,
        );
      }
    }

    const secretCases = [
      ['prefix sk-proj-abcdefghijklmnop, suffix', 'openai-api-key'],
      ['(sk-proj-qrstuvwxyzABCDEF)', 'openai-api-key'],
      ['prefix ghp_abcdefghijklmnopqrstuvwxyz1234567890) suffix', 'github-token'],
      ['[ghp_ABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890]', 'github-token'],
      ['prefix xoxb-1234567890-abcdefghijkl; suffix', 'slack-token'],
      ['xoxb-ABCDEFGHIJ-1234567890.', 'slack-token'],
      ['prefix AKIAABCDEFGHIJKLMNOP. suffix', 'aws-access-key-id'],
      ['[AKIA1234567890ABCDEF]', 'aws-access-key-id'],
      ['Authorization: bAsIc dXNlcjpwYXNz, next', 'basic-auth'],
      ['authorization:\tBASIC\tYWxpY2U6c2VjcmV0)', 'basic-auth'],
      [
        'before\n-----BEGIN PRIVATE KEY-----\nYWJjZGVmZ2hpamts\n-----END PRIVATE KEY-----\nafter',
        'private-key',
      ],
      [
        '-----BEGIN RSA PRIVATE KEY-----\nYWJjZGVmZ2hpamts\n-----END RSA PRIVATE KEY-----',
        'private-key',
      ],
      [
        '-----BEGIN OPENSSH PRIVATE KEY-----\nYWJjZGVmZ2hpamts\n-----END OPENSSH PRIVATE KEY-----',
        'private-key',
      ],
    ];
    for (const [raw, reason] of secretCases) {
      const once = sanitizeFrozen(raw);
      assert.equal(once.redacted, true, `frozen ${raw}`);
      assert.deepEqual(
        once.redaction_reason,
        [reason],
        `frozen ${raw}`,
      );
      assert.equal(
        once.value.includes(`[REDACTED:${reason}]`),
        true,
        `frozen ${raw}`,
      );
      assert.deepEqual(sanitizeFrozen(once.value), once, `frozen ${raw}`);
    }
    for (const safe of [
      'Project code sk-proj',
      'SK-PROJ-abcdefghijklmnop is not a format-valid OpenAI key',
      'prefixsk-proj-abcdefghijklmnop has no token boundary',
      'GitHub prefix ghp_',
      'GHP_ABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890 is case-invalid',
      'Slack label xoxb-not-a-token',
      'XOXB-1234567890-abcdefghijkl is case-invalid',
      'The word AKIAs is ordinary text',
      'akiaabcdefghijklmnop is case-invalid',
      'AKIAABCDEFGHIJKLMNO is one character short',
      'AKIAABCDEFGHIJKLMNOPQ is one character long',
      'Basic authentication is unsupported',
      'Basic dXNlcjpwYXNz lacks an Authorization header',
      '-----BEGIN PUBLIC KEY-----',
    ]) {
      assert.equal(sanitizeFrozen(safe).value, safe, `frozen ${safe}`);
    }

    const rawSecrets = [
      'sk-proj-abcdefghijklmnop',
      'ghp_abcdefghijklmnopqrstuvwxyz1234567890',
      'xoxb-1234567890-abcdefghijkl',
      'AKIAABCDEFGHIJKLMNOP',
      'Authorization: Basic dXNlcjpwYXNz',
      '-----BEGIN PRIVATE KEY-----\nYWJjZGVmZ2hpamts\n-----END PRIVATE KEY-----',
    ];
    for (const [field, setText] of Object.entries(ALL_FREE_TEXT_FIELDS)) {
      for (const secret of rawSecrets) {
        const value = validRequirements();
        setText(value, `Observed ${secret}.`);
        assert.match(
          validateFrozen(value).join('\n'),
          /unsanitized secret/i,
          `frozen ${field}: ${secret.split('\n')[0]}`,
        );
      }
      for (const marker of [
        '[REDACTED:openai-api-key]',
        '[REDACTED:github-token]',
        '[REDACTED:slack-token]',
        '[REDACTED:aws-access-key-id]',
        '[REDACTED:basic-auth]',
        '[REDACTED:private-key]',
      ]) {
        const value = validRequirements();
        setText(value, `Observed ${marker}.`);
        assert.doesNotMatch(
          validateFrozen(value).join('\n'),
          /unsanitized secret/i,
          `frozen ${field}: ${marker}`,
        );
      }
    }
  } finally {
    await rm(runtime.root, { recursive: true, force: true });
  }
});
