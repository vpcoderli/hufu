# Writing AI Requirements v46 Quality Corrections Design

## Status and immutable boundary

v46 is an append-only correction to the formally accepted v45 behavior. It
does not modify a v45 file. Before this design was written,
`test-results/skills/writing-ai-requirements-v46-v45-final-seal.json`
content-sealed the final 18 files listed by the v45 aggregate plus the v45
aggregate itself: 19 unique files. The authority is SHA-256 plus byte length;
mtime is not authority.

v46 corrects three quality findings:

1. controller dependency code must execute from bytes confirmed by main, not
   from live package paths;
2. semantic runner-suffix validation must distinguish cancelled tests from
   ordinary failures;
3. public object boundaries must reject Proxy values before any reflective
   operation can trigger a trap.

All v45 evidence remains immutable and is treated as predecessor evidence,
not as v46 runtime code.

## Considered dependency-snapshot architectures

### Selected: sequential private materialized module graphs

The v46 controller source is stable-read by main and executed from the
verified source string with `--eval`. The controller's non-builtin module
closure is the exact seven-file graph rooted at the immutable v39 replay,
v44 copied-tree verifier, and v44 semantic inspector:

```text
writing-ai-requirements-v39-sealed-child-environment.mjs
writing-ai-requirements-v40-transcript-integrity.mjs
writing-ai-requirements-v41-portable-transcript.mjs
writing-ai-requirements-v42-node-transcript-family.mjs
writing-ai-requirements-v43-semantic-protocol.mjs
writing-ai-requirements-v44-copied-tree.mjs
writing-ai-requirements-v44-isolated-semantic-protocol.mjs
```

Every relative import reachable from the three controller entry modules is
present in that list; each remaining import is a `node:` builtin. Main has a
fixed sorted record for every source file and stable-reads each byte buffer
with `O_NOFOLLOW`, stable descriptor identity, exact hash/length, fatal UTF-8,
and exact re-encoding.

For each lane, main creates a new private authority root under that
invocation's parent, writes only the confirmed buffers while preserving the
relative module layout, and writes one canonical graph manifest. The
controller stable-verifies the manifest and every materialized file before
import. It imports only URLs below that private authority root. It never
constructs an old-helper URL from `package_root`.

This retains the already reviewed legacy behavior without copying and
forking its logic into a new implementation, while eliminating the
confirmed-byte/executed-byte split.

### Rejected: seal expansion plus a second live stat

A larger seal or a second `stat` can detect some races but still lets the
controller import a different byte sequence after the check. This is an
additional diagnostic gate only, not an execution authority.

### Rejected: one shared authority graph for A and B

A shared path or module graph can retain state, create cross-lane pollution,
or exist before the sequence permits lane B. Separate controller processes
alone do not prove separate filesystem authority, so this option is
rejected.

### Rejected: rewrite every legacy helper into one v46 module

A self-contained new module would close the import graph, but it would fork
several hundred lines of already sealed replay, tree, and semantic logic. A
verified private copy of the complete seven-file graph closes the same
boundary with less new logic and a stronger equivalence argument.

## Strict A/B authority sequence

Authority preparation is sequential, not eager:

1. main validates the v45 final seal and fixed v46 source identities;
2. main generates only lane A's nonce;
3. main stable-reads a lane-A-owned copy of all seven source buffers;
4. main creates and verifies only lane A's authority root and files;
5. lane A executes from that root and returns an exact execution receipt;
6. main validates the response, removes the lane A authority root, and
   verifies both the v39 replay root and authority root are absent;
7. only now may main generate lane B's nonce, stable-read a new set of source
   buffers, and create lane B's new authority root;
8. lane B executes, returns, and receives the same cleanup checks;
9. main removes its invocation parent and verifies absence.

During lane A, no lane B nonce has been generated and no lane B path,
manifest, or file exists. A contract-only observer runs immediately before
lane B nonce generation and proves that the lane A authority is absent and
that the invocation parent contains no lane-B authority entry.

The two graph roots, nonces, manifests, and module inodes are distinct.
Buffers are stable-read independently for each lane and are not shared
mutable objects.

## Authority request, execution, and cleanup receipts

The controller request adds one closed `authority_snapshot` object:

```text
root
lane
nonce
graph_sha256
manifest_sha256
manifest_byte_length
modules
```

`modules` is the exact sorted seven-record vector of relative path, SHA-256,
and byte length. The root must be a strict descendant of controller TMPDIR;
the lane and nonce must match its canonical basename.

The controller response adds an exact `authority_execution` receipt:

```text
mode = private_materialized_module_graph
root
lane
nonce
graph_sha256
manifest_sha256
manifest_byte_length
module_count = 7
modules
imported_entrypoints
```

The imported entrypoints are exactly v39, v44 copied-tree, and v44 semantic
protocol. Main validates the receipt against its lane-owned buffers and then
records a separate cleanup receipt with `root_absent_after_return: true`.
The combined public result exposes the controller execution receipts and the
two cleanup receipts without changing the canonical controller stdout.

