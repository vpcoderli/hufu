import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const correctionPath =
  'test-results/skills/writing-ai-requirements-v15-replay-contract-correction.json';

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function absolute(relative) {
  return path.join(packageRoot, relative);
}

test('v15 correction supersedes replay while preserving and binding its valid capture', async () => {
  const correction = JSON.parse(
    await readFile(absolute(correctionPath), 'utf8'),
  );
  assert.equal(correction.subject_version, 15);
  assert.equal(correction.capture_status, 'valid');
  assert.equal(correction.status, 'replay_contract_superseded');
  assert.equal(correction.replay_status, 'replay_contract_superseded');
  assert.deepEqual(
    correction.defects.map(({ defect_id }) => defect_id),
    [
      'verifier_import_toctou',
      'obsolete_historical_policy',
      'ineffective_mutable_helper_decoy',
    ],
  );
  assert.equal(correction.bound_files.length, 16);
  for (const record of correction.bound_files) {
    const bytes = await readFile(absolute(record.path));
    assert.equal(record.sha256, sha256(bytes), record.path);
    assert.equal(record.byte_length, bytes.length, record.path);
  }

  const verifierRecord = correction.historical_replay_verifier;
  const verifierBytes = await readFile(absolute(verifierRecord.path));
  assert.equal(verifierRecord.sha256, sha256(verifierBytes));
  assert.equal(verifierRecord.byte_length, verifierBytes.length);
  const verifier = await import(
    `data:text/javascript;base64,${verifierBytes.toString('base64')}`
  );
  assert.notEqual(verifier.frozenRequirementsExecutionPolicy(14), undefined);
  assert.notEqual(verifier.frozenRequirementsExecutionPolicy(15), undefined);

  const currentHelper = await readFile(absolute(
    'tests/helpers/frozen-requirements-runtime.mjs',
  ));
  assert.notEqual(sha256(currentHelper), verifierRecord.sha256);
  for (let version = 2; version <= 15; version += 1) {
    assert.equal(
      correction.current_helper_policy[version],
      'rejected',
      `v${version}`,
    );
  }
});
