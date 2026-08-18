# Writing AI Requirements v44 Sequential Isolated Lanes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace v43's caller-controlled shared replay closure with two sequential isolated v39 replays and bind complete stable failure semantics in one cross-version JSONL protocol.

**Architecture:** Each call creates and finally removes an invocation-private parent below the active temporary root. Lane A is one complete real v39 TAP replay and cleanup beneath that parent. Only after root A is absent, lane B performs a second independent v39 replay beneath the same invocation parent; its private wrapper verifies the copied tree, runs the semantic child, verifies the tree, runs an additional real TAP child, verifies the tree again, and returns that actual TAP result to v39. Calls are queued while their private temporary environment is active. The public v44 API has no executable seam.

**Tech Stack:** Node.js ESM, `node:test`, custom data-URL reporters, synchronous child processes, descriptor-safe filesystem reads with `O_NOFOLLOW`, SHA-256 evidence, JSON/JSONL.

---

The package root is not a Git repository. Commit steps are replaced with
append-only hash checkpoints; v31 through v43 remain immutable.

### Task 1: Seal the v43 boundary

**Files:**

- Create: `test-results/skills/writing-ai-requirements-v44-v43-final-seal.json`
- Read only: all 18 v43 files and the v43 predecessor helper

- [x] **Step 1: Enumerate and hash the 18 pre-seal v43 files**

Select every regular file whose path contained
`writing-ai-requirements-v43` before the v44 seal existed. Sort paths and
record exact SHA-256 and byte length.

- [x] **Step 2: Write the append-only seal**

The seal must use:

```json
{
  "evidence_version": 44,
  "status": "v43_final_seal_before_append_only_v44",
  "selection": {
    "all_regular_files_with_path_fragment_before_seal_creation": "writing-ai-requirements-v43",
    "unique_files": 18
  }
}
```

It must bind v42/v41/v40/v39/v38/v37 counts
`21/11/11/8/8/62`.

- [x] **Step 3: Verify exact selection and predecessor chain**

Run a read-only Node script that compares all 18 live files to the seal and
calls `verifyV43PredecessorSeals(process.cwd())`.

Expected: exact selection `true`, mismatch list empty, and the unchanged six
predecessor identities.

### Task 2: Freeze the approved design

**Files:**

- Create: `docs/superpowers/specs/2026-07-31-writing-ai-requirements-v44-isolated-lanes-design.md`
- Create: `docs/superpowers/plans/2026-07-31-writing-ai-requirements-v44.md`

- [x] **Step 1: Document the current-authority sequence**

Specify lane A real TAP and cleanup, lane A absence, then lane B protocol plus
additional real TAP and cleanup. Explicitly state that v44 does not claim one
shared closure.

- [x] **Step 2: Document the reporter and tree-verifier contracts**

Specify seven ordered outcome keys, strict diagnostic handling, a default
reject policy for unknown events, 52 captures per archive, and three tree
verification checkpoints.

- [ ] **Step 3: Self-review both documents**

Run:

```bash
rg -n '[T]BD|[T]ODO|implement[[:space:]]later|fill[[:space:]]in[[:space:]]details|appropriate[[:space:]]error|similar[[:space:]]to' \
  docs/superpowers/specs/2026-07-31-writing-ai-requirements-v44-isolated-lanes-design.md \
  docs/superpowers/plans/2026-07-31-writing-ai-requirements-v44.md
```

Expected: no matches. Re-read the acceptance criteria and map every item to a
task below.

### Task 3: Capture genuine v43 RED for the shared copied root

**Files:**

- Create: `test-results/skills/red-contracts/writing-ai-requirements-v44-v43-shared-root-red.test.mjs`
- Create: `test-results/skills/snapshots/writing-ai-requirements-v44-node20.0-shared-root-red.tap`
- Create: `test-results/skills/snapshots/writing-ai-requirements-v44-node24.14-shared-root-red.tap`
- Create: `test-results/skills/snapshots/writing-ai-requirements-v44-node25.9-shared-root-red.tap`

- [ ] **Step 1: Write the mutation test against immutable v43**

