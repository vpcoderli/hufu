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

import { validateRequirements } from '../../lib/requirements.mjs';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const FROZEN_V25_VERIFIER = {
  path:
    'test-results/skills/snapshots/writing-ai-requirements-v25-replay-verifier.mjs',
  sha256:
    'sha256:1bc63074152ffa4451583fbc3ff13142d12129ce0b3f729eb4d79b9ea215582a',
  byte_length: 20787,
  mtime_ms: 1785287664763.6694,
  mtime: '2026-07-29T01:14:24.764Z',
};

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

async function frozenV25Verifier() {
  const target = path.join(packageRoot, FROZEN_V25_VERIFIER.path);
  let handle;
  try {
    assert.ok(Number.isInteger(FS_CONSTANTS.O_NOFOLLOW));
    const rootRealPath = await realpath(packageRoot);
    const parentRealPath = await realpath(path.dirname(target));
    const relativeParent = path.relative(rootRealPath, parentRealPath);
    assert.equal(
      relativeParent === ''
        || (
          relativeParent !== '..'
          && !relativeParent.startsWith(`..${path.sep}`)
          && !path.isAbsolute(relativeParent)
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
    const same = (left, right) => (
      left.dev === right.dev
      && left.ino === right.ino
      && left.size === right.size
      && Math.abs(left.mtimeMs - right.mtimeMs) <= 0.001
    );
    assert.equal(same(before, opened), true);
    const bytes = await handle.readFile();
    const afterRead = await handle.stat();
    const finalPath = await lstat(target);
    assert.equal(same(opened, afterRead), true);
    assert.equal(same(afterRead, finalPath), true);
    assert.equal(await realpath(path.dirname(target)), parentRealPath);
    assert.equal(sha256(bytes), FROZEN_V25_VERIFIER.sha256);
    assert.equal(bytes.length, FROZEN_V25_VERIFIER.byte_length);
    assert.equal(afterRead.mtime.toISOString(), FROZEN_V25_VERIFIER.mtime);
    assert.ok(
      Math.abs(afterRead.mtimeMs - FROZEN_V25_VERIFIER.mtime_ms) <= 0.001,
    );
    await handle.close();
    handle = undefined;
    return import(`data:text/javascript;base64,${bytes.toString('base64')}`);
  } finally {
    await handle?.close().catch(() => {});
  }
}

function source(text, sourceState = 'approved') {
  return {
    text,
    source_state: sourceState,
    source_refs: ['scenario:v25-contract'],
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
      source_refs: ['scenario:v25-contract'],
    }],
    assumptions: [{
      assumption_id: 'ASM-ORD-001',
      statement: 'The cancellation actor remains unresolved',
      impact: 'Authorization cannot be approved',
      source_state: 'unknown',
      source_refs: ['scenario:v25-contract'],
      blocking: true,
    }],
    blocking_questions: [{
      question_id: 'BQ-ORD-001',
      question: 'Who may request cancellation?',
      impact: 'The answer changes authorization behavior',
      source_refs: ['scenario:v25-contract'],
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
      source_refs: ['scenario:v25-contract'],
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

const FORMAL_AND_UNSEEN_AMBIGUITIES = [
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
  'ember steers audit storage',
  'nimbus keeps audit records',
  'Audit records are kept by ember',
  'atlas bore audit storage',
];

const DECLARED_PRODUCT_CONTROLS = [
  'customer handles refund preference',
  'member keeps delivery preference',
  'account has custody of saved preference',
  'The customer selects express delivery',
];

const NEGATIVE_CONTROLS = [
  'Docker does not handle audit storage',
  'Audit storage is not run by quarkbase',
  'The runtime does not rely upon quarkbase',
];

const SAFE_INVOCATION_CONTROLS = [
  'The system invokes cancellation',
  'Use the shipping address',
];

function declaration(path, clause) {
  return {
    path,
    clause,
    classification: 'product_behavior',
    source_state: 'approved',
  };
}

function architectureErrors(errors) {
  return errors.filter(
    (error) => /architecture|implementation|ambiguous/i.test(error),
  );
}

function executeClauseProtocolMatrix(validate, label) {
  let calls = 0;
  const mismatches = [];
  const checked = (value) => {
    calls += 1;
    return validate(value);
  };
  for (const [field, machineField] of Object.entries(MACHINE_TEXT_FIELDS)) {
    for (const text of FORMAL_AND_UNSEEN_AMBIGUITIES) {
      const value = validRequirements();
      machineField.set(value, text);
      const errors = checked(value);
      if (architectureErrors(errors).length === 0) {
        mismatches.push(`${label}:expected-ambiguous:${field}:${text}`);
      }
    }
    for (const text of DECLARED_PRODUCT_CONTROLS) {
      const value = validRequirements();
      machineField.set(value, text);
      value.semantic_declarations = [
        declaration(machineField.path, text),
      ];
      const errors = checked(value);
      if (errors.length !== 0) {
        mismatches.push(
          `${label}:expected-product:${field}:${text}:${errors.join('|')}`,
        );
      }
    }
    for (const text of NEGATIVE_CONTROLS) {
      const value = validRequirements();
      machineField.set(value, text);
      const errors = checked(value);
      if (errors.length !== 0) {
        mismatches.push(
          `${label}:expected-negative:${field}:${text}:${errors.join('|')}`,
        );
      }
    }
    for (const text of SAFE_INVOCATION_CONTROLS) {
      const value = validRequirements();
      machineField.set(value, text);
      const errors = checked(value);
      if (errors.length !== 0) {
        mismatches.push(
          `${label}:expected-invocation:${field}:${text}:${errors.join('|')}`,
        );
      }
    }

    const adjacent = validRequirements();
    machineField.set(
      adjacent,
      'The customer selects express delivery; MoonBridge anchors audit storage',
    );
    adjacent.semantic_declarations = [
      declaration(
        machineField.path,
        'The customer selects express delivery',
      ),
    ];
    if (architectureErrors(checked(adjacent)).length === 0) {
      mismatches.push(`${label}:adjacent-exempted:${field}`);
    }

    const wrongClause = validRequirements();
    machineField.set(wrongClause, 'customer handles refund preference');
    wrongClause.semantic_declarations = [
      declaration(machineField.path, 'customer handles another preference'),
    ];
    if (architectureErrors(checked(wrongClause)).length === 0) {
      mismatches.push(`${label}:wrong-clause-exempted:${field}`);
    }

    const wrongPath = validRequirements();
    machineField.set(wrongPath, 'customer handles refund preference');
    wrongPath.semantic_declarations = [
      declaration('$.goals[99].text', 'customer handles refund preference'),
    ];
    if (architectureErrors(checked(wrongPath)).length === 0) {
      mismatches.push(`${label}:wrong-path-exempted:${field}`);
    }

    const knownArchitecture = validRequirements();
    machineField.set(knownArchitecture, 'Kafka handles cancellation events');
    knownArchitecture.semantic_declarations = [
      declaration(machineField.path, 'Kafka handles cancellation events'),
    ];
    if (architectureErrors(checked(knownArchitecture)).length === 0) {
      mismatches.push(`${label}:known-architecture-exempted:${field}`);
    }

    const secret = validRequirements();
    machineField.set(
      secret,
      'customer handles sk-proj-abcdefghijklmnop preference',
    );
    secret.semantic_declarations = [
      declaration(
        machineField.path,
        'customer handles sk-proj-abcdefghijklmnop preference',
      ),
    ];
    const secretErrors = checked(secret);
    if (!secretErrors.some((error) => /secret/i.test(error))) {
      mismatches.push(`${label}:secret-exempted:${field}`);
    }

    const markerAdjacent = validRequirements();
    machineField.set(
      markerAdjacent,
      'customer handles [REDACTED:bearer_token] preference; MoonBridge anchors audit storage',
    );
    markerAdjacent.semantic_declarations = [
      declaration(
        machineField.path,
        'customer handles [REDACTED:bearer_token] preference',
      ),
    ];
    if (architectureErrors(checked(markerAdjacent)).length === 0) {
      mismatches.push(`${label}:marker-adjacent-exempted:${field}`);
    }

    const conditional = validRequirements();
    machineField.set(
      conditional,
      'customer handles refund preference and MoonBridge anchors audit storage',
    );
    conditional.semantic_declarations = [
      declaration(machineField.path, 'customer handles refund preference'),
    ];
    if (architectureErrors(checked(conditional)).length === 0) {
      mismatches.push(`${label}:conditional-adjacent-exempted:${field}`);
    }
  }
  return { calls, mismatches };
}

const EXPECTED_CALLS_PER_RUNTIME = (
  FORMAL_AND_UNSEEN_AMBIGUITIES.length
  + DECLARED_PRODUCT_CONTROLS.length
  + NEGATIVE_CONTROLS.length
  + SAFE_INVOCATION_CONTROLS.length
  + 7
) * Object.keys(MACHINE_TEXT_FIELDS).length;

test('current v28 rejects the v25 clause declaration protocol', () => {
  const value = validRequirements();
  value.semantic_declarations = [
    declaration('$.goals[0].text', value.goals[0].text),
  ];
  const errors = validateRequirements(value);
  assert.match(errors.join('\n'), /3\.1|required own string keys/);
  assert.match(errors.join('\n'), /required own string keys/);
});

test('actual frozen-v25 validator applies the same exact 224-call matrix', async (t) => {
  const verifier = await frozenV25Verifier();
  const policy = verifier.frozenRequirementsExecutionPolicy(25);
  assert.notEqual(policy, undefined);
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
  const runtime = await verifier.frozenRequirementsRuntime(
    packageRoot,
    25,
    frozenInputs,
  );
  t.after(() => rm(runtime.root, { recursive: true, force: true }));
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
  const result = executeClauseProtocolMatrix(
    runtime.validator.validateRequirements,
    'frozen-v25',
  );
  assert.equal(result.calls, EXPECTED_CALLS_PER_RUNTIME);
  assert.equal(result.calls, 224);
  assert.deepEqual(result.mismatches, []);
});

test('current runtime contains the closed reviewed set and no arbitrary technology aliases', async () => {
  const production = (
    await readFile(new URL('../../lib/requirements.mjs', import.meta.url), 'utf8')
  ).toLowerCase();
  for (const reviewedName of [
    'redpanda',
    'snowflake',
    'deno',
    'terraform',
  ]) {
    assert.equal(production.includes(reviewedName), true, reviewedName);
  }
  for (const arbitraryName of [
    'quarkbase',
    'moonbridge',
    'ember',
    'nimbus',
    'atlas',
  ]) {
    assert.equal(production.includes(arbitraryName), false, arbitraryName);
  }
});

test('the Skill teaches the exact-clause cross-runtime declaration protocol', async () => {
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
    /path.*clause.*classification:\s*"product_behavior".*source_state:\s*"approved"/is,
  );
  assert.match(
    skill,
    /Unicode NFKC.*canonical redaction marker.*`REDACTED`.*trim.*collapse whitespace/is,
  );
  assert.match(skill, /exact path.*normalized clause/is);
  assert.match(skill, /nonmatching declaration.*no-op/is);
  assert.match(
    skill,
    /cannot clear\s+known\s+architecture.*raw secrets.*marker surroundings.*conditional.*adjacent clauses/is,
  );
  assert.match(
    skill,
    /never infer unknown technology from capitalization or a name table/is,
  );
});

export {
  EXPECTED_CALLS_PER_RUNTIME,
  executeClauseProtocolMatrix,
};
