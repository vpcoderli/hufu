import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const correctionPath =
  'test-results/skills/writing-ai-requirements-v22-role-voice-product-correction.json';
const expectedBoundPaths = [
  'test-results/skills/writing-ai-requirements-v22.json',
  'test-results/skills/invocations/writing-ai-requirements-v22-attempt-1-invocation.json',
  'test-results/skills/requests/writing-ai-requirements-v22-attempt-1-request.md',
  'test-results/skills/results/writing-ai-requirements-v22-attempt-1-result.json',
  'test-results/skills/raw/writing-ai-requirements-v22-attempt-1-green.md',
  'test-results/skills/scenarios/writing-ai-requirements-v22-attempt-1.md',
  'test-results/skills/snapshots/writing-ai-requirements-v22-SKILL.md',
  'test-results/skills/snapshots/writing-ai-requirements-v22-schema.json',
  'test-results/skills/snapshots/writing-ai-requirements-v22-validator.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v22-manifest.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v22-approval-transaction.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v22-graph.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v22-router.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v22-frontmatter.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v22-project-profile.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v22-artifact-graph.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v22-replay-verifier.mjs',
  'test-results/skills/writing-ai-requirements-v21-canonical-marker-correction.json',
];

function absolute(relative) {
  return path.join(packageRoot, relative);
}

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

test('v22 correction preserves every capture byte and supersedes only role-voice-product semantics', async () => {
  const correction = JSON.parse(
    await readFile(absolute(correctionPath), 'utf8'),
  );
  assert.equal(correction.subject_version, 22);
  assert.equal(correction.capture_status, 'valid');
  assert.equal(
    correction.replay_status,
    'role_voice_product_contract_superseded',
  );
  assert.equal(
    correction.status,
    'role_voice_product_contract_superseded',
  );
  assert.equal(
    correction.reason_code,
    'technology_role_voice_and_product_grammar_gap',
  );
  assert.equal(correction.reported_false_accepts.length, 8);
  assert.equal(correction.reported_false_accept_count, 56);
  assert.equal(correction.reported_false_rejects.length, 8);
  assert.equal(correction.reported_false_reject_count, 56);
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
  assert.equal(correction.successor_requirement.version, 23);
  assert.match(correction.history_policy, /v21 and v22.*remain immutable/i);
});
