# Writing Requirements Semantic and Secret Safety v19 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Close the reviewed implementation-choice, conjunction-polarity, coordinated-quality, secret-safety, and conservative-negation gaps while preserving every immutable v18 capture byte.

**Architecture:** Keep semantic recognition structural: parse clause-local actions, targets, predicates, and polarity instead of making bare technology names the only signal. Extend the shared `sanitizeStream` boundary once so Project Profile streams and Requirements traversal use the same deterministic, idempotent secret detector. Treat v18 as append-only superseded audit material, authorize only exact v19 frozen bytes, and prove new behavior through one fresh fork-none replay.

**Tech Stack:** Node.js ESM, `node:test`, JSON Schema Draft 2020-12, filesystem descriptor APIs, SHA-256, append-only JSON evidence.

---

### Task 1: Add one discriminating current-runtime RED matrix

**Files:**
- Create: `tests/contracts/writing-ai-requirements-v19-semantics.test.mjs`
- Modify: `tests/unit/requirements.test.mjs`
- Modify: `tests/unit/project-profile.test.mjs`
- Modify: `tests/unit/project-profile-schema-equivalence.test.mjs`

- [ ] **Step 1: Test structural implementation choices in all seven fields**

Reject:

```js
[
  'Store cancellation state in SQLite',
  'Persist cancellation state in Cassandra',
  'Publish cancellation events through NATS',
  'Invoke gRPC',
  'Implement cancellation in TypeScript',
  'Run cancellation on Kubernetes',
  'Use Oracle',
  'Choose RocksDB as the state store',
]
```

Accept the corresponding explicit negative boundaries and ordinary product language such as `Use the cancellation reason selected by the requester`.

- [ ] **Step 2: Test independent RHS predicates and conservative negatives**

Reject the five reviewed mixed conjunctions. Accept shared bare-object negatives plus:

```js
[
  'Do not connect to PostgreSQL',
  'Avoid Kafka',
  'Exclude PostgreSQL',
  'Kafka is not permitted',
]
```

Keep affirmative counterparts rejected.

- [ ] **Step 3: Test coordinated qualities with one matching constraint**

For each machine field, give `Cancellation must be reliable and highly available` only a reliability constraint and require an availability error. Give `Cancellation must be secure and available` only a security constraint and require an availability error. Accept both when both exact constraints exist. Accept all four reviewed negative quality sentences without a quality constraint.

- [ ] **Step 4: Test secret families and idempotence**

For `sk-proj-*`, `ghp_*`, `xoxb-*`, `AKIA*`, Basic authorization, and PEM private keys, require:

```js
const once = sanitizeStream(raw);
assert.equal(once.redacted, true);
assert.doesNotMatch(JSON.stringify(once), new RegExp(escapedRaw));
assert.deepEqual(sanitizeStream(once.value), once);
```

Require Requirements to emit an unsanitized-secret error at every free-text/source-reference location. Require relevant Project Profile stdout/stderr streams to reject raw values and accept sanitizer output. Include punctuation/boundary variants and short ordinary near-misses.

- [ ] **Step 5: Run RED and preserve the output**

Run:

```bash
node --test tests/contracts/writing-ai-requirements-v19-semantics.test.mjs tests/unit/requirements.test.mjs tests/unit/project-profile.test.mjs tests/unit/project-profile-schema-equivalence.test.mjs
```

Expected: failures identify missing structural technologies, RHS predicate splitting, coordinated availability, `cannot`/shared-negative polarity, and six secret families.

### Task 2: Implement structural architecture polarity

**Files:**
- Modify: `lib/requirements.mjs`
- Test: `tests/contracts/writing-ai-requirements-v19-semantics.test.mjs`
- Test: `tests/unit/requirements.test.mjs`

- [ ] **Step 1: Extend action families**

Add clause-local actions for connect/invoke, emit/dispatch/publish, retrieve/persist/store, implement, and run/deploy. Each action retains a compatible family so pairing remains local.

- [ ] **Step 2: Recognize explicit technology-target structures**

Collect targets only when bound to an implementation-selecting predicate, for example:

```js
/(?:use|choose|select|adopt)\s+<technology-target>/
/(?:store|persist)\b[^.;]*\b(?:in|on)\s+<technology-target>/
/(?:publish|emit|dispatch)\b[^.;]*\b(?:to|through|via)\s+<technology-target>/
/(?:invoke|implement|run)\b[^.;]*\b(?:in|on)?\s*<technology-target>/
```

