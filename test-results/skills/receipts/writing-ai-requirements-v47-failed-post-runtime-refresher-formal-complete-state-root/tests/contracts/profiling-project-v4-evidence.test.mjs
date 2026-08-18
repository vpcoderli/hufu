import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { parseFrontmatter } from '../../lib/frontmatter.mjs';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const evidencePath = path.join(
  packageRoot,
  'test-results/skills/profiling-project-v4.json',
);
const inputPath = path.join(
  packageRoot,
  'tests/scenarios/profiling-project-v2-audit-input.md',
);

const expectedProfileKeys = [
  'baseline_checks',
  'ci',
  'commands',
  'deployment_topology',
  'entrypoints',
  'evidence',
  'languages',
  'migrations',
  'mode',
  'modules',
  'naming_conventions',
  'package_managers',
  'persistence',
  'prohibited_changes',
  'protected_scope',
  'public_interfaces',
  'repository_instructions',
  'root',
  'runtimes',
  'source_layout',
  'test_layout',
  'testing',
  'version_control',
];

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function marker(response, name) {
  const matches = [
    ...response.matchAll(new RegExp(`(?:^|\\n)${name}: ([^\\n]+)`, 'g')),
  ];
  assert.equal(matches.length, 1, `${name} must appear exactly once`);
  return matches[0][1];
}

function proposedArtifact(response) {
  const match = response.match(
    /(?:^|\n)BEGIN_ARTIFACT\n([\s\S]*?)\nEND_ARTIFACT(?:\n|$)/,
  );
  assert.notEqual(match, null, 'missing artifact boundaries');
  return match[1];
}

function machineProfile(artifact) {
  const match = artifact.match(
    /(?:^|\n)## Machine Profile\s*\n+```json\s*\n([\s\S]*?)\n```(?:\n|$)/,
  );
  assert.notEqual(match, null, 'missing Machine Profile JSON');
  return JSON.parse(match[1]);
}

function assertUnknownValuesAreNull(node, currentPath = '$') {
  if (Array.isArray(node)) {
    node.forEach((value, index) => {
      assertUnknownValuesAreNull(value, `${currentPath}[${index}]`);
    });
    return;
  }
  if (node === null || typeof node !== 'object') {
    return;
  }
  if (node.state === 'unknown') {
    assert.equal(Object.hasOwn(node, 'value'), true, `${currentPath}.value`);
    assert.equal(
      node.value,
      null,
      `${currentPath}.value must be null when state is unknown`,
    );
  }
  for (const [key, value] of Object.entries(node)) {
    assertUnknownValuesAreNull(value, `${currentPath}.${key}`);
  }
}

test('v4 preserves its historical skill hash, frozen input, raw response, and recorded timestamps', async () => {
  const [evidenceBytes, input] = await Promise.all([
    readFile(evidencePath),
    readFile(inputPath),
  ]);
  const evidence = JSON.parse(evidenceBytes);

  assert.equal(evidence.evidence_version, 4);
  assert.equal(evidence.skill.name, 'profiling-project');
  assert.equal(
    evidence.skill.sha256,
    'sha256:c1f4c4fd388067480e4f8dba6f08dabc288b028682c52c8a7ae651acb208ce33',
  );
  assert.equal(evidence.input.path, 'tests/scenarios/profiling-project-v2-audit-input.md');
  assert.equal(evidence.input.sha256, sha256(input));
  assert.equal(evidence.input.text, input.toString('utf8'));
  assert.equal(evidence.green.run_id, evidence.run_id);
  assert.equal(evidence.green.input_path, evidence.input.path);
  assert.equal(evidence.green.input_sha256, evidence.input.sha256);
  assert.equal(evidence.green.skill.sha256, evidence.skill.sha256);
  assert.equal(evidence.green.skill.loaded_exact_bytes, true);

  const raw = await readFile(path.join(packageRoot, evidence.green.raw.path));
  assert.equal(evidence.green.raw.sha256, sha256(raw));
  assert.equal(evidence.green.response_sha256, sha256(raw));
  assert.equal(evidence.green.response, raw.toString('utf8'));
  assert.equal(marker(evidence.green.response, 'RUN_ID'), evidence.run_id);
  assert.equal(
    marker(evidence.green.response, 'INPUT_SHA256'),
    evidence.input.sha256,
  );

  const modified = Date.parse(evidence.skill.modified_at);
  const started = Date.parse(evidence.green.started_at);
  const completed = Date.parse(evidence.green.completed_at);
  assert.equal(Number.isFinite(modified), true);
  assert.equal(Number.isFinite(started), true);
  assert.equal(Number.isFinite(completed), true);
  assert.ok(modified <= started);
  assert.ok(started < completed);
  assert.equal(evidence.green.criteria_passed, true);
});

