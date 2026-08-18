import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const correctionPath =
  'test-results/skills/writing-ai-requirements-v18-semantic-security-correction.json';
const expectedBoundPaths = [
  'test-results/skills/writing-ai-requirements-v18.json',
  'test-results/skills/invocations/writing-ai-requirements-v18-attempt-1-invocation.json',
  'test-results/skills/requests/writing-ai-requirements-v18-attempt-1-request.md',
  'test-results/skills/results/writing-ai-requirements-v18-attempt-1-result.json',
  'test-results/skills/raw/writing-ai-requirements-v18-attempt-1-green.md',
  'test-results/skills/scenarios/writing-ai-requirements-v18-attempt-1.md',
  'test-results/skills/snapshots/writing-ai-requirements-v18-SKILL.md',
  'test-results/skills/snapshots/writing-ai-requirements-v18-schema.json',
  'test-results/skills/snapshots/writing-ai-requirements-v18-validator.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v18-manifest.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v18-approval-transaction.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v18-graph.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v18-router.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v18-frontmatter.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v18-project-profile.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v18-artifact-graph.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v18-replay-verifier.mjs',
  'test-results/skills/writing-ai-requirements-v17-semantic-contract-correction.json',
];

function absolute(relative) {
  return path.join(packageRoot, relative);
}

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

test('v18 correction preserves capture bytes and supersedes five semantic-security gaps', async () => {
  const correction = JSON.parse(
    await readFile(absolute(correctionPath), 'utf8'),
  );
  assert.equal(correction.subject_version, 18);
  assert.equal(correction.capture_status, 'valid');
  assert.equal(
    correction.replay_status,
    'semantic_security_contract_superseded',
  );
  assert.equal(correction.status, 'semantic_security_contract_superseded');
  assert.equal(
    correction.reason_code,
    'semantic_completeness_and_secret_safety_gaps',
  );
  assert.deepEqual(correction.defect_families, [
    'structural_technology_classification',
    'action_and_negation_leakage',
    'coordinated_quality_completeness',
    'stream_and_requirements_secret_safety',
    'conservative_negative_boundaries',
  ]);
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
  assert.equal(correction.successor_requirement.version, 19);
  assert.equal(correction.history_policy.includes('remain immutable'), true);
});
