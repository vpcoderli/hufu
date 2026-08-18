# Writing AI Requirements v47 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use
> superpowers:subagent-driven-development to implement this plan task-by-task.
> Steps use checkbox (`- [ ]`) syntax for tracking. This package is not a Git
> repository: do not commit; preserve TAP, receipts, and SHA-256 checkpoints.

**Goal:** Execute the fixed seven-module replay graph only from independently
captured canonical in-memory data URLs and derive the v47 aggregate only from
fresh content-bound command transcripts and receipts.

**Architecture:** A pure graph builder validates the hard-coded DAG, stable
original identities, exact static specifiers, bottom-up transformations, and
canonical data URLs. Main captures and transforms lane A and lane B
independently while a controller re-derives the graph from bounded canonical
stdin and imports only three root data URLs. A separate collector executes and
binds every verification command; a refresher parses those receipts rather
than declaring counts.

**Tech Stack:** Node.js ESM, `node:test`, canonical JSON/TAP, SHA-256, stable
descriptor reads, data-URL ESM, exact Node 20-25 runtimes, append-only JSON
evidence.

---

## File map

**Already created at the boundary**

- `test-results/skills/writing-ai-requirements-v47-v46-final-seal.json` —
  current 18-file v46 predecessor authority.
- `test-results/skills/writing-ai-requirements-v47-v46-refresh-continuity-correction.json`
  — discloses the one mistaken v46 refresh and independently recalculates the
  current semantic boundary.
- `docs/superpowers/specs/2026-08-03-writing-ai-requirements-v47-memory-module-graph-evidence-design.md`
  — approved architecture and evidence ordering.
- `docs/superpowers/plans/2026-08-03-writing-ai-requirements-v47.md` — this
  execution plan.

**Create during RED**

- `test-results/skills/red-contracts/writing-ai-requirements-v47-v46-quality-red.test.mjs`
- `test-results/skills/snapshots/writing-ai-requirements-v47-v46-quality-red.tap`
- `test-results/skills/writing-ai-requirements-v47-red.json`

**Create during GREEN**

- `tests/helpers/writing-ai-requirements-v47-memory-module-graph.mjs` — fixed
  DAG, canonical base64/data URLs, validation, transformation, receipts.
- `tests/helpers/writing-ai-requirements-v47-lane-controller.mjs` — bounded
  canonical stdin, independent re-derivation, root data-URL imports.
- `tests/helpers/writing-ai-requirements-v47-memory-authority.mjs` — stable
  capture, verified `0700` roots, strict lane lifecycle, response validation.
- `tests/helpers/writing-ai-requirements-v47-inherited-gates.mjs` — immutable
  predecessor/continuity/RED verification and exact mutation-label families.
- `tests/contracts/writing-ai-requirements-v47-memory-evidence.test.mjs` —
  pre-aggregate core contract and mutations.
- `tests/contracts/writing-ai-requirements-v47-aggregate-evidence.test.mjs` —
  post-aggregate evidence contract; its final source exists before sealing but
  pre-aggregate commands omit it by exact file list.
- `test-results/skills/collectors/writing-ai-requirements-v47-evidence-collector.mjs`
  — actual command execution and transcript/receipt capture.
- `test-results/skills/refreshers/writing-ai-requirements-v47-aggregate-refresh.mjs`
  — parse-only self-excluded aggregate refresher.
- `test-results/skills/validators/writing-ai-requirements-v47-aggregate-validator.mjs`
  — independent aggregate/evidence re-hash, re-parse, and cross-check logic;
  it does not call the refresher's internal oracle.
- `test-results/skills/seals/writing-ai-requirements-v47-source-tree-seal.json`
  — fixed collector input closure.
- `test-results/skills/seals/writing-ai-requirements-v47-artifact-seal.json`
  — v47 generated evidence identities.
- `test-results/skills/transcripts/writing-ai-requirements-v47-*.stdout` and
  `test-results/skills/transcripts/writing-ai-requirements-v47-*.stderr` —
  bounded raw command output.
- `test-results/skills/receipts/writing-ai-requirements-v47-pipeline-request.json`
  — canonical eight-key collector execution input.
- `test-results/skills/receipts/writing-ai-requirements-v47-aggregate-request.json`
  — collector-written refresher request and artifact-closure member.
