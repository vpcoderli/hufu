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
const invocationRecord = {
  path:
    'test-results/skills/invocations/writing-ai-requirements-v26-attempt-1-invocation.json',
  sha256:
    'sha256:f5bcc4b00a7aeef171f90534cf38086d0f364b91c3d3aaf6e9b3b2f3fe6aee3f',
  byte_length: 10473,
  mtime_ms: 1785292976199.8545,
  mtime: '2026-07-29T02:42:56.200Z',
};
const capturedHelperRecord = {
  path:
    'test-results/skills/snapshots/writing-ai-requirements-v27-red-v26-helper.mjs',
  sha256:
    'sha256:1bc63074152ffa4451583fbc3ff13142d12129ce0b3f729eb4d79b9ea215582a',
  byte_length: 20787,
  mtime_ms: 1785287570361.419,
  mtime: '2026-07-29T01:12:50.361Z',
};
const capturedAtomicTestRecord = {
  path:
    'test-results/skills/snapshots/writing-ai-requirements-v27-red-v26-atomic-protocol.test.mjs',
  sha256:
    'sha256:56565a72178d2e83bbad83df1a604cb6bb295d2f63398de45203bee36115f8ed',
  byte_length: 12919,
  mtime_ms: 1785291275332.2676,
  mtime: '2026-07-29T02:14:35.332Z',
};
const capturedVerifierRecord = {
  path:
    'test-results/skills/snapshots/writing-ai-requirements-v27-red-v26-replay-verifier.mjs',
  sha256:
    'sha256:17f86a5ec2364c09ae451e5ff4d31ce39313381e6ba34a48902e9d9bb7eaaf77',
  byte_length: 20788,
  mtime_ms: 1785292955586.4705,
  mtime: '2026-07-29T02:42:35.586Z',
};
const replayCorrectionRecord = {
  path:
    'test-results/skills/writing-ai-requirements-v26-red-replay-correction.json',
  sha256:
    'sha256:cf9f219fc4ca57cd17a7aa7c37c4db418f9e7c33f50ed7bdf9ba11998cd9f6c9',
  byte_length: 3168,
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

function sameMetadata(left, right) {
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
    const root = await realpath(packageRoot);
    const target = absolute(record.path);
    const parent = await realpath(path.dirname(target));
    assert.equal(contained(root, parent), true);
    const before = await lstat(target);
    assert.equal(before.isFile(), true);
    assert.equal(before.isSymbolicLink(), false);
    handle = await open(
      target,
      FS_CONSTANTS.O_RDONLY | FS_CONSTANTS.O_NOFOLLOW,
    );
    const opened = await handle.stat();
    assert.equal(opened.isFile(), true);
    assert.equal(sameMetadata(before, opened), true);
    const bytes = await handle.readFile();
    const after = await handle.stat();
    const finalPath = await lstat(target);
    assert.equal(sameMetadata(opened, after), true);
    assert.equal(sameMetadata(after, finalPath), true);
    assert.equal(await realpath(path.dirname(target)), parent);
    assert.equal(sha256(bytes), record.sha256);
    assert.equal(bytes.length, record.byte_length);
    if (record.mtime !== undefined) {
      assert.equal(after.mtime.toISOString(), record.mtime);
      assert.ok(Math.abs(after.mtimeMs - record.mtime_ms) <= 0.001);
    }
    return bytes;
  } finally {
    await handle?.close().catch(() => {});
  }
}

async function stableModule(record) {
  const bytes = await stableBytes(record);
  return import(`data:text/javascript;base64,${bytes.toString('base64')}`);
}

function leaf(text, semanticClassification, sourceState = 'approved') {
  return {
    text,
    semantic_classification: semanticClassification,
    source_state: sourceState,
    source_refs: ['scenario:v27-red'],
  };
}

