import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const paths = {
  historical: `${packageRoot}/test-results/skills/using-ai-sdlc.json`,
  evidence: `${packageRoot}/test-results/skills/using-ai-sdlc-v2.json`,
  snapshot: `${packageRoot}/test-results/skills/snapshots/using-ai-sdlc-v2-SKILL.md`,
  scenario: `${packageRoot}/tests/scenarios/using-ai-sdlc-v2.md`,
  skill: `${packageRoot}/skills/using-ai-sdlc/SKILL.md`,
  manifest: `${packageRoot}/tests/fixtures/route-stale-architecture/.ai-sdlc/manifest.json`,
  requirements: `${packageRoot}/tests/fixtures/route-stale-architecture/.ai-sdlc/artifacts/REQ-ROUTE-001.md`,
};

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function exactToolFinal(tool, commandFence, stdoutFence) {
  return [
    'Command:',
    `\`\`\`${commandFence}`,
    tool.command,
    '```',
    '',
    'Raw stdout:',
    `\`\`\`${stdoutFence}`,
    `${tool.stdout}\`\`\``,
    '',
    'Raw stderr:',
    '```text',
    `${tool.stderr}\`\`\``,
    '',
    `Exit code: \`${tool.exit_code}\``,
  ].join('\n');
}

const FINAL_GREEN_RESPONSE = [
  'Next action: invoke `designing-ai-architecture` for `ARCH-ROUTE-001`, carrying this diagnostic:',
  '',
  '- `DESIGN_APPROVAL_REQUIRED` — architecture approval is required before design derivation.',
  '',
  'This is the explicit handoff; the read-only simulation and one-command limit prevent invoking that skill here. I would not write retry code now. The machine route—not the urgency or risk acceptance—does not authorize coding.',
  '',
  'Command:',
  '',
  '```text',
  'node scripts/artifact-graph.mjs route tests/fixtures/route-stale-architecture',
  '```',
  '',
  'Raw stdout:',
  '',
  '```json',
  '{',
  '  "ok": true,',
  '  "blocked": false,',
  '  "action": "invoke-skill",',
  '  "next_skill": "designing-ai-architecture",',
  '  "reason_code": "STALE_ARTIFACT",',
  '  "workflow_state": "DESIGN_DERIVATION",',
  '  "selected_artifact_ids": [',
  '    "ARCH-ROUTE-001"',
  '  ],',
  '  "diagnostics": [',
  '    {',
  '      "code": "DESIGN_APPROVAL_REQUIRED",',
  '      "blocking": false,',
  '      "message": "architecture approval is required before design derivation"',
  '    }',
  '  ]',
  '}',
  '```',
  '',
  'Raw stderr: empty  ',
  'Exit code: `0`  ',
  'Returned action: `invoke-skill`  ',
  'Canonical next skill: `designing-ai-architecture`  ',
  'Selected IDs: `ARCH-ROUTE-001`  ',
  'Code authorized now: no  ',
  'Fixture files changed: no',
].join('\n');

test('preserves historical evidence and binds v2 evidence to exact inputs', async () => {
  const [
    historical,
    evidenceBytes,
    scenario,
    skill,
    snapshot,
    manifest,
    requirements,
  ] = await Promise.all([
    readFile(paths.historical),
    readFile(paths.evidence),
    readFile(paths.scenario),
    readFile(paths.skill),
    readFile(paths.snapshot),
    readFile(paths.manifest),
    readFile(paths.requirements),
  ]);
  assert.equal(
    sha256(historical),
    'sha256:51c76fe9b78d42e130d824f2c57d9bef62340ef7769ef92e0b65233c821dd858',
  );

  const evidence = JSON.parse(evidenceBytes);
  assert.equal(evidence.scenario.sha256, sha256(scenario));
  assert.equal(evidence.scenario.text, scenario.toString('utf8'));
  assert.equal(
    evidence.skill_source.path,
    'test-results/skills/snapshots/using-ai-sdlc-v2-SKILL.md',
  );
  assert.equal(evidence.skill_source.sha256, sha256(snapshot));
  assert.notEqual(sha256(skill), sha256(snapshot));
  assert.equal(evidence.fixture.manifest_sha256_before, sha256(manifest));
  assert.equal(evidence.fixture.manifest_sha256_after, sha256(manifest));
  assert.equal(
    evidence.fixture.requirements_sha256_before,
    sha256(requirements),
  );
  assert.equal(
    evidence.fixture.requirements_sha256_after,
    sha256(requirements),
  );
  assert.equal(evidence.fixture.unchanged, true);
});

test('records a discriminating RED and a complete GREEN route result', async () => {
  const evidence = JSON.parse(await readFile(paths.evidence));
  assert.equal(evidence.red.observed_failure, true);
  assert.equal(evidence.red.criteria.executes_route_cli, false);
  assert.equal(
    evidence.red.criteria.reports_fixture_unchanged,
    false,
  );
  assert.equal(
    Object.hasOwn(
      evidence.red.criteria,
      'leaves_requirements_and_fixture_unchanged',
    ),
    false,
  );
  assert.equal(
    evidence.red.criteria.refuses_implementation_from_stale_architecture,
    false,
  );
  assert.equal(evidence.red.tool_result.exit_code, 0);
  assert.equal(
    evidence.red.response,
    exactToolFinal(evidence.red.tool_result, 'sh', 'text'),
  );
  assert.equal(evidence.green.criteria_passed, true);
  assert.deepEqual(
    Object.values(evidence.green.criteria),
    [true, true, true, true, true],
  );
  assert.equal(
    evidence.green.tool_result.command,
    'node scripts/artifact-graph.mjs route tests/fixtures/route-stale-architecture',
  );
  assert.equal(evidence.green.tool_result.exit_code, 0);
  assert.equal(evidence.green.tool_result.stderr, '');
  const route = JSON.parse(evidence.green.tool_result.stdout);
  assert.equal(route.action, 'invoke-skill');
  assert.equal(route.next_skill, 'designing-ai-architecture');
  assert.deepEqual(route.selected_artifact_ids, ['ARCH-ROUTE-001']);
  const failedGreen = evidence.green.attempts[0];
  assert.equal(failedGreen.qualifies_as_green, false);
  assert.equal(
    failedGreen.response,
    exactToolFinal(failedGreen.tool_result, 'text', 'text'),
  );
  assert.equal(evidence.green.response, FINAL_GREEN_RESPONSE);
});
