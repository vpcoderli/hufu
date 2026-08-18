import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { constants as FS_CONSTANTS } from 'node:fs';
import {
  lstat,
  open,
  readFile,
  rm,
  stat,
} from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { validateRequirements } from '../../lib/requirements.mjs';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const SNAPSHOT_SUFFIXES = {
  skill: 'SKILL.md',
  schema: 'schema.json',
  validator: 'validator.mjs',
  manifest: 'manifest.mjs',
  approval_transaction: 'approval-transaction.mjs',
  graph: 'graph.mjs',
  router: 'router.mjs',
  frontmatter: 'frontmatter.mjs',
  project_profile: 'project-profile.mjs',
  cli: 'artifact-graph.mjs',
};
const FROZEN_V21_VERIFIER = {
  path: 'test-results/skills/snapshots/writing-ai-requirements-v21-replay-verifier.mjs',
  sha256: 'sha256:aa3235928a7f0a0d333e848b0fd1a5601c707b112ad9b60ca3369e8199f093c9',
  byte_length: 20787,
  mtime_ms: 1785230876827.8984,
  mtime: '2026-07-28T09:27:56.828Z',
};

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

const NORMAL_PRODUCT_PREDICATES = [
  'The test invokes the fixture',
  'The system invokes the cancellation review',
  'The workflow calls the eligibility check',
  'The requester calls support',
  'The actor connects to an approved agent',
];

const TECHNOLOGY_PREDICATES = [
  'Invoke moonbridge',
  'Call quillstone',
  'Connect to winterhold',
  'The system invokes the moonbridge runtime',
  'The system invokes the quillstone service',
];

function architectureErrors(value, validate = validateRequirements) {
  return validate(value).filter(
    (error) => /architecture|implementation/i.test(error),
  );
}

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

async function frozenV21Inputs() {
  return Object.fromEntries(await Promise.all(
    Object.entries(SNAPSHOT_SUFFIXES).map(async ([key, suffix]) => {
      const relative = path.posix.join(
        'test-results',
        'skills',
        'snapshots',
        `writing-ai-requirements-v21-${suffix}`,
      );
      const absolute = path.join(packageRoot, relative);
      const [bytes, metadata] = await Promise.all([
        readFile(absolute),
        stat(absolute),
      ]);
      return [key, {
        path: relative,
        sha256: sha256(bytes),
        byte_length: bytes.length,
        mtime_ms: metadata.mtimeMs,
        mtime: metadata.mtime.toISOString(),
      }];
    }),
  ));
}

function sameStableMetadata(left, right) {
  return (
    left.dev === right.dev
    && left.ino === right.ino
    && left.size === right.size
    && Math.abs(left.mtimeMs - right.mtimeMs) <= 0.001
  );
}

async function frozenV21Verifier() {
  const absolute = path.join(packageRoot, FROZEN_V21_VERIFIER.path);
  let handle;
  try {
    assert.equal(Number.isInteger(FS_CONSTANTS.O_NOFOLLOW), true);
    const before = await lstat(absolute);
    assert.equal(before.isFile(), true);
    assert.equal(before.isSymbolicLink(), false);
    handle = await open(
      absolute,
      FS_CONSTANTS.O_RDONLY | FS_CONSTANTS.O_NOFOLLOW,
    );
    const opened = await handle.stat();
    assert.equal(sameStableMetadata(before, opened), true);
    const bytes = await handle.readFile();
    const afterRead = await handle.stat();
    const finalPath = await lstat(absolute);
    assert.equal(sameStableMetadata(opened, afterRead), true);
    assert.equal(sameStableMetadata(afterRead, finalPath), true);
    assert.equal(sha256(bytes), FROZEN_V21_VERIFIER.sha256);
    assert.equal(bytes.length, FROZEN_V21_VERIFIER.byte_length);
    assert.equal(afterRead.mtimeMs, FROZEN_V21_VERIFIER.mtime_ms);
    assert.equal(afterRead.mtime.toISOString(), FROZEN_V21_VERIFIER.mtime);
    await handle.close();
    handle = undefined;
    return import(
      `data:text/javascript;base64,${bytes.toString('base64')}`
    );
  } finally {
    if (handle !== undefined) await handle.close();
  }
}

test('holdout technology names remain absent from the production classifier', async () => {
  const production = (
    await readFile(new URL('../../lib/requirements.mjs', import.meta.url), 'utf8')
  ).toLowerCase();
  for (const holdout of ['moonbridge', 'quillstone', 'winterhold']) {
    assert.equal(production.includes(holdout), false, holdout);
  }
});

function assertInvocationContextMatrix(validate, label) {
  for (const [field, setText] of Object.entries(MACHINE_TEXT_FIELDS)) {
    for (const text of NORMAL_PRODUCT_PREDICATES) {
      const value = validRequirements();
      setText(value, text);
      assert.deepEqual(
        architectureErrors(value, validate),
        [],
        `${label}:normal:${field}: ${text}`,
      );
    }
    for (const text of TECHNOLOGY_PREDICATES) {
      const value = validRequirements();
      setText(value, text);
      assert.notDeepEqual(
        architectureErrors(value, validate),
        [],
        `${label}:technology:${field}: ${text}`,
      );
    }
  }
}

test('current runtime fails closed on the historical v21 machine shape', () => {
  const errors = validateRequirements(validRequirements());
  assert.match(errors.join('\n'), /schema_version must be "3\.7"/);
  assert.match(errors.join('\n'), /subject|predicate|semantic_classification/);
});

test('true frozen v21 runtime preserves the invocation-context matrix with an eight-module closure', async (t) => {
  const frozenInputs = await frozenV21Inputs();
  const verifier = await frozenV21Verifier();
  const runtime = await verifier.frozenRequirementsRuntime(
    packageRoot,
    21,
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
  assertInvocationContextMatrix(
    runtime.validator.validateRequirements,
    'frozen-v21',
  );
});

export { assertInvocationContextMatrix };