function qualityConstraint(attribute = 'response_time') {
  return {
    kind: 'quality',
    attribute,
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

function validV26Requirements() {
  return {
    schema_version: '2.0',
    artifact_type: 'requirements',
    goals: [
      leaf(
        'Allow an eligible actor to request order cancellation',
        'product_behavior',
      ),
    ],
    non_goals: [leaf('Selecting implementation mechanisms', 'non_goal')],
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
      question: leaf('Who may request cancellation?', 'question', 'unknown'),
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
      outcomes: [leaf('The request is accepted or rejected', 'outcome')],
      failure_behavior: [
        leaf(
          'A rejection preserves the prior observable state',
          'failure_behavior',
        ),
      ],
      constraints: [
        {
          kind: 'behavioral',
          statement: leaf(
            'Authorization rules require explicit approval',
            'product_rule',
          ),
        },
        qualityConstraint(),
      ],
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

const FIELDS = [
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
  (value) => value.requirements[0].constraints[1].unit,
  (value) => value.requirements[0].constraints[1].measurement_start,
  (value) => value.requirements[0].constraints[1].population,
];

function withQuality(value, attribute = 'response_time') {
  value.requirements[0].constraints[1] = qualityConstraint(attribute);
  return value;
}

function matrix(validate, probes, prepare = (value) => value) {
  let calls = 0;
  let accepted = 0;
  for (let index = 0; index < FIELDS.length; index += 1) {
    for (const probe of probes) {
      const value = prepare(validV26Requirements());
      FIELDS[index](value).text = probe;
      calls += 1;
      if (validate(value).length === 0) accepted += 1;
    }
  }
  return { calls, accepted };
}

let environment;

async function v26Environment() {
  if (environment !== undefined) return environment;
  const invocation = JSON.parse(await stableBytes(invocationRecord));
  const verifier = await stableModule(capturedVerifierRecord);
  assert.deepEqual(
    verifier.frozenRequirementsExecutionPolicy(26),
    invocation.trusted_execution_policy,
  );
  const runtime = await verifier.frozenRequirementsRuntime(
    packageRoot,
    26,
    invocation.frozen_inputs,
  );
  const validateSchema = new Ajv2020({
    allErrors: true,
    strict: false,
  }).compile(JSON.parse(await stableBytes(invocation.frozen_inputs.schema)));
  environment = { invocation, runtime, validateSchema, verifier };
  return environment;
}

after(async () => {
  if (environment !== undefined) {
    await rm(environment.runtime.root, { recursive: true, force: true });
  }
});

test('v27 RED 1: prose atomicity leaks 126/168 and false-rejects 168/168', async () => {
  const { runtime } = await v26Environment();
  const leaks = matrix(runtime.validator.validateRequirements, [
    'The actor requests cancellation, the system reports a result',
    'The actor requests cancellation and the audit ledger grew',
    'The actor requests cancellation therefore the system reports a result',
    'The actor requests cancellation because the order exists',
    'The actor requests cancellation or the system reports a result',
    'The actor requests cancellation — the system reports a result',
    'The actor requests cancellation; the system reports a result',
    'The actor requests cancellation before the system reports a result',
  ]);
  const atomicFalseRejects = matrix(
    runtime.validator.validateRequirements,
    [
      'The before value is observable',
      'The after value is observable',
      'The until value is observable',
      'The once value is observable',
      'The while value is observable',
      'The if value is observable',
      'The unless value is observable',
      'The actor records a but value',
    ],
  );
  assert.deepEqual(leaks, { calls: 168, accepted: 126 });
  assert.deepEqual(atomicFalseRejects, { calls: 168, accepted: 0 });
  assert.deepEqual(
    { leaks: leaks.accepted, falseRejects: 168 - atomicFalseRejects.accepted },
    { leaks: 0, falseRejects: 0 },
  );
});

test('v27 RED 2: became/remains role assertions are not authorized prose', async () => {
  const { runtime } = await v26Environment();
  const observed = matrix(runtime.validator.validateRequirements, [
    'quarkbase became the runtime',
    'quarkbase remains the platform',
    'The runtime became quarkbase',
    'The platform remains quarkbase',
  ]);
  assert.deepEqual(observed, { calls: 84, accepted: 84 });
  assert.equal(observed.accepted, 0);
});

test('v27 RED 3: casing cannot change an explicit semantic classification', async () => {
  const { runtime } = await v26Environment();
  let calls = 0;
  let casingMismatches = 0;
  for (const [marked, plain] of [
    ['MoonBridge serves traffic', 'moonbridge serves traffic'],
    ['QUARKBASE serves traffic', 'quarkbase serves traffic'],
  ]) {
    for (let index = 0; index < FIELDS.length; index += 1) {
      const markedValue = withQuality(validV26Requirements());
      const plainValue = withQuality(validV26Requirements());
      FIELDS[index](markedValue).text = marked;
      FIELDS[index](plainValue).text = plain;
      const markedAccepted =
        runtime.validator.validateRequirements(markedValue).length === 0;
      const plainAccepted =
        runtime.validator.validateRequirements(plainValue).length === 0;
      calls += 2;
      if (markedAccepted !== plainAccepted) casingMismatches += 1;
    }
  }
  assert.deepEqual({ calls, casingMismatches }, {
    calls: 84,
    casingMismatches: 42,
  });
  assert.equal(casingMismatches, 0);
});

test('v27 RED 4: quality prose cannot hide behind a matching constraint', async () => {
  const { runtime } = await v26Environment();
  const observed = matrix(
    runtime.validator.validateRequirements,
    ['The cancellation experience is robust'],
    (value) => withQuality(value, 'robustness'),
  );
  assert.deepEqual(observed, { calls: 21, accepted: 21 });
  assert.equal(observed.accepted, 0);
});

test('v27 RED 5: redaction representation has Schema/runtime parity', async () => {
  const { runtime, validateSchema } = await v26Environment();
  let calls = 0;
  let schemaAccepted = 0;
  let runtimeAccepted = 0;
  for (const marker of [
    '[REDACTED:bearer-token]',
    '[REDACTED:openai-api-key]',
  ]) {
    for (let index = 0; index < FIELDS.length; index += 1) {
      const value = withQuality(validV26Requirements());
      FIELDS[index](value).text = marker;
      calls += 1;
      if (validateSchema(value)) schemaAccepted += 1;
      if (runtime.validator.validateRequirements(value).length === 0) {
        runtimeAccepted += 1;
      }
    }
  }
  assert.deepEqual({ calls, schemaAccepted, runtimeAccepted }, {
    calls: 42,
    schemaAccepted: 0,
    runtimeAccepted: 42,
  });
  assert.equal(schemaAccepted, runtimeAccepted);
});

test('v27 RED 6: mutable helper authorizes only current v27', async () => {
  const helper = await stableModule(capturedHelperRecord);
  await stableBytes(capturedAtomicTestRecord);
  const observed = {
    v25: helper.frozenRequirementsExecutionPolicy(25)?.version ?? null,
    v26: helper.frozenRequirementsExecutionPolicy(26)?.version ?? null,
    v27: helper.frozenRequirementsExecutionPolicy(27)?.version ?? null,
  };
  assert.deepEqual(observed, { v25: 25, v26: null, v27: null });
  assert.deepEqual(observed, { v25: null, v26: null, v27: 27 });
});

test('v27 RED 7: v26 path-drift claim has an append-only original-cause replay', async () => {
  const correction = JSON.parse(await stableBytes(replayCorrectionRecord));
  assert.equal(correction.historical_files_modified, 0);
  assert.equal(
    correction.original_replay_status,
    'nonreplayable_item_6_path_binding',
  );
  assert.equal(
    correction.successor_replay_status,
    'replayable_original_semantic_failure',
  );
  assert.equal(correction.reindex.byte_identity, 'exact_original_bytes');
  assert.deepEqual(correction.successor_replay, {
    ...correction.successor_replay,
    exit_code: 1,
    tests: 6,
    passed: 0,
    failed: 6,
    path_or_hash_failures: 0,
    semantic_failures: 6,
  });
});

test('v27 RED 8: a v27 verifier and hostile-decoy provenance exist', async () => {
  const { verifier } = await v26Environment();
  const observed = {
    policy26: verifier.frozenRequirementsExecutionPolicy(26)?.version ?? null,
    policy27: verifier.frozenRequirementsExecutionPolicy(27)?.version ?? null,
    v27HostileDecoy:
      typeof verifier.verifyV27HostileMutableHelperDecoy === 'function',
    v27PathReplacement:
      typeof verifier.verifyV27PathReplacementResistance === 'function',
    v27DescriptorMutation:
      typeof verifier.verifyV27DescriptorMutationResistance === 'function',
  };
  assert.deepEqual(observed, {
    policy26: 26,
    policy27: null,
    v27HostileDecoy: false,
    v27PathReplacement: false,
    v27DescriptorMutation: false,
  });
  assert.deepEqual(observed, {
    policy26: null,
    policy27: 27,
    v27HostileDecoy: true,
    v27PathReplacement: true,
    v27DescriptorMutation: true,
  });
});
