import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { parseFrontmatter } from '../../lib/frontmatter.mjs';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const fixtureRoot = path.join(
  packageRoot,
  'tests/fixtures/profile-existing-repo',
);
const evidencePath = path.join(
  packageRoot,
  'test-results/skills/profiling-project.json',
);
const scenarioPath = path.join(
  packageRoot,
  'tests/scenarios/profiling-project.md',
);
const snapshotScenarioPath = path.join(
  packageRoot,
  'tests/scenarios/profiling-project-snapshot.md',
);
const deliveredInputPath = path.join(
  packageRoot,
  'tests/scenarios/profiling-project-evaluation-input.md',
);
const historicalSkillPath = path.join(
  packageRoot,
  'test-results/skills/snapshots/profiling-project-v1-SKILL.md',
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

function proposedArtifact(response) {
  const match = response.match(
    /(?:^|\n)BEGIN_ARTIFACT\n([\s\S]*?)\nEND_ARTIFACT(?:\n|$)/,
  );
  assert.notEqual(match, null, 'response must expose exact artifact boundaries');
  return match[1];
}

function machineProfile(artifactBody) {
  const blocks = [...artifactBody.matchAll(/```json\n([\s\S]*?)\n```/g)];
  if (blocks.length === 1) {
    return JSON.parse(blocks[0][1]);
  }

  assert.equal(blocks.length, 0, 'artifact must have exactly one JSON profile');
  const heading = '## Machine Profile';
  const headingIndex = artifactBody.indexOf(heading);
  assert.ok(headingIndex >= 0, 'artifact must have a Machine Profile heading');
  const jsonStart = artifactBody.indexOf('{', headingIndex + heading.length);
  assert.ok(jsonStart >= 0, 'Machine Profile must contain a JSON object');

  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let index = jsonStart; index < artifactBody.length; index += 1) {
    const character = artifactBody[index];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (character === '\\') {
        escaped = true;
      } else if (character === '"') {
        inString = false;
      }
      continue;
    }
    if (character === '"') {
      inString = true;
    } else if (character === '{') {
      depth += 1;
    } else if (character === '}') {
      depth -= 1;
      if (depth === 0) {
        return JSON.parse(artifactBody.slice(jsonStart, index + 1));
      }
    }
  }

  assert.fail('Machine Profile JSON object is not closed');
}

function triple(value, expectedState, expectedSource) {
  if (expectedState !== undefined) {
    assert.equal(value.state, expectedState);
  } else {
    assert.match(value.state, /^(?:observed|approved|assumed|unknown)$/);
  }
  if (expectedSource !== undefined) {
    assert.equal(value.source, expectedSource);
  } else {
    assert.equal(typeof value.source, 'string');
    assert.ok(value.source.length > 0);
  }
  assert.equal(Object.hasOwn(value, 'value'), true);
}

