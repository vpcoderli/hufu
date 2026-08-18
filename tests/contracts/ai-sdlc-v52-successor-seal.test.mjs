// Independent re-derivation is the point of this verifier: every helper below
// is its own copy. It shares no helper module with
// scripts/create-v52-successor-seal.mjs and never imports it; the only module
// either one imports is scripts/test-suite-policy.mjs, as in the v49, v50 and
// v51 pairs.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, readdir, stat } from 'node:fs/promises';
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
  'test-results/skills/ai-sdlc-v52-successor-seal.json',
);
const AGGREGATE_RELATIVE_PATH = 'test-results/skills/ai-sdlc-v52-successor-seal.json';
const PREDECESSOR_PATH = 'test-results/skills/ai-sdlc-v51-successor-seal.json';
const RETIRED_SEAL_TEST = 'tests/contracts/ai-sdlc-v51-successor-seal.test.mjs';
const RESEALED_DRIFT_RECORDS = [
  'README.md',
  'docs/superpowers/plans/2026-08-13-v51-evidence-portability.md',
  'docs/superpowers/specs/2026-08-13-portable-receipt-recording-design.md',
];
const WINDOW_PLAN = 'docs/superpowers/plans/2026-08-18-v52-reseal.md';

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
    'policies/requirements-label-policy-v38.json',
    'scripts/artifact-graph.mjs',
    'scripts/create-v48-successor-seal.mjs',
    'scripts/create-v49-successor-seal.mjs',
    'scripts/create-v50-successor-seal.mjs',
    'scripts/create-v51-successor-seal.mjs',
    'scripts/create-v52-successor-seal.mjs',
    'scripts/generate-requirements-label-policy.mjs',
    'scripts/record-portable-receipts.mjs',
    'scripts/run-tests.mjs',
    'scripts/test-suite-policy.mjs',
    'docs/superpowers/plans/2026-08-10-ai-design-chain.md',
    'docs/superpowers/plans/2026-08-10-artifact-catalog-projection.md',
    'docs/superpowers/plans/2026-08-10-designing-ai-architecture.md',
    'docs/superpowers/plans/2026-08-10-plan-runtime-handoff.md',
    'docs/superpowers/plans/2026-08-11-execution-delivery-skills.md',
    'docs/superpowers/plans/2026-08-11-increment-track-and-grilling-protocol.md',
    'docs/superpowers/plans/2026-08-12-light-track-delivery-finalization.md',
    'docs/superpowers/plans/2026-08-13-v51-evidence-portability.md',
    'docs/superpowers/plans/2026-08-18-v52-reseal.md',
    'docs/superpowers/specs/2026-08-10-ai-design-chain-design.md',
    'docs/superpowers/specs/2026-08-10-artifact-catalog-projection-design.md',
    'docs/superpowers/specs/2026-08-10-designing-ai-architecture-design.md',
    'docs/superpowers/specs/2026-08-10-plan-runtime-handoff-design.md',
    'docs/superpowers/specs/2026-08-11-execution-delivery-skills-design.md',
    'docs/superpowers/specs/2026-08-11-increment-track-and-grilling-protocol-design.md',
    'docs/superpowers/specs/2026-08-12-light-track-delivery-finalization-design.md',
    'docs/superpowers/specs/2026-08-13-portable-receipt-recording-design.md',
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
      && entry !== 'ai-sdlc-v52-successor-seal.test.mjs'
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

async function predecessorSeal() {
  return JSON.parse(
    await readFile(path.join(PACKAGE_ROOT, PREDECESSOR_PATH), 'utf8'),
  );
}

const docsIn = (relativePaths) => relativePaths.filter(
  (relativePath) => relativePath.startsWith('docs/'),
);
const plansIn = (relativePaths) => relativePaths.filter(
  (relativePath) => relativePath.startsWith('docs/superpowers/plans/'),
);
const specsIn = (relativePaths) => relativePaths.filter(
  (relativePath) => relativePath.startsWith('docs/superpowers/specs/'),
);

test('v52 retires the v51 seal by name and leaves its evidence assertions live', async () => {
  const gate = gateFor(RETIRED_SEAL_TEST);
  const { reason, ...registration } = gate;
  assert.deepEqual(registration, {
    path: RETIRED_SEAL_TEST,
    superseded_test_names: [
      'v51 advances the v50 ledger by two gates six supersessions and five retirements',
      'v51 binds the unchanged v50 seal and the exact current successor surface',
    ],
    expected_test_count: 4,
  });
  // The reason's exact bytes need no literal copy here: scripts/test-suite-policy.mjs
  // is itself a sealed record of this seal, so the surface assertion below binds
  // them. What this assertion owns is that the stated cause is the v52 seal and
  // that the reason names the resealed spec and the untouched evidence.
  assert.match(reason, /^superseded by v52 surface seal\./);
  assert.match(
    reason,
    /docs\/superpowers\/specs\/2026-08-13-portable-receipt-recording-design\.md/,
  );
  assert.match(reason, /still byte-identical on disk/);

  // One gate entry per path is load-bearing, not stylistic: scripts/run-tests.mjs
  // runs a gated file once per entry with that entry's own pattern, so a second
  // entry would re-admit the very names this one supersedes.
  const source = await readFile(path.join(PACKAGE_ROOT, RETIRED_SEAL_TEST), 'utf8');
  const names = declaredTestNames(source);
  assert.equal(names.length, 4);
  const pattern = new RegExp(activeHistoricalTestPattern(gate, source));
  assert.deepEqual(names.filter((name) => pattern.test(name)), [
    'v51 retires the v50 seal by name and leaves its evidence assertion live',
    'v51 adds portable evidence without rewriting any byte the v50 seal recorded',
  ]);
});

