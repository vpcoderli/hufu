# writing-ai-requirements v40 Transcript Integrity Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans
> to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for
> tracking.

**Goal:** Add complete normalized transcript identity to all three v39 safe
archived replays without changing any v31-v39 byte.

**Architecture:** A v40 wrapper loads one fixed transcript snapshot per archive
with stable `O_NOFOLLOW` reads, normalizes only copied-root and duration values,
compares all normalized bytes, and then returns the real spawn result to v39's
existing safe checker.

**Tech Stack:** Node.js ESM, `node:test`, `spawnSync`, stable filesystem reads,
SHA-256, TAP transcript fixtures.

---

### Task 1: Freeze predecessor authority

**Files:**
- Created before the v40 design:
  `test-results/skills/writing-ai-requirements-v40-v39-final-seal.json`

- [ ] Recompute the eight v39 path/hash/length records and require zero
  differences.
- [ ] Reverify the linked v38 eight-file and v37 62-file seals.
- [ ] Keep every v31-v39 byte unchanged.

### Task 2: Establish exact 4/0/4 RED

**Files:**
- Create:
  `tests/contracts/writing-ai-requirements-v40-transcript-integrity.test.mjs`
- Create:
  `test-results/skills/snapshots/writing-ai-requirements-v40-transcript-red.tap`
- Create:
  `test-results/skills/writing-ai-requirements-v40-red.json`

- [ ] Build one minimal valid fake TAP transcript and four single-difference
  variants: indented line, extra summary, extra plan, and invalid result
  numbering.
- [ ] Pass every variant through v39's injectable spawn seam while expecting
  rejection.
- [ ] Run before a v40 helper exists and record exact 4/0/4/0/0 RED.

### Task 3: Capture three narrow normalized transcripts

**Files:**
- Create:
  `test-results/skills/snapshots/writing-ai-requirements-v40-v35-normalized.tap`
- Create:
  `test-results/skills/snapshots/writing-ai-requirements-v40-v36-normalized.tap`
- Create:
  `test-results/skills/snapshots/writing-ai-requirements-v40-v37-normalized.tap`

- [ ] Capture stdout by wrapping the real spawn used by each immutable v39
  replay.
- [ ] Replace only the exact copied-root string and numeric values on the two
  anchored duration-line forms.
- [ ] Capture each normalized transcript twice and require byte equality before
  fixing its SHA-256 and byte length.
- [ ] Inspect differences; if none remain, document that no additional dynamic
  field exists.

### Task 4: Implement the v40 transcript verifier

**File:**
- Create:
  `tests/helpers/writing-ai-requirements-v40-transcript-integrity.mjs`

- [ ] Pin three snapshot records by archive id, path, digest, and byte length.
- [ ] Stable-read snapshots beneath a resolved root with `O_NOFOLLOW`,
  containment, stable metadata, hash, and byte-length checks.
- [ ] Normalize stdout without deleting or ignoring any line.
- [ ] Compare normalized output with the selected snapshot byte-for-byte before
  returning the spawn result to v39.
- [ ] Expose one all-archive entrypoint that makes v40 the current replay
  authority.

### Task 5: Complete GREEN and rejection coverage

**File:**
- Replace only the v40 RED contract with final v40 tests.

- [ ] Bind the 4/0/4 RED and reverify the v39/v38/v37 seal chain.
- [ ] Replay 8/5/3, 10/1/9, and 20/1/19 through v40.
- [ ] Reject prefix, suffix, indentation, extra plan/summary, invalid,
  duplicate, and reordered result numbers.
- [ ] Reject an added duration line and a changed snapshot byte.
- [ ] Confirm v39 environment keys, timeout, buffer, and cleanup remain active.
- [ ] Create `test-results/skills/writing-ai-requirements-v40.json` with
  evaluator required false and attempts zero.

### Task 6: Verify and seal evidence

- [ ] Run the v40 contract with zero fail/skip/todo.
- [ ] Run `node scripts/generate-requirements-label-policy.mjs --check`.
- [ ] Run the successor targeted set with zero fail/skip/todo.
- [ ] Run `npm test`; require only the five planned future-Skill ENOENT
  failures, zero unexpected failures, and zero skip/todo.
- [ ] Compute every v40 path/hash/length identity.
- [ ] Recompute v39, v38, and v37 seals and require zero changed records.
