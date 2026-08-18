# Writing AI Requirements v45 Controller Isolation Design

## Status and immutable boundary

v45 is an append-only successor to v44. It does not modify any v35 through
v44 file. Before any v45 design or implementation file was created,
`test-results/skills/writing-ai-requirements-v45-v44-final-seal.json`
content-sealed all 25 v44 authority and evidence files, including the v44
aggregate. The sealed aggregate identity is:

```text
sha256:acfef2c9d4f9ece9d4a7850a8425bb3fcd4bf762cfd8083952417e612045106d
24951 bytes
```

The seal and all v45 runtime authority use content SHA-256 plus byte length.
Live workspace mtime is never content authority.

## Problem statement

The v44 implementation established sequential isolated lanes and exact
failure semantics, but its main process temporarily changed
`process.env.TMPDIR`, serialized calls with a module-global queue, executed
the v39 controller logic in the caller process, filtered runner diagnostics
by message text, and compared aggregate chronology with future live file
mtimes. These choices create four unacceptable properties:

1. unrelated temporary work can enter a v44 invocation parent and be deleted;
2. mutable caller-global environment and executable identity affect replay;
3. user diagnostics colliding with runner summary text can be hidden;
4. identical copied content can fail after mtime-only changes.

v45 moves all TMPDIR-dependent v39 work into dedicated controller processes,
uses a positional diagnostic rule proven across all supported Node versions,
and makes content the only filesystem authority.

## Considered architectures

### Selected: stable-buffer controller executed with `--eval`

The main process stable-reads one controller source file into a verified
Buffer and launches two independent Node processes from the captured
executable. Each process receives one strict request on stdin and emits one
canonical JSON response. The source path is never reopened for execution.
This directly closes caller environment, executable-drift, and source-path
replacement risks.

### Rejected: execute the controller source path

Stable-reading a file and then passing its path to Node leaves a read/execute
TOCTOU window. Rechecking the path does not prove Node executed the verified
bytes, so this option is rejected.

### Rejected: worker thread or in-process controller

Workers and in-process calls do not provide the required process-global
environment boundary. They also retain ambiguous authority over
`process.execPath` and v39's `os.tmpdir()` use. This option is rejected.

## Files and responsibility boundaries

- `tests/helpers/writing-ai-requirements-v45-semantic-reporter.mjs` contains
  only the Node test reporter and terminal-summary classification.
- `tests/helpers/writing-ai-requirements-v45-lane-controller.mjs` is the
  self-contained stdin/controller/stdout program. One verified source Buffer
  is executed separately for lane A and lane B.
- `tests/helpers/writing-ai-requirements-v45-controller-isolation.mjs`
  stable-loads controller/reporter/snapshot bytes, creates invocation
  parents, starts controllers, validates receipts, and exposes the public and
  contract-only APIs.
- `tests/contracts/writing-ai-requirements-v45-controller-isolation.test.mjs`
  contains 18 behavioral and evidence tests.
- `test-results/skills/prototypes/writing-ai-requirements-v45-diagnostic-probe.mjs`
  collects raw event order and metadata on all 13 exact Node versions.
- Three v45 semantic snapshots contain the complete archive protocols.
- The v45 RED, probe prototype, and aggregate bind all empirical evidence.

The controller imports immutable v39 replay authority and v44 copied-tree
verification from the package root in its sealed request. The v45 main helper
revalidates the complete v44 seal before any controller starts.

## Stable controller-source execution

For each v45 invocation, the main helper resolves the physical package root,
constructs the fixed relative controller path, and requires strict
containment. It opens the final file with `O_NOFOLLOW`, requires a regular
file, and reads through that descriptor. Before and after the read it
requires the same device, inode, and size. It does not use mtime. The Buffer
must equal the fixed controller SHA-256 and byte length record.

The Buffer is decoded with fatal UTF-8, re-encoded to identical bytes, and
passed directly as the `--eval` source:

```text
CAPTURED_EXEC_PATH --input-type=module --eval <verified controller text>
```

The runtime never executes the controller by path. A same-length change,
path replacement, symlink, non-regular file, invalid UTF-8, hash drift, or
length drift fails before invocation-parent creation.

The semantic reporter is independently stable-read with the same
content-only rules. Its verified source is converted to a data URL and sent
as sealed request data to lane B.

## Controller request protocol

