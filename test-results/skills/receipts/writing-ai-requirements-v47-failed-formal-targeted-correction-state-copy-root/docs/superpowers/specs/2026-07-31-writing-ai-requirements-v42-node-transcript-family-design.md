# writing-ai-requirements v42 Node Transcript Family Successor Design

## Purpose

Append one runtime-version-aware successor to the immutable v41 portable
transcript proof. v42 preserves v41's narrow path, URL, duration, and Node
position normalization while binding each supported Node release to exactly one
complete sealed transcript family.

The package engine remains `node >=20`. This is not a Skill behavior change and
does not alter the scenario, Machine Requirements schema, generator, policy,
runtime, or evaluator evidence.

## Defect

v41 captured its three normalized snapshots on Node 24. Node 20.20.2 and
21.7.3 emit the same TAP structure except that their per-subtest YAML
diagnostic blocks omit the exact line `  type: 'test'`. v41 therefore rejects
correct archived replays under both the default temporary root and
`/private/tmp`, even though both Node majors satisfy the declared engine.

Deleting or ignoring that line during normalization would weaken full
transcript authority for every runtime. Allowing either snapshot to match would
also permit one runtime family to accept the other's structure. v42 instead
seals two mutually exclusive complete transcript families.

## Frozen predecessor

`test-results/skills/writing-ai-requirements-v42-v41-final-seal.json` was
created and verified before this design. It binds all eleven v41 files by
canonical path, SHA-256, and byte length and links the unchanged v40, v39, v38,
and v37 seals.

v42 is append-only. It may not modify any v31-v41 design, plan, contract,
helper, evidence, snapshot, archive, manifest, aggregate, package metadata, or
generated file.

## Genuine RED

Before a v42 helper or legacy snapshot exists, a v42 RED contract must run the
immutable v41 authority using the real Node 20.20.2 executable.

One test exercises all three archives under the default temporary root and one
test exercises all three under the real `/private/tmp` root. Both tests expect
the correct replays to succeed and fail because v41 compares them with the
Node-22-plus snapshots. The same contract must be repeated with the real Node
21.7.3 executable and produce the same failure class. The evidence must record
the exact executable, reported `process.versions.node`, command, counts, both
roots, and all archive ids; no version string may be simulated.

## Preserved narrow normalization

v42 calls v41's immutable normalizer directly. The only normalized values
remain:

1. exact logical and realpath physical copied-root filesystem paths, replaced
   longest-first with `<COPIED_ROOT_PATH>`;
2. exact `pathToFileURL(...).href` forms of those two roots, replaced
   longest-first with `<COPIED_ROOT_URL>`;
3. numeric values on the two complete anchored duration-line forms, replaced
   with `<DURATION_MS>`; and
4. only line and column digits of complete Node built-in source locations,
   replaced with `<LINE>:<COLUMN>`.

v42 adds no line deletion, ignored-line matcher, broad slash or backslash
rewrite, whitespace normalization, or alternative structural comparison.

## Sealed transcript families

The `legacy-node-20-21` family contains three new complete normalized snapshots,
one for each v35, v36, and v37 archive. Each snapshot must be captured twice
under the default root and twice under `/private/tmp` on both Node 20.20.2 and
21.7.3. All eight normalized captures per archive must be byte-identical before
its hash and byte length are fixed.

The `modern-node-22-plus` family reuses the three immutable v41 snapshots. v42
must prove, for every archive:

- the legacy snapshot contains zero exact `  type: 'test'` lines;
- the modern snapshot contains exactly one such line in each subtest's unique
  YAML block, immediately after its normalized `duration_ms` line;
- deleting exactly those lines from the modern bytes yields the legacy bytes;
  and
- no other byte, line, order, frame, diagnostic, count, or token differs.

This proof describes a difference between two sealed identities. It is not a
normalization rule.

## Runtime family selection

A pure function may parse and test a supplied Node version:

- major 20 or 21 selects `legacy-node-20-21`;
- major 22 or greater selects `modern-node-22-plus`; and
- major below 20 or an invalid version is rejected.

The real replay entrypoint must always call that function with the unmodified
`process.versions.node`. Its options may inject a child-process implementation
or snapshot root for deterministic security tests, but may not accept a version,
major, family, or snapshot-record override. Callers therefore cannot make a
Node 20 process select modern authority or a Node 22-plus process select legacy
authority.

For the selected archive and family, v42 loads exactly one fixed snapshot
record. It never tries the other family after a mismatch.

## Transcript verification

The v42 helper composes the immutable v39 safe-spawn replay and v41 normalizer.
For a selected archive it must:

1. derive the runtime family from the real `process.versions.node`;
2. choose exactly one fixed snapshot path, SHA-256, byte length, and occurrence
   record for that family and archive;
3. stable-read it beneath the selected root using containment, regular-file,
   parent-realpath, stable metadata, and `O_NOFOLLOW` checks;
4. call v39 with a wrapper around the real `spawnSync`;
5. normalize stdout only through the v41 normalizer;
6. compare all occurrence counts, byte length, SHA-256, and normalized bytes
   with the one selected snapshot; and
7. return the result so v39 still enforces the exact executable and arguments,
   five-key environment, 10-second timeout, 3-MiB output bound, status, signal,
   stderr, TAP counts, and temporary-root cleanup.

## Defensive proof

The final v42 contract must fail closed on:

- a snapshot from the wrong family, without falling back;
- changed snapshot bytes, digest identity, or length;
- an extra, missing, reordered, duplicated, or wrong-value
  `  type: 'test'` line;
- prefix, suffix, extra indentation, summary, plan, duration, or arbitrary
  lines;
- wrong, duplicate, or reordered result numbers; and
- changed, extra, missing, or reordered frames.

It must retain v41 acceptance for logical/physical path and URL spellings and
Node internal line/column changes.

## External runtime matrix

The completed v42 contract must run with the real executables for:

- Node 20.20.2;
- Node 21.7.3;
- Node 22.23.2;
- Node 23.11.1;
- Node 24.14.1; and
- Node 25.9.0.

Every run must report the exact requested version, select the expected family,
and pass with zero fail, skip, or todo. The v42 aggregate binds each command,
version, family, test count, and the three selected transcript identities.

The current targeted and full suites remain authoritative. Full-suite failures
are limited to the five planned future-Skill ENOENT cases.

## Evaluator decision

No v42 behavior evaluator is authorized. Runtime-version parsing, sealed
snapshot selection, transcript normalization, byte identity, stable reads, and
child-process controls are deterministic controller properties. Required
evaluator attempts are zero.
