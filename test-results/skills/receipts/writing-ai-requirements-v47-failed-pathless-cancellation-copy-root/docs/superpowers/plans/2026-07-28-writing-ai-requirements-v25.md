# Writing AI Requirements v25 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace path-wide product exemptions and name-shaped technology guessing with an exact-clause approval protocol, an open fail-closed ambiguity grammar, schema/runtime-aligned declaration structure, and an only-v25 frozen replay policy.

**Architecture:** A declaration is a closed structural record containing `path`, exact normalized `clause`, `classification: "product_behavior"`, and `source_state: "approved"`. Structural validation is schema-expressible; cross-instance path/clause lookup is semantic and a nonmatching declaration is a safe no-op. Known architecture/secret/marker checks always run; an exact declaration may only clear the generic ambiguity error for its one clause.

**Tech Stack:** Node.js ESM, `node:test`, Draft 2020-12 JSON Schema with Ajv, stable descriptor reads, data-URL module imports.

---

### Task 1: Preserve and reproduce the v24 failure

**Files:**
- Create: `test-results/skills/writing-ai-requirements-v24-red-correction.json`
- Create: `test-results/skills/snapshots/writing-ai-requirements-v25-red-v24-protocol.test.mjs`
- Create: `test-results/skills/writing-ai-requirements-v25-red.json`

- [ ] Bind the immutable v24 Skill, schema, validator, ten-module input set, replay verifier, scenario, and v24 matrix hashes before touching production.
- [ ] Add a standalone RED test that stable-reads and data-URL imports the exact v24 validator and exact v24 helper.
- [ ] Cover 12 arbitrary-name/voice probes in seven semantic fields for both captured-current-v24 and true-frozen-v24.
- [ ] Cover the declared product plus `MoonBridge` adjacent-clause escape in seven fields for both runtimes.
- [ ] Demonstrate v24 policy 23 remains authorized and demonstrate the three declaration schema/runtime disagreements.
- [ ] Run:

```bash
node --test test-results/skills/snapshots/writing-ai-requirements-v25-red-v24-protocol.test.mjs
```

Expected: nonzero exit with exact counters and failures caused by v24 behavior.

- [ ] Persist command, exit code, complete stdout/stderr hash, test/snapshot hashes, mtimes, counter totals, and immutable source bindings.

### Task 2: Define the v25 declaration structural contract

**Files:**
- Modify: `schemas/requirements.schema.json`
- Modify: `lib/requirements.mjs`
- Test: `tests/unit/requirements-schema-equivalence.test.mjs`
- Test: `tests/unit/requirements.test.mjs`

- [ ] Write failing structural cases for the new closed declaration:

```json
{
  "path": "$.requirements[0].statement",
  "clause": "The customer selects express delivery",
  "classification": "product_behavior",
  "source_state": "approved"
}
```

- [ ] Require `uniqueItems: true`; reject missing/extra fields and exact duplicates in both schema and runtime.
- [ ] Prove nonexistent paths are structurally accepted and harmless no-ops.
- [ ] Prove old `source_refs` and same-path/different-refs shapes are rejected by both schema and runtime.
- [ ] Prove two different exact clauses at one path are structurally valid and only existing exact clauses can grant an exemption.
- [ ] Run the two unit files and observe RED before implementation, then GREEN after the minimal schema/runtime structural change.

### Task 3: Implement exact-clause semantic authorization

**Files:**
- Modify: `lib/requirements.mjs`
- Test: `tests/contracts/writing-ai-requirements-v25-clause-protocol.test.mjs`

- [ ] Split each semantic string into independent punctuation, contrast, temporal, and predicate-bearing conjunction clauses.
- [ ] Normalize declaration clauses deterministically with Unicode NFKC, trim, and whitespace collapse while preserving case and words.
- [ ] Key approvals by normalized `path + clause`; never by path alone.
- [ ] Preserve a runtime-only v24 single-clause compatibility adapter for immutable current-v24 regression tests; it must grant no exemption to multi-clause text.
- [ ] Run known architecture, raw-secret, marker-surrounding, conditional-and, quality, and polarity checks regardless of declaration.
- [ ] Apply declarations only to the generic ambiguity check for their exact clause.
- [ ] Verify a declaration for the first clause cannot authorize any following `;`, `.`, contrast, temporal, or independent `and` clause.

