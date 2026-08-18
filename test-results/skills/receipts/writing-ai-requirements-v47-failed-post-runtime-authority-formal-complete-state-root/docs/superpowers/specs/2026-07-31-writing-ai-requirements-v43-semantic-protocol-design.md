# Writing AI Requirements v43 Semantic Protocol Design

## Status and scope

This design is the approved append-only successor to v42. It changes only
the archived-RED replay authority for `writing-ai-requirements`. It does not
change the Skill, generated policy, package engine range, archived closures,
or any v31-v42 artifact. Task 5 and evaluator work remain out of scope.

The v43 precondition seal binds all 21 v42 files and revalidates the v41-v37
seal chain. v40-v42 remain historical evidence, but v43 no longer requires
their version-sensitive contracts to pass on early Node 20 patches.

## Problem

v42 made normalized TAP display bytes authoritative. Node changes that
presentation within a major line, so valid Node 20.0.0, 20.10.0, and 22.0.0
runs can be rejected even though the ordered test outcomes are unchanged.
The v42 controller also:

- rereads mutable `process.versions.node` when returning metadata;
- permits a normal injected `spawnImpl` to change returned runtime identity;
- reflects on options and function Proxies, which can execute traps;
- accepts malformed SemVer such as `20.0.0-..`.

Adding patch-specific snapshot families would encode a growing presentation
version table without strengthening the archived behavioral proof.

## Empirical gate

Before this design was written, the fixed reporter prototype ran all three
sealed archives under:

`20.0.0`, `20.10.0`, `20.20.2`, `21.0.0`, `21.7.3`, `22.0.0`, `22.23.2`,
`23.0.0`, `23.11.1`, `24.0.0`, `24.14.1`, `25.0.0`, and `25.9.0`.

Each version captured every archive twice under the default temporary root
and twice under `/private/tmp`. All 156 captures were byte-identical within
their archive:

| Archive | Outcomes | Protocol bytes | SHA-256 |
|---|---:|---:|---|
| v35 | 8 = 5 pass + 3 fail | 883 | `7242e2067d5274c9c547fa81ee77d3088c1317980508df4e12bca5aefcd9af22` |
| v36 | 10 = 1 pass + 9 fail | 1077 | `d749256e9c8d8ffbc210607efd20772bf5135e9ca8b60d24ddaf26b940ebf0da` |
| v37 | 20 = 1 pass + 19 fail | 2216 | `5762494d56e6126ada72434037d6506776583d449da95acd0c43b8553c6aa7ba` |

The prototype evidence fixes the exact commands, reported versions, capture
counts, reporter identity, snapshot identities, and cleanup result.

## Considered approaches

### Chosen: sealed semantic event protocol plus v39 structural replay

Use one stable JSONL snapshot per archive as the cross-version authority.
In the same copied closure, run the original TAP child and let v39 retain its
existing archive, import-closure, names, counts, exit, stderr, and cleanup
checks. This preserves both semantic portability and the existing structural
proof.

### Rejected: more Node version families

Patch families would fix only the observed patches, require fallback or a
continually growing version table, and keep presentation details authoritative.

### Rejected: broader TAP normalization

Deleting or rewriting more TAP lines would turn proof-only exceptions into
runtime policy. It would be difficult to show that an ignored display change
was not a behavioral change.

## Fixed semantic reporter

The helper contains the reporter source as an immutable string literal and
constructs one deterministic percent-encoded `data:text/javascript` URL. The
source and URL each have fixed byte lengths and SHA-256 identities. The child
receives the URL directly through `--test-reporter=<data-url>`; no reporter
file is opened, resolved, or loaded from outside the package.

The reporter consumes the complete ordered test event stream:

- `test:pass` and `test:fail` become one JSON line with keys in the fixed
  order `type`, `name`, `skip`, `todo`;
- `test:stdout` and `test:stderr` become one JSON line with keys in the fixed
  order `type`, `message`;
- all lines end in one LF;
- all other reporter events produce no bytes.

`name` and `message` are preserved exactly as strings. `skip` and `todo` are
explicit Booleans. Duration, location, stack, assertion diff, and Node
internal fields are intentionally absent because the prototype established
they are presentation or implementation details, not archived outcomes.
Test stdout and stderr events remain in the protocol, so adding, removing,
reordering, or changing test output changes the full snapshot bytes.

The controller compares the complete reporter stdout as UTF-8 bytes by
length, SHA-256, and byte equality. There is no normalization, ignored line,
version selector, snapshot fallback, prefix tolerance, or suffix tolerance.

## Runtime identity and attestation

At module initialization, before callers can provide options or callbacks,
v43 captures `process.versions.node` and `process.execPath` once. These module
constants are the trusted identity for every call. Later reads of mutable
process properties never influence selection or returned metadata.

Before options reflection or any injected callback, each replay uses the
module-imported real `spawnSync` to run:

```text
<captured execPath> --version
```

The attestation uses the same five-key environment (`PATH`, `LANG`, `LC_ALL`,
`TZ`, `PWD`), 10-second timeout, and 3 MiB buffer limit. It requires no spawn
error, no signal, exit status zero, empty stderr, and stdout exactly
`v<captured runtimeVersion>\n`.

