// Independent re-derivation is the point of this verifier: every helper below
// is its own copy. It shares no helper module with
// scripts/create-v50-successor-seal.mjs and never imports it; the only module
// either one imports is scripts/test-suite-policy.mjs, as in the v49 pair.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { lstat, readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  activeHistoricalTestPattern,
  ARCHIVED_TEST_GATES,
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
  'test-results/skills/ai-sdlc-v50-successor-seal.json',
);
const PREDECESSOR_PATH = 'test-results/skills/ai-sdlc-v49-successor-seal.json';
const RETIRED_SEAL_TEST = 'tests/contracts/ai-sdlc-v49-successor-seal.test.mjs';
const CAPTURE_EVIDENCE_TEST = 'tests/contracts/execution-delivery-skill-evidence.test.mjs';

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
    'scripts/create-v50-successor-seal.mjs',
    'scripts/generate-requirements-label-policy.mjs',
    'scripts/run-tests.mjs',
    'scripts/test-suite-policy.mjs',
    'docs/superpowers/plans/2026-08-10-ai-design-chain.md',
    'docs/superpowers/plans/2026-08-10-artifact-catalog-projection.md',
    'docs/superpowers/plans/2026-08-10-designing-ai-architecture.md',
    'docs/superpowers/plans/2026-08-10-plan-runtime-handoff.md',
    'docs/superpowers/plans/2026-08-11-execution-delivery-skills.md',
    'docs/superpowers/plans/2026-08-11-increment-track-and-grilling-protocol.md',
    'docs/superpowers/plans/2026-08-12-light-track-delivery-finalization.md',
    'docs/superpowers/specs/2026-08-10-ai-design-chain-design.md',
    'docs/superpowers/specs/2026-08-10-artifact-catalog-projection-design.md',
    'docs/superpowers/specs/2026-08-10-designing-ai-architecture-design.md',
    'docs/superpowers/specs/2026-08-10-plan-runtime-handoff-design.md',
    'docs/superpowers/specs/2026-08-11-execution-delivery-skills-design.md',
    'docs/superpowers/specs/2026-08-11-increment-track-and-grilling-protocol-design.md',
    'docs/superpowers/specs/2026-08-12-light-track-delivery-finalization-design.md',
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
      && entry !== 'ai-sdlc-v50-successor-seal.test.mjs'
    ) {
      paths.push(`tests/contracts/${entry}`);
    }
  }
  for (const { path: retiredPath } of RETIRED_TEST_FILES) paths.push(retiredPath);
  return [...new Set(paths)].sort();
}

function gateFor(relativePath) {
  const gates = [...INHERITED_V43_TEST_GATES, ...ARCHIVED_TEST_GATES]
    .filter(({ path: gatePath }) => gatePath === relativePath);
  assert.equal(gates.length, 1, `${relativePath} must carry exactly one gate`);
  return gates[0];
}

test('v50 retires the v49 seal by name and leaves its retirement machinery live', async () => {
  const gate = gateFor(RETIRED_SEAL_TEST);
  assert.deepEqual(gate, {
    path: RETIRED_SEAL_TEST,
    superseded_test_names: [
      'v49 binds the unchanged v48 seal and the exact current successor surface',
    ],
    expected_test_count: 5,
    reason: 'superseded by v50 surface seal',
  });

  // One gate entry per path is load-bearing, not stylistic: scripts/run-tests.mjs
  // runs a gated file once per entry with that entry's own pattern, so a second
  // entry would re-admit the very name this one supersedes.
  const source = await readFile(path.join(PACKAGE_ROOT, RETIRED_SEAL_TEST), 'utf8');
  const names = declaredTestNames(source);
  assert.equal(names.length, 5);
  const pattern = new RegExp(activeHistoricalTestPattern(gate, source));
  assert.deepEqual(names.filter((name) => pattern.test(name)), [
    'v49 registers exactly two whole-file retirements with stated version-death and evidence',
    'v49 retirement admission requires registered identity and an exact on-disk count',
    'v49 runner subtracts retired files and fails closed on absence or drift',
    'v49 gates still select historical assertions without emptying any file',
  ]);
});