- `test-results/skills/receipts/writing-ai-requirements-v47-*.json` — command
  receipts and parsed results.
- `test-results/skills/writing-ai-requirements-v47.json` — self-excluded,
  snapshot-scoped aggregate.

No path named v46 or earlier may be modified. Do not start Task 5.

## Task 1: Preserve two genuine v46 quality failures

**Files:**

- Create:
  `test-results/skills/red-contracts/writing-ai-requirements-v47-v46-quality-red.test.mjs`
- Create:
  `test-results/skills/snapshots/writing-ai-requirements-v47-v46-quality-red.tap`
- Create: `test-results/skills/writing-ai-requirements-v47-red.json`
- Read: `test-results/skills/writing-ai-requirements-v47-v46-final-seal.json`
- Read: `test-results/skills/writing-ai-requirements-v47-v46-refresh-continuity-correction.json`

- [ ] **Step 1: Write the high-severity path-race RED**

Copy the package and v46 controller into a temporary root. Require the
controller source identity to equal the current v46 seal. Locate these two
hash-bound anchors exactly once:

```js
const afterLastStableRead = [
  "  const moduleSources = authority.modules.map((record) => (",
  "    stableReadAuthorityFile(authority.root, record, 'authority module')",
  '  ));',
].join('\n');
const beforeFirstImport = '  } = await import(v39Url);';
```

Insert one contract hook after `moduleSources` is fully constructed and before
the first `import(v39Url)`. The hook overwrites the copied v39 module with a
syntactically valid sentinel-writing module after all descriptors have closed.
Run only the temporary controller/copy. Assert that changed bytes are never
executed. Against v46, the sentinel exists, so the assertion fails for the
intended reason. Never edit the sealed original.

- [ ] **Step 2: Write the medium-severity stale-count RED**

Create a second temporary package copy, remove every plausible current/copy/
matrix/targeted/full transcript, and add one contradictory `1/0/1` TAP file.
Run the copied sealed v46 refresher. Assert that it rejects missing or
contradictory evidence. Against v46 it exits zero and emits the same literal
verification object, so the assertion fails for the intended reason.

- [ ] **Step 3: Run and preserve exact RED**

Run:

```bash
node --test --test-reporter=tap \
  test-results/skills/red-contracts/writing-ai-requirements-v47-v46-quality-red.test.mjs
```

Expected: exit `1`; `tests 2`, `pass 0`, `fail 2`, `cancelled 0`, `skipped 0`,
`todo 0`. Preserve complete TAP with a non-lossy Node spawn. The RED receipt
must bind exact test names and failure messages, predecessor seal, continuity
receipt, copied-controller original and patched hashes, exact insertion
offsets, sentinel identity, contradictory transcript identity, copied
aggregate identity, and absence of all GREEN paths.

- [ ] **Step 4: Review RED evidence before implementation**

Re-hash TAP and receipt, re-parse both failures, and prove every v46 predecessor
record still matches the final seal. Record the checkpoint; do not soften the
failing assertions.

## Task 2: Build the pure canonical memory graph

**Files:**

- Test:
  `tests/contracts/writing-ai-requirements-v47-memory-evidence.test.mjs`
- Create:
  `tests/helpers/writing-ai-requirements-v47-memory-module-graph.mjs`

- [ ] **Step 1: Write failing graph-shape and canonicality tests**

Define exact ids and edges:

```js
const EXPECTED_DAG = Object.freeze({
  v39: Object.freeze([]),
  v40: Object.freeze(['v39']),
  v41: Object.freeze(['v39', 'v40']),
  v42: Object.freeze(['v39', 'v41']),
  v43: Object.freeze(['v39', 'v42']),
  v44_tree: Object.freeze(['v39']),
  v44_semantic: Object.freeze(['v39', 'v43', 'v44_tree']),
});
```

Tests require exact module order, exact one occurrence per expected relative
specifier, only `node:` remaining specifiers, fatal UTF-8, standard padded
base64, bottom-up executed bytes, exact data URL, and no cycles. Separate
fixtures cover missing/duplicate/reordered module, missing/duplicate/unknown
relative specifier, nonliteral dynamic import, wrong edge, and cycle.

- [ ] **Step 2: Run RED for missing graph API**

Run:

```bash
node --test --test-name-pattern='v47 graph builder' \
  tests/contracts/writing-ai-requirements-v47-memory-evidence.test.mjs
```

Expected: FAIL because `captureAndBuildMemoryGraph` and
`verifyCanonicalMemoryGraph` do not exist.

- [ ] **Step 3: Implement minimal pure helpers**

Export:

```js
export const MEMORY_MODULE_RECORDS;
export const MEMORY_GRAPH_SHA256;
export function canonicalBase64(bytes);
export function canonicalDataUrl(bytes);
export function verifyCanonicalMemoryGraph(records, lane, nonce);
export async function captureAndBuildMemoryGraph(packageRoot, lane, nonce);
export function memoryGraphReceipt(graph, importedEntrypoints);
```

Use `O_NOFOLLOW`, before/opened/after/final descriptor identity, fatal UTF-8,
exact source re-encoding, and fixed original hash/length. Parse imports with a
lexical scanner that skips strings/comments/templates and recognizes static
`from`, side-effect imports, export-from, and literal/nonliteral `import()`.
Replacement operates on the scanner's exact specifier byte spans from right to
left, once each. Re-scan executed source and require no relative specifier.

- [ ] **Step 4: Run graph GREEN and mutation tests**

Expected: every graph-builder test passes; all mutation labels reject with the
fixed `memory module graph is invalid` error; no filesystem sentinel executes.

## Task 3: Re-derive and execute the graph in the controller

**Files:**

- Test:
  `tests/contracts/writing-ai-requirements-v47-memory-evidence.test.mjs`
- Create: `tests/helpers/writing-ai-requirements-v47-lane-controller.mjs`

- [ ] **Step 1: Write failing request/controller tests**

Require canonical stdin only, an exact fixed request-key vector, maximum size
derived from `MEMORY_MODULE_RECORDS`, and zero graph bytes in argv/env. Add
mutations for duplicate JSON keys, missing/extra/reordered fields, noncanonical
base64, original/executed/data-URL hash and length, transformed bytes, root URL,
graph order/edge/cycle, and actual entrypoint order.

- [ ] **Step 2: Verify controller RED**

Run the controller subset. Expected: FAIL because the controller is absent;
the test must reach the exact spawn assertion rather than a setup error.

- [ ] **Step 3: Implement bounded canonical stdin and re-derivation**

The controller must:

```js
const raw = readBoundedStdin(MAX_CANONICAL_REQUEST_BYTES);
const request = parseCanonicalJson(raw, REQUEST_KEYS);
const verified = verifyCanonicalMemoryGraph(request.module_graph,
  request.lane, request.nonce);
ensure(Buffer.from(canonicalJson(request)).equals(raw), REQUEST_ERROR);
const imported = [];
const v39 = await importAndRecord(verified.byId.v39.data_url, 'v39', imported);
const tree = await importAndRecord(
  verified.byId.v44_tree.data_url, 'v44_tree', imported);
const semantic = await importAndRecord(
  verified.byId.v44_semantic.data_url, 'v44_semantic', imported);
```

It may import `node:` builtins from its own source, but must not import
`node:url`, call `pathToFileURL`, receive a module root, or open a dependency
path. Recompute transformation exactness before any root import. Emit one
canonical response and no other stdout.

- [ ] **Step 4: Run controller GREEN**

Expected: the control request succeeds and exposes exact original → executed
→ canonical data URL → three root URL identities. Every single mutation fails
before `actual_imported_entrypoints` is populated.

## Task 4: Implement strict two-lane memory authority

**Files:**

- Test:
  `tests/contracts/writing-ai-requirements-v47-memory-evidence.test.mjs`
- Create:
  `tests/helpers/writing-ai-requirements-v47-memory-authority.mjs`

- [ ] **Step 1: Write failing lifecycle and pre-evaluation tests**

Require separate A/B nonces, controller processes, original Buffers, executed
Buffers, request objects, data URLs, and receipts. Require A response
validation, replay-root cleanup, invocation-root cleanup, and observer success
before B nonce generation/capture. Install live-source and legacy v46 path
decoys after capture but before controller evaluation; both sentinels must stay
absent.

- [ ] **Step 2: Verify lifecycle RED**

Run the lifecycle subset. Expected: FAIL because
`replayVerifiedArchivedRedWithMemoryAuthority` is absent.

