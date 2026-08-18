# writing-ai-requirements v42 Node Transcript Family Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans
> to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for
> tracking.

**Goal:** Make complete archived transcript identity valid across every
supported Node major by selecting one sealed 20-21 or 22-plus transcript family
from the real runtime version, without weakening v41 normalization.

**Architecture:** A v42 wrapper derives a non-injectable runtime family from
`process.versions.node`, stable-loads exactly one family/archive snapshot,
normalizes with the immutable v41 normalizer, compares all bytes and occurrence
counts, and returns the real spawn result to v39's safe controller.

**Tech Stack:** Node.js ESM (`node >=20`), `node:test`, real Node distribution
executables, `spawnSync`, immutable v39/v41 helpers, stable `O_NOFOLLOW` reads,
SHA-256, TAP transcript fixtures.

---

### Task 1: Freeze predecessor authority

**File:**
- Created and verified before this design and plan:
  `test-results/skills/writing-ai-requirements-v42-v41-final-seal.json`

- [ ] Recompute all eleven v41 path/hash/length records.
- [ ] Reverify the linked v40 11-file, v39 eight-file, v38 eight-file, and v37
  62-file seals.
- [ ] Keep every v31-v41 byte unchanged.

### Task 2: Establish real Node 20 and 21 RED

**Files:**
- Create:
  `tests/contracts/writing-ai-requirements-v42-node-family.test.mjs`
- Create:
  `test-results/skills/snapshots/writing-ai-requirements-v42-node20-red.tap`
- Create:
  `test-results/skills/snapshots/writing-ai-requirements-v42-node21-red.tap`
- Create:
  `test-results/skills/writing-ai-requirements-v42-red.json`

- [ ] Use the real Node 20.20.2 executable to run immutable v41 authority for
  all archives under the default root and `/private/tmp`.
- [ ] Repeat with the real Node 21.7.3 executable.
- [ ] Expect success and capture the genuine v41 transcript-identity failures.
- [ ] Bind exact commands, versions, counts, roots, archives, TAP hashes, and
  byte lengths before creating a v42 helper or legacy snapshot.

### Task 3: Capture the legacy family

**Files:**
- Create:
  `test-results/skills/snapshots/writing-ai-requirements-v42-node20-21-v35-normalized.tap`
- Create:
  `test-results/skills/snapshots/writing-ai-requirements-v42-node20-21-v36-normalized.tap`
- Create:
  `test-results/skills/snapshots/writing-ai-requirements-v42-node20-21-v37-normalized.tap`

- [ ] Capture every archive twice under the default root and twice under
  `/private/tmp` with Node 20.20.2.
- [ ] Repeat all captures with Node 21.7.3.
- [ ] Normalize only through v41 and require all eight identities per archive
  to be byte-equal.
- [ ] Prove that removing one exact `  type: 'test'` line from each modern
  subtest YAML block is the sole legacy/modern difference.

### Task 4: Implement exact family selection

**File:**
- Create:
  `tests/helpers/writing-ai-requirements-v42-node-transcript-family.mjs`

- [ ] Implement a pure strict version-to-family selector for 20/21, 22+, and
  rejection below 20 or for invalid versions.
- [ ] Make the replay entrypoint select only from
  `process.versions.node`; expose no runtime-family override.
- [ ] Pin all three legacy records and reuse all three sealed v41 modern
  records.
- [ ] Stable-read exactly the selected snapshot with containment,
  `O_NOFOLLOW`, stable metadata, hash, and length checks.
- [ ] Use v41 normalization and compare occurrences, length, digest, and all
  bytes before returning to v39.

### Task 5: Complete GREEN and defensive coverage

**File:**
- Replace only the v42 RED contract with final v42 tests.

- [ ] Bind both real RED runs and the complete v41-v37 seal chain.
- [ ] Prove legacy/modern sole-difference structure for all archives.
- [ ] Replay all archives under both roots with the selected family.
- [ ] Prove pure selector behavior and absence of a replay version override.
- [ ] Reject wrong family without fallback; changed byte/hash/length; every
  type-line mutation; and all v40/v41 structural/frame mutations.
- [ ] Retain v39 environment, timeout, buffer, result, stderr, and cleanup
  controls.
- [ ] Create `test-results/skills/writing-ai-requirements-v42.json` with no
  evaluator and no Task 5 work.

### Task 6: Verify six real Node runtimes

- [ ] Run the final v42 contract on exact Node 20.20.2, 21.7.3, 22.23.2,
  23.11.1, 24.14.1, and 25.9.0 executables.
- [ ] Require zero fail/skip/todo and bind each command, reported version,
  selected family, counts, and snapshot identities in the aggregate.
- [ ] Run `node scripts/generate-requirements-label-policy.mjs --check`.
- [ ] Run the current successor targeted set with zero fail/skip/todo.
- [ ] Run `npm test`; allow only five future-Skill ENOENT failures.
- [ ] Recompute every v42 path/hash/length and all v41-v37 seals.
