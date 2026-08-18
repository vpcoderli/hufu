// Independent re-derivation is the point of this verifier: every helper below
// is its own copy. It shares no helper module with
// scripts/create-v53-successor-seal.mjs and never imports it; the only module
// either one imports is scripts/test-suite-policy.mjs, as in the v49, v50, v51
// and v52 pairs.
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
  SERIAL_CURRENT_TEST_PATHS,
} from '../../scripts/test-suite-policy.mjs';

const PACKAGE_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
);
const AGGREGATE_PATH = path.join(
  PACKAGE_ROOT,
  'test-results/skills/ai-sdlc-v53-successor-seal.json',
);
const AGGREGATE_RELATIVE_PATH = 'test-results/skills/ai-sdlc-v53-successor-seal.json';
const PREDECESSOR_PATH = 'test-results/skills/ai-sdlc-v52-successor-seal.json';
const RETIRED_SEAL_TEST = 'tests/contracts/ai-sdlc-v52-successor-seal.test.mjs';
// The ten records the Hufu rename batch moved. The eleventh drifted record,
// scripts/test-suite-policy.mjs, is this window's own gate edit and is named
// separately below so the two causes never blur into one list.
const RENAMED_DRIFT_RECORDS = [
  '.claude-plugin/plugin.json',
  '.codex-plugin/plugin.json',
  'PROJECT.md',
  'README.md',
  'docs/superpowers/plans/2026-08-18-v52-reseal.md',
  'gemini-extension.json',
  'package-lock.json',
  'package.json',
  'tests/contracts/cross-runtime-adapters.test.mjs',
  'tests/unit/bounded-command.test.mjs',
];
const GATE_EDIT_RECORD = 'scripts/test-suite-policy.mjs';
const WINDOW_PLAN = 'docs/superpowers/plans/2026-08-18-v53-hufu-rename.md';
const WINDOW_GENERATOR = 'scripts/create-v53-successor-seal.mjs';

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
    'scripts/create-v53-successor-seal.mjs',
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
    'docs/superpowers/plans/2026-08-18-v53-hufu-rename.md',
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
      && entry !== 'ai-sdlc-v53-successor-seal.test.mjs'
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

test('v53 retires the v52 seal by name and leaves its gate-registration assertion live', async () => {
  const gate = gateFor(RETIRED_SEAL_TEST);
  const { reason, ...registration } = gate;
  assert.deepEqual(registration, {
    path: RETIRED_SEAL_TEST,
    superseded_test_names: [
      'v52 reseals three drifted documents and rewrites no recorded evidence',
      'v52 advances the v51 ledger by one gate two supersessions and no retirements',
      'v52 binds the unchanged v51 seal and the exact current successor surface',
    ],
    expected_test_count: 4,
  });
  // The reason's exact bytes need no literal copy here: scripts/test-suite-policy.mjs
  // is itself a sealed record of this seal, so the surface assertion below binds
  // them. What this assertion owns is that the stated cause is the v53 seal and
  // that the reason names the plan-tick drift and the surviving assertion.
  assert.match(reason, /^superseded by v53 surface seal\./);
  assert.match(
    reason,
    /docs\/superpowers\/plans\/2026-08-18-v52-reseal\.md/,
  );
  assert.match(reason, /stays live and is not superseded/);

  // One gate entry per path is load-bearing, not stylistic: scripts/run-tests.mjs
  // runs a gated file once per entry with that entry's own pattern, so a second
  // entry would re-admit the very names this one supersedes.
  const source = await readFile(path.join(PACKAGE_ROOT, RETIRED_SEAL_TEST), 'utf8');
  const names = declaredTestNames(source);
  assert.equal(names.length, 4);
  const pattern = new RegExp(activeHistoricalTestPattern(gate, source));
  assert.deepEqual(names.filter((name) => pattern.test(name)), [
    'v52 retires the v51 seal by name and leaves its evidence assertions live',
  ]);
});

