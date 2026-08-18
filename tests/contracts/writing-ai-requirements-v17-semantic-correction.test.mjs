import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const correctionPath =
  'test-results/skills/writing-ai-requirements-v17-semantic-contract-correction.json';
const expectedBoundPaths = [
  'test-results/skills/writing-ai-requirements-v17.json',
  'test-results/skills/invocations/writing-ai-requirements-v17-attempt-1-invocation.json',
  'test-results/skills/requests/writing-ai-requirements-v17-attempt-1-request.md',
  'test-results/skills/results/writing-ai-requirements-v17-attempt-1-result.json',
  'test-results/skills/raw/writing-ai-requirements-v17-attempt-1-green.md',
  'test-results/skills/scenarios/writing-ai-requirements-v17-attempt-1.md',
  'test-results/skills/snapshots/writing-ai-requirements-v17-SKILL.md',
  'test-results/skills/snapshots/writing-ai-requirements-v17-schema.json',
  'test-results/skills/snapshots/writing-ai-requirements-v17-validator.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v17-manifest.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v17-approval-transaction.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v17-graph.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v17-router.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v17-frontmatter.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v17-project-profile.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v17-artifact-graph.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v17-replay-verifier.mjs',
  'test-results/skills/writing-ai-requirements-v15-replay-contract-correction-v2.json',
  'test-results/skills/writing-ai-requirements-v16-temporal-contract-correction.json',
];

function absolute(relative) {
  return path.join(packageRoot, relative);
}

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

test('v17 semantic correction preserves capture bytes and supersedes cross-and action pairing', async () => {
  const correction = JSON.parse(
    await readFile(absolute(correctionPath), 'utf8'),
  );
  assert.equal(correction.subject_version, 17);
  assert.equal(correction.capture_status, 'valid');
  assert.equal(correction.replay_status, 'semantic_contract_superseded');
  assert.equal(correction.status, 'semantic_contract_superseded');
  assert.equal(correction.reason_code, 'cross_and_action_pairing');
  assert.equal(
    correction.reviewed_counterexample.text,
    'Kafka cannot be used and PostgreSQL cannot store cancellation state',
  );
  assert.equal(correction.reviewed_counterexample.v17_outcome, 'rejected');
  assert.equal(correction.reviewed_counterexample.required_outcome, 'accepted');
  assert.deepEqual(
    correction.bound_files.map(({ path: recordPath }) => recordPath),
    expectedBoundPaths,
  );

  let latestBoundMtime = 0;
  for (const record of correction.bound_files) {
    const [bytes, metadata] = await Promise.all([
      readFile(absolute(record.path)),
      stat(absolute(record.path)),
    ]);
    assert.equal(record.sha256, sha256(bytes), record.path);
    assert.equal(record.byte_length, bytes.length, record.path);
    latestBoundMtime = Math.max(latestBoundMtime, metadata.mtimeMs);
  }

  const correctionMtime = (await stat(absolute(correctionPath))).mtimeMs;
  const recordedAt = Date.parse(correction.recorded_at);
  assert.ok(Number.isFinite(recordedAt));
  assert.ok(latestBoundMtime <= recordedAt);
  assert.ok(recordedAt <= correctionMtime);
  assert.equal(correction.successor_requirement.version, 18);
});
