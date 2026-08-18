# Writing Requirements Semantic v18 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Correct architecture-term/action pairing at conditional `and` boundaries and produce a fresh, append-only v18 replay capture without changing any v17 original.

**Architecture:** Split an architecture clause at `and` only when the immediately following conjunct contains its own compatible architecture action or an independent modal/negation predicate. Keep bare parallel objects in one clause so one positive or negative action continues to govern all of them. Bind the superseded v17 capture in a real-time semantic correction, authorize only exact v18 snapshots, and replay through the stable frozen verifier.

**Tech Stack:** Node.js ESM, `node:test`, filesystem descriptor APIs, SHA-256, append-only JSON evidence.

---

### Task 1: Prove conditional-conjunction semantics

**Files:**
- Create: `tests/contracts/writing-ai-requirements-v18-semantics.test.mjs`
- Test: `tests/unit/requirements.test.mjs`

- [ ] **Step 1: Define one seven-field matrix**

For every machine text field, require acceptance of independent double negatives and shared negative actions:

```js
[
  'Kafka cannot be used and PostgreSQL cannot store cancellation state',
  'PostgreSQL cannot store cancellation state and Kafka cannot be used',
  'Do not use Redis and Kafka',
  'Do not use Redis and Kafka and PostgreSQL',
]
```

Require rejection of shared positive actions and positive RHS predicates:

```js
[
  'Use Redis and Kafka',
  'Use Kafka and Redis and PostgreSQL',
  'Do not use Redis and route through Kafka',
  'Do not use Redis and Kafka and route through SQS',
]
```

- [ ] **Step 2: Exercise current and frozen v18 validators**

Run the same matrix first against `lib/requirements.mjs`, then against the validator returned by the v18 frozen runtime. The first assertion must fail on the reported double-negative sentence before any production edit.

- [ ] **Step 3: Run RED**

Run:

```bash
node --test tests/contracts/writing-ai-requirements-v18-semantics.test.mjs
```

Expected: current validator rejects `Kafka cannot be used and PostgreSQL cannot store cancellation state`.

### Task 2: Implement predicate-aware `and` splitting

**Files:**
- Modify: `lib/requirements.mjs`
- Test: `tests/contracts/writing-ai-requirements-v18-semantics.test.mjs`
- Test: `tests/unit/requirements.test.mjs`

- [ ] **Step 1: Classify one RHS conjunct**

Collect the terms and actions inside only the text between one `and` and the next. Return true when that conjunct contains a compatible architecture action or a term followed by an independent modal/negation predicate.

- [ ] **Step 2: Split only qualifying boundaries**

For `A and B and C`, test each immediate conjunct independently. Preserve `Do not use Redis and Kafka` as one clause; split before `route through SQS` in `Do not use Redis and Kafka and route through SQS`.

- [ ] **Step 3: Run current GREEN and regression suites**

Run:

```bash
node --test tests/unit/requirements.test.mjs tests/contracts/writing-ai-requirements-semantic.test.mjs
```

Expected: all existing clause-local probes plus the current half of the new matrix pass. The new frozen half may remain RED until v18 snapshots exist.

### Task 3: Append the v17 semantic correction

**Files:**
- Create: `test-results/skills/writing-ai-requirements-v17-semantic-contract-correction.json`
- Create: `tests/contracts/writing-ai-requirements-v17-semantic-correction.test.mjs`

- [ ] **Step 1: Write correction contract RED**

Require `capture_status: "valid"`, `status: "semantic_contract_superseded"`, the reviewed counterexample, and exact bindings for v17 evidence/invocation/request/result/raw, scenario, ten production snapshots, verifier, v15 correction-v2, and v16 temporal correction.

- [ ] **Step 2: Use real UTC and write once**

Run:

```bash
node -e 'console.log(new Date().toISOString())'
```

Write that exact `recorded_at`; immediately require predecessor mtime ≤ `recorded_at` ≤ correction mtime.

- [ ] **Step 3: Run correction GREEN**

