import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const correctionPath =
  'test-results/skills/'
  + 'writing-ai-requirements-v36-v35-red-archive-successor-correction.json';

function absolute(relative) {
  return path.join(packageRoot, relative);
}

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

async function assertIdentity(record, name) {
  const bytes = await readFile(absolute(record.path));
  assert.equal(sha256(bytes), record.sha256, name);
  assert.equal(bytes.length, record.byte_length, name);
}

test('v36 correction binds immutable v35 evidence to its archive replay', async () => {
  const correction = JSON.parse(await readFile(absolute(correctionPath)));
  assert.equal(correction.evidence_version, 36);
  assert.equal(correction.subject_version, 35);
  assert.equal(
    correction.status,
    'historical_capture_valid_archive_replay_closure_appended',
  );
  assert.equal(
    correction.v35_raw_result_aggregate_snapshots_modified,
    0,
  );
  for (const [name, record] of Object.entries(correction.immutable_v35)) {
    await assertIdentity(record, `immutable_v35.${name}`);
  }
  await assertIdentity(
    correction.successor_replay.manifest,
    'successor_replay.manifest',
  );
  await assertIdentity(
    correction.successor_replay.passing_contract,
    'successor_replay.passing_contract',
  );
  assert.equal(correction.successor_replay.manifest.closure_files, 21);
  assert.deepEqual(correction.successor_replay.replay, {
    tests: 8,
    pass: 5,
    fail: 3,
    skipped: 0,
    todo: 0,
    module_resolution_failures: 0,
    current_production_inputs: 0,
  });
});
