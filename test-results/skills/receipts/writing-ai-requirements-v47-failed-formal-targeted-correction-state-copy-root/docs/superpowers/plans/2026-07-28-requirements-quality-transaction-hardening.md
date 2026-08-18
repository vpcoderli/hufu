# Requirements Quality and Transaction Hardening Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Close the six Requirements review gaps without changing historical evidence bytes, and produce a fresh auditable exact-five behavior run.

**Architecture:** Keep structural validation in Draft 2020-12 plus a total executable semantic closure. Represent implementation and quality claims as small explicit phrase families with clause-local polarity rather than a broad keyword blacklist. Extend the existing Manifest lock transaction with stable open-file snapshots and a precommit guard that revalidates Requirements and its single current Project Profile immediately before rename.

**Tech Stack:** Node.js ESM, `node:test`, filesystem `FileHandle` identity checks, Draft 2020-12 JSON Schema with Ajv 2020.

---

### Task 1: Implementation-choice and quality semantics

**Files:**
- Modify: `tests/unit/requirements.test.mjs`
- Modify: `lib/requirements.mjs`

- [ ] Add all eight reviewer implementation probes to a table and run each through setters for `goals`, `non_goals`, `global_constraints`, `terminology`, `assumptions`, `blocking_questions`, and `requirements`.
- [ ] Verify RED: the five affirmative forms are accepted or the three negative forms are rejected.
- [ ] Add bounded phrase families for noun-led transport/storage, service/component selection, endpoint exposure, verb inflections, and clause resets (`then`, `while`, `subsequently`).
- [ ] Evaluate trailing `without using ...` and leading `rather than use ...` as local negative architecture boundaries.
- [ ] Add positive quality probes for `performant`, `resilient`, `reliable`, `scalable`, `low latency`, `near-instant`, `safe`, and `easy to use`, plus the negative non-goal probe.
- [ ] Verify GREEN with `node --test tests/unit/requirements.test.mjs`.

### Task 2: Total arrays and semantic ID uniqueness

**Files:**
- Modify: `tests/unit/requirements.test.mjs`
- Modify: `tests/unit/requirements-schema-equivalence.test.mjs`
- Modify: `lib/requirements.mjs`
- Modify: `schemas/requirements.schema.json`

- [ ] Add sparse and accessor array RED cases for every array family: root collections, `source_refs`, `preconditions`, `outcomes`, `failure_behavior`, `constraints`, `acceptance`, and `resolves`; assert the executable validator never throws.
- [ ] Add duplicate `assumption_id` and `question_id` RED cases.
- [ ] Introduce a descriptor-based ordinary dense array snapshot helper:

```js
function ordinaryDenseArrayValues(value) {
  if (!Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype) {
    return undefined;
  }
  const values = [];
  for (let index = 0; index < value.length; index += 1) {
    const descriptor = Object.getOwnPropertyDescriptor(value, String(index));
    if (descriptor === undefined || !Object.hasOwn(descriptor, 'value')) {
      return undefined;
    }
    values.push(descriptor.value);
  }
  return values;
}
```

- [ ] Route all executable array iteration through the snapshot helper and return deterministic errors on descriptor failures.
- [ ] Enforce assumption/question uniqueness as runtime semantic invariants.
- [ ] Update schema `$comment` to state that property uniqueness and runtime-safe array semantics are executable invariants not independently expressible by standard Draft 2020-12.
- [ ] Split the differential test into structural agreement and explicit runtime semantic closure; verify with both unit files.

### Task 3: Locked Requirements/Profile stable snapshots

**Files:**
- Modify: `tests/integration/requirements-cli.test.mjs`
- Modify: `tests/unit/manifest.test.mjs`
- Modify: `lib/manifest.mjs`
- Modify: `lib/approval-transaction.mjs`

- [ ] Add RED: mutate the registered Profile before approving a Requirement; approval must reject without changing Manifest bytes or approvals.
- [ ] Add RED: pause Requirement registration after Profile validation, mutate the Profile, then release; registration must reject without persisting the Requirement.
- [ ] Add RED variants for Profile path replacement, symlink, type/status/hash drift, and Requirement path identity drift at precommit.
- [ ] Extend `saveManifestUnlocked` with an optional async `precommit` guard executed after temp-file fsync and revision recheck, immediately before rename while lock ownership is held.
- [ ] Add a stable artifact snapshot abstraction holding canonical path, open handle, inode identity, timestamps, bytes, and content hash.
- [ ] For Requirement register and approve, open and validate both Requirement and its exactly one Profile dependency under the Manifest lock; verify type, complete status, hash, frontmatter, semantic body, canonical path, symlink state, and stable handle at read and precommit.
- [ ] Ensure every failure closes handles, removes the owned temp file, leaves Manifest bytes unchanged, and writes no approval audit.
- [ ] Run focused integration plus Manifest concurrency/race tests.

### Task 4: Skill contract clarification

**Files:**
- Modify: `tests/contracts/writing-ai-requirements-semantic.test.mjs`
- Modify: `skills/writing-ai-requirements/SKILL.md`

- [ ] Add RED contract assertions for unique `ASM-*`/`BQ-*`, ordinary dense arrays, structured quality claims, and atomic Requirement/Profile register and approval snapshots.
- [ ] Update the skill minimally while preserving exact frontmatter and no more than 700 words.
- [ ] Run semantic and authoring-skill contracts and check `wc -w`.

### Task 5: Immutable evidence correction and fresh behavior run

**Files:**
- Create: `test-results/skills/writing-ai-requirements-v6-coverage-correction.json`
- Create: v7-or-later frozen snapshots, request, invocation, raw, result, evidence
- Create: matching final evidence contract test

- [ ] Hash v6 evidence/raw/invocation/result and add a correction stating that coverage proves count only and the v6 validator is superseded.
- [ ] Freeze final scenario, skill, schema, and validator before a precreated invocation start.
- [ ] Spawn a fresh evaluator with `fork_turns: none`; require exactly five independent one-node artifacts and exact child-return/raw hash capture.
- [ ] Parse IDs from immutable raw rather than hand-writing them into evidence.
- [ ] Contract-test exact count five, parsed-ID equality, schema/runtime validity, register selection, route naming five IDs, coverage counting five, blocked approval atomicity, resolved approval, and final architecture route.

### Task 6: Final verification

**Files:**
- Verify all modified and added files.

- [ ] Run Requirements-focused unit, differential, integration, race, semantic, and evidence contracts.
- [ ] Run `npm test`; only the five known future-skill `ENOENT` failures are allowed.
- [ ] Recompute historical evidence hashes and confirm all frozen historical files remain byte-identical.
- [ ] Confirm final validator snapshot equals `lib/requirements.mjs`, final skill is at most 700 words, and report exact hashes and test counts.

## Clarification appended 2026-07-28: child final payload

“Child final” means the exact tool-return payload, not the raw response file.
When the child returns only `sha256:<raw-digest>`, the result must record that
exact string, its UTF-8 byte length, and its own payload hash. The contract must
assert `child_final.payload === raw.sha256` and
`child_final.byte_length === Buffer.byteLength(child_final.payload)`. Never use
the raw file's byte length for a digest-only child return.
