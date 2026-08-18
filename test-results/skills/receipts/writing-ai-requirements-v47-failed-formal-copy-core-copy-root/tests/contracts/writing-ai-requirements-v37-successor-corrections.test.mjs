import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const corrections = [
  'test-results/skills/'
    + 'writing-ai-requirements-v37-v35-morphology-successor-correction.json',
  'test-results/skills/'
    + 'writing-ai-requirements-v37-v36-own-key-successor-correction.json',
];

function absolute(relative) {
  return path.join(packageRoot, relative);
}

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

async function assertIdentity(record) {
  const bytes = await readFile(absolute(record.path));
  assert.equal(sha256(bytes), record.sha256, record.path);
  assert.equal(bytes.length, record.byte_length, record.path);
}

test('v37 corrections preserve archived errors and bind fixed current assertions', async () => {
  for (const correctionPath of corrections) {
    const correction = JSON.parse(await readFile(
      absolute(correctionPath),
    ));
    assert.equal(correction.evidence_version, 37);
    assert.ok([35, 36].includes(correction.subject_version));
    assert.equal(correction.original_current_contract.sha256,
      correction.immutable_archive_contract.sha256);
    assert.equal(correction.original_current_contract.byte_length,
      correction.immutable_archive_contract.byte_length);
    await assertIdentity(correction.immutable_archive_contract);
    await assertIdentity(correction.successor_current_contract);
    assert.notEqual(
      correction.successor_current_contract.sha256,
      correction.original_current_contract.sha256,
    );
  }
  const [v35, v36] = await Promise.all(
    corrections.map(async (correctionPath) => JSON.parse(
      await readFile(absolute(correctionPath)),
    )),
  );
  assert.equal(
    v35.successor_current_contract.fixed_message,
    'Policy structure error: verb_form_overrides keys '
      + 'must exactly match reviewed keys',
  );
  assert.equal(v35.historical_v35_bytes_modified, 0);
  assert.equal(v36.successor_current_contract.fixed_structural_messages, 6);
  assert.equal(
    v36.successor_current_contract.getter_zero_behavior_preserved,
    true,
  );
  assert.equal(v36.historical_v36_archive_bytes_modified, 0);
});
