import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { access, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const recordPath =
  'test-results/skills/writing-ai-requirements-v21-attempt-1-failed-controller-record.json';

function absolute(relative) {
  return path.join(packageRoot, relative);
}

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

test('v21 preserves its sole fresh evaluator as an exact blocked final without fabricated green files', async () => {
  const record = JSON.parse(
    await readFile(absolute(recordPath), 'utf8'),
  );
  const invocationBytes = await readFile(
    absolute(record.invocation.path),
  );
  const invocation = JSON.parse(invocationBytes);
  assert.equal(record.evidence_version, 21);
  assert.equal(record.attempt, 1);
  assert.equal(record.status, 'blocked_semantic_contract');
  assert.equal(record.child_status, 'completed');
  assert.equal(record.task_name, invocation.task_name);
  assert.equal(record.fork_turns, 'none');
  assert.equal(invocation.fork_turns, 'none');
  assert.equal(record.run_id, invocation.run_id);
  assert.equal(record.invocation.sha256, sha256(invocationBytes));
  assert.equal(record.invocation.byte_length, invocationBytes.length);
  assert.equal(
    record.child_final.payload,
    'Green replay blocked. The frozen validator rejects the idempotent marker '
      + '`[REDACTED:openai-api-key]` in `goals.text` as an architecture '
      + 'choice, violating the mandatory marker-acceptance boundary. No '
      + 'artifacts or evidence files were created or modified.',
  );
  const payloadBytes = Buffer.from(record.child_final.payload);
  assert.equal(record.child_final.byte_length, payloadBytes.length);
  assert.equal(
    record.child_final.payload_sha256,
    sha256(payloadBytes),
  );
  assert.ok(
    Date.parse(record.recorded_started_at)
      < Date.parse(record.child_final_observed_at),
  );
  assert.equal(record.evaluator_reported_files_created_or_modified, false);
  for (const output of Object.values(record.evaluator_output_files)) {
    assert.equal(output.exists, false, output.path);
    await assert.rejects(
      access(absolute(output.path)),
      (error) => error.code === 'ENOENT',
      output.path,
    );
  }
  assert.match(record.history_policy, /never.*relabeled|not.*green/i);
  assert.ok(
    (await stat(absolute(recordPath))).mtimeMs
      >= Date.parse(record.child_final_observed_at),
  );
});
