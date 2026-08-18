# writing-ai-requirements v36 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make policy validation descriptor-safe and preserve independently replayable v35 and v36 RED evidence.

**Architecture:** A self-contained archive contract permanently replays both preproduction failures. Current production advances to policy v36 and validates JSON-shaped objects through exact `Reflect.ownKeys` sets and own data descriptors before reading values.

**Tech Stack:** Node.js ESM, `node:test`, JSON, existing policy generator and frozen-runtime harness.

---

### Task 1: Preserve both immutable RED closures

**Files:**
- Create: `test-results/skills/snapshots/writing-ai-requirements-v36-v35-red-closure/**`
- Create: `test-results/skills/snapshots/writing-ai-requirements-v36-production-red-closure/**`
- Create: `tests/contracts/writing-ai-requirements-v36-v35-archived-red-replay.test.mjs`
- Create: `tests/contracts/writing-ai-requirements-v36-v35-red-successor-correction.test.mjs`

- [x] **Step 1: Run the original v35 RED from its final closure**

Run the archived test with `node --test --test-reporter=tap`.
Expected: 8 tests, 5 pass, 3 missing-override failures.

- [x] **Step 2: Run hostile own-key RED before production changes**

Run `tests/contracts/writing-ai-requirements-v36-own-key-policy.test.mjs`.
Expected: 10 tests, 1 control pass, 9 hostile-property failures.

- [x] **Step 3: Bind manifests, TAP, RED record, and correction**

Require exact path/hash/length identities and passing replay contracts.
This workspace has no Git repository, so no commit step applies.

### Task 2: Implement descriptor-safe policy v36

**Files:**
- Create: `policies/requirements-label-policy-v36.json`
- Modify: `scripts/generate-requirements-label-policy.mjs`
- Test: `tests/contracts/writing-ai-requirements-v36-own-key-policy.test.mjs`

- [ ] **Step 1: Advance the policy and generator version**

Copy v35 policy content with `policy_version: 36`. Change default policy path,
generated markers, and generated provenance comments to v36.

- [ ] **Step 2: Replace enumerable-only object closure**

Implement one helper equivalent to:

```js
function closedDataValues(value, expectedKeys, name) {
  if (
    value === null
    || typeof value !== 'object'
    || Array.isArray(value)
    || Object.getPrototypeOf(value) !== Object.prototype
  ) throw new Error(`${name} must be an ordinary object`);
  const ownKeys = Reflect.ownKeys(value);
  if (
    ownKeys.length !== expectedKeys.size
    || ownKeys.some((key) => (
      typeof key !== 'string' || !expectedKeys.has(key)
    ))
  ) throw new Error(`${name} has unknown or missing own keys`);
  const descriptors = Object.getOwnPropertyDescriptors(value);
  if ([...expectedKeys].some((key) => (
    !Object.hasOwn(descriptors[key], 'value')
    || descriptors[key].enumerable !== true
  ))) throw new Error(`${name} must use enumerable data properties`);
  return new Map(
    [...expectedKeys].map((key) => [key, descriptors[key].value]),
  );
}
```

Use returned descriptor values for the root, exact reviewed-base override map,
and each four-field override. Do not use `Object.keys` or `Object.entries` for
these security decisions.

- [ ] **Step 3: Verify GREEN and permanent RED replay**

Run active hostile tests; expect 10/10. Run archived replay contract; expect
6/6 and archived outcomes 8/5/3 plus 10/1/9.

### Task 3: Regenerate production and update Skill truthfully

**Files:**
- Modify: `lib/requirements.mjs`
- Modify: `schemas/requirements.schema.json`
- Modify: `skills/writing-ai-requirements/SKILL.md`
- Test: `tests/contracts/writing-ai-requirements-v34-quality-hardening.test.mjs`

- [ ] **Step 1: Generate and check runtime/schema**

Run:

```sh
node scripts/generate-requirements-label-policy.mjs --write
node scripts/generate-requirements-label-policy.mjs --check
```

Expected: check exits 0 and generated blocks embed v36 policy SHA-256.

- [ ] **Step 2: Update the Skill**

Keep at most 700 words. State that policy objects require exact own string
keys and enumerable data descriptors; hidden, symbol, and accessor properties
fail before value reads. Preserve cross-runtime Codex/Claude/Gemini guidance.

- [ ] **Step 3: Run focused semantic suites**

Run hostile, quality-hardening, schema equivalence, and requirements unit
tests. Expected: all pass.

### Task 4: Migrate current authority and freeze v36

**Files:**
- Create: `tests/helpers/requirements-v36.mjs`
- Modify: current-authority imports in unit and contract tests
- Modify: `tests/helpers/frozen-requirements-runtime.mjs`
- Create: `test-results/skills/writing-ai-requirements-v36-frozen-runtime.json`
- Create: `test-results/skills/snapshots/writing-ai-requirements-v36-*`

- [ ] **Step 1: Move only mutable current authority to v36**

Historical v25-v35 replay verifiers retain their own authority; the mutable
helper exposes only v36.

- [ ] **Step 2: Freeze exact 10 inputs and 8 runtime modules**

Copy stable snapshots, record SHA-256/length/mtime, and create a v36 replay
verifier. Run matrix, security, and dead-export tests.

- [ ] **Step 3: Recheck immutable history**

Verify v34 and v35 raw/result/aggregate/frozen/snapshots and both archived RED
closures retain exact hashes.

### Task 5: Prestart, sole evaluator, and final evidence

**Files:**
- Create: v36 request, scenario, pre-evaluator record, prestart invocation
- Create: v36 raw/result only through the sole fresh evaluator
- Create: `test-results/skills/writing-ai-requirements-v36.json`
- Create: `tests/contracts/writing-ai-requirements-v36-evidence.test.mjs`

- [ ] **Step 1: Run focused and full pre-evaluator suites**

Record exact totals with only the five planned future-Skill ENOENT failures.

- [ ] **Step 2: Bind prestart inputs before evaluator launch**

Require one invocation, `fork_turns: "none"`, exact identities, v36-only
10-input/8-module authority, and absent outputs.

- [ ] **Step 3: Start exactly one evaluator**

The evaluator writes only raw and result, returns the raw SHA-256 payload, and
produces exactly five frozen-valid Requirements in simulation.

- [ ] **Step 4: Verify lifecycle and full suite**

Require evidence tests, exact-five blocked/resolve/approve/route lifecycle,
one evaluator attempt, immutable prior evidence, zero unexpected failures,
and zero skipped/todo.
