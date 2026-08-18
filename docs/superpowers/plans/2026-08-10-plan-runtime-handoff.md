# Plan Runtime Handoff Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans. Implement every production change test-first.

**Goal:** Materialize closed Plan Tasks as real artifacts, transition them atomically, derive reverse coverage, and invalidate stale dependents so the router can reach execution through public commands.

**Architecture:** Add one executable Plan parser/validator, one all-or-nothing materialization transaction, and one task-lifecycle transaction. Extend graph semantics only where required for type-aware task readiness and inbound coverage. Keep immutable artifact sources separate from mutable Manifest status.

**Tech stack:** Node.js ESM, built-in tests, existing Manifest lock/CAS/snapshot primitives, Markdown/frontmatter, CLI integration tests.

**Version control:** This workspace is not a Git worktree. Do not initialize Git or fabricate commit evidence.

---

### Task 1: Freeze the runtime handoff failures

**Files:**
- Create: `tests/integration/plan-materialization.test.mjs`
- Modify: `tests/unit/router.test.mjs`
- Modify: `tests/unit/graph.test.mjs`

- [x] Prove a registered ready Plan with no materialized Tasks routes back to `TASKS_MISSING`.
- [x] Add RED public-command scenarios for Plan materialization, route to `executing-ai-plan`, exact task-set identity, reverse coverage, and stale-hash refusal.
- [x] Add RED lifecycle scenarios for start/implement/complete and save-failure atomicity.

### Task 2: Add the executable Plan contract

**Files:**
- Create: `lib/execution-plan.mjs`
- Create: `tests/unit/execution-plan.test.mjs`
- Modify: `skills/planning-ai-execution/references/execution-plan-contract.md`
- Modify: `tests/contracts/planning-ai-execution-semantics.test.mjs`

- [x] Add required stable `Task.artifact_id` and its one-to-one relation with local `task_id`.
- [x] Parse exactly one Machine Execution Plan object and validate all materialization-critical shapes, hashes, refs, writes, RED observation, DAG, and coverage.
- [x] Reject malformed, ambiguous, stale, duplicate, or unsupported Plans before any Task file is written or registered.

### Task 3: Materialize the complete Task set atomically

**Files:**
- Create: `lib/plan-materialization.mjs`
- Modify: `lib/manifest.mjs`
- Modify: `scripts/artifact-graph.mjs`
- Modify: `skills/planning-ai-execution/SKILL.md`
- Modify: `tests/integration/plan-materialization.test.mjs`

- [x] Generate deterministic closed TASK artifacts from the validated Plan.
- [x] Hold stable Plan/upstream/Task snapshots through one Manifest commit.
- [x] Register the exact complete Task set and advance to `PLAN_READY`; on any failure register none.
- [x] Preserve stable mapped IDs on repair and supersede only safe removed Tasks.
- [x] Update planning to `register -> materialize-plan -> validate -> route -> stop`.

### Task 4: Add atomic Task lifecycle commands

**Files:**
- Create: `lib/task-transaction.mjs`
- Create: `tests/unit/task-transaction.test.mjs`
- Modify: `scripts/artifact-graph.mjs`
- Modify: `lib/router.mjs`
- Modify: `tests/unit/router.test.mjs`

- [x] Implement closed start/implement/complete/block transitions using registered-artifact transactions.
- [x] Make active and completed execution sets exactly equal their status projections.
- [x] Apply type-aware dependency status rules and reject stale or non-executable Tasks.
- [x] Expose deterministic JSON CLI results and fail closed without partial state.

### Task 5: Derive reverse coverage without rewriting Requirements

**Files:**
- Modify: `lib/graph.mjs`
- Modify: `tests/unit/graph.test.mjs`
- Modify: `tests/integration/cli.test.mjs`

- [x] Project `test-spec.satisfies` into Requirement verification coverage.
- [x] Project `task.satisfies` into Requirement implementation coverage.
- [x] Union only compatible legacy outbound relations and reject wrong-kind conflicts.
- [x] Prove Requirement source/hash/approval remain unchanged.

### Task 6: Invalidate dependents on registered hash change

**Files:**
- Modify: `lib/manifest.mjs`
- Modify: `lib/graph.mjs` or extract a shared invalidation primitive
- Modify: `tests/unit/manifest.test.mjs`
- Modify: `tests/integration/cli.test.mjs`

- [x] Detect same-ID content-hash changes during registration.
- [x] In the same locked commit append the invalidation audit and transitively stale reverse dependents.
- [x] Prove DLD/Test/Profile changes prevent Plan/Task execution immediately.
- [x] Prove save or snapshot failure preserves the previous Manifest bytes.

### Task 7: End-to-end public-command verification

**Files:**
- Modify: `tests/integration/plan-materialization.test.mjs`
- Modify: `tests/contracts/using-ai-sdlc-routing.test.mjs` if public route evidence expands

- [x] Run Plan registration, materialization, validation, route, Task start/implement/complete, coverage, and invalidation using only CLI commands.
- [x] Remove successful test setup that mutates Manifest task state directly.
- [x] Run focused unit/integration suites, aggregate package tests, syntax checks, and residue checks before requesting independent review.
