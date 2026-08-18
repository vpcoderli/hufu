# Requirements Clause Semantic Hardening Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:test-driven-development and superpowers:writing-skills for implementation and behavioral verification.

**Goal:** Replace whole-sentence implementation and quality regex matching with clause-first, term/action-local semantic analysis while preserving all historical probes and evidence bytes.

**Architecture:** Split every Machine-facing string at punctuation, contrast/temporal boundaries, and affirmative action conjunctions before classification. Within each clause, pair architecture targets with compatible actions and determine polarity for that action/target pair; classify quality claims by noun/adjective aliases with clause-local polarity. Product file inputs are explicit exceptions, while state persistence to a file remains an implementation choice.

**Tech Stack:** Node.js ESM, `node:test`, Draft 2020-12 JSON Schema, Markdown skill contracts, SHA-256 evidence bindings.

---

### Task 1: Add architecture and quality regression probes

**Files:**
- Modify: `tests/unit/requirements.test.mjs`

- [x] Add every new affirmative architecture probe to all seven Machine text field families and require rejection.
- [x] Add the mixed negative/positive clause probe and require rejection.
- [x] Add both product-file input probes and require acceptance.
- [x] Add every new affirmative quality morphology probe to all seven Machine text field families and require rejection when `quality_attributes` is empty.
- [x] Add all five negative quality forms and require acceptance.
- [x] Run the focused unit test and capture the expected RED failures before implementation.

### Task 2: Implement clause-first semantic analysis

**Files:**
- Modify: `lib/requirements.mjs`
- Modify: `tests/unit/requirements.test.mjs`

- [x] Introduce a clause splitter for punctuation, contrast/temporal boundaries, and `and` followed by an affirmative action inflection.
- [x] Replace broad whole-sentence architecture regexes with clause-local architecture target/action candidate detection.
- [x] Evaluate modal and imperative negation, `without using`, and `rather than` for the same action/target candidate only.
- [x] Support action-led, noun-led, and technology-subject architecture statements.
- [x] Exempt `file to upload` and `file attachment` product inputs without exempting write/read/state persistence to a file.
- [x] Expand quality noun/adjective aliases and evaluate their polarity within the same clause.
- [x] Verify the complete existing and new Requirements unit probes are GREEN.

### Task 3: Update and behavior-test the skill contract

**Files:**
- Modify: `tests/contracts/writing-ai-requirements-semantic.test.mjs`
- Modify: `skills/writing-ai-requirements/SKILL.md`

- [x] Add a RED contract for clause-local action/target analysis, quality morphology, and product-file input exceptions.
- [x] Update the skill instructions minimally and keep the file at no more than 700 words.
- [x] Run semantic and authoring-skill contracts.

### Task 4: Record immutable v8 supersession

**Files:**
- Modify: `tests/contracts/writing-ai-requirements-v8-evidence.test.mjs`
- Create: `test-results/skills/writing-ai-requirements-v8-semantic-validator-correction.json`

- [x] Preserve the v8 evidence, invocation, request, result, and raw files byte-for-byte.
- [x] Add a RED contract requiring a `semantic_validator_superseded` correction for the two missed semantic categories.
- [x] Record immutable v8 hashes, the frozen v8 validator hash, the superseding validator hash, and exact missed probe groups.
- [x] Verify the historical v8 contract without binding current production files to obsolete snapshots.

### Task 5: Freeze and run final fresh v11 behavior evidence

**Files:**
- Create: eight `test-results/skills/snapshots/writing-ai-requirements-v11-*` files
- Create: `test-results/skills/requests/writing-ai-requirements-v11-attempt-1-request.md`
- Create: `test-results/skills/invocations/writing-ai-requirements-v11-attempt-1-invocation.json`
- Create: `test-results/skills/raw/writing-ai-requirements-v11-attempt-1-green.md`
- Create: `test-results/skills/results/writing-ai-requirements-v11-attempt-1-result.json`
- Create: `test-results/skills/writing-ai-requirements-v11.json`
- Create: `tests/contracts/writing-ai-requirements-v11-evidence.test.mjs`

- [x] Freeze the same eight production files after all logic, skill, and focused tests are final.
- [x] Precreate the request and invocation before evaluator start.
- [x] Run a fresh evaluator with `fork_turns: none`, exact-five output, and a digest-only child final.
- [x] Record the exact 71-byte `sha256:<digest>` child payload and its payload SHA-256.
- [x] Contract-test lifecycle ordering, exact-five behavior, current production bindings, correction ancestry, and result/raw hashes.

### Task 6: Final verification

**Files:**
- Verify all modified and created files.

- [x] Run focused Requirements tests and adversarial semantic probes.
- [x] Run `npm test`; only the five known future-skill `ENOENT` failures are allowed.
- [x] Recompute v8 immutable hashes and confirm exact preservation.
- [x] Confirm all v11 snapshots equal current production files and the skill remains at most 700 words.

## Clarification appended 2026-07-28: response completion versus child final

`captured_completed_at` in evaluator result files records when the simulated
response became complete in memory. It is not the later child-tool final return
instant. The honest lifecycle is: frozen request/invocation no later than
`recorded_started_at`; response completion no earlier than start; raw/result
finalization after response completion; controller verification after both
files exist and the digest-only child final has returned. Do not reverse this
order or rename response completion as child completion. When the exact
child-return instant was not captured, record a later controller verification
boundary instead of inventing a timestamp.
