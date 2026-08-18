# writing-ai-requirements v42 Three-Family Correction Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans
> to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for
> tracking.

**Goal:** Replace the disproved shared 20-21 snapshot proposal with three exact
runtime-selected transcript families while preserving v41 normalization byte
for byte.

**Architecture:** Node 20 and Node 21 each receive three sealed complete
snapshots; Node 22-plus reuses v41. A non-injectable selector chooses one family
from the real runtime, and proof helpers compare families without changing
runtime normalization.

**Tech Stack:** Node.js ESM (`node >=20`), exact Node distribution executables,
immutable v39/v41 helpers, `node:test`, stable `O_NOFOLLOW` reads, SHA-256,
complete TAP fixtures.

---

### Task 1: Bind the empirical correction before GREEN

- [ ] Preserve the RED-bound original v42 design and plan bytes.
- [ ] Record the Node20/21 hashes, sizes, occurrence counts, and exact
  3/9/19 location-token-only differences.
- [ ] Bind this correction, its plan, original RED, and predecessor seal in an
  append-only correction evidence file.

### Task 2: Capture six legacy snapshots

- [ ] For Node 20.20.2, capture v35/v36/v37 twice under the default root and
  twice under `/private/tmp`; require four equal identities per archive.
- [ ] Repeat independently for Node 21.7.3.
- [ ] Keep Node20 PATH tokens and Node21 URL tokens unchanged.
- [ ] Pin separate path/hash/length/occurrence records for all six snapshots.

### Task 3: Prove exact family differences

- [ ] Require equal Node20/21 line counts and exact 3/9/19 differing lines.
- [ ] Require each difference to be one complete location line with identical
  suffix and only PATH versus URL root token.
- [ ] Require modern to contain one correctly placed exact type line per
  subtest.
- [ ] Remove those lines only in the proof function and compare every remaining
  byte with Node20; compare with Node21 allowing only the already-bound location
  differences.

### Task 4: Implement three-family selection

- [ ] Map major 20 to `node-20`, 21 to `node-21`, and 22-plus to
  `modern-node-22-plus`; reject lower or invalid versions.
- [ ] Select from the real `process.versions.node` only in replay.
- [ ] Load exactly one archive/family snapshot with stable `O_NOFOLLOW`, hash,
  and length checks.
- [ ] Normalize only through v41 and compare occurrences, length, digest, and
  every byte before returning to v39.

### Task 5: Complete defenses and verification

- [ ] Cover every directed wrong-family mismatch without fallback.
- [ ] Retain all prior changed-byte/length, type-line, pollution, frame, child
  control, and cleanup defenses.
- [ ] Run the final contract on exact Node 20.20.2, 21.7.3, 22.23.2, 23.11.1,
  24.14.1, and 25.9.0.
- [ ] Bind commands, reported versions, selected families, counts, and
  identities in the v42 aggregate.
- [ ] Run generator, targeted, and full verification and recompute all v42 and
  predecessor identities.