Use v43's public `spawnImpl` option. On the TAP invocation, call the real
`spawnSync`, append this exact comment to the copied entrypoint, and return
the original real TAP result:

```js
const mutation = '\n// v44 genuine RED: changed after TAP authority\n';
const result = spawnSync(executable, args, options);
await appendFile(path.join(options.cwd, entrypoint), mutation);
return result;
```

Because `spawnImpl` is synchronous, perform the append with
`appendFileSync`. On the semantic invocation, run the real child unchanged.
Assert that v43 returns success and record that the entrypoint hash changed
between the two child invocations.

- [ ] **Step 2: Run on three boundary versions and watch RED expose acceptance**

Run separately:

```bash
npx --yes --package node@20.0.0 node --test --test-reporter=tap test-results/skills/red-contracts/writing-ai-requirements-v44-v43-shared-root-red.test.mjs
npx --yes --package node@24.14.1 node --test --test-reporter=tap test-results/skills/red-contracts/writing-ai-requirements-v44-v43-shared-root-red.test.mjs
npx --yes --package node@25.9.0 node --test --test-reporter=tap test-results/skills/red-contracts/writing-ai-requirements-v44-v43-shared-root-red.test.mjs
```

Expected on each immutable v43 runtime: the discriminating test passes,
proving the unsafe mutation is accepted. Save the complete TAP bytes and
their hashes.

### Task 4: Capture genuine v43 RED for collapsed failure reasons

**Files:**

- Create: `test-results/skills/red-contracts/writing-ai-requirements-v44-v43-failure-semantics-red.test.mjs`
- Create: `test-results/skills/snapshots/writing-ai-requirements-v44-failure-semantics-red.tap`
- Create: `test-results/skills/writing-ai-requirements-v44-red.json`

- [ ] **Step 1: Create two actual failure-event captures**

Use one temporary `node:test` fixture that emits:

1. a named assertion failure;
2. a named subtest cancelled by its parent plus a user diagnostic.

Use an inspection-only custom reporter to capture the complete
`test:fail`/`test:diagnostic` events, including the stable failure fields.
The fixture and reporter exist only in a temporary directory and their exact
source bytes are embedded into the RED test.

- [ ] **Step 2: Feed both captures through immutable v43's reporter**

Import `SEMANTIC_REPORTER_DATA_URL` from the v43 helper. Run the reporter on
each captured event stream and assert:

```js
assert.equal(assertionBytes, cancelledBytes);
assert.match(assertionBytes, /"type":"test:fail"/);
assert.doesNotMatch(assertionBytes, /failure_type|error_code|error_name/);
```

Use the same outcome name in both captured streams so the only semantic
difference is the failure reason. Assert that the accompanying user
diagnostic is silently absent from v43 output.

- [ ] **Step 3: Run RED and seal all pre-GREEN facts**

Run:

```bash
node --test --test-reporter=tap test-results/skills/red-contracts/writing-ai-requirements-v44-v43-failure-semantics-red.test.mjs
```

Expected: the test passes as genuine evidence of v43's indistinguishability.

Write `writing-ai-requirements-v44-red.json` with:

- all four RED commands and exact counts;
- runtime versions and output hashes;
- before/after entrypoint hashes;
- captured failure identities and identical v43 bytes;
- the v43 seal identity;
- explicit nonexistence of the v44 helper, contract, snapshots, and
  aggregate at RED time;
- evaluator attempts `0` and `task5_started: false`.

### Task 5: Probe the complete reporter protocol before GREEN

**Files:**

- Create: `test-results/skills/prototypes/writing-ai-requirements-v44-reporter-probe.mjs`
- Create: `test-results/skills/writing-ai-requirements-v44-reporter-prototype.json`
- Create: `test-results/skills/snapshots/writing-ai-requirements-v44-v35-semantic.jsonl`
- Create: `test-results/skills/snapshots/writing-ai-requirements-v44-v36-semantic.jsonl`
- Create: `test-results/skills/snapshots/writing-ai-requirements-v44-v37-semantic.jsonl`

- [ ] **Step 1: Write the inspection probe**

The probe must collect the exact event-type union and the raw field paths for
every `test:fail`. It must then run this fixed outcome mapping:

```js
const failure = event.data.details?.error;
const cause = failure?.cause;
const record = {
  type: event.type,
  name: event.data.name,
  skip: Boolean(event.data.skip),
  todo: Boolean(event.data.todo),
  failure_type: event.type === 'test:fail'
    ? failure?.failureType ?? null
    : null,
  error_code: event.type === 'test:fail'
    ? cause?.code ?? failure?.code ?? null
    : null,
  error_name: event.type === 'test:fail'
    ? cause?.name ?? failure?.name ?? null
    : null,
};
```

The reporter ignores only the lifecycle/presentation union that the
inspection half proves identical on all 13 versions. It emits exact
stdout/stderr records, ignores only anchored runner summary diagnostics, emits
all other diagnostics, and maps unknown event types to:

```js
{ type: 'test:unsupported', event_type: String(event.type) }
```

- [ ] **Step 2: Run 156 captures**

For each of these exact versions:

```text
20.0.0 20.10.0 20.20.2 21.0.0 21.7.3 22.0.0 22.23.2
23.0.0 23.11.1 24.0.0 24.14.1 25.0.0 25.9.0
```

run the probe under the default temporary root and
`TMPDIR=/private/tmp`. Each process captures each archive twice.

Expected:

- 52 byte-identical captures per archive;
- 156 captures total;
- every archived failure maps to
  `testCodeFailure` / `ERR_ASSERTION` / `AssertionError`;
- one identical lifecycle/presentation allowlist on all versions;
- zero stdout, stderr, user diagnostic, and unsupported records;
- every temporary replay root absent.

If any expected value differs or varies by version, stop before GREEN and
report the exact probe. Do not add a version table or silent drop.

- [ ] **Step 3: Seal the reporter and snapshot identities**

The prototype JSON records source/data-URL hashes and bytes, the exact event
allowlist, all 13 runtime rows, all 156 capture identities, and the three
complete protocol identities. Copy one exact JSONL byte sequence per archive
to the three v44 snapshot files.

### Task 6: Write the v44 contract first

**Files:**

- Create: `tests/contracts/writing-ai-requirements-v44-isolated-semantic-protocol.test.mjs`
- Future production files intentionally absent:
  - `tests/helpers/writing-ai-requirements-v44-copied-tree.mjs`
  - `tests/helpers/writing-ai-requirements-v44-isolated-semantic-protocol.mjs`
  - `test-results/skills/writing-ai-requirements-v44.json`

- [ ] **Step 1: Add 18 current-authority tests**

The 18 top-level tests cover:

1. v43 seal and predecessor chain;
2. genuine RED and pre-GREEN probe identities;
3. reporter source/data URL and event allowlist;
4. strict SemVer and captured-runtime attestation;
5. three stable semantic snapshots;
6. no runtime selector, fallback, normalization, or narrowed engines;
7. default-root authority for all archives;
8. `/private/tmp` authority for all archives;
9. sequential distinct roots and cleanup;
10. closed data-only public options;
11. fixed child executable, arguments, environment, timeout, and buffer;
12. exact failure-field protocol mutations;
13. cancelled/TypeError/diagnostic/unknown/output attacks;
14. existing outcome/name/order/prefix/suffix/whitespace attacks;
15. snapshot tampering before any replay child;
16. copied-tree mutations and stable-read hazards;
17. runtime drift and failed-lane cleanup;
18. aggregate evidence.

- [ ] **Step 2: Run and verify the contract is RED**

Run:

```bash
node --test --test-reporter=tap tests/contracts/writing-ai-requirements-v44-isolated-semantic-protocol.test.mjs
```

Expected: fail because
`writing-ai-requirements-v44-isolated-semantic-protocol.mjs` does not exist.
This is the required implementation RED.

### Task 7: Implement the manifest-driven copied-tree verifier

**Files:**

- Create: `tests/helpers/writing-ai-requirements-v44-copied-tree.mjs`
- Test: `tests/contracts/writing-ai-requirements-v44-isolated-semantic-protocol.test.mjs`

- [ ] **Step 1: Implement descriptor-safe stable reads**

Export:

```js
export async function loadV44ArchiveManifest(packageRoot, archiveId) {}
export async function verifyV44CopiedTree(
  packageRoot,
  archiveId,
  copiedRoot,
) {}
```

Use the fixed descriptor in `ARCHIVED_RED_DESCRIPTORS`. Stable-read the
manifest with containment, ordinary-parent, `O_NOFOLLOW`, pre/open/post
metadata, exact length, and exact SHA-256.

- [ ] **Step 2: Implement exact tree closure**

Validate sorted unique canonical file records, derive every parent directory,
recursively enumerate the root, reject symlink/non-regular entries, and
stable-read every copied file against its manifest record.

Return only plain data:

```js
{
  archive_id,
  manifest_sha256,
  file_count,
  files,
  directories,
  root_realpath
}
```

- [ ] **Step 3: Run tree-verifier contract cases**

Run the v44 contract with a name pattern selecting copied-tree tests.

Expected: ordinary copied archive passes; comment append, same-length byte
replacement, extra file, delete, symlink, directory/file swap, accessor, and
path escape all fail with fixed non-disclosing errors.

### Task 8: Implement the isolated semantic authority

**Files:**

- Create: `tests/helpers/writing-ai-requirements-v44-isolated-semantic-protocol.mjs`
- Test: `tests/contracts/writing-ai-requirements-v44-isolated-semantic-protocol.test.mjs`

- [ ] **Step 1: Add fixed identities and strict parsing**

Bind:

- the v44-v43 seal;
- the reporter source and data URL;
- all three v44 snapshots;
- captured runtime and executable;
- exact five-key environment;
- 10-second timeout and 3 MiB buffer.

Export the strict SemVer parser, runtime attestation, seal verifier, snapshot
loader, and protocol parser needed by the contract.

- [ ] **Step 2: Close the public options**

Implement:

```js
function closedReplayOptions(value, packageRoot) {
  // exact optional enumerable data key: snapshotRoot
  // reject Proxy/accessor/symbol/inherited/non-enumerable/unknown keys
  // never accept spawnImpl or any function
}
```

Attest the captured runtime before calling this function.

- [ ] **Step 3: Create an invocation-private parent and implement lane A**

After all preflight checks, create a unique parent below the active temporary
root. Queue calls within the module while this parent is installed as the
v39 temporary root, and restore the prior environment in `finally`. Both
lane roots must be descendants of this parent.

Call:

```js
const laneA = await replayVerifiedArchivedRed(packageRoot, archiveId);
```

After return, require `pathIsAbsent(laneA.temporaryRoot) === true` before
starting lane B.

- [ ] **Step 4: Implement lane B's module-private wrapper**

Call v39 a second time with one private wrapper. Inside the wrapper:

```js
await verifyV44CopiedTree(packageRoot, archiveId, copiedRoot);
const semantic = REAL_SPAWN_SYNC(executable, semanticArgs, options);
assertSemanticResult(semantic, sealedSnapshot);
await verifyV44CopiedTree(packageRoot, archiveId, copiedRoot);
const tap = REAL_SPAWN_SYNC(executable, originalTapArgs, options);
await verifyV44CopiedTree(packageRoot, archiveId, copiedRoot);
return tap;
```

Because v39 expects a synchronous callback, the production verifier must
provide a synchronous equivalent for the wrapper while retaining the
exported async verifier for direct contract tests. Both implementations share
the same validation rules and record schema; the contract compares their
results.

- [ ] **Step 5: Prove isolation and cleanup**

Require:

- lane A and lane B roots differ;
- each lane root is below the same invocation-private parent;
- lane B root is first observed only after lane A is absent;
- both roots are absent on return;
- the invocation-private parent is absent before return, including lane
  failures;
- concurrent public calls receive distinct parents;
- semantic child count `1`;
- lane A TAP count `1`;
- lane B additional TAP count `1`;
- all children use the captured executable and fixed controls.

- [ ] **Step 6: Drive the contract GREEN**

Run:

```bash
node --test --test-reporter=tap tests/contracts/writing-ai-requirements-v44-isolated-semantic-protocol.test.mjs
```

Expected before aggregate exists: 17 tests pass and only the aggregate test
fails because `writing-ai-requirements-v44.json` is absent.

