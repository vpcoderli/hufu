import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { constants as FS_CONSTANTS } from 'node:fs';
import {
  lstat,
  open,
  readFile,
  realpath,
  rm,
} from 'node:fs/promises';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import Ajv2020 from 'ajv/dist/2020.js';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const runtimeRecordPath = path.join(
  packageRoot,
  'test-results/skills/writing-ai-requirements-v28-frozen-runtime.json',
);

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function contained(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative === ''
    || (
      relative !== '..'
      && !relative.startsWith(`..${path.sep}`)
      && !path.isAbsolute(relative)
    );
}

function sameStableMetadata(left, right) {
  return (
    left.dev === right.dev
    && left.ino === right.ino
    && left.size === right.size
    && Math.abs(left.mtimeMs - right.mtimeMs) <= 0.001
  );
}

async function stableRead(record) {
  let handle;
  try {
    assert.ok(Number.isInteger(FS_CONSTANTS.O_NOFOLLOW));
    const rootRealPath = await realpath(packageRoot);
    const target = path.join(packageRoot, record.path);
    const parentRealPath = await realpath(path.dirname(target));
    assert.equal(contained(rootRealPath, parentRealPath), true);
    const before = await lstat(target);
    assert.equal(before.isFile(), true);
    assert.equal(before.isSymbolicLink(), false);
    handle = await open(
      target,
      FS_CONSTANTS.O_RDONLY | FS_CONSTANTS.O_NOFOLLOW,
    );
    const opened = await handle.stat();
    assert.equal(sameStableMetadata(before, opened), true);
    const bytes = await handle.readFile();
    const afterRead = await handle.stat();
    const finalPath = await lstat(target);
    assert.equal(sameStableMetadata(opened, afterRead), true);
    assert.equal(sameStableMetadata(afterRead, finalPath), true);
    assert.equal(await realpath(path.dirname(target)), parentRealPath);
    assert.equal(sha256(bytes), record.sha256);
    assert.equal(bytes.length, record.byte_length);
    assert.equal(afterRead.mtime.toISOString(), record.mtime);
    assert.ok(Math.abs(afterRead.mtimeMs - record.mtime_ms) <= 0.001);
    await handle.close();
    handle = undefined;
    return bytes;
  } finally {
    await handle?.close().catch(() => {});
  }
}

function concept(conceptKind, symbol) {
  return { concept_kind: conceptKind, symbol };
}

function redactionConcept(symbol) {
  return { concept_kind: 'redaction', symbol };
}

function frame({
  classification,
  subject,
  lemma,
  polarity = 'positive',
  object,
  qualifiers = [],
  sourceState = 'approved',
}) {
  return {
    semantic_classification: classification,
    subject,
    predicate: { lemma, polarity },
    object,
    qualifiers,
    source_state: sourceState,
    source_refs: ['scenario:v28-frozen-matrix'],
  };
}

function qualityConstraint() {
  const metric = concept('metric', 'response_time_metric');
  return {
    kind: 'quality',
    attribute: 'response_time',
    operator: '<=',
    threshold: 250,
    unit: frame({
      classification: 'measurement_unit',
      subject: metric,
      lemma: 'measured_in',
      object: concept('value', 'milliseconds'),
    }),
    measurement_start: frame({
      classification: 'measurement_boundary',
      subject: metric,
      lemma: 'starts_at',
      object: concept('event', 'request_accepted'),
    }),
    measurement_end: frame({
      classification: 'measurement_boundary',
      subject: metric,
      lemma: 'ends_at',
      object: concept('event', 'result_observable'),
    }),
    load_value: 100,
    load_unit: frame({
      classification: 'measurement_unit',
      subject: concept('metric', 'request_rate'),
      lemma: 'measured_in',
      object: concept('value', 'requests_per_second'),
    }),
    population: frame({
      classification: 'measurement_population',
      subject: metric,
      lemma: 'applies_to',
      object: concept('request', 'cancellation_request'),
    }),
    percentile: 95,
  };
}

