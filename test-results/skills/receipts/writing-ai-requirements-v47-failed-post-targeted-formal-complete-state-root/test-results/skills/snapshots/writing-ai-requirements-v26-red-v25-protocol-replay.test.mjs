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
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import Ajv2020 from 'ajv/dist/2020.js';

const packageRoot = fileURLToPath(new URL('../../..', import.meta.url));
const invocationRecord = {
  path:
    'test-results/skills/invocations/writing-ai-requirements-v25-attempt-1-invocation.json',
  sha256:
    'sha256:b122b54fb4dbf58b0d851db51081f93931d14307191ec6803dca62d23edf2ac5',
  byte_length: 11065,
  mtime_ms: 1785287980111.9456,
  mtime: '2026-07-29T01:19:40.112Z',
};
const reindexedMatrixRecord = {
  path:
    'test-results/skills/snapshots/writing-ai-requirements-v25-clause-protocol-matrix.test.mjs',
  sha256:
    'sha256:7f3f73746ee7a3b87ac4c20de5b930f6a3868a08d0764bc4206ffc2689f81064',
  byte_length: 12731,
  mtime_ms: 1785287634459.2063,
  mtime: '2026-07-29T01:13:54.459Z',
};

function absolute(relative) {
  return path.join(packageRoot, relative);
}

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function sameStableMetadata(left, right) {
  return (
    left.dev === right.dev
    && left.ino === right.ino
    && left.size === right.size
    && Math.abs(left.mtimeMs - right.mtimeMs) <= 0.001
  );
}

function isContained(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative === ''
    || (
      relative !== '..'
      && !relative.startsWith(`..${path.sep}`)
      && !path.isAbsolute(relative)
    );
}

async function stableBytes(record) {
  let handle;
  try {
    assert.ok(Number.isInteger(FS_CONSTANTS.O_NOFOLLOW));
    const rootRealPath = await realpath(packageRoot);
    const target = absolute(record.path);
    const parentRealPath = await realpath(path.dirname(target));
    assert.equal(isContained(rootRealPath, parentRealPath), true);
    const before = await lstat(target);
    assert.equal(before.isFile(), true);
    assert.equal(before.isSymbolicLink(), false);
    handle = await open(
      target,
      FS_CONSTANTS.O_RDONLY | FS_CONSTANTS.O_NOFOLLOW,
    );
    const opened = await handle.stat();
    assert.equal(opened.isFile(), true);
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
    return bytes;
  } finally {
    await handle?.close().catch(() => {});
  }
}

async function stableDataUrlModule(record) {
  const bytes = await stableBytes(record);
  return import(`data:text/javascript;base64,${bytes.toString('base64')}`);
}

function source(text, sourceState = 'approved') {
  return {
    text,
    source_state: sourceState,
    source_refs: ['scenario:v26-red'],
  };
}

