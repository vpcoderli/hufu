# Writing AI Requirements Quality v15 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Correct the v14 replay-evidence claim, enforce term-local architecture and polarity semantics in every machine-text field, then create a genuinely replayable immutable v15 evidence set.

**Architecture:** Keep v14 evidence bytes immutable and append a correction declaring that its historical verifier bytes are unavailable. Replace clause-wide architecture exemptions with a per-term classifier: every architecture term is positive unless that exact occurrence is locally negated or is the subject of its own precise product-language exception. Freeze the stabilized v15 production inputs and replay verifier before dispatch, and make the v15 contract dynamically import only that frozen verifier.

**Tech Stack:** Node.js ESM, `node:test`, JSON evidence records, SHA-256 content identities, local skill Markdown.

---

### Task 1: Make v14 Replay Claims Honest

**Files:**
- Create: `test-results/skills/writing-ai-requirements-v14-replay-verifier-correction.json`
- Modify: `tests/contracts/writing-ai-requirements-v14-evidence.test.mjs`
- Preserve unchanged: every existing v14 evidence, invocation, request, result, raw response, and production snapshot

- [ ] **Step 1: Rewrite the v14 contract test before creating the correction**

Remove every import and call of `tests/helpers/frozen-requirements-runtime.mjs`. Add assertions that the correction:

```js
assert.equal(correction.capture_status, "valid");
assert.equal(correction.replay_status, "verifier_snapshot_unavailable");
assert.equal(correction.status, "semantic_contract_superseded");
assert.equal(correction.historical_runtime_verifier.bytes_preserved, false);
assert.equal(
  correction.historical_runtime_verifier.sha256,
  "sha256:5f39093885f7cffe815f05d3a3fcf36a69502ab76578a463d3f0dcae47c1c427",
);
assert.equal(correction.historical_runtime_verifier.byte_length, 15335);
```

Also verify the correction binds the original hashes of the v14 evidence, invocation, request, result, raw response, and ten snapshots.

- [ ] **Step 2: Run the v14 contract and verify RED**

Run:

```bash
node --test tests/contracts/writing-ai-requirements-v14-evidence.test.mjs
```

Expected: FAIL with `ENOENT` for `writing-ai-requirements-v14-replay-verifier-correction.json`; no failure may come from a syntax error.

- [ ] **Step 3: Create the append-only correction**

Create JSON with:

```json
{
  "schema_version": 1,
  "record_type": "historical_replay_verifier_correction",
  "subject_version": 14,
  "capture_status": "valid",
  "replay_status": "verifier_snapshot_unavailable",
  "status": "semantic_contract_superseded",
  "historical_runtime_verifier": {
    "path": "tests/helpers/frozen-requirements-runtime.mjs",
    "sha256": "sha256:5f39093885f7cffe815f05d3a3fcf36a69502ab76578a463d3f0dcae47c1c427",
    "byte_length": 15335,
    "bytes_preserved": false
  }
}
```

Extend it with exact `bound_files` records for all fifteen immutable v14 artifacts and a statement that the current helper cannot impersonate the unavailable historical verifier.

- [ ] **Step 4: Run the v14 contract and verify GREEN**

Run the command from Step 2. Expected: all v14 tests pass without executing a requirements lifecycle.

### Task 2: Add Cross-Field Architecture and Polarity Regressions

**Files:**
- Modify: `tests/unit/requirements.test.mjs`
- Modify: `tests/contracts/writing-ai-requirements-semantic.test.mjs`

- [ ] **Step 1: Add seven-field rejection tests**

For each of the seven machine-text fields, assert rejection of:

```js
[
  "Emit cancellation events to Kafka",
  "Retrieve cancellation state from a database",
  "Put cancellation records in DynamoDB",
  "Communicate via Kafka",
  "Dispatch cancellation jobs to SQS",
  "Connect to PostgreSQL",
  "Send the queue position through Kafka",
]
```

The expected issue must identify forbidden architecture language.

- [ ] **Step 2: Add product-language and local-polarity acceptance tests**

For each machine-text field, assert acceptance of:

```js
[
  "The request carries a queue position",
  "Kafka cannot be used",
  "Use of Kafka is prohibited",
  "Reliability is not necessary",
]
```

Add mixed-clause probes proving that a negation or product exception for one term cannot exempt another term later in the clause.