Run the correction contract and rehash all 19 immutable v17 records.

### Task 4: Upgrade current execution authority to v18

**Files:**
- Modify: `tests/unit/frozen-requirements-runtime.test.mjs`
- Modify: `tests/helpers/frozen-requirements-runtime.mjs`

- [ ] **Step 1: Write policy RED**

Require versions 2–17 to return `undefined`, exact v18 identities to be accepted, and the new validator hash/length to be bound.

- [ ] **Step 2: Run RED**

Run the helper unit suite and observe v17 still authorized and v18 absent.

- [ ] **Step 3: Implement only v18**

Change snapshot paths and policy version to v18. Keep generic fail-closed behavior unchanged and update only identities whose production bytes changed.

- [ ] **Step 4: Run GREEN**

Run the helper unit suite and require all tests to pass.

### Task 5: Freeze and audit v18 inputs

**Files:**
- Create: `test-results/skills/snapshots/writing-ai-requirements-v18-*`
- Create: `test-results/skills/scenarios/writing-ai-requirements-v18-attempt-1.md`
- Create: `test-results/skills/requests/writing-ai-requirements-v18-attempt-1-request.md`
- Create: `test-results/skills/invocations/writing-ai-requirements-v18-attempt-1-invocation.json`

- [ ] **Step 1: Freeze ten production inputs plus verifier**

Copy exact production bytes and final helper. Do not edit production or helper afterward.

- [ ] **Step 2: Complete frozen semantic GREEN**

Run `writing-ai-requirements-v18-semantics.test.mjs`; require the exact seven-field matrix to pass through both current and frozen v18 validators.

- [ ] **Step 3: Create request and invocation**

Require fork `none`, exact-five output, 71-byte final, stable one-read Buffer/data-URL verifier loading, isolated decoy, v17 semantic correction, and top-level internal `recorded_at` checks for every prestart JSON.

- [ ] **Step 4: Audit before start**

Require all request/correction/scenario/snapshot/verifier hashes, lengths, mtimes, and internal timestamps to precede a short tool-derived recorded start. Any drift requires a new version.

### Task 6: Capture and prove v18

**Files:**
- Create by evaluator only: `test-results/skills/raw/writing-ai-requirements-v18-attempt-1-green.md`
- Create by evaluator only: `test-results/skills/results/writing-ai-requirements-v18-attempt-1-result.json`
- Create: `test-results/skills/writing-ai-requirements-v18.json`
- Create: `tests/contracts/writing-ai-requirements-v18-evidence.test.mjs`

- [ ] **Step 1: Run the only fresh fork-none evaluator**

Start after the audited boundary; preserve the evaluator’s natural raw/result bytes and exact digest final.

- [ ] **Step 2: Run evidence RED**

Require the missing v18 evidence file after raw/result exist.

- [ ] **Step 3: Write evidence and run GREEN**

Bind the semantic correction, all prestart inputs, current/frozen semantic matrix, policy `{18}`, stable verifier, exact-five lifecycle, and complete time chain.

### Task 7: Final verification

**Files:**
- Test: `tests/contracts/writing-ai-requirements-v18-semantics.test.mjs`
- Test: `tests/contracts/writing-ai-requirements-v18-evidence.test.mjs`
- Test: `tests/contracts/writing-ai-requirements-v17-semantic-correction.test.mjs`

- [ ] **Step 1: Run focused suites**

Require semantic, correction, v14–v18 evidence, requirements, and helper suites to pass.

- [ ] **Step 2: Run full suite**

Run:

```bash
node --test tests/unit/*.test.mjs tests/contracts/*.test.mjs
```

Expected: only the five known future-Skill `ENOENT` failures remain.

- [ ] **Step 3: Run drift audit**

Require all v17 originals unchanged, current/frozen semantic matrices identical, production/v18 snapshots equal, helper/verifier equal, policy `{18}`, Skill ≤700 words, exact-five IDs, 71-byte final, and truthful internal/external time ordering.
