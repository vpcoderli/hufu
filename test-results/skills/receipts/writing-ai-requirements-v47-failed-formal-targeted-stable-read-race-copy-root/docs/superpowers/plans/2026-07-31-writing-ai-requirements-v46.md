# Writing AI Requirements v46 Quality Corrections Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use
> superpowers:executing-plans to implement this plan task-by-task. Keep the
> same implementer and do not dispatch review agents. This package is not a
> Git repository; record content hashes and test output instead of commits.

**Goal:** Execute controller dependencies only from sequential private
verified snapshots, classify Node cancelled tests correctly on all supported
runtimes, and reject public Proxy inputs without invoking traps.

**Architecture:** Main stable-reads a fixed seven-module dependency graph
separately for each lane, materializes one private graph at a time, and runs
a verified `--eval` controller that imports only from that graph. A new
semantic reporter uses exact cancellation failure types when validating the
terminal runner suffix. All public plain-data guards call `types.isProxy`
before any reflective operation.

**Tech Stack:** Node.js ESM, `node:test`, `spawnSync`, canonical JSON/JSONL,
descriptor-stable filesystem reads, SHA-256, immutable v45 evidence.

---

## File map

**Already created before RED**

- `test-results/skills/writing-ai-requirements-v46-v45-final-seal.json`
- `docs/superpowers/specs/2026-07-31-writing-ai-requirements-v46-quality-corrections-design.md`
- `docs/superpowers/plans/2026-07-31-writing-ai-requirements-v46.md`

**Create for RED**

- `test-results/skills/red-contracts/writing-ai-requirements-v46-v45-quality-red.test.mjs`
- `test-results/skills/snapshots/writing-ai-requirements-v46-v45-quality-red.tap`
- `test-results/skills/writing-ai-requirements-v46-red.json`

**Create for cancellation evidence**

- `test-results/skills/prototypes/writing-ai-requirements-v46-cancellation.test.mjs`
- `test-results/skills/prototypes/writing-ai-requirements-v46-cancellation-probe.mjs`
- `test-results/skills/writing-ai-requirements-v46-cancellation-prototype.json`

**Create for GREEN**

- `tests/helpers/writing-ai-requirements-v46-semantic-reporter.mjs`
- `tests/helpers/writing-ai-requirements-v46-lane-controller.mjs`
- `tests/helpers/writing-ai-requirements-v46-private-authority.mjs`
- `tests/contracts/writing-ai-requirements-v46-quality-corrections.test.mjs`
- `test-results/skills/refreshers/writing-ai-requirements-v46-aggregate-refresh.mjs`
- `test-results/skills/writing-ai-requirements-v46.json`

No v35 through v45 file may be modified.

### Task 1: Verify the append-only boundary

**Files:**

- Read:
  `test-results/skills/writing-ai-requirements-v46-v45-final-seal.json`

- [ ] **Step 1: Validate the final-seal schema**

Require:

```js
assert.equal(seal.evidence_version, 46);
assert.equal(seal.status, 'v45_final_seal_before_append_only_v46');
assert.equal(seal.authority, 'content_hash_and_length_only');
assert.equal(seal.selection.unique_files, 19);
assert.equal(seal.selection.includes_v45_aggregate, true);
assert.equal(seal.files.length, 19);
```

- [ ] **Step 2: Recompute every v45 identity**

For every sorted unique record, read the bytes and require exact SHA-256 and
byte length. Require the final aggregate record:

```text
test-results/skills/writing-ai-requirements-v45.json
sha256:ee51e2541baa939a3fd946fa21e6bc249ceacc34af6868fa083a7129403b7569
34016 bytes
```

- [ ] **Step 3: Record the boundary checkpoint**

Run:

```bash
shasum -a 256 \
  test-results/skills/writing-ai-requirements-v46-v45-final-seal.json
```

Expected: exit zero. Do not edit any sealed path after this step.

### Task 2: Preserve three genuine v45 quality failures

**Files:**

- Create:
  `test-results/skills/red-contracts/writing-ai-requirements-v46-v45-quality-red.test.mjs`
- Create:
  `test-results/skills/snapshots/writing-ai-requirements-v46-v45-quality-red.tap`
