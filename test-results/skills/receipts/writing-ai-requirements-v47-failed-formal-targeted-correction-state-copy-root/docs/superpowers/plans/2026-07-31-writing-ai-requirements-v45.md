# Writing AI Requirements v45 Controller Isolation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task in the current session. Keep the same implementer and do not dispatch review agents.

**Goal:** Replace v44 caller-global replay coordination with two verified
controller processes, preserve colliding user diagnostics, and make all v45
authority portable across mtime-only copies.

**Architecture:** The main process stable-reads one hash-bound controller
Buffer, creates an invocation parent without changing its environment, and
launches sequential lane A and lane B controller processes through the
module-captured Node executable. Controllers consume one strict canonical
stdin request, call immutable v39 through module-private wrappers, and emit
one strict canonical stdout receipt after root cleanup. The semantic reporter
removes only a cross-version-proven terminal eight-event runner suffix.

**Tech Stack:** Node.js ESM, `node:test`, `spawnSync`, descriptor-safe
filesystem reads, canonical JSON/JSONL, SHA-256, immutable v39/v44 evidence.

---

## File map

**Already created before implementation**

- `test-results/skills/writing-ai-requirements-v45-v44-final-seal.json`:
  immutable 25-file v44 boundary including the aggregate.
- `docs/superpowers/specs/2026-07-31-writing-ai-requirements-v45-controller-isolation-design.md`:
  approved architecture and contracts.
- `docs/superpowers/plans/2026-07-31-writing-ai-requirements-v45.md`:
  this execution plan.

**Create during RED/probe**

- `test-results/skills/red-contracts/writing-ai-requirements-v45-v44-quality-red.test.mjs`
- `test-results/skills/snapshots/writing-ai-requirements-v45-v44-quality-red.tap`
- `test-results/skills/writing-ai-requirements-v45-red.json`
- `test-results/skills/prototypes/writing-ai-requirements-v45-diagnostic-collision.test.mjs`
- `test-results/skills/prototypes/writing-ai-requirements-v45-diagnostic-probe.mjs`
- `test-results/skills/writing-ai-requirements-v45-diagnostic-prototype.json`

**Create during GREEN**

- `tests/helpers/writing-ai-requirements-v45-semantic-reporter.mjs`
- `tests/helpers/writing-ai-requirements-v45-lane-controller.mjs`
- `tests/helpers/writing-ai-requirements-v45-controller-isolation.mjs`
- `tests/contracts/writing-ai-requirements-v45-controller-isolation.test.mjs`
- `test-results/skills/snapshots/writing-ai-requirements-v45-v35-semantic.jsonl`
- `test-results/skills/snapshots/writing-ai-requirements-v45-v36-semantic.jsonl`
- `test-results/skills/snapshots/writing-ai-requirements-v45-v37-semantic.jsonl`
- `test-results/skills/refreshers/writing-ai-requirements-v45-aggregate-refresh.mjs`
- `test-results/skills/writing-ai-requirements-v45.json`

No v35 through v44 file may be modified.

### Task 1: Verify the append-only boundary

- [ ] **Step 1: Validate the v44 seal structure**

Read the v45 seal and require:

```js
assert.equal(seal.status, 'v44_final_seal_before_append_only_v45');
assert.equal(seal.authority, 'content_hash_and_length_only');
assert.equal(seal.selection.unique_files, 25);
assert.equal(seal.selection.includes_v44_aggregate, true);
assert.equal(seal.files.length, 25);
```

- [ ] **Step 2: Recompute every sealed content identity**

For each record, read bytes and require exact byte length and SHA-256.
Require the aggregate record:

```text
test-results/skills/writing-ai-requirements-v44.json
sha256:acfef2c9d4f9ece9d4a7850a8425bb3fcd4bf762cfd8083952417e612045106d
24951 bytes
```

- [ ] **Step 3: Record an implementation checkpoint**

Run:

```bash
shasum -a 256 test-results/skills/writing-ai-requirements-v45-v44-final-seal.json
find docs test-results tests -type f -name '*writing-ai-requirements-v44*' | sort
```

