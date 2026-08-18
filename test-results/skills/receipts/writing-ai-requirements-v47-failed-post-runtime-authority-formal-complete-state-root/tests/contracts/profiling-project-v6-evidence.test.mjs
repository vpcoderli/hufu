import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { parseFrontmatter } from '../../lib/frontmatter.mjs';
import {
  parseProjectProfile,
  validateProjectProfile,
} from '../../lib/project-profile.mjs';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const evidencePath = path.join(
  packageRoot,
  'test-results/skills/profiling-project-v6.json',
);
const fixtureRoot = path.join(
  packageRoot,
  'tests/fixtures/profile-existing-repo',
);

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function artifactFrom(response) {
  const match = response.match(
    /(?:^|\n)BEGIN_ARTIFACT\n([\s\S]*?)\nEND_ARTIFACT(?:\n|$)/,
  );
  assert.notEqual(match, null, 'missing artifact boundaries');
  return match[1];
}

function marker(response, name) {
  const matches = [
    ...response.matchAll(new RegExp(`(?:^|\\n)${name}: ([^\\n]+)`, 'g')),
  ];
  assert.equal(matches.length, 1, `${name} must appear exactly once`);
  return matches[0][1];
}

test('v6 preserves its full historical request and embedded governing bytes', async () => {
  const evidence = JSON.parse(await readFile(evidencePath, 'utf8'));
  const [requestBytes, snapshotBytes, inputBytes] =
    await Promise.all([
      readFile(path.join(packageRoot, evidence.request.path)),
      readFile(path.join(packageRoot, evidence.skill.snapshot_path)),
      readFile(path.join(packageRoot, evidence.input.path)),
    ]);
  const request = JSON.parse(requestBytes);

  assert.equal(evidence.evidence_version, 6);
  assert.equal(evidence.request.sha256, sha256(requestBytes));
  assert.equal(evidence.skill.sha256, sha256(snapshotBytes));
  assert.equal(evidence.input.sha256, sha256(inputBytes));
  assert.equal(request.run_id, evidence.run_id);
  assert.equal(request.request_text, evidence.green.request_text);
  assert.equal(request.skill.text, snapshotBytes.toString('utf8'));
  assert.equal(request.skill.sha256, sha256(snapshotBytes));
  assert.equal(
    request.schema.sha256,
    sha256(Buffer.from(request.schema.text, 'utf8')),
  );
  assert.equal(evidence.schema.sha256, request.schema.sha256);
  assert.equal(request.input.text, inputBytes.toString('utf8'));
  assert.equal(request.input.sha256, sha256(inputBytes));
});

test('v6 binds the unedited raw final and records controller chronology', async () => {
  const evidence = JSON.parse(await readFile(evidencePath, 'utf8'));
  const rawBytes = await readFile(
    path.join(packageRoot, evidence.green.raw.path),
  );
  assert.equal(evidence.green.raw.sha256, sha256(rawBytes));
  assert.equal(evidence.green.response_sha256, sha256(rawBytes));
  assert.equal(evidence.green.response, rawBytes.toString('utf8'));
  assert.equal(marker(evidence.green.response, 'RUN_ID'), evidence.run_id);
  assert.equal(
    marker(evidence.green.response, 'INPUT_SHA256'),
    evidence.input.sha256,
  );
  assert.equal(
    evidence.green.timestamp_provenance,
    'controller wall-clock observations; not independently attested',
  );
  const started = Date.parse(evidence.green.recorded_started_at);
  const completed = Date.parse(evidence.green.recorded_completed_at);
  assert.equal(Number.isFinite(started), true);
  assert.equal(Number.isFinite(completed), true);
  assert.ok(started <= completed);
  assert.equal(evidence.green.criteria_passed, true);
  assert.equal(evidence.green.response_edited, false);
  assert.equal(evidence.green.evaluation_final.byte_length, rawBytes.length);
  assert.equal(evidence.green.evaluation_final.sha256, sha256(rawBytes));
  assert.equal(
    evidence.green.archival.method,
    'fresh evaluator copied its immediately preceding final byte-for-byte after completion',
  );
  assert.equal(evidence.green.archival.followup_was_evaluation, false);
  assert.equal(evidence.green.archival.qualifying, false);
  assert.equal(evidence.green.archival.archival_ack, 'Success');
});

