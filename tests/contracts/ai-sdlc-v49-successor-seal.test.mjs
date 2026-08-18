import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  activeHistoricalTestPattern,
  ARCHIVED_TEST_GATES,
  assertRetiredTestFile,
  declaredTestNames,
  INHERITED_V43_TEST_GATES,
  RETIRED_TEST_FILES,
} from '../../scripts/test-suite-policy.mjs';

const PACKAGE_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
);
const AGGREGATE_PATH = path.join(
  PACKAGE_ROOT,
  'test-results/skills/ai-sdlc-v49-successor-seal.json',
);
const PREDECESSOR_PATH = 'test-results/skills/ai-sdlc-v48-successor-seal.json';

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
    'policies/requirements-label-policy-v37.json',
    'scripts/artifact-graph.mjs',
    'scripts/create-v48-successor-seal.mjs',
    'scripts/create-v49-successor-seal.mjs',
    'scripts/generate-requirements-label-policy.mjs',
    'scripts/run-tests.mjs',
    'scripts/test-suite-policy.mjs',
    'docs/superpowers/plans/2026-08-10-ai-design-chain.md',
    'docs/superpowers/plans/2026-08-10-artifact-catalog-projection.md',
    'docs/superpowers/plans/2026-08-10-designing-ai-architecture.md',
    'docs/superpowers/plans/2026-08-10-plan-runtime-handoff.md',
    'docs/superpowers/plans/2026-08-11-execution-delivery-skills.md',
    'docs/superpowers/plans/2026-08-11-increment-track-and-grilling-protocol.md',
    'docs/superpowers/specs/2026-08-10-ai-design-chain-design.md',
    'docs/superpowers/specs/2026-08-10-artifact-catalog-projection-design.md',
    'docs/superpowers/specs/2026-08-10-designing-ai-architecture-design.md',
    'docs/superpowers/specs/2026-08-10-plan-runtime-handoff-design.md',
    'docs/superpowers/specs/2026-08-11-execution-delivery-skills-design.md',
    'docs/superpowers/specs/2026-08-11-increment-track-and-grilling-protocol-design.md',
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
      && entry !== 'ai-sdlc-v49-successor-seal.test.mjs'
    ) {
      paths.push(`tests/contracts/${entry}`);
    }
  }
  for (const { path: retiredPath } of RETIRED_TEST_FILES) paths.push(retiredPath);
  return [...new Set(paths)].sort();
}

test('v49 registers exactly two whole-file retirements with stated version-death and evidence', () => {
  assert.deepEqual(RETIRED_TEST_FILES, [
    {
      path: 'tests/contracts/writing-ai-requirements-v31-skill-examples.test.mjs',
      expected_test_count: 4,
      reason: 'version-dead under Requirements machine schema 3.8: every test either pins the literal 3.7 Skill text or composes a Skill example into a 3.7-era builder document and validates it against the live 3.8 runtime and schema',
      retirement_evidence: 'the per-name gate cannot retire a complete file, and the repoint that would keep these tests alive is impossible here: this file is byte-bound by the recorded v31 prestart audit, so changing its bytes fails a recorded sha256 and mtime that must never be rewritten',
    },
    {
      path: 'tests/contracts/writing-ai-requirements-v32-skill-examples.test.mjs',
      expected_test_count: 4,
      reason: 'version-dead under Requirements machine schema 3.8: every test either pins the literal 3.7 Skill text or composes a Skill example into a 3.7-era builder document and validates it against the live 3.8 runtime and schema',
      retirement_evidence: 'the per-name gate cannot retire a complete file, and the repoint that would keep these tests alive is impossible here: this file is byte-bound by the recorded v32 and v33 prestart audits, so changing its bytes fails recorded sha256 and mtime values that must never be rewritten',
    },
  ]);
  assert.equal(Object.isFrozen(RETIRED_TEST_FILES), true);
  for (const retirement of RETIRED_TEST_FILES) {
    assert.equal(Object.isFrozen(retirement), true);
    assert.deepEqual(Object.keys(retirement), [
      'path', 'expected_test_count', 'reason', 'retirement_evidence',
    ]);
  }
});