- [ ] **Step 3: Add Skill-contract assertions**

Require `skills/writing-ai-requirements/SKILL.md` to state:

```text
Each architecture term is an implementation choice by default.
Only term-local negation or that term's precise product-language exception can exempt it.
```

Keep the Skill at no more than 700 words.

- [ ] **Step 4: Run focused tests and verify RED**

Run:

```bash
node --test tests/unit/requirements.test.mjs tests/contracts/writing-ai-requirements-semantic.test.mjs
```

Expected: the new architecture sentences are incorrectly accepted, at least one queue/Kafka sentence is incorrectly accepted, and the new Skill wording is absent.

### Task 3: Implement Per-Term Architecture Semantics

**Files:**
- Modify: `lib/requirements.mjs`
- Modify: `skills/writing-ai-requirements/SKILL.md`

- [ ] **Step 1: Enumerate architecture occurrences**

Replace clause-level action-gated detection with a helper that returns every architecture-term match with its `term`, `start`, and `end`. It must inspect every match in each clause, not stop after one exemption.

- [ ] **Step 2: Classify term-local polarity**

For each term occurrence, accept only if its bounded local context proves one of these forms:

```text
Kafka cannot be used
Use of Kafka is prohibited
Kafka is not required
without Kafka
do not use Kafka
Reliability is not necessary
```

Negation must not cross comma/semicolon/conjunction boundaries and must not carry from one architecture or quality term to another.

- [ ] **Step 3: Implement precise product exceptions**

Permit `queue`, `queues`, `file`, or other preserved generic product terms only when that exact matched term is immediately followed by its allowed product noun. In particular:

```text
queue position
queue rank
queue number
```

may exempt the `queue` occurrence, but cannot exempt a separate `Kafka` or `SQS` occurrence in the same clause.

- [ ] **Step 4: Update Skill guidance**

Describe term-local default-positive semantics and the precise-exception rule without expanding the Skill past 700 words.

- [ ] **Step 5: Run focused tests and verify GREEN**

Run the command from Task 2 Step 4. Expected: all focused requirements and semantic-contract tests pass.

- [ ] **Step 6: Run all pre-freeze tests**

Run:

```bash
node --test tests/unit/*.test.mjs tests/contracts/*.test.mjs
```

Expected: no failures except the five explicitly future v15 evidence files that do not exist yet.

### Task 4: Add and Stabilize Trusted Policy Version 15

**Files:**
- Modify: `tests/unit/frozen-requirements-runtime.test.mjs`
- Modify: `tests/helpers/frozen-requirements-runtime.mjs`

- [ ] **Step 1: Hash stabilized production inputs**

Compute SHA-256 and byte length for the ten production inputs:

```text
skills/writing-ai-requirements/SKILL.md
schemas/requirements.schema.json
lib/requirements.mjs
lib/manifest.mjs
lib/approval-transaction.mjs
lib/graph.mjs
lib/router.mjs
lib/frontmatter.mjs
lib/project-profile.mjs
bin/ai-sdlc.mjs
```

- [ ] **Step 2: Add a failing version-15 policy test**

Assert that `frozenRequirementsExecutionPolicy(15)` exists and contains exact fixed source and runtime dependency identities for the stabilized bytes. Expected before implementation: `undefined`.

- [ ] **Step 3: Run the helper unit test and verify RED**

Run:

```bash
node --test tests/unit/frozen-requirements-runtime.test.mjs
```

Expected: only the new version-15 policy test fails.

- [ ] **Step 4: Add the fixed version-15 policy**

Add a `TRUSTED_EXECUTION_POLICIES` entry for version 15 with the ten source records and eight runtime bundle mappings. Do not place the helper's own hash in its policy.

- [ ] **Step 5: Run helper and full tests and verify GREEN**

Run the helper test, then the full pre-freeze suite. After both pass with only the expected future evidence absences, declare production and helper bytes frozen.

### Task 5: Freeze v15 Inputs and Dispatch the Fresh Scenario

**Files:**
- Create: ten `test-results/skills/snapshots/writing-ai-requirements-v15-*` production snapshots
- Create: `test-results/skills/snapshots/writing-ai-requirements-v15-replay-verifier.mjs`
- Create: `test-results/skills/requests/writing-ai-requirements-v15-attempt-1-request.md`
- Create: `test-results/skills/invocations/writing-ai-requirements-v15-attempt-1-invocation.json`