- [ ] **Step 3: Implement verified roots and sequential lanes**

Export the public replay and a contract-only hook form. Create each invocation
root with `mode: 0o700`, immediately `lstat`/`realpath`/`stat`, and require
`(mode & 0o777) === 0o700`. Do not create dependency modules or manifests.
Stable-capture A, spawn one verified `--eval` controller with request on stdin,
validate response/receipt, clean and observe; then repeat from new reads for B.
All cleanup lives in `finally`, and caller `TMPDIR` descriptor must be identical
before and after.

- [ ] **Step 4: Run lifecycle GREEN**

Expected: source and decoy sentinels absent; A/B graph identities equal by
content but every lane nonce/data-URL/Buffer/process identity is independently
bound; same-shaped A receipt substituted for B is rejected; roots are absent.

## Task 5: Complete and refactor the v47 core contract

**Files:**

- Modify:
  `tests/contracts/writing-ai-requirements-v47-memory-evidence.test.mjs`

- [ ] **Step 1: Add all inherited gates as failing tests**

Cover the 18-file v46 seal, continuity correction receipt, v46 quality RED
`3/0/3`, v46 completeness RED `2/0/2`, 51 mutations, five Proxy fixtures,
cancellation 13, current/copy, generator, syntax, TMPDIR, and residue zero.
Require only the known five future-Skill ENOENT full-suite failures.

- [ ] **Step 2: Add exact graph and receipt mutation families**

Use generated case tables but assert exact label sets: seven original hashes,
seven original lengths, seven executed hashes, seven executed lengths, seven
data-URL hashes, seven data-URL lengths, seven base64 values, all seven module
positions, all 11 DAG edges, three root URLs, three imported entrypoints,
unknown/dynamic/missing/duplicate/cycle, same-shaped lane collision, and source
and decoy pre-evaluation changes.

- [ ] **Step 3: Run full v47 contract GREEN**

Run:

```bash
node --test --test-reporter=tap \
  tests/contracts/writing-ai-requirements-v47-memory-evidence.test.mjs
```

Expected: exact top-level contract count declared in the finished file, all
pass, zero fail/cancelled/skip/todo. Do not copy that count into the aggregate
refresher; collectors parse it from TAP.

- [ ] **Step 4: Refactor without behavior changes**

Remove duplicate validators, freeze exported tables, keep files responsibility-
focused, and re-run the full v47 contract after each extraction. Static checks
must show no module filesystem authority/mode fields, `pathToFileURL`, or
dependency-path dynamic import in v47 controller code.

## Task 6: Finish nonrecursive evidence code and both final contracts

**Files:**

- Create:
  `tests/contracts/writing-ai-requirements-v47-aggregate-evidence.test.mjs`
- Create:
  `test-results/skills/collectors/writing-ai-requirements-v47-evidence-collector.mjs`
- Create:
  `test-results/skills/refreshers/writing-ai-requirements-v47-aggregate-refresh.mjs`
- Create:
  `test-results/skills/validators/writing-ai-requirements-v47-aggregate-validator.mjs`
- Modify:
  `tests/contracts/writing-ai-requirements-v47-memory-evidence.test.mjs`

- [ ] **Step 1: Write collector fixture-contract RED**

In temporary roots, define bounded raw fixture transcripts and content-bound
receipts for every category. Test exact argv arrays, captured executable,
requested/reported version, canonical cwd/tree identity, timestamps,
status/signal, bounded stdout/stderr, hashes/lengths, TAP counts/failure order,
and the future source-tree-seal identity. Mutate command, runtime, tree,
timestamp, hash, length, counts, missing, extra, duplicate, and reorder cases.
Run only the exact core contract file and observe the intended missing collector
API failure.

- [ ] **Step 2: Implement collector against fixture commands**

For current-runtime and cancellation categories, require the exact current
runtime and canonical `process.execPath` before any spawn. For each runtime
matrix category, use the current Node to invoke the observed canonical
`npx-cli.js` with exact resolver argv, require its one-line canonical result to
equal the requested captured executable, then use that resolved executable for
both version and payload. Observe and receipt-bind the executable before
version, before payload, and after payload, and bind the current resolver Node
and `npx` launcher before/after use; reject any drift. Spawn without a shell,
parse raw output independently of receipt declarations, and reject output at
or above the bound. Export a fixture-injectable command runner and the
production exact category table. Do not write formal transcripts, formal
receipts, an artifact seal, or the aggregate in this step.