function validV25Requirements() {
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
      source_refs: ['scenario:v26-red'],
    }],
    assumptions: [{
      assumption_id: 'ASM-ORD-001',
      statement: 'The cancellation actor remains unresolved',
      impact: 'Authorization cannot be approved',
      source_state: 'unknown',
      source_refs: ['scenario:v26-red'],
      blocking: true,
    }],
    blocking_questions: [{
      question_id: 'BQ-ORD-001',
      question: 'Who may request cancellation?',
      impact: 'The answer changes authorization behavior',
      source_refs: ['scenario:v26-red'],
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
      source_refs: ['scenario:v26-red'],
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

const ORIGINAL_UNKNOWN_TECHNOLOGY_PROBES = [
  'Docker orchestrates workloads',
  'redpanda coordinates events',
  'Snowflake supports analytics',
  'deno hosts runtime',
  'terraform creates infrastructure',
  'quarkbase serves traffic',
  'Redpanda synchronizes regional audit events',
  'The platform connects with embermesh',
  'The runtime relies upon quarkbase',
  'Eligibility processing is run by quarkbase',
  'Audit storage is maintained by quarkbase',
  'quarkbase has custody of audit storage',
];

const ADVERSARIAL_UNKNOWN_TECHNOLOGY_PROBES = [
  'Audit storage is maintained through quarkbase',
  'embermesh coordinates events',
  'Nimbus supports analytics',
  'deno serves traffic',
  'terraform manages infrastructure',
  'Eligibility processing is maintained through quarkbase',
  'The platform interacts alongside embermesh',
  'Audit processing ran through quarkbase',
  'atlas owns storage',
  'quarkbase mirrors traffic',
  'Redpanda synchronizes distributed regional audit events',
  'Snowflake supplies analytics',
];

const ADJACENCY_CASES = [
  ['; ', 'quarkbase serves traffic'],
  ['. ', 'quarkbase serves traffic'],
  [': ', 'quarkbase serves traffic'],
  [' but ', 'quarkbase serves traffic'],
  [' however ', 'quarkbase serves traffic'],
  [' then ', 'quarkbase serves traffic'],
  [' while ', 'quarkbase serves traffic'],
  ['; ', 'moonbridge serves traffic'],
  ['. ', 'MoonBridge anchors audit storage'],
  [': ', 'MoonBridge anchors audit storage'],
  [' but ', 'MoonBridge anchors audit storage'],
  [' however ', 'MoonBridge anchors audit storage'],
  [' then ', 'MoonBridge anchors audit storage'],
  [' and ', 'MoonBridge anchors audit storage'],
];

function declaration(path, clause) {
  return {
    path,
    clause,
    classification: 'product_behavior',
    source_state: 'approved',
  };
}

function legacyDeclaration(path) {
  return {
    path,
    classification: 'product_behavior',
    source_state: 'approved',
    source_refs: ['approved:v24'],
  };
}

function architectureErrors(errors) {
  return errors.filter(
    (error) => /architecture|implementation|ambiguous/i.test(error),
  );
}

function executeUnknownMatrix(validate, probes) {
  let calls = 0;
  let wrongAccepts = 0;
  for (const machineField of Object.values(MACHINE_TEXT_FIELDS)) {
    for (const probe of probes) {
      const value = validV25Requirements();
      machineField.set(value, probe);
      calls += 1;
      if (architectureErrors(validate(value)).length === 0) {
        wrongAccepts += 1;
      }
    }
  }
  return { calls, wrongAccepts };
}

function executeAdjacencyMatrix(validate) {
  let calls = 0;
  let wrongAccepts = 0;
  const first = 'The customer selects express delivery';
  for (const machineField of Object.values(MACHINE_TEXT_FIELDS)) {
    for (const [separator, technologyClause] of ADJACENCY_CASES) {
      const value = validV25Requirements();
      machineField.set(value, `${first}${separator}${technologyClause}`);
      value.semantic_declarations = [
        declaration(machineField.path, first),
      ];
      calls += 1;
      if (architectureErrors(validate(value)).length === 0) {
        wrongAccepts += 1;
      }
    }
  }
  return { calls, wrongAccepts };
}

let loadedRuntimes;

async function runtimes() {
  if (loadedRuntimes !== undefined) return loadedRuntimes;
  const invocation = JSON.parse(await stableBytes(invocationRecord));
  const verifier = await stableDataUrlModule(invocation.replay_verifier);
  assert.deepEqual(
    verifier.frozenRequirementsExecutionPolicy(25),
    invocation.trusted_execution_policy,
  );
  const capturedCurrent = await verifier.frozenRequirementsRuntime(
    packageRoot,
    25,
    invocation.frozen_inputs,
  );
  const trueFrozen = await verifier.frozenRequirementsRuntime(
    packageRoot,
    25,
    invocation.frozen_inputs,
  );
  loadedRuntimes = { capturedCurrent, invocation, trueFrozen };
  return loadedRuntimes;
}

after(async () => {
  if (loadedRuntimes === undefined) return;
  await Promise.all([
    rm(loadedRuntimes.capturedCurrent.root, { recursive: true, force: true }),
    rm(loadedRuntimes.trueFrozen.root, { recursive: true, force: true }),
  ]);
});

test('v26 RED: all 24 unknown-technology probes fail closed', async () => {
  const { capturedCurrent, trueFrozen } = await runtimes();
  const observed = {
    currentOriginal: executeUnknownMatrix(
      capturedCurrent.validator.validateRequirements,
      ORIGINAL_UNKNOWN_TECHNOLOGY_PROBES,
    ),
    frozenOriginal: executeUnknownMatrix(
      trueFrozen.validator.validateRequirements,
      ORIGINAL_UNKNOWN_TECHNOLOGY_PROBES,
    ),
    currentAdversarial: executeUnknownMatrix(
      capturedCurrent.validator.validateRequirements,
      ADVERSARIAL_UNKNOWN_TECHNOLOGY_PROBES,
    ),
    frozenAdversarial: executeUnknownMatrix(
      trueFrozen.validator.validateRequirements,
      ADVERSARIAL_UNKNOWN_TECHNOLOGY_PROBES,
    ),
  };
  assert.deepEqual(observed, {
    currentOriginal: { calls: 84, wrongAccepts: 56 },
    frozenOriginal: { calls: 84, wrongAccepts: 56 },
    currentAdversarial: { calls: 84, wrongAccepts: 84 },
    frozenAdversarial: { calls: 84, wrongAccepts: 84 },
  });
  assert.equal(
    Object.values(observed).reduce(
      (total, result) => total + result.wrongAccepts,
      0,
    ),
    0,
  );
});

test('v26 RED: every adjacent proposition requires its own atomic leaf', async () => {
  const { capturedCurrent, trueFrozen } = await runtimes();
  const observed = {
    current: executeAdjacencyMatrix(
      capturedCurrent.validator.validateRequirements,
    ),
    frozen: executeAdjacencyMatrix(
      trueFrozen.validator.validateRequirements,
    ),
  };
  assert.deepEqual(observed, {
    current: { calls: 98, wrongAccepts: 56 },
    frozen: { calls: 98, wrongAccepts: 56 },
  });
  assert.equal(
    observed.current.wrongAccepts + observed.frozen.wrongAccepts,
    0,
  );
});

test('v26 RED: old declaration side tables fail closed in Schema and runtime', async () => {
  const { capturedCurrent, invocation, trueFrozen } = await runtimes();
  const schema = JSON.parse(await stableBytes(invocation.frozen_inputs.schema));
  const validateSchema = new Ajv2020({
    allErrors: true,
    strict: false,
  }).compile(schema);
  const observations = [];
  for (const machineField of Object.values(MACHINE_TEXT_FIELDS)) {
    const value = validV25Requirements();
    machineField.set(value, 'customer handles refund preference');
    value.semantic_declarations = [legacyDeclaration(machineField.path)];
    observations.push({
      schemaAccepted: validateSchema(value),
      currentAccepted:
        capturedCurrent.validator.validateRequirements(value).length === 0,
      frozenAccepted:
        trueFrozen.validator.validateRequirements(value).length === 0,
    });
  }
  assert.deepEqual(observations, Array.from({ length: 7 }, () => ({
    schemaAccepted: false,
    currentAccepted: true,
    frozenAccepted: true,
  })));
  assert.deepEqual(observations, Array.from({ length: 7 }, () => ({
    schemaAccepted: false,
    currentAccepted: false,
    frozenAccepted: false,
  })));
});

test('v26 RED: embedded classification, atomicity, and normalization have one acceptance set', async () => {
  const { capturedCurrent, invocation, trueFrozen } = await runtimes();
  const schema = JSON.parse(await stableBytes(invocation.frozen_inputs.schema));
  const validateSchema = new Ajv2020({
    allErrors: true,
    strict: false,
  }).compile(schema);

  const missingClassification = validV25Requirements();
  const multiClause = validV25Requirements();
  multiClause.goals[0].text =
    'The customer requests cancellation; the system reports a result';

  const duplicateWhitespace = validV25Requirements();
  duplicateWhitespace.semantic_declarations = [
    declaration(
      '$.goals[0].text',
      'Allow an eligible actor to request cancellation',
    ),
    declaration(
      '$.goals[0].text',
      '  Allow   an eligible actor to request cancellation  ',
    ),
  ];
  const duplicateNfkc = validV25Requirements();
  duplicateNfkc.semantic_declarations = [
    declaration(
      '$.goals[0].text',
      'Allow an eligible actor to request cancellation',
    ),
    declaration(
      '$.goals[0].text',
      'Ａｌｌｏｗ an eligible actor to request cancellation',
    ),
  ];

  const structural = {
    missingClassification: {
      schemaAccepted: validateSchema(missingClassification),
      currentAccepted:
        capturedCurrent.validator.validateRequirements(
          missingClassification,
        ).length === 0,
      frozenAccepted:
        trueFrozen.validator.validateRequirements(
          missingClassification,
        ).length === 0,
    },
    multiClause: {
      schemaAccepted: validateSchema(multiClause),
      currentAccepted:
        capturedCurrent.validator.validateRequirements(multiClause).length === 0,
      frozenAccepted:
        trueFrozen.validator.validateRequirements(multiClause).length === 0,
    },
    duplicateWhitespace: {
      schemaAccepted: validateSchema(duplicateWhitespace),
      currentAccepted:
        capturedCurrent.validator.validateRequirements(
          duplicateWhitespace,
        ).length === 0,
      frozenAccepted:
        trueFrozen.validator.validateRequirements(
          duplicateWhitespace,
        ).length === 0,
    },
    duplicateNfkc: {
      schemaAccepted: validateSchema(duplicateNfkc),
      currentAccepted:
        capturedCurrent.validator.validateRequirements(
          duplicateNfkc,
        ).length === 0,
      frozenAccepted:
        trueFrozen.validator.validateRequirements(duplicateNfkc).length === 0,
    },
  };
  assert.deepEqual(structural, {
    missingClassification: {
      schemaAccepted: true,
      currentAccepted: true,
      frozenAccepted: true,
    },
    multiClause: {
      schemaAccepted: true,
      currentAccepted: true,
      frozenAccepted: true,
    },
    duplicateWhitespace: {
      schemaAccepted: true,
      currentAccepted: false,
      frozenAccepted: false,
    },
    duplicateNfkc: {
      schemaAccepted: true,
      currentAccepted: false,
      frozenAccepted: false,
    },
  });

  assert.deepEqual(structural, {
    missingClassification: {
      schemaAccepted: false,
      currentAccepted: false,
      frozenAccepted: false,
    },
    multiClause: {
      schemaAccepted: false,
      currentAccepted: false,
      frozenAccepted: false,
    },
    duplicateWhitespace: {
      schemaAccepted: false,
      currentAccepted: false,
      frozenAccepted: false,
    },
    duplicateNfkc: {
      schemaAccepted: false,
      currentAccepted: false,
      frozenAccepted: false,
    },
  });
});

test('v26 RED: marker inspection normalizes NFKC before canonical mapping', async () => {
  const { capturedCurrent, trueFrozen } = await runtimes();
  const observations = [];
  for (const machineField of Object.values(MACHINE_TEXT_FIELDS)) {
    const value = validV25Requirements();
    machineField.set(
      value,
      'customer handles ［ＲＥＤＡＣＴＥＤ：bearer-token］ preference',
    );
    value.semantic_declarations = [
      declaration(
        machineField.path,
        'customer handles [REDACTED:bearer-token] preference',
      ),
    ];
    observations.push({
      currentAccepted:
        capturedCurrent.validator.validateRequirements(value).length === 0,
      frozenAccepted:
        trueFrozen.validator.validateRequirements(value).length === 0,
    });
  }
  assert.deepEqual(observations, Array.from({ length: 7 }, () => ({
    currentAccepted: false,
    frozenAccepted: false,
  })));
  assert.deepEqual(observations, Array.from({ length: 7 }, () => ({
    currentAccepted: true,
    frozenAccepted: true,
  })));
});

test('v26 RED: the frozen semantic matrix loads the stable verifier, not the mutable helper', async () => {
  await runtimes();
  const testBytes = await stableBytes(reindexedMatrixRecord);
  const sourceText = testBytes.toString('utf8');
  const directMutableImport =
    /from ['"]\.\.\/helpers\/frozen-requirements-runtime\.mjs['"]/.test(
      sourceText,
    );
  const stableDataUrlLoad =
    /Buffer|base64|data:text\/javascript/.test(sourceText);
  assert.deepEqual({
    callsClaimed: sourceText.includes('result.calls, 224'),
    directMutableImport,
    stableDataUrlLoad,
  }, {
    callsClaimed: true,
    directMutableImport: true,
    stableDataUrlLoad: false,
  });
  assert.equal(directMutableImport, false);
  assert.equal(stableDataUrlLoad, true);
});