test('v50 gates the two delivery captures without rewriting any recorded evidence', async () => {
  const gate = gateFor(CAPTURE_EVIDENCE_TEST);
  assert.equal(gate.expected_test_count, 10);
  assert.deepEqual(gate.superseded_test_names, [
    'designing-ai-architecture has hash-bound rubric-free captures with independently recomputed criteria',
    'designing-ai-components has hash-bound rubric-free captures with independently recomputed criteria',
    'designing-ai-implementation has hash-bound rubric-free captures with independently recomputed criteria',
    'designing-ai-tests has hash-bound rubric-free captures with independently recomputed criteria',
    'reviewing-ai-delivery has hash-bound rubric-free captures with independently recomputed criteria',
    'validating-ai-delivery has hash-bound rubric-free captures with independently recomputed criteria',
  ]);
  assert.match(gate.reason, /light-track delivery release/);
  assert.match(gate.reason, /recorded capture hashes are never rewritten/);

  const source = await readFile(path.join(PACKAGE_ROOT, CAPTURE_EVIDENCE_TEST), 'utf8');
  const pattern = new RegExp(activeHistoricalTestPattern(gate, source));
  assert.equal(declaredTestNames(source).filter((name) => pattern.test(name)).length, 4);

  // The captures went stale because Task 3 edited the SKILL sources, never
  // because evidence moved: every file the v49 seal recorded under
  // test-results/ is still byte-identical on disk today.
  const predecessor = JSON.parse(
    await readFile(path.join(PACKAGE_ROOT, PREDECESSOR_PATH), 'utf8'),
  );
  const recordedEvidence = predecessor.files.filter(
    ({ path: relativePath }) => relativePath.startsWith('test-results/'),
  );
  assert.ok(recordedEvidence.length > 0);
  for (const record of recordedEvidence) {
    assert.deepEqual(await recordFor(record.path), record, record.path);
  }
});

test('v50 adds one gate and forty-two supersessions over the v49 ledger', async () => {
  const predecessor = JSON.parse(
    await readFile(path.join(PACKAGE_ROOT, PREDECESSOR_PATH), 'utf8'),
  );
  const nameCount = (gates) => gates.reduce(
    (total, gate) => total + gate.superseded_test_names.length,
    0,
  );

  assert.deepEqual(INHERITED_V43_TEST_GATES, predecessor.inherited_v43_test_gates);
  assert.deepEqual(RETIRED_TEST_FILES, predecessor.retired_test_files);
  assert.equal(ARCHIVED_TEST_GATES.length, predecessor.archived_test_gates.length + 1);
  assert.equal(
    nameCount(ARCHIVED_TEST_GATES),
    nameCount(predecessor.archived_test_gates) + 42,
  );

  const before = new Set(predecessor.archived_test_gates.map(
    ({ path: gatePath }) => gatePath,
  ));
  assert.deepEqual(
    ARCHIVED_TEST_GATES
      .filter(({ path: gatePath }) => !before.has(gatePath))
      .map(({ path: gatePath }) => gatePath),
    [RETIRED_SEAL_TEST],
  );

  const priorNames = new Set(predecessor.archived_test_gates.flatMap(
    ({ superseded_test_names: supersededNames }) => supersededNames,
  ));
  assert.deepEqual(
    ARCHIVED_TEST_GATES
      .flatMap(({ superseded_test_names: supersededNames }) => supersededNames)
      .filter((name) => !priorNames.has(name)),
    [
      'v47 aggregate RED requires the parse-only refresher fixture API',
      'v47 aggregate RED requires the independent validator fixture API',
      'v47 aggregate VALIDATOR independently accepts the refresher derivation and returns a detached frozen receipt',
      'v47 aggregate VALIDATOR rejects aggregate shape order evidence count and failure mutations',
      'v47 aggregate VALIDATOR rejects negative zero in JSON numeric authority',
      'v47 aggregate VALIDATOR rejects raw and coordinated evidence authority mutations',
      'v47 aggregate VALIDATOR rejects a coordinated alternate source-tree seal authority',
      'v47 aggregate VALIDATOR rejects a coherently resealed artifact closure subset',
      'v47 aggregate VALIDATOR rejects coherently resealed manifest and pipeline semantic mutations',
      'v47 aggregate refresher and validator reject a coherently resealed forged TMPDIR identity',
      'v47 aggregate refresher and validator reject a coherently resealed nonempty TMPDIR claim',
      'v47 aggregate validator and refresher reject a coherently resealed 0755 TMPDIR claim',
      'v47 aggregate VALIDATOR accepts only the new aggregate for a genuine jointly content-bound TAP change',
      'v47 aggregate VALIDATOR directly accepts valid nested TAP and opaque YAML diagnostics',
      'v47 aggregate VALIDATOR directly rejects coordinated nested fence numeric phase tab and positive-TAP declarations',
      'v47 aggregate refresher and validator reject coordinated cancellation type record and command forgeries',
      'v47 aggregate VALIDATOR rejects coordinated cancellation event name metadata and order forgeries',
      'v47 aggregate VALIDATOR rejects Proxy and accessor graphs without observing traps',
      'v47 aggregate VALIDATOR rejects a root inode replacement before reading replacement bytes',
      'v47 aggregate REFRESHER derives a frozen aggregate from all exact ordered categories',
      'v47 aggregate REFRESHER derives synthetic current authority from unique null-runtime receipts',
      'v47 aggregate REFRESHER rejects split and forged synthetic current receipt authorities',
      'v47 aggregate REFRESHER rejects category membership order duplicate and hostile request graphs',
      'v47 aggregate REFRESHER rejects stale and contradictory receipt metadata',
      'v47 aggregate REFRESHER rejects transcript hash length TAP count and failure contradictions',
      'v47 aggregate REFRESHER independently reconstructs cancellation semantics from sealed sources',
      'v47 aggregate REFRESHER accepts nested node:test TAP outside the top-level plan',
      'v47 aggregate REFRESHER rejects ambiguous nested TAP scope structures',
      'v47 aggregate REFRESHER accepts fenced YAML diagnostics as opaque content',
      'v47 aggregate REFRESHER rejects unsafe numeric and phase pollution',
      'v47 aggregate REFRESHER rejects invalid YAML diagnostic fences',
      'v47 aggregate REFRESHER positive TAP categories fail closed on non-passing semantic summaries',
      'v47 aggregate REFRESHER changes derivation only for a coherent content-bound TAP change',
      'v47 aggregate REFRESHER validates production-shaped copy owned executable TMPDIR and structured probes',
      'v47 aggregate SPEC derives the exact self-excluded historical shape',
      'v47 aggregate SPEC guarded CLI validates closure and publishes atomically without overwrite',
      'v47 aggregate cleanup preserves a foreign output replacement during rollback',
      'v47 aggregate cleanup preserves a foreign temp replacement during final cleanup',
      'v47 aggregate CHRONOLOGY binds observed first33 seal mtime and final category time',
      'v49 binds the unchanged v48 seal and the exact current successor surface',
      'reviewing-ai-delivery has hash-bound rubric-free captures with independently recomputed criteria',
      'validating-ai-delivery has hash-bound rubric-free captures with independently recomputed criteria',
    ],
  );

  // No file may be both gated by name and retired whole.
  assert.equal(
    RETIRED_TEST_FILES.some(({ path: retiredPath }) => [
      ...INHERITED_V43_TEST_GATES, ...ARCHIVED_TEST_GATES,
    ].some((gate) => gate.path === retiredPath)),
    false,
  );
});