The version parser implements strict SemVer:

- canonical major, minor, and patch numeric identifiers;
- nonempty dot-separated prerelease and build identifiers;
- no leading zero in numeric prerelease identifiers;
- major at least 20.

It rejects `20.0.0-..` and other empty-identifier forms. Returned
`runtime_version`, `attested_runtime_version`, and `runtime_exec_path` come
only from the module-captured and successfully attested identity.

v39 still constructs the TAP child call. The v43 wrapper requires the
executable received from v39 to equal the attested path. It also requires the
exact TAP arguments and the exact five-key child environment derived from the
attested path. Thus a global `process.execPath` drift before a later call is
detected rather than silently changing the child executable. A normal
`spawnImpl` may mutate process globals during a call, but both child runs and
all returned metadata remain fixed to the already captured values.

## Non-reflective options boundary

The public options surface remains an ordinary object with only enumerable
data properties `spawnImpl` and `snapshotRoot`.

Validation order is fixed:

1. use `node:util` `types.isProxy` before any reflection;
2. reject an options Proxy with one fixed, non-disclosing error;
3. safely validate ordinary-object shape;
4. capture descriptors without reading property values through accessors;
5. reject symbols, non-enumerable properties, accessors, and unknown keys
   with the same fixed error;
6. reject a Proxy-valued `spawnImpl` with a fixed error before calling it;
7. catch and replace reflection failures with the fixed error.

No error contains a hostile key, symbol description, getter result, or trap
message. Rejected getters and Proxy traps are never invoked.

## Replay composition

For each archive, v43 invokes v39 `replayVerifiedArchivedRed` with one
wrapper:

1. v39 validates the sealed manifest, exact regular-file tree, relative
   import closure, and all file hashes before copying it to a temporary root.
2. The wrapper validates v39's executable, TAP arguments, safe options, and
   five-key environment.
3. The wrapper calls the selected plain `spawnImpl` for the original TAP
   command and retains its result.
4. The wrapper calls the same `spawnImpl`, same executable, same cwd, same
   safe options, and same sealed copied closure with only the reporter
   argument changed to the fixed semantic data URL.
5. The protocol result independently rejects spawn error, signal, non-one
   status, stderr, non-string stdout, timeout, max-buffer errors, or any full
   snapshot mismatch.
6. The wrapper returns the original TAP result to v39. v39 then performs its
   existing exact TAP structure, ordered pass/fail names, counts, exit-one,
   signal, stderr, and cleanup checks.
7. The v43 controller requires that both lanes ran exactly once and returns
   the immutable attested identity plus both evidence summaries.

Both children inherit only `PATH`, `LANG`, `LC_ALL`, `TZ`, and `PWD`.
`NODE_OPTIONS` and every other host variable are absent. The v39 `finally`
cleanup remains authoritative and executes whether attestation, TAP,
protocol, injected spawn behavior, or comparison fails.

## Fail-closed contract

The contract must reject:

- extra, missing, duplicated, reordered, or renamed outcomes;
- pass/fail changes;
- skip/todo Boolean changes;
- any prefix, suffix, extra JSON line, whitespace byte, stdout event, or
  stderr event not present in the sealed protocol;
- tampered protocol snapshot bytes, lengths, or hashes;
- TAP-child or protocol-child spawn error, signal, wrong status, stderr,
  timeout, or max-buffer error;
- mutated executable, args, cwd, environment keys or values, timeout, or
  max-buffer options;
- options and function Proxies, accessors, symbols, non-enumerable keys,
  unknown keys, and reflection failures without disclosure;
- runtime attestation mismatch and malformed SemVer.

Every failure path verifies that the copied temporary root is absent.

## Supersession boundary

v43 supersedes only v40-v42's normalized TAP display bytes as the current
cross-version authority. It preserves:

- v39's sealed archive and import-closure validation;
- v39's exact TAP structure, ordered names, and counts;
- v39's child process controls and cleanup;
- all v40-v42 files as immutable historical evidence.

Proof-only TAP comparisons from v41/v42 do not enter the runtime protocol.
There is exactly one semantic snapshot per archive for all supported Node
versions and no version table or fallback.

## Verification and evidence

TDD begins with a v43 contract that fails because the helper, fixed snapshots,
and aggregate do not exist. Genuine RED separately records:

- v42 rejecting valid 20.0.0, 20.10.0, and 22.0.0 replays under the default
  root and `/private/tmp`;
- a plain injected function changing v42's returned runtime metadata after a
  real Node 24 child result;
- options and function Proxy trap execution or leakage in v42;
- acceptance of `20.0.0-..` by v42.

GREEN requires the full v43 contract to pass with zero fail, skip, or todo on
all 13 prototype versions. The aggregate binds each exact command, requested,
reported, and attested version, the same three protocol hashes, all v43 file
hashes and byte lengths, the v42 seal, generator check, targeted suite, and
full suite. The full suite may contain only the five already declared future
Skill `ENOENT` failures and no skips or todos. Evaluator fields remain
`required: false`, `attempts: 0`; `task5_started` remains false.
