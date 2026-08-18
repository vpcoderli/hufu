import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));

const paths = {
  correction:
    'test-results/skills/writing-ai-requirements-v14-replay-verifier-correction.json',
  evidence: 'test-results/skills/writing-ai-requirements-v14.json',
  invocation:
    'test-results/skills/invocations/writing-ai-requirements-v14-attempt-1-invocation.json',
  request:
    'test-results/skills/requests/writing-ai-requirements-v14-attempt-1-request.md',
  result:
    'test-results/skills/results/writing-ai-requirements-v14-attempt-1-result.json',
  raw: 'test-results/skills/raw/writing-ai-requirements-v14-attempt-1-green.md',
};

const immutableV14Files = [
  {
    path: paths.evidence,
    sha256:
      'sha256:af34ede06dd8b9db8b19d0b313b7cf362faaa674b60ef19e63e1158efe149e2c',
    byte_length: 9079,
  },
  {
    path: paths.invocation,
    sha256:
      'sha256:9a2569c8254085b8b3de9d7c6c43c28215034e24dfcb4a3583ced0cca11d6a6c',
    byte_length: 5411,
  },
  {
    path: paths.request,
    sha256:
      'sha256:3cf5509156d7768c8f10ee44018b5ba306711910268b7fdd76e85c9eab128b1c',
    byte_length: 3675,
  },
  {
    path: paths.result,
    sha256:
      'sha256:ffa037768edc65d23809ed33d91d842b09d24953befbeb97faa21b0aa9c887b1',
    byte_length: 937,
  },
  {
    path: paths.raw,
    sha256:
      'sha256:ea699e428c986b393fa81f3cfc6e21e3152a48ed39e79fe61f83db428960c0c0',
    byte_length: 19349,
  },
  {
    path:
      'test-results/skills/snapshots/writing-ai-requirements-v14-SKILL.md',
    sha256:
      'sha256:b04d8b8725781408d7dfe75353557dc668cf3d43ebff8d7d682528c0591ff41b',
    byte_length: 6280,
  },
  {
    path:
      'test-results/skills/snapshots/writing-ai-requirements-v14-schema.json',
    sha256:
      'sha256:a7ddf5395a8b19911d71a649af2bc7255a90368112070a0692dfef7b2c6f8abe',
    byte_length: 7815,
  },
  {
    path:
      'test-results/skills/snapshots/writing-ai-requirements-v14-validator.mjs',
    sha256:
      'sha256:d95cd60268eb46fdadcd3dd04ffb6309dfd4ded33594ac8d492bed26e5c17cae',
    byte_length: 31050,
  },
  {
    path:
      'test-results/skills/snapshots/writing-ai-requirements-v14-manifest.mjs',
    sha256:
      'sha256:9b6a48b0f3f80b32ec3577ade6ada1a1d69ed26d37f2722aa3f7719fd35392f3',
    byte_length: 60497,
  },
  {
    path:
      'test-results/skills/snapshots/writing-ai-requirements-v14-approval-transaction.mjs',
    sha256:
      'sha256:0efe24062fe0430fecc4863b406442678901be29bb4fa6485a03db5c78f37f22',
    byte_length: 1150,
  },
  {
    path:
      'test-results/skills/snapshots/writing-ai-requirements-v14-graph.mjs',
    sha256:
      'sha256:0ccafcba54c161fd7991a3a61c2f8a5ac88dfe789a74da04664e51a7e9716995',
    byte_length: 34152,
  },
  {
    path:
      'test-results/skills/snapshots/writing-ai-requirements-v14-router.mjs',
    sha256:
      'sha256:d91b5f43cec02c4fb7d56b3f6005196d2bf2cb3320b48af43272938415e0b732',
    byte_length: 20716,
  },
  {
    path:
      'test-results/skills/snapshots/writing-ai-requirements-v14-frontmatter.mjs',
    sha256:
      'sha256:d719d2b081d17c05166bb573ada67dc225636f91e12b644111ba4464592cb2c0',
    byte_length: 7159,
  },
  {
    path:
      'test-results/skills/snapshots/writing-ai-requirements-v14-project-profile.mjs',
    sha256:
      'sha256:5f3bd95bafbd81a3ad23d6334e06528d24d51497b32e7d1f722556dfa70517f0',
    byte_length: 13043,
  },
  {
    path:
      'test-results/skills/snapshots/writing-ai-requirements-v14-artifact-graph.mjs',
    sha256:
      'sha256:aabccf5d95c3495b82b98497c7d2f099b446b1b2d3b02ac0c0549081aefe5c4e',
    byte_length: 3701,
  },
];