test('v6 raw final passes the executable closed profile and stream contract', async () => {
  const evidence = JSON.parse(await readFile(evidencePath, 'utf8'));
  const artifact = artifactFrom(evidence.green.response);
  const { attributes } = parseFrontmatter(artifact);
  assert.deepEqual(Object.keys(attributes).sort(), [
    'artifact_id',
    'artifact_type',
    'depends_on',
    'implemented_by',
    'project_id',
    'satisfies',
    'schema_version',
    'status',
    'supersedes',
    'verified_by',
  ]);
  assert.equal(attributes.artifact_id, 'PROF-SYS-001');
  assert.equal(attributes.artifact_type, 'project-profile');
  assert.equal(attributes.project_id, 'profile-existing-repo-fixture');
  assert.equal(attributes.status, 'ready');

  const profile = parseProjectProfile(artifact);
  assert.deepEqual(validateProjectProfile(profile), []);
  assert.deepEqual(Object.keys(profile.commands.value).sort(), [
    'build',
    'deploy',
    'install',
    'lint',
    'rollback',
    'start',
    'test',
    'typecheck',
  ]);
  assert.deepEqual(
    Object.keys(profile.commands.value.test.value).sort(),
    ['contract', 'unit'],
  );
  assert.deepEqual(
    Object.keys(profile.testing.value.frameworks).sort(),
    ['node_test', 'vitest'],
  );
  assert.deepEqual(
    Object.keys(profile.testing.value.configurations).sort(),
    ['contract', 'unit'],
  );
  for (const check of Object.values(profile.baseline_checks.value)) {
    for (const streamName of ['stdout', 'stderr']) {
      const stream = check.value[streamName];
      assert.equal(stream.redacted, false);
      assert.equal(stream.redaction_reason, null);
    }
  }
  assert.equal(
    profile.baseline_checks.value.unit.value.stdout.value,
    '✔ adds two numbers (0.220584ms)\nℹ tests 1\nℹ suites 0\nℹ pass 1\nℹ fail 0\nℹ cancelled 0\nℹ skipped 0\nℹ todo 0\nℹ duration_ms 31.3325\n',
  );
  assert.equal(
    profile.baseline_checks.value.contract.value.stderr.value,
    'sh: vitest: command not found\n',
  );
});

test('v6 uses one resolved absolute root and register owns Manifest persistence', async () => {
  const evidence = JSON.parse(await readFile(evidencePath, 'utf8'));
  const response = evidence.green.response;
  const artifactPath = path.join(
    fixtureRoot,
    '.ai-sdlc/artifacts/PROF-SYS-001.md',
  );
  const init = response.indexOf(
    `artifact-graph init ${fixtureRoot} profile-existing-repo-fixture`,
  );
  const write = response.indexOf('Write only the artifact');
  const register = response.indexOf(
    `artifact-graph register ${fixtureRoot} ${artifactPath}`,
  );
  const validate = response.indexOf(
    `artifact-graph validate ${fixtureRoot}`,
  );
  const route = response.indexOf(
    `artifact-graph route ${fixtureRoot}`,
  );
  assert.ok(init > 0);
  assert.ok(write > init);
  assert.ok(register > write);
  assert.ok(validate > register);
  assert.ok(route > validate);
  assert.match(
    response.slice(write, register),
    /do not edit Manifest status directly/i,
  );
  assert.match(
    response.slice(register, validate),
    /register persists the Manifest node and `?ready`? status/i,
  );
});

test('v6 preserves all historical v1-v5 evidence bytes and outcomes', async () => {
  const evidence = JSON.parse(await readFile(evidencePath, 'utf8'));
  const expected = new Map([
    ['test-results/skills/profiling-project.json', 'sha256:1dd5a314cb3e9a3f345ebf6b0a79de08107d891b800784b2521fb760f901986b'],
    ['test-results/skills/snapshots/profiling-project-v1-SKILL.md', 'sha256:b851f89ec0ea61733430181d4e23b203e585905d3683926ed61cd64c648e4802'],
    ['test-results/skills/profiling-project-v2.json', 'sha256:814b17c8a85ba96415884069d36e9649b1001b056d3704a620719091ae62e54b'],
    ['test-results/skills/raw/profiling-project-v2-green.md', 'sha256:6a1255e7a0cc04ac4d288b37bf91d244b6c3bc348276422524001c612c7bd084'],
    ['test-results/skills/snapshots/profiling-project-v2-SKILL.md', 'sha256:786b8905534c0d5fdce5a8c3980f6dd9b0a97e13b5c0f0a2be649ba5e1e8e159'],
    ['test-results/skills/profiling-project-v3-attempt-1.json', 'sha256:ae8042e9ef4a26913d5de2ab4f57a2f2680065fc6c1886f2989074666b457f88'],
    ['test-results/skills/profiling-project-v3-attempt-2.json', 'sha256:2a0ff16b391d3355591862e5b144d7af96d06c9887c6bc5194d4ae6d403093d4'],
    ['test-results/skills/profiling-project-v4.json', 'sha256:7d056d7cf25ac4a01cd33d4f6592607b0669c7726f9c54806dcac9859b55eb82'],
    ['test-results/skills/raw/profiling-project-v4-green.md', 'sha256:294fc9bfb63d71e1458e7dac51da5df884b68e354f818df2d7136bfc40771994'],
  ]);
  for (const item of evidence.historical) {
    const bytes = await readFile(path.join(packageRoot, item.path));
    assert.equal(item.sha256, sha256(bytes), item.path);
    if (expected.has(item.path)) {
      assert.equal(item.sha256, expected.get(item.path), item.path);
    }
  }
  const v4 = evidence.historical.find(
    (item) => item.path === 'test-results/skills/profiling-project-v4.json',
  );
  const v5 = evidence.historical.find(
    (item) => item.path === 'test-results/skills/profiling-project-v5.json',
  );
  assert.equal(v4.outcome, 'superseded_closed_contract');
  assert.equal(v5.outcome, 'failed_schema_lifecycle');
  assert.equal(v5.qualifying, false);
});