test('v53 reseals the renamed surface and rewrites no recorded evidence', async () => {
  const predecessor = await predecessorSeal();
  assert.equal(predecessor.files.length, 254);

  // Re-derive the drift set rather than trusting the handoff: every record the
  // v52 seal bound is re-hashed live, and the set that moved must be exactly
  // the ten records the rename batch renamed plus the one file this window's
  // own gate edit changed. The two causes are kept as separate literals and
  // sorted here, because the gate edit lands mid-sequence rather than last.
  const drifted = [];
  for (const record of predecessor.files) {
    const live = await recordFor(record.path);
    if (live.sha256 !== record.sha256 || live.byte_length !== record.byte_length) {
      drifted.push(record.path);
    }
  }
  assert.deepEqual(drifted, [...RENAMED_DRIFT_RECORDS, GATE_EDIT_RECORD].sort());

  // Byte length alone would miss one of them: ticking the v52 plan's checkboxes
  // rewrote `- [ ]` as `- [x]`, which is length-preserving, so only the sha256
  // half of the comparison above catches that record.
  const tickedPlan = 'docs/superpowers/plans/2026-08-18-v52-reseal.md';
  const sealedTickedPlan = predecessor.files.find(
    ({ path: recordPath }) => recordPath === tickedPlan,
  );
  const liveTickedPlan = await recordFor(tickedPlan);
  assert.equal(liveTickedPlan.byte_length, sealedTickedPlan.byte_length);
  assert.notEqual(liveTickedPlan.sha256, sealedTickedPlan.sha256);

  // Recorded evidence is immutable and this window rewrote none of it: not one
  // of the v52 seal's test-results/ records moved, and the single evidence file
  // this window added is the v53 seal itself, which no seal records.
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

  // The eleven drifted records are bound at their live bytes, closing the v52
  // drift ledger this window opened against.
  const aggregate = JSON.parse(await readFile(AGGREGATE_PATH, 'utf8'));
  const sealed = new Map(aggregate.files.map((record) => [record.path, record]));
  for (const relativePath of [...RENAMED_DRIFT_RECORDS, GATE_EDIT_RECORD]) {
    assert.deepEqual(sealed.get(relativePath), await recordFor(relativePath), relativePath);
    assert.notDeepEqual(
      sealed.get(relativePath),
      predecessor.files.find(({ path: recordPath }) => recordPath === relativePath),
      relativePath,
    );
  }
});

test('v53 advances the v52 ledger by one gate three supersessions and no retirements', async () => {
  const predecessor = await predecessorSeal();
  const nameCount = (gates) => gates.reduce(
    (total, gate) => total + gate.superseded_test_names.length,
    0,
  );

  assert.deepEqual(INHERITED_V43_TEST_GATES, predecessor.inherited_v43_test_gates);
  assert.equal(ARCHIVED_TEST_GATES.length, predecessor.archived_test_gates.length + 1);
  assert.equal(
    nameCount(ARCHIVED_TEST_GATES),
    nameCount(predecessor.archived_test_gates) + 3,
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
      'v52 reseals three drifted documents and rewrites no recorded evidence',
      'v52 advances the v51 ledger by one gate two supersessions and no retirements',
      'v52 binds the unchanged v51 seal and the exact current successor surface',
    ],
  );

  // Whole-file retirement is the ledger's other exit and this release did not
  // use it: the seven entries the v52 seal recorded survive byte-for-byte and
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

  // Docs census: v48 through v51 each added their window's plan and spec
  // together, keeping plans and specs equal. v52 broke that symmetry with a
  // reseal window that landed no new design, and v53 repeats the deviation for
  // the same reason — the Hufu rename is a brand pass, not a design, so it
  // seals one new plan and no new spec. Both endpoints are derived from the
  // predecessor rather than restated, so this holds as N -> N + 1 whatever the
  // census reads: the only new doc is this window's plan, plans advance by one,
  // and the sealed spec list is unchanged.
  const predecessorDocs = docsIn(predecessor.files.map(({ path: p }) => p));
  const successorDocs = docsIn(await successorSurface());
  assert.equal(successorDocs.length, predecessorDocs.length + 1);
  const priorDocs = new Set(predecessorDocs);
  assert.deepEqual(
    successorDocs.filter((relativePath) => !priorDocs.has(relativePath)),
    [WINDOW_PLAN],
  );
  assert.equal(
    plansIn(successorDocs).length,
    plansIn(predecessorDocs).length + 1,
  );
  assert.deepEqual(specsIn(successorDocs), specsIn(predecessorDocs));
});

