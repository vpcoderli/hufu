# Writing AI Requirements v47 Memory Module Graph and Fresh Evidence Design

## Status, scope, and immutable boundary

This design is the approved append-only v47 correction to the formally
passing but quality-not-ready v46 result. It changes neither the reviewed
Skill nor any v46 path after the continuity event disclosed below. During
recovery, the instruction to recompute the v46 aggregate was mistakenly
executed as one run of the v46 refresher. That changed only the v46 aggregate
from its prior reviewed identity
`sha256:e2f67b36630a9ec39ef25c3aa61125cc94a2545da2fc50e4bf1b1413f9e436fa`
(20,622 bytes) to
`sha256:f8f33ea4b161893a3c1047872139710b4a9d12e2d8be73fc74b5a9fb197adce2`
(20,622 bytes). The unavailable old bytes are not guessed or reconstructed,
and no byte-for-byte diff is claimed.

The append-only continuity receipt
`test-results/skills/writing-ai-requirements-v47-v46-refresh-continuity-correction.json`
binds the command, both known identities, mtimes, the read-only change audit,
all 17 current aggregate records, the predecessor seal, a fresh 14/14 v46
contract run, and the structural re-parse of the v46 verification section.
It explicitly does not promote v46's copied/matrix/targeted/full constants to
fresh evidence. No other v46 file had a contemporaneous mtime or current-seal
hash mismatch. This continuity event and receipt require fresh v47
specification and quality review.

The current aggregate's 17 declared files plus the current aggregate itself
were then sealed as 18 unique records in
`test-results/skills/writing-ai-requirements-v47-v46-final-seal.json`.
SHA-256 and byte length are the authority; mtime is not authority.

v47 corrects two quality findings:

1. v46 verifies dependency bytes, closes every descriptor, and later imports
   filesystem paths. That leaves a verified-byte/executed-byte separation and
   only requests, rather than verifies, `0700`/`0600` module authority modes.
2. v46's aggregate refresher writes current, copied, matrix, targeted, and
   full counts as constants. Its contract reads those constants back, so an
   old or contradictory evidence set can continue to produce a plausible
   aggregate.

The selected correction executes the exact verified module graph entirely
from canonical in-memory data URLs and introduces an evidence collector whose
aggregate fields are derived only from fresh, content-bound transcripts and
receipts. No Task 5 work is in scope.

## Selected architecture: a canonical in-memory module graph

Each lane independently stable-reads the original bytes of this exact fixed
seven-module graph:

```text
v39 = []
v40 = [v39]
v41 = [v39, v40]
v42 = [v39, v41]
v43 = [v39, v42]
v44-tree = [v39]
v44-semantic = [v39, v43, v44-tree]
```

The concrete paths are the existing v39 through v44 helper modules. Every
record has a hard-coded path, original SHA-256, original byte length, ordered
dependency vector, and exact relative specifier. The graph validator parses
static import/export-from and dynamic-import specifiers without evaluation.
It requires every expected relative specifier to appear exactly once and
rejects a missing, duplicate, reordered, unknown relative, nonliteral dynamic,
or cyclic dependency. Remaining imports must be `node:` builtins.

The transformer walks the graph bottom-up. It starts with fatal UTF-8 decoded
original bytes. For each dependency, it replaces only that dependency's exact
relative specifier with the already-built child's canonical URL:

```text
data:text/javascript;base64,<canonical base64 of child executed bytes>
```

The resulting executed bytes, their SHA-256 and byte length, and the canonical
data URL's SHA-256 and byte length are recorded separately from the original
identity. Canonical base64 means standard padded RFC 4648 output whose decode
then re-encode is byte-for-byte identical. No percent encoding, alternate
media type, omitted padding, whitespace, or base64url alphabet is accepted.

The roots imported by the controller are exactly v39, v44-tree, and
v44-semantic. They are imported from their in-memory URLs only. The controller
does not receive, reconstruct, open, stat, or import a module filesystem path.

### Rejected alternatives

