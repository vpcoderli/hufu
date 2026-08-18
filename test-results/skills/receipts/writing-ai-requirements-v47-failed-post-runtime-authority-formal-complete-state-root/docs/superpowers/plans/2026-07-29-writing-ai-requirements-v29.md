# writing-ai-requirements v29 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. One implementer performs production and evaluator preparation; no delegation.

**Goal:** Make every Machine Requirements semantic reference opaque and every quality, qualifier, source, and secret rule locally decidable by Schema 3.2 and runtime.

**Architecture:** Fixed-width ASCII IDs replace semantic symbols and free references. Each Requirement owns `quality: null | one closed node`; conditions and temporal relations embed their operands. JSON Schema/runtime share serialized rules, while runtime separately hardens JavaScript containers.

**Tech Stack:** Node.js ESM, Node test runner, Ajv Draft 2020-12, JSON Schema, stable O_NOFOLLOW descriptor reads, data-URL frozen replay.

---

This workspace is not a Git repository. Immutable hashes, byte lengths, mtimes,
TAP, append-only amendments, frozen runtimes, and invocation records replace
commit checkpoints.

### Task 1: Exact-v28 immutable RED

**Files:**
- Create: `test-results/skills/snapshots/writing-ai-requirements-v29-red-v28-adversarial.test.mjs`
- Create: `test-results/skills/snapshots/writing-ai-requirements-v29-red-v28-adversarial.tap`
- Create: `test-results/skills/writing-ai-requirements-v29-red.json`
- Create: `test-results/skills/writing-ai-requirements-v28-definition-design-amendment.json`

- [x] **Step 1: Write the exact-v28 failing test**

Stable-read the v28 frozen record, verifier, ten inputs, and v28 design. Import
only the verified verifier Buffer data URL. Build one canonical v28 document
and run 12 phrase/alias, 7 secret, 3 quality, 3 dangling-reference, and 2
definition/design cases through Ajv/current/true-frozen.

- [x] **Step 2: Verify RED before production**

Run:

```sh
node --test --test-reporter=tap test-results/skills/snapshots/writing-ai-requirements-v29-red-v28-adversarial.test.mjs
```

Expected: exit 1 for missing v29 behavior, no identity/load error, zero
skip/todo. Capture exact output without editing the test afterward.

- [x] **Step 3: Freeze RED metadata and append v28 amendment**

Record test/TAP/design/helper/schema/validator/verifier identities, all
Schema/current/frozen outcomes, and production hashes. The amendment preserves
every v28 byte and explicitly removes `quality_attribute` from the definition
design row for v29.

### Task 2: Schema 3.2 tests

**Files:**
- Create: `tests/helpers/requirements-v29.mjs`
- Create: `tests/contracts/writing-ai-requirements-v29-opaque-ids.test.mjs`
- Modify: `tests/unit/requirements-schema-equivalence.test.mjs`

- [x] **Step 1: Freeze the second production RED**

Create canonical 3.2 fixtures and JSON parity tests for exact-width IDs,
closed source objects, absent text/name/label/tokens, locally complete quality,
embedded conditions/time, definition roles, and secret placements. Run them
against unchanged v28 production and freeze the failing TAP and identities.

- [x] **Step 2: Add runtime-only RED cases**

Add non-ordinary prototypes, symbols, accessors, non-default descriptors,
array extras, and sparse arrays to the same contract, explicitly separating
Schema non-applicability.

### Task 3: Schema/runtime GREEN

**Files:**
- Modify: `schemas/requirements.schema.json`
- Modify: `lib/requirements.mjs`

- [ ] **Step 1: Implement Schema 3.2**

Replace `symbol` by exact two-key `{concept_kind,concept_id}`. Add safe ID
defs, closed source refs, `term_id`, embedded condition/temporal qualifiers,
definition exclusions, and required `quality: null | qualityNode`. Remove
quality claims, quality constraints, token/name/label leaves, and ref
qualifiers.

- [ ] **Step 2: Mirror serialized rules in runtime**