function validRequirements() {
  const actor = concept('actor', 'cancellation_requester');
  const request = concept('request', 'cancellation_request');
  const result = concept('outcome', 'cancellation_result');
  const order = concept('domain_entity', 'order');
  return {
    schema_version: '3.1',
    artifact_type: 'requirements',
    goals: [
      frame({
        classification: 'product_behavior',
        subject: request,
        lemma: 'produces',
        object: result,
      }),
    ],
    non_goals: [
      frame({
        classification: 'non_goal',
        subject: concept('rule', 'implementation_mechanism'),
        lemma: 'selects',
        polarity: 'negative',
        object: concept('unknown', 'technology'),
      }),
    ],
    global_constraints: [
      frame({
        classification: 'product_rule',
        subject: concept('rule', 'secret_persistence'),
        lemma: 'prohibits',
        object: concept('value', 'raw_secret'),
        sourceState: 'observed',
      }),
      frame({
        classification: 'quality_claim',
        subject: result,
        lemma: 'constrains',
        object: concept('quality_attribute', 'response_time'),
      }),
    ],
    terminology: [{
      term: 'result',
      definition: frame({
        classification: 'definition',
        subject: result,
        lemma: 'defines',
        object: concept('outcome', 'request_outcome'),
      }),
    }],
    assumptions: [{
      assumption_id: 'ASM-ORD-001',
      statement: frame({
        classification: 'assumption',
        subject: concept('unknown', 'cancellation_actor'),
        lemma: 'assumes',
        object: concept('unknown', 'unresolved'),
        sourceState: 'unknown',
      }),
      impact: frame({
        classification: 'assumption_impact',
        subject: concept('unknown', 'cancellation_actor'),
        lemma: 'blocks',
        object: concept('state', 'authorization_approval'),
        sourceState: 'unknown',
      }),
      blocking: true,
    }],
    blocking_questions: [{
      question_id: 'BQ-ORD-001',
      question: frame({
        classification: 'question',
        subject: concept('unknown', 'authorized_actor'),
        lemma: 'requires_resolution',
        object: concept('unknown', 'actor_identity'),
        sourceState: 'unknown',
      }),
      impact: frame({
        classification: 'question_impact',
        subject: concept('unknown', 'actor_identity'),
        lemma: 'changes',
        object: concept('rule', 'authorization'),
        sourceState: 'unknown',
      }),
      resolves: ['REQ-ORD-001'],
    }],
    requirements: [{
      requirement_id: 'REQ-ORD-001',
      statement: frame({
        classification: 'product_behavior',
        subject: request,
        lemma: 'produces',
        object: result,
      }),
      actor: frame({
        classification: 'actor',
        subject: actor,
        lemma: 'acts_as',
        object: concept('actor', 'requester'),
      }),
      preconditions: [
        frame({
          classification: 'precondition',
          subject: order,
          lemma: 'exists',
          object: concept('state', 'existing'),
        }),
      ],
      trigger: frame({
        classification: 'trigger',
        subject: actor,
        lemma: 'initiates',
        object: request,
      }),
      outcomes: [
        frame({
          classification: 'outcome',
          subject: request,
          lemma: 'produces',
          object: result,
        }),
      ],
      failure_behavior: [
        frame({
          classification: 'failure_behavior',
          subject: concept('outcome', 'rejection'),
          lemma: 'preserves',
          object: concept('state', 'prior_observable_state'),
        }),
      ],
      constraints: [
        {
          kind: 'behavioral',
          statement: frame({
            classification: 'product_rule',
            subject: concept('rule', 'authorization'),
            lemma: 'requires',
            object: concept('state', 'approved'),
          }),
        },
        qualityConstraint(),
      ],
      acceptance: [{
        given: frame({
          classification: 'precondition',
          subject: order,
          lemma: 'exists',
          object: concept('state', 'existing'),
        }),
        when: frame({
          classification: 'trigger',
          subject: actor,
          lemma: 'initiates',
          object: request,
        }),
        then: frame({
          classification: 'outcome',
          subject: request,
          lemma: 'produces',
          object: result,
        }),
      }],
      blocking: true,
    }],
  };
}

