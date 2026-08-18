# Writing AI Requirements v44 Sequential Isolated Lanes Design

## Status and scope

This design is the approved append-only successor to v43. It fixes two
formal-quality findings without changing v31 through v43:

1. v43 exposes a caller-executable `spawnImpl` seam and runs the TAP and
   semantic authorities inside one copied archive root. A caller can mutate
   that root after the TAP child exits and before the semantic child starts.
2. v43 records only outcome type, name, skip, and todo. Different failure
   reasons can therefore produce identical accepted protocol bytes.

v43 remains immutable historical evidence. v44 becomes current authority by
using two sequential, independently created v39 replays and a richer fixed
semantic protocol. The Skill response behavior is unchanged, so no behavior
evaluator or Task 5 execution is authorized.

## Immutable predecessor boundary

Before any v44 design or implementation work, v44 seals exactly the 18 files
whose paths contained `writing-ai-requirements-v43` before the new seal was
created. The seal also binds the existing predecessor identities:

- v42: 21 files
- v41: 11 files
- v40: 11 files
- v39: 8 files
- v38: 8 files
- v37: 62 files

The v44 helper stable-reads this seal, verifies every v43 path, length, and
digest, then delegates to the immutable v43 predecessor verifier for the
v42-through-v37 chain. No v31-through-v43 file may be edited.

## Authority model

v44 exposes no caller-executable seam. The public replay operation accepts
either no options or one ordinary data option:

```js
{ snapshotRoot: "/absolute/path" }
```

The options object must be a non-Proxy ordinary object with only enumerable
data properties. Symbols, accessors, inherited keys, non-enumerable keys,
unknown keys, arrays, primitives, and `spawnImpl` are rejected before any
property value is read. No caller-provided function is ever invoked.

The module captures `process.versions.node` and `process.execPath` at import
time, strictly parses the captured semantic version, and attests the captured
executable with the module-imported real `spawnSync`. Attestation happens
before replay options are processed. Every child also uses that captured,
attested executable. Later executable or version drift fails closed.

The current authority is:

1. create one invocation-private parent below the caller's current temporary
   root and route both v39 replays beneath it;
2. lane A: one complete v39 replay with its real TAP child;
3. confirmation that lane A's temporary root no longer exists;
4. lane B: a second complete v39 replay, created only after step 3;
5. lane B semantic child, copied-tree verification, and additional real TAP
   structural confirmation;
6. confirmation that lane B's distinct temporary root no longer exists;
7. removal and absence confirmation for the invocation-private parent before
   the public call returns.

It is not one shared closure and does not compare two children inside one
authority root. Calls in one module instance are queued while their
invocation-private temporary environment is active, so concurrent calls
cannot exchange parents.

```mermaid
sequenceDiagram
    participant V44 as "v44 authority"
    participant V39A as "v39 replay A"
    participant TAPA as "real TAP child A"
    participant V39B as "v39 replay B"
    participant SEM as "semantic child B"
    participant TAPB as "additional real TAP child B"

    V44->>V44: create invocation-private parent
    V44->>V39A: validate archive and copy fresh root A
    V39A->>TAPA: fixed real TAP invocation
    TAPA-->>V39A: actual TAP result
    V39A-->>V44: validated TAP metadata
    V39A->>V39A: finally remove root A
    V44->>V44: prove root A absent
    V44->>V39B: validate archive again and copy fresh root B
    V39B->>V44: invoke internal fixed wrapper
    V44->>V44: verify tree B before semantic child
    V44->>SEM: fixed semantic invocation
    SEM-->>V44: exact JSONL
    V44->>V44: verify protocol and tree B
    V44->>TAPB: fixed real TAP invocation
    TAPB-->>V44: actual TAP result
    V44->>V44: verify tree B after TAP
    V44-->>V39B: return actual TAP result
    V39B-->>V44: validate actual TAP structure
    V39B->>V39B: finally remove root B
    V44->>V44: prove root B absent and A != B
    V44->>V44: remove invocation parent and prove absence
```

The lane B TAP child is an additional structural confirmation required so
that the second v39 replay can complete its own exact TAP validation. It is
not lane A's TAP authority and is never synthetic.

## v39 integration