test('v52 reseals three drifted documents and rewrites no recorded evidence', async () => {
  const predecessor = await predecessorSeal();
  assert.equal(predecessor.files.length, 251);

  // Re-derive the drift set rather than trusting the handoff: every record the
  // v51 seal bound is re-hashed live, and the set that moved must be exactly
  // the three documents this window resealed plus the one file this window's
  // own gate edit changed.
  const drifted = [];
  for (const record of predecessor.files) {
    const live = await recordFor(record.path);
    if (live.sha256 !== record.sha256 || live.byte_length !== record.byte_length) {
      drifted.push(record.path);
    }
  }
  assert.deepEqual(drifted, [
    ...RESEALED_DRIFT_RECORDS,
    'scripts/test-suite-policy.mjs',
  ]);

  // Recorded evidence is immutable and this window rewrote none of it: not one
  // of the v51 seal's test-results/ records moved, and the single evidence file
  // this window added is the v52 seal itself, which no seal records.
  const recordedEvidence = predecessor.files.filter(
    ({ path: relativePath }) => relativePath.startsWith('test-results/'),
  );
  assert.ok(recordedEvidence.length > 0);
  for (const record of recordedEvidence) {
    assert.deepEqual(await recordFor(record.path), record, record.path);
  }
  assert.deepEqual(
    drifted.filter((relativePath) => relativePath.startsWith('test-results/')),
    [],
  );

  // The three resealed documents are bound at their live bytes, closing the
  // v51 drift ledger this window opened against.
  const aggregate = JSON.parse(await readFile(AGGREGATE_PATH, 'utf8'));
  const sealed = new Map(aggregate.files.map((record) => [record.path, record]));
  for (const relativePath of RESEALED_DRIFT_RECORDS) {
    assert.deepEqual(sealed.get(relativePath), await recordFor(relativePath), relativePath);
    assert.notDeepEqual(
      sealed.get(relativePath),
      predecessor.files.find(({ path: recordPath }) => recordPath === relativePath),
      relativePath,
    );
  }
});

test('v52 advances the v51 ledger by one gate two supersessions and no retirements', async () => {
  const predecessor = await predecessorSeal();
  const nameCount = (gates) => gates.reduce(
    (total, gate) => total + gate.superseded_test_names.length,
    0,
  );

  assert.deepEqual(INHERITED_V43_TEST_GATES, predecessor.inherited_v43_test_gates);
  assert.equal(ARCHIVED_TEST_GATES.length, predecessor.archived_test_gates.length + 1);
  assert.equal(
    nameCount(ARCHIVED_TEST_GATES),
    nameCount(predecessor.archived_test_gates) + 2,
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
      'v51 advances the v50 ledger by two gates six supersessions and five retirements',
      'v51 binds the unchanged v50 seal and the exact current successor surface',
    ],
  );

  // Whole-file retirement is the ledger's other exit and this release did not
  // use it: the seven entries the v51 seal recorded survive byte-for-byte and
  // none was added, because the per-name gate above was sufficient.
  assert.deepEqual(RETIRED_TEST_FILES, predecessor.retired_test_files);
  assert.equal(RETIRED_TEST_FILES.length, 7);

  // No file may be both gated by name and retired whole.
  assert.equal(
    RETIRED_TEST_FILES.some(({ path: retiredPath }) => [
      ...INHERITED_V43_TEST_GATES, ...ARCHIVED_TEST_GATES,
    ].some((gate) => gate.path === retiredPath)),
    false,
  );

  // Docs census: every seal from v48 through v51 added its window's plan and
  // its window's spec together, advancing 10 -> 12 -> 14 -> 16 with plans and
  // specs always equal. v52 deliberately breaks that symmetry — this window
  // landed no new design, so it seals one new plan and no new spec, taking the
  // census 16 -> 17 with plans 9 and specs still 8.
  const predecessorDocs = docsIn(predecessor.files.map(({ path: p }) => p));
  const successorDocs = docsIn(await successorSurface());
  assert.equal(predecessorDocs.length, 16);
  assert.equal(successorDocs.length, 17);
  const priorDocs = new Set(predecessorDocs);
  assert.deepEqual(
    successorDocs.filter((relativePath) => !priorDocs.has(relativePath)),
    [WINDOW_PLAN],
  );
  assert.equal(plansIn(predecessorDocs).length, 8);
  assert.equal(plansIn(successorDocs).length, 9);
  assert.deepEqual(specsIn(successorDocs), specsIn(predecessorDocs));
});