Controller stdin is at most 64 KiB and must contain exactly one canonical
JSON object followed by one LF. The controller reads through a fixed
`MAX_REQUEST_BYTES + 1` buffer until strict EOF. CR, NUL, missing LF, extra
LF, trailing bytes, noncanonical serialization, duplicate material after
the record, wrong key order, unknown fields, and wrong nested shapes are
rejected.

The exact top-level request key order is:

```text
protocol
lane
package_root
archive_id
expected_exec_path
reporter
snapshot
failure_point
```

Fixed values and shapes are:

```json
{
  "protocol": "ai-sdlc-v45-controller-request-v1",
  "lane": "lane_a | lane_b",
  "package_root": "absolute physical package root",
  "archive_id": "one immutable v39 archive id",
  "expected_exec_path": "main module-captured executable",
  "reporter": null,
  "snapshot": null,
  "failure_point": null
}
```

For lane B, `reporter` has exact keys
`data_url`, `source_sha256`, `source_byte_length`, `data_url_sha256`,
`data_url_byte_length`. `snapshot` has exact keys
`sha256`, `byte_length`, `protocol_base64`. Lane A requires both values to be
null. Public calls require `failure_point: null`. The separate closed
contract entry permits only `lane_a_tap`, `lane_b_semantic`, or `lane_b_tap`
and routes the value only to the matching controller.

The controller captures `process.execPath` and `process.versions.node` before
processing the request and requires the captured executable to equal
`expected_exec_path`.

## Controller response protocol

Controller stdout is at most 128 KiB and contains exactly one canonical JSON
object plus one LF. No other stdout is permitted; stderr must be empty;
status must be zero; signal must be null. The exact response key order is:

```text
protocol
lane
archive_id
outcome
runtime_version
runtime_exec_path
temporary_root
root_absent_after_return
real_child_returned
child_calls
sequence
tap
semantic_protocol
tree_verifications
error_message
```

`protocol` is `ai-sdlc-v45-controller-response-v1`. `outcome` is `success`
or `fixed_failure`. `child_calls` has exact keys `tap`, `semantic`,
`extra_tap`. Nonapplicable `tap`, `semantic_protocol`, or `error_message`
values are explicit nulls. Fixed-failure responses are emitted only after
immutable v39's `finally` removed its root and the controller verified
absence.

Each contract-only failure has one exact observed state:

| failure point | exact error marker | child calls | terminal sequence | tree phases | semantic protocol |
| --- | --- | --- | --- | --- | --- |
| `lane_a_tap` | `AI_SDLC_V45_FIXED_LANE_A_TAP` | `tap:1, semantic:0, extra_tap:0` | `lane_a_controller_started`, `lane_a_tap_returned`, `lane_a_root_absent` | none | null |
| `lane_b_semantic` | `AI_SDLC_V45_FIXED_LANE_B_SEMANTIC` | `tap:0, semantic:1, extra_tap:0` | `lane_b_controller_started`, `tree_before_semantic`, `semantic_returned`, `lane_b_root_absent` | `before_semantic_child` | null |
| `lane_b_tap` | `AI_SDLC_V45_FIXED_LANE_B_TAP` | `tap:0, semantic:1, extra_tap:1` | `lane_b_controller_started`, `tree_before_semantic`, `semantic_returned`, `tree_after_semantic`, `extra_tap_returned`, `tree_after_extra_tap`, `lane_b_root_absent` | `before_semantic_child`, `after_semantic_child`, `after_extra_tap_child` | present and exact |

The marker also has one exact full error message per failure point. The main
helper validates that message, lane, calls, sequence, tree receipts, semantic
presence, actual executable receipts, and root absence against the selected
enum. Same-shaped receipts from another enum are invalid.

The main helper reparses and canonically reserializes the response, validates
every exact field and sequence, requires the root to be a strict descendant
of its own invocation parent with `path.relative`, and performs a fresh
absence check.

## Parent and child environment

The main process never assigns, deletes, or restores
`process.env.TMPDIR`. v45 has no invocation queue and no module-global
mutable coordination.

Each controller spawn receives exactly these environment keys in order:

```text
PATH
LANG
LC_ALL
TZ
PWD
TMPDIR
```

Values are fixed to the captured executable directory, `C`, `C`, `UTC`, the
physical package root, and the current invocation parent. No `NODE_OPTIONS`
or caller environment data is inherited.

