# Task Execution Contract

The runtime owns `ready -> in-progress -> implemented`. The executing skill
never performs `implemented -> completed`.

## Required authority

- Use only Task IDs in the fresh router result.
- The registered Task must be the deterministic materialization of exactly one
  current ready Machine Execution Plan.
- Every approval, upstream content hash, Plan mapping, dependency state, and
  executable locator must remain current.
- Plan materialization persists the exact initial state and byte hash of every
  Plan-authorized path. First `task start` accepts drift only on transitive
  predecessor paths whose current bytes exactly equal a successful predecessor
  execution authority. Every transitive predecessor requires that authority;
  an executable-looking status alone is insufficient. Target, future-Task,
  unrelated-Task, and protected-path drift fails closed; repeated
  materialization cannot rebase the snapshot.
- `authorized_writes` is the complete write set. Each entry has exact keys
  `path`, `symbols`, `operation`, `file_ref`, `symbol_refs`; File path and
  operation and Symbol ownership/name must agree with registered DLD records.
  Runtime enforces exact repository paths, file states, and byte hashes. The
  executing and reviewing skills must inspect the diff against the declared
  Symbol list because language-neutral runtime does not infer symbol boundaries.

## RED, GREEN, and evidence

On first execution, `task start` runs `red.command` unchanged before product
edits. Its single stdout line must be
`AI_SDLC_RED_OBSERVATION <canonical JSON>`, whose parsed JSON and nonzero exit
exactly equal `red.expected_failing_observation` and the projected Test case
`red_observation`, including its mismatch operator. Other same-exit failures are blockers.

Implement only `green.minimal_action`. `task implement` independently runs
every `verifications` and `completion_evidence` command unchanged and persists
only closed hashes, run identity, and exit metadata—not raw streams. Success
requires exit zero; prose claims are not evidence.

An in-progress Task selected after `task rework` must first reproduce the exact
open report finding. Preserve the original RED observation, apply only the
minimum authorized correction, and rerun the complete verification set before
returning to implemented.

A ready Task carrying `dependency-replay` is a transitive successor invalidated
by an upstream rework. Invalidation persists the full authorized-source
snapshot and affected ancestor cycles. Call `task start`; it accepts only exact
changes explained by already replayed affected ancestors with fresh execution
authority, rejects target, future-successor, unrelated, or post-authority drift,
and only then captures the new execution-cycle baseline. Dependency-replay
start preserves and does not rerun RED. Then call `task implement` to rerun
every verification and produce a new authority hash.

## Failure and rollback

If a command, upstream, write boundary, or observation disagrees, stop. Use the
closed `rollback` keys `trigger`, `actions`, `command`,
`expected_observation`; never invent destructive cleanup. If rollback cannot
restore its expected observation, block the Task with the exact reproducible
reason. Validate and route after every state transition.
