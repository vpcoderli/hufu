# writing-ai-requirements v28 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. The same v27/v28 implementer executes every step; do not delegate implementation or evaluation preparation.

**Goal:** Replace v27 token arrays with schema 3.1 single-symbol concept refs and close field roles, quality traversal, qualifier references, and JavaScript container hardening.

**Architecture:** JSON Schema and runtime share explicit per-position rule data, single-symbol concepts, reserved-symbol sets, known-technology sets, and quality enums. JSON structure parity is tested separately from runtime-only descriptor/prototype hardening. Historical v25-v27 verifiers remain immutable while the mutable helper advances to v28-only authority.

**Tech Stack:** Node.js ESM, Node test runner, Ajv Draft 2020-12, JSON Schema, stable O_NOFOLLOW descriptor reads, data-URL replay.

---

This workspace is not a Git repository. Immutable hashes, byte lengths, mtimes,
RED/TAP captures, corrections, and invocation records replace commit
checkpoints.

### Task 1: Exact-v27 replayable RED

**Files:**
- Create: `test-results/skills/snapshots/writing-ai-requirements-v28-red-v27-adversarial.test.mjs`
- Create: `test-results/skills/snapshots/writing-ai-requirements-v28-red-v27-adversarial.tap`
- Create: `test-results/skills/writing-ai-requirements-v28-red.json`
- Create: `test-results/skills/writing-ai-requirements-v27-symbol-ref-correction.json`

- [x] **Step 1: Write the formal fifteen-case test against exact v27**

The test stable-reads
`writing-ai-requirements-v27-replay-verifier.mjs` and the exact ten v27
snapshots from `writing-ai-requirements-v27-frozen-runtime.json`, imports only
the verified verifier Buffer data URL, and creates current/frozen/Ajv
acceptance results for the fifteen cases in the design.

- [x] **Step 2: Run RED and prove the intended semantic failure**

Run:

```sh
node --test --test-reporter=tap test-results/skills/snapshots/writing-ai-requirements-v28-red-v27-adversarial.test.mjs
```

Expected: exit 1; fifteen cases executed; fourteen wrong acceptances preserved;
no path/hash/mtime failure; zero skip/todo.

- [x] **Step 3: Freeze exact TAP and RED metadata**

Record exact test/TAP/helper/schema/validator/verifier hashes, bytes, mtimes,
wrong-accept counts per runtime, and production-state hashes. Do not modify the
test afterward.

- [x] **Step 4: Append the v27 correction**

The correction preserves `writing-ai-requirements-v27.json` and all prior
files, states the fourteen-of-fifteen defect precisely, binds the immutable RED
test/TAP, and requires v28 as the successor.

### Task 2: Schema 3.1 structural tests

**Files:**
- Create: `tests/helpers/requirements-v28.mjs`
- Create: `tests/contracts/writing-ai-requirements-v28-symbol-refs.test.mjs`
- Modify: `tests/unit/requirements-schema-equivalence.test.mjs`

- [x] **Step 1: Write failing schema/runtime parity tests**

Create a canonical schema 3.1 fixture with `{concept_kind,symbol}`. Add tests
for all fifteen formal cases plus unseen connector, technology, role, quality,
and reference holdouts. JSON cases assert Schema/current parity; descriptor
cases assert runtime rejection and explicitly mark Schema non-applicability.

- [x] **Step 2: Run tests and capture immutable v28 production RED**

Run:

```sh
node --test tests/contracts/writing-ai-requirements-v28-symbol-refs.test.mjs tests/unit/requirements-schema-equivalence.test.mjs
```

Expected: failures because production still accepts only schema 3.0 token
arrays and lacks v28 behavior. Save exact test/TAP/metadata before production.

### Task 3: Schema 3.1 and runtime GREEN

**Files:**
- Modify: `schemas/requirements.schema.json`
- Modify: `lib/requirements.mjs`

- [x] **Step 1: Implement single-symbol Schema definitions**

Replace token definitions with two-key concept refs. Add the shared symbol
pattern, reserved-symbol `not` enum, known-technology `not` enum, redaction
symbol enum, exact qualifier refs, and canonical quality enum.

- [x] **Step 2: Implement direct per-position Schema rules**

Encode the design table in each concrete frame `$def`, including both subject
and object kinds, lemma/polarity, classification, and source states.

- [x] **Step 3: Run parity tests**

Run the Task 2 command. Expected: JSON parity cases pass; runtime hardening
tests still fail.

- [x] **Step 4: Implement ordinary-container runtime snapshots**

Require exact prototypes, `Reflect.ownKeys`, own writable/enumerable/
configurable data descriptors, dense arrays, ordinary length, and no symbol,
inherited, accessor, non-enumerable, or extra properties.

- [x] **Step 5: Implement FRAME_RULES, recursive walk, and reference checks**

Mirror all direct frame rules; inspect frame concepts and nested qualifier
concepts; enforce exact quality matching and qualifier concept exclusions;
allow condition `REQ|ASM` and temporal `REQ` only.

- [x] **Step 6: Verify GREEN**

