import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));

async function skill(name) {
  return readFile(path.join(packageRoot, 'skills', name, 'SKILL.md'), 'utf8');
}

async function reference(name, file) {
  return readFile(
    path.join(packageRoot, 'skills', name, 'references', file),
    'utf8',
  );
}

test('execution skill is router-only and binds RED, writes, and Task transitions', async () => {
  const source = await skill('executing-ai-plan');
  assert.match(source, /next_skill: executing-ai-plan/);
  assert.match(source, /artifact-graph> task start/);
  assert.match(source, /artifact-graph> task implement/);
  assert.match(source, /exact RED observation/);
  assert.match(source, /authorized File\/Symbol writes/);
  assert.match(source, /Never.*task complete/is);
  const contract = await reference('executing-ai-plan', 'task-execution-contract.md');
  assert.match(contract, /ready -> in-progress -> implemented/);
  assert.match(contract, /mismatch operator/);
  assert.match(contract, /language-neutral runtime does not infer symbol boundaries/i);
  assert.match(contract, /materialization persists.*transitive.*execution authority/is);
  assert.match(contract, /transitive predecessor.*status alone is insufficient/is);
  assert.match(contract, /dependency-replay.*snapshot.*fresh execution.*rejects/is);
  assert.match(contract, /dependency-replay.*does not rerun RED/is);
  assert.match(contract, /rollback/);
});

test('review skill emits a closed report before completing reviewed Tasks', async () => {
  const source = await skill('reviewing-ai-delivery');
  assert.match(source, /next_skill: reviewing-ai-delivery/);
  assert.match(source, /Machine Delivery Report/);
  assert.match(source, /artifact-graph> register/);
  assert.match(source, /artifact-graph> task complete/);
  assert.match(source, /register.*before.*task complete/is);
  const contract = await reference('reviewing-ai-delivery', 'delivery-review-contract.md');
  assert.match(contract, /review_status.*accepted/);
  assert.match(contract, /blocking.*finding/is);
  assert.match(contract, /exact keys/i);
  assert.match(contract, /reviewed_sources/);
  assert.match(contract, /final.*workspace bytes/is);
  assert.match(contract, /supersed.*report.*transitive successor/is);
});

test('validation skill emits evidence and uses the public finalization transaction', async () => {
  const source = await skill('validating-ai-delivery');
  assert.match(source, /next_skill: validating-ai-delivery/);
  assert.match(source, /Machine Delivery Evidence/);
  assert.match(source, /artifact-graph> finalize-delivery/);
  assert.match(source, /artifact-graph> coverage/);
  assert.match(source, /action: complete/);
  const contract = await reference('validating-ai-delivery', 'delivery-validation-contract.md');
  assert.match(contract, /stdout_sha256/);
  assert.match(contract, /stderr_sha256/);
  assert.match(contract, /delivery_decision.*delivered/);
  assert.match(contract, /exact keys/i);
});