const FIELD_CASES = {
  goal: (value) => value.goals[0],
  non_goal: (value) => value.non_goals[0],
  global_rule: (value) => value.global_constraints[0],
  definition: (value) => value.terminology[0].definition,
  assumption: (value) => value.assumptions[0].statement,
  assumption_impact: (value) => value.assumptions[0].impact,
  question: (value) => value.blocking_questions[0].question,
  question_impact: (value) => value.blocking_questions[0].impact,
  requirement_statement: (value) => value.requirements[0].statement,
  actor: (value) => value.requirements[0].actor,
  precondition: (value) => value.requirements[0].preconditions[0],
  trigger: (value) => value.requirements[0].trigger,
  outcome: (value) => value.requirements[0].outcomes[0],
  failure: (value) => value.requirements[0].failure_behavior[0],
  behavioral_rule:
    (value) => value.requirements[0].constraints[0].statement,
  acceptance_given: (value) => value.requirements[0].acceptance[0].given,
  acceptance_when: (value) => value.requirements[0].acceptance[0].when,
  acceptance_then: (value) => value.requirements[0].acceptance[0].then,
  measurement_unit:
    (value) => value.requirements[0].constraints[1].unit,
  measurement_boundary:
    (value) => value.requirements[0].constraints[1].measurement_start,
  measurement_population:
    (value) => value.requirements[0].constraints[1].population,
};

let environmentPromise;

async function frozenEnvironment() {
  if (environmentPromise !== undefined) return environmentPromise;
  environmentPromise = (async () => {
    const runtimeRecord = JSON.parse(await readFile(runtimeRecordPath));
    const verifierBytes = await stableRead(runtimeRecord.replay_verifier);
    const verifier = await import(
      `data:text/javascript;base64,${verifierBytes.toString('base64')}`
    );
    const policy = verifier.frozenRequirementsExecutionPolicy(28);
    assert.equal(policy.version, 28);
    assert.equal(
      Object.keys(policy.inputs).length,
      runtimeRecord.expected.frozen_inputs,
    );
    assert.equal(
      Object.keys(policy.runtime_bundle).length,
      runtimeRecord.expected.runtime_modules,
    );
    for (let version = 2; version <= 27; version += 1) {
      assert.equal(
        verifier.frozenRequirementsExecutionPolicy(version),
        undefined,
      );
    }
    assert.equal(Object.keys(runtimeRecord.frozen_inputs).length, 10);
    const snapshotBytes = {};
    for (const [name, record] of Object.entries(runtimeRecord.frozen_inputs)) {
      snapshotBytes[name] = await stableRead(record);
    }
    const runtime = await verifier.frozenRequirementsRuntime(
      packageRoot,
      28,
      runtimeRecord.frozen_inputs,
    );
    const validateSchema = new Ajv2020({
      allErrors: true,
      strict: false,
    }).compile(JSON.parse(snapshotBytes.schema));
    return { policy, runtime, runtimeRecord, validateSchema };
  })();
  return environmentPromise;
}

after(async () => {
  if (environmentPromise === undefined) return;
  const { runtime } = await environmentPromise;
  await rm(runtime.root, { recursive: true, force: true });
});

function runtimeAccepted(runtime, document) {
  return runtime.validator.validateRequirements(document).length === 0;
}

test('true frozen v28 uses one stable data-URL verifier and exact 10/8 closure', async () => {
  const { policy, runtime, runtimeRecord } = await frozenEnvironment();
  assert.deepEqual(
    runtime.closure,
    Object.keys(policy.runtime_bundle).sort(),
  );
  assert.equal(
    runtime.closure.length,
    runtimeRecord.expected.runtime_modules,
  );
  assert.equal(runtime.closure.length, 8);
});

test('true frozen v28 represents all 21 former prose fields as exact frames', async () => {
  const { runtime, validateSchema } = await frozenEnvironment();
  const value = validRequirements();
  let calls = 0;
  for (const [name, get] of Object.entries(FIELD_CASES)) {
    assert.deepEqual(Object.keys(get(value)).sort(), [
      'object',
      'predicate',
      'qualifiers',
      'semantic_classification',
      'source_refs',
      'source_state',
      'subject',
    ], name);
    calls += 1;
  }
  assert.equal(calls, 21);
  assert.equal(
    validateSchema(value),
    true,
    JSON.stringify(validateSchema.errors),
  );
  assert.equal(
    runtimeAccepted(runtime, value),
    true,
    runtime.validator.validateRequirements(value).join('\n'),
  );
});