### Task 9: Complete adversarial coverage

**Files:**

- Modify only v44 files:
  - `tests/contracts/writing-ai-requirements-v44-isolated-semantic-protocol.test.mjs`
  - `tests/helpers/writing-ai-requirements-v44-copied-tree.mjs`
  - `tests/helpers/writing-ai-requirements-v44-isolated-semantic-protocol.mjs`

- [ ] **Step 1: Mutate every failure field**

Test wrong, missing, extra, reordered
`failure_type`/`error_code`/`error_name`, pass records with non-null failure
fields, fail records with null fields, cancelled failures, TypeError, and
wrong assertion identity.

- [ ] **Step 2: Mutate event coverage**

Test user diagnostic, unknown event, stdout, stderr, control-character and
Unicode messages, and all previous outcome/name/order/prefix/suffix/whitespace
mutations.

- [ ] **Step 3: Mutate copied trees**

Create independent temporary copies and verify rejection of comment append,
same-length byte replacement, extra file, deletion, symlink, and
file/directory swap. After every public replay failure caused by a tampered
snapshot, enumerate the relevant v39 temporary-root prefix and prove no new
root remains.

- [ ] **Step 4: Test reflection and identity boundaries**

Reject `spawnImpl` without invocation, Proxy without trap, accessor without
getter, symbol, non-enumerable, inherited, and unknown keys. Test
`process.versions.node`/executable drift in a dedicated child module and
require fixed attestation failure.

- [ ] **Step 5: Run all 18 tests**

Expected before aggregate: 17 pass, one aggregate ENOENT/fixed missing
evidence failure, zero skip/todo.

### Task 10: Write the final aggregate

**Files:**

- Create: `test-results/skills/writing-ai-requirements-v44.json`

- [ ] **Step 1: Hash every v44 artifact except the aggregate**

Record sorted paths, SHA-256, and byte lengths for the seal, design, plan,
RED contracts/TAP/JSON, probe/prototype, snapshots, tree helper, protocol
helper, and contract.

- [ ] **Step 2: Write aggregate semantics**

Record:

- status `sequential_isolated_lanes_failure_semantics_green`;
- lane A then lane B authority and root-isolation facts;
- all 13 requested/reported/attested runtime rows;
- the same three v44 snapshot identities in every row;
- contract `18/18`;
- targeted `197/197`;
- full `992 total / 987 pass / 5 expected ENOENT`;
- evaluator false/zero and `task5_started: false`.

- [ ] **Step 3: Run current contract**

Expected: `18/18`, zero fail/skip/todo.

### Task 11: Run final verification

**Files:** read-only verification of the complete repository and v44 evidence.

- [ ] **Step 1: Run generator check**

```bash
node scripts/generate-requirements-label-policy.mjs --check
```

Expected: exit `0`.

- [ ] **Step 2: Run successor targeted suite**

Run the same v35-through-v43 targeted selection as v43 plus:

```text
tests/contracts/writing-ai-requirements-v44-*.test.mjs
```

Expected: `197/197`, zero fail/skip/todo.

- [ ] **Step 3: Run full suite**

```bash
npm test
```

Expected: `992` tests, `987` pass, exactly five future-Skill ENOENT failures,
zero unexpected failures, zero skip/todo.

- [ ] **Step 4: Run the final 13-version matrix**

For every version listed in Task 5, run:

```bash
npx --yes --package node@<version> node --test --test-reporter=tap \
  tests/contracts/writing-ai-requirements-v44-isolated-semantic-protocol.test.mjs
```

Expected for every runtime: requested version equals reported and attested
version; `18/18`, zero fail/skip/todo; identical three protocol hashes.

- [ ] **Step 5: Revalidate artifact bindings and seal chain**

Require:

- every aggregate-bound v44 artifact matches exact length/hash;
- the v44 aggregate is not self-bound;
- v43 seal has 18 files;
- v42/v41/v40/v39/v38/v37 remain `21/11/11/8/8/62`;
- evaluator required false, attempts zero, artifacts zero;
- Task 5 false.

- [ ] **Step 6: Stop at the formal-review boundary**