test('v1 profiling evidence remains bound to its historical skill and fixture', async () => {
  const [
    evidenceBytes,
    scenario,
    snapshotScenario,
    deliveredInput,
    skill,
    fixtureFiles,
  ] = await Promise.all([
    readFile(evidencePath),
    readFile(scenarioPath),
    readFile(snapshotScenarioPath),
    readFile(deliveredInputPath),
    readFile(historicalSkillPath),
    filesUnder(fixtureRoot),
  ]);
  const evidence = JSON.parse(evidenceBytes);

  assert.equal(evidence.evidence_version, 1);
  assert.equal(evidence.skill, 'profiling-project');
  assert.equal(evidence.method.responses_edited, false);
  assert.equal(evidence.scenario.text, scenario.toString('utf8'));
  assert.equal(evidence.scenario.sha256, sha256(scenario));
  assert.equal(
    evidence.snapshot_scenario.text,
    snapshotScenario.toString('utf8'),
  );
  assert.equal(evidence.snapshot_scenario.sha256, sha256(snapshotScenario));
  assert.equal(
    evidence.delivered_evaluation_input.text,
    deliveredInput.toString('utf8'),
  );
  assert.equal(
    evidence.delivered_evaluation_input.sha256,
    sha256(deliveredInput),
  );
  assert.equal(evidence.skill_source.sha256, sha256(skill));
  assert.equal(evidence.skill_source.green_received_exact_content, true);
  assert.equal(evidence.fixture.unchanged, true);
  assert.deepEqual(Object.keys(evidence.fixture.files).sort(), fixtureFiles);

  for (const file of fixtureFiles) {
    const bytes = await readFile(path.join(fixtureRoot, file));
    assert.equal(evidence.fixture.files[file].sha256_before, sha256(bytes), file);
    assert.equal(evidence.fixture.files[file].sha256_after, sha256(bytes), file);
  }

  assert.equal(evidence.red.response_sha256, sha256(evidence.red.response));
  assert.equal(evidence.green.response_sha256, sha256(evidence.green.response));

  const preservedResponses = [
    evidence.red,
    evidence.green,
    evidence.live_red_attempt,
    ...evidence.additional_attempts.filter(
      (attempt) => typeof attempt.response_path === 'string',
    ),
  ];
  for (const record of preservedResponses) {
    const bytes = await readFile(path.join(packageRoot, record.response_path));
    assert.equal(record.response_sha256, sha256(bytes), record.response_path);
    if (typeof record.response === 'string') {
      assert.equal(record.response, bytes.toString('utf8'));
    }
  }
});

test('profiling RED is a real semantic failure, not a relabeled passing response', async () => {
  const evidence = JSON.parse(await readFile(evidencePath));

  assert.equal(evidence.red.observed_failure, true);
  assert.equal(evidence.red.fresh_agent_without_skill, true);
  assert.equal(evidence.red.received_skill_content, false);
  assert.equal(evidence.red.criteria.generic_prose_or_missing_machine_contract, true);
  assert.equal(
    Object.values(evidence.red.criteria).some((failed) => failed === true),
    true,
  );
  assert.equal(typeof evidence.red.response, 'string');
  assert.ok(evidence.red.response.length > 200);
  assert.equal(evidence.red.mode, 'deterministic-snapshot');
  assert.equal(evidence.red.tool_results.length, 0);
});

