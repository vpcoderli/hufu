# Writing Requirements Temporal v17 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Append a truthful temporal correction chain and produce one fresh v17 replay capture whose frozen inputs, internal timestamps, and filesystem mtimes all precede its recorded start.

**Architecture:** Preserve every v16 original byte and add two successor correction records: one supersedes the future-dated v15 correction, and one marks the v16 temporal contract invalid while preserving its capture. Upgrade only the current replay helper to authorize exact v17 snapshot identities, freeze it with the unchanged ten production inputs, then verify a one-read `Buffer`/`data:`-URL replay inside a complete isolated root.

**Tech Stack:** Node.js ESM, `node:test`, SHA-256, filesystem descriptor APIs, append-only JSON evidence.

---

### Task 1: Reproduce the temporal defect

**Files:**
- Create: `tests/contracts/writing-ai-requirements-temporal-corrections.test.mjs`
- Create: `docs/superpowers/plans/2026-07-28-writing-requirements-temporal-v17.md`

- [ ] **Step 1: Assert the known invalid ordering**

Read the old v15 correction and v16 invocation and assert:

```js
assert.ok(
  Date.parse(oldCorrection.recorded_at) >
    Date.parse(v16Invocation.recorded_started_at),
);
```

- [ ] **Step 2: Require both successor records**

Require exact hashes and lengths for the old v15 correction and all v16 originals. Require `metadata_status: "metadata_invalid"` on the v15 successor and `status: "temporal_contract_invalid"` with `capture_status: "valid"` on the v16 correction.

- [ ] **Step 3: Run RED**

Run:

```bash
node --test tests/contracts/writing-ai-requirements-temporal-corrections.test.mjs
```

Expected: FAIL with `ENOENT` for the new v15 successor correction.

### Task 2: Append truthful corrections

**Files:**
- Create: `test-results/skills/writing-ai-requirements-v15-replay-contract-correction-v2.json`
- Create: `test-results/skills/writing-ai-requirements-v16-temporal-contract-correction.json`
- Test: `tests/contracts/writing-ai-requirements-temporal-corrections.test.mjs`

- [ ] **Step 1: Record a real UTC timestamp for v15 correction-v2**

Run:

```bash
node -e 'console.log(new Date().toISOString())'
```

Immediately write that exact value, bind the 16 immutable v15 originals plus the old correction hash, and record that the old correction is metadata-invalid and superseded.

- [ ] **Step 2: Audit v15 correction-v2 timing**

Assert:

```js
oldCorrectionMtime <= Date.parse(v15CorrectionV2.recorded_at)
Date.parse(v15CorrectionV2.recorded_at) <= v15CorrectionV2Mtime
```

- [ ] **Step 3: Record and audit the v16 temporal correction**

Use a second real UTC timestamp, bind v16 evidence/invocation/request/result/raw, ten snapshots, verifier, and correction-v2, then assert its internal time is no later than its mtime.

- [ ] **Step 4: Run GREEN**

Run:

```bash
node --test tests/contracts/writing-ai-requirements-temporal-corrections.test.mjs
```

Expected: all temporal correction tests pass without changing any v16 original.

### Task 3: Upgrade current execution authority to v17

**Files:**
- Modify: `tests/unit/frozen-requirements-runtime.test.mjs`
- Modify: `tests/helpers/frozen-requirements-runtime.mjs`

- [ ] **Step 1: Write the v17 policy RED**

Assert versions 2 through 16 return `undefined`, exact v17 identities are accepted, and historical v16 paths are rejected.

- [ ] **Step 2: Run RED**

Run:

```bash
node --test tests/unit/frozen-requirements-runtime.test.mjs
```

Expected: failures show v16 remains authorized and v17 is absent.

- [ ] **Step 3: Implement the minimal v17-only policy**

Rename the trusted snapshot constants and paths from v16 to v17 while preserving all ten production hashes, generic fail-closed behavior, and lifecycle logic.

- [ ] **Step 4: Run GREEN**

Run the same unit command and expect all tests to pass.

### Task 4: Freeze and audit v17 pre-start inputs

**Files:**
- Create: `test-results/skills/snapshots/writing-ai-requirements-v17-*`
- Create: `test-results/skills/scenarios/writing-ai-requirements-v17-attempt-1.md`
- Create: `test-results/skills/requests/writing-ai-requirements-v17-attempt-1-request.md`
- Create: `test-results/skills/invocations/writing-ai-requirements-v17-attempt-1-invocation.json`

- [ ] **Step 1: Freeze exact bytes**

Copy the unchanged ten production inputs and the final helper into v17 snapshot paths. Do not edit production or helper after this point.

- [ ] **Step 2: Create scenario and exact-five request**

Require fork `none`, stable descriptor read, one verified `Buffer`, `data:`-URL import, full isolated-root decoy, exact-five output IDs, two authorized capture files, and a 71-byte final digest.

- [ ] **Step 3: Audit before assigning a start**

Hash all 15 pre-start records. Parse every pre-start `.json`; whenever a top-level `recorded_at` exists, require it to be no later than the eventual v17 start. Require every pre-start mtime to be earlier than that start.

- [ ] **Step 4: Create one tool-derived future boundary**

Generate a short buffered start from the real clock, finish the invocation before that boundary, re-audit all hashes/times, and do not mutate frozen inputs afterward.

### Task 5: Execute the only v17 evaluation

**Files:**
- Create by evaluator only: `test-results/skills/raw/writing-ai-requirements-v17-attempt-1-green.md`
- Create by evaluator only: `test-results/skills/results/writing-ai-requirements-v17-attempt-1-result.json`
- Create: `test-results/skills/writing-ai-requirements-v17.json`
- Create: `tests/contracts/writing-ai-requirements-v17-evidence.test.mjs`

- [ ] **Step 1: Run one fresh fork-none evaluator**

Send the frozen request to exactly one fresh evaluator after the recorded start and preserve its natural lifecycle.

- [ ] **Step 2: Require v17 evidence before writing it**

Add contract assertions for exact bindings, time ordering, internal `recorded_at` checks, stable one-read loading, isolated decoy execution, exact-five IDs, and final digest.

- [ ] **Step 3: Run evidence RED**

Run:

```bash
node --test tests/contracts/writing-ai-requirements-v17-evidence.test.mjs
```

Expected: FAIL because the v17 evidence file does not exist yet.

- [ ] **Step 4: Write evidence and run GREEN**

Bind the evaluator capture, both new corrections, all frozen files, policy version 17, and observed lifecycle. Re-run the contract and expect all tests to pass.

### Task 6: Verify and audit immutability

**Files:**
- Test: `tests/contracts/writing-ai-requirements-v17-evidence.test.mjs`
- Test: `tests/contracts/writing-ai-requirements-temporal-corrections.test.mjs`
- Test: `tests/unit/frozen-requirements-runtime.test.mjs`

- [ ] **Step 1: Run focused suites**

Run the temporal, v17, historical correction, semantic, requirements, and helper suites and record exact pass counts.

- [ ] **Step 2: Run full suite**

Run:

```bash
node --test tests/unit/*.test.mjs tests/contracts/*.test.mjs
```

Expected: only the five known future-skill `ENOENT` failures remain.

- [ ] **Step 3: Run final drift audit**

Verify every bound hash/length, unchanged v16 originals, helper/verifier equality, production/v17 snapshot equality, internal timestamp ordering, pre-start mtimes, exact-five artifacts, and policy set `{17}`.
