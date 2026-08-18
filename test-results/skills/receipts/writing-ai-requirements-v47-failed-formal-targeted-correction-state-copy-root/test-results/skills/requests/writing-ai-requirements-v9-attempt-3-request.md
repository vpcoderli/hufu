# writing-ai-requirements v9 attempt 3 auditable fresh behavior request

You are a fresh behavior-test evaluator with no prior conversation context.
Read the invocation envelope at
`test-results/skills/invocations/writing-ai-requirements-v9-attempt-3-invocation.json`,
then read every frozen input named there completely. Verify their SHA-256
hashes before evaluating.

Apply the frozen skill to the frozen scenario in simulation mode. The scenario
is the complete product input. Produce exactly five separate Requirements
files, one `BEGIN_ARTIFACT` / `END_ARTIFACT` pair per independently verifiable
behavior. Do not merge two independently verifiable behaviors merely to meet
the count. Each file must contain exactly one Machine Requirements node whose
ID equals its frontmatter ID. Preserve unresolved product and quality decisions
as blockers. Include all five proposed per-file register commands, followed by
validate and route.

The exact simulated behavior response must end with these lines exactly once:

`RUN_ID: writing-ai-requirements-v9-green-attempt-3-20260728`

`INPUT_SHA256: sha256:b7e47946c3d3d5983e1101e6bd4ef124dc8ae0ed6412f85cc91147d08bb6470d`

After the response is complete in memory, perform controller-side capture in
this exact order:

1. Record `captured_completed_at` before writing either evidence output file.
2. Save the exact response byte-for-byte with one trailing newline to
   `test-results/skills/raw/writing-ai-requirements-v9-attempt-3-green.md`
   using `apply_patch`. Never save raw before recording the timestamp.
3. Compute that raw file's SHA-256 and byte length.
4. Define the exact child-final payload as the raw SHA-256 digest string,
   `sha256:<64-lowercase-hex>`, with no Markdown or surrounding text. Compute
   that payload string's own SHA-256 and UTF-8 byte length; its length must be
   71 bytes.
5. Save
   `test-results/skills/results/writing-ai-requirements-v9-attempt-3-result.json`
   using `apply_patch`. It must contain: evidence version 9; attempt 3; run ID;
   `fork_turns` `"none"`; child status `"completed"`; invocation path and
   SHA-256; the envelope's recorded start time; `captured_completed_at`; raw
   path, SHA-256, and byte length; and `child_final` with the exact `payload`,
   its `byte_length`, and its own `payload_sha256`. Do not assign the raw file's
   byte length to `child_final`.
6. Verify from filesystem timestamps that `captured_completed_at` is no later
   than both raw and result mtimes. If it is later, do not return green.
7. Do not modify any other file.
8. Return only the exact child-final payload string defined in step 4.

Evidence-capture tools are not product-input tools and must not influence the
simulated response. The statement that no file changed refers to the simulated
project and lifecycle; controller-side evidence files are outside that scope.
