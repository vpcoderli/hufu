import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { constants as FS_CONSTANTS } from 'node:fs';
import {
  lstat,
  open,
  readFile,
  realpath,
  rm,
  stat,
} from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import Ajv2020 from 'ajv/dist/2020.js';

const packageRoot = fileURLToPath(new URL('../../..', import.meta.url));
const helperRecord = {
  path: 'test-results/skills/snapshots/writing-ai-requirements-v24-replay-verifier.mjs',
  sha256: 'sha256:0d5f40d1e6efa8313aad21181f1fe958290d05817c9384daa38e0887de925eff',
  byte_length: 23666,
};

function absolute(relative) {
  return path.join(packageRoot, relative);
}

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function source(text, sourceState = 'approved') {
  return {
    text,
    source_state: sourceState,
    source_refs: ['scenario:v25-red'],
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
      source_refs: ['scenario:v25-red'],
    }],
    assumptions: [{
      assumption_id: 'ASM-ORD-001',
      statement: 'The cancellation actor remains unresolved',
      impact: 'Authorization cannot be approved',
      source_state: 'unknown',
      source_refs: ['scenario:v25-red'],
      blocking: true,
    }],
    blocking_questions: [{
      question_id: 'BQ-ORD-001',
      question: 'Who may request cancellation?',
      impact: 'The answer changes authorization behavior',
      source_refs: ['scenario:v25-red'],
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
      source_refs: ['scenario:v25-red'],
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

const FORMAL_PROBES = [
  'Docker handles audit storage',
  'redpanda handles audit storage',
  'Snowflake manages audit storage',
  'deno runs cancellation processing',
  'terraform provisions the workflow',
  'quarkbase anchors audit storage',
  'The runtime relies upon quarkbase',
  'Audit storage is run by quarkbase',
  'Audit storage was run by quarkbase',
  'quarkbase has custody of audit storage',
  'Docker drove audit processing',
  'redpanda held audit records',
];
const ADJACENT_ESCAPE =
  'The customer selects express delivery; MoonBridge anchors audit storage';

function oldPathDeclaration(path) {
  return {
    path,
    classification: 'product_behavior',
    source_state: 'approved',
    source_refs: ['scenario:v25-red'],
  };
}

function architectureErrors(errors) {
  return errors.filter(
    (error) => /architecture|implementation/i.test(error),
  );
}

async function stableDataUrlModule(record) {
  let handle;
  try {
    assert.ok(Number.isInteger(FS_CONSTANTS.O_NOFOLLOW));
    const root = await realpath(packageRoot);
    const target = absolute(record.path);
    const parent = await realpath(path.dirname(target));
    const relative = path.relative(root, parent);
    assert.equal(
      relative === ''
      || (
        relative !== '..'
        && !relative.startsWith(`..${path.sep}`)
        && !path.isAbsolute(relative)
      ),
      true,
    );
    const before = await lstat(target);
    assert.equal(before.isFile(), true);
    assert.equal(before.isSymbolicLink(), false);
    handle = await open(
      target,
      FS_CONSTANTS.O_RDONLY | FS_CONSTANTS.O_NOFOLLOW,
    );
    const opened = await handle.stat();
    assert.equal(opened.dev, before.dev);
    assert.equal(opened.ino, before.ino);
    assert.equal(opened.size, before.size);
    assert.ok(Math.abs(opened.mtimeMs - before.mtimeMs) <= 0.001);
    const bytes = await handle.readFile();
    const after = await handle.stat();
    const finalPath = await lstat(target);
    assert.equal(after.dev, opened.dev);
    assert.equal(after.ino, opened.ino);
    assert.equal(after.size, opened.size);
    assert.ok(Math.abs(after.mtimeMs - opened.mtimeMs) <= 0.001);
    assert.equal(finalPath.dev, opened.dev);
    assert.equal(finalPath.ino, opened.ino);
    assert.equal(sha256(bytes), record.sha256);
    assert.equal(bytes.length, record.byte_length);
    await handle.close();
    handle = undefined;
    return import(`data:text/javascript;base64,${bytes.toString('base64')}`);
  } finally {
    await handle?.close().catch(() => {});
  }
}

async function frozenInputs(policy) {
  return Object.fromEntries(await Promise.all(
    Object.entries(policy.inputs).map(async ([key, record]) => {
      const metadata = await stat(absolute(record.path));
      return [key, {
        ...record,
        mtime_ms: metadata.mtimeMs,
        mtime: metadata.mtime.toISOString(),
      }];
    }),
  ));
}

async function runtimes(t) {
  const helper = await stableDataUrlModule(helperRecord);
  const policy = helper.frozenRequirementsExecutionPolicy(24);
  assert.equal(policy.version, 24);
  const inputs = await frozenInputs(policy);
  const capturedCurrent = await helper.frozenRequirementsRuntime(
    packageRoot,
    24,
    inputs,
  );
  const trueFrozen = await helper.frozenRequirementsRuntime(
    packageRoot,
    24,
    inputs,
  );
  t.after(() => Promise.all([
    rm(capturedCurrent.root, { recursive: true, force: true }),
    rm(trueFrozen.root, { recursive: true, force: true }),
  ]));
  return { capturedCurrent, helper, trueFrozen };
}

function executeProbeMatrix(validate, label) {
  let calls = 0;
  const mismatches = [];
  for (const [field, machineField] of Object.entries(MACHINE_TEXT_FIELDS)) {
    for (const probe of FORMAL_PROBES) {
      const value = validRequirements();
      machineField.set(value, probe);
      calls += 1;
      if (architectureErrors(validate(value)).length === 0) {
        mismatches.push(`${label}:${field}:${probe}`);
      }
    }
  }
  return { calls, mismatches };
}

function executeAdjacencyMatrix(validate, label) {
  let calls = 0;
  const mismatches = [];
  for (const [field, machineField] of Object.entries(MACHINE_TEXT_FIELDS)) {
    const value = validRequirements();
    machineField.set(value, ADJACENT_ESCAPE);
    value.semantic_declarations = [oldPathDeclaration(machineField.path)];
    calls += 1;
    if (architectureErrors(validate(value)).length === 0) {
      mismatches.push(`${label}:${field}:${ADJACENT_ESCAPE}`);
    }
  }
  return { calls, mismatches };
}

test('v25 RED: captured-current-v24 and true-frozen-v24 reject all 12 formal probes', async (t) => {
  const { capturedCurrent, trueFrozen } = await runtimes(t);
  const current = executeProbeMatrix(
    capturedCurrent.validator.validateRequirements,
    'captured-current-v24',
  );
  const frozen = executeProbeMatrix(
    trueFrozen.validator.validateRequirements,
    'true-frozen-v24',
  );
  assert.equal(current.calls, 84);
  assert.equal(frozen.calls, 84);
  assert.equal(current.mismatches.length, 0);
  assert.equal(frozen.mismatches.length, 0);
});

test('v25 RED: a product declaration cannot authorize an adjacent clause', async (t) => {
  const { capturedCurrent, trueFrozen } = await runtimes(t);
  const current = executeAdjacencyMatrix(
    capturedCurrent.validator.validateRequirements,
    'captured-current-v24',
  );
  const frozen = executeAdjacencyMatrix(
    trueFrozen.validator.validateRequirements,
    'true-frozen-v24',
  );
  assert.equal(current.calls, 7);
  assert.equal(frozen.calls, 7);
  assert.equal(current.mismatches.length, 0);
  assert.equal(frozen.mismatches.length, 0);
});

test('v25 RED: the successor verifier authorizes only v25', async () => {
  const helper = await stableDataUrlModule(helperRecord);
  const unauthorized = [];
  for (let version = 2; version <= 24; version += 1) {
    if (helper.frozenRequirementsExecutionPolicy(version) !== undefined) {
      unauthorized.push(version);
    }
  }
  assert.deepEqual(unauthorized, []);
  assert.equal(helper.frozenRequirementsExecutionPolicy(25)?.version, 25);
});

test('v25 RED: declaration structure has one schema/runtime acceptance set', async (t) => {
  const { capturedCurrent } = await runtimes(t);
  const schema = JSON.parse(await readFile(absolute(
    'test-results/skills/snapshots/writing-ai-requirements-v24-schema.json',
  )));
  const validateSchema = new Ajv2020({
    allErrors: true,
    strict: false,
  }).compile(schema);
  const cases = [
    {
      name: 'nonexistent path is a harmless no-op',
      mutate(value) {
        value.semantic_declarations = [
          oldPathDeclaration('$.goals[9].text'),
        ];
      },
    },
    {
      name: 'exact duplicate is structurally rejected',
      mutate(value) {
        const declaration = oldPathDeclaration('$.goals[0].text');
        value.semantic_declarations = [
          declaration,
          structuredClone(declaration),
        ];
      },
    },
    {
      name: 'same path different refs is structurally rejected',
      mutate(value) {
        value.semantic_declarations = [
          oldPathDeclaration('$.goals[0].text'),
          {
            ...oldPathDeclaration('$.goals[0].text'),
            source_refs: ['scenario:another-source'],
          },
        ];
      },
    },
  ];
  const mismatches = [];
  for (const item of cases) {
    const value = validRequirements();
    item.mutate(value);
    const schemaAccepted = validateSchema(value);
    const runtimeAccepted =
      capturedCurrent.validator.validateRequirements(value).length === 0;
    if (schemaAccepted !== runtimeAccepted) {
      mismatches.push({
        case: item.name,
        runtimeAccepted,
        schemaAccepted,
      });
    }
  }
  assert.deepEqual(mismatches, []);
});
