import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  activeHistoricalTestPattern,
  ARCHIVED_TEST_GATES,
  INHERITED_V43_TEST_GATES,
} from '../../scripts/test-suite-policy.mjs';

const PACKAGE_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
);
const AGGREGATE_PATH = path.join(
  PACKAGE_ROOT,
  'test-results/skills/ai-sdlc-v48-successor-seal.json',
);
const PREDECESSOR_PATH = 'test-results/skills/writing-ai-requirements-v47.json';

function hash(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

async function recordFor(relativePath) {
  const bytes = await readFile(path.join(PACKAGE_ROOT, relativePath));
  return {
    path: relativePath,
    sha256: hash(bytes),
    byte_length: bytes.length,
  };
}

async function listRegularFiles(relativeRoot) {
  const absoluteRoot = path.join(PACKAGE_ROOT, relativeRoot);
  const files = [];

  async function visit(current) {
    const directory = path.join(absoluteRoot, current);
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const nested = current === '' ? entry.name : `${current}/${entry.name}`;
      if (entry.isDirectory()) {
        await visit(nested);
      } else if (entry.isFile()) {
        files.push(`${relativeRoot}/${nested}`);
      }
    }
  }

  await visit('');
  return files;
}

async function successorSurface() {
  const pressureSkills = [
    'designing-ai-architecture',
    'designing-ai-components',
    'designing-ai-implementation',
    'designing-ai-tests',
    'planning-ai-execution',
    'executing-ai-plan',
    'reviewing-ai-delivery',
    'validating-ai-delivery',
  ];
  const paths = [
    '.claude-plugin/plugin.json',
    '.codex-plugin/plugin.json',
    'PROJECT.md',
    'README.md',
    'gemini-extension.json',
    'package-lock.json',
    'package.json',
    'scripts/artifact-graph.mjs',
    'scripts/create-v48-successor-seal.mjs',
    'scripts/run-tests.mjs',
    'scripts/test-suite-policy.mjs',
    'docs/superpowers/plans/2026-08-10-ai-design-chain.md',
    'docs/superpowers/plans/2026-08-10-artifact-catalog-projection.md',
    'docs/superpowers/plans/2026-08-10-designing-ai-architecture.md',
    'docs/superpowers/plans/2026-08-10-plan-runtime-handoff.md',
    'docs/superpowers/plans/2026-08-11-execution-delivery-skills.md',
    'docs/superpowers/specs/2026-08-10-ai-design-chain-design.md',
    'docs/superpowers/specs/2026-08-10-artifact-catalog-projection-design.md',
    'docs/superpowers/specs/2026-08-10-designing-ai-architecture-design.md',
    'docs/superpowers/specs/2026-08-10-plan-runtime-handoff-design.md',
    'docs/superpowers/specs/2026-08-11-execution-delivery-skills-design.md',
    'test-results/skills/requests/ai-sdlc-eight-skill-blind-red-request.md',
    'test-results/skills/requests/ai-sdlc-eight-skill-green-confounded-attempt-1-failed-request.md',
    'test-results/skills/pressure-green-failed-attempts.json',
    'test-results/skills/raw/ai-sdlc-eight-skill-blind-red.md',
    'test-results/skills/raw/ai-sdlc-eight-skill-green-confounded-attempt-1-failed.md',
    'test-results/skills/raw/designing-ai-tests-pressure-green-attempt-1-failed.md',
    'test-results/skills/raw/executing-ai-plan-pressure-green-attempt-1-failed.md',
    'test-results/skills/raw/executing-ai-plan-pressure-green-attempt-2-failed.md',
    'test-results/skills/raw/executing-ai-plan-pressure-green-attempt-3-failed.md',
    'test-results/skills/raw/executing-ai-plan-pressure-green-attempt-4-failed.md',
    'test-results/skills/raw/planning-ai-execution-pressure-green-attempt-1-failed.md',
    'test-results/skills/raw/reviewing-ai-delivery-pressure-green-attempt-1-failed.md',
    'test-results/skills/raw/validating-ai-delivery-pressure-green-attempt-1-failed.md',
    'tests/contracts/ai-sdlc-v48-successor-seal.test.mjs',
  ];
  for (const skill of pressureSkills) {
    paths.push(
      `test-results/skills/${skill}.json`,
      `test-results/skills/requests/${skill}-pressure-green-request.md`,
      `test-results/skills/raw/${skill}-pressure-green.md`,
    );
  }
  for (const root of [
    'adapters',
    'lib',
    'schemas',
    'skills',
    'tests/helpers',
    'tests/integration',
    'tests/scenarios',
    'tests/unit',
  ]) {
    paths.push(...await listRegularFiles(root));
  }
  for (const entry of await readdir(path.join(PACKAGE_ROOT, 'tests/contracts'))) {
    if (
      entry.endsWith('.test.mjs')
      && !entry.startsWith('writing-ai-requirements-v')
      && entry !== 'ai-sdlc-v48-successor-seal.test.mjs'
    ) {
      paths.push(`tests/contracts/${entry}`);
    }
  }
  return [...new Set(paths)].sort();
}

