# Writing Requirements Replay v16 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the superseded v15 replay contract with a fresh v16 capture whose verifier is stable-read once and imported from its verified bytes, while current execution authority is limited to v16.

**Architecture:** The current frozen-runtime helper owns only an exact-byte v16 execution policy. The v16 evidence contract independently opens the verifier with `O_NOFOLLOW`, compares path and descriptor metadata before and after one descriptor read, verifies recorded hash/length/mtime, and imports a base64 `data:` URL made from that verified `Buffer`. Historical v14/v15 captures remain immutable and receive append-only corrections.

**Tech Stack:** Node.js ESM, `node:test`, filesystem descriptor APIs, SHA-256, existing frozen requirements lifecycle.

---

### Task 1: Prove the three replay defects

**Files:**
- Create: `tests/contracts/writing-ai-requirements-v16-evidence.test.mjs`
- Modify: `tests/unit/frozen-requirements-runtime.test.mjs`

- [ ] **Step 1: Add a TOCTOU replacement test**

Create a trusted temporary verifier, record its identity/hash/size/mtime, replace its path after verification, and assert the imported namespace still comes from the originally verified bytes.

- [ ] **Step 2: Add the current-policy rejection matrix**

Assert `frozenRequirementsExecutionPolicy(version)` is `undefined` for every version from 2 through 15 and that correct v14/v15 bundles cannot execute through the current helper.

- [ ] **Step 3: Add a real isolated replay-root decoy test**

Construct the full v16 snapshot layout in a temporary package root, put an invalid module at `tests/helpers/frozen-requirements-runtime.mjs`, import the verifier bytes through the stable loader, and execute the frozen runtime without loading the decoy.

- [ ] **Step 4: Run RED**

Run:

```bash
node --test tests/unit/frozen-requirements-runtime.test.mjs tests/contracts/writing-ai-requirements-v16-evidence.test.mjs
```

Expected: failures identify path re-import, historical v14/v15 authority, and missing v16 authority.

### Task 2: Implement the v16-only helper policy

**Files:**
- Modify: `tests/helpers/frozen-requirements-runtime.mjs`
- Test: `tests/unit/frozen-requirements-runtime.test.mjs`

- [ ] **Step 1: Remove v14/v15 identities and policies**

Delete the trusted v14/v15 constants from the current helper. Keep generic closure validation unchanged.

- [ ] **Step 2: Add exact v16 identities**

Bind the unchanged ten production inputs to v16 snapshot paths and current hashes/lengths. Build one v16 runtime bundle and one policy-map entry.

- [ ] **Step 3: Run the policy GREEN**

Run:

```bash
node --test tests/unit/frozen-requirements-runtime.test.mjs
```

Expected: every current-helper version 2–15 is rejected, v16 exact-byte fixtures execute, and generic fail-closed tests pass.

### Task 3: Implement one-read verifier loading

**Files:**
- Modify: `tests/contracts/writing-ai-requirements-v16-evidence.test.mjs`

- [ ] **Step 1: Stable-read exactly once**

Resolve containment, `lstat` the path, open with `O_RDONLY | O_NOFOLLOW`, compare `dev`/`ino`/size/mtime against `fstat`, read once from the handle, repeat descriptor and path checks, then verify recorded hash/length/mtime.

- [ ] **Step 2: Import exact bytes**

Create `data:text/javascript;base64,${bytes.toString('base64')}` and dynamically import that URL. Never import the verifier path.

- [ ] **Step 3: Run loader and isolated-root GREEN**

Run:

```bash
node --test tests/contracts/writing-ai-requirements-v16-evidence.test.mjs
```

Expected: replacement after verification cannot change imported bytes, the real decoy is never loaded, and the isolated frozen lifecycle succeeds.

### Task 4: Append the v15 correction

**Files:**
- Create: `test-results/skills/writing-ai-requirements-v15-replay-contract-correction.json`
- Modify: `tests/contracts/writing-ai-requirements-v15-evidence.test.mjs`

- [ ] **Step 1: Add a correction-first RED contract**

Require `capture_status: valid`, `status: replay_contract_superseded`, the three reviewed defects, and exact bindings for v15 evidence/invocation/request/result/raw, ten production snapshots, and the old verifier snapshot.

- [ ] **Step 2: Write the append-only correction**

Record that v15 verifier bytes contain obsolete v14 authority, its loader had a hash/import TOCTOU, and its decoy test was outside the true resolution path. Do not alter any v14/v15 original.

- [ ] **Step 3: Run correction GREEN and immutable audit**

Hash every bound original and compare it to the correction.

### Task 5: Freeze and capture v16

**Files:**
- Create: `test-results/skills/snapshots/writing-ai-requirements-v16-*`
- Create: `test-results/skills/requests/writing-ai-requirements-v16-attempt-1-request.md`
- Create: `test-results/skills/invocations/writing-ai-requirements-v16-attempt-1-invocation.json`
- Create: `test-results/skills/raw/writing-ai-requirements-v16-attempt-1-green.md`
- Create: `test-results/skills/results/writing-ai-requirements-v16-attempt-1-result.json`
- Create: `test-results/skills/writing-ai-requirements-v16.json`

- [ ] **Step 1: Freeze ten production inputs plus the helper**

Copy exact production bytes to v16 paths, record SHA-256/length/mtime, and then make no further production/helper edits.

- [ ] **Step 2: Record request and invocation before start**

Require fork `none`, exact-five artifacts, frozen-only validation, two authorized capture outputs, and a 71-byte digest final.

- [ ] **Step 3: Run the only fresh v16 fork**

Capture the natural child lifecycle without editing raw/result.

- [ ] **Step 4: Write v16 evidence**

Bind the capture, stable verifier, v15 correction, policy, closure, timing, exact-five IDs, and immutable records.

### Task 6: Final verification

**Files:**
- Test: `tests/contracts/writing-ai-requirements-v16-evidence.test.mjs`
- Test: `tests/contracts/writing-ai-requirements-semantic.test.mjs`
- Test: `tests/unit/requirements.test.mjs`

- [ ] **Step 1: Run focused suites**

Verify v16 replay, all 448 functional probes, 694-word Skill contract, corrections, and helper security tests.

- [ ] **Step 2: Run the full suite**

Run:

```bash
node --test tests/unit/*.test.mjs tests/contracts/*.test.mjs
```

Expected: only the five pre-existing future-Skill `ENOENT` failures remain.

- [ ] **Step 3: Run final drift audit**

Verify all v14/v15 originals, all v16 frozen inputs, production/snapshot equality, current-helper/verifier equality, capture digests, and pre-start mtimes.