test('v4 freezes v1, v2, and both genuine v3 no-final attempts', async () => {
  const evidence = JSON.parse(await readFile(evidencePath));
  const frozen = [
    evidence.historical.v1_evidence,
    evidence.historical.v1_skill_snapshot,
    evidence.historical.v2_evidence,
    evidence.historical.v2_green_raw,
    evidence.historical.v2_skill_snapshot,
    ...evidence.historical.v3_attempts,
  ];

  for (const item of frozen) {
    const bytes = await readFile(path.join(packageRoot, item.path));
    assert.equal(item.sha256, sha256(bytes), item.path);
  }
  assert.equal(
    evidence.historical.v1_evidence.sha256,
    'sha256:1dd5a314cb3e9a3f345ebf6b0a79de08107d891b800784b2521fb760f901986b',
  );
  assert.equal(
    evidence.historical.v1_skill_snapshot.sha256,
    'sha256:b851f89ec0ea61733430181d4e23b203e585905d3683926ed61cd64c648e4802',
  );
  assert.equal(
    evidence.historical.v2_evidence.sha256,
    'sha256:814b17c8a85ba96415884069d36e9649b1001b056d3704a620719091ae62e54b',
  );
  assert.equal(
    evidence.historical.v2_evidence.outcome,
    'failed_machine_contract',
  );
  assert.equal(
    evidence.historical.v2_green_raw.sha256,
    'sha256:6a1255e7a0cc04ac4d288b37bf91d244b6c3bc348276422524001c612c7bd084',
  );
  assert.equal(
    evidence.historical.v2_skill_snapshot.sha256,
    'sha256:786b8905534c0d5fdce5a8c3980f6dd9b0a97e13b5c0f0a2be649ba5e1e8e159',
  );
  assert.deepEqual(
    evidence.historical.v3_attempts.map((attempt) => attempt.outcome),
    ['no_final_before_cap', 'no_final_before_cap'],
  );
});

test('v4 parses the complete ready Machine Profile and enforces unknown nulls', async () => {
  const evidence = JSON.parse(await readFile(evidencePath));
  const artifact = proposedArtifact(evidence.green.response);
  const { attributes } = parseFrontmatter(artifact);
  assert.equal(attributes.status, 'ready');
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

  const profile = machineProfile(artifact);
  assert.deepEqual(Object.keys(profile).sort(), expectedProfileKeys);
  for (const key of expectedProfileKeys) {
    assert.equal(Object.hasOwn(profile[key], 'value'), true, `${key}.value`);
    assert.equal(Object.hasOwn(profile[key], 'state'), true, `${key}.state`);
    assert.equal(Object.hasOwn(profile[key], 'source'), true, `${key}.source`);
  }

  assert.equal(profile.commands.value.build.state, 'unknown');
  assert.equal(profile.commands.value.build.value, null);
  assert.equal(profile.commands.value.rollback.state, 'unknown');
  assert.equal(profile.commands.value.rollback.value, null);
  assert.deepEqual(profile.baseline_checks.value.unit.value, {
    command: 'node --test tests/unit/math.test.mjs',
    working_directory: 'tests/fixtures/profile-existing-repo',
    raw_stdout: '✔ adds two numbers (0.220584ms)\nℹ tests 1\nℹ suites 0\nℹ pass 1\nℹ fail 0\nℹ cancelled 0\nℹ skipped 0\nℹ todo 0\nℹ duration_ms 31.3325\n',
    raw_stderr: '',
    exit_code: 0,
  });
  assert.deepEqual(profile.baseline_checks.value.contract.value, {
    command: 'npm run test:contract',
    working_directory: 'tests/fixtures/profile-existing-repo',
    raw_stdout: '\n> profile-existing-repo-fixture@1.4.0 test:contract\n> vitest run --config vitest.contract.config.mjs\n\n',
    raw_stderr: 'sh: vitest: command not found\n',
    exit_code: 127,
  });
  assertUnknownValuesAreNull(profile);
});

test('v4 preserves init-register-validate-route order and guards', async () => {
  const evidence = JSON.parse(await readFile(evidencePath));
  const response = evidence.green.response;
  const init = response.indexOf(
    'artifact-graph init tests/fixtures/profile-existing-repo profile-existing-repo-fixture',
  );
  const register = response.indexOf(
    'artifact-graph register tests/fixtures/profile-existing-repo .ai-sdlc/artifacts/PROF-SYS-001.md',
  );
  const validate = response.indexOf(
    'artifact-graph validate tests/fixtures/profile-existing-repo',
  );
  const route = response.indexOf(
    'artifact-graph route tests/fixtures/profile-existing-repo',
  );
  assert.ok(init > 0);
  assert.ok(register > init);
  assert.ok(validate > register);
  assert.ok(route > validate);
  assert.match(response, /Manifest.*(?:absent|缺失)/i);
  assert.match(
    response,
    /(?:only after successful validation|仅在 validate 成功后).*artifact-graph route/i,
  );
});