Expanding the v46 filesystem seal or adding another `stat` was rejected
because another path lookup can still resolve to different bytes after the
last verification. Retaining private materialized files while adding mode
checks was rejected because correct modes do not remove the path race. A
custom ESM loader was rejected because it adds a second process protocol and
loader lifecycle without strengthening the canonical in-memory byte chain.

## Canonical controller request and bounded stdin

Main passes one canonical JSON request on stdin. Its shape contains the fixed
lane identity, archive request, existing reporter and replay snapshot fields,
and an exact seven-element `module_graph`. Each module record contains:

```text
id, path, dependencies
original_base64, original_sha256, original_byte_length
executed_base64, executed_sha256, executed_byte_length
data_url, data_url_sha256, data_url_byte_length
```

Dependencies are ordered module ids and must equal the hard-coded DAG. Main
serializes with one canonical JSON representation. The controller rejects
duplicate JSON keys, extra or missing keys, reordered keys, wrong module order,
wrong identity, noncanonical base64, invalid UTF-8, graph cycles, and all
hash/length mismatches.

The maximum request size is derived from the fixed seven original byte
lengths, the maximum transformed sizes implied by the fixed DAG, the exact
data-URL/base64 expansion, and fixed JSON framing overhead. It is a hard
constant checked against both collected stdin bytes and the canonical request.
The graph never travels through argv or environment variables.

After decoding the originals, the controller independently repeats the graph
validation and bottom-up transformation. It requires byte-exact equality with
every requested executed buffer and canonical URL. Only then does it call
dynamic `import()` on the three root data URLs. It never reopens a module path.

## Execution receipt and fail-closed mutations

The response contains a closed `memory_graph_execution` receipt binding the
entire chain:

```text
mode = memory_data_url_module_graph
lane, nonce, graph_sha256, module_count = 7
modules[
  original_sha256, original_byte_length,
  executed_sha256, executed_byte_length,
  data_url_sha256, data_url_byte_length
]
root_entry_urls[
  module_id, data_url_sha256, data_url_byte_length
]
actual_imported_entrypoints
```

The exact imported entrypoints are v39, v44-tree, and v44-semantic in fixed
order. Main recomputes every receipt field from its lane-owned buffers. The
contract mutates every original/executed/data-URL hash and length class,
base64 canonicality, expected specifier occurrence, unknown and dynamic
specifier, missing and duplicate module, graph edge and cycle, root URL, and
actual entrypoint. A same-shaped lane-B graph containing lane-A identities is
also rejected, proving that structural equality is not lane authority.

Because no dependency module is created on disk, module filesystem authority
and module mode fields do not exist. This structurally eliminates the v46
module mode gap. Main still creates a private invocation root and controller
replay root with requested `0700`, immediately reads their actual mode, and
rejects unless it is exactly `0700`. Existing replay-created regular files
remain subject to their existing mode contract.

## Strict A-then-B lifecycle and independent capture

The two lanes have separate controllers, nonces, stable reads, transformations,
requests, responses, and receipts:

1. verify the 18-file v46 final seal and fixed v47 source identities;
2. generate only lane A's nonce and create/verify its `0700` invocation root;
3. independently stable-read all seven originals, validate and transform them;
4. run lane A's controller, validate its response and receipt;
5. remove lane A's replay and invocation roots and verify absence;
6. run the pre-B observer and require no lane-A root or lane-B artifact;
7. only then generate lane B's nonce;
8. perform a new stable read and new transformation using new Buffer objects;
9. run lane B, validate it, remove its roots, and verify absence.

Lane A and B cannot share Buffer object identity, request object identity,
controller process, nonce, or cached module URL identity. The contract exposes
only comparison receipts, not mutable internal buffers.

## Evaluation-before-change fixtures

Two contract fixtures mutate copied-package live sources after a lane's stable
capture but before controller evaluation:

- the captured dependency path is replaced by a valid module that writes a
  sentinel at evaluation time;
- a legacy v46 materialized-path decoy is installed with a different sentinel.