- [ ] **Step 1: Copy the stable bytes**

Copy the ten production files and the stable replay helper. Record exact path, SHA-256, byte length, mtime, and mtime-ms for all frozen files.

- [ ] **Step 2: Write the exact scenario request**

Require a fresh `fork_turns: "none"` agent to create exactly five requirement artifacts through the natural lifecycle, use only the frozen v15 verifier/runtime, write only the raw and result files, and return exactly the requested 71-byte completion text.

- [ ] **Step 3: Write and freeze the invocation record**

Bind scenario request, ten production snapshots, frozen verifier snapshot, fixed policy, runtime closure, task name, and output paths. Do not edit any frozen input after this point.

- [ ] **Step 4: Run the prestart audit**

Verify:

```text
10/10 production snapshots equal their stabilized production sources
frozen verifier equals the stable helper
version-15 policy matches the invocation's ten inputs and eight runtime modules
dynamic import of the frozen verifier can execute the v15 lifecycle
every frozen file mtime precedes recorded_started_at
```

- [ ] **Step 5: Dispatch one fresh agent**

Spawn exactly one agent named `requirements_v15_attempt_1_frozen_replay_behavior` with `fork_turns: "none"` and the frozen request contents. Wait for its result and independently verify its files and exact final text.

### Task 6: Bind v15 Evidence to the Frozen Verifier

**Files:**
- Create: `test-results/skills/writing-ai-requirements-v15.json`
- Create: `test-results/skills/results/writing-ai-requirements-v15-attempt-1-result.json`
- Create: `test-results/skills/raw/writing-ai-requirements-v15-attempt-1-green.md`
- Create: `tests/contracts/writing-ai-requirements-v15-evidence.test.mjs`

- [ ] **Step 1: Add the v15 contract test before the evidence record**

The contract must dynamically import:

```js
const verifierUrl = `${pathToFileURL(frozenVerifierPath).href}?sha256=${verifierHash}`;
const verifier = await import(verifierUrl);
```

It must never import `tests/helpers/frozen-requirements-runtime.mjs`.

- [ ] **Step 2: Prove current-helper independence**

Create a temporary modified copy of the current helper, then execute the v15 lifecycle using the frozen snapshot import. Verify that the modified copy is never loaded and the frozen verifier hash remains the evidence-bound hash.

- [ ] **Step 3: Run v15 contract and verify RED**

Expected: `ENOENT` for the missing v15 evidence/result/raw records, not a parser or import error.

- [ ] **Step 4: Create result and evidence records**

Bind the child final text, raw output, result, invocation, request, ten production snapshots, frozen verifier, v14 correction, lifecycle trace, exact-five output set, policy, and runtime closure.

- [ ] **Step 5: Run v15 contract and verify GREEN**

Expected: all v15 contract tests pass using only the frozen verifier snapshot.

### Task 7: Final Immutability and Regression Verification

**Files:**
- Verify only; no post-freeze edits to production, helper, or v15 snapshots

- [ ] **Step 1: Verify production equivalence**

Confirm all ten v15 production snapshots remain byte-identical to production and the frozen verifier remains byte-identical to its recorded hash.

- [ ] **Step 2: Verify old-version immutability**

Confirm the recorded v14 hashes are unchanged and the v14 test reports replay unavailable rather than executing through the current helper.

- [ ] **Step 3: Run focused evidence tests**

Run:

```bash
node --test tests/unit/requirements.test.mjs tests/unit/frozen-requirements-runtime.test.mjs tests/contracts/writing-ai-requirements-semantic.test.mjs tests/contracts/writing-ai-requirements-v14-evidence.test.mjs tests/contracts/writing-ai-requirements-v15-evidence.test.mjs
```

Expected: zero failures.

- [ ] **Step 4: Run the complete suite**

Run:

```bash
node --test tests/unit/*.test.mjs tests/contracts/*.test.mjs
```

Expected: zero failures and only explicitly skipped tests, if any.

- [ ] **Step 5: Check Skill size and immutable hashes**

Run `wc -w skills/writing-ai-requirements/SKILL.md` and a SHA-256 manifest audit. Expected: at most 700 words and every recorded path/hash/length matches.