test('v53 binds the unchanged v52 seal and the exact current successor surface', async () => {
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
  assert.equal(aggregate.protocol, 'ai-sdlc-v53-successor-seal-v1');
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
      batches: 33,
      tests: 1598,
      pass: 1598,
      fail: 0,
      skipped: 0,
      current: { tests: 1455, pass: 1455, fail: 0 },
      serial_gated: {
        path: 'tests/contracts/writing-ai-requirements-v44-isolated-semantic-protocol.test.mjs',
        tests: 10,
        pass: 10,
        fail: 0,
      },
      gate_batches: { batches: 31, tests: 133, pass: 133, fail: 0 },
      retired_files: { files: 7, tests_not_executed: 13 },
    },
    gate_ledger: {
      inherited_v43_gates: 3,
      archived_gates: 29,
      superseded_test_names: 118,
      retired_test_files: 7,
    },
    official_validators: {
      fixture_graph: 'pass',
      label_policy_generator: 'node scripts/generate-requirements-label-policy.mjs --check exits 0 against policies/requirements-label-policy-v38.json; the v37 bindings it was released from are recorded in the supersession chain under test-results/skills/receipts-superseded-sources/ and no recorded byte was rewritten',
    },
  });
  // The three bands must account for the whole run, or the sealed aggregate is
  // internally inconsistent whatever the individual figures say.
  const suite = aggregate.verification.release_suite;
  assert.equal(
    suite.current.tests + suite.serial_gated.tests + suite.gate_batches.tests,
    suite.tests,
  );
  assert.equal(suite.tests, suite.pass);
  assert.equal(suite.fail, 0);
  assert.equal(
    1 + 1 + suite.gate_batches.batches,
    suite.batches,
  );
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
  // The gated batches are one per registered gate, LESS the gates whose files
  // scripts/run-tests.mjs already runs from SERIAL_CURRENT_TEST_PATHS: that
  // loop `continue`s past any gate whose path is serial, because a serial path
  // keeps its own isolated invocation and the gate only narrows which of its
  // assertions apply. The v52 seal asserted this as the literal `gates - 1`;
  // that release's review flagged the literal as a forward-copy hazard, correct
  // only while exactly one gated file happens to be serial and silently wrong
  // the day a second one is. So the overlap is computed from the exported
  // serial list here instead of carried forward as arithmetic.
  const gatePaths = new Set(
    [...INHERITED_V43_TEST_GATES, ...ARCHIVED_TEST_GATES].map(
      ({ path: gatePath }) => gatePath,
    ),
  );
  const serialGatedOverlap = SERIAL_CURRENT_TEST_PATHS.filter(
    (relativePath) => gatePaths.has(relativePath),
  );
  assert.equal(
    aggregate.verification.release_suite.gate_batches.batches,
    INHERITED_V43_TEST_GATES.length
      + ARCHIVED_TEST_GATES.length
      - serialGatedOverlap.length,
  );
  // The band the overlap accounts for is the one the seal records by path, so
  // the recorded serial batch must be a serial path in the live policy module.
  assert.ok(
    SERIAL_CURRENT_TEST_PATHS.includes(
      aggregate.verification.release_suite.serial_gated.path,
    ),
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
    expectedPaths.includes('tests/contracts/ai-sdlc-v53-successor-seal.test.mjs'),
    false,
  );
  // Self-inclusion of the generator, and admission of the seal test this
  // release retired, are both required.
  assert.equal(expectedPaths.includes(WINDOW_GENERATOR), true);
  assert.equal(expectedPaths.includes(RETIRED_SEAL_TEST), true);
  assert.equal(expectedPaths.includes(WINDOW_PLAN), true);
  for (const { path: retiredPath } of RETIRED_TEST_FILES) {
    assert.ok(expectedPaths.includes(retiredPath), retiredPath);
  }

  // The surface advance over the v52 seal is exactly three paths and no
  // removals: this window's plan, this window's generator, and the v52 seal
  // verifier that v52 could not record because it excluded itself.
  const predecessor = await predecessorSeal();
  const priorPaths = new Set(predecessor.files.map(({ path: p }) => p));
  assert.deepEqual(
    expectedPaths.filter((relativePath) => !priorPaths.has(relativePath)),
    [
      WINDOW_PLAN,
      WINDOW_GENERATOR,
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