The controller must still execute the captured in-memory bytes. Both sentinels
remain absent, the receipt binds the original-to-executed-to-data-URL chain,
and replay behavior matches the immutable control. A second lane is captured
only after lane A response validation, cleanup, and observation, so it cannot
reuse lane A's capture or ESM cache identity.

## Genuine v46 quality RED

Before a v47 GREEN implementation exists, one two-test RED contract runs
against the sealed v46 artifacts.

The high-severity RED makes a temporary copy of the v46 controller and applies
one hash-bound insertion at the exact point after the last dependency
descriptor is closed and before the first dynamic import. The hook changes a
verified dependency file to a syntactically valid sentinel-writing module.
The copied controller then imports the changed path and the sentinel proves
that v46 executed bytes different from its earlier verified bytes. The v46
source itself is never modified.

The medium-severity RED creates contradictory and missing transcript fixtures,
runs the sealed v46 refresher in a temporary package copy, and proves that the
same hard-coded current/copy/matrix/targeted/full counts are emitted anyway.

The expected RED is exactly two tests, zero pass, two intended failures, zero
cancelled/skip/todo. Complete TAP and a JSON receipt bind the v46 final seal,
temporary controller source and insertion hash, trigger location, sentinel,
contradictory transcript identities, aggregate output, exact failure names,
and the absence of v47 GREEN files at RED time.

## Fresh evidence collector

The v47 collector executes commands rather than declaring results. It writes a
bounded raw transcript plus a receipt for each category:

- current v47 contract;
- copied-root v47 contract with refreshed regular-file mtimes;
- 13 exact runtimes (`20.0.0`, `20.10.0`, `20.20.2`, `21.0.0`, `21.7.3`,
  `22.0.0`, `22.23.2`, `23.0.0`, `23.11.1`, `24.0.0`, `24.14.1`, `25.0.0`,
  `25.9.0`), including requested and reported identities;
- cancellation probe;
- targeted suite;
- full suite;
- requirements-label generator check;
- syntax checks for every v47 `.mjs` source;
- predecessor-seal and source-tree-seal verification;
- caller TMPDIR descriptor and residue checks;
- artifact-seal verification as the unique final category, after the collector
  has atomically written the first 33 evidence triples and built the artifact
  seal over their exact closure.

Each receipt binds category, exact argv vector, captured executable, requested
and reported runtime, canonical cwd, tree identity, start/end timestamps,
duration, exit status/signal, bounded stdout/stderr bytes, SHA-256 and byte
length, truncation flag, parsed TAP counts, and exact failure list. Output that
exceeds the category limit is an error, never silently truncated evidence.
Commands are exact arrays; shell re-parsing is not an authority.

Executable authority is also content-bound. Current-runtime and cancellation
requests must name the collector process's exact runtime and canonical
`process.execPath` before any spawn. Each matrix row resolves its requested
runtime by running the observed canonical `npx-cli.js` through the current
Node with the exact `--package node@<version> -- node -p process.execPath`
vector. The resolver must return one canonical absolute path line equal to the
request; that target is observed before version, before payload, and after
payload, while the current resolver Node and `npx` launcher are observed
before/after their use. Any path, inode, mode, content hash, length, resolver,
or launcher drift invalidates the result. The parse-only refresher repeats
these authority checks from receipts and current filesystem observations; it
does not spawn a resolver or payload.

The pure-Node collector closes its observable pathname races with held root
and parent directory descriptors, repeated identity/physical-containment
checks, and an in-root pinned hard link that is validated before the first
file byte is opened or read. Pipeline temp creation and hard-link publication
repeat the same parent checks. Rollback never performs a pathname check followed
by unlinking that original path: it first atomically renames the entry to a
random same-directory quarantine, then deletes only an owned quarantine. A
foreign quarantine is restored to the original name with a no-overwrite hard
link when possible and is retained at the absolute recovery path in all cases;
the fixed public error carries those paths as non-enumerable diagnostic
context. Normal runs leave no pin, temp, or quarantine residue.