v44 intentionally reuses v39's immutable archive validation, in-memory
buffers, fresh-root copy, exact TAP name/count/exit/signal/stderr checks, and
`finally` cleanup.

Lane A calls `replayVerifiedArchivedRed(packageRoot, archiveId)` without a
custom spawn implementation. v39 therefore uses its own imported real
`spawnSync`.

Lane B calls v39 with a module-private wrapper. This wrapper is not reachable
from the public v44 options. v39 invokes it only after v39 has independently
revalidated the archive, loaded trusted buffers, created a second fresh root,
and copied the archive. The wrapper:

1. validates v39's executable, arguments, six-key spawn options, five-key
   child environment, 10-second timeout, and 3 MiB buffer limit;
2. validates the copied tree against the sealed manifest;
3. invokes the semantic child with the module-imported real `spawnSync`;
4. validates the full protocol bytes and validates the tree again;
5. invokes the real TAP child with v39's original arguments and options;
6. validates the tree a third time;
7. returns the actual TAP child result to v39.

Any lane error escapes through v39's `finally` cleanup and then through
v44's invocation-parent `finally` cleanup. The public result records the
invocation parent, both distinct child roots, the fact that A was absent
before B was observed, and that all three roots were absent before return.

### Fixed lane-failure contract entry

The main replay API remains unchanged: its only optional public data key is
`snapshotRoot`, and it accepts no caller function or failure selector. A
separate export named
`exerciseV44FixedLaneFailureForContract(packageRoot, archiveId, failurePoint)`
exists only for deterministic contract coverage. `failurePoint` is one
primitive string from this fixed enumeration:

- `lane_a_tap`
- `lane_b_semantic`
- `lane_b_tap`

Every other value is rejected before an invocation parent is created. The
entry accepts no options object, executable, arguments, environment values,
or callback.

For the selected point, a module-private wrapper first runs the corresponding
real child with the production executable, arguments, environment, timeout,
and maximum buffer. It then converts that real returned result into one
fixed invalid result at the boundary where the ordinary lane validation
already consumes it. Lane A therefore fails inside v39 TAP validation; lane
B semantic fails inside `assertSemanticChild`; lane B TAP fails inside
`safeChildResult`. No failure is raised after a lane has otherwise completed.
All three paths use the ordinary v39 and invocation-parent `finally` blocks.

The contract entry creates a module-private trace, never accepts one from the
caller, and returns a cleanup receipt only after the invocation-parent
`finally` has completed. The receipt contains the fixed failure point and
error message, the invocation-parent path, every v39 `cwd` observed before
the selected failure, absence results for all those paths, and the exact
`TMPDIR` value before and after the call. The receipt must prove:

- the selected real child returned before its fixed conversion;
- every created v39 root is absent;
- the invocation parent is absent;
- `TMPDIR` was restored;
- no receipt is observable before cleanup finishes.

For each failure point, the contract queues an ordinary public replay behind
the failing call. That replay must succeed, proving the module queue is
released by the same production cleanup path.

## Manifest-driven copied-tree verifier

v44 exports a copied-tree verifier so mutation contracts exercise the same
production verifier used by lane B. Its inputs are `packageRoot`,
`archiveId`, and an absolute copied root. It obtains authority only from the
fixed v39 archive descriptor.

For every call, the verifier:

- stable-reads the manifest from `packageRoot` using its fixed path, digest,
  and byte length;
- validates the manifest's exact file-record shape and sorted unique paths;
- derives the complete expected directory set from those file paths;
- verifies the copied root is an ordinary directory outside `packageRoot`;
- recursively enumerates the exact file and directory sets;
- rejects symlinks and every non-regular filesystem entry;
- checks containment and real parents for every file;
- opens each file with `O_NOFOLLOW`;
- compares pre-open, descriptor, post-read, and final-path metadata;
- verifies exact byte length and SHA-256 digest from the manifest.

The verifier runs immediately when v39 exposes lane B's copied root, after
the semantic child, and after the additional TAP child. Comment append,
same-length byte replacement, extra file, deletion, symlink, file/directory
swap, and concurrent modification all fail closed. A change by another
process between checkpoints is therefore detected even though the public API
has no callback.

## Fixed semantic reporter