test('true frozen v28 field wrappers reject 21 wrong classifications and predicates', async () => {
  const { runtime, validateSchema } = await frozenEnvironment();
  let calls = 0;
  for (const [name, get] of Object.entries(FIELD_CASES)) {
    for (const mutation of [
      (target) => { target.semantic_classification = 'architecture_choice'; },
      (target) => { target.predicate.lemma = 'executes'; },
    ]) {
      const value = validRequirements();
      mutation(get(value));
      assert.equal(validateSchema(value), false, `schema:${name}`);
      assert.equal(runtimeAccepted(runtime, value), false, `runtime:${name}`);
      calls += 1;
    }
  }
  assert.equal(calls, 42);
});

test('true frozen v28 rejects technology and external-system concepts in all 21 fields', async () => {
  const { runtime, validateSchema } = await frozenEnvironment();
  let calls = 0;
  for (const conceptKind of ['technology', 'external_system']) {
    for (const [name, get] of Object.entries(FIELD_CASES)) {
      const value = validRequirements();
      get(value).object.concept_kind = conceptKind;
      assert.equal(validateSchema(value), false, `schema:${name}:${conceptKind}`);
      assert.equal(
        runtimeAccepted(runtime, value),
        false,
        `runtime:${name}:${conceptKind}`,
      );
      calls += 1;
    }
  }
  assert.equal(calls, 42);
});

test('true frozen v28 rejects disguised quality vocabulary in all 21 fields', async () => {
  const { runtime } = await frozenEnvironment();
  let calls = 0;
  for (const [name, get] of Object.entries(FIELD_CASES)) {
    const value = validRequirements();
    get(value).object.symbol = 'robust';
    assert.match(
      runtime.validator.validateRequirements(value).join('\n'),
      /quality/,
      name,
    );
    calls += 1;
  }
  assert.equal(calls, 21);
});

test('true frozen v28 redaction object has 42-case Schema/runtime parity', async () => {
  const { runtime, validateSchema } = await frozenEnvironment();
  let calls = 0;
  for (const reason of ['redacted_bearer_token', 'redacted_openai_api_key']) {
    for (const get of Object.values(FIELD_CASES)) {
      const value = validRequirements();
      get(value).object = redactionConcept(reason);
      assert.equal(
        validateSchema(value),
        runtimeAccepted(runtime, value),
      );
      calls += 1;
    }
  }
  assert.equal(calls, 42);
});

test('true frozen v28 rejects v1, v2, side tables, prose keys, and raw markers', async () => {
  const { runtime, validateSchema } = await frozenEnvironment();
  const rejected = [];
  for (const schemaVersion of ['1.0', '2.0']) {
    const value = validRequirements();
    value.schema_version = schemaVersion;
    rejected.push(value);
  }
  for (const key of ['semantic_declarations', 'text', 'display_text']) {
    const value = validRequirements();
    if (key === 'semantic_declarations') value[key] = [];
    else value.goals[0][key] = 'free prose';
    rejected.push(value);
  }
  const marker = validRequirements();
  marker.goals[0].object.symbol = 'redacted:bearer_token';
  rejected.push(marker);
  for (const value of rejected) {
    assert.equal(validateSchema(value), false);
    assert.equal(runtimeAccepted(runtime, value), false);
  }
  assert.equal(rejected.length, 6);
});

test('true frozen v28 accepts auditable lowercase unknown names only', async () => {
  const { runtime, validateSchema } = await frozenEnvironment();
  const accepted = validRequirements();
  accepted.goals[0].object = concept('unknown', 'quarkbase');
  assert.equal(
    validateSchema(accepted),
    true,
    JSON.stringify(validateSchema.errors),
  );
  assert.equal(
    runtimeAccepted(runtime, accepted),
    true,
    runtime.validator.validateRequirements(accepted).join('\n'),
  );
  for (const valueToken of ['QuarkBase', 'QUARKBASE']) {
    const rejected = validRequirements();
    rejected.goals[0].object = concept('unknown', valueToken);
    assert.equal(validateSchema(rejected), false);
    assert.equal(runtimeAccepted(runtime, rejected), false);
  }
});