Report implementation evidence only. Do not dispatch a reviewer, do not run
an evaluator, do not start Task 5, and wait for the same spec/quality review.

### Task 12: Close formal-review probe evidence

**Files:**

- Modify: `test-results/skills/prototypes/writing-ai-requirements-v44-reporter-probe.mjs`
- Modify: `test-results/skills/writing-ai-requirements-v44-reporter-prototype.json`
- Modify: `tests/contracts/writing-ai-requirements-v44-isolated-semantic-protocol.test.mjs`

- [ ] **Step 1: Write the exact 156-capture RED**

Extend the existing probe-binding contract to require a `captures` array of
length 156. For every record, require exact keys for command, root kind,
requested/reported/captured/attested version, archive, global and per-archive
capture number, repeat, temporary root and absence, protocol base64/length/
SHA-256, original event sequence, and raw failures. Require each raw failure
to bind its original event index, name, and an ordered array of present
`data.details.error...` paths with raw string values. Decode every protocol
and require all 52 buffers for an archive to equal its sealed snapshot.

- [ ] **Step 2: Run RED**

```bash
node --test --test-reporter=tap \
  --test-name-pattern='v44 binds genuine consistency RED and the 156-capture probe' \
  tests/contracts/writing-ai-requirements-v44-isolated-semantic-protocol.test.mjs
```

Expected: the selected test fails because the current prototype has no
`captures` array.

- [ ] **Step 3: Implement the dual-mode probe**

Child mode must run the existing real TAP, semantic reporter, and inspection
reporter for three archives and two repeats. The inspection reporter emits
events in arrival order. For every fail it records only actually present
paths among:

```text
data.details.error.failureType
data.details.error.code
data.details.error.name
data.details.error.cause.code
data.details.error.cause.name
```

Matrix mode must execute the child through the exact recorded default/private
commands for all 13 versions, verify requested/reported/captured/attested
identity, assign deterministic global and per-archive capture numbers, and
write the complete prototype. Store protocol bytes as base64.

- [ ] **Step 4: Generate evidence and run GREEN**

```bash
node test-results/skills/prototypes/writing-ai-requirements-v44-reporter-probe.mjs \
  --write-prototype test-results/skills/writing-ai-requirements-v44-reporter-prototype.json
node --test --test-reporter=tap \
  --test-name-pattern='v44 binds genuine consistency RED and the 156-capture probe' \
  tests/contracts/writing-ai-requirements-v44-isolated-semantic-protocol.test.mjs
```

Expected: selected test passes with 156 unique captures, 52 full byte-equal
captures per archive, zero root residue, and unsorted event sequences.

### Task 13: Close post-parent lane failure cleanup

**Files:**

- Modify: `tests/helpers/writing-ai-requirements-v44-isolated-semantic-protocol.mjs`
- Modify: `tests/contracts/writing-ai-requirements-v44-isolated-semantic-protocol.test.mjs`

- [ ] **Step 1: Write the fixed-enum cleanup RED**

Extend the existing runtime-drift/failure-path contract to import and invoke:

```js
exerciseV44FixedLaneFailureForContract(
  packageRoot,
  'v35-production-red',
  failurePoint,
)
```

Run each fixed value `lane_a_tap`, `lane_b_semantic`, and `lane_b_tap`.
Immediately queue an ordinary public replay behind each call. Require the
receipt to prove the corresponding real child returned, every observed v39
root and the invocation parent are absent, `TMPDIR` before/after is equal,
and the queued ordinary replay succeeds.

- [ ] **Step 2: Run RED**

```bash
node --test --test-reporter=tap \
  --test-name-pattern='v44 detects runtime identity drift and fixed lane failures leave no replay roots' \
  tests/contracts/writing-ai-requirements-v44-isolated-semantic-protocol.test.mjs
```

Expected: module import fails because the fixed-enum contract entry does not
exist.

- [ ] **Step 3: Implement one private failure enumeration**

Add the separate contract-only export with the exact three-value string
enumeration. Do not add any main replay option. Each point must call its real
child first and convert that returned result immediately before the existing
lane validator. Collect paths only in a module-private trace.