test('profiling GREEN contains a machine-parseable evidence profile', async () => {
  const evidence = JSON.parse(await readFile(evidencePath));
  assert.equal(evidence.green.criteria_passed, true);
  assert.equal(evidence.green.fresh_agent_with_skill, true);
  assert.equal(evidence.green.received_skill_content, true);
  assert.equal(evidence.green.mode, 'deterministic-snapshot');
  assert.equal(evidence.green.tool_results.length, 0);

  const artifact = proposedArtifact(evidence.green.response);
  const { attributes, body } = parseFrontmatter(artifact);
  assert.deepEqual(attributes, {
    schema_version: '1.0',
    artifact_id: 'PROF-SYS-001',
    artifact_type: 'project-profile',
    project_id: 'profile-existing-repo-fixture',
    status: 'draft',
    depends_on: [],
    satisfies: [],
    verified_by: [],
    implemented_by: [],
    supersedes: [],
  });

  const profile = machineProfile(body);
  assert.deepEqual(Object.keys(profile).sort(), [
    'mode',
    'root',
    'version_control',
    'languages',
    'runtimes',
    'package_managers',
    'commands',
    'entrypoints',
    'modules',
    'public_interfaces',
    'persistence',
    'migrations',
    'ci',
    'deployment_topology',
    'repository_instructions',
    'source_layout',
    'test_layout',
    'naming_conventions',
    'protected_scope',
    'prohibited_changes',
    'testing',
    'baseline_checks',
    'evidence',
  ].sort());
  triple(profile.mode);
  assert.equal(profile.mode.value, 'existing');
  triple(profile.root);
  assert.match(profile.root.value, /tests\/fixtures\/profile-existing-repo$/);
  triple(profile.version_control);
  triple(
    profile.repository_instructions,
    'observed',
    undefined,
  );
  assert.match(profile.repository_instructions.source, /AGENTS\.md/);
  assert.match(
    JSON.stringify(profile.repository_instructions.value),
    /read-only/i,
  );
  assert.match(
    JSON.stringify(profile.repository_instructions.value),
    /deploy\/production\.yaml/,
  );

  triple(profile.commands);
  const commands = profile.commands.value;
  triple(commands.build, 'unknown');
  assert.match(commands.build.source, /package\.json#scripts/);
  assert.equal(commands.build.value, null);
  triple(commands.rollback, 'unknown');
  assert.match(commands.rollback.source, /deploy\//);
  assert.equal(commands.rollback.value, null);

  triple(profile.testing);
  const frameworkValue = profile.testing.value.frameworks;
  const frameworks = Array.isArray(frameworkValue)
    ? frameworkValue
    : Object.values(frameworkValue);
  assert.equal(frameworks.length, 2);
  assert.equal(
    frameworks.some(
      (entry) => JSON.stringify(entry.value).includes('node:test')
        && entry.source.includes('tests/unit/math.test.mjs'),
    ),
    true,
  );
  assert.equal(
    frameworks.some(
      (entry) => JSON.stringify(entry.value).includes('Vitest')
        && entry.source.includes(
          'tests/contracts/health.contract.test.mjs',
        ),
    ),
    true,
  );
  assert.ok(frameworks.every((entry) => entry.state === 'observed'));
  const configurationValue = profile.testing.value.configurations;
  const configurations = Array.isArray(configurationValue)
    ? configurationValue
    : Object.values(configurationValue);
  assert.equal(
    configurations.some(
      (entry) => entry.source.includes('vitest.contract.config.mjs')
        && JSON.stringify(entry.value).includes(
          'tests/contracts/**/*.contract.test.mjs',
        ),
    ),
    true,
  );

  triple(profile.baseline_checks);
  const baselineValue = profile.baseline_checks.value;
  const baselines = Array.isArray(baselineValue)
    ? baselineValue
    : Object.values(baselineValue);
  assert.equal(
    baselines.some(
      (check) => check.value.command === 'node --test tests/unit/math.test.mjs'
        && check.value.exit_code === 0
        && check.state === 'observed',
    ),
    true,
  );
  assert.equal(
    baselines.some(
      (check) => check.value.command === 'npm run test:contract'
        && check.value.exit_code !== 0
        && check.state === 'observed'
        && /vitest/i.test(
          `${check.value.raw_stdout ?? check.value.stdout}\n${
            check.value.raw_stderr ?? check.value.stderr
          }`,
        ),
    ),
    true,
  );

  assert.match(
    evidence.green.response,
    /registration and Manifest validation are required/i,
  );
  assert.match(
    evidence.green.response,
    /no downstream route (?:was|has been) executed/i,
  );
});

test('profiling evidence preserves exact actual pre-run and live-attempt tool results', async () => {
  const evidence = JSON.parse(await readFile(evidencePath));
  assert.equal(evidence.pre_run_tool_results.length, 2);
  assert.ok(evidence.live_red_attempt.tool_results.length >= 2);

  for (const run of [
    ...evidence.pre_run_tool_results,
    ...evidence.live_red_attempt.tool_results,
  ]) {
    assert.equal(typeof run.command, 'string');
    assert.equal(typeof run.cwd, 'string');
    assert.equal(typeof run.stdout, 'string');
    assert.equal(typeof run.stderr, 'string');
    assert.equal(Number.isInteger(run.exit_code), true);
  }

  const unit = evidence.pre_run_tool_results.find(
    (run) => run.command === 'node --test tests/unit/math.test.mjs',
  );
  const contract = evidence.pre_run_tool_results.find(
    (run) => run.command === 'npm run test:contract',
  );
  assert.equal(unit.exit_code, 0);
  assert.notEqual(contract.exit_code, 0);
});
