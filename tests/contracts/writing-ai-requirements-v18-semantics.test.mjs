import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  readFile,
  rm,
  stat,
} from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { validateRequirements } from '../../lib/requirements.mjs';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const baseResponsePath =
  'test-results/skills/raw/writing-ai-requirements-v17-attempt-1-green.md';
const snapshotSuffixes = {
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
const fields = {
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
    value.requirements[0].constraints[0].statement = text;
  },
};

const accepted = [
  'Do not use Kafka for cancellation processing',
  'Publish a cancellation result without using Kafka',
  'Persist the outcome without using DynamoDB',
  'Rather than use Redis, preserve observable behavior',
  'The system shall not use Kafka',
  'The system will not use Kafka',
  'The system should not use Kafka',
  'The database policy is outside this requirement',
  'The queue wait time is observable',
  'The API documentation is a source reference',
  'The file label is supplied by the user',
  'The algorithm name is not specified',
  'The requester selects a file to upload as cancellation evidence',
  'The user creates a file attachment',
  'Kafka is not used for cancellation',
  'Using Kafka is not required for cancellation',
  'No database is used for cancellation',
  'Not using Kafka preserves observable behavior',
  'The requester selects two files for upload',
  'The requester reads a file attachment',
  'The request carries a queue position',
  'Kafka shall not be used',
  'Kafka will not be used',
  'Kafka should not be used',
  'Using Kafka should not be required',
  'Kafka cannot be used',
  'Use of Kafka is prohibited',
  'Do not use Kafka and Redis for cancellation processing',
  'Do not use Kafka and do not persist cancellation state in DynamoDB',
  'Never persist cancellation state in DynamoDB',
  'Without selecting two-phase commit, preserve observable outcomes',
  'Kafka cannot be used and PostgreSQL cannot store cancellation state',
  'PostgreSQL cannot store cancellation state and Kafka cannot be used',
  'Do not use Redis and Kafka',
  'Do not use Kafka and Redis',
  'Do not use Redis and Kafka and PostgreSQL',
  'Kafka cannot be used and PostgreSQL cannot store cancellation state and Redis cannot be used',
];

const rejected = [
  'POST /orders/123/cancel at the cancellation endpoint',
  'Publish cancellation events to Kafka',
  'Persist cancellation state in DynamoDB',
  'Implement the behavior in src/orders/cancel.ts',
  'Use a two-phase commit algorithm',
  'Add a CancellationCoordinator component',
  'pUbLiSh the result TO kAfKa',
  'Use Kafka for cancellation processing',
  'Do not choose Redis but use Kafka for cancellation',
  'Never use Kafka for legacy events but publish cancellation events to Kafka',
  'Do not persist audit data in PostgreSQL and persist cancellation state in DynamoDB',
  'Kafka shall carry cancellation events',
  'Use the existing PostgreSQL database',
  'Implement a CancellationCoordinator service',
  'Expose POST requests at /orders/{id}/cancel',
  'Do not use Redis then use Kafka for cancellation',
  'Use a database for cancellation state',
  'Choose a queue for cancellation events',
  'Use an API for cancellation',
  'Use an algorithm for cancellation eligibility',
  'Store cancellation state in a file',
  'Never use Kafka and stores cancellation state in DynamoDB',
  'Route cancellation events through a queue',
  'Write cancellation state to a file',
  'Read cancellation state from a database',
  'Call an API to refund payment',
  'Execute the QuickSort algorithm for eligibility',
  'A queue carries cancellation events',
  'Cancellation events flow through Kafka',
  'PostgreSQL stores cancellation state',
  'DynamoDB will store cancellation state',
  'Publish results without using Redis but send cancellation events to Kafka',
  'The API handles cancellation requests',
  'The algorithm evaluates cancellation eligibility',
  'Cancellation state lives in PostgreSQL',
  'The CancellationCoordinator service handles cancellation requests',
  'Kafka buffers cancellation events',
  'A database holds cancellation state',
  'Do not use Redis and the system routes cancellation events through Kafka',
  'Do not use Redis and cancellation events flow through Kafka',
  'Do not use Redis and later use Kafka',
  'Enqueue cancellation events in Kafka',
  'Query PostgreSQL for cancellation state',
  'The CancellationCoordinator service processes cancellation requests',
  'Cancellation state is backed by PostgreSQL',
  'Emit cancellation events to Kafka',
  'Retrieve cancellation state from a database',
  'Put cancellation records in DynamoDB',
  'Communicate via Kafka',
  'Dispatch cancellation jobs to SQS',
  'Connect to PostgreSQL',
  'Send the queue position through Kafka',
  'The request carries a queue position but dispatches cancellation jobs to SQS',
  'Kafka cannot be used but PostgreSQL stores cancellation state',
  'Use of Kafka is prohibited and cancellation events flow through SQS',
  'Do not choose queues; use Kafka for cancellation processing',
  'Without selecting a queue, publish cancellation events to Kafka',
  'Never use Kafka; persist cancellation state in DynamoDB',
  'Do not use Kafka yet persist cancellation state in DynamoDB',
  'Do not use Kafka whereas use Redis for cancellation processing',
  'Do not use Kafka although create a database for cancellation state',
  'Do not use Kafka and persist cancellation state in DynamoDB',
  'Use Redis and Kafka',
  'Use Kafka and Redis',
  'Use Redis and Kafka and PostgreSQL',
  'Use PostgreSQL and Kafka and Redis',
  'Do not use Redis and route through Kafka',
  'Do not use Redis and Kafka and route through SQS',
  'Do not use Redis and PostgreSQL stores cancellation state',
];

