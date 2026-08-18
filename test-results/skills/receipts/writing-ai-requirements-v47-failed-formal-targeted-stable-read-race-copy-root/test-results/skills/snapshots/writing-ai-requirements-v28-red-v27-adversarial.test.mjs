import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { constants as FS_CONSTANTS } from 'node:fs';
import {
  lstat,
  open,
  realpath,
  rm,
} from 'node:fs/promises';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import Ajv2020 from 'ajv/dist/2020.js';

const packageRoot = fileURLToPath(new URL('../../..', import.meta.url));
const runtimeRecordIdentity = {
  path: 'test-results/skills/writing-ai-requirements-v27-frozen-runtime.json',
  sha256:
    'sha256:c3375664522dec10b4b628cfc8135846605bceeaec6b713231c34c4f471f4155',
  byte_length: 3697,
  mtime_ms: 1785310020475.1597,
  mtime: '2026-07-29T07:27:00.475Z',
};

function absolute(relative) {
  return path.join(packageRoot, relative);
}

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

async function stableBytes(record) {
  let handle;
  try {
    assert.ok(Number.isInteger(FS_CONSTANTS.O_NOFOLLOW));
    const rootRealPath = await realpath(packageRoot);
    const target = absolute(record.path);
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

function lexeme(value) {
  return { kind: 'lexeme', value };
}

function concept(conceptKind, ...values) {
  return {
    concept_kind: conceptKind,
    tokens: values.flat().map(lexeme),
  };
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
    source_refs: ['scenario:v28-red-v27'],
  };
}

function qualityConstraint() {
  const metric = concept('metric', 'response_time');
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

function validV27() {
  const actor = concept('actor', 'cancellation_requester');
  const request = concept('request', 'cancellation_request');
  const result = concept('outcome', 'cancellation_result');
  const order = concept('domain_entity', 'order');
  return {
    schema_version: '3.0',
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
    terminology: [],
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

const FORMAL_CASES = [
  {
    id: 'connector-token',
    mutate(value) {
      value.goals[0].object = concept('outcome', 'and');
    },
  },
  {
    id: 'token-array-clause-assembly',
    mutate(value) {
      value.goals[0].object = concept(
        'outcome',
        'cancellation_request',
        'and',
        'cancellation_result',
      );
    },
  },
  {
    id: 'known-postgresql-disguised-as-domain',
    mutate(value) {
      value.goals[0].object = concept('domain_entity', 'postgresql');
    },
  },
  {
    id: 'goal-quality-attribute-role',
    mutate(value) {
      value.goals[0].object = concept(
        'quality_attribute',
        'business_priority',
      );
    },
  },
  {
    id: 'trigger-subject-role',
    mutate(value) {
      value.requirements[0].trigger.subject =
        concept('outcome', 'cancellation_result');
    },
  },
  {
    id: 'outcome-object-actor-role',
    mutate(value) {
      value.requirements[0].outcomes[0].object =
        concept('actor', 'cancellation_requester');
    },
  },
  {
    id: 'measurement-unit-subject-role',
    mutate(value) {
      value.requirements[0].constraints[1].unit.subject =
        concept('actor', 'cancellation_requester');
    },
  },
  {
    id: 'measurement-population-object-role',
    mutate(value) {
      value.requirements[0].constraints[1].population.object =
        concept('event', 'request_accepted');
    },
  },
  {
    id: 'quality-attribute-in-scope-qualifier',
    mutate(value) {
      value.goals[0].qualifiers = [{
        qualifier_kind: 'scope',
        concept: concept('quality_attribute', 'response_time'),
      }];
    },
  },
  {
    id: 'multiple-quality-attributes-one-claim',
    mutate(value) {
      value.global_constraints[1].object = concept(
        'quality_attribute',
        'response_time',
        'availability',
      );
    },
  },
  {
    id: 'non-enumerable-text',
    mutate(value) {
      Object.defineProperty(value.goals[0], 'text', {
        configurable: true,
        enumerable: false,
        value: 'hidden prose',
        writable: true,
      });
    },
  },
  {
    id: 'getter-backed-object',
    mutate(value) {
      const validObject = value.goals[0].object;
      Object.defineProperty(value.goals[0], 'object', {
        configurable: true,
        enumerable: true,
        get() {
          return validObject;
        },
      });
    },
  },
  {
    id: 'prototype-inherited-display-text',
    mutate(value) {
      const prototype = {};
      Object.defineProperty(prototype, 'display_text', {
        configurable: true,
        enumerable: false,
        value: 'inherited prose',
        writable: true,
      });
      Object.setPrototypeOf(value.goals[0], prototype);
    },
  },
  {
    id: 'condition-ref-to-question',
    mutate(value) {
      value.goals[0].qualifiers = [{
        qualifier_kind: 'condition_ref',
        reference: 'BQ-ORD-001',
      }];
    },
  },
  {
    id: 'temporal-ref-to-assumption',
    mutate(value) {
      value.goals[0].qualifiers = [{
        qualifier_kind: 'temporal_ref',
        relation: 'after',
        reference: 'ASM-ORD-001',
      }];
    },
  },
];

let environmentPromise;

async function environment() {
  if (environmentPromise !== undefined) return environmentPromise;
  environmentPromise = (async () => {
    const runtimeRecordBytes = await stableBytes(runtimeRecordIdentity);
    const runtimeRecord = JSON.parse(runtimeRecordBytes);
    const verifierBytes = await stableBytes(runtimeRecord.replay_verifier);
    const verifier = await import(
      `data:text/javascript;base64,${verifierBytes.toString('base64')}`
    );
    assert.equal(Object.keys(runtimeRecord.frozen_inputs).length, 10);
    const policy = verifier.frozenRequirementsExecutionPolicy(27);
    assert.equal(Object.keys(policy.inputs).length, 10);
    assert.equal(Object.keys(policy.runtime_bundle).length, 8);
    for (let version = 2; version <= 26; version += 1) {
      assert.equal(verifier.frozenRequirementsExecutionPolicy(version), undefined);
    }
    const schemaBytes = await stableBytes(runtimeRecord.frozen_inputs.schema);
    const validateSchema = new Ajv2020({
      allErrors: true,
      strict: false,
    }).compile(JSON.parse(schemaBytes));
    const capturedCurrent = await verifier.frozenRequirementsRuntime(
      packageRoot,
      27,
      runtimeRecord.frozen_inputs,
    );
    const frozen = await verifier.frozenRequirementsRuntime(
      packageRoot,
      27,
      runtimeRecord.frozen_inputs,
    );
    return {
      capturedCurrent,
      frozen,
      policy,
      runtimeRecord,
      validateSchema,
    };
  })();
  return environmentPromise;
}

after(async () => {
  if (environmentPromise === undefined) return;
  const { capturedCurrent, frozen } = await environmentPromise;
  await Promise.all([
    rm(capturedCurrent.root, { recursive: true, force: true }),
    rm(frozen.root, { recursive: true, force: true }),
  ]);
});

function observations(validateSchema, validator) {
  return FORMAL_CASES.map(({ id, mutate }) => {
    const value = validV27();
    mutate(value);
    return {
      id,
      schemaAccepted: validateSchema(value),
      runtimeAccepted: validator.validateRequirements(value).length === 0,
    };
  });
}

test('v28 RED uses only exact v27 stable data-URL 10/8 authority', async () => {
  const { capturedCurrent, frozen, policy, runtimeRecord } =
    await environment();
  assert.equal(policy.version, 27);
  assert.equal(Object.keys(runtimeRecord.frozen_inputs).length, 10);
  assert.deepEqual(
    capturedCurrent.closure,
    Object.keys(policy.runtime_bundle).sort(),
  );
  assert.deepEqual(frozen.closure, capturedCurrent.closure);
  assert.equal(frozen.closure.length, 8);
});

test('v28 RED Schema rejects all fifteen adversarial structures', async () => {
  const { capturedCurrent, validateSchema } = await environment();
  const result = observations(validateSchema, capturedCurrent.validator);
  const wrongAccepts = result.filter(({ schemaAccepted }) => schemaAccepted);
  assert.equal(wrongAccepts.length, 0, JSON.stringify(wrongAccepts));
});

test('v28 RED captured-current v27 rejects all fifteen adversarial structures', async () => {
  const { capturedCurrent, validateSchema } = await environment();
  const result = observations(validateSchema, capturedCurrent.validator);
  const wrongAccepts = result.filter(({ runtimeAccepted }) => runtimeAccepted);
  assert.equal(wrongAccepts.length, 0, JSON.stringify(wrongAccepts));
});

test('v28 RED true-frozen v27 rejects all fifteen adversarial structures', async () => {
  const { frozen, validateSchema } = await environment();
  const result = observations(validateSchema, frozen.validator);
  const wrongAccepts = result.filter(({ runtimeAccepted }) => runtimeAccepted);
  assert.equal(wrongAccepts.length, 0, JSON.stringify(wrongAccepts));
});

test('v28 RED has one Schema/runtime acceptance set for JSON structures', async () => {
  const { capturedCurrent, frozen, validateSchema } = await environment();
  const current = observations(validateSchema, capturedCurrent.validator);
  const replay = observations(validateSchema, frozen.validator);
  const mismatches = current.flatMap((item, index) => {
    const values = [
      item.schemaAccepted,
      item.runtimeAccepted,
      replay[index].runtimeAccepted,
    ];
    return new Set(values).size === 1 ? [] : [{
      id: item.id,
      schemaAccepted: values[0],
      currentAccepted: values[1],
      frozenAccepted: values[2],
    }];
  });
  assert.deepEqual(mismatches, []);
});

test('v28 RED runtime rejects all three non-JSON container attacks', async () => {
  const { capturedCurrent, frozen, validateSchema } = await environment();
  const ids = new Set([
    'non-enumerable-text',
    'getter-backed-object',
    'prototype-inherited-display-text',
  ]);
  const current = observations(validateSchema, capturedCurrent.validator)
    .filter(({ id }) => ids.has(id));
  const replay = observations(validateSchema, frozen.validator)
    .filter(({ id }) => ids.has(id));
  assert.equal(
    current.filter(({ runtimeAccepted }) => runtimeAccepted).length,
    0,
  );
  assert.equal(
    replay.filter(({ runtimeAccepted }) => runtimeAccepted).length,
    0,
  );
});