function formalJsonCases() {
  const build = (id, mutate) => {
    const value = validRequirements();
    mutate(value);
    return [id, value];
  };
  return [
    build('connector-token', (value) => {
      value.goals[0].object.symbol = 'and';
    }),
    build('token-array-clause-assembly', (value) => {
      value.goals[0].object = {
        concept_kind: 'outcome',
        tokens: [
          { kind: 'lexeme', value: 'result' },
          { kind: 'lexeme', value: 'and' },
          { kind: 'lexeme', value: 'audit' },
        ],
      };
    }),
    build('known-postgresql-disguised-as-domain', (value) => {
      value.goals[0].object = concept('domain_entity', 'postgresql');
    }),
    build('goal-quality-attribute-role', (value) => {
      value.goals[0].object = concept('quality_attribute', 'security');
    }),
    build('trigger-subject-role', (value) => {
      value.requirements[0].trigger.subject =
        concept('outcome', 'prior_result');
    }),
    build('outcome-object-actor-role', (value) => {
      value.requirements[0].outcomes[0].object =
        concept('actor', 'cancellation_requester');
    }),
    build('measurement-unit-subject-role', (value) => {
      value.requirements[0].constraints[1].unit.subject =
        concept('actor', 'cancellation_requester');
    }),
    build('measurement-population-object-role', (value) => {
      value.requirements[0].constraints[1].population.object =
        concept('event', 'request_accepted');
    }),
    build('quality-attribute-in-scope-qualifier', (value) => {
      value.goals[0].qualifiers.push({
        qualifier_kind: 'scope',
        concept: concept('quality_attribute', 'security'),
      });
    }),
    build('multiple-quality-attributes-one-claim', (value) => {
      value.global_constraints.at(-1).object.symbol = [
        'response_time',
        'security',
      ];
    }),
    build('condition-ref-to-question', (value) => {
      value.goals[0].qualifiers.push({
        qualifier_kind: 'condition_ref',
        reference: 'BQ-ORD-001',
      });
    }),
    build('temporal-ref-to-assumption', (value) => {
      value.goals[0].qualifiers.push({
        qualifier_kind: 'temporal_ref',
        relation: 'after',
        reference: 'ASM-ORD-001',
      });
    }),
  ];
}

function formalDescriptorCases() {
  const nonEnumerable = validRequirements();
  Object.defineProperty(nonEnumerable.goals[0], 'text', {
    configurable: true,
    enumerable: false,
    value: 'hidden prose',
    writable: true,
  });

  const getterBacked = validRequirements();
  const object = getterBacked.goals[0].object;
  Object.defineProperty(getterBacked.goals[0], 'object', {
    configurable: true,
    enumerable: true,
    get() {
      return object;
    },
  });

  const inherited = validRequirements();
  const prototype = Object.create(Object.prototype);
  Object.defineProperty(prototype, 'display_text', {
    configurable: true,
    enumerable: false,
    value: 'inherited prose',
    writable: true,
  });
  Object.setPrototypeOf(inherited.goals[0], prototype);

  return [
    ['non-enumerable-text', nonEnumerable],
    ['getter-backed-object', getterBacked],
    ['prototype-inherited-display-text', inherited],
  ];
}

test('true frozen v28 rejects all 15 formal adversarial cases', async () => {
  const { runtime, validateSchema } = await frozenEnvironment();
  const jsonCases = formalJsonCases();
  const descriptorCases = formalDescriptorCases();
  assert.equal(jsonCases.length, 12);
  assert.equal(descriptorCases.length, 3);
  for (const [id, value] of jsonCases) {
    assert.equal(validateSchema(value), false, `schema:${id}`);
    assert.equal(runtimeAccepted(runtime, value), false, `runtime:${id}`);
  }
  for (const [id, value] of descriptorCases) {
    assert.equal(runtimeAccepted(runtime, value), false, `runtime-only:${id}`);
  }
});

