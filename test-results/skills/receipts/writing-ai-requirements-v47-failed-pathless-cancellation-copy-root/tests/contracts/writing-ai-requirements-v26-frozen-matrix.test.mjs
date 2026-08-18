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
const invocationPath = path.join(
  packageRoot,
  'test-results/skills/invocations/'
    + 'writing-ai-requirements-v26-attempt-1-invocation.json',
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

function leaf(text, semanticClassification, sourceState = 'approved') {
  return {
    text,
    semantic_classification: semanticClassification,
    source_state: sourceState,
    source_refs: ['scenario:v26-frozen-matrix'],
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
      preconditions: [leaf('The order exists', 'precondition')],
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

const FIELD_CASES = [
  [['product_behavior', 'product_state', 'product_rule'], (v) => v.goals[0]],
  [['non_goal'], (v) => v.non_goals[0]],
  [['product_rule', 'quality_claim'], (v) => v.global_constraints[0]],
  [['definition'], (v) => v.terminology[0].definition],
  [['assumption'], (v) => v.assumptions[0].statement],
  [['assumption_impact'], (v) => v.assumptions[0].impact],
  [['question'], (v) => v.blocking_questions[0].question],
  [['question_impact'], (v) => v.blocking_questions[0].impact],
  [
    ['product_behavior', 'product_state', 'product_rule'],
    (v) => v.requirements[0].statement,
  ],
  [['actor'], (v) => v.requirements[0].actor],
  [['precondition'], (v) => v.requirements[0].preconditions[0]],
  [['trigger'], (v) => v.requirements[0].trigger],
  [['outcome'], (v) => v.requirements[0].outcomes[0]],
  [['failure_behavior'], (v) => v.requirements[0].failure_behavior[0]],
  [['product_rule'], (v) => v.requirements[0].constraints[0].statement],
  [['precondition'], (v) => v.requirements[0].acceptance[0].given],
  [['trigger'], (v) => v.requirements[0].acceptance[0].when],
  [['outcome'], (v) => v.requirements[0].acceptance[0].then],
  [['measurement_unit'], (v) => {
    v.requirements[0].constraints = [qualityConstraint()];
    return v.requirements[0].constraints[0].unit;
  }],
  [['measurement_boundary'], (v) => {
    v.requirements[0].constraints = [qualityConstraint()];
    return v.requirements[0].constraints[0].measurement_start;
  }],
  [['measurement_population'], (v) => {
    v.requirements[0].constraints = [qualityConstraint()];
    return v.requirements[0].constraints[0].population;
  }],
];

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

let environmentPromise;

async function frozenEnvironment() {
  if (environmentPromise !== undefined) return environmentPromise;
  environmentPromise = (async () => {
    const invocation = JSON.parse(await readFile(invocationPath));
    const verifierBytes = await stableRead(invocation.replay_verifier);
    const verifier = await import(
      `data:text/javascript;base64,${verifierBytes.toString('base64')}`
    );
    const policy = verifier.frozenRequirementsExecutionPolicy(26);
    assert.deepEqual(policy, invocation.trusted_execution_policy);
    for (let version = 2; version <= 25; version += 1) {
      assert.equal(
        verifier.frozenRequirementsExecutionPolicy(version),
        undefined,
      );
    }
    assert.equal(Object.keys(invocation.frozen_inputs).length, 10);
    const snapshotBytes = {};
    for (const [name, record] of Object.entries(invocation.frozen_inputs)) {
      snapshotBytes[name] = await stableRead(record);
    }
    const runtime = await verifier.frozenRequirementsRuntime(
      packageRoot,
      26,
      invocation.frozen_inputs,
    );
    const validateSchema = new Ajv2020({
      allErrors: true,
      strict: false,
    }).compile(JSON.parse(snapshotBytes.schema));
    return { invocation, runtime, validateSchema };
  })();
  return environmentPromise;
}

after(async () => {
  if (environmentPromise === undefined) return;
  const { runtime } = await environmentPromise;
  await rm(runtime.root, { recursive: true, force: true });
});

test('true frozen v26 uses one stable data-URL verifier and exact 10/8 closure', async () => {
  const { invocation, runtime } = await frozenEnvironment();
  assert.deepEqual(runtime.closure, invocation.runtime_dependency_closure);
  assert.equal(runtime.closure.length, 8);
});

test('true frozen v26 enforces the 378-call field classification matrix', async () => {
  const { runtime, validateSchema } = await frozenEnvironment();
  let calls = 0;
  for (const [allowed, get] of FIELD_CASES) {
    for (const classification of ALL_CLASSIFICATIONS) {
      const value = validRequirements();
      get(value).semantic_classification = classification;
      const expected = allowed.includes(classification);
      assert.equal(validateSchema(value), expected);
      assert.equal(
        runtime.validator.validateRequirements(value).length === 0,
        expected,
      );
      calls += 1;
    }
  }
  assert.equal(calls, 378);
});

test('true frozen v26 rejects v1, side tables, and non-atomic propositions', async () => {
  const { runtime, validateSchema } = await frozenEnvironment();
  const rejected = [];
  const v1 = validRequirements();
  v1.schema_version = '1.0';
  rejected.push(v1);
  const sideTable = validRequirements();
  sideTable.semantic_declarations = [];
  rejected.push(sideTable);
  const missing = validRequirements();
  delete missing.goals[0].semantic_classification;
  rejected.push(missing);
  for (const text of [
    'The customer requests cancellation; the system reports a result',
    'The customer requests cancellation. The system reports a result',
    'The customer requests cancellation\nThe system reports a result',
    'The customer requests cancellation: the system reports a result',
    'The customer requests cancellation but the system delays the result',
    'The customer requests cancellation before the system reports a result',
    'The customer requests cancellation if the order is eligible',
    'The customer requests cancellation and quarkbase serves traffic',
  ]) {
    const value = validRequirements();
    value.goals[0].text = text;
    rejected.push(value);
  }
  for (const value of rejected) {
    assert.equal(validateSchema(value), false);
    assert.notDeepEqual(runtime.validator.validateRequirements(value), []);
  }
  assert.equal(rejected.length, 11);
});

test('true frozen v26 retains architecture, secret, marker, and quality checks', async () => {
  const { runtime } = await frozenEnvironment();
  for (const text of [
    'Kafka handles cancellation events',
    'The runtime is quarkbase',
    'The system stores sk-proj-abcdefghijklmnop',
    'The system stores [REDACTED:bearer-token] in Kafka',
    'The system is fast',
  ]) {
    const value = validRequirements();
    value.goals[0].text = text;
    assert.notDeepEqual(runtime.validator.validateRequirements(value), []);
  }
});

test('true frozen v26 accepts classified unknown names without casing heuristics', async () => {
  const { runtime, validateSchema } = await frozenEnvironment();
  for (const text of [
    'quarkbase serves traffic',
    'Redpanda synchronizes regional audit events',
    'Audit storage is maintained through quarkbase',
  ]) {
    const value = validRequirements();
    value.goals[0].text = text;
    assert.equal(validateSchema(value), true);
    assert.deepEqual(runtime.validator.validateRequirements(value), []);
  }
});