test('v52 binds the unchanged v51 seal and the exact current successor surface', async () => {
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
  assert.equal(aggregate.protocol, 'ai-sdlc-v52-successor-seal-v1');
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
      batches: 32,
      tests: 1597,
      pass: 1597,
      fail: 0,
      skipped: 0,
      current: { tests: 1455, pass: 1455, fail: 0 },
      serial_gated: {
        path: 'tests/contracts/writing-ai-requirements-v44-isolated-semantic-protocol.test.mjs',
        tests: 10,
        pass: 10,
        fail: 0,
      },
      gate_batches: { batches: 30, tests: 132, pass: 132, fail: 0 },
      retired_files: { files: 7, tests_not_executed: 13 },
    },
    gate_ledger: {
      inherited_v43_gates: 3,
      archived_gates: 28,
      superseded_test_names: 115,
      retired_test_files: 7,
    },
    official_validators: {
      fixture_graph: 'pass',
      label_policy_generator: 'node scripts/generate-requirements-label-policy.mjs --check exits 0 against policies/requirements-label-policy-v38.json; the v37 bindings it was released from are recorded in the supersession chain under test-results/skills/receipts-superseded-sources/ and no recorded byte was rewritten',
    },
  });
  // The recorded gate ledger is the run's own census, re-derived here from the
  // live policy module rather than restated.
  assert.equal(
    aggregate.verification.gate_ledger.inherited_v43_gates,
    INHERITED_V43_TEST_GATES.length,
  );
  assert.equal(
    aggregate.verification.gate_ledger.archived_gates,
    ARCHIVED_TEST_GATES.length,
  );
  assert.equal(
    aggregate.verification.gate_ledger.superseded_test_names,
    [...INHERITED_V43_TEST_GATES, ...ARCHIVED_TEST_GATES].reduce(
      (total, gate) => total + gate.superseded_test_names.length,
      0,
    ),
  );
  assert.equal(
    aggregate.verification.gate_ledger.retired_test_files,
    RETIRED_TEST_FILES.length,
  );
  assert.equal(
    aggregate.verification.release_suite.retired_files.tests_not_executed,
    RETIRED_TEST_FILES.reduce(
      (total, retirement) => total + retirement.expected_test_count,
      0,
    ),
  );
  // The gated batches are one per registered gate, less the one gate whose file
  // the serial list already runs on its own.
  assert.equal(
    aggregate.verification.release_suite.gate_batches.batches,
    INHERITED_V43_TEST_GATES.length + ARCHIVED_TEST_GATES.length - 1,
  );

  const expectedPaths = await successorSurface();
  assert.deepEqual(
    aggregate.files.map(({ path: relativePath }) => relativePath),
    expectedPaths,
  );

  // Self-exclusion: neither this verifier, nor the seal it reads, nor the
  // predecessor it binds may appear among the records it re-derives.
  assert.equal(expectedPaths.includes(PREDECESSOR_PATH), false);
  assert.equal(expectedPaths.includes(AGGREGATE_RELATIVE_PATH), false);
  assert.equal(
    expectedPaths.includes('tests/contracts/ai-sdlc-v52-successor-seal.test.mjs'),
    false,
  );
  // Self-inclusion of the generator, and admission of the seal test this
  // release retired, are both required.
  assert.equal(
    expectedPaths.includes('scripts/create-v52-successor-seal.mjs'),
    true,
  );
  assert.equal(expectedPaths.includes(RETIRED_SEAL_TEST), true);
  assert.equal(expectedPaths.includes(WINDOW_PLAN), true);
  for (const { path: retiredPath } of RETIRED_TEST_FILES) {
    assert.ok(expectedPaths.includes(retiredPath), retiredPath);
  }

  // The surface advance over the v51 seal is exactly three paths and no
  // removals: this window's plan, this window's generator, and the v51 seal
  // verifier that v51 could not record because it excluded itself.
  const predecessor = await predecessorSeal();
  const priorPaths = new Set(predecessor.files.map(({ path: p }) => p));
  assert.deepEqual(
    expectedPaths.filter((relativePath) => !priorPaths.has(relativePath)),
    [
      WINDOW_PLAN,
      'scripts/create-v52-successor-seal.mjs',
      RETIRED_SEAL_TEST,
    ].sort(),
  );
  const currentPaths = new Set(expectedPaths);
  assert.deepEqual(
    [...priorPaths].filter((relativePath) => !currentPaths.has(relativePath)),
    [],
  );

  for (const record of aggregate.files) {
    assert.deepEqual(Object.keys(record), ['path', 'sha256', 'byte_length']);
    assert.deepEqual(record, await recordFor(record.path));
    assert.equal((await stat(path.join(PACKAGE_ROOT, record.path))).isFile(), true);
  }
});