For root-relative reads and pipeline publication, hold root and parent
directory descriptors, match descriptor/path identities, and revalidate
physical containment before the first byte and around every temp/publish
operation. Pin a validated read source through a private direct-root hard link
before opening it. Rollback first atomically renames a candidate to a random
same-directory quarantine: delete only an owned quarantine; restore a foreign
one with a no-overwrite hard link when the original name is free, retain the
foreign quarantine in every case, and expose its absolute recovery path as
non-enumerable diagnostic context on the fixed public error. Assert zero
pin/temp/quarantine residue on normal runs and cover both successful foreign
restore and occupied-original recovery.

Document the pure-Node boundary precisely: Node provides no descriptor-relative
`openat`/`linkat` or conditional `renameat2`/unlink API here. These checks must
close deterministic ancestor/replacement swaps and fail before outside bytes
are opened or read, but they must not be described as kernel-atomic protection
against a same-UID process racing the final pathname syscall window.

Freshly rebuild and bind the complete ordered source-tree-seal closure before
and after each command, then require exact snapshot agreement before receipt
emission. The receipt and validator bind both snapshots and every record path,
SHA-256, and byte length. This proves pre/post snapshot agreement only; it does
not claim continuous immutability during execution or detect a mutation that is
restored before the post-command snapshot.

- [ ] **Step 3: Write refresher and aggregate-validator fixture RED**

Create the aggregate-evidence contract in its final location. Against temporary
fixture evidence, mutate transcript bytes, receipt hash/length/count, argv,
runtime, cwd/tree, timestamp, failure order, category order, and missing/extra
category membership. Require a jointly content-bound fresh TAP count change to
change the derived aggregate. Observe the intended missing refresher/validator
API failure; the formal aggregate remains absent.

- [ ] **Step 4: Implement parse-only refresher and aggregate validator**

The refresher re-hashes raw fixture transcripts, parses TAP, validates receipt
metadata/freshness/order/tree identity/executable authority, independently
re-observes each receipt-bound executable and launcher, and derives
verification values only from parser results; it remains parse-only and never
spawns a child. The standalone validator independently repeats those
checks without importing or calling the refresher's parsing or validation
helpers. The aggregate-evidence contract only orchestrates the production
validator and mutation fixtures. Static tests reject literal
verification-count objects for current, copy, matrix, cancellation, targeted,
full, generator, syntax, seal, TMPDIR, or residue. Fixture tests must pass
without creating the formal aggregate.

- [ ] **Step 5: Freeze both contract sources and re-run their preconditions**

The core contract is fully GREEN without formal evidence. The aggregate-
evidence contract source is syntax-valid and its temporary-fixture behavioral
tests are GREEN; only assertions that consume formal generated artifacts are
reserved for the explicitly separate post-aggregate command. Neither contract
uses skip/todo/environment switches. No source file from Tasks 2-6 changes
after the next task seals it.

## Task 7: Freeze the complete command input closure

**Files:**

- Create:
  `test-results/skills/seals/writing-ai-requirements-v47-source-tree-seal.json`
- Test:
  `tests/contracts/writing-ai-requirements-v47-memory-evidence.test.mjs`
- Read:
  `tests/contracts/writing-ai-requirements-v47-aggregate-evidence.test.mjs`
- Read:
  `test-results/skills/collectors/writing-ai-requirements-v47-evidence-collector.mjs`
- Read:
  `test-results/skills/refreshers/writing-ai-requirements-v47-aggregate-refresh.mjs`
- Read:
  `test-results/skills/validators/writing-ai-requirements-v47-aggregate-validator.mjs`

- [ ] **Step 1: Write the failing closure contract**

Trace every static relative import and every literal file read reachable from
every pre-aggregate and post-aggregate command. Require fixed sorted unique
records for all final code, both contracts, collector/refresher/validator,
schemas, package scripts/lockfile, continuity receipt, predecessor seal, and
all existing historical evidence reads. Reject a missing transitive input and
an extra generated output.

- [ ] **Step 2: Verify closure RED**

