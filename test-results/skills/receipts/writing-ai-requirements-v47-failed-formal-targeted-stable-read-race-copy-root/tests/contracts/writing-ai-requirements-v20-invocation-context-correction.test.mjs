import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const correctionPath =
  'test-results/skills/writing-ai-requirements-v20-invocation-context-correction.json';
const expectedBoundPaths = [
  'test-results/skills/writing-ai-requirements-v20.json',
  'test-results/skills/invocations/writing-ai-requirements-v20-attempt-1-invocation.json',
  'test-results/skills/requests/writing-ai-requirements-v20-attempt-1-request.md',
  'test-results/skills/results/writing-ai-requirements-v20-attempt-1-result.json',
  'test-results/skills/raw/writing-ai-requirements-v20-attempt-1-green.md',
  'test-results/skills/scenarios/writing-ai-requirements-v20-attempt-1.md',
  'test-results/skills/snapshots/writing-ai-requirements-v20-SKILL.md',
  'test-results/skills/snapshots/writing-ai-requirements-v20-schema.json',
  'test-results/skills/snapshots/writing-ai-requirements-v20-validator.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v20-manifest.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v20-approval-transaction.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v20-graph.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v20-router.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v20-frontmatter.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v20-project-profile.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v20-artifact-graph.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v20-replay-verifier.mjs',
  'test-results/skills/writing-ai-requirements-v19-open-technology-correction.json',
];

function absolute(relative) {
  return path.join(packageRoot, relative);
}

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

test('v20 correction preserves capture bytes and supersedes the finite-product invocation gap', async () => {
  const correction = JSON.parse(
    await readFile(absolute(correctionPath), 'utf8'),
  );
  assert.equal(correction.subject_version, 20);
  assert.equal(correction.capture_status, 'valid');
  assert.equal(
    correction.replay_status,
    'invocation_context_contract_superseded',
  );
  assert.equal(
    correction.status,
    'invocation_context_contract_superseded',
  );
  assert.equal(
    correction.reason_code,
    'finite_product_invocation_false_rejection',
  );
  assert.deepEqual(correction.defect_families, [
    'finite_product_subjects',
    'imperative_technology_targets',
    'target_role_cues',
  ]);
  assert.deepEqual(correction.reported_false_rejects, [
    'The test invokes the fixture',
    'The requester calls support',
    'The actor connects to an approved agent',
  ]);
  assert.equal(correction.reported_false_reject_count, 21);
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
  assert.equal(correction.successor_requirement.version, 21);
  assert.match(correction.history_policy, /remain immutable/i);
});