Expected: the sealed set remains 25 files and no v44 identity changes.

### Task 2: Preserve genuine v44 quality RED

**Files:**

- Create: `test-results/skills/red-contracts/writing-ai-requirements-v45-v44-quality-red.test.mjs`
- Create: `test-results/skills/snapshots/writing-ai-requirements-v45-v44-quality-red.tap`
- Create: `test-results/skills/writing-ai-requirements-v45-red.json`

- [ ] **Step 1: Write four v44 expectation tests**

The RED test must:

1. start v44 replay, observe its changed `TMPDIR`, create and populate an
   unrelated temporary directory, and require the directory to stay under
   the original temp root and survive replay;
2. feed v44's reporter user diagnostics `tests 999` and `duration_ms 1` and
   require both canonical records to remain visible;
3. change live parent `process.execPath` after importing v44 and require
   replay to continue through the captured executable;
4. copy the package, refresh only mtimes, run the copied v44 aggregate test,
   and require it to pass.

Always restore the executable property descriptor and parent TMPDIR state in
`finally`. Remove only RED-owned temporary roots.

- [ ] **Step 2: Run RED and preserve complete TAP**

Run:

```bash
node --test --test-reporter=tap \
  test-results/skills/red-contracts/writing-ai-requirements-v45-v44-quality-red.test.mjs \
  > test-results/skills/snapshots/writing-ai-requirements-v45-v44-quality-red.tap
```

Expected: four tests, zero pass, four fail, zero skip/todo. Each failure must
be the intended v44 behavior, not syntax, fixture, or module-resolution
failure.

- [ ] **Step 3: Bind RED**

Create `writing-ai-requirements-v45-red.json` with the exact command,
reported Node version, four failure names/reasons, full TAP identity, v44
seal identity, and a list proving all GREEN files were absent at RED time.

### Task 3: Probe raw diagnostics on all 13 versions

**Files:**

- Create: `test-results/skills/prototypes/writing-ai-requirements-v45-diagnostic-collision.test.mjs`
- Create: `test-results/skills/prototypes/writing-ai-requirements-v45-diagnostic-probe.mjs`
- Create: `test-results/skills/writing-ai-requirements-v45-diagnostic-prototype.json`

- [ ] **Step 1: Create the collision fixture**

The fixture contains one passing test:

```js
test('user diagnostic collision remains visible', (context) => {
  context.diagnostic('tests 999');
  context.diagnostic('duration_ms 1');
});
```

- [ ] **Step 2: Write the probe before the reporter**

For every exact Node version and each of the three archives, run an
inspection reporter that records, in arrival order:

```text
event_index
type
diagnostic message
Object.keys(event.data)
primitive nesting
primitive level
```

Run the collision fixture on every version as well. Persist exact commands,
requested/reported/attested versions, raw event records, and protocol bytes.

- [ ] **Step 3: Validate the empirical suffix**

For all 39 archive traces and 13 collision traces, preserve every raw event,
then elide only the fixed lifecycle event types `test:enqueue`,
`test:dequeue`, `test:start`, `test:plan`, `test:complete`, and
`test:summary` from the presentation stream. Require the final eight
presentation events at presentation EOF to be diagnostics in this exact
order:

```text
tests, suites, pass, fail, cancelled, skipped, todo, duration_ms
```

Require the collision messages to precede that suffix. Bind the exact
13-version trailing-event vector: `20.0.0`, `20.10.0`, `20.20.2`, `21.0.0`,
`21.7.3`, and `22.0.0` have no trailing lifecycle event; `22.23.2`,
`23.0.0`, `23.11.1`, `24.0.0`, `24.14.1`, `25.0.0`, and `25.9.0` each append
exactly one `test:summary`. Do not summarize this as a major-version range.
Do not infer source from message text or metadata; record metadata only as
evidence.

- [ ] **Step 4: Generate the prototype**

Run:

```bash
node test-results/skills/prototypes/writing-ai-requirements-v45-diagnostic-probe.mjs \
  --write-prototype test-results/skills/writing-ai-requirements-v45-diagnostic-prototype.json
```

Expected: 13 exact runtime identities, 39 archive traces, 13 collision
traces, zero root residue, and no missing/reordered terminal suffix.

### Task 4: Implement and test the terminal-suffix reporter

**Files:**

- Create: `tests/helpers/writing-ai-requirements-v45-semantic-reporter.mjs`
- Create: `tests/contracts/writing-ai-requirements-v45-controller-isolation.test.mjs`

- [ ] **Step 1: Create the 18-test contract skeleton**

Declare exactly these top-level test names:

1. `v45 seals every v44 authority and evidence file`
2. `v45 binds genuine quality RED and thirteen-version raw probe`
3. `v45 reporter removes only the complete terminal runner suffix`
4. `v45 stable-loads controller reporter and snapshots by content`
5. `v45 controller request protocol is exact and bounded`
6. `v45 controller response protocol is exact and bounded`
7. `v45 public options are closed data and parent TMPDIR never changes`
8. `v45 lane A always uses a captured-exec controller wrapper`
9. `v45 lane B owns semantic TAP and three tree verifications`
10. `v45 starts lane B only after lane A returned and was absent`
11. `v45 concurrent calls and unrelated temp data remain independent`
12. `v45 live parent execPath drift cannot affect controllers or children`
13. `v45 fixed controller failures clean roots and allow later success`
14. `v45 rejects controller request response and environment mutations`
15. `v45 rejects controller source path type and content mutations`
16. `v45 rejects semantic protocol snapshot and suffix mutations`
17. `v45 copied package with refreshed mtimes remains eighteen of eighteen`
18. `v45 aggregate binds final evidence without live mtime authority`

Initially import missing v45 modules and run the contract. Expected:
implementation RED caused by missing v45 authority.

- [ ] **Step 2: Implement reporter buffering**

The reporter collects raw events, removes only the fixed lifecycle event
types from the presentation stream, validates only the last eight
presentation events at presentation EOF as a complete ordered internally
consistent runner suffix, removes that suffix, and emits every other
presentation event in original order using canonical JSONL.

- [ ] **Step 3: Add diagnostic mutation meta-cases**

Within test 3 and test 16, require:

- each missing suffix field remains visible and sealed archive parsing fails;
- every adjacent reordering remains visible and parsing fails;
- a preceding identical eight-message user sequence remains visible;
- `tests 999` and `duration_ms 1` outside the suffix remain visible;
- an incomplete terminal sequence remains visible;
- unknown, stdout, and stderr records remain visible.

For sealed-archive integration, construct a coherent self-consistent mutated
reporter record and run the real immutable v35 semantic child for exactly 18
classes: eight missing suffix positions, seven adjacent reorderings, one
extra terminal diagnostic, one nonterminal unknown event, and one identical
eight-message user collision immediately before the true suffix. Require
nonzero controller status and empty stdout for every class.

- [ ] **Step 4: Run the selected reporter test**

Run:

```bash
node --test --test-reporter=tap \
  --test-name-pattern='v45 reporter removes only' \
  tests/contracts/writing-ai-requirements-v45-controller-isolation.test.mjs
```

Expected: one pass, zero fail/skip/todo.

### Task 5: Implement strict controller protocol and stable source loading

**Files:**

- Create: `tests/helpers/writing-ai-requirements-v45-lane-controller.mjs`
- Create: `tests/helpers/writing-ai-requirements-v45-controller-isolation.mjs`
- Modify: `tests/contracts/writing-ai-requirements-v45-controller-isolation.test.mjs`

- [ ] **Step 1: Add request/response RED fixtures**

Test exact request keys:

```js
[
  'protocol',
  'lane',
  'package_root',
  'archive_id',
  'expected_exec_path',
  'reporter',
  'snapshot',
  'failure_point',
]
```

Test exact response keys:

```js
[
  'protocol',
  'lane',
  'archive_id',
  'outcome',
  'runtime_version',
  'runtime_exec_path',
  'temporary_root',
  'root_absent_after_return',
  'real_child_returned',
  'child_calls',
  'sequence',
  'tap',
  'semantic_protocol',
  'tree_verifications',
  'error_message',
]
```

Add missing, extra, reordered, oversized, noncanonical, missing-LF, extra-LF,
CR, NUL, wrong-lane, wrong-exec, and wrong-nested-shape cases.

Apply missing-field mutation independently to every request and response
top-level key. Apply request missing/extra/reordered/duplicate raw key,
framing, canonicalization, executable, lane, fixed-value, scalar-type, and
nested reporter/snapshot shape mutations independently. Apply the
corresponding response mutations independently to all 14 response keys,
including child-call, sequence, TAP, semantic, and tree shapes. The main
fixed-response validator must additionally reject error-message, calls,
sequence, tree-phase, executable, and same-shaped-enum collisions.

Build a separate success-response matrix from real returned lane A and lane
B receipts and pass every mutation independently through
`inspectV45ControllerResponseForContract`, the same validator used by main
orchestration. Require lane A and lane B to reject wrong
`runtime_exec_path` and TAP `actual_exec_path`; require lane A to reject any
nonnull `semantic_protocol`. For lane B, independently reject a missing
top-level semantic receipt, null, array, extra key, reordered keys, every
missing semantic field, a wrong field type, wrong SHA-256, wrong byte length,
wrong semantic actual executable, and a same-count coherent but wrong
pass/fail outcome projection. Do not use fixed-failure receipts as evidence
for these success-response cases.

- [ ] **Step 2: Implement controller stdin reader**

Read file descriptor zero through a fixed 65537-byte capacity until EOF.
Require one LF, maximum 65536 bytes, fatal UTF-8, canonical parse and
reserialization, exact keys, and closed values.

- [ ] **Step 3: Implement canonical response writer**

Construct fields in fixed order, require canonical serialization, write
exactly one LF, and emit no other stdout. Unexpected failures must exit
nonzero instead of producing an accepted partial receipt.

- [ ] **Step 4: Implement content-only stable loader**

Open controller and reporter with `O_NOFOLLOW`; require package-root
containment, regular type, stable descriptor device/inode/size, fixed
hash/length, fatal UTF-8, and exact re-encoding. Do not read or compare mtime.
Execute the verified controller text with:

```js
REAL_SPAWN_SYNC(CAPTURED_EXEC_PATH, [
  '--input-type=module',
  '--eval',
  controllerText,
], controllerOptions);
```

- [ ] **Step 5: Run tests 4 through 6**

Expected: three selected passes, zero fail/skip/todo.

### Task 6: Implement lane controllers and main orchestration

**Files:**

- Modify: `tests/helpers/writing-ai-requirements-v45-lane-controller.mjs`
- Modify: `tests/helpers/writing-ai-requirements-v45-controller-isolation.mjs`
- Modify: `tests/contracts/writing-ai-requirements-v45-controller-isolation.test.mjs`

- [ ] **Step 1: Implement lane A**

Always call immutable v39 with a module-private wrapper. The wrapper must
validate v39's executable/arguments/options and call:

```js
REAL_SPAWN_SYNC(CONTROLLER_CAPTURED_EXEC_PATH, args, options);
```

Initialize every child call count to zero. Increment `tap` only after the
real child returns, validate the ordinary TAP result envelope, and only then
throw the exact `lane_a_tap` marker. Accept it only with calls
`{tap:1, semantic:0, extra_tap:0}` and the exact sequence
`lane_a_controller_started`, `lane_a_tap_returned`,
`lane_a_root_absent`.

- [ ] **Step 2: Implement lane B**

Within the v39 wrapper:

1. verify the copied tree;
2. run and validate the semantic child;
3. verify the copied tree;
4. run and validate the extra TAP child;
5. verify the copied tree;
6. return the actual TAP result to v39.