Expected: FAIL because the source-tree seal does not exist.

- [ ] **Step 3: Generate the self-exclusion-safe seal**

Build records in memory and write only after validation. Exclude exactly:

```js
const GENERATED_EXCLUSIONS = [
  'test-results/skills/writing-ai-requirements-v47.json',
  'test-results/skills/transcripts/',
  'test-results/skills/receipts/',
  'test-results/skills/seals/writing-ai-requirements-v47-source-tree-seal.json',
  'test-results/skills/seals/writing-ai-requirements-v47-artifact-seal.json',
];
```

Require every excluded path to be generated/self-referential and every actual
input to be included. Bind design/plan/RED/source/both contracts/collector/
refresher/validator/continuity and predecessor records. Exact command file
lists are sealed inputs. The seal covers this round's existing input closure;
later-created paths are not retroactively claimed, while any change to an
already sealed path fails closed.

- [ ] **Step 4: Verify the seal and freeze it**

Re-hash every record and store the seal SHA-256/length checkpoint. From this
point collector execution fails if any sealed input changes.

## Task 8: Execute the pre-aggregate fresh evidence collector

**Files:**

- Create: `test-results/skills/transcripts/writing-ai-requirements-v47-*.stdout`
- Create: `test-results/skills/transcripts/writing-ai-requirements-v47-*.stderr`
- Create: `test-results/skills/receipts/writing-ai-requirements-v47-*.json`
- Create: `test-results/skills/seals/writing-ai-requirements-v47-artifact-seal.json`

- [ ] **Step 1: Verify exact pre-aggregate command selection**

Require explicitly named `pre_aggregate_core_current`,
`pre_aggregate_core_copy`, `pre_aggregate_core_targeted`, and
`pre_aggregate_core_full` categories. Their exact test-source lists include the
core contract and exclude only
`tests/contracts/writing-ai-requirements-v47-aggregate-evidence.test.mjs`.
No `--test-skip-pattern`, skip/todo marker, environment switch, glob, or
directory discovery may implement this exclusion.

- [ ] **Step 2: Run the actual collector**

Run:

First write canonical pretty JSON with exactly these eight keys to
`test-results/skills/receipts/writing-ai-requirements-v47-pipeline-request.json`:
`package_root`, `source_tree_seal_path`, `artifact_seal_path`,
`request_manifest_path`, `refresher_path`, `expected_current_runtime`,
`expected_output_path`, and `category_requests`. `package_root` is the exact
canonical package root; `request_manifest_path` names the distinct
collector-written
`test-results/skills/receipts/writing-ai-requirements-v47-aggregate-request.json`.
The fixed pipeline-request input is created after the source seal because it
binds that seal identity, and is therefore content-bound by the later artifact
seal.

```bash
node \
  test-results/skills/collectors/writing-ai-requirements-v47-evidence-collector.mjs \
  --pipeline-request \
  "$(pwd -P)/test-results/skills/receipts/writing-ai-requirements-v47-pipeline-request.json"
```

Expected: the collector atomically writes the canonical aggregate-request
manifest, whose `pipeline_request_path` points to the fixed input, and the
first 33 transcript/stderr/receipt triples; it builds and
verifies the exact sorted artifact-seal closure in the same collector source,
including both request files, then runs and writes
`artifact_seal_verification` as unique category 34. Exit
zero; every requested runtime reports the exact version; core
current and core copy match; cancellation rows are `5/1/0/2/1/1`; core
targeted has zero failure; core full has exactly five named future-Skill
ENOENT failures; generator/syntax/seal pass; caller TMPDIR unchanged; v47/v46
replay residue zero. Every receipt labels the result scope exactly
`snapshot_scoped_pre_aggregate_historical_results`, never a complete
current-package result.

- [ ] **Step 3: Independently review collector evidence**

Re-hash every transcript, parse counts without receipt values, and cross-check
all categories. Do not proceed while any receipt relies on a declared count.

## Task 9: Derive the snapshot aggregate without changing sealed source

**Files:**

- Create: `test-results/skills/writing-ai-requirements-v47.json`
- Read:
  `tests/contracts/writing-ai-requirements-v47-aggregate-evidence.test.mjs`

- [ ] **Step 1: Re-run fixture mutation and static no-constant tests**