Inside the controller, immutable v39 builds its existing nested-child
environment with exactly:

```text
PATH
LANG
LC_ALL
TZ
PWD
```

Lane A always supplies a module-private v39 `spawnImpl` wrapper. It validates
the executable and fixed invocation, then actually invokes the
controller-captured executable path. It never delegates execution authority
to the executable argument. Lane B follows the same rule for the semantic
and extra TAP children.

## A/B sequencing and cleanup

The main sequence is fixed:

1. revalidate v44 seal, controller, reporter, runtime, options, and snapshot;
2. create one invocation parent with `mkdtemp(os.tmpdir())`;
3. start lane A controller with `TMPDIR` set only in controller env;
4. require lane A controller return and lane A root absence;
5. start lane B controller;
6. require semantic child return, extra TAP return, three copied-tree
   verifications, lane B controller return, and lane B root absence;
7. return the combined result only after removing the invocation parent;
8. in every failure path, remove only that invocation's parent in `finally`.

Lane B cannot start before the main process has validated lane A's returned
receipt and live root absence. A controller never deletes the invocation
parent. The main process never deletes a path it did not create.

For contract-only failures, every call counter starts at zero and increments
only after the corresponding real child process has returned. Before
injecting the selected marker, the controller validates the real TAP or
semantic result against its ordinary success envelope, including the sealed
semantic snapshot where applicable. The catch path accepts only the exact
selected marker plus the exact observed lane, call counts, sequence, tree
phases, and semantic-presence state from the table above. It waits for v39
cleanup, appends only the matching root-absence state, and emits the
fixed-failure receipt.

Any earlier TAP, semantic, snapshot, copied-tree, controller, or protocol
error is not reclassified. It exits nonzero and emits no accepted stdout.
In particular, selecting `lane_b_tap` while supplying a coherent reporter
and a mismatching sealed semantic snapshot fails before the selected TAP
marker, so it cannot produce a fixed-failure receipt. The main `finally`
still removes only its invocation parent.

## Concurrency and caller-global invariants

Multiple v45 calls have independent invocation parents and no shared queue.
The contract creates all public replay promises before it creates any
foreign temporary work, then an independent Node worker observes a live
`ai-sdlc-v45-invocation-*` parent before creating the foreign root and
sentinel. This proves the unrelated work overlaps an active invocation,
rather than merely occurring before or after it. All returned parent, lane
A, and lane B identities must be distinct.

While calls are pending, unrelated `mkdtemp(os.tmpdir())` work must remain a
strict descendant of the caller's original normal temp root. A sentinel
written there must still exist with identical bytes after every v45 call
finishes. The contract captures the parent's TMPDIR property/value before
the calls and requires it to remain unchanged throughout all observable
yield points and afterward.

A temporary mutation of live parent `process.execPath` after v45 module load
cannot affect controller or nested child execution. Both layers use their
own module-captured executable and attest it.

## Diagnostic collision rule

Message text alone never determines whether a diagnostic is hidden. The
v45 reporter buffers raw events in arrival order. For presentation only, it
elides the fixed Node lifecycle set `test:enqueue`, `test:dequeue`,
`test:start`, `test:plan`, `test:complete`, and `test:summary`; no other
event type is elided. It then examines only the final eight presentation
events at presentation EOF. It removes them only when all eight are
`test:diagnostic`, in this exact order:

```text
tests <integer>
suites <integer>
pass <integer>
fail <integer>
cancelled <integer>
skipped <integer>
todo <integer>
duration_ms <nonnegative decimal>
```

The suffix must be complete, contiguous in the presentation stream, exactly
eight events, terminal at presentation EOF, and internally consistent:
suites is zero and the summary counts agree with the observed outcome
events. No earlier diagnostic is removed. Lifecycle elision is not a
message-text rule and cannot consume user diagnostics.

The 13-version probe records raw event indices, event types, diagnostic
messages, and all diagnostic data keys/primitive metadata for all three
archives. The evidence binds the exact per-version raw trailing-event
vector. Versions through `22.0.0` end the raw stream at the eighth
diagnostic; `22.23.2` and every later tested version append exactly one
`test:summary` lifecycle event. No major-version range is used as an
authority. After the fixed lifecycle elision, the complete suffix is
terminal and stable on:

```text
20.0.0 20.10.0 20.20.2 21.0.0 21.7.3
22.0.0 22.23.2 23.0.0 23.11.1
24.0.0 24.14.1 25.0.0 25.9.0
```