function absolute(relative) {
  return path.join(packageRoot, relative);
}

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

test('v14 remains a valid immutable capture but cannot claim historical replay', async () => {
  const evidenceBytes = await readFile(absolute(paths.evidence));
  const evidence = JSON.parse(evidenceBytes);
  const invocationBytes = await readFile(absolute(paths.invocation));
  const invocation = JSON.parse(invocationBytes);
  const requestBytes = await readFile(absolute(paths.request));
  const resultBytes = await readFile(absolute(paths.result));
  const result = JSON.parse(resultBytes);
  const rawBytes = await readFile(absolute(paths.raw));
  const correction = JSON.parse(
    await readFile(absolute(paths.correction), 'utf8'),
  );

  assert.equal(evidence.capture_status, 'valid');
  assert.equal(evidence.status, 'green');
  assert.equal(evidence.evidence_version, 14);
  assert.equal(invocation.fork_turns, 'none');
  assert.equal(result.fork_turns, 'none');
  assert.equal(result.child_status, 'completed');
  assert.equal(invocation.request.sha256, sha256(requestBytes));
  assert.equal(evidence.invocation.sha256, sha256(invocationBytes));
  assert.equal(evidence.result.sha256, sha256(resultBytes));
  assert.equal(evidence.raw.sha256, sha256(rawBytes));
  assert.equal(result.child_final.payload, sha256(rawBytes));
  assert.equal(result.child_final.byte_length, 71);

  assert.equal(correction.subject_version, 14);
  assert.equal(correction.capture_status, 'valid');
  assert.equal(
    correction.replay_status,
    'verifier_snapshot_unavailable',
  );
  assert.equal(correction.status, 'semantic_contract_superseded');
  assert.deepEqual(correction.historical_runtime_verifier, {
    path: 'tests/helpers/frozen-requirements-runtime.mjs',
    sha256:
      'sha256:5f39093885f7cffe815f05d3a3fcf36a69502ab76578a463d3f0dcae47c1c427',
    byte_length: 15335,
    bytes_preserved: false,
  });
  assert.match(correction.reason, /bytes were not saved/i);
  assert.match(correction.history_policy, /must not impersonate/i);
});

test('v14 correction binds every immutable original byte without replaying it', async () => {
  const correction = JSON.parse(
    await readFile(absolute(paths.correction), 'utf8'),
  );
  assert.deepEqual(correction.bound_files, immutableV14Files);
  for (const record of correction.bound_files) {
    const bytes = await readFile(absolute(record.path));
    assert.equal(record.sha256, sha256(bytes), record.path);
    assert.equal(record.byte_length, bytes.length, record.path);
  }

  const evidence = JSON.parse(await readFile(absolute(paths.evidence), 'utf8'));
  const result = JSON.parse(await readFile(absolute(paths.result), 'utf8'));
  const started = Date.parse(result.recorded_started_at);
  assert.ok(Number.isFinite(started));
  for (const [name, record] of Object.entries(evidence.prestart_inputs)) {
    const bytes = await readFile(absolute(record.path));
    const metadata = await stat(absolute(record.path));
    assert.equal(record.sha256, sha256(bytes), name);
    assert.equal(record.byte_length, bytes.length, name);
    assert.equal(record.mtime, metadata.mtime.toISOString(), name);
    assert.ok(Math.abs(record.mtime_ms - metadata.mtimeMs) <= 0.001, name);
    assert.ok(metadata.mtimeMs <= started, name);
  }
});
