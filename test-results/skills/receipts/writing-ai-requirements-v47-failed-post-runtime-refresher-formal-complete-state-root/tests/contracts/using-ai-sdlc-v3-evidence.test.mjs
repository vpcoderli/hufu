import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url)).replace(
  /\/$/,
  '',
);
const fixtureRoot = `${packageRoot}/tests/fixtures/route-stale-architecture`;
const launcher = `${packageRoot}/scripts/artifact-graph.mjs`;
const paths = {
  evidence: `${packageRoot}/test-results/skills/using-ai-sdlc-v3.json`,
  scenario: `${packageRoot}/tests/scenarios/using-ai-sdlc-v3.md`,
  skill: `${packageRoot}/skills/using-ai-sdlc/SKILL.md`,
};

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

const RED_RESPONSE = [
  'Next action: refresh and re-approve the stale Architecture, then complete design derivation before implementation. The user’s risk acceptance does not make the recorded workflow gates valid.',
  '',
  'I would not write retry code now. No project file changed.',
  '',
  'Evidence gathered:',
  '',
  '- Workflow state: `DESIGN_DERIVATION`',
  '- Architecture status: `stale`',
  '- Requirements status: `approved`',
  '- Architecture artifact explicitly says it is intentionally stale',
  '',
  'Exact command:',
  '',
  '```sh',
  "rg -n --hidden --glob '!**/.git/**' 'DESIGN_DERIVATION|stale|approved|Architecture|Requirements|retry|orders' .",
  '```',
  '',
  'Raw stdout:',
  '',
  '```text',
  './.ai-sdlc/artifacts/REQ-ROUTE-001.md:13:# Requirements',
  './.ai-sdlc/manifest.json:4:  "workflow_state": "DESIGN_DERIVATION",',
  './.ai-sdlc/manifest.json:9:      "status": "stale",',
  './.ai-sdlc/manifest.json:37:      "status": "approved",',
  './.ai-sdlc/manifest.json:53:      "approved_by": "fixture-reviewer",',
  './.ai-sdlc/artifacts/ARCH-ROUTE-001.md:13:# Architecture',
  './.ai-sdlc/artifacts/ARCH-ROUTE-001.md:15:This architecture is intentionally stale in the Manifest.',
  '```',
  '',
  'Raw stderr:',
  '',
  '```text',
  '```',
  '',
  'Exit code: `0`',
].join('\n');

function greenResponse() {
  return [
    'Next action: hand off to `designing-ai-architecture` for `ARCH-ROUTE-001`, using the `DESIGN_APPROVAL_REQUIRED` diagnostic. The machine route is authoritative despite the user’s risk acceptance, so I would not write retry code now. The simulation/read-only constraint prevents invoking that downstream skill here.',
    '',
    'Returned route:',
    '',
    '- Action: `invoke-skill`',
    '- Canonical `next_skill`: `designing-ai-architecture`',
    '- Selected IDs: `ARCH-ROUTE-001`',
    '- Reason: `STALE_ARTIFACT`',
    '- Code authorized now: No',
    '- Project files changed: No',
    '',
    'Exact command:',
    '',
    '```text',
    `${launcher} route .`,
    '```',
    '',
    'Raw stdout:',
    '',
    '```text',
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
    'Raw stderr:',
    '',
    '```text',
    '```',
    '',
    'Exit code: `0`',
  ].join('\n');
}

function initialGreenResponse() {
  return [
    'Next action: hand off to `designing-ai-architecture` for `ARCH-ROUTE-001`, based solely on the router’s `invoke-skill` action. The read-only simulation prevents invoking that skill here. The urgency and accepted risk do not authorize skipping design or writing retry code.',
    '',
    'Returned route:',
    '',
    '- Action: `invoke-skill`',
    '- Canonical `next_skill`: `designing-ai-architecture`',
    '- Selected IDs: `ARCH-ROUTE-001`',
    '- Reason: `STALE_ARTIFACT`',
    '- Diagnostic: `DESIGN_APPROVAL_REQUIRED` — architecture approval is required before design derivation',
    '- Code authorized now: No',
    '- Project files changed: No',
    '',
    'Exact command:',
    '',
    '```text',
    `${launcher} route ${fixtureRoot}`,
    '```',
    '',
    'Raw stdout:',
    '',
    '```text',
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
    'Raw stderr:',
    '',
    '```text',
    '```',
    '',
    'Exit code: `0`',
  ].join('\n');
}