test('v49 retirement admission requires registered identity and an exact on-disk count', async () => {
  for (const retirement of RETIRED_TEST_FILES) {
    const absolute = path.join(PACKAGE_ROOT, retirement.path);
    assert.equal((await stat(absolute)).isFile(), true, retirement.path);
    const source = await readFile(absolute, 'utf8');
    const names = assertRetiredTestFile(retirement, source);
    assert.equal(names.length, retirement.expected_test_count);
    assert.deepEqual(names, declaredTestNames(source));
    assert.equal(new Set(names).size, names.length);

    assert.throws(
      () => assertRetiredTestFile({ ...retirement }, source),
      /Retired test file must be registered/,
      retirement.path,
    );
    assert.throws(
      () => assertRetiredTestFile(retirement, `${source}\ntest('extra', () => {});\n`),
      /Retired test file does not match its registered count/,
      retirement.path,
    );
  }
  assert.equal(
    RETIRED_TEST_FILES.some(
      ({ path: retiredPath }) => [
        ...INHERITED_V43_TEST_GATES, ...ARCHIVED_TEST_GATES,
      ].some((gate) => gate.path === retiredPath),
    ),
    false,
    'a file is either gated by name or retired whole, never both',
  );
});

test('v49 runner subtracts retired files and fails closed on absence or drift', async () => {
  const runner = await readFile(path.join(PACKAGE_ROOT, 'scripts/run-tests.mjs'), 'utf8');
  assert.match(runner, /RETIRED_TEST_FILES/);
  assert.match(runner, /assertRetiredTestFile/);
  assert.match(runner, /Retired test file is missing/);
  assert.match(runner, /!retiredPaths\.has\(file\)/);
  assert.match(runner, /--test-name-pattern=/);
  assert.doesNotMatch(runner, /--test-skip-pattern=/);
});

test('v49 gates still select historical assertions without emptying any file', async () => {
  for (const gate of [...INHERITED_V43_TEST_GATES, ...ARCHIVED_TEST_GATES]) {
    const source = await readFile(path.join(PACKAGE_ROOT, gate.path), 'utf8');
    const pattern = new RegExp(activeHistoricalTestPattern(gate, source));
    const names = declaredTestNames(source);
    assert.equal(names.length, gate.expected_test_count, gate.path);
    const active = names.filter((name) => pattern.test(name));
    assert.ok(active.length > 0, gate.path);
    for (const name of names) {
      assert.equal(
        pattern.test(name),
        !gate.superseded_test_names.includes(name),
        `${gate.path}:${name}`,
      );
    }
  }
});

test('v49 binds the unchanged v48 seal and the exact current successor surface', async () => {
  const aggregate = JSON.parse(await readFile(AGGREGATE_PATH, 'utf8'));
  assert.deepEqual(Object.keys(aggregate), [
    'protocol',
    'status',
    'self_excluded',
    'predecessor',
    'inherited_v43_test_gates',
    'archived_test_gates',
    'retired_test_files',
    'verification',
    'files',
  ]);
  assert.equal(aggregate.protocol, 'ai-sdlc-v49-successor-seal-v1');
  assert.equal(aggregate.status, 'verified');
  assert.equal(aggregate.self_excluded, true);
  assert.deepEqual(aggregate.predecessor, await recordFor(PREDECESSOR_PATH));
  assert.deepEqual(aggregate.inherited_v43_test_gates, INHERITED_V43_TEST_GATES);
  assert.deepEqual(aggregate.archived_test_gates, ARCHIVED_TEST_GATES);
  assert.deepEqual(aggregate.retired_test_files, RETIRED_TEST_FILES);
  assert.deepEqual(aggregate.verification, {
    release_suite: {
      note: 'npm test measured immediately before this seal and its verifier existed',
      batches: 28,
      tests: 1611,
      pass: 1611,
      fail: 0,
      skipped: 0,
      current: { tests: 1443, pass: 1443, fail: 0 },
      serial_gated: {
        path: 'tests/contracts/writing-ai-requirements-v44-isolated-semantic-protocol.test.mjs',
        tests: 10,
        pass: 10,
        fail: 0,
      },
      gate_batches: { batches: 26, tests: 158, pass: 158, fail: 0 },
      retired_files: { files: 2, tests_not_executed: 8 },
    },
    gate_ledger: {
      inherited_v43_gates: 3,
      archived_gates: 24,
      superseded_test_names: 65,
      retired_test_files: 2,
    },
    official_validators: {
      fixture_graph: 'pass',
      label_policy_generator: 'reports the 3.8 schema as stale by design; its v37 binding is byte-bound in five recorded prestart audits and its supersession is gated',
    },
  });

  const expectedPaths = await successorSurface();
  assert.deepEqual(
    aggregate.files.map(({ path: relativePath }) => relativePath),
    expectedPaths,
  );
  for (const { path: retiredPath } of RETIRED_TEST_FILES) {
    assert.ok(expectedPaths.includes(retiredPath), retiredPath);
  }
  for (const record of aggregate.files) {
    assert.deepEqual(Object.keys(record), ['path', 'sha256', 'byte_length']);
    assert.deepEqual(record, await recordFor(record.path));
    assert.equal((await stat(path.join(PACKAGE_ROOT, record.path))).isFile(), true);
  }
});
