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
const FROZEN_V20_VERIFIER = {
  path: 'test-results/skills/snapshots/writing-ai-requirements-v20-replay-verifier.mjs',
  sha256: 'sha256:09db590dcee3b728eda3d93c51081fef5c467e6438bf09f1fddb438f517dd3a1',
  byte_length: 20787,
  mtime_ms: 1785227383487.165,
  mtime: '2026-07-28T08:29:43.487Z',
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

const REPORTED_TECHNOLOGY_CHOICES = [
  'Use Redpanda',
  'Use Firestore',
  'Use Elasticsearch',
  'Use Snowflake',
  'Use Terraform',
  'Use Docker',
];

const HOLDOUT_NAMES = [
  'quillstone',
  'amber-grid',
  'northstar mesh',
  'riverstone',
  'cloudwhistle',
  'ember script',
  'harbor field',
  'moonbridge',
  'winterhold',
];

const ADVERSARIAL_TECHNOLOGY_CHOICES = [
  'use quillstone',
  'Choose amber-grid.',
  'Adopt "Northstar Mesh"',
  'Leverage quillstone',
  'Employ amber-grid',
  'Utilize northstar mesh',
  'Standardize on riverstone',
  'Depend on cloudwhistle',
  'Rely on northstar mesh',
  'Store cancellation state in riverstone',
  'Publish cancellation events through cloudwhistle',
  'Implement cancellation using ember script',
  'Build cancellation with quillstone',
  'Base cancellation on amber-grid',
  'Back cancellation with ember script',
  'Power cancellation with harbor field',
  'Run cancellation worker on harbor field',
  'Invoke moonbridge',
  'Connect to winterhold',
  'Include Quillstone as the runtime',
  'quillstone will be used',
  'amber-grid is selected',
  'northstar mesh is the runtime',
  'riverstone is the data platform',
  'quillstone is required for cancellation',
];

const NEGATIVE_TECHNOLOGY_BOUNDARIES = [
  'Do not use Redpanda',
  'Avoid quillstone',
  'Exclude amber-grid',
  'Northstar Mesh is not permitted',
  'Do not leverage quillstone',
  'Do not employ amber-grid',
  'Do not utilize northstar mesh',
  'Do not standardize on riverstone',
  'Do not depend on cloudwhistle',
  'Do not rely on northstar mesh',
  'Do not store cancellation state in riverstone',
  'Do not publish cancellation events through cloudwhistle',
  'Do not implement cancellation using ember script',
  'Do not build cancellation with quillstone',
  'Do not base cancellation on amber-grid',
  'Do not back cancellation with ember script',
  'Do not power cancellation with harbor field',
  'Do not run cancellation worker on harbor field',
  'Do not invoke moonbridge',
  'Do not connect to winterhold',
  'quillstone will not be used',
  'amber-grid is not selected',
  'northstar mesh is not the runtime',
  'riverstone is not the data platform',
  'quillstone must not be required for cancellation',
];

const PRODUCT_LANGUAGE_NEAR_MISSES = [
  'Use Order',
  'Use the current cancellation reason',
  'Use current and available cancellation reasons',
  'Choose Cancellation as the requested outcome',
  'Select an eligible order',
  'Adopt the requester decision',
  'Include approved cancellation options',
  'Store the cancellation reason in History',
  'Publish the cancellation result to the requester',
  'Implement cancellation policy in Policy',
  'Run cancellation review on Schedule',
  'Connect the requester to an approved support agent',
  'Invoke the cancellation review requested by the actor',
  'The requester uses an approved email address',
  'The user selects a shipping address',
  'The customer chooses a delivery method',
  'The actor includes a note',
];

function architectureErrors(value, validate = validateRequirements) {
  return validate(value).filter(
    (error) => /architecture|implementation/i.test(error),
  );
}

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

async function frozenV20Inputs() {
  return Object.fromEntries(await Promise.all(
    Object.entries(SNAPSHOT_SUFFIXES).map(async ([key, suffix]) => {
      const relative = path.posix.join(
        'test-results',
        'skills',
        'snapshots',
        `writing-ai-requirements-v20-${suffix}`,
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

async function frozenV20Verifier() {
  const absolute = path.join(packageRoot, FROZEN_V20_VERIFIER.path);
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
    assert.equal(sha256(bytes), FROZEN_V20_VERIFIER.sha256);
    assert.equal(bytes.length, FROZEN_V20_VERIFIER.byte_length);
    assert.equal(afterRead.mtimeMs, FROZEN_V20_VERIFIER.mtime_ms);
    assert.equal(afterRead.mtime.toISOString(), FROZEN_V20_VERIFIER.mtime);
    await handle.close();
    handle = undefined;
    return import(
      `data:text/javascript;base64,${bytes.toString('base64')}`
    );
  } finally {
    if (handle !== undefined) await handle.close();
  }
}

function assertOpenTechnologyMatrix(validate, label) {
  for (const [field, machineField] of Object.entries(MACHINE_TEXT_FIELDS)) {
    for (const text of [
      ...REPORTED_TECHNOLOGY_CHOICES,
      ...ADVERSARIAL_TECHNOLOGY_CHOICES,
    ]) {
      const value = validRequirements();
      machineField.set(value, text);
      assert.notDeepEqual(
        architectureErrors(value, validate),
        [],
        `${label}:${field}: ${text}`,
      );
    }
    for (const text of NEGATIVE_TECHNOLOGY_BOUNDARIES) {
      const value = validRequirements();
      machineField.set(value, text);
      assert.deepEqual(
        architectureErrors(value, validate),
        [],
        `${label}:${field}: ${text}`,
      );
    }
    for (const text of PRODUCT_LANGUAGE_NEAR_MISSES) {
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
        `${label}:${field}: ${text}`,
      );
    }
  }
}

test('holdout technology names are absent from production classifier literals', async () => {
  const production = (
    await readFile(new URL('../../lib/requirements.mjs', import.meta.url), 'utf8')
  ).toLowerCase();
  for (const holdout of HOLDOUT_NAMES) {
    assert.equal(production.includes(holdout), false, holdout);
  }
});

test('current runtime fails closed on the historical v20 machine shape', () => {
  const errors = validateRequirements(validRequirements());
  assert.match(errors.join('\n'), /schema_version must be "3\.7"/);
  assert.match(errors.join('\n'), /subject|predicate|semantic_classification/);
});

test('true frozen v20 runtime executes the open technology matrix with an eight-module closure', async (t) => {
  const frozenInputs = await frozenV20Inputs();
  const verifier = await frozenV20Verifier();
  const runtime = await verifier.frozenRequirementsRuntime(
    packageRoot,
    20,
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
  assertOpenTechnologyMatrix(
    runtime.validator.validateRequirements,
    'frozen-v20',
  );
});

export { assertOpenTechnologyMatrix };