Run Task 2 command and `tests/unit/requirements.test.mjs`. Expected: all pass,
zero skip/todo.

### Task 4: Skill and current fixture migration

**Files:**
- Modify: `skills/writing-ai-requirements/SKILL.md`
- Modify: `tests/contracts/writing-ai-requirements-semantic.test.mjs`
- Modify: `tests/contracts/writing-ai-requirements-v27-proposition-frames.test.mjs`
- Modify: current integration/unit fixtures importing `tests/helpers/requirements-v27.mjs`

- [x] **Step 1: Run existing Skill/contract tests as RED**

Expected failures must identify stale schema 3.0/token-array teaching and v27
current-contract assumptions.

- [x] **Step 2: Rewrite Skill for schema 3.1**

Teach one symbol ref, no token arrays, direct field roles, structural quality,
recursive qualifier inspection, exact reference prefixes, and runtime-only
descriptor hardening without claiming Schema covers descriptors. Remain
cross-model and at most 700 words.

- [x] **Step 3: Migrate current fixtures and assertions**

Current tests use v28 fixtures. Historical frozen v25-v27 tests continue using
their exact saved bytes/data-URL verifiers.

- [x] **Step 4: Verify focused current behavior**

Run all current requirements unit, schema-equivalence, semantic, v28, and Skill
contract tests. Expected: all pass, zero skip/todo.

### Task 5: v28 frozen authority and security

**Files:**
- Modify: `tests/helpers/frozen-requirements-runtime.mjs`
- Modify: `tests/unit/frozen-requirements-runtime.test.mjs`
- Create: `test-results/skills/snapshots/writing-ai-requirements-v28-*.{md,json,mjs}`
- Create: `test-results/skills/writing-ai-requirements-v28-frozen-runtime.json`
- Create: `tests/contracts/writing-ai-requirements-v28-frozen-matrix.test.mjs`
- Create: `tests/contracts/writing-ai-requirements-v28-replay-security.test.mjs`
- Create: `tests/contracts/writing-ai-requirements-v28-dead-export.test.mjs`

- [x] **Step 1: Freeze exact ten production inputs**

Copy exact Skill, schema, validator, and seven unchanged runtime dependencies
with preserved mtimes; record SHA-256 and byte length.

- [x] **Step 2: Advance mutable helper to v28 only**

Delete v27 current authority, add exact v28 input/runtime identities, and make
v2-v27 policy requests fail closed.

- [x] **Step 3: Freeze the v28 replay verifier**

Copy the verified current helper bytes with preserved mtime and record its
identity.

- [x] **Step 4: Prove stable matrix and hardening**

The matrix loads only the stable v28 verifier data URL and executes 21
positions, formal fifteen, unseen holdouts, schema/runtime parity, and
descriptor hardening. No mutable validator/helper import is permitted.

- [x] **Step 5: Prove security and dead exports**

Test O_NOFOLLOW, hostile decoy, post-verification path replacement,
open/read TOCTOU, descriptor mutation, symlink, only-v28 authority, exact10/8,
no dead v27 production exports, and intact v25/v26/v27 historical authority.

### Task 6: Unique evaluator and completion evidence

**Files:**
- Create: `test-results/skills/requests/writing-ai-requirements-v28-attempt-1-request.md`
- Create: `test-results/skills/scenarios/writing-ai-requirements-v28-attempt-1.md`
- Create: `test-results/skills/invocations/writing-ai-requirements-v28-attempt-1-invocation.json`
- Create: `test-results/skills/raw/writing-ai-requirements-v28-attempt-1-green.md`
- Create: `test-results/skills/results/writing-ai-requirements-v28-attempt-1-result.json`
- Create: `tests/contracts/writing-ai-requirements-v28-prestart-audit.test.mjs`
- Create: `tests/contracts/writing-ai-requirements-v28-evidence.test.mjs`
- Create: `test-results/skills/writing-ai-requirements-v28.json`

- [x] **Step 1: Run pre-evaluator focused and controlled full suites**

Require all v28 tests green, zero skip/todo, and only five future-Skill ENOENT
failures in `npm test`.

- [x] **Step 2: Freeze request, scenario, exact10/8, verifier, RED/correction, matrix, security, and prestart inputs**

All identities and internal `recorded_at` values precede the recorded start.
Only one invocation filename exists.

- [x] **Step 3: Spawn exactly one evaluator**

Use `collaboration.spawn_agent` once with `fork_turns: "none"`. It may write
only raw/result evidence and must return the 71-byte raw SHA-256 payload.

- [x] **Step 4: Verify exact-five lifecycle**

Stable-load frozen v28, parse five separate schema 3.1 artifacts, require one
node per matching frontmatter ID, block unresolved approval, resolve in an
isolated replay, approve, and route to architecture.

- [x] **Step 5: Publish and verify aggregate**

Record exact chronology, hashes, counts, evaluator count one, exact10/8,
security, matrix, Skill word count, and controlled full results. Re-run v28
focused tests and `npm test`; require zero unexpected failures and zero
skip/todo.