- Create: `test-results/skills/writing-ai-requirements-v46-red.json`

- [ ] **Step 1: Write the dependency-separation RED**

Read the sealed v45 controller source and locate each package-root import:

```js
const liveImports = [
  'writing-ai-requirements-v39-sealed-child-environment.mjs',
  'writing-ai-requirements-v44-copied-tree.mjs',
  'writing-ai-requirements-v44-isolated-semantic-protocol.mjs',
].filter((name) => source.includes(
  `path.join(\n    request.package_root,\n    'tests/helpers/${name}'`,
));
assert.deepEqual(liveImports, []);
```

Expected against v45: FAIL because all three live imports are present.

- [ ] **Step 2: Write the cancellation-classification RED**

Feed the v45 reporter one `test:fail` event with
`details.error.failureType: 'cancelledByParent'`, followed by a complete
terminal suffix with:

```text
tests 1
suites 0
pass 0
fail 0
cancelled 1
skipped 0
todo 0
duration_ms 1
```

Require exactly the cancelled semantic event to remain. Expected against
v45: FAIL because v45 projects the event to fail and leaves the eight
diagnostics visible.

- [ ] **Step 3: Write the Proxy-order RED**

Pass a benign Proxy options value to the v45 public replay. Install counters
for `getPrototypeOf`, `ownKeys`, `getOwnPropertyDescriptor`, and `get`.
Require canonical rejection and all counters zero.

Expected against v45: FAIL because `getPrototypeOf` is invoked once before
`types.isProxy`.

- [ ] **Step 4: Run and preserve RED**

Run:

```bash
node --test --test-reporter=tap \
  test-results/skills/red-contracts/writing-ai-requirements-v46-v45-quality-red.test.mjs
```

Expected:

```text
tests 3
pass 0
fail 3
skipped 0
todo 0
```

Capture the complete TAP through a non-lossy process and bind its SHA-256,
byte length, exact three test names, exact failure reasons, v45 seal identity,
and absence of all GREEN files in `writing-ai-requirements-v46-red.json`.

### Task 3: Empirically bind cancellation behavior

**Files:**

- Create:
  `test-results/skills/prototypes/writing-ai-requirements-v46-cancellation.test.mjs`
- Create:
  `tests/helpers/writing-ai-requirements-v46-semantic-reporter.mjs`
- Create:
  `test-results/skills/prototypes/writing-ai-requirements-v46-cancellation-probe.mjs`
- Create:
  `test-results/skills/writing-ai-requirements-v46-cancellation-prototype.json`

- [x] **Step 1: Create the cancellation fixture**

The initial pre-aborted-signal candidate was empirically rejected because
Node 24 reports it as `fail: 1, cancelled: 0`. The final cross-version fixture
uses a 20 ms timed parent with one unresolved child:

```js
import test from 'node:test';

test('passing runtime control', () => {});
test('timed parent cancels child', { timeout: 20 }, async (parent) => {
  parent.test('cancelled child', async () => new Promise(() => {}));
  await new Promise(() => {});
});
test('skipped control', { skip: true }, () => {});
test('todo control', { todo: true }, () => {});
```

- [x] **Step 2: Implement the smallest cancellation-aware reporter**

Retain v45's lifecycle filter, exact final-eight positional rule, and
canonical semantic records. Classify own `skip`/`todo` fields before failure
type because Node 20-23 emit those controls as `test:fail`. Classify either
empirically observed cancellation failure type as cancelled:

```js
function outcomeKind(event) {
  if (Object.hasOwn(event.data, 'skip')) return 'skipped';
  if (Object.hasOwn(event.data, 'todo')) return 'todo';
  if (event.type === 'test:pass') return 'pass';
  if (event.type === 'test:fail') {
    return new Set(['cancelledByParent', 'testTimeoutFailure'])
      .has(event.data?.details?.error?.failureType)
      ? 'cancelled'
      : 'fail';
  }
  return null;
}
```

Do not remove the cancellation event itself. Remove only a complete terminal
suffix whose eight values equal observed outcomes.

- [x] **Step 3: Write the 13-version probe**

For every exact runtime:

```text
20.0.0 20.10.0 20.20.2 21.0.0 21.7.3
22.0.0 22.23.2 23.0.0 23.11.1
24.0.0 24.14.1 25.0.0 25.9.0
```

run `node --version`, the fixture with TAP, and the fixture with the verified
reporter data URL. Persist requested/reported/test-process versions, commands,
statuses, complete TAP summary, raw cancellation failure type, complete
semantic protocol, reporter identity, and temp-root cleanup.

- [x] **Step 4: Generate and validate the prototype**

Run:

```bash
node \
  test-results/skills/prototypes/writing-ai-requirements-v46-cancellation-probe.mjs \
  --write-prototype \
  test-results/skills/writing-ai-requirements-v46-cancellation-prototype.json
```

Expected: 13 exact rows; every requested/reported identity agrees; each
semantic outcome count equals TAP; cancelled body sentinel absent; terminal
suffix absent from semantic output; cancellation event present.

Observed on all 13 rows: `tests 5`, `pass 1`, `fail 0`, `cancelled 2`,
`skipped 1`, `todo 1`. Node 20.0.0 through 23.11.1 emit
`cancelledByParent`; Node 24.0.0 through 25.9.0 additionally emit
`testTimeoutFailure` for the timed parent.

### Task 4: Implement the private authority controller

**Files:**

- Create: `tests/helpers/writing-ai-requirements-v46-lane-controller.mjs`

- [ ] **Step 1: Close the v46 request protocol**

Use the v45 request fields plus `authority_snapshot`, with canonical key
order and v46 protocol. `authority_snapshot` has exact keys:

```js
[
  'root',
  'lane',
  'nonce',
  'graph_sha256',
  'manifest_sha256',
  'manifest_byte_length',
  'modules',
]
```

Require the exact sorted seven-module records, strict TMPDIR containment,
canonical lane/nonce basename, regular manifest, and no symlinks.

- [ ] **Step 2: Stable-verify the private graph before import**

For the manifest and every module:

```js
const fd = openSync(target, FS_CONSTANTS.O_RDONLY | FS_CONSTANTS.O_NOFOLLOW);
const before = fstatSync(fd);
const bytes = readFileSync(fd);
const after = fstatSync(fd);
ensure(before.isFile() && sameIdentity(before, after), AUTHORITY_ERROR);
ensure(bytes.length === record.byte_length, AUTHORITY_ERROR);
ensure(sha256(bytes) === record.sha256, AUTHORITY_ERROR);
```

Require fatal UTF-8 round-trip and exact graph identity.

- [ ] **Step 3: Import only verified private URLs**

Construct the three entry URLs only from `authority_snapshot.root`:

```js
const v39Url = pathToFileURL(path.join(
  authority.root,
  'tests/helpers/writing-ai-requirements-v39-sealed-child-environment.mjs',
)).href;
```

Do the same for v44 copied-tree and v44 semantic. The controller source must
contain no old-helper import derived from `request.package_root`.

- [ ] **Step 4: Emit exact execution receipts**

Add `authority_execution` to the canonical response. Record exact mode, root,
lane, nonce, graph/manifest identities, seven module records, and three
imported entrypoints. Preserve v45 lane behavior, fixed failures, actual
runtime paths, child calls, sequences, tree receipts, and root cleanup.

- [ ] **Step 5: Syntax-check the controller**

Run:

```bash
node --check \
  tests/helpers/writing-ai-requirements-v46-lane-controller.mjs
```

Expected: exit zero.

### Task 5: Implement sequential main orchestration and Proxy guards

**Files:**

- Create: `tests/helpers/writing-ai-requirements-v46-private-authority.mjs`

- [ ] **Step 1: Make main self-contained from old runtime helpers**

Import only Node builtins. Embed fixed archive descriptor projections,
v45 snapshot records, the v45 final-seal record, v46 controller/reporter
records, and the seven dependency records. Verify the 19-file v45 seal
instead of importing a predecessor verifier.

- [ ] **Step 2: Reject Proxy before reflection**

Use:

```js
function isPlainData(value) {
  return value !== null
    && typeof value === 'object'
    && !types.isProxy(value)
    && !Array.isArray(value)
    && Object.getPrototypeOf(value) === Object.prototype;
}
```

Never call `Reflect.ownKeys`, `Object.getOwnPropertyDescriptors`, or read a
field until `isPlainData` succeeds. Public invalid options always reject with
`replay options are invalid`.

- [ ] **Step 3: Stable-read lane-owned graph buffers**

For lane A, stable-read seven new buffers from package source records. Call
the contract-only gap hook, then perform the additional live-source
revalidation. Keep correctness anchored in the first confirmed buffers.

- [ ] **Step 4: Materialize and verify lane A only**

Generate lane A nonce, create one authority root under the invocation parent,
write only the seven confirmed buffers and canonical manifest with `wx`, and
re-read every materialized identity. Spawn and validate lane A. Remove its
authority root in `finally` and require absence.

- [ ] **Step 5: Prove B does not exist during A**

Before generating the B nonce, call the contract observer with the invocation
parent and completed A cleanup receipt. Require no entry beginning with the
lane-B authority prefix. Do not precompute or expose B nonce/path.

- [ ] **Step 6: Independently create and run lane B**

Only after A controller root and A authority root are absent, stable-read a
new seven-buffer graph, generate B nonce, materialize a new graph, run B, and
remove B authority. Require distinct roots, nonces, manifests, and module
inodes.

- [ ] **Step 7: Expose public and contract-only APIs**

Public:

```js
replayVerifiedArchivedRedWithPrivateAuthority(
  packageRoot,
  archiveId,
  options,
)
```

Contract-only APIs build/run raw controller records, inspect responses,
observe the pre-B boundary, and inject the post-stable-read gap mutation.
Names must include `ForContract`; callbacks are never accepted by the public
API.

### Task 6: Write and pass the 14-test GREEN contract

**Files:**

- Create:
  `tests/contracts/writing-ai-requirements-v46-quality-corrections.test.mjs`

- [ ] **Step 1: Declare exactly 14 top-level tests**

```text
1. v46 seals every final v45 authority file
2. v46 binds three genuine v45 quality failures
3. v46 dependency graph is complete and content-bound
4. v46 controller has no live package helper import
5. v46 lane A executes one private verified authority graph
6. v46 creates lane B authority only after lane A authority is absent
7. v46 gap dependency mutation fails before changed code executes
8. v46 cancellation evidence agrees on all thirteen runtimes
9. v46 reporter preserves cancelled events and removes only a valid suffix
10. v46 public Proxy rejection invokes zero traps
11. v46 rejects authority request response and source mutations
12. v46 replays all archives without caller TMPDIR mutation
13. v46 copied package with refreshed mtimes remains fourteen of fourteen
14. v46 aggregate binds final evidence without live mtime authority
```

- [ ] **Step 2: Add graph and sequence assertions**

Require exact graph records, actual execution receipts, distinct A/B roots
and nonces, A authority absence before the observer permits B creation, and
all roots absent after return.

- [ ] **Step 3: Add gap mutation fixture**

Copy the package, use the contract hook to replace one dependency source with
a valid sentinel-writing module after stable read, and require canonical
dependency rejection, sentinel absence, zero controller response, and zero
authority residue.

- [ ] **Step 4: Add cancellation and suffix mutations**

Validate all 13 prototype rows. Feed the reporter a valid cancelled suffix,
each missing element, every adjacent reorder, extra terminal diagnostic,
nonterminal unknown event, and same-shaped user collision. Only the exact
valid suffix may be removed.

- [ ] **Step 5: Add four zero-trap Proxy cases**

Use separate and combined Proxy handlers for `getPrototypeOf`, `ownKeys`,
`getOwnPropertyDescriptor`, and `get`. For every public call require canonical
rejection and:

```js
assert.deepEqual(calls, {
  getPrototypeOf: 0,
  ownKeys: 0,
  getOwnPropertyDescriptor: 0,
  get: 0,
});
```

- [ ] **Step 6: Add protocol/source mutations**

Independently reject missing, extra, reordered, wrong path/lane/nonce,
wrong graph/manifest/module hash and length, duplicate, symlink, nonregular,
post-write replacement, live package path, and same-shaped authority
receipts.

- [ ] **Step 7: Run current and copied contracts**

Run:

```bash
node --test --test-reporter=tap \
  tests/contracts/writing-ai-requirements-v46-quality-corrections.test.mjs
```

Expected current and copied branches:

```text
tests 14
pass 14
fail 0
skipped 0
todo 0
```

### Task 7: Build the aggregate from fresh receipts

**Files:**

- Create:
  `test-results/skills/refreshers/writing-ai-requirements-v46-aggregate-refresh.mjs`
- Create: `test-results/skills/writing-ai-requirements-v46.json`

- [ ] **Step 1: Create the aggregate skeleton**

Record the v45 seal, RED, cancellation probe, source records, dependency graph
identity, fixed contract counts, expected targeted/full counts, and no mtime
authority.

- [ ] **Step 2: Collect fresh authority receipts**

The bound refresher runs one real v35 success replay and stores complete lane
A/B authority execution and cleanup receipts, caller TMPDIR descriptor
before/after, exact sequence, actual executable identities, and all absent
roots. It runs the gap-mutation and Proxy contract helpers and stores their
canonical rejection/zero-execution receipts.

- [ ] **Step 3: Recollect every v46 file**

Select every regular v46 file in docs, test-results, contracts, and helpers,
except the aggregate itself. Store sorted path, SHA-256, and byte length. The
refresher must bind itself.

- [ ] **Step 4: Run aggregate test 14**

Expected: one selected pass, zero fail/skip/todo.

### Task 8: Run final verification

**Files:** read-only verification after aggregate refresh.

- [ ] **Step 1: Run current and copied v46 contract**

Expected: 14/14 current and 14/14 copied.

- [ ] **Step 2: Run both contracts on all 13 runtimes**

For every exact version run v45 and v46 separately:

```bash
npx --yes --package node@<version> node --test --test-reporter=tap \
  tests/contracts/writing-ai-requirements-v45-controller-isolation.test.mjs

npx --yes --package node@<version> node --test --test-reporter=tap \
  tests/contracts/writing-ai-requirements-v46-quality-corrections.test.mjs
```

Expected: v45 18/18 and v46 14/14 on every runtime, zero fail/skip/todo.

- [ ] **Step 3: Run successor targeted**

Run the existing v35-through-v45 targeted selection plus the v46 contract.
Expected: 229/229, zero fail/skip/todo.

- [ ] **Step 4: Run full repository suite**

Run:

```bash
npm test
```

Expected: 1024 total, 1019 pass, exactly five known future-Skill ENOENT
failures, zero unexpected failures, zero skip/todo.

- [ ] **Step 5: Run generator and syntax**

Run:

```bash
node scripts/generate-requirements-label-policy.mjs --check
node --check tests/helpers/writing-ai-requirements-v46-semantic-reporter.mjs
node --check tests/helpers/writing-ai-requirements-v46-lane-controller.mjs
node --check tests/helpers/writing-ai-requirements-v46-private-authority.mjs
node --check tests/contracts/writing-ai-requirements-v46-quality-corrections.test.mjs
node --check test-results/skills/prototypes/writing-ai-requirements-v46-cancellation-probe.mjs
node --check test-results/skills/refreshers/writing-ai-requirements-v46-aggregate-refresh.mjs
```

- [ ] **Step 6: Verify artifacts, seal, TMPDIR, and residue**

Recompute every v46 aggregate record and all 19 v45 seal records. Scan the
normal temp root, `/tmp`, and `/private/tmp` for v39/v45/v46 replay,
authority, controller, copy, gap, and probe roots. Require zero residue.
Require caller TMPDIR descriptor unchanged and no v46 main assignment/delete.

- [ ] **Step 7: Self-review**

Confirm line by line:

- v46 controller has no old-helper URL derived from package root;
- all seven non-builtin dependencies execute only below the current private
  authority root;
- B nonce/path/files do not exist during A;
- gap mutation cannot execute changed live source;
- cancelled events remain visible and only an exact suffix is removed;
- every public Proxy is rejected before reflection with zero traps;
- v45 seal is unchanged;
- aggregate is self-excluded and refresh receipts are current;
- evaluator is not required, attempts/artifacts are zero;
- no next skill task has started.

Return `DONE` only after every fresh verification matches; otherwise return
`DONE_WITH_CONCERNS` with exact deviations.