Use the same ASCII patterns, enums, keys, field role table, quality union, and
embedded qualifier shapes. Delete known-name, quality-cardinality, and
dangling-reference cross-instance scans. Keep recursive container hardening.

- [ ] **Step 3: Verify GREEN**

Run v29 contracts, requirements units, and Schema equivalence. Require all
pass with zero skip/todo and Schema/runtime parity for all JSON cases.

### Task 4: Skill and mutable fixtures

**Files:**
- Modify: `skills/writing-ai-requirements/SKILL.md`
- Modify: `tests/contracts/writing-ai-requirements-semantic.test.mjs`
- Modify: current requirements contract/integration/unit fixtures

- [ ] **Step 1: Run stale-teaching RED**

Require failures for schema 3.1, semantic symbols, free source refs, separate
quality claims/constraints, and reference qualifiers before editing Skill.

- [ ] **Step 2: Teach the minimal cross-model v29 protocol**

Teach Schema 3.2, opaque exact-width IDs, human explanations only outside
Machine, closed sources, one local quality node, multiple-quality artifact
splitting, embedded condition/time, no runtime-only cross-instance validation,
write-register-validate-route, and approval blocking. Keep at most 700 words.

- [ ] **Step 3: Migrate current fixtures**

Use `requirements-v29.mjs` for mutable current tests. Preserve every v25-v28
snapshot, raw, result, aggregate, invocation, correction, and frozen verifier.

### Task 5: v29 frozen authority

**Files:**
- Modify: `tests/helpers/frozen-requirements-runtime.mjs`
- Modify: `tests/unit/frozen-requirements-runtime.test.mjs`
- Create: `test-results/skills/snapshots/writing-ai-requirements-v29-*`
- Create: `test-results/skills/writing-ai-requirements-v29-frozen-runtime.json`
- Create: `tests/contracts/writing-ai-requirements-v29-frozen-matrix.test.mjs`
- Create: `tests/contracts/writing-ai-requirements-v29-replay-security.test.mjs`
- Create: `tests/contracts/writing-ai-requirements-v29-dead-export.test.mjs`

- [ ] **Step 1: Freeze exact ten inputs and verifier**

Copy exact Skill, Schema, validator, and seven runtime dependencies. Record
hash/bytes/mtime. Advance mutable helper to only-v29 exact10/8, then freeze its
verified bytes as the v29 replay verifier.

- [ ] **Step 2: Run the stable data-URL matrix**

Using only v29 frozen bytes, execute the inherited formal 15, 66/36 positions,
84 qualifier, 19 descriptor, 28 redaction cases plus v29 phrase/alias, secret,
quality, inline-relation, ID, source, and definition holdouts.

- [ ] **Step 3: Prove replay security and history**

Test O_NOFOLLOW, verified-buffer path replacement, open/read TOCTOU,
descriptor mutation, final symlink, hostile mutable-helper decoy, only-v29
authority, and v25/v26/v27/v28 historical verifier isolation.

### Task 6: Unique evaluator and final evidence

**Files:**
- Create: v29 request, scenario, invocation, raw, result, prestart, evidence, and aggregate files under `test-results/skills` and `tests/contracts`

- [ ] **Step 1: Establish prestart GREEN**

Run v29 focused tests and controlled `npm test`. Freeze request, scenario,
RED/amendment, exact10/8, stable verifier, matrix, security, dead-export,
Skill, and prestart identities before the recorded start.

- [ ] **Step 2: Spawn exactly one evaluator**

Call `collaboration.spawn_agent` once with `fork_turns: "none"`. Authorize only
the exact raw/result paths and require a 71-byte digest final.

- [ ] **Step 3: Verify exact-five**

Stable-load v29, parse five separate schema 3.2 artifacts, require matching
frontmatter/node IDs, block unresolved approval, resolve in an isolated
runtime, register, approve, and route to architecture.

- [ ] **Step 4: Publish aggregate and run final verification**

Record chronology, hashes, exact counts, unique evaluator, exact10/8, matrices,
Skill word count, frozen equality, full-suite expected ENOENT=5,
unexpected=0, skip=0, and todo=0. Run all v29 focused tests and `npm test`
fresh before completion.
