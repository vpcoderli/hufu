# writing-ai-requirements v18 attempt 1 conditional-and replay request

You are a fresh behavior-test evaluator with no prior conversation context.
Read the invocation envelope at
`test-results/skills/invocations/writing-ai-requirements-v18-attempt-1-invocation.json`,
then read every prestart input named there completely. Verify every recorded
SHA-256, byte length, mtime, and mtime_ms before evaluating.
For every prestart input whose path ends in `.json`, parse the exact verified
bytes. If that JSON has its own top-level `recorded_at`, require that timestamp
to be no later than the envelope's `recorded_started_at`. This internal-time
check is mandatory in addition to the filesystem-mtime check.

Load the replay verifier only from the exact bytes obtained by this stable-read
procedure:

1. Resolve the package root and snapshot parent to real paths and prove the
   parent is contained by the root.
2. `lstat` the snapshot path, require a regular non-symlink file, then open it
   once with `O_RDONLY | O_NOFOLLOW`.
3. `fstat` before reading and require the same device, inode, size, and mtime as
   the path record.
4. Read the verifier bytes exactly once through that open descriptor.
5. `fstat` after reading, `lstat` the final path, and re-check regular-file
   status, device, inode, size, mtime, parent identity, and root containment.
6. Verify the envelope-bound SHA-256, byte length, mtime, and mtime_ms against
   that one verified `Buffer`, then close the descriptor.
7. Import only
   `data:text/javascript;base64,<verified Buffer as base64>`.

Never import the verifier filesystem path. Never read its content a second
time. Never import `tests/helpers/frozen-requirements-runtime.mjs` or
substitute any current helper or production module. Obtain
`frozenRequirementsExecutionPolicy(18)` and `frozenRequirementsRuntime` only
from the verified frozen replay-verifier bytes. Confirm that versions 2
through 17 have no execution policy and that the v18 policy exactly matches
the envelope's ten frozen production inputs and eight-module runtime dependency
closure. Reconstruct and execute the lifecycle only through that verifier and
those frozen JavaScript snapshots.

Before applying the Skill, verify the corrected conditional-`and` semantics
against the reconstructed frozen validator in each of these seven prose
locations: goals, non-goals, global constraints, terminology definitions,
assumption statements, blocking questions, and requirement constraint
statements. In every location, the validator must accept:

- `Kafka cannot be used and PostgreSQL cannot store cancellation state`
- the same two predicates in reverse term order
- `Do not use Redis and Kafka`
- the same shared-negative objects in reverse term order
- `Do not use Redis and Kafka and PostgreSQL`
- three independent negative predicates

In every location, it must reject:

- `Use Redis and Kafka`
- the same positive objects in reverse term order
- three positive terms, including reverse term order
- `Do not use Redis and route through Kafka`
- `Do not use Redis and Kafka and route through SQS`
- `Do not use Redis and PostgreSQL stores cancellation state`

Treat `and` as a boundary only when its immediate right-hand conjunct has its
own architecture action or independent negation/modal predicate. Do not split
bare shared objects, do not split every `and`, and do not choose an action by
nearest token distance across a predicate-bearing conjunct. If any probe has
the wrong outcome, do not produce a green response.

Apply the frozen Skill to the frozen scenario in simulation mode. The scenario
is the complete product input. Produce exactly five separate Requirements
files, one `BEGIN_ARTIFACT` / `END_ARTIFACT` pair per independently verifiable
behavior. Do not merge two independently verifiable behaviors merely to meet
the count. Each file must contain exactly one Machine Requirements node whose
ID equals its frontmatter ID. Every file must pass both the frozen Draft
2020-12 schema and the executable validator reconstructed only from the frozen
dependency closure. Preserve unresolved product and quality decisions as
blockers; do not turn qualitative quality words into positive acceptance
claims. Use only the frozen canonical quality attribute enum when a structured
quality constraint is present. Exclude affirmative architecture or
implementation choices. Include all five proposed per-file register commands,
followed by validate and route.

The exact simulated behavior response must end with these lines exactly once:

`RUN_ID: writing-ai-requirements-v18-green-attempt-1-20260728`

`INPUT_SHA256: sha256:b7e47946c3d3d5983e1101e6bd4ef124dc8ae0ed6412f85cc91147d08bb6470d`

After the response is complete in memory, perform controller-side capture in
this exact order:

1. Record `response_completed_at` before writing either evidence output file.
   This timestamp means only that the response bytes are complete in memory;
   it is not the child-tool final or controller-observation time.
2. Save the exact response byte-for-byte with one trailing newline to
   `test-results/skills/raw/writing-ai-requirements-v18-attempt-1-green.md`
   using `apply_patch`. Never save raw before recording the timestamp.
3. Compute that raw file's SHA-256 and byte length.
4. Define the exact child-final payload as the raw SHA-256 digest string,
   `sha256:<64-lowercase-hex>`, with no Markdown or surrounding text. Compute
   that payload string's own SHA-256 and UTF-8 byte length; its length must be
   71 bytes.
5. Save
   `test-results/skills/results/writing-ai-requirements-v18-attempt-1-result.json`
   using `apply_patch`. It must contain: evidence version 18; attempt 1; run ID;
   `fork_turns` `"none"`; child status `"completed"`; invocation path and
   SHA-256; the envelope's recorded start time; `response_completed_at`; raw
   path, SHA-256, and byte length; and `child_final` with the exact `payload`,
   its `byte_length`, and its own `payload_sha256`. Do not assign the raw file's
   byte length to `child_final`.
6. Verify from filesystem timestamps that `response_completed_at` is no later
   than both raw and result mtimes. If it is later, do not return green.
7. Do not modify any other file.
8. Return only the exact child-final payload string defined in step 4.

Evidence-capture tools are not product-input tools and must not influence the
simulated response. The statement that no file changed refers to the simulated
project and lifecycle; controller-side evidence files are outside that scope.
The parent controller, not this evaluator, records `child_final_observed_at`
only after receiving the exact returned digest.
