import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  readFile,
  stat,
} from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import Ajv2020 from 'ajv/dist/2020.js';
import {
  frozenRequirementsRuntime,
} from '../helpers/frozen-requirements-runtime.mjs';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const paths = {
  correction:
    'test-results/skills/writing-ai-requirements-v3-artifact-index-correction.json',
  evidence: 'test-results/skills/writing-ai-requirements-v3.json',
  invocation:
    'test-results/skills/invocations/writing-ai-requirements-v3-invocation.json',
  request:
    'test-results/skills/requests/writing-ai-requirements-v3-request.md',
  result:
    'test-results/skills/results/writing-ai-requirements-v3-result.json',
  raw: 'test-results/skills/raw/writing-ai-requirements-v3-green.md',
  scenario: 'tests/scenarios/writing-ai-requirements.md',
  skill: 'test-results/skills/snapshots/writing-ai-requirements-v3-SKILL.md',
  schema: 'test-results/skills/snapshots/writing-ai-requirements-v3-schema.json',
  validator:
    'test-results/skills/snapshots/writing-ai-requirements-v3-validator.mjs',
};

function absolute(relative) {
  return path.join(packageRoot, relative);
}

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function artifactsFrom(response) {
  return [
    ...response.matchAll(
      /(?:^|\n)BEGIN_ARTIFACT\n([\s\S]*?)\nEND_ARTIFACT(?:\n|$)/g,
    ),
  ].map((match) => match[1]);
}

test('v3 capture proves a pre-frozen none-fork invocation and exact child final', async () => {
  const evidenceBytes = await readFile(absolute(paths.evidence));
  const evidence = JSON.parse(evidenceBytes);
  const invocationBytes = await readFile(absolute(paths.invocation));
  const invocation = JSON.parse(invocationBytes);
  const resultBytes = await readFile(absolute(paths.result));
  const result = JSON.parse(resultBytes);
  const rawBytes = await readFile(absolute(paths.raw));

  assert.equal(invocation.fork_turns, 'none');
  assert.equal(result.fork_turns, 'none');
  assert.equal(result.child_status, 'completed');
  assert.equal(result.run_id, invocation.run_id);
  assert.equal(result.invocation.sha256, sha256(invocationBytes));
  assert.equal(result.raw.sha256, sha256(rawBytes));
  assert.equal(result.child_final.sha256, sha256(rawBytes));
  assert.equal(result.child_final.byte_length, rawBytes.length);
  assert.equal(result.raw.byte_length, rawBytes.length);
  assert.equal(evidence.status, 'green');
  assert.equal(evidence.capture_status, 'valid');
  assert.equal(evidence.result.sha256, sha256(resultBytes));
  assert.equal(evidence.raw.sha256, sha256(rawBytes));
  assert.equal(evidence.child_tool_final_payload, sha256(rawBytes));

  const frozen = {
    request: invocation.request,
    ...invocation.frozen_inputs,
  };
  for (const [name, record] of Object.entries(frozen)) {
    const bytes = await readFile(absolute(record.path));
    assert.equal(record.sha256, sha256(bytes), name);
    assert.equal(record.byte_length, bytes.length, name);
  }

  const started = Date.parse(result.recorded_started_at);
  const completed = Date.parse(result.captured_completed_at);
  assert.equal(result.recorded_started_at, invocation.recorded_started_at);
  assert.ok(Number.isFinite(started));
  assert.ok(Number.isFinite(completed));
  for (const record of Object.values(frozen)) {
    assert.ok((await stat(absolute(record.path))).mtimeMs <= started);
  }
  assert.ok((await stat(absolute(paths.invocation))).mtimeMs <= started);
  assert.ok(started < completed);
  assert.ok(completed <= (await stat(absolute(paths.raw))).mtimeMs);
  assert.ok(completed <= (await stat(absolute(paths.result))).mtimeMs);
});

test('v3 preserves its invalid artifact index and lacks trusted execution authority', async () => {
  const correction = JSON.parse(await readFile(absolute(paths.correction)));
  const evidence = JSON.parse(await readFile(absolute(paths.evidence)));
  const raw = await readFile(absolute(paths.raw), 'utf8');
  const invocation = JSON.parse(
    await readFile(absolute(paths.invocation), 'utf8'),
  );
  await assert.rejects(
    frozenRequirementsRuntime(
      packageRoot,
      3,
      invocation.frozen_inputs,
    ),
    /Frozen runtime execution failed closed/,
  );
  assert.equal(correction.status, 'invalid_artifact_index');
  assert.equal(
    correction.evidence.sha256,
    sha256(await readFile(absolute(paths.evidence))),
  );
  assert.equal(correction.raw.sha256, sha256(Buffer.from(raw)));
  assert.equal(correction.declared_artifact_count, evidence.artifact_count);
  assert.equal(correction.observed_artifact_count, 5);
  assert.deepEqual(correction.declared_artifact_ids, evidence.artifact_ids);
  assert.deepEqual(
    correction.observed_artifact_ids,
    [
      'REQ-ORD-001',
      'REQ-ORD-002',
      'REQ-ORD-003',
      'REQ-ORD-004',
      'REQ-ORD-005',
    ],
  );
});