test('v50 keeps a tripwire that fires if the gated v47 host identity returns', async () => {
  // Recovery tripwire: the 39 v47 aggregate-evidence assertions are gated ONLY
  // because this host's mount id moved off the receipt-pinned device below. If
  // the original mount order is ever restored this assertion goes red, which is
  // the signal to un-gate those 39 names rather than leave live coverage hidden.
  const RECEIPT_PINNED_DEVICE = '16777229';
  const RECEIPT_PINNED_LAUNCHER = '/usr/local/bin/npx';
  let launcher;
  try {
    launcher = await lstat(RECEIPT_PINNED_LAUNCHER, { bigint: true });
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
    return; // Nothing pinned to observe here, so the drift cannot have reverted.
  }
  assert.notEqual(
    String(launcher.dev),
    RECEIPT_PINNED_DEVICE,
    'the v47 receipt device id is live again: un-gate the 39 host-identity-bound assertions',
  );
});

test('v50 binds the unchanged v49 seal and the exact current successor surface', async () => {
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
  assert.equal(aggregate.protocol, 'ai-sdlc-v50-successor-seal-v1');
  assert.equal(aggregate.status, 'verified');
  assert.equal(aggregate.self_excluded, true);
  assert.deepEqual(aggregate.predecessor, await recordFor(PREDECESSOR_PATH));
  assert.deepEqual(aggregate.inherited_v43_test_gates, INHERITED_V43_TEST_GATES);
  assert.deepEqual(aggregate.archived_test_gates, ARCHIVED_TEST_GATES);
  assert.deepEqual(aggregate.retired_test_files, RETIRED_TEST_FILES);
  // These figures are the real per-batch numbers of the 0-fail `npm test`
  // run measured immediately before seal generation, maintained here
  // independently of the generator's copy by deliberate convention.
  assert.deepEqual(aggregate.verification, {
    release_suite: {
      note: 'npm test measured immediately before this seal and its verifier existed',
      batches: 29,
      tests: 1593,
      pass: 1593,
      fail: 0,
      skipped: 0,
      current: { tests: 1462, pass: 1462, fail: 0 },
      serial_gated: {
        path: 'tests/contracts/writing-ai-requirements-v44-isolated-semantic-protocol.test.mjs',
        tests: 10,
        pass: 10,
        fail: 0,
      },
      gate_batches: { batches: 27, tests: 121, pass: 121, fail: 0 },
      retired_files: { files: 2, tests_not_executed: 8 },
    },
    gate_ledger: {
      inherited_v43_gates: 3,
      archived_gates: 25,
      superseded_test_names: 107,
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
  assert.equal(expectedPaths.includes(PREDECESSOR_PATH), false);
  assert.equal(
    expectedPaths.includes('tests/contracts/ai-sdlc-v50-successor-seal.test.mjs'),
    false,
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