test('true frozen v28 rejects unseen symbol and reference holdouts', async () => {
  const { runtime, validateSchema } = await frozenEnvironment();
  const holdouts = [
    ['connector-unless', (value) => {
      value.goals[0].object.symbol = 'unless';
    }],
    ['technology-terraform', (value) => {
      value.goals[0].object = concept('domain_entity', 'terraform');
    }],
    ['technology-redpanda', (value) => {
      value.goals[0].object = concept('unknown', 'redpanda');
    }],
    ['quality-availability-hidden', (value) => {
      value.requirements[0].outcomes[0].qualifiers.push({
        qualifier_kind: 'comparison',
        operator: 'gte',
        value: 1,
        unit: concept('quality_attribute', 'availability'),
      });
    }],
    ['space-delimited-symbol', (value) => {
      value.goals[0].object.symbol = 'two words';
    }],
    ['cased-symbol', (value) => {
      value.goals[0].object.symbol = 'PostgreSQL';
    }],
    ['condition-bq-holdout', (value) => {
      value.goals[0].qualifiers.push({
        qualifier_kind: 'condition_ref',
        reference: 'BQ-ORD-001',
      });
    }],
    ['temporal-asm-holdout', (value) => {
      value.goals[0].qualifiers.push({
        qualifier_kind: 'temporal_ref',
        relation: 'before',
        reference: 'ASM-ORD-001',
      });
    }],
  ];
  for (const [id, mutate] of holdouts) {
    const value = validRequirements();
    mutate(value);
    assert.equal(validateSchema(value), false, `schema:${id}`);
    assert.equal(runtimeAccepted(runtime, value), false, `runtime:${id}`);
  }
});

test('true frozen v28 enforces exact quality claim-to-constraint mapping', async () => {
  const { runtime, validateSchema } = await frozenEnvironment();
  const canonical = validRequirements();
  assert.equal(validateSchema(canonical), true);
  assert.equal(runtimeAccepted(runtime, canonical), true);

  const unmatched = validRequirements();
  unmatched.global_constraints.at(-1).object.symbol = 'security';
  assert.equal(validateSchema(unmatched), true);
  assert.equal(runtimeAccepted(runtime, unmatched), false);

  const extra = validRequirements();
  extra.requirements[0].constraints.push(
    structuredClone(extra.requirements[0].constraints.at(-1)),
  );
  extra.requirements[0].constraints.at(-1).attribute = 'security';
  assert.equal(validateSchema(extra), true);
  assert.equal(runtimeAccepted(runtime, extra), false);
});

test('true frozen v28 recursively closes qualifier concepts and descriptors', async () => {
  const { runtime, validateSchema } = await frozenEnvironment();
  for (const symbol of ['security', 'kubernetes']) {
    const value = validRequirements();
    value.requirements[0].acceptance[0].then.qualifiers.push({
      qualifier_kind: 'scope',
      concept: concept('unknown', symbol),
    });
    assert.equal(validateSchema(value), false, `schema:${symbol}`);
    assert.equal(runtimeAccepted(runtime, value), false, `runtime:${symbol}`);
  }

  const attacks = [
    ['null-prototype', (value) => {
      Object.setPrototypeOf(value.goals[0], null);
    }],
    ['symbol-key', (value) => {
      value.goals[0][Symbol('hidden')] = true;
    }],
    ['non-writable', (value) => {
      Object.defineProperty(value.goals[0].predicate, 'lemma', {
        configurable: true,
        enumerable: true,
        value: 'produces',
        writable: false,
      });
    }],
    ['array-extra', (value) => {
      value.goals.extra = true;
    }],
    ['sparse-array', (value) => {
      value.goals = new Array(1);
    }],
  ];
  for (const [id, mutate] of attacks) {
    const value = validRequirements();
    mutate(value);
    assert.equal(runtimeAccepted(runtime, value), false, `runtime:${id}`);
  }
});