### Task 4: Replace name guessing with open ambiguity grammar

**Files:**
- Modify: `lib/requirements.mjs`
- Test: `tests/contracts/writing-ai-requirements-v25-clause-protocol.test.mjs`

- [ ] Add a generic affirmative ambiguity classifier for selection, provider/carrier/host relation, passive `by`, relation prepositions, bare active agents, and irregular active/passive voice.
- [ ] Do not enumerate reported or holdout technology names or business predicates.
- [ ] Preserve explicit safe negatives, non-goal boundaries, determiner-led product imperatives, and role-free invocation controls.
- [ ] Require an exact approved product declaration for product clauses that share an ambiguous shape.
- [ ] Execute the complete matrix across seven fields against current and actual frozen-v25 validators with counters asserted before semantic assertions.

### Task 5: Teach the cross-runtime Skill

**Files:**
- Modify: `skills/writing-ai-requirements/SKILL.md`
- Test: `tests/contracts/writing-ai-requirements-v25-clause-protocol.test.mjs`
- Test: `tests/contracts/writing-ai-requirements-skill.test.mjs`

- [ ] Explain the exact normalized clause protocol without runtime-specific wording.
- [ ] State that nonmatching declarations are no-ops and cannot clear known architecture, secrets, marker surroundings, conditional clauses, or adjacent clauses.
- [ ] State that ambiguous product behavior requires an exact declaration; unknown technology is never inferred from capitalization or a name table.
- [ ] Preserve the existing Skill contract, lifecycle, quality, secret, and approval language.
- [ ] Run authoring tests and keep the Skill at no more than 700 words.

### Task 6: Make the current helper only-v25

**Files:**
- Modify: `tests/helpers/frozen-requirements-runtime.mjs`
- Modify: helper policy tests that inspect current policy
- Test: `tests/contracts/writing-ai-requirements-v25-prestart-audit.test.mjs`

- [ ] Write a failing test requiring versions 2 through 24 to return no policy and fail closed.
- [ ] Add the exact v25 ten-input/eight-module policy only after final v25 snapshots exist.
- [ ] Confirm v23 and v24 historical replay still succeeds through their own immutable verifier snapshots.

### Task 7: Freeze v25 and run the sole evaluator

**Files:**
- Create: ten `test-results/skills/snapshots/writing-ai-requirements-v25-*` production snapshots
- Create: `test-results/skills/snapshots/writing-ai-requirements-v25-replay-verifier.mjs`
- Create: `test-results/skills/scenarios/writing-ai-requirements-v25-attempt-1.md`
- Create: `test-results/skills/requests/writing-ai-requirements-v25-attempt-1-request.md`
- Create: `test-results/skills/invocations/writing-ai-requirements-v25-attempt-1-invocation.json`

- [ ] Freeze exact production bytes and verify ten inputs and eight runtime modules.
- [ ] Stable-read the helper with `O_RDONLY | O_NOFOLLOW`, root containment, device/inode/size/mtime checks, one descriptor read, and data-URL import.
- [ ] Pass the prestart test and prove evaluator outputs are absent or newer than start.
- [ ] After the recorded start, spawn exactly one `fork_turns: "none"` evaluator and never restart it.

### Task 8: Bind evidence and verify

**Files:**
- Create: `test-results/skills/raw/writing-ai-requirements-v25-attempt-1-green.md`
- Create: `test-results/skills/results/writing-ai-requirements-v25-attempt-1-result.json`
- Create: `test-results/skills/writing-ai-requirements-v25.json`
- Create: `tests/contracts/writing-ai-requirements-v25-evidence.test.mjs`

- [ ] Bind chronology, child-final digest, immutable RED, correction, request, scenario, snapshots, helper, raw, and result.
- [ ] Replay exact-five from stable helper bytes, including blocker rejection, resolution, approval, and architecture routing.
- [ ] Run focused v25 tests.
- [ ] Run `npm test` twice; allow only the five future authoring-Skill `ENOENT` failures.
- [ ] Recheck v21-v24 immutable hashes and report exact hashes, counts, chronology, and remaining risks.
