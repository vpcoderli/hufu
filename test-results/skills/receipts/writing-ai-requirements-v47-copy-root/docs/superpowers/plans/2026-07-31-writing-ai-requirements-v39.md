# writing-ai-requirements v39 Sealed Child Environment Plan

> Execute append-only. Do not modify any path bound by the v38 final seal.

**Goal:** Replace inherited, unbounded historical RED replay processes with
one sealed-environment, bounded successor that safely replays all three frozen
archives and rejects execution/output pollution.

### Task 1: Freeze and reverify predecessor identity

**File:**
- Created before this plan:
  `test-results/skills/writing-ai-requirements-v39-v38-final-seal.json`

- [ ] Recompute all eight v38 records and require exact path/hash/length
  equality.
- [ ] Follow and reverify the predecessor 62-file v37 seal.
- [ ] Keep every v31-v38 governed byte unchanged.

### Task 2: Establish a genuine hostile-environment RED

**Files:**
- Create:
  `tests/contracts/writing-ai-requirements-v39-sealed-child-environment.test.mjs`
- Create:
  `test-results/skills/snapshots/writing-ai-requirements-v39-hostile-env-red.tap`
- Create:
  `test-results/skills/writing-ai-requirements-v39-red.json`

- [ ] Give the old v38 helper a real `NODE_OPTIONS=--import=data:...` module
  that writes a sentinel.
- [ ] Require old v38 to return exact 20/1/19 while asserting the sentinel is
  absent; record the genuine failure when the sentinel exists.
- [ ] Assert old v38 and v36/v37 controllers have neither a strict environment
  allowlist nor a timeout.
- [ ] Capture exact RED TAP statistics and source identities before any v39
  helper exists.

### Task 3: Implement the shared safe replay primitive

**File:**
- Create:
  `tests/helpers/writing-ai-requirements-v39-sealed-child-environment.mjs`

- [ ] Pin the three manifests, archives, entrypoints, hashes, lengths, exact
  file sets, and 8/5/3, 10/1/9, 20/1/19 outcomes.
- [ ] Validate every record's canonical path, exact non-symlink tree, stable
  bytes, hash, and length.
- [ ] From each pinned entrypoint, validate the reachable static literal-import
  graph and containment; additionally match v37's declared import closure.
- [ ] Prove v35's copied audit-only v34 replay verifier is not reachable and
  cannot contribute its template-embedded parser source to the import graph.
- [ ] Copy only verified Buffers to fresh temporary roots and reverify copies.
- [ ] Spawn only `process.execPath` with fixed test arguments and copied-root
  `cwd`.
- [ ] Build the complete child environment from five constant/verified values
  without reading `process.env`.
- [ ] Bound spawn with 10-second timeout and 3-MiB output.
- [ ] Fail closed on error, signal, status, stderr, truncation/pollution, or
  exact TAP mismatch; always clean temporary roots.

### Task 4: Complete GREEN and adversarial coverage

**File:**
- Replace only the new v39 RED contract with final v39 tests.

- [ ] Reverify both predecessor seals.
- [ ] Replay all three frozen archives through the same safe primitive.
- [ ] Prove all hostile variables are absent and a real preload sentinel is
  not created.
- [ ] Capture the exact environment through the injectable spawn seam.
- [ ] Prove timeout/spawn error, signal, stderr, wrong status, and TAP
  pollution fail closed.
- [ ] Record an append-only v39 aggregate stating that v39 supersedes the
  historical controllers and why no evaluator applies.

### Task 5: Verify

- [ ] Run the v39 contract and all relevant historical archive/evidence
  contracts.
- [ ] Run `node scripts/generate-requirements-label-policy.mjs --check`.
- [ ] Run the focused successor set with zero fail/skip/todo.
- [ ] Run `npm test`; require only the five planned future-Skill ENOENT
  failures and zero skip/todo.
- [ ] Recompute v37 and v38 seals after all work and require no changed record.