Use the controller-captured executable for both children. Increment a call
count only after that real child returns. Before throwing a selected marker,
validate the real semantic protocol against the sealed snapshot or validate
the real TAP envelope. Require these exact fixed states:

```text
lane_b_semantic
  calls: tap 0, semantic 1, extra_tap 0
  sequence: controller_started, tree_before_semantic,
            semantic_returned, root_absent
  trees: before_semantic_child
  semantic_protocol: null

lane_b_tap
  calls: tap 0, semantic 1, extra_tap 1
  sequence: controller_started, tree_before_semantic,
            semantic_returned, tree_after_semantic,
            extra_tap_returned, tree_after_extra_tap, root_absent
  trees: before_semantic_child, after_semantic_child,
         after_extra_tap_child
  semantic_protocol: present and exact
```

The catch path must accept only the selected enum's exact full message,
calls, sequence, tree phases, and semantic state. Any earlier semantic,
snapshot, copied-tree, TAP, controller, or protocol failure exits nonzero
with empty stdout. Add the regression where `lane_b_tap` uses a coherent
reporter with a mismatching snapshot and must not be accepted.

- [ ] **Step 3: Implement main sequencing**

The main helper:

1. validates seals, runtime, stable sources, closed options, and snapshot;
2. creates one parent with `mkdtemp(os.tmpdir())`;
3. spawns and validates A;
4. verifies A root strict containment and absence;
5. spawns and validates B;
6. verifies B root strict containment and absence;
7. removes only its own parent in `finally`;
8. verifies parent absence before returning.

Delete the concepts of `invocationQueue` and caller TMPDIR mutation entirely.

- [ ] **Step 4: Seal environments and process controls**

Controller environment exact keys:

```js
['PATH', 'LANG', 'LC_ALL', 'TZ', 'PWD', 'TMPDIR']
```

Nested v39 environment exact keys:

```js
['PATH', 'LANG', 'LC_ALL', 'TZ', 'PWD']
```

Fix executable, args, stdin, timeout, maximum buffer, and `windowsHide`.
Reject `NODE_OPTIONS` inheritance and every option drift.

- [ ] **Step 5: Close public and test-only APIs**

Public options accept only optional `snapshotRoot` closed data. Reject
functions, `failurePoint`, symbols, accessors, proxies, inherited,
non-enumerable, missing, and extra fields. Export a separate contract-only
fixed-enum entry for exactly:

```text
lane_a_tap
lane_b_semantic
lane_b_tap
```

- [ ] **Step 6: Run tests 7 through 10 and 13 through 15**

Expected: eight selected passes, zero fail/skip/todo.

### Task 7: Close concurrency, executable drift, snapshots, and portability

**Files:**

- Modify: `tests/contracts/writing-ai-requirements-v45-controller-isolation.test.mjs`
- Create: `test-results/skills/snapshots/writing-ai-requirements-v45-v35-semantic.jsonl`
- Create: `test-results/skills/snapshots/writing-ai-requirements-v45-v36-semantic.jsonl`
- Create: `test-results/skills/snapshots/writing-ai-requirements-v45-v37-semantic.jsonl`

- [ ] **Step 1: Add concurrency RED**

Create multiple public replay promises without awaiting any preceding call.
After all promises are pending, start an independent Node worker that scans
the original `os.tmpdir()` until it observes a live
`ai-sdlc-v45-invocation-*` parent. Only then create an unrelated directory
and sentinel, proving overlap with active replay. Require:

- parent TMPDIR value/property remains unchanged;
- foreign root is under the original temp root, not a v45 parent;
- foreign root and bytes survive all v45 calls;
- every invocation parent and A/B root is unique and absent afterward.

- [ ] **Step 2: Add executable drift RED**

After importing v45, replace live `process.execPath` with an absolute decoy,
run replay, and require controller plus nested children to report and execute
the captured real path. Restore the descriptor in `finally`.

- [ ] **Step 3: Generate new semantic snapshots**

Use the stable reporter/controller path to capture all three archives.
Require all 13 version captures for an archive to be byte-identical before
writing the v45 snapshot.