The exact vector is:

```text
20.0.0   []
20.10.0  []
20.20.2  []
21.0.0   []
21.7.3   []
22.0.0   []
22.23.2  [test:summary]
23.0.0   [test:summary]
23.11.1  [test:summary]
24.0.0   [test:summary]
24.14.1  [test:summary]
25.0.0   [test:summary]
25.9.0   [test:summary]
```

A collision fixture emits user diagnostics `tests 999` and
`duration_ms 1`. The probe shows both occur before the real terminal
suffix and the semantic reporter preserves both. The sealed-archive
integration runs 18 suffix mutation classes through a coherent,
self-consistent mutated reporter and the real immutable v35 semantic child:
eight missing-element cases, seven adjacent reorderings, one extra terminal
diagnostic, one nonterminal unknown event, and one identical eight-message
user collision immediately before the true suffix. Every mutated archive
mismatches the sealed snapshot, so the controller exits nonzero with empty
stdout. The reporter unit contract separately proves that the preceding
identical user sequence remains visible and that unknown events, stdout, and
stderr remain visible canonical records.

## Semantic snapshots and protocol

The probe runs the new reporter for every archive on all 13 exact versions
and binds raw event evidence before GREEN. One new complete v45 semantic
snapshot is stored per archive. All 13 captures for an archive must be
byte-identical. The v45 semantic parser preserves v44's exact outcome,
failure, output, unknown-event, canonical-JSONL, order, name, and snapshot
identity checks.

No runtime selector, fallback, diagnostic text allowlist, or line
normalization is permitted.

## mtime portability

v45 seals, stable loaders, snapshot records, aggregate records, and
contracts use SHA-256 plus byte length as content authority. They do not
compare a recorded timestamp with future live workspace mtime. Stable reads
use descriptor identity, size, and content digest, not mtime.

The portability test copies the complete package to a new temporary root,
changes mtimes of the copied regular files without changing bytes, and runs
the copied v45 contract. An environment marker prevents recursive copying
but does not skip the portability test; the copied run still reports exactly
18 pass, zero fail, zero skip, and zero todo.

## RED and adversarial evidence

Before GREEN, v45 preserves real v44 failures for:

- unrelated temporary work entering and being removed with a v44 invocation;
- v44 hiding user diagnostics that equal runner-summary text;
- live executable drift affecting in-process v39 execution;
- an identical copied v44 tree failing after mtime-only changes.

The final v45 contract additionally rejects controller request/response
missing, extra, reordered, duplicate, oversized, noncanonical, CR/NUL, and
trailing-byte mutations; controller source replacement and symlink attacks;
wrong executable or environment; lane escape; premature lane B; incomplete
child sequences; fixed-failure misuse; snapshot drift; diagnostic suffix
mutations; and cleanup residue.

Success responses have a lane-specific mutation boundary independent of the
fixed-failure matrix. Real lane A and lane B receipts independently reject
wrong controller and TAP executable paths. Lane A requires
`semantic_protocol: null`. Lane B independently rejects a missing, null,
array, extra-key, reordered, missing-field, or wrong-type semantic receipt,
as well as wrong snapshot SHA-256, byte length, semantic executable, and a
coherent but archive-inaccurate pass/fail outcome projection. Every case is
passed through the same response inspector invoked by main orchestration.

## Final evidence boundary

The v45 aggregate binds the 25-file v44 seal, design, plan, RED, 13-version
probe, reporter/controller/main sources, three semantic snapshots, contract,
and final repository verification. A bound aggregate-refresh program
dynamically exercises all three fixed-failure enums. For each enum it stores
the exact controller response and error marker, root-absence receipts, actual
executable receipts, unchanged caller-TMPDIR descriptor, and a success replay
queued from that failure promise. It then recollects every v45 file by
content hash and byte length. The aggregate remains self-excluded and
contains no live-mtime authority. Required final results are:

- current v45 contract: 18/18;
- every exact Node version: 18/18, zero skip/todo;
- successor targeted suite: prior count plus 18, zero fail/skip/todo;
- full repository suite: only the five known future-Skill ENOENT failures;
- generator, syntax, artifact/seal, copied-root portability, and residue
  checks pass;
- evaluator not required, zero evaluator attempts or artifacts, and no next
  skill task starts.
