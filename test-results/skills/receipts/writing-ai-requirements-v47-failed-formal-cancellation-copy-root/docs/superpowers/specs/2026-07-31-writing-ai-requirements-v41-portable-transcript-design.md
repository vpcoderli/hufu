# writing-ai-requirements v41 Portable Transcript Successor Design

## Purpose

Append one portable controller-side successor to the immutable v40 transcript
proof. v41 keeps complete byte-for-byte transcript identity while making the
identity independent of legal temporary-root aliases and supported Node.js
internal source positions.

This is not a Skill behavior change. It does not alter the scenario, Machine
Requirements schema, generator, policy, runtime, or evaluator evidence.

## Defect

v40 replaces only the logical copied-root spelling supplied by `mkdtempSync`.
On macOS, a legal `/var/...` root can have a `/private/var/...` physical
spelling in Node stack frames. The fixed v40 snapshots therefore retain
`/private<COPIED_TEMP_ROOT>`. Changing `TMPDIR` to the equally legal
`/private/tmp` makes a correct replay differ from that host-specific artifact.

v40 also binds exact `node:internal/...:line:column` positions. The package
supports `node >=20`; those positions are implementation details that may
change between supported Node releases even when the frame name, order,
count, and behavior are identical.

## Frozen predecessor

`test-results/skills/writing-ai-requirements-v41-v40-final-seal.json` was
created and verified before this design. It binds every one of the eleven v40
files by canonical path, SHA-256, and byte length and links the unchanged v39,
v38, and v37 seals.

v41 is append-only. It may not modify any v31-v40 design, plan, contract,
helper, evidence, snapshot, archive, manifest, aggregate, or generated file.

## Genuine RED

Before any v41 helper or snapshot exists, one v41 RED contract must exercise
the immutable v40 verifier and establish both portability failures:

1. set `TMPDIR=/private/tmp` on a platform where that directory is accessible,
   run a genuine v35 archived replay, expect success, and observe v40 reject
   its correct transcript; and
2. capture a genuine v35 spawn result, change only the decimal line and column
   digits of one complete `node:internal/...:line:column` location, pass it
   through v40's injectable spawn seam, expect success, and observe v40 reject
   it.

The captured RED must be exact 2 tests, 0 pass, 2 fail, 0 skipped, and 0 todo.
The first case must change the real child-process temporary root; it may not be
simulated by editing text.

## Portable normalization

For each fresh copied archive root, v41 derives four exact candidate spellings:

1. the logical filesystem path returned to the controller;
2. its physical filesystem path from `realpath`;
3. `pathToFileURL(logicalPath).href`; and
4. `pathToFileURL(physicalPath).href`.

Duplicate candidates are removed. Remaining candidates are replaced
longest-first so an aliased path cannot partially consume a longer physical
path or URL. Filesystem candidates become `<COPIED_ROOT_PATH>` and URL
candidates become `<COPIED_ROOT_URL>`. Exact substring replacement deliberately
works when a candidate touches `/`, `\`, `:`, `)`, or another platform
separator. It does not rewrite slashes or backslashes globally and does not
canonicalize any unrelated text.

v41 retains v40's two anchored duration rules: only the numeric value of a
complete `duration_ms: NUMBER` or `# duration_ms NUMBER` line becomes
`<DURATION_MS>`.

On each otherwise preserved line, only the decimal line and column components
of a complete Node built-in source location shaped
`node:FRAME:LINE:COLUMN`, immediately followed by `)` or line end, become
`<LINE>:<COLUMN>`. `FRAME` must remain byte-identical. Frame labels, function
names, counts, order, indentation, punctuation, and every non-position byte
remain authoritative. Non-Node paths and incomplete locations are untouched.

No line may be deleted, ignored, merged, or reordered.

## Portable transcript snapshots

Create three independent v41 snapshots from genuine v39 safe-spawn output:

- v35 production RED: exact 8/5/3;
- v36 own-key RED: exact 10/1/9; and
- v37 fixed-error RED: exact 20/1/19.

All three archives must be captured under the default temporary root and, when
the host supports it, under `/private/tmp`. Each archive/root combination is
captured twice. Both captures, both legal roots, and a synthetic variant that
changes only Node internal line/column digits must normalize to identical bytes
for that archive before its snapshot identity is fixed.

Each snapshot is an independent regular file with a fixed path, SHA-256, and
byte length in the v41 helper.

## Transcript verification

The v41 helper composes the immutable v39 safe-spawn helper directly. It does
not call v40 because v40 must continue demonstrating the predecessor defect.

For a selected archive, v41 must:

1. stable-read the corresponding fixed snapshot beneath the package root using
   containment checks and `O_NOFOLLOW`;
2. verify the snapshot's exact SHA-256 and byte length;
3. call the v39 archive replay with a wrapper around the real `spawnSync`;
4. compute logical and physical copied-root path and URL candidates from the
   wrapper's `options.cwd`;
5. normalize returned stdout using only the named path, URL, duration, and Node
   internal position rules;
6. compare the normalized output to the verified snapshot in full,
   byte-for-byte, and confirm its fixed digest; and
7. return the spawn result so v39 still applies its executable, arguments,
   environment, timeout, max-buffer, exit, stderr, TAP-count, and cleanup
   checks.

The current v41 authority must run v35, v36, and v37 through this same path.

## Rejection and preservation proof

The final v41 contract must retain all v40 structure-pollution rejection:
prefix, suffix, an extra indented line, extra summary, extra plan, wrong,
duplicate, or reordered result numbers, an extra duration line, and an
arbitrary extra line all fail closed.

It must also prove:

- logical/physical aliases and their exact file URLs are accepted;
- changed Node internal line/column digits are accepted without changing
  snapshot identity;
- a changed frame name, frame count/order, or any extra line remains rejected;
- only named dynamic values change and no global backslash rewrite occurs;
- a changed snapshot byte fails its fixed hash or length before spawn;
- all three genuine archives match under both legal temporary roots;
- v39's five-key environment, 10-second timeout, 3-MiB buffer, and cleanup
  controls remain active; and
- v40, v39, v38, and v37 final seals remain byte-identical.

## Evaluator decision

No v41 behavior evaluator is authorized or useful. Path aliasing, URL
rendering, realpath resolution, normalization, stable file reads, child-process
controls, and transcript comparison are deterministic controller properties.
Required evaluator attempts are zero.
