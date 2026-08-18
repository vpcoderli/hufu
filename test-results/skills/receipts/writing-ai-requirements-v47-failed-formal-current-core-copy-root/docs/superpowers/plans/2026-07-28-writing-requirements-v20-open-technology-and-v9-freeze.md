# Writing Requirements v20 Open-Technology and v9 Freeze Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Close arbitrary positive technology-selection escapes and make profiling-project v9 execute only its embedded historical validator, then publish an immutable v20 replay record.

**Architecture:** Replace technology-name recognition with action/role classification: implementation-bearing actions make their object an architecture target by default, while narrow product-language predicates explicitly exempt domain objects and ordinary user behavior. Historical v9 imports its hash-bound embedded validator from one verified Buffer data URL. v19 is append-only corrected; v20 alone receives execution authority.

**Tech Stack:** Node.js ESM, `node:test`, Draft 2020-12/Ajv, SHA-256 evidence records, stable Buffer/data-URL replay.

---

### Task 1: Freeze Audit and RED Matrices

**Files:**
- Create: `tests/contracts/writing-ai-requirements-v20-open-technology.test.mjs`
- Modify: `tests/contracts/profiling-project-v9-evidence.test.mjs`

- [ ] Add a seven-field matrix rejecting Redpanda, Firestore, Elasticsearch, Snowflake, Terraform, Docker, lowercase and punctuated forms, action variants, multiword targets, and holdout names absent from production source.
- [ ] Add accepted product-language controls covering Order, Cancellation, Policy, Schedule, History, requester decisions, cancellation reasons, approved options, and normal user verbs.
- [ ] Add a v9 test that imports `request.validator.text` from one hash-verified Buffer data URL and proves a current-only secret family cannot alter frozen-v9 behavior.
- [ ] Run:

```bash
node --test tests/contracts/writing-ai-requirements-v20-open-technology.test.mjs tests/contracts/profiling-project-v9-evidence.test.mjs
```

Expected: technology matrix and frozen-v9 execution test fail for the two reported causes, with no fixture or syntax errors.

### Task 2: Structural Technology Classifier

**Files:**
- Modify: `lib/requirements.mjs`
- Modify: `skills/writing-ai-requirements/SKILL.md`
- Test: `tests/contracts/writing-ai-requirements-v20-open-technology.test.mjs`
- Test: `tests/contracts/writing-ai-requirements-semantic.test.mjs`

- [ ] Make selection, storage, messaging, invocation, implementation, and runtime relations architecture-bearing independent of a technology vocabulary.
- [ ] Implement narrow product-role exemptions based on the whole target phrase and predicate context; do not add reported or holdout technology names to production literals.
- [ ] Preserve clause-local explicit negative forms and all existing v18/v19 regression boundaries.
- [ ] Extend the Skill contract to state that unknown bare implementation targets remain architecture choices.
- [ ] Run the RED matrix and existing semantic suites until both are green.

### Task 3: Frozen v9 Validator Execution

**Files:**
- Modify: `tests/contracts/profiling-project-v9-evidence.test.mjs`

- [ ] Remove current project-profile parser/validator from historical assertions.
- [ ] Verify embedded source SHA-256 and byte length, import exactly that Buffer through a base64 data URL, and use its parser, validator, and sanitizer.
- [ ] Compile the embedded schema text rather than the current schema path.
- [ ] Keep a discriminating test showing current sanitizer drift and frozen-v9 behavior differ while v9 remains governed by embedded bytes.
- [ ] Run the full profiling v9 evidence test green.

### Task 4: Append v19 Correction and Freeze v20

**Files:**
- Create: `tests/contracts/writing-ai-requirements-v19-open-technology-correction.test.mjs`
- Create: `test-results/skills/writing-ai-requirements-v19-open-technology-correction.json`
- Create: `test-results/skills/snapshots/writing-ai-requirements-v20-*`
- Modify: `tests/helpers/frozen-requirements-runtime.mjs`
- Modify: `tests/unit/frozen-requirements-runtime.test.mjs`

- [ ] Write and observe a failing correction-record test.
- [ ] Bind every immutable v19 capture byte and the predecessor v18 correction without modifying them.
- [ ] Freeze exactly ten production inputs and one replay verifier after all production changes are complete.
- [ ] Change execution authority to only v20; prove v2-v19 fail closed and the closure is exactly eight modules.
- [ ] Execute the complete v20 matrix through current and true frozen v20 runtimes.

### Task 5: Fresh v20 Evidence

**Files:**
- Create: `test-results/skills/scenarios/writing-ai-requirements-v20-attempt-1.md`
- Create: `test-results/skills/requests/writing-ai-requirements-v20-attempt-1-request.md`
- Create: `test-results/skills/invocations/writing-ai-requirements-v20-attempt-1-invocation.json`
- Create: `test-results/skills/raw/writing-ai-requirements-v20-attempt-1-green.md`
- Create: `test-results/skills/results/writing-ai-requirements-v20-attempt-1-result.json`
- Create: `test-results/skills/writing-ai-requirements-v20.json`
- Create: `tests/contracts/writing-ai-requirements-v20-evidence.test.mjs`

- [ ] Audit every prestart hash, length, mtime, and internal `recorded_at` before spawning.
- [ ] Spawn exactly one evaluator with `fork_turns: none`.
- [ ] Require a digest-only 71-byte final, exact-five artifacts, stable Buffer/data URL, hostile decoy, eight-module closure, and only-v20 policy.
- [ ] Record response, raw, result, child observation, and evidence in actual temporal order.
- [ ] Replay the exact-five lifecycle through the frozen verifier.

### Task 6: Final Verification

**Files:**
- Test all files above.

- [ ] Verify every v19 evidence, snapshot, invocation, request, raw, result, scenario, and correction predecessor hash remains unchanged.
- [ ] Run focused current/frozen semantic, profiling v9, correction, evidence, helper, schema-equivalence, and lifecycle tests.
- [ ] Run `npm test`; only the five already absent future Skill files may fail with ENOENT.
- [ ] Report exact v20 hashes, byte lengths, timestamps, test counts, and remaining known failures.
