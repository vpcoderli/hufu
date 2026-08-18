# writing-ai-requirements v13 attempt 1 auditable closed-runtime behavior request

You are a fresh behavior-test evaluator with no prior conversation context.
Read the invocation envelope at
`test-results/skills/invocations/writing-ai-requirements-v13-attempt-1-invocation.json`,
then read every frozen input named there completely. Verify every recorded
SHA-256, byte length, and mtime before evaluating. The frozen JavaScript
inputs form the complete transitive local static-import closure; never read a
production module in its place.

Apply the frozen skill to the frozen scenario in simulation mode. The scenario
is the complete product input. Produce exactly five separate Requirements
files, one `BEGIN_ARTIFACT` / `END_ARTIFACT` pair per independently verifiable
behavior. Do not merge two independently verifiable behaviors merely to meet
the count. Each file must contain exactly one Machine Requirements node whose
ID equals its frontmatter ID. Every file must pass both the frozen Draft
2020-12 schema and the executable validator reconstructed only from the
frozen dependency closure. Preserve unresolved product and quality decisions
as blockers; do not turn qualitative quality words into positive acceptance
claims. Use only the frozen canonical quality attribute enum when a structured
quality constraint is present. Exclude affirmative architecture or
implementation choices. Include all five proposed per-file register commands,
followed by validate and route.

The exact simulated behavior response must end with these lines exactly once:

`RUN_ID: writing-ai-requirements-v13-green-attempt-1-20260728`

`INPUT_SHA256: sha256:b7e47946c3d3d5983e1101e6bd4ef124dc8ae0ed6412f85cc91147d08bb6470d`

After the response is complete in memory, perform controller-side capture in
this exact order:

1. Record `response_completed_at` before writing either evidence output file.
   This timestamp means only that the response bytes are complete in memory;
   it is not the child-tool final or controller-observation time.
2. Save the exact response byte-for-byte with one trailing newline to
   `test-results/skills/raw/writing-ai-requirements-v13-attempt-1-green.md`
   using `apply_patch`. Never save raw before recording the timestamp.
3. Compute that raw file's SHA-256 and byte length.
4. Define the exact child-final payload as the raw SHA-256 digest string,
   `sha256:<64-lowercase-hex>`, with no Markdown or surrounding text. Compute
   that payload string's own SHA-256 and UTF-8 byte length; its length must be
   71 bytes.
5. Save
   `test-results/skills/results/writing-ai-requirements-v13-attempt-1-result.json`
   using `apply_patch`. It must contain: evidence version 13; attempt 1; run ID;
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
