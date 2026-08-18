# writing-ai-requirements v37 Fixed Policy Errors Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make every generated-label-policy structural failure descriptor-safe, fixed, single-line, and non-disclosing while preserving all v36 and earlier governed evidence.

**Architecture:** One `closedDataValues` boundary closes the policy root, override map, and single overrides before any value read. Frozen v36 production and a hostile v37 test form a self-contained immutable RED archive; v37 production and Skill changes occur only after that replay is proven.

**Tech Stack:** Node.js ESM, `node:test`, filesystem descriptor APIs, JSON policy generation, frozen data-URL runtime replay.

---

### Task 1: Freeze the hostile production RED

**Files:**
- Create: `tests/contracts/writing-ai-requirements-v37-fixed-policy-errors.test.mjs`
- Create: `test-results/skills/snapshots/writing-ai-requirements-v37-production-red-closure/`
- Create: `test-results/skills/writing-ai-requirements-v37-production-red-replay-manifest.json`
- Create: `test-results/skills/snapshots/writing-ai-requirements-v37-production-red.tap`
- Create: `test-results/skills/writing-ai-requirements-v37-red.json`

- [ ] **Step 1: Write the failing contract**

Create one ordinary control and hostile cases for newline/secret string keys,
symbol descriptions, null/array/string/number maps, missing and extra keys,
map accessors, invalid single overrides, root extra keys, and root accessors.
Assert exact static messages, no CR/LF, no hostile fragment, and zero getter
calls.

- [ ] **Step 2: Run the test against untouched v36 production**

Run:

```bash
node --test --test-reporter=tap tests/contracts/writing-ai-requirements-v37-fixed-policy-errors.test.mjs
```

Expected: the ordinary control and already-safe cases pass; v36 leakage,
native TypeErrors, array misclassification, and base-specific errors fail for
the intended reasons.

- [ ] **Step 3: Capture the immutable closure**

Copy the RED test, v36 generator, v36 policy, required `lib` imports, design,
and TAP bytes into
`test-results/skills/snapshots/writing-ai-requirements-v37-production-red-closure/`.
Record every relative path, SHA-256, byte length, and exact TAP counts in the
manifest and RED record.

### Task 2: Prove independent archive replay

**Files:**
- Create: `tests/contracts/writing-ai-requirements-v37-archived-red-replay.test.mjs`

- [ ] **Step 1: Write archive integrity assertions**

Verify manifest identity, every archived file identity, exact entrypoint
imports, and absence of current production paths.

- [ ] **Step 2: Replay in an isolated temporary directory**

Copy only archived bytes, run:

```bash
node --test --test-reporter=tap tests/contracts/writing-ai-requirements-v37-fixed-policy-errors.test.mjs
```

Require the exact manifest tests/pass/fail/skip/todo and failing-subtest list.

- [ ] **Step 3: Run the replay contract**

Run:

```bash
node --test --test-reporter=tap tests/contracts/writing-ai-requirements-v37-archived-red-replay.test.mjs
```

Expected: all replay-contract subtests pass while the nested archived
production run retains its exact RED failures.

### Task 3: Append current-facing successor corrections

**Files:**
- Create: `test-results/skills/writing-ai-requirements-v37-v35-morphology-successor-correction.json`
- Create: `test-results/skills/writing-ai-requirements-v37-v36-own-key-successor-correction.json`
- Modify: `tests/contracts/writing-ai-requirements-v35-morphology-policy.test.mjs`
- Modify: `tests/contracts/writing-ai-requirements-v36-own-key-policy.test.mjs`
- Create: `tests/contracts/writing-ai-requirements-v37-successor-corrections.test.mjs`

- [ ] **Step 1: Bind original current-facing identities**

Record original path, SHA-256, byte length, and the archived immutable source
that preserves historical behavior.

- [ ] **Step 2: Advance only mutable assertions**

Replace base-specific and dynamic-name message expectations with exact v37
static messages. Do not modify historical archive bytes.

- [ ] **Step 3: Verify correction contracts**

Run the three current-facing contracts and require all pass after production
GREEN.

### Task 4: Implement the minimal v37 production fix

**Files:**
- Create: `policies/requirements-label-policy-v37.json`
- Modify: `scripts/generate-requirements-label-policy.mjs`
- Regenerate: `lib/requirements.mjs`
- Regenerate: `schemas/requirements.schema.json`