Use technology-shaped identifiers and a bounded seed vocabulary only as target classification; do not reject an ordinary domain noun without a selecting implementation structure.

- [ ] **Step 3: Split predicate-bearing `and` conjuncts**

Treat a RHS conjunct beginning with a compatible independent action as a new architecture clause even when the action was absent from v18. Keep coordinated bare targets under one action in one clause.

- [ ] **Step 4: Make negative action and postfix forms term-local**

Recognize `do not <action>`, `avoid`, `exclude`, and `<target> is not permitted` as negative. Confirm the same action/target without negation remains affirmative.

- [ ] **Step 5: Run architecture GREEN**

Run the v18 and v19 semantic matrices plus `tests/unit/requirements.test.mjs`. Expect current v19 behavior green and frozen v18 unchanged.

### Task 3: Implement coordinated quality polarity

**Files:**
- Modify: `lib/requirements.mjs`
- Test: `tests/contracts/writing-ai-requirements-v19-semantics.test.mjs`
- Test: `tests/unit/requirements.test.mjs`

- [ ] **Step 1: Replace unconditional quality `and` splitting**

Split at `and` only for an independent RHS modal/predicate. Preserve shared adjective complements (`reliable and highly available`) and shared postfix negation (`Reliability and availability are not required`).

- [ ] **Step 2: Recognize coordinated availability**

Match `and available` / `and highly available` only inside a retained quality-predicate clause. Do not turn ordinary evidence such as `An approved rule is available` into a quality promise.

- [ ] **Step 3: Extend negative morphology**

Treat `cannot be required`, `cannot be <quality>`, shared postfix `are not required`, and one negated predicate governing coordinated qualities as negative. Do not allow that negation to cross an independently split positive predicate.

- [ ] **Step 4: Require one exact constraint per positive claim**

Iterate every positive claim in the retained clause and check its compatible canonical attribute independently.

- [ ] **Step 5: Run quality GREEN**

Run current v19, all existing quality tests, and the complete v18 matrix. Expect all current behavior tests to pass without changing a v18 snapshot.

### Task 4: Extend the shared secret boundary

**Files:**
- Modify: `lib/project-profile.mjs`
- Modify: `schemas/project-profile.schema.json`
- Test: `tests/unit/project-profile.test.mjs`
- Test: `tests/unit/project-profile-schema-equivalence.test.mjs`
- Test: `tests/unit/requirements.test.mjs`
- Test: `tests/contracts/writing-ai-requirements-v19-semantics.test.mjs`

- [ ] **Step 1: Add canonical redaction reasons**

Add exact enum/reason values for OpenAI project keys, GitHub personal tokens, Slack bot tokens, AWS access-key IDs, Basic authorization, and PEM private keys in both runtime and schema.

- [ ] **Step 2: Redact complete tokens without punctuation**

Use format-normal boundaries and minimum lengths. Preserve surrounding punctuation. Replace a complete PEM private-key block with one marker so no private material remains.

- [ ] **Step 3: Preserve existing markers**

Recognize every old and new `[REDACTED:<reason>]` marker. Sanitizing a sanitized value must return byte-identical value and identical sorted reasons.

- [ ] **Step 4: Verify both consumers**

`validateProjectProfile` must reject raw secret-bearing streams. `validateRequirements` must reject raw secrets before any architecture/quality path exemption, including `source_refs` and terminology terms.

- [ ] **Step 5: Run secret GREEN**

Run the four RED files and schema-equivalence tests. Expect all secret cases, safe near-misses, and existing Bearer/JWT/URI/assignment tests to pass.

### Task 5: Synchronize the cross-runtime Skill contract

**Files:**
- Modify: `skills/writing-ai-requirements/SKILL.md`
- Modify: `tests/contracts/writing-ai-requirements-semantic.test.mjs`

- [ ] **Step 1: Add Skill-contract RED assertions**

Require structural action/target language, predicate-local conjunction polarity, coordinated-quality completeness, reviewed negative boundaries, and the named secret families plus idempotent sanitizer markers.

- [ ] **Step 2: Edit minimally**

Compress existing prose while documenting the new behavior in runtime-neutral language. Keep the single contract block and lifecycle unchanged.

- [ ] **Step 3: Verify size and semantics**

Run:

```bash
wc -w skills/writing-ai-requirements/SKILL.md
node --test tests/contracts/writing-ai-requirements-semantic.test.mjs
```

Expected: at most 700 words and all contract assertions pass.

### Task 6: Append v18 correction and authorize only v19

