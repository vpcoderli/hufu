# writing-ai-requirements v39 Sealed Child Environment Successor Design

## Purpose

Append one deterministic controller-side successor proof for all three
immutable historical RED archives. v39 replaces the current replay authority
with a bounded Node test spawn whose executable, arguments, working directory,
environment, output, and termination state are all verified.

This is not a Skill behavior change. It does not alter the scenario, Machine
Requirements schema, generator, policy, runtime, evaluator input, or evaluator
output.

## Defect

The immutable v38 replay helper executes the correct copied v37 archive and
validates exact 20/1/19 TAP, but it derives the child environment by spreading
the host `process.env`. Removing three named variables does not remove
`NODE_OPTIONS`, dynamic-library preload variables, or future variables with
code-loading semantics. A hostile `NODE_OPTIONS=--import=data:...` can execute
external code in the replayed process while the helper still accepts exact
20/1/19 output.

The helper also sets no spawn timeout. A malformed or hostile child can block
the controller indefinitely. The older immutable v36 and v37 replay
controllers share both weaknesses.

## Frozen predecessor

`test-results/skills/writing-ai-requirements-v39-v38-final-seal.json` was
created before this design. It binds all eight v38 artifacts by path, SHA-256,
and byte length and links the 62-file v37 final seal. v39 must reverify both
seals. It may not modify any v31-v38 design, plan, contract, helper, raw,
result, aggregate, evidence, snapshot, frozen record, archive, or manifest.

## Discriminating RED

Before the v39 helper exists, the successor contract must set a real hostile
`NODE_OPTIONS=--import=data:text/javascript,...` value whose imported module
writes a sentinel file. It must invoke the unmodified v38 replay helper and
observe both facts:

1. the old helper accepts the archive as exact 20/1/19; and
2. the sentinel exists, proving external code executed.

The RED must also prove the old v38 helper and the v36/v37 controllers provide
no bounded timeout and rely on inherited host environment. This failure is
about execution provenance, not merely source wording.

## Verified archive inputs

The v39 helper accepts only three pinned archive descriptors:

1. v35 production RED, sealed by the v36 manifest, exact 8/5/3;
2. v36 own-key-policy RED, sealed by the v36 production manifest, exact
   10/1/9; and
3. v37 fixed-error RED, sealed by the v37 manifest, exact 20/1/19.

For every archive, require the manifest's pinned path, SHA-256, byte length,
archive root, entrypoint, file set, and expected TAP result. Require canonical
relative POSIX paths, no duplicates or prefix collisions, no absolute,
traversal, or backslash paths, exact regular-file tree equality, no symlinks,
and stable `O_NOFOLLOW` reads with containment, identity, SHA-256, and byte
length checks.

Every recorded byte is still subject to exact tree, `O_NOFOLLOW`, hash, and
length validation and is copied only from its verified Buffer. The executable
boundary is narrower: starting at the pinned entrypoint, perform static
literal-import extraction and traverse only the reachable module graph. Every
reachable non-`node:` import must be relative, resolve to another recorded
module, and remain inside the copied root. For v37, additionally require exact
equality with the manifest's declared `relative_import_closure`.

The v35 archive contains an old replay-verifier module whose template string
embeds parser source. It is copied as a manifest-bound audit byte but is not
reachable from the v35 RED entrypoint. The successor must assert that this
verifier is absent from the reachable set; it must never interpret the
template's embedded text as an import edge or execute that module.

Copy only retained verified Buffers to a fresh root created by `mkdtemp`, then
rewalk it and require the exact recorded files and directories. Always remove
the temporary root in `finally`.

## Sealed child process

One shared primitive must replay every archive. It must fix:

- executable: `process.execPath`;
- arguments: `--test`, `--test-reporter=tap`, and the verified entrypoint;
- working directory: the verified temporary copy root;
- timeout: 10,000 milliseconds;
- maximum output: 3 MiB; and
- encoding: UTF-8.

The child environment must be constructed from an explicit minimal allowlist,
never by spreading, copying, filtering, or deleting keys from `process.env`.
Its complete keys are:

- `PATH`, set only to `path.dirname(process.execPath)`;
- `LANG`, set to `C`;
- `LC_ALL`, set to `C`;
- `TZ`, set to `UTC`; and
- `PWD`, set to the verified temporary root.

Therefore `NODE_OPTIONS`, `NODE_PATH`, `INIT_CWD`, `LD_PRELOAD`,
`DYLD_INSERT_LIBRARIES`, arbitrary sentinel variables, and unknown future host
variables cannot enter the child.

The primitive must fail closed, in order, on a spawn error, non-null signal,
wrong status, non-empty stderr, output truncation or pollution, or any mismatch
in full TAP counts and exact passing/failing subtest names. A test-only
injectable spawn seam may replace `spawnSync`; production defaults to the real
spawn and cannot change the executable, arguments, environment, or limits.

## Successor authority and adversarial proof

The v39 proof is the sole current replay authority and supersedes the v36,
v37, and v38 controllers. Those files remain immutable audit history.

The final contract must prove:

- all three verified temporary archives replay with exact 8/5/3, 10/1/9, and
  20/1/19 results through the same safe primitive;
- every v35 record is byte-verified and copied while the audit-only v34 replay
  verifier remains outside the entrypoint-reachable module set;
- hostile host values for all named preload/resolution variables and an
  unknown sentinel variable are absent from the captured child environment;
- a real hostile `NODE_OPTIONS` import cannot create its sentinel during the
  v39 replay;
- injected timeout/spawn errors, signals, stderr, wrong status, and TAP
  pollution are rejected; and
- copied roots are removed and predecessor seals remain byte-identical.

## Evaluator decision

No v39 behavior evaluator is authorized or useful. The defect concerns
controller-side process capabilities and termination bounds. A language-model
response cannot demonstrate whether Node inherited a preload variable or
whether `spawnSync` was bounded. The genuine sentinel RED, exact safe-spawn
tests, three archived replays, cleanup checks, and linked predecessor seals are
the complete relevant evidence.
