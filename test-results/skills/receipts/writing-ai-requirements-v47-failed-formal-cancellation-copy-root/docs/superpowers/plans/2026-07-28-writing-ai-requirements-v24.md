# Writing AI Requirements v24 Implementation Plan

> **For Codex:** Execute this plan in the current session with strict red-green-refactor checkpoints. Preserve every v21/v22/v23 immutable capture, snapshot, invocation, result, verifier, and evidence file byte-for-byte.

**Goal:** Correct the v23 role/voice product boundary without technology-name or predicate enumeration, make ambiguous product selections explicitly machine-declared, and prove the same matrix executes against both the current runtime and the frozen v24 runtime.

**Architecture:** Add an optional, closed `semantic_declarations` protocol at the Requirements root. A declaration binds an approved `product_behavior` classification to one exact semantic free-text JSON path. Unmarked finite subject-led selections fail closed as architecture choices; existing determiner-led imperatives remain product language. Replace closed structural verb matching with explainable syntax-shape rules for role complements, passive provider relations, role-subject relations, and active structural clauses. Thread path-aware declaration context through semantic validation. Freeze the final runtime and schemas only after the complete matrix is green.

**Tech Stack:** Node.js ESM, `node:test`, JSON Schema Draft 2020-12, data-URL module imports, SHA-256 evidence bindings.

---

## Task 1: Establish a replayable v24 RED baseline

**Files:**

- Create: `tests/contracts/writing-ai-requirements-v24-open-structural.test.mjs`
- Create: `test-results/skills/writing-ai-requirements-v24-red.json`
- Create provisional v24 snapshots under `test-results/skills/snapshots/`
- Create provisional replay helper under `test-results/skills/replay/`

- [ ] Add all 10 reported failing clauses across all seven semantic locations.
- [ ] Add unseen structural holdouts and product/quality near misses.
- [ ] Add valid explicit `product_behavior` declarations for the original finite product examples.
- [ ] Execute the complete exported matrix against the current runtime.
- [ ] Load the provisional frozen v24 replay helper from a `data:` URL, reconstruct the frozen runtime, execute the same complete matrix, increment a validator-call counter, and assert its exact expected value.
- [ ] Run the focused test and record the genuine failure output and provisional hashes.

## Task 2: Implement the explicit declaration protocol

**Files:**

- Modify: `lib/requirements.mjs`
- Modify: `schemas/requirements.schema.json`
- Modify: `tests/unit/requirements.test.mjs`
- Modify: `tests/unit/requirements-schema-equivalence.test.mjs`
- Modify: `tests/contracts/writing-ai-requirements-v23-role-voice-product.test.mjs`

- [ ] Add `semantic_declarations` as an optional closed root field in runtime and JSON Schema.
- [ ] Require exact semantic free-text JSON paths, `classification: "product_behavior"`, approved source state, and nonempty auditable source references.
- [ ] Reject duplicate, nonexistent, non-string, and non-semantic declaration paths.
- [ ] Thread current JSON path and the validated declaration set through architecture-choice classification.
- [ ] Restrict the finite subject-led selection exemption to explicitly declared paths; preserve invocation-context and determiner-led imperative compatibility.
- [ ] Keep runtime/schema equivalence tests green.

## Task 3: Replace the closed structural predicate boundary

**Files:**

- Modify: `lib/requirements.mjs`
- Modify: `tests/contracts/writing-ai-requirements-v24-open-structural.test.mjs`

- [ ] Recognize role complements structurally (`<subject> <verb> as <technology role>`).
- [ ] Recognize passive provider relations structurally (`<role> <auxiliary> <participle> by <target>`).
- [ ] Recognize role-subject relations structurally (`<technology role> <relation> of <target>`).
- [ ] Recognize active single-target structural clauses without enumerating technology names or business predicates.
- [ ] Preserve term-local negation, conditional/non-committal, invocation, secret, and canonical-marker boundaries.
- [ ] Add unseen predicate/target holdouts and declared/imperative near misses.

## Task 4: Update the cross-runtime authoring contract

**Files:**

- Modify: `skills/writing-ai-requirements/SKILL.md`
- Modify: related authoring-skill contract tests

- [ ] Document when AI authors must emit an explicit `product_behavior` declaration.
- [ ] Define the declaration fields, exact-path binding, approval/source requirements, and fail-closed behavior.
- [ ] Keep instructions runtime-neutral for Codex, Claude, Gemini, and other models.
- [ ] Keep the Skill concise and satisfy its existing word-count and contract constraints.

## Task 5: Finalize immutable v24 artifacts

**Files:**

- Finalize: v24 snapshot bundle
- Finalize: v24 replay verifier/helper
- Create: `tests/contracts/writing-ai-requirements-v24-prestart-audit.test.mjs`
- Create: `tests/contracts/writing-ai-requirements-v24-evidence.test.mjs`
- Create: v23 append-only correction and v24 evidence records

- [ ] Replace provisional snapshots with byte-exact final production/Skill/schema/runtime captures.
- [ ] Bind final hashes, byte counts, mtimes, word count, matrix counts, and replay counter.
- [ ] Assert all v21/v22/v23 immutable artifacts remain unchanged.
- [ ] Run focused v24, legacy semantic, invocation, CLI, schema-equivalence, and evidence tests.
- [ ] Run the v24 prestart audit and freeze the evaluator input.

## Task 6: Run exactly one fresh evaluator and verify stable replay

**Files:**

- Create exactly one v24 evaluator invocation, raw response, normalized result, and evidence binding.

- [ ] Invoke exactly one fresh evaluator only after the prestart audit is green.
- [ ] Validate and bind the raw response and normalized result without rewriting prior evidence.
- [ ] Replay the frozen v24 runtime and complete matrix from stable data-URL imports.
- [ ] Run the full suite twice and compare the expected future-Skill ENOENT boundary.
- [ ] Report final hashes, mtimes, counts, Skill word count, evaluator-attempt count, and any remaining semantic boundary.