**Files:**
- Create: `test-results/skills/writing-ai-requirements-v18-semantic-security-correction.json`
- Create: `tests/contracts/writing-ai-requirements-v18-semantic-security-correction.test.mjs`
- Modify: `tests/helpers/frozen-requirements-runtime.mjs`
- Modify: `tests/unit/frozen-requirements-runtime.test.mjs`
- Create: `test-results/skills/snapshots/writing-ai-requirements-v19-*`

- [ ] **Step 1: Snapshot v18 immutable identities**

Before production edits are frozen into v19, record hashes, lengths, and mtimes for all v18 evidence/request/invocation/raw/result/scenario/snapshots/verifier and earlier corrections. Never rewrite those targets.

- [ ] **Step 2: Write correction RED then append once**

Require `capture_status: "valid"` and a semantic/security-superseded status, all five reviewed defect families, exact immutable bindings, and predecessor time ≤ correction recorded time ≤ correction mtime.

- [ ] **Step 3: Freeze ten v19 production inputs and verifier**

Copy exact Skill, both schemas/runtime modules, manifest, approval transaction, graph, router, frontmatter, Project Profile, and CLI. Freeze the final helper as replay verifier. Do not edit frozen or production files afterward.

- [ ] **Step 4: Change execution authority to `{19}`**

Update exact hash/length identities. Versions 2–18 must fail closed. Preserve stable Buffer/O_NOFOLLOW/data-URL loading, isolated decoy behavior, eight-module closure, and hostile helper rejection.

- [ ] **Step 5: Run frozen GREEN**

Run helper policy, current/frozen v19 semantic/security matrices, and all v18 immutable/correction tests.

### Task 7: Capture one fresh v19 evaluator

**Files:**
- Create: `test-results/skills/scenarios/writing-ai-requirements-v19-attempt-1.md`
- Create: `test-results/skills/requests/writing-ai-requirements-v19-attempt-1-request.md`
- Create: `test-results/skills/invocations/writing-ai-requirements-v19-attempt-1-invocation.json`
- Create by evaluator only: `test-results/skills/raw/writing-ai-requirements-v19-attempt-1-green.md`
- Create after evaluator: `test-results/skills/results/writing-ai-requirements-v19-attempt-1-result.json`
- Create: `test-results/skills/writing-ai-requirements-v19.json`
- Create: `tests/contracts/writing-ai-requirements-v19-evidence.test.mjs`

- [ ] **Step 1: Freeze and audit prestart inputs**

Bind request, correction, scenario, ten production snapshots, and replay verifier. Require exact hashes/lengths, mtime before start, and every top-level internal timestamp before start.

- [ ] **Step 2: Spawn exactly once**

Use `fork_turns: "none"` and the frozen request. Require the evaluator final to contain only the exact 71-byte SHA-256 payload.

- [ ] **Step 3: Preserve the natural chain**

Write raw bytes exactly from evaluator output, then a result record, then evidence. Require:

```text
start < response_completed <= raw_mtime <= result_mtime <= observed
```

- [ ] **Step 4: Prove exact-five lifecycle**

Require `REQ-ORD-001` through `REQ-ORD-005`, closed/dense/unique machine data, approval blocking, CAS/TOCTOU checks, register/validate/route ordering, and no downstream coding.

### Task 8: Final verification and drift audit

**Files:**
- Test: `tests/unit/*.test.mjs`
- Test: `tests/contracts/*.test.mjs`
- Audit: all v18 immutable bindings and all v19 current/frozen inputs

- [ ] **Step 1: Run focused suites**

Run Requirements, Project Profile, schema equivalence, helper, Skill semantic, v18 correction, v19 semantic, and v19 evidence tests.

- [ ] **Step 2: Run all unit and contract tests**

Run:

```bash
node --test tests/unit/*.test.mjs tests/contracts/*.test.mjs
```

Report exact pass/fail counts. Do not hide the five known future-Skill `ENOENT` failures if they remain.

- [ ] **Step 3: Run immutable/drift audit**

Rehash every v18 original against the correction binding. Require 10 v19 production snapshots byte-equal to production, helper byte-equal to verifier, scenario byte-equal to its test fixture, only-current policy `{19}`, Skill ≤700 words, exact-five IDs, 71-byte final, stable loader/decoy tests, and truthful timeline.

- [ ] **Step 4: Record workspace integration state**

This workspace is not a Git worktree, so record verification output and hashes instead of inventing a commit or merge step.