async function baseRequirements() {
  const response = await readFile(path.join(packageRoot, baseResponsePath), 'utf8');
  const match = response.match(
    /## Machine Requirements\s+```json\s+([\s\S]*?)\s+```/,
  );
  assert.notEqual(match, null);
  const value = JSON.parse(match[1]);
  value.terminology = [{
    term: 'cancellation request',
    definition: 'A cancellation request is an observable product action.',
    source_state: 'approved',
    source_refs: ['scenario:user-request'],
  }];
  value.assumptions = [{
    assumption_id: 'ASM-ORD-001',
    statement: 'The cancellation actor remains unresolved.',
    impact: 'Authorization cannot be approved.',
    source_state: 'unknown',
    source_refs: ['scenario:unresolved-product-decision'],
    blocking: true,
  }];
  return value;
}

function architectureErrors(validate, value) {
  return validate(value).filter(
    (error) => /architecture|implementation/i.test(error),
  );
}

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

async function frozenInputs() {
  return Object.fromEntries(await Promise.all(
    Object.entries(snapshotSuffixes).map(async ([key, suffix]) => {
      const relative = path.posix.join(
        'test-results',
        'skills',
        'snapshots',
        `writing-ai-requirements-v18-${suffix}`,
      );
      const absolute = path.join(packageRoot, relative);
      const bytes = await readFile(absolute);
      const metadata = await stat(absolute);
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

async function frozenV18Verifier() {
  const invocation = JSON.parse(await readFile(path.join(
    packageRoot,
    'test-results/skills/invocations/writing-ai-requirements-v18-attempt-1-invocation.json',
  ), 'utf8'));
  const verifierBytes = await readFile(path.join(
    packageRoot,
    invocation.replay_verifier.path,
  ));
  assert.equal(
    sha256(verifierBytes),
    invocation.replay_verifier.sha256,
  );
  assert.equal(
    verifierBytes.length,
    invocation.replay_verifier.byte_length,
  );
  return import(
    `data:text/javascript;base64,${verifierBytes.toString('base64')}`
  );
}

async function assertSemanticMatrix(validate, label) {
  const base = await baseRequirements();
  for (const [field, setText] of Object.entries(fields)) {
    for (const text of accepted) {
      const value = structuredClone(base);
      setText(value, text);
      assert.deepEqual(
        architectureErrors(validate, value),
        [],
        `${label}:${field}: ${text}`,
      );
    }
    for (const text of rejected) {
      const value = structuredClone(base);
      setText(value, text);
      assert.notDeepEqual(
        architectureErrors(validate, value),
        [],
        `${label}:${field}: ${text}`,
      );
    }
  }
}

test('current runtime fails closed on the historical v18 machine shape', async () => {
  const errors = validateRequirements(await baseRequirements());
  assert.match(errors.join('\n'), /schema_version must be "3\.7"/);
  assert.match(errors.join('\n'), /subject|predicate|semantic_classification/);
});

test('frozen v18 semantics preserve the exact conditional-and matrix across all seven fields', async (t) => {
  const verifier = await frozenV18Verifier();
  const runtime = await verifier.frozenRequirementsRuntime(
    packageRoot,
    18,
    await frozenInputs(),
  );
  t.after(() => rm(runtime.root, { recursive: true, force: true }));
  await assertSemanticMatrix(runtime.validator.validateRequirements, 'frozen');
});
