import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const configuredEvidencePath = process.env.PROFILING_PROJECT_EVIDENCE
  ?? 'test-results/skills/profiling-project-v9.json';
const evidencePath = path.isAbsolute(configuredEvidencePath)
  ? configuredEvidencePath
  : path.join(packageRoot, configuredEvidencePath);

function parseMachineProfile(response) {
  const artifactMatch = response.match(
    /(?:^|\n)BEGIN_ARTIFACT\n([\s\S]*?)\nEND_ARTIFACT(?:\n|$)/,
  );
  assert.notEqual(artifactMatch, null, 'missing artifact boundaries');

  const profileMatch = artifactMatch[1].match(
    /(?:^|\n)## Machine Profile\s*\n+```json\s*\n([\s\S]*?)\n```(?:\n|$)/,
  );
  assert.notEqual(profileMatch, null, 'missing Machine Profile JSON');
  return JSON.parse(profileMatch[1]);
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
    assert.equal(
      Object.hasOwn(node, 'value'),
      true,
      `${currentPath} must declare value`,
    );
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

test('Machine Profile uses null for every unknown value including build and rollback', async () => {
  const evidence = JSON.parse(await readFile(evidencePath, 'utf8'));
  const profile = parseMachineProfile(evidence.green.response);

  assert.equal(profile.commands.value.build.state, 'unknown');
  assert.equal(profile.commands.value.build.value, null);
  assert.equal(profile.commands.value.rollback.state, 'unknown');
  assert.equal(profile.commands.value.rollback.value, null);
  assertUnknownValuesAreNull(profile);
});

test('Machine Profile closes command, testing, collection, and baseline shapes', async () => {
  const evidence = JSON.parse(await readFile(evidencePath, 'utf8'));
  const profile = parseMachineProfile(evidence.green.response);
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
  assert.equal(
    profile.commands.value.test.value !== null
      && typeof profile.commands.value.test.value === 'object'
      && !Array.isArray(profile.commands.value.test.value),
    true,
  );
  assert.equal(Array.isArray(profile.testing.value.frameworks), false);
  assert.equal(Array.isArray(profile.testing.value.configurations), false);

  for (const key of [
    'languages',
    'runtimes',
    'package_managers',
    'entrypoints',
    'modules',
    'public_interfaces',
    'ci',
    'deployment_topology',
    'repository_instructions',
    'source_layout',
    'test_layout',
    'naming_conventions',
    'protected_scope',
    'prohibited_changes',
    'evidence',
  ]) {
    assert.equal(Array.isArray(profile[key].value), true, key);
    for (const [index, item] of profile[key].value.entries()) {
      assert.deepEqual(
        Object.keys(item).sort(),
        ['source', 'state', 'value'],
        `${key}[${index}]`,
      );
    }
  }

  for (const check of Object.values(profile.baseline_checks.value)) {
    assert.deepEqual(Object.keys(check.value).sort(), [
      'command',
      'exit_code',
      'stderr',
      'stdout',
      'working_directory',
    ]);
    for (const field of Object.values(check.value)) {
      assert.equal(Object.hasOwn(field, 'value'), true);
      assert.equal(Object.hasOwn(field, 'state'), true);
      assert.equal(Object.hasOwn(field, 'source'), true);
    }
  }
});
