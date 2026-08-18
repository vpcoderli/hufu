# writing-ai-requirements v41 Portable Transcript Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans
> to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for
> tracking.

**Goal:** Preserve complete transcript identity for all three archived RED
replays across legal temporary-root aliases and supported Node.js internal
source positions without changing any v31-v40 byte.

**Architecture:** A v41 wrapper composes v39's safe spawn, resolves the copied
root's logical/physical path and file-URL spellings, applies four narrow
normalization classes, and compares every normalized byte with one fixed
snapshot per archive.

**Tech Stack:** Node.js ESM (`node >=20`), `node:test`, `spawnSync`,
`realpathSync`, `pathToFileURL`, stable filesystem reads, SHA-256, TAP
transcript fixtures.

---

### Task 1: Freeze predecessor authority

**File:**
- Created before this design and plan:
  `test-results/skills/writing-ai-requirements-v41-v40-final-seal.json`

- [ ] Recompute all eleven v40 path/hash/length records and require zero
  differences.
- [ ] Reverify the linked v39 eight-file, v38 eight-file, and v37 62-file
  seals.
- [ ] Keep every v31-v40 byte unchanged.

### Task 2: Establish exact 2/0/2 RED

**Files:**
- Create:
  `tests/contracts/writing-ai-requirements-v41-portable-transcript.test.mjs`
- Create:
  `test-results/skills/snapshots/writing-ai-requirements-v41-portability-red.tap`
- Create:
  `test-results/skills/writing-ai-requirements-v41-red.json`

- [ ] Run v40's genuine v35 replay with the actual process
  `TMPDIR=/private/tmp` and expect success.
- [ ] Change only one complete Node internal location's line/column digits in a
  genuine v35 spawn result and expect v40 success.
- [ ] Run before a v41 helper or snapshot exists and record exact 2/0/2/0/0
  RED.

### Task 3: Capture portable transcript identities

**Files:**
- Create:
  `test-results/skills/snapshots/writing-ai-requirements-v41-v35-normalized.tap`
- Create:
  `test-results/skills/snapshots/writing-ai-requirements-v41-v36-normalized.tap`
- Create:
  `test-results/skills/snapshots/writing-ai-requirements-v41-v37-normalized.tap`

- [ ] Compute the logical copied root, its `realpath`, and both
  `pathToFileURL(...).href` forms.
- [ ] Deduplicate candidates and replace longest-first with explicit PATH/URL
  tokens, including when adjacent to platform separators.
- [ ] Retain anchored duration normalization and normalize only complete Node
  internal line/column digits.
- [ ] Capture all three archives twice under the default root and twice under
  `/private/tmp`; require one byte identity per archive.
- [ ] Require a synthetic Node-position-only variant to have the same identity.

### Task 4: Implement the v41 verifier

**File:**
- Create:
  `tests/helpers/writing-ai-requirements-v41-portable-transcript.mjs`

- [ ] Pin the three snapshot records by archive id, path, digest, and byte
  length.
- [ ] Stable-read snapshots beneath a resolved root with `O_NOFOLLOW`,
  containment, stable metadata, hash, and byte-length checks.
- [ ] Normalize stdout without broad slash/backslash rewriting or line
  deletion.
- [ ] Compare the complete normalized output byte-for-byte before returning the
  spawn result to v39.
- [ ] Expose one all-archive entrypoint that makes v41 the current replay
  authority.

### Task 5: Complete GREEN and rejection coverage

**File:**
- Replace only the v41 RED contract with final v41 tests.

- [ ] Bind the 2/0/2 RED and reverify the v40/v39/v38/v37 seal chain.
- [ ] Replay exact 8/5/3, 10/1/9, and 20/1/19 under the default root and
  `/private/tmp`.
- [ ] Accept logical/physical path and URL aliases plus changed Node internal
  positions.
- [ ] Preserve every v40 structural rejection and reject an arbitrary extra
  line or changed frame structure.
- [ ] Reject a changed snapshot byte before spawn and retain v39 environment,
  timeout, buffer, and cleanup controls.
- [ ] Create `test-results/skills/writing-ai-requirements-v41.json` with
  evaluator required false and attempts zero.

### Task 6: Verify and seal evidence

- [ ] Run the v41 contract with zero fail/skip/todo.
- [ ] Run `node scripts/generate-requirements-label-policy.mjs --check`.
- [ ] Run the successor targeted set with zero fail/skip/todo.
- [ ] Run `npm test`; require only the five planned future-Skill ENOENT
  failures, zero unexpected failures, and zero skip/todo.
- [ ] Compute every v41 path/hash/length identity.
- [ ] Recompute v40, v39, v38, and v37 seals and require zero changed records.
