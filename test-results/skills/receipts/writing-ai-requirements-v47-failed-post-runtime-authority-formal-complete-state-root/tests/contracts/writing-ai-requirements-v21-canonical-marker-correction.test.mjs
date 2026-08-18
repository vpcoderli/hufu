import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { access, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const correctionPath =
  'test-results/skills/writing-ai-requirements-v21-canonical-marker-correction.json';
const expectedBoundPaths = [
  'test-results/skills/invocations/writing-ai-requirements-v21-attempt-1-invocation.json',
  'test-results/skills/requests/writing-ai-requirements-v21-attempt-1-request.md',
  'test-results/skills/scenarios/writing-ai-requirements-v21-attempt-1.md',
  'test-results/skills/snapshots/writing-ai-requirements-v21-SKILL.md',
  'test-results/skills/snapshots/writing-ai-requirements-v21-schema.json',
  'test-results/skills/snapshots/writing-ai-requirements-v21-validator.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v21-manifest.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v21-approval-transaction.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v21-graph.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v21-router.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v21-frontmatter.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v21-project-profile.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v21-artifact-graph.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v21-replay-verifier.mjs',
  'test-results/skills/writing-ai-requirements-v21-attempt-1-failed-controller-record.json',
  'test-results/skills/writing-ai-requirements-v20-invocation-context-correction.json',
];

function absolute(relative) {
  return path.join(packageRoot, relative);
}

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

test('v21 correction binds its blocked attempt and forbids fabricated green outputs', async () => {
  const correction = JSON.parse(
    await readFile(absolute(correctionPath), 'utf8'),
  );
  assert.equal(correction.subject_version, 21);
  assert.equal(correction.attempt_status, 'blocked_semantic_contract');
  assert.equal(correction.capture_status, 'not_created');
  assert.equal(
    correction.status,
    'canonical_marker_contract_superseded',
  );
  assert.equal(
    correction.replay_status,
    'canonical_marker_contract_superseded',
  );
  assert.equal(
    correction.reason_code,
    'canonical_redaction_marker_semantic_collision',
  );
  assert.equal(correction.corrected_semantics.canonical_reasons.length, 10);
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
  for (const absent of correction.absent_green_outputs) {
    await assert.rejects(
      access(absolute(absent)),
      (error) => error.code === 'ENOENT',
      absent,
    );
  }

  const correctionMtime = (await stat(absolute(correctionPath))).mtimeMs;
  const recordedAt = Date.parse(correction.recorded_at);
  assert.ok(Number.isFinite(recordedAt));
  assert.ok(latestBoundMtime <= recordedAt);
  assert.ok(recordedAt <= correctionMtime);
  assert.equal(correction.successor_requirement.version, 22);
  assert.match(correction.history_policy, /No green.*fabricated/i);
});