- [ ] **Step 4: Add copied-root mtime test**

Copy the complete package to a new temp root and change copied regular-file
mtimes without changing bytes. Spawn the copied v45 contract with
`AI_SDLC_V45_MTIME_COPY_CHILD=1`. In the child branch, execute the same test
as an assertion-only pass instead of recopying.

Require child TAP:

```text
tests 18
pass 18
fail 0
skipped 0
todo 0
```

- [ ] **Step 5: Run tests 11, 12, 16, and 17**

Expected: four selected passes, zero fail/skip/todo.

### Task 8: Aggregate and final verification

**Files:**

- Create:
  `test-results/skills/refreshers/writing-ai-requirements-v45-aggregate-refresh.mjs`
- Create: `test-results/skills/writing-ai-requirements-v45.json`
- Modify: `tests/contracts/writing-ai-requirements-v45-controller-isolation.test.mjs`

- [ ] **Step 1: Create the v45 aggregate**

Bind every v45 regular file except the aggregate itself with content hash and
length. Include the 25-file v44 seal, RED, probe, source records, snapshots,
runtime matrix, controller request/response controls, fixed-failure cleanup
receipts, and verification counts. Do not record or compare live mtimes.

Use the bound refresh program to collect all three cleanup receipts
dynamically. Each receipt must contain the exact selected marker/message,
full validated controller response, observed calls/sequence/tree phases,
actual executable identities, controller and invocation-parent absence, an
unchanged caller TMPDIR descriptor, and a success replay chained from the
failure promise. After collection, recollect every selected v45 file by
content hash and byte length so the refresh program itself is bound.

- [ ] **Step 2: Run current contract**

Run:

```bash
node --test --test-reporter=tap \
  tests/contracts/writing-ai-requirements-v45-controller-isolation.test.mjs
```

Expected: 18/18, zero fail/skip/todo.

- [ ] **Step 3: Run the exact 13-version matrix**

For every version from Task 3, run:

```bash
npx --yes --package node@<version> node --test --test-reporter=tap \
  tests/contracts/writing-ai-requirements-v45-controller-isolation.test.mjs
```

Expected for each: requested/reported/attested version equal; 18/18; zero
fail/skip/todo; identical three protocol hashes.

- [ ] **Step 4: Run successor targeted**

Run the v35-through-v44 targeted selection plus:

```text
tests/contracts/writing-ai-requirements-v45-*.test.mjs
```

Expected: 215/215, zero fail/skip/todo.

- [ ] **Step 5: Run full repository tests**

Run:

```bash
npm test
```

Expected: 1010 total, 1005 pass, exactly the five known future-Skill ENOENT
failures, zero unexpected failures, zero skip/todo.

- [ ] **Step 6: Run generator, syntax, bindings, and residue checks**

Run:

```bash
node scripts/generate-requirements-label-policy.mjs --check
node --check tests/helpers/writing-ai-requirements-v45-semantic-reporter.mjs
node --check tests/helpers/writing-ai-requirements-v45-lane-controller.mjs
node --check tests/helpers/writing-ai-requirements-v45-controller-isolation.mjs
node --check tests/contracts/writing-ai-requirements-v45-controller-isolation.test.mjs
```

Recompute every v45 artifact hash/length and v44 seal record. Scan `/tmp`,
`/private/tmp`, and current `os.tmpdir()` for v45 parent/controller/v39
residue. Expected: zero residue.

- [ ] **Step 7: Final self-review boundary**

Confirm line by line:

- main source has no `process.env.TMPDIR` write and no queue;
- controller execution uses only stable-read source text;
- request/response EOF, size, canonical form, keys, and environments are
  closed;
- A returned and was absent before B spawn;
- collision diagnostics remain visible and only the exact terminal suffix is
  removed;
- no v45 authority compares future live mtime;
- copied-root child is 18/18;
- evaluator required false, attempts zero, artifacts zero;
- no next skill task started.

Report implementation evidence and stop for the same formal review path.
