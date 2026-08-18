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

import {
  CANONICAL_REDACTION_REASONS,
} from '../../lib/project-profile.mjs';
import { validateRequirements } from '../../lib/requirements.mjs';
import {
  assertOpenTechnologyMatrix,
} from './writing-ai-requirements-v20-open-technology.test.mjs';
import {
  assertInvocationContextMatrix,
} from './writing-ai-requirements-v21-invocation-context.test.mjs';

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
const FROZEN_V22_VERIFIER = {
  path: 'test-results/skills/snapshots/writing-ai-requirements-v22-replay-verifier.mjs',
  sha256: 'sha256:99ed7e35a991b6165fd13cb20c6a801dfdd3d5d4961be0ca044e3436bba91268',
  byte_length: 20787,
  mtime_ms: 1785232705958.3674,
  mtime: '2026-07-28T09:58:25.958Z',
};
const EXPECTED_REASONS = [
  'aws-access-key-id',
  'basic-auth',
  'bearer-token',
  'credential-assignment',
  'github-token',
  'jwt',
  'openai-api-key',
  'private-key',
  'slack-token',
  'uri-credentials',
];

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

function semanticErrors(value, validate = validateRequirements) {
  return validate(value).filter(
    (error) => /architecture|implementation|quality|measur/i.test(error),
  );
}

function assertCanonicalMarkerMatrix(
  validate,
  label,
  reasons = CANONICAL_REDACTION_REASONS,
) {
  assert.equal(Object.isFrozen(reasons), true);
  assert.deepEqual(reasons, EXPECTED_REASONS);

  for (const [field, setText] of Object.entries(ALL_FREE_TEXT_FIELDS)) {
    for (const reason of reasons) {
      const marker = `[REDACTED:${reason}]`;
      for (const text of [
        marker,
        `Observed ${marker} value`,
        `${marker}${marker}.`,
        `(${marker}),`,
      ]) {
        const value = validRequirements();
        setText(value, text);
        assert.deepEqual(
          validate(value),
          [],
          `${label}:neutral:${field}:${text}`,
        );
      }
    }
  }

  for (const [field, setText] of Object.entries(MACHINE_TEXT_FIELDS)) {
    for (const reason of reasons) {
      const marker = `[REDACTED:${reason}]`;
      const architecture = validRequirements();
      setText(architecture, `Use Redis ${marker}`);
      assert.match(
        validate(architecture).join('\n'),
        /architecture|implementation/i,
        `${label}:architecture:${field}:${reason}`,
      );

      const quality = validRequirements();
      setText(quality, `Cancellation must be reliable ${marker}`);
      assert.match(
        validate(quality).join('\n'),
        /quality|measur/i,
        `${label}:quality:${field}:${reason}`,
      );
    }
  }

  for (const text of [
    'Use Redis [REDACTED:unknown]',
    'Use Redis [REDACTED:openai-api-key',
    '[REDACTED:Use Redis]',
  ]) {
    const value = validRequirements();
    value.goals[0].text = text;
    assert.notDeepEqual(
      semanticErrors(value, validate),
      [],
      `${label}:noncanonical:${text}`,
    );
  }
}

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

async function frozenV22Inputs() {
  return Object.fromEntries(await Promise.all(
    Object.entries(SNAPSHOT_SUFFIXES).map(async ([key, suffix]) => {
      const relative = path.posix.join(
        'test-results',
        'skills',
        'snapshots',
        `writing-ai-requirements-v22-${suffix}`,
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

async function frozenV22Verifier() {
  const absolute = path.join(packageRoot, FROZEN_V22_VERIFIER.path);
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
    assert.equal(sha256(bytes), FROZEN_V22_VERIFIER.sha256);
    assert.equal(bytes.length, FROZEN_V22_VERIFIER.byte_length);
    assert.ok(
      Math.abs(afterRead.mtimeMs - FROZEN_V22_VERIFIER.mtime_ms) <= 0.001,
    );
    assert.equal(afterRead.mtime.toISOString(), FROZEN_V22_VERIFIER.mtime);
    await handle.close();
    handle = undefined;
    return import(
      `data:text/javascript;base64,${bytes.toString('base64')}`
    );
  } finally {
    if (handle !== undefined) await handle.close();
  }
}

test('current runtime fails closed on the historical v22 machine shape', () => {
  const errors = validateRequirements(validRequirements());
  assert.match(errors.join('\n'), /schema_version must be "3\.7"/);
  assert.match(errors.join('\n'), /subject|predicate|semantic_classification/);
});

test('true frozen v22 runtime preserves open technology, invocation context, and all canonical-marker boundaries', async (t) => {
  const frozenInputs = await frozenV22Inputs();
  const verifier = await frozenV22Verifier();
  const runtime = await verifier.frozenRequirementsRuntime(
    packageRoot,
    22,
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
    'frozen-v22-open-technology',
  );
  assertInvocationContextMatrix(
    runtime.validator.validateRequirements,
    'frozen-v22-invocation-context',
  );
  assertCanonicalMarkerMatrix(
    runtime.validator.validateRequirements,
    'frozen-v22-canonical-markers',
    runtime.projectProfile.CANONICAL_REDACTION_REASONS,
  );
});

export { assertCanonicalMarkerMatrix };
