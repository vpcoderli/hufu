import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ARCHIVED_TEST_GATES,
  INHERITED_V43_TEST_GATES,
  RETIRED_TEST_FILES,
} from './test-suite-policy.mjs';

const packageRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
);

function hash(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

async function recordFor(relativePath) {
  const bytes = await readFile(path.join(packageRoot, relativePath));
  return {
    path: relativePath,
    sha256: hash(bytes),
    byte_length: bytes.length,
  };
}

async function listRegularFiles(relativeRoot) {
  const absoluteRoot = path.join(packageRoot, relativeRoot);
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
  // Only two entries below are new this release, and both are hand-added
  // because no root loop reaches them: this window's plan and this generator
  // itself, the same self-inclusion every seal since v48 has carried.
  //
  // DEVIATION FROM THE PLAN+SPEC PRECEDENT, recorded deliberately. Every
  // successor seal from v48 through v51 hand-added its window's plan AND its
  // window's spec as a pair, so the sealed docs census advanced 10 -> 12 ->
  // 14 -> 16 with plans and specs always equal (5/5, 6/6, 7/7, 8/8). The v52
  // reseal window has NO new spec: it landed no new design, only the drift
  // batch that closed the v51 ledger (the ticked v51 plan and the decision-5
  // reconciliation inside the already-sealed portable-receipt spec) plus this
  // succession. So v52 advances the docs census 16 -> 17 by one plan alone,
  // leaving specs at 8. tests/contracts/ai-sdlc-v52-successor-seal.test.mjs
  // asserts that asymmetry directly rather than letting it pass as drift.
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
  for (const entry of await readdir(path.join(packageRoot, 'tests/contracts'))) {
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

const aggregate = {
  protocol: 'ai-sdlc-v52-successor-seal-v1',
  status: 'verified',
  self_excluded: true,
  predecessor: await recordFor(
    'test-results/skills/ai-sdlc-v51-successor-seal.json',
  ),
  inherited_v43_test_gates: INHERITED_V43_TEST_GATES,
  archived_test_gates: ARCHIVED_TEST_GATES,
  retired_test_files: RETIRED_TEST_FILES,
  verification: {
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
  },
  files: await Promise.all((await successorSurface()).map(recordFor)),
};

// The release_suite counts above are the per-batch numbers of the 0-fail
// `npm test` run measured immediately before this seal was generated
// (32 batches; current 1455; serial-gated v44 10; 30 gate batches 132;
// 7 retired files holding 13 tests out of execution). The gate batches and
// their two tests grew by one batch and two names over the v51 seal for a
// single reason: this release gated the v51 seal verifier itself, which left
// the current batch at 1455 by moving that file's four assertions out of it
// and re-admitting two of them as their own gated batch.

process.stdout.write(`${JSON.stringify(aggregate, null, 2)}\n`);