test('v48 adds only three supersessions while honoring five inherited v43 supersessions', async () => {
  const policy = await import('../../scripts/test-suite-policy.mjs');
  assert.deepEqual(policy.INHERITED_V43_TEST_GATES, [
    {
      path: 'tests/contracts/writing-ai-requirements-v40-transcript-integrity.test.mjs',
      superseded_test_names: [
        'v40 is current authority for all three complete archived transcripts',
      ],
      expected_test_count: 8,
      reason: 'v43 supersedes normalized TAP display bytes with the sealed semantic event protocol',
    },
    {
      path: 'tests/contracts/writing-ai-requirements-v41-portable-transcript.test.mjs',
      superseded_test_names: [
        'v41 is current authority for all archives under the default root',
        'v41 matches all archives under /private/tmp when supported',
      ],
      expected_test_count: 10,
      reason: 'v43 supersedes portable TAP display bytes with the sealed semantic event protocol',
    },
    {
      path: 'tests/contracts/writing-ai-requirements-v42-node-family.test.mjs',
      superseded_test_names: [
        'v42 is current authority for all archives under the default root',
        'v42 matches all archives under /private/tmp when supported',
      ],
      expected_test_count: 12,
      reason: 'v43 supersedes version-family TAP display bytes with one cross-version semantic protocol',
    },
  ]);
  assert.deepEqual(ARCHIVED_TEST_GATES, [
    {
      path: 'tests/contracts/writing-ai-requirements-v45-controller-isolation.test.mjs',
      superseded_test_names: [
        'v45 copied package with refreshed mtimes remains eighteen of eighteen',
        'v45 aggregate binds final evidence without live mtime authority',
      ],
      expected_test_count: 18,
      reason: 'v45 recursively treats append-only successor receipt trees as v45 evidence',
    },
    {
      path: 'tests/contracts/writing-ai-requirements-v47-aggregate-evidence.test.mjs',
      superseded_test_names: [
        'v47 aggregate formal-state gate accepts only absent or independently validated complete closure',
      ],
      expected_test_count: 43,
      reason: 'v48 is the independently validated current complete closure',
    },
  ]);
});

test('v48 selects historical assertions with the Node 20 name-pattern API', async () => {
  const runner = await readFile(path.join(PACKAGE_ROOT, 'scripts/run-tests.mjs'), 'utf8');
  assert.match(runner, /--test-name-pattern=/);
  assert.doesNotMatch(runner, /--test-skip-pattern=/);

  for (const gate of [...INHERITED_V43_TEST_GATES, ...ARCHIVED_TEST_GATES]) {
    const source = await readFile(path.join(PACKAGE_ROOT, gate.path), 'utf8');
    const pattern = new RegExp(activeHistoricalTestPattern(gate, source));
    const names = [...source.matchAll(/^test\('([^'\n]+)',/gm)]
      .map((match) => match[1]);
    assert.equal(names.length, gate.expected_test_count);
    for (const name of names) {
      assert.equal(
        pattern.test(name),
        !gate.superseded_test_names.includes(name),
        name,
      );
    }
  }
});

test('v48 schedules the global temporary-root probe outside the concurrent batch', async () => {
  const policy = await import('../../scripts/test-suite-policy.mjs');
  assert.deepEqual(policy.SERIAL_CURRENT_TEST_PATHS, [
    'tests/contracts/writing-ai-requirements-v44-isolated-semantic-protocol.test.mjs',
  ]);
  const runner = await readFile(path.join(PACKAGE_ROOT, 'scripts/run-tests.mjs'), 'utf8');
  assert.match(runner, /SERIAL_CURRENT_TEST_PATHS/);
  assert.match(runner, /serialCurrentPaths/);
  assert.match(runner, /currentTestFiles.*serialCurrentPaths/s);
});

test('v48 binds the unchanged v47 aggregate and the exact current successor surface', async () => {
  const aggregate = JSON.parse(await readFile(AGGREGATE_PATH, 'utf8'));
  assert.deepEqual(Object.keys(aggregate), [
    'protocol',
    'status',
    'self_excluded',
    'predecessor',
    'inherited_v43_test_gates',
    'archived_test_gates',
    'verification',
    'files',
  ]);
  assert.equal(aggregate.protocol, 'ai-sdlc-v48-successor-seal-v1');
  assert.equal(aggregate.status, 'verified');
  assert.equal(aggregate.self_excluded, true);
  assert.deepEqual(aggregate.predecessor, await recordFor(PREDECESSOR_PATH));
  assert.deepEqual(aggregate.inherited_v43_test_gates, INHERITED_V43_TEST_GATES);
  assert.deepEqual(aggregate.archived_test_gates, ARCHIVED_TEST_GATES);
  assert.deepEqual(aggregate.verification, {
    focused_runtime: { tests: 808, pass: 808, fail: 0 },
    full_package: {
      current: { tests: 1509, pass: 1509, fail: 0 },
      inherited_v43: {
        v40: { tests: 8, pass: 7, fail: 0, superseded: 1 },
        v41: { tests: 10, pass: 8, fail: 0, superseded: 2 },
        v42: { tests: 12, pass: 10, fail: 0, superseded: 2 },
      },
      v45: { tests: 18, pass: 16, fail: 0, superseded: 2 },
      v47: { tests: 43, pass: 42, fail: 0, superseded: 1 },
      executed: { tests: 1592, pass: 1592, fail: 0 },
    },
    predecessor_chain: {
      v38_through_v46: { tests: 110, pass: 103, fail: 0, superseded: 7 },
      v47: { tests: 43, pass: 42, fail: 0, superseded: 1 },
    },
    official_validators: {
      skills: 11,
      codex_plugin: 'pass',
      claude_plugin: 'pass',
      gemini_manifest: 'static_contract_pass_cli_unavailable',
    },
  });

  const expectedPaths = await successorSurface();
  assert.deepEqual(
    aggregate.files.map(({ path: relativePath }) => relativePath),
    expectedPaths,
  );
  for (const record of aggregate.files) {
    assert.deepEqual(Object.keys(record), ['path', 'sha256', 'byte_length']);
    assert.deepEqual(record, await recordFor(record.path));
    assert.equal((await stat(path.join(PACKAGE_ROOT, record.path))).isFile(), true);
  }
});