Freshly run every contradiction/staleness/command/runtime/tree/order/
missing/extra mutation and the jointly content-bound changed-TAP behavioral
fixture against the sealed refresher and validator. Re-hash their seal records
before and after; no sealed source may change.

- [ ] **Step 2: Verify the collector-built artifact seal then write aggregate**

The collector-built artifact seal covers the source-tree seal and every one of
its records, the canonical request manifest, and all first-33 transcript and
receipt paths. It excludes itself, category-34 stdout/stderr/receipt, and the
aggregate; category 34 is directly bound by the aggregate. Reverify that exact
closure, then run the already sealed refresher once. Mark aggregate scope exactly
`snapshot_scoped_historical_evidence`, `self_excluded: true`, and
`future_append_only_paths_not_claimed: true`. Bind the continuity receipt,
design/plan/RED/source/both contracts/collector/refresher/validator/
transcripts/receipts and both seals. Its verification values are explicitly
`snapshot_scoped_pre_aggregate_historical_results`.

- [ ] **Step 3: Run aggregate-evidence contract GREEN**

Run the separately named aggregate-evidence contract. It independently
re-hashes and re-parses every reference. Static scan the refresher for
forbidden literal verification counts. Run all contradiction/staleness
mutations and the fresh-count-change behavioral test. Do not rewrite the
aggregate afterward.

## Task 10: Post-aggregate complete handoff verification and review

**Files:**

- Read only after aggregate creation: all v47 and sealed v46 paths.
- Do not rewrite: `test-results/skills/writing-ai-requirements-v47.json`.

- [ ] **Step 1: Run post-aggregate live handoff commands**

Run explicitly named `post_aggregate_complete_current`,
`post_aggregate_complete_copy`, `post_aggregate_complete_targeted`, and
`post_aggregate_complete_full` commands. Their exact source lists include both
the core and aggregate-evidence contracts. These prove the current append-only
tree after aggregate creation but do not rewrite historical aggregate evidence.
Also run generator, syntax, predecessor/source/artifact seal verification,
caller TMPDIR comparison, and residue scan.

- [ ] **Step 2: Run all 13 exact runtime rows again**

For every supported runtime, compare requested version, `--version`, and
test-process reported version before accepting the v47 contract result. Require
zero unexpected failures and exact cancellation semantics.

- [ ] **Step 3: Perform specification compliance review**

Read the design line by line and map every requirement to a contract assertion,
receipt field, or command. Explicitly review the continuity event, no further
v46 writes, memory-only import chain, two independent lanes, pre-evaluation
decoys, fresh collector derivation, source-tree closure, aggregate ordering,
and snapshot-scoped claim.

- [ ] **Step 4: Perform code-quality review**

Check closed shapes, fixed errors, trap-free Proxy handling, buffer lifetimes,
canonical JSON/base64, request bound derivation, cleanup `finally` blocks,
bounded output, no shell authority, no hard-coded aggregate counts, and no
v47 residue. Fix findings only through a new failing test and repeat GREEN.

- [ ] **Step 5: Verify before reporting completion**

Freshly run the current/copy/13-runtime/cancellation/targeted/full/generator/
syntax/seal/TMPDIR/residue suite. Re-hash predecessor seal, continuity receipt,
source-tree seal, artifact seal, and aggregate. Report DONE only with exact
counts, failure list, hashes/lengths, and both review outcomes; otherwise report
DONE_WITH_CONCERNS with the precise evidence gap.

## Plan self-review

- Spec coverage: every design section maps to Tasks 1-10.
- Placeholder scan: no deferred behavior, unspecified mutation family, or
  generic error-handling step remains.
- Type consistency: `module_graph`, `memory_graph_execution`, module ids,
  receipt fields, source-tree/artifact seals, and aggregate scope use one name
  throughout.
- TDD order: every production unit and behavior change starts with a failing
  contract and an observed intended failure.
- Nonrecursive evidence order: all final source, including both contracts,
  collector, refresher, and validator, precedes the source-tree seal;
  pre-aggregate exact file lists omit only aggregate evidence, and
  post-aggregate exact file lists include it without back-writing the aggregate.
- Continuity: the mistaken v46 refresh is disclosed and reviewed; the current
  `f8f33e…` aggregate is the sealed authority; no later v46 write is permitted.
