# writing-ai-requirements v38 Isolated RED Replay Successor Design

## Purpose

Append one deterministic successor proof for the immutable v37 fixed-error
RED archive. The v37 archive bytes and every v31-v37 governed artifact remain
unchanged. v38 corrects only the current proof: replay must execute from a new
temporary root populated solely from manifest-bound archive bytes.

This is not a Skill behavior change. It does not alter the scenario, Machine
Requirements schema, generator, policy, runtime, or evaluator output.

## Defect

The immutable v37 design requires the current replay contract to copy the
archive into a temporary directory and validate its relative-import closure.
The sealed v37 contract instead executes with the workspace archive directory
as `cwd`. It also never reads `manifest.relative_import_closure`. Its 20/1/19
result is genuine, but its claimed isolation proof is incomplete.

## Frozen predecessor

`test-results/skills/writing-ai-requirements-v38-v37-final-seal.json` binds
every regular path containing `writing-ai-requirements-v37` plus the current
production and mutable contracts governed by v37. It records 62 unique files
by path, SHA-256, and byte length before v38 design or tests exist.

The v38 successor must reverify that seal. It may not modify any v31-v37
design, plan, contract, raw, result, aggregate, evidence, snapshot, frozen
record, archive, or manifest.

## Manifest validation

The helper accepts the exact sealed v37 manifest and archive root. Before any
copy or execution it must:

1. require a plain JSON manifest with version 37, the sealed archive root,
   the sealed entrypoint, and exact 20/1/19/0/0 expectations;
2. require every `files` record to have only a canonical relative POSIX path,
   one lowercase SHA-256 digest, and a nonnegative integer byte length;
3. reject absolute paths, empty segments, `.` or `..` segments, backslashes,
   duplicate paths, prefix collisions, non-regular entries, and symlinks;
4. require the archive tree's regular-file paths to equal `files` exactly;
5. require `relative_import_closure` keys to equal all and only recorded
   `.mjs` paths, with unique canonical recorded targets;
6. parse every static import/export-from and literal dynamic import, resolve
   each relative specifier against its importer, and require exact equality
   with the manifest targets;
7. reject non-`node:` bare or absolute import specifiers and every target that
   escapes or is absent from `files`; and
8. stable-read each source with `O_NOFOLLOW`, verifying containment, file
   identity, SHA-256, and byte length before retaining its Buffer.

The design and policy JSON are copied because `files` binds them even though
they are not JavaScript importers.

## Isolated copy and replay

After all validation succeeds, create a root with
`mkdtemp(path.join(os.tmpdir(), ...))`. Create only the parent directories
needed by recorded paths and write only the retained verified Buffers. Rewalk
the temporary root and require exact equality with manifest `files`.

Run Node's test runner with the copied entrypoint and the temporary root as
`cwd`. The workspace archive and current production are outside the replay
root and are not copied. The copied import graph contains only `node:` imports
and manifest-declared relative targets, so current production cannot
participate.

Require status 1, no signal, empty stderr, no module-resolution failure,
exact 20 tests, 1 pass, 19 fail, 0 skipped, 0 todo, the one exact passing
subtest, and the nineteen exact failing subtests. Always recursively remove
the temporary root in `finally`, and expose the removed path only as
test-observable metadata.

## Adversarial proof

The current contract must additionally prove rejection, before spawn, for:

- a manifest with an omitted or extra relative-import edge;
- an absolute, traversal, duplicate, or unrecorded path;
- a symlink inserted into an otherwise matching archive copy; and
- an unexpected surrounding file not listed by the manifest.

It must prove the successful replay root no longer exists after completion.

## Evaluator decision

No v38 behavior evaluator is authorized or required. The defect is wholly in
controller-side filesystem provenance and process isolation. A new language
model response could not discriminate temporary-copy execution from direct
workspace execution. The executable successor proof, adversarial mutations,
exact nested TAP counts, and v37 seal are the complete relevant evidence.