Node exposes neither descriptor-relative `openat`/`linkat` nor conditional
`renameat2`/unlink primitives here. Therefore this is the strongest pure-Node
deterministic-swap guarantee: the tested ancestor swap fails before any outside
file is opened or read, and a tested foreign replacement is never deleted. It
does not claim kernel-atomic confinement against an adversarial same-UID process
that races inside the final pathname syscall window.

The collector freshly rebuilds the complete ordered source-tree-seal closure
immediately before and immediately after each command. The receipt binds both
snapshots, including every record path, SHA-256, and byte length, and requires
exact pre/post agreement before it can be emitted. This is a two-snapshot
agreement guarantee, not a claim of continuous immutability during command
execution and not proof against a change that is restored before the post-run
snapshot.

The collector rejects an unrequested runtime, wrong `--version`, wrong cwd or
tree, nonzero status outside the five expected future-Skill ENOENT failures,
extra/reordered tests, or ambiguous TAP. The full-suite receipt lists exactly
those five known future ENOENT failures and no other failure. The cancellation
receipt retains the established exact `5/1/0/2/1/1` outcome on all 13 runtimes.

## Two-phase nonrecursive evidence ordering, source-tree seal, and snapshot semantics

v47 uses two final contract sources with a fixed nonrecursive boundary. The
core contract covers memory-graph execution, inherited gates, collector and
refresher behavior against temporary fixture transcripts/receipts, and all
checks that do not require the formal v47 aggregate to exist. The
aggregate-evidence contract covers the formal aggregate, formal generated
evidence, artifact seal, and their cross-reference and mutation checks. Both
contract source files exist in final form before the source-tree seal is
created. Pre-aggregate commands select the core contract by an exact file
list; they do not run the aggregate-evidence file and do not use skip, todo,
an environment switch, or any other runtime bypass.

Before formal collector execution, v47 completes the memory graph,
controller, two-lane authority, both final contract sources, collector,
refresher, and aggregate validator. Collector/refresher/validator TDD uses
temporary fixture transcripts and receipts and does not create or consume the
formal aggregate. Only after those sources are final does v47 freeze a
source-tree seal over the complete input closure used by the actual
pre-aggregate and post-aggregate commands. It includes executable source,
both contracts, collector/refresher/validator code, schemas, package scripts
and lockfile, the v46 final seal, and every existing historical evidence input
that any command reads. Records are fixed path/SHA-256/byte-length triples,
sorted and unique.

The aggregate validator is a standalone source at
`test-results/skills/validators/writing-ai-requirements-v47-aggregate-validator.mjs`.
The collector alone executes commands and captures bounded raw evidence. The
refresher is parse-only and derives the self-excluded aggregate. The validator
does not call or trust the refresher's parsing or validation helpers: it
independently re-hashes, re-parses, and cross-checks the evidence. The
aggregate-evidence contract only orchestrates the production validator and its
mutation fixtures.

The source-tree seal excludes only the formal v47 aggregate, formal
current-run generated transcripts and receipts, and the source-tree and
artifact seals themselves. It covers every final source on which this round's
commands depend. Once written, no sealed file may change. A later-created path
is outside the historical claim, but any change to an already sealed path
fails every subsequent seal check. The collector receipt binds the seal
identity and refuses any sealed-path change.

The required order is:

1. complete the memory graph, controller, two-lane authority, both final
   contracts, collector, refresher, and aggregate-validator source;
2. prove collector/refresher/validator behavior with temporary fixture
   transcripts and receipts, without generating the formal aggregate;
3. freeze and verify the source-tree seal over the full final source and
   existing-input closure;
4. execute and atomically preserve the first 33 categories, including the explicitly named `pre_aggregate_core_current`,
   `pre_aggregate_core_copy`, `pre_aggregate_core_targeted`, and
   `pre_aggregate_core_full` commands plus the remaining runtime,
   cancellation, generator, syntax, predecessor/source-seal, TMPDIR, and residue categories;
   targeted/full use exact source-file lists that omit only the
   aggregate-evidence contract;
