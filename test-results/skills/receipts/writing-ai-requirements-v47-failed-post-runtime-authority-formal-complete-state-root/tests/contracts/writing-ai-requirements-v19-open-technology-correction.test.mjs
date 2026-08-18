import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const correctionPath =
  'test-results/skills/writing-ai-requirements-v19-open-technology-correction.json';
const expectedBoundPaths = [
  'test-results/skills/writing-ai-requirements-v19.json',
  'test-results/skills/invocations/writing-ai-requirements-v19-attempt-1-invocation.json',
  'test-results/skills/requests/writing-ai-requirements-v19-attempt-1-request.md',
  'test-results/skills/results/writing-ai-requirements-v19-attempt-1-result.json',
  'test-results/skills/raw/writing-ai-requirements-v19-attempt-1-green.md',
  'test-results/skills/scenarios/writing-ai-requirements-v19-attempt-1.md',
  'test-results/skills/snapshots/writing-ai-requirements-v19-SKILL.md',
  'test-results/skills/snapshots/writing-ai-requirements-v19-schema.json',
  'test-results/skills/snapshots/writing-ai-requirements-v19-validator.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v19-manifest.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v19-approval-transaction.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v19-graph.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v19-router.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v19-frontmatter.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v19-project-profile.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v19-artifact-graph.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v19-replay-verifier.mjs',
  'test-results/skills/writing-ai-requirements-v18-semantic-security-correction.json',
];

function absolute(relative) {
  return path.join(packageRoot, relative);
}

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

test('v19 correction preserves capture bytes and supersedes the open-technology escape', async () => {
  const correction = JSON.parse(
    await readFile(absolute(correctionPath), 'utf8'),
  );
  assert.equal(correction.subject_version, 19);
  assert.equal(correction.capture_status, 'valid');
  assert.equal(
    correction.replay_status,
    'open_technology_contract_superseded',
  );
  assert.equal(correction.status, 'open_technology_contract_superseded');
  assert.equal(
    correction.reason_code,
    'closed_technology_vocabulary_escape',
  );
  assert.deepEqual(correction.defect_families, [
    'unknown_selection_targets',
    'action_voice_and_role_targets',
    'product_behavior_boundaries',
  ]);
  assert.deepEqual(
    correction.reported_false_accepts,
    [
      'Use Redpanda',
      'Use Firestore',
      'Use Elasticsearch',
      'Use Snowflake',
      'Use Terraform',
      'Use Docker',
    ],
  );
  assert.equal(correction.reported_false_accept_count, 84);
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
  assert.equal(correction.successor_requirement.version, 20);
  assert.match(correction.history_policy, /remain immutable/i);
});
