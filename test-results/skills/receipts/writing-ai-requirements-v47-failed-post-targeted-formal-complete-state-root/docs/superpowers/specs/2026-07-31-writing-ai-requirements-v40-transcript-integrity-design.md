# writing-ai-requirements v40 Transcript Integrity Successor Design

## Purpose

Append one deterministic controller-side successor to the immutable v39 safe
spawn proof. v40 preserves v39's sealed executable, arguments, environment,
timeout, output bound, copied archive roots, and exact RED counts while adding
a complete normalized transcript identity check for all three archived
replays.

This is not a Skill behavior change. It does not alter the scenario, Machine
Requirements schema, generator, policy, runtime, or evaluator evidence.

## Defect

The immutable v39 TAP validator verifies its expected subtest names and final
counts but does not bind the complete transcript. It ignores arbitrary
indented lines, accepts an extra summary line, accepts an extra plan line, and
does not require result numbers to be the exact unique sequence `1..N`.
Controller-generated fake transcripts can therefore retain the expected names
and trailer while adding or reordering structural content.

## Frozen predecessor

`test-results/skills/writing-ai-requirements-v40-v39-final-seal.json` was
created before this design. It binds every one of the eight v39 files by
canonical path, SHA-256, and byte length and links the unchanged v38 and v37
seals.

v40 is append-only. It may not modify any v31-v39 design, plan, contract,
helper, evidence, snapshot, archive, manifest, or aggregate.

## Genuine RED

Before any v40 helper or transcript snapshot exists, one v40 contract must use
only fake TAP results passed through the immutable v39 spawn seam. It must
prove that v39 accepts each of these four distinct transcripts:

1. an otherwise valid transcript with an extra indented line;
2. an otherwise valid transcript with an extra summary line;
3. an otherwise valid transcript with an extra plan line; and
4. an otherwise valid transcript with wrong or duplicate result numbers.

Each test expects rejection and fails because v39 accepts the transcript. The
captured RED must be exact 4 tests, 0 pass, 4 fail, 0 skipped, and 0 todo.

## Normalized transcript snapshots

Create three independent snapshots from genuine v39 safe-spawn output:

- v35 production RED: exact 8/5/3;
- v36 own-key RED: exact 10/1/9; and
- v37 fixed-error RED: exact 20/1/19.

Normalization may change only two classes of dynamic value:

1. every exact occurrence of that replay's freshly created copied-root
   absolute path becomes the literal `<COPIED_TEMP_ROOT>`; and
2. only the numeric value of a line whose complete shape is
   `duration_ms: NUMBER` or `# duration_ms NUMBER` becomes
   `<DURATION_MS>`.

Indentation, prefixes, keys, line endings, line count, order, result numbers,
plans, summaries, diagnostics, stack frames, and all other bytes remain
unchanged. A second duration line remains a second line; normalization replaces
its value and cannot remove, merge, or ignore it. If capture comparison reveals
another dynamic field, v40 must name and justify that exact field before adding
another narrow rule. Broad line deletion or ignored-line matching is forbidden.

Each snapshot is an independent regular file with a fixed path, SHA-256, and
byte length in the v40 helper.

## Transcript verification

The v40 helper composes the immutable v39 helper rather than replacing its
safe spawn policy.

For a selected archive, it must:

1. stable-read the corresponding fixed snapshot beneath the package root using
   containment checks and `O_NOFOLLOW`;
2. verify the snapshot's exact SHA-256 and byte length;
3. call the v39 archive replay with a wrapper around the real `spawnSync`;
4. normalize the returned stdout using only the copied-root path and the two
   anchored duration forms;
5. compare the normalized output to the verified snapshot in full,
   byte-for-byte, and confirm its fixed digest; and
6. return the spawn result so v39 still applies its error, signal, exit status,
   stderr, environment, timeout, max-buffer, and TAP checks.

The current v40 authority must run v35, v36, and v37 through this same path.
No archive may retain v39-only transcript authority.

## Rejection proof

The final v40 contract must show fail-closed rejection for every RED bypass and
for transcript prefix, suffix, indented content, extra plan, extra summary,
wrong numbering, duplicate numbering, and result-number reordering.

It must also prove that:

- adding another duration line is rejected after normalization;
- a changed snapshot byte fails its fixed hash or length before spawn;
- all three genuine archived transcripts match their independent snapshots;
- v39's five-key environment, 10-second timeout, 3-MiB buffer, and temporary
  root cleanup remain active; and
- v39, v38, and v37 final seals remain byte-identical.

## Evaluator decision

No v40 behavior evaluator is authorized or useful. Transcript identity,
normalization, stable file reads, child process controls, and replay output are
deterministic controller properties. A language-model response cannot prove
them. Required evaluator attempts are zero.