Pass that trace through the existing `withInvocationParent` and v39
`finally` path. Populate the receipt only after the outer `await` observes
the rejection after cleanup. Reject all unknown failure values before
creating an invocation parent.

- [ ] **Step 4: Run GREEN**

Run the RED command again. Expected: the selected test passes for all three
failure points, all roots are absent, `TMPDIR` is restored, and every queued
ordinary replay succeeds.

### Task 14: Rebind evidence and repeat final verification

**Files:**

- Modify: `test-results/skills/writing-ai-requirements-v44.json`

- [ ] **Step 1: Recompute all non-aggregate v44 bindings**

Require the aggregate artifact set to equal every regular v44 path except
the aggregate itself. Recompute exact byte lengths and SHA-256 after the
design, plan, probe, prototype, helper, and contract changes.

- [ ] **Step 2: Update aggregate semantics**

Record `captures_total: 156`, `capture_records_bound: 156`, all three fixed
lane failure cleanup receipts, unchanged evaluator/Task 5 state, and final
verification counts.

- [ ] **Step 3: Run complete verification**

Run current v44 contract, the complete 13-version v44 contract matrix,
successor targeted selection, `npm test`, generator check, syntax checks,
artifact/seal binding checks, and `/tmp` plus `/private/tmp` residue checks.
Expected: current and every runtime have zero contract failures; targeted has
zero failures; the full suite has only the five expected future-Skill
ENOENT results; generator exits zero; no replay or invocation parent remains.

- [ ] **Step 4: Stop for formal spec re-review**

Self-review design/implementation/evidence consistency and report exactly
`Implementation ready for spec re-review`. Do not dispatch a reviewer or
evaluator and do not start Task 5.

### Task 15: Close exact capture projection and root semantics

**Files:**

- Modify: `test-results/skills/prototypes/writing-ai-requirements-v44-reporter-probe.mjs`
- Modify: `test-results/skills/writing-ai-requirements-v44-reporter-prototype.json`
- Modify: `tests/contracts/writing-ai-requirements-v44-isolated-semantic-protocol.test.mjs`

- [ ] **Step 1: Write and observe RED**

Require ordered `{type,name}` event identities, compute every fail index from
the event sequence, and compare it exactly with observed failures. Require
the fixed five direct/cause raw fields. Add mutation cases for failure
deletion, index/name drift, each missing field, every changed path/value, and
field reordering. Require each command/root pair to use the recorded `/tmp`
or `/private/tmp` strategy and every root to be absolute, unique, and absent.

- [ ] **Step 2: Regenerate and run GREEN**

Regenerate all 156 real captures. Run the selected probe contract and require
one pass, zero failures, 156 unique roots, and 52 byte-equal captures for each
archive.

### Task 16: Dynamically refresh cleanup evidence

**Files:**

- Create: `test-results/skills/prototypes/writing-ai-requirements-v44-aggregate-refresh.mjs`
- Modify: `test-results/skills/writing-ai-requirements-v44.json`
- Modify: `tests/contracts/writing-ai-requirements-v44-isolated-semantic-protocol.test.mjs`

- [ ] **Step 1: Write and observe aggregate RED**

Require a bound dynamic collector, current-authority receipts with strict
invocation-parent containment, live absence, restored `TMPDIR`, subsequent
ordinary replay success, and ISO `recorded_at` strictly later than all bound
artifact mtimes.

- [ ] **Step 2: Collect current authority and run GREEN**

Run the collector after all v44 source/document changes. It must invoke all
three fixed failure enums, reject any containment or cleanup mismatch,
refresh every non-self artifact hash/length, and write the aggregate only
after collection. Run the selected aggregate contract and require one pass.

### Task 17: Repeat final review boundary verification

- [ ] Run current v44 contract and require `18/18`.
- [ ] Run all 13 exact Node versions and require `18/18` for each.
- [ ] Run successor targeted and require `197/197`.
- [ ] Run `npm test` and require `992/987/5`, with only the five known
  future-Skill ENOENT failures.
- [ ] Run generator, syntax, JSON, artifact/seal, 156-root, and temporary
  residue checks.
- [ ] Self-review every second-review assertion, do not run an evaluator or
  reviewer, and report `Implementation ready for spec re-review`.