Missing, extra, reordered, same-shaped, wrong-lane, wrong-nonce, wrong-path,
wrong-hash, wrong-length, symlink, nonregular, and post-write mutations fail
before module import.

## Gap-mutation fail-closed contract

A contract-only hook executes after a copied package's lane-A dependency
buffers have been stable-read but before any authority root is created. The
fixture replaces one live dependency source with a syntactically valid module
that would write a sentinel at evaluation time.

Main performs an additional source-identity revalidation before
materialization. It rejects the copied package with the canonical dependency
identity error; no controller or authority root starts and the sentinel is
absent. This revalidation supplies the requested fail-closed behavior.

Correctness does not depend on this timing check: if the live source changed
after revalidation, the controller would still import only the already
confirmed buffers written into its private root.

## Cancellation-aware semantic reporter

The v46 reporter retains v45's positional terminal-suffix rule and lifecycle
elision. It does not classify by diagnostic message alone and does not
remove a nonterminal, incomplete, reordered, extra, or internally
inconsistent suffix.

For outcome projection:

- a `test:pass` without skip/todo contributes to `pass`;
- skip and todo outcomes contribute to their own counts;
- a `test:fail` whose exact Node failure type is the empirically bound
  cancellation type contributes to `cancelled`;
- every other `test:fail` contributes to `fail`.

Cancelled `test:fail` events remain visible semantic records with their
failure type. Only the complete terminal eight-diagnostic runner suffix is
removed when all eight counts equal the observed outcomes.

The pre-start-aborted candidate was rejected after Node 24 reported it as a
failure rather than a cancellation. The final fixture contains a passing
runtime control, a 20 ms timed parent with an unresolved child, a skipped
control, and a todo control. A probe runs the fixture with both TAP and the
v46 reporter on these exact runtimes:

```text
20.0.0 20.10.0 20.20.2 21.0.0 21.7.3
22.0.0 22.23.2 23.0.0 23.11.1
24.0.0 24.14.1 25.0.0 25.9.0
```

For every row, requested, `--version` reported, and test-process reported
versions must agree. The probe binds the raw cancellation failure type,
runner summary, semantic records, source identities, commands, and root
cleanup. The contract requires semantic `tests`, `pass`, `fail`,
`cancelled`, `skipped`, and `todo` counts to equal TAP on every row.
All rows resolve to `5/1/0/2/1/1`. Node 20.0.0 through 23.11.1 emit
`cancelledByParent`; Node 24.0.0 through 25.9.0 additionally use
`testTimeoutFailure` for the timed parent. Because Node 20-23 may emit skipped
and todo controls as `test:fail`, reporter classification checks presence of
own `skip` and `todo` keys before cancellation failure type.

## Trap-free Proxy rejection

All v46 public plain-data checks use this order:

1. reject null and non-objects;
2. call `types.isProxy(value)` and reject when true;
3. only for a non-Proxy, check `Array.isArray` and prototype;
4. only then inspect own keys and property descriptors;
5. read field values only after the closed shape succeeds.

Separate Proxy fixtures install `getPrototypeOf`, `ownKeys`,
`getOwnPropertyDescriptor`, and `get` traps. Passing each Proxy to the public
replay options boundary must reject with exactly `replay options are invalid`
and leave all four counters at zero. Contract-only helpers that accept test
callbacks are not public replay inputs and are separately named.

## RED, GREEN, and portability evidence

Before v46 implementation exists, a three-test RED contract runs against the
sealed v45 behavior:

1. live package helper imports are observed in the v45 controller;
2. a cancellation-shaped event plus a correct cancelled suffix is not
   stripped by the v45 reporter;
3. a Proxy options object triggers v45's `getPrototypeOf` trap.

Expected RED is exactly three tests, zero pass, three intended failures, zero
skip/todo. The TAP and a content-bound RED receipt are preserved.

The final v46 contract covers the final seal, RED, exact graph closure,
private execution receipts, strict sequential materialization, gap mutation,
cancellation probe, suffix collisions, Proxy trap counters, request/response
mutations, public replay parity, caller TMPDIR invariance, source attacks,
copy-with-mtime portability, and aggregate binding.

The copied package runs every v46 top-level contract test. All 13 runtimes
continue to run the original v45 18/18 contract, and also run the v46
contract. Targeted and full counts are rebound after the final contract count
is fixed. The full repository may retain only the five known future-Skill
ENOENT failures; all other fail/skip/todo counts are zero.

## Aggregate boundary

The v46 aggregate is self-excluded. It binds:

- the 19-file v45 final seal;
- design and implementation plan;
- RED contract, TAP, and RED receipt;
- cancellation fixture, probe program, and 13-version prototype;
- controller, main helper, and reporter source identities;
- dependency graph records and graph identity;
- fresh lane A/B execution and cleanup receipts;
- gap-mutation and Proxy receipts;
- current, copied, runtime-matrix, targeted, full, generator, syntax, seal,
  artifact, TMPDIR, and residue verification.

No v46 authority uses future live mtime, and no next skill task starts before
quality review accepts v46.
