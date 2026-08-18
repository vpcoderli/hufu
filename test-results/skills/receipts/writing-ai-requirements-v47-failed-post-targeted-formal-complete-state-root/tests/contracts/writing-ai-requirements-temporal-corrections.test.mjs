import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const oldCorrectionPath =
  'test-results/skills/writing-ai-requirements-v15-replay-contract-correction.json';
const successorCorrectionPath =
  'test-results/skills/writing-ai-requirements-v15-replay-contract-correction-v2.json';
const v16CorrectionPath =
  'test-results/skills/writing-ai-requirements-v16-temporal-contract-correction.json';
const v16InvocationPath =
  'test-results/skills/invocations/writing-ai-requirements-v16-attempt-1-invocation.json';

const expectedV16Originals = [
  'test-results/skills/writing-ai-requirements-v16.json',
  v16InvocationPath,
  'test-results/skills/requests/writing-ai-requirements-v16-attempt-1-request.md',
  'test-results/skills/results/writing-ai-requirements-v16-attempt-1-result.json',
  'test-results/skills/raw/writing-ai-requirements-v16-attempt-1-green.md',
  'test-results/skills/snapshots/writing-ai-requirements-v16-SKILL.md',
  'test-results/skills/snapshots/writing-ai-requirements-v16-schema.json',
  'test-results/skills/snapshots/writing-ai-requirements-v16-validator.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v16-manifest.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v16-approval-transaction.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v16-graph.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v16-router.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v16-frontmatter.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v16-project-profile.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v16-artifact-graph.mjs',
  'test-results/skills/snapshots/writing-ai-requirements-v16-replay-verifier.mjs',
];

function absolute(relative) {
  return path.join(packageRoot, relative);
}

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

async function readJson(relative) {
  return JSON.parse(await readFile(absolute(relative), 'utf8'));
}

async function assertRecord(record) {
  const bytes = await readFile(absolute(record.path));
  assert.equal(record.sha256, sha256(bytes), record.path);
  assert.equal(record.byte_length, bytes.length, record.path);
}

test('the old v15 correction contains future-dated metadata relative to the v16 start', async () => {
  const [oldCorrection, v16Invocation] = await Promise.all([
    readJson(oldCorrectionPath),
    readJson(v16InvocationPath),
  ]);
  assert.equal(oldCorrection.recorded_at, '2026-07-28T06:00:00.000Z');
  assert.equal(
    v16Invocation.recorded_started_at,
    '2026-07-28T03:30:00.000Z',
  );
  assert.ok(
    Date.parse(oldCorrection.recorded_at) >
      Date.parse(v16Invocation.recorded_started_at),
  );
});

test('v15 correction-v2 supersedes the invalid metadata and binds every immutable v15 byte', async () => {
  const [oldCorrection, successor, oldStat, successorStat] = await Promise.all([
    readJson(oldCorrectionPath),
    readJson(successorCorrectionPath),
    stat(absolute(oldCorrectionPath)),
    stat(absolute(successorCorrectionPath)),
  ]);

  assert.equal(successor.subject_version, 15);
  assert.equal(successor.capture_status, 'valid');
  assert.equal(successor.replay_status, 'replay_contract_superseded');
  assert.equal(successor.metadata_status, 'metadata_invalid');
  assert.equal(successor.status, 'metadata_invalid_superseded');
  assert.equal(successor.supersedes.path, oldCorrectionPath);
  await assertRecord(successor.supersedes);
  assert.equal(
    successor.invalid_metadata.recorded_at,
    oldCorrection.recorded_at,
  );
  assert.equal(
    successor.invalid_metadata.successor_recorded_started_at,
    '2026-07-28T03:30:00.000Z',
  );
  assert.equal(
    successor.invalid_metadata.relation,
    'recorded_at_after_successor_start',
  );
  assert.equal(successor.replacement_replay_contract.version, 17);
  assert.equal(successor.replacement_replay_contract.status, 'required');
  assert.deepEqual(
    successor.bound_files.map(({ path: recordPath }) => recordPath),
    oldCorrection.bound_files.map(({ path: recordPath }) => recordPath),
  );
  for (const record of successor.bound_files) {
    await assertRecord(record);
  }

  const recordedAt = Date.parse(successor.recorded_at);
  assert.ok(Number.isFinite(recordedAt));
  assert.ok(oldStat.mtimeMs <= recordedAt);
  assert.ok(recordedAt <= successorStat.mtimeMs);
});

test('v16 temporal correction preserves capture validity while invalidating its temporal contract', async () => {
  const [correction, successorStat, correctionStat] = await Promise.all([
    readJson(v16CorrectionPath),
    stat(absolute(successorCorrectionPath)),
    stat(absolute(v16CorrectionPath)),
  ]);

  assert.equal(correction.subject_version, 16);
  assert.equal(correction.capture_status, 'valid');
  assert.equal(correction.replay_status, 'temporal_contract_invalid');
  assert.equal(correction.status, 'temporal_contract_invalid');
  assert.equal(correction.reason_code, 'future_dated_prestart_correction');
  assert.equal(correction.successor_correction.path, successorCorrectionPath);
  await assertRecord(correction.successor_correction);
  assert.deepEqual(
    correction.bound_files.map(({ path: recordPath }) => recordPath),
    expectedV16Originals,
  );
  for (const record of correction.bound_files) {
    await assertRecord(record);
  }

  const recordedAt = Date.parse(correction.recorded_at);
  assert.ok(Number.isFinite(recordedAt));
  assert.ok(successorStat.mtimeMs <= recordedAt);
  assert.ok(recordedAt <= correctionStat.mtimeMs);
});