The reporter is one fixed JavaScript source string encoded as one data URL.
The source string, data URL, SHA-256 identities, and byte lengths are
constants. It imports no file and reads no environment state.

### Outcome records

Every `test:pass` and `test:fail` record has exactly these keys in this order:

```json
{"type":"test:pass","name":"example","skip":false,"todo":false,"failure_type":null,"error_code":null,"error_name":null}
```

Pass records require all three failure fields to be `null`. Fail records
derive `failure_type`, `error_code`, and `error_name` only from the stable
event fields established by the pre-GREEN 13-version probe. The probe is a
hard gate: all 13 versions must expose one identical mapping for the three
archived RED closures. If they do not, GREEN stops and reports the observed
data; v44 does not introduce a version table, fallback, normalization, or
silent omission.

The expected archived failure identity is
`testCodeFailure` / `ERR_ASSERTION` / `AssertionError`, subject to that probe
gate. The reporter must produce different bytes for
`cancelledByParent`, `TypeError` without `ERR_ASSERTION`, and other failure
causes.

### Output, diagnostics, and unknown events

`test:stdout` and `test:stderr` emit exact canonical records containing the
unmodified string message.

The pre-GREEN probe records the event-type union and order for every archive
on every supported version. v44 hard-codes the stable lifecycle and
presentation allowlist observed by that probe. Those allowlisted events are
ignored only because they carry no authority data.

`test:diagnostic` is ignored only when its complete message matches one of
the strictly anchored Node runner summary or duration forms:

- `tests N`
- `suites N`
- `pass N`
- `fail N`
- `cancelled N`
- `skipped N`
- `todo N`
- `duration_ms N` or `duration_ms N.N`

Every other diagnostic emits a canonical `test:diagnostic` record. Every
unknown event type emits a canonical `test:unsupported` record containing
the event type. These records make the sealed snapshot comparison fail.
Nothing outside the explicit allowlist is silently dropped.

All records are produced with `JSON.stringify`. Control characters,
newlines, Unicode, and directionality characters remain valid escaped JSONL
and cannot inject extra records.

## Semantic snapshots and parser

v44 creates one new complete semantic snapshot for each archive. Before
GREEN, the probe captures each archive:

- on all 13 supported Node versions;
- under the default temporary root and `/private/tmp`;
- twice per root.

That is 52 captures per archive and 156 captures total. Every capture for one
archive must be byte-identical. The prototype contains all 156 capture
records, not only aggregate claims. Each record contains:

- the exact command and root kind;
- requested, reported, captured, and executable-attested Node versions;
- archive ID, global capture number, archive capture number, and repeat;
- the actual temporary root and its post-replay absence result;
- full protocol bytes encoded as base64, byte length, and SHA-256;
- the event-type sequence in the inspection reporter's original order;
- every `test:fail` event's original sequence index and name;
- the exact present source paths and raw values for
  `data.details.error.failureType`, `data.details.error.code/name`, and
  `data.details.error.cause.code/name`.

The inspection reporter never sorts events. It records the actual source
path that supplied each value, so `error.code/name` and
`error.cause.code/name` remain distinguishable. The contract requires 156
unique identities, exact fields and source paths, sequential capture
numbers, two repeats for every version/root/archive combination, absent
roots, and 52 decoded byte sequences per archive equal to the sealed
snapshot in full.

The production parser validates canonical UTF-8 JSONL, exact line order,
exact key order, canonical serialization, exact pass/fail names, exact
failure triples, Boolean skip/todo, and zero stdout, stderr, user diagnostic,
and unsupported records. Snapshot authority is full length, digest, and byte
equality. There is one snapshot per archive with no runtime selector,
fallback, line normalization, or ignored protocol field.

## Genuine RED evidence

RED is captured before any v44 helper, contract, snapshot, or aggregate
exists.

The shared-closure RED runs the immutable v43 current authority on Node
20.0.0, 24.14.1, and 25.9.0 with a caller `spawnImpl` that:

1. runs the real TAP child;
2. appends a comment to the copied entrypoint after TAP exits;
3. allows the v43 semantic child to run on the changed tree.

All three versions must show v43 accepting the replay. The evidence binds
the exact command, reported version, accepted result, mutation identity, and
captured output hash.

