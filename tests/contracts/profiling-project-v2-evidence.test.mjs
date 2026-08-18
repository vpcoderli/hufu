import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { parseFrontmatter } from '../../lib/frontmatter.mjs';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const evidencePath = path.join(
  packageRoot,
  'test-results/skills/profiling-project-v2.json',
);
const inputPath = path.join(
  packageRoot,
  'tests/scenarios/profiling-project-v2-audit-input.md',
);
const v2SkillPath = path.join(
  packageRoot,
  'test-results/skills/snapshots/profiling-project-v2-SKILL.md',
);
const v1EvidencePath = path.join(
  packageRoot,
  'test-results/skills/profiling-project.json',
);
const v1SkillPath = path.join(
  packageRoot,
  'test-results/skills/snapshots/profiling-project-v1-SKILL.md',
);
const fixtureRoot = path.join(
  packageRoot,
  'tests/fixtures/profile-existing-repo',
);

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

async function filesUnder(root, current = root) {
  const entries = await readdir(current, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const absolute = path.join(current, entry.name);
    if (entry.isDirectory()) {
      files.push(...await filesUnder(root, absolute));
    } else if (entry.isFile()) {
      files.push(path.relative(root, absolute).split(path.sep).join('/'));
    }
  }
  return files.sort();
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

test('v2 binds byte-identical RED/GREEN input, exact responses, and historical bytes', async () => {
  const [
    evidenceBytes,
    input,
    skill,
    v1Evidence,
    v1Skill,
    fixtureFiles,
  ] = await Promise.all([
    readFile(evidencePath),
    readFile(inputPath),
    readFile(v2SkillPath),
    readFile(v1EvidencePath),
    readFile(v1SkillPath),
    filesUnder(fixtureRoot),
  ]);
  const evidence = JSON.parse(evidenceBytes);

  assert.equal(evidence.evidence_version, 2);
  assert.equal(evidence.skill.name, 'profiling-project');
  assert.equal(evidence.input.path, 'tests/scenarios/profiling-project-v2-audit-input.md');
  assert.equal(evidence.input.sha256, sha256(input));
  assert.equal(evidence.input.text, input.toString('utf8'));
  assert.equal(evidence.red.input_path, evidence.input.path);
  assert.equal(evidence.green.input_path, evidence.input.path);
  assert.equal(evidence.red.input_sha256, evidence.input.sha256);
  assert.equal(evidence.green.input_sha256, evidence.input.sha256);
  assert.equal(evidence.red.run_id, evidence.run_id);
  assert.equal(evidence.green.run_id, evidence.run_id);

  for (const phase of [evidence.red, evidence.green]) {
    const raw = await readFile(path.join(packageRoot, phase.raw.path));
    assert.equal(phase.raw.sha256, sha256(raw));
    assert.equal(phase.response, raw.toString('utf8'));
    assert.equal(marker(phase.response, 'RUN_ID'), phase.run_id);
    assert.equal(marker(phase.response, 'INPUT_SHA256'), phase.input_sha256);
  }

  assert.equal(
    evidence.historical.v1_evidence.sha256,
    'sha256:1dd5a314cb3e9a3f345ebf6b0a79de08107d891b800784b2521fb760f901986b',
  );
  assert.equal(evidence.historical.v1_evidence.sha256, sha256(v1Evidence));
  assert.equal(
    evidence.historical.v1_skill_snapshot.sha256,
    'sha256:b851f89ec0ea61733430181d4e23b203e585905d3683926ed61cd64c648e4802',
  );
  assert.equal(evidence.historical.v1_skill_snapshot.sha256, sha256(v1Skill));
  assert.equal(evidence.green.skill.sha256, sha256(skill));
  assert.equal(evidence.green.skill.loaded_exact_bytes, true);

  assert.deepEqual(Object.keys(evidence.fixture.files).sort(), fixtureFiles);
  assert.equal(evidence.fixture.unchanged, true);
  for (const file of fixtureFiles) {
    const bytes = await readFile(path.join(fixtureRoot, file));
    const hashes = evidence.fixture.files[file];
    assert.equal(hashes.sha256_before, sha256(bytes), file);
    assert.equal(hashes.sha256_after, sha256(bytes), file);
  }
});

test('v2 proves RED, skill modification, and GREEN occurred in causal order', async () => {
  const evidence = JSON.parse(await readFile(evidencePath));
  const redStarted = Date.parse(evidence.red.started_at);
  const redCompleted = Date.parse(evidence.red.completed_at);
  const skillModified = Date.parse(evidence.skill.modified_at);
  const greenStarted = Date.parse(evidence.green.started_at);
  const greenCompleted = Date.parse(evidence.green.completed_at);
  for (const timestamp of [
    redStarted,
    redCompleted,
    skillModified,
    greenStarted,
    greenCompleted,
  ]) {
    assert.equal(Number.isFinite(timestamp), true);
  }
  assert.ok(redStarted < redCompleted);
  assert.ok(redCompleted <= skillModified);
  assert.ok(skillModified <= greenStarted);
  assert.ok(greenStarted < greenCompleted);
  assert.equal(evidence.red.skill_received, false);
  assert.equal(evidence.red.observed_failure, true);
  assert.equal(evidence.green.criteria_passed, true);
});

test('v2 GREEN emits ready lifecycle state and an init-register-validate-route guard', async () => {
  const evidence = JSON.parse(await readFile(evidencePath));
  const artifact = proposedArtifact(evidence.green.response);
  const { attributes } = parseFrontmatter(artifact);
  assert.equal(attributes.status, 'ready');
  assert.doesNotMatch(evidence.green.response, /status: draft/);
  assert.match(evidence.green.response, /artifact-graph init <project-root> <project-id>/);
  assert.match(evidence.green.response, /artifact-graph register <project-root>/);
  assert.match(evidence.green.response, /artifact-graph validate <project-root>/);
  assert.match(evidence.green.response, /artifact-graph route <project-root>/);
  assert.match(evidence.green.response, /Manifest.*(?:absent|缺失)/i);
  assert.match(evidence.green.response, /build[\s\S]*"unknown"/i);
  assert.match(evidence.green.response, /rollback[\s\S]*"unknown"/i);
  assert.match(evidence.green.response, /vitest[\s\S]*127/i);
});
