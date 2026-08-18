# writing-ai-requirements v38 Isolated RED Replay Plan

> Execute append-only. Do not modify any path bound by the v37 final seal.

**Goal:** Replace the incomplete current proof with a successor contract that
copies exactly the manifest-bound v37 archive into a fresh temporary root,
validates the complete relative-import graph, replays exact 20/1/19, and
cleans the root.

### Task 1: Freeze predecessor identity

**File:**
- Created before this plan:
  `test-results/skills/writing-ai-requirements-v38-v37-final-seal.json`

- [ ] Recompute all 62 records and require exact path/hash/length equality.
- [ ] Keep every v31-v37 governed byte unchanged.

### Task 2: Establish discriminating RED

**Files:**
- Create:
  `tests/contracts/writing-ai-requirements-v38-isolated-red-replay.test.mjs`
- Create:
  `test-results/skills/snapshots/writing-ai-requirements-v38-successor-red.tap`
- Create:
  `test-results/skills/writing-ai-requirements-v38-red.json`

- [ ] Assert the sealed v37 replay source provides `mkdtemp`, copies recorded
  bytes, reads `relative_import_closure`, and runs from the copied root.
- [ ] Run before any successor helper exists.
- [ ] Capture the intended failure and exact source identities.

### Task 3: Implement the successor helper

**File:**
- Create:
  `tests/helpers/writing-ai-requirements-v38-isolated-red-replay.mjs`

- [ ] Parse only the sealed v37 manifest.
- [ ] Validate canonical paths, records, exact archive tree, and ordinary
  non-symlink files.
- [ ] Validate manifest import keys/edges against every recorded `.mjs`
  source and reject import escape.
- [ ] Stable-read with containment and `O_NOFOLLOW`.
- [ ] Copy only verified Buffers into `mkdtemp`.
- [ ] Rewalk the copy, spawn the copied entrypoint, validate exact TAP, and
  remove the root in `finally`.

### Task 4: Complete GREEN and adversarial coverage

**File:**
- Replace only the new v38 RED contract with its final successor tests.

- [ ] Reverify the 62-file v37 seal.
- [ ] Require successful isolated 20/1/19 replay and removed temp root.
- [ ] Reject missing/extra import edges, unsafe/duplicate/unrecorded paths,
  symlinks, and unlisted surrounding files before spawn.
- [ ] Record an append-only v38 aggregate explaining why no evaluator applies.

### Task 5: Verify

- [ ] Run the v38 contract and all v37 archive/evidence contracts.
- [ ] Run `node scripts/generate-requirements-label-policy.mjs --check`.
- [ ] Run the focused successor set with zero fail/skip/todo.
- [ ] Run `npm test`; require only the five planned future-Skill ENOENT
  failures and zero skip/todo.
- [ ] Recompute the v37 seal after all work and require no changed record.