The failure-semantics RED feeds v43's fixed reporter two real or faithfully
captured Node test events with the same test name: one
`testCodeFailure`/assertion and one `cancelledByParent` plus diagnostic. It
proves that v43 emits identical outcome bytes and that the v43 four-field
protocol cannot distinguish the reason. The exact event captures, reporter
bytes, counts, and hashes are sealed.

## Adversarial contracts

The v44 contract includes:

- the complete v43 seal and v42-through-v37 predecessor chain;
- genuine RED identities and absence of all GREEN artifacts at RED time;
- reporter source/data-URL identity and synthetic event safety;
- exactly 156 unique capture identities, unsorted original event sequences,
  raw failure-field paths/values, and 52 full byte-equal captures per archive;
- the stable 13-version event allowlist and failure-field mapping;
- strict semantic protocol parsing and snapshot stable reads;
- no `spawnImpl`, Proxy, accessor, symbol, non-enumerable, inherited, or
  unknown public options;
- exact captured-runtime attestation and drift rejection;
- separate lane roots, sequential creation, lane A absence before lane B,
  distinct identities, and final cleanup;
- fixed data-only lane A TAP, lane B semantic, and lane B TAP failure
  enumeration, with real child return conversion inside existing validators,
  cleanup receipts, `TMPDIR` restoration, and subsequent queued success;
- fixed executable, arguments, environment, timeout, and maximum buffer for
  all three real children;
- protocol rejection for wrong, missing, extra, or reordered failure fields;
- rejection of `cancelledByParent`, TypeError, user diagnostics, unknown
  events, stdout/stderr, existing outcome/name/order/prefix/suffix/whitespace
  mutations, and snapshot tampering;
- copied-tree rejection for comment append, same-length replacement, extra
  file, deletion, symlink, and file/directory swap, with cleanup after every
  failed child path.

## Evidence and verification

The final aggregate binds every v44 design, plan, seal, RED file, probe,
snapshot, helper, contract, and aggregate predecessor. It records:

- all 13 requested, reported, and attested runtime versions;
- all 156 capture identities and their raw ordered event evidence;
- the same three v44 protocol identities for every runtime;
- current v44 contract counts with zero fail/skip/todo;
- generator check;
- the successor targeted suite;
- the repository full suite with only the five known future-Skill ENOENT
  failures and zero unexpected failures, skips, or todos;
- evaluator `required: false`, attempts `0`, artifacts `0`;
- `task5_started: false`.

Formal spec and quality review remain external gates. Implementation stops
after evidence is reported and waits for the same review path.

## Second formal-review evidence closure

The complete-capture contract treats `event_sequence` as ordered event
identity records with exact `type` and nullable `name` fields. It computes
every `test:fail` index directly from that sequence and requires the
resulting index list to equal `observed_failures` in length, order, and
membership. Each observed failure must use the name stored at the same event
index and must contain exactly these five ordered raw fields and values:

```text
data.details.error.failureType = testCodeFailure
data.details.error.code = ERR_TEST_FAILURE
data.details.error.name = Error
data.details.error.cause.code = ERR_ASSERTION
data.details.error.cause.name = AssertionError
```

One pure contract validator enforces this projection for all 156 captures.
Mutation meta-cases delete an observed failure, change its index or name,
delete each raw field independently, change every source path and value, and
reorder fields. Every mutation must be rejected.

The probe fixes and records the runtime temporary-root policy. A default
capture runs through `env -u TMPDIR`, observes `/tmp`, and creates a strict
descendant of `/tmp`. A private capture runs through
`env TMPDIR=/private/tmp`, observes `/private/tmp`, and creates a strict
descendant there. All 156 roots are absolute, unique, and absent both in the
capture receipt and in a fresh filesystem check.

The final aggregate is refreshed only by
`writing-ai-requirements-v44-aggregate-refresh.mjs`. That program invokes the
current v44 fixed-enum authority for all three failure points, validates each
lane root as a strict descendant of its invocation parent with
`path.relative`, checks parent and lane absence, verifies `TMPDIR`
restoration, and runs a subsequent ordinary replay. It then recomputes every
non-self artifact length and digest. `recorded_at` is valid ISO time and is
strictly later than every bound artifact mtime. The contract independently
repeats the containment, absence, restoration, queued-success, artifact, and
timestamp assertions.