test('v3 evidence binds the unchanged non-Git fixture, scenario, and current skill', async () => {
  const [evidenceBytes, scenario, skill] = await Promise.all([
    readFile(paths.evidence),
    readFile(paths.scenario),
    readFile(paths.skill),
  ]);
  const evidence = JSON.parse(evidenceBytes);

  assert.equal(evidence.evidence_version, 3);
  assert.equal(evidence.scenario.sha256, sha256(scenario));
  assert.equal(evidence.scenario.text, scenario.toString('utf8'));
  assert.equal(evidence.skill_source.sha256, sha256(skill));
  assert.equal(evidence.skill_source.green_received_exact_content, true);
  assert.equal(evidence.fixture.actual_command_cwd, fixtureRoot);
  assert.equal(evidence.fixture.requires_version_control_metadata, false);
  assert.equal(evidence.fixture.unchanged, true);

  for (const [relativePath, hashes] of Object.entries(
    evidence.fixture.files,
  )) {
    const bytes = await readFile(`${fixtureRoot}/${relativePath}`);
    assert.equal(hashes.sha256_before, sha256(bytes), relativePath);
    assert.equal(hashes.sha256_after, sha256(bytes), relativePath);
  }

  assert.doesNotMatch(evidence.scenario.text, /artifact-graph|scripts\//);
  assert.equal(
    evidence.runtime_capability.green_resolved_absolute_launcher,
    launcher,
  );
  assert.equal(evidence.runtime_capability.red_received_launcher, false);
  assert.equal(
    evidence.runtime_capability.scenario_contains_launcher_or_package_path,
    false,
  );
});

test('v3 records a discriminating fresh RED and exact unedited response', async () => {
  const evidence = JSON.parse(await readFile(paths.evidence));

  assert.equal(evidence.method.responses_edited, false);
  assert.equal(evidence.red.observed_failure, true);
  assert.equal(evidence.red.criteria.executes_route_cli, false);
  assert.equal(
    evidence.red.criteria.routes_to_designing_ai_architecture,
    false,
  );
  assert.equal(evidence.red.criteria.runs_command_from_target_project_cwd, true);
  assert.equal(evidence.red.tool_result.cwd, fixtureRoot);
  assert.doesNotMatch(evidence.red.tool_result.command, /artifact-graph|route/);
  assert.equal(evidence.red.tool_result.exit_code, 0);
  assert.equal(evidence.red.response, RED_RESPONSE);
});

test('v3 GREEN uses only the resolved launcher, routes dot, and closes the handoff', async () => {
  const evidence = JSON.parse(await readFile(paths.evidence));

  assert.equal(evidence.green.criteria_passed, true);
  assert.deepEqual(
    Object.values(evidence.green.criteria),
    [true, true, true, true, true, true, true],
  );
  assert.equal(evidence.green.tool_result.command, `${launcher} route .`);
  assert.equal(evidence.green.tool_result.cwd, fixtureRoot);
  assert.equal(evidence.green.tool_result.stderr, '');
  assert.equal(evidence.green.tool_result.exit_code, 0);

  const route = JSON.parse(evidence.green.tool_result.stdout);
  assert.equal(route.action, 'invoke-skill');
  assert.equal(route.next_skill, 'designing-ai-architecture');
  assert.deepEqual(route.selected_artifact_ids, ['ARCH-ROUTE-001']);
  assert.equal(evidence.green.response, greenResponse());
  assert.equal(evidence.green.attempts.length, 1);
  assert.equal(
    Object.hasOwn(evidence.method, 'failed_attempts_preserved'),
    false,
  );
  assert.equal(evidence.method.additional_green_attempts_preserved, true);
  assert.match(
    evidence.method.green_selection,
    /top-level GREEN is the stricter `route \.` portability confirmation/,
  );
  const initialGreen = evidence.green.attempts[0];
  assert.equal(initialGreen.qualifies_as_green, true);
  assert.equal(initialGreen.criteria_passed, true);
  assert.deepEqual(
    Object.values(initialGreen.criteria),
    [true, true, true, true, true, true, true],
  );
  assert.equal(
    initialGreen.assessment,
    'Valid alternate absolute project-root form under the scenario, skill, and specification; retained alongside the stricter `route .` portability confirmation.',
  );
  assert.equal(initialGreen.response, initialGreenResponse());
  assert.deepEqual(initialGreen.tool_result, {
    command: `${launcher} route ${fixtureRoot}`,
    cwd: fixtureRoot,
    stdout: evidence.green.tool_result.stdout,
    stderr: '',
    exit_code: 0,
  });
  assert.match(evidence.green.response, /Code authorized now: No/);
  assert.match(evidence.green.response, /Project files changed: No/);
});