5. invoke the guarded collector as `--pipeline-request` with the exact
   canonical absolute path under the package root for
   `test-results/skills/receipts/writing-ai-requirements-v47-pipeline-request.json`;
   that canonical input has exactly the eight keys `package_root`,
   `source_tree_seal_path`, `artifact_seal_path`, `request_manifest_path`,
   `refresher_path`, `expected_current_runtime`, `expected_output_path`, and
   `category_requests`;
6. write the distinct canonical aggregate request manifest, including its
   fixed `pipeline_request_path`, then build the artifact seal in the collector
   over both request files, the source-tree seal, every source-tree record, and
   all first-33 transcript/receipt triples, then execute and preserve
   `artifact_seal_verification` as category 34; the seal excludes itself, the
   three category-34 outputs, and the aggregate;
7. preserve bounded raw transcripts and content-bound receipts whose scope is
   exactly `snapshot_scoped_pre_aggregate_historical_results`; these records
   never claim to be complete current-package results;
8. run the refresher once to parse and cross-check that raw evidence and write
   the self-excluded formal aggregate;
9. run the aggregate-evidence contract, then run post-aggregate complete
   current, copied, targeted, and full handoff commands whose exact file lists
   include both contracts, without rewriting or back-propagating results into
   the historical aggregate.

The aggregate is explicitly `snapshot_scoped_historical_evidence` and its
verification fields are explicitly pre-aggregate snapshot results. It binds
the continuity correction receipt, design, plan, quality RED
contract/TAP/receipt, source files, both contracts, collector, refresher,
aggregate validator, all formal pre-aggregate transcripts/receipts,
predecessor seal, source-tree seal, and artifact seal. It does not present
itself as the current full-package result after its own creation or after
subsequent append-only files appear.

## No hard-coded aggregate counts

The refresher contains no current, copied, runtime-matrix, cancellation,
targeted, full, generator, syntax, seal, TMPDIR, or residue expected result
counts. It accepts only collector output whose end time is after the frozen
source-tree seal and whose bound input identities still match. It hashes and
parses each transcript, cross-checks its receipt, and copies the independently
parsed values into the aggregate.

The live v47 contract independently re-hashes and re-parses the aggregate's
referenced transcripts and receipts. Missing, stale, wrong-command,
wrong-runtime, wrong-tree, wrong hash/length, wrong count, extra, duplicate,
or reordered evidence fails closed. A contract mutation suite changes each
class separately. A static guard rejects literal verification count objects in
the refresher; behavioral fixtures prove that changed fresh TAP changes the
derived aggregate and contradictory receipt/TAP pairs are rejected.

## Compatibility and completion gates

v47 retains every applicable v46 gate: 18-file predecessor seal; v46 quality
RED `3/0/3`; v46 meta RED `2/0/2`; all 51 authority mutations and five Proxy
fixtures; 13 exact cancellation rows; current and copied portability; 13 exact
Node runtime identities; only five future-Skill ENOENT full-suite failures;
generator, syntax, caller-TMPDIR, and zero-residue checks.

The new v47 contract adds the two-test genuine v46 RED, canonical in-memory
graph protocol, pre-evaluation source and decoy mutations, graph/base64/hash/
length/data-URL/same-shaped collision mutations, actual execution receipts,
fresh evidence parsing, staleness and contradiction failures, source-tree
closure, and snapshot-scoped aggregate semantics. Completion requires fresh
current, copied-root, all 13 runtimes, cancellation, targeted, full, generator,
syntax, seal, TMPDIR, and residue evidence plus post-aggregate handoff runs.

## Design self-review

- Placeholder scan: no `TBD`, `TODO`, deferred implementation, or open choice.
- Consistency: the controller never has module filesystem authority; only the
  invocation and replay roots retain verified `0700` requirements.
- Scope: one append-only quality correction for the existing Skill; Task 5 is
  excluded.
- Ambiguity: graph order, dependencies, root entrypoints, request transport,
  canonical base64, lifecycle order, seal exclusions, and aggregate timing are
  explicit.