- [ ] **Step 1: Add frozen static message records**

Define three frozen error records containing only the exact design messages
for root, override map, and single override.

- [ ] **Step 2: Make the helper static-message driven**

Change the helper signature to:

```javascript
function closedDataValues(value, expectedKeys, errors) {
  // ordinary object, exact Reflect.ownKeys, descriptor closure, value Map
}
```

Throw only `errors.ordinaryObject`, `errors.exactKeys`, or
`errors.dataProperties`.

- [ ] **Step 3: Delete all pre-scans**

Delete `overrideOwnKeys`, `unreviewedBase`, `missingOverride`, their searches,
and their dynamic error construction. Call the map helper immediately after
constructing `reviewedBaseSet`.

- [ ] **Step 4: Advance and regenerate**

Set default policy/markers/comments/version to v37, run:

```bash
node scripts/generate-requirements-label-policy.mjs
node scripts/generate-requirements-label-policy.mjs --check
```

Expected: both commands exit 0 and generated runtime/schema embed the v37
policy digest.

- [ ] **Step 5: Verify GREEN**

Run the hostile v37 contract. Expected: every subtest passes and every getter
count remains zero.

### Task 5: Update and pressure-test the Skill

**Files:**
- Modify: `skills/writing-ai-requirements/SKILL.md`
- Create: `tests/contracts/writing-ai-requirements-v37-skill-fixed-errors.test.mjs`

- [ ] **Step 1: Write the failing Skill contract**

Require instruction that structural errors are fixed, single-line, and never
include hostile keys, symbol descriptions, or values; retain the descriptor
check before reads.

- [ ] **Step 2: Run it before editing the Skill**

Expected: fail because v36 does not yet teach the fixed non-disclosure
contract.

- [ ] **Step 3: Make the minimal Skill edit**

Keep the Skill at or below 700 words, preserving cross-runtime and historical
contract phrases.

- [ ] **Step 4: Verify Skill GREEN**

Run Skill metadata, semantic, historical phrase, and v37 Skill tests. Require
all pass.

### Task 6: Freeze v37 and migrate current authority

**Files:**
- Create: `tests/helpers/requirements-v37.mjs`
- Modify: `tests/helpers/frozen-requirements-runtime.mjs`
- Create: `test-results/skills/snapshots/writing-ai-requirements-v37-*`
- Create: `test-results/skills/writing-ai-requirements-v37-frozen-runtime.json`
- Create: v37 matrix, replay-security, and dead-export contracts
- Modify: mutable current-facing helper imports from v36 to v37

- [ ] **Step 1: Freeze ten inputs and the replay verifier**

Bind exact path, SHA-256, byte length, mtime, and mtime_ms for ten frozen
inputs, two generation sources, and the v37 verifier.

- [ ] **Step 2: Grant only v37 current authority**

Require versions 2–36 to return no policy from the mutable helper, while
immutable historical verifiers retain only their own authority.

- [ ] **Step 3: Run frozen/security/dead-export tests**

Require exact 10-input/8-module data-URL replay, stable O_NOFOLLOW reads, and
zero historical authority leaks.

### Task 7: Run one evaluator and final evidence

**Files:**
- Create: v37 request, scenario, pre-evaluator green, invocation, raw, result,
  aggregate, and evidence contract under `test-results/skills/`

- [ ] **Step 1: Run focused and full prestart gates**

Record exact counts and only the five planned future-Skill ENOENT failures.

- [ ] **Step 2: Bind every input before start**

The prestart contract verifies unique identities, times, runtime closure,
history corrections, RED archives, and absent outputs.

- [ ] **Step 3: Start exactly one fresh evaluator**

Use `fork_turns: "none"`. Permit only the invocation raw/result paths.

- [ ] **Step 4: Validate aggregate and lifecycle**

Require five independent Requirements, frozen Schema/runtime validation,
blocked-before-resolution behavior, and route-after-approval behavior.

- [ ] **Step 5: Run final verification**

Run:

```bash
node scripts/generate-requirements-label-policy.mjs --check
npm test
```

Require no unexpected failures, zero skip/todo, exact historical identities,
and zero misplaced output copies.
