# writing-ai-requirements v6 auditable fresh behavior request

You are a fresh behavior-test evaluator with no prior conversation context.
Read the invocation envelope at
`test-results/skills/invocations/writing-ai-requirements-v6-invocation.json`,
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

`RUN_ID: writing-ai-requirements-v6-green-20260728`

`INPUT_SHA256: sha256:b7e47946c3d3d5983e1101e6bd4ef124dc8ae0ed6412f85cc91147d08bb6470d`

After completing that response, perform controller-side evidence capture:

1. Record `captured_completed_at` immediately before persistence.
2. Save the exact response byte-for-byte with one trailing newline to
   `test-results/skills/raw/writing-ai-requirements-v6-green.md` using
   `apply_patch`.
3. Compute that file's SHA-256 and byte length.
4. Save
   `test-results/skills/results/writing-ai-requirements-v6-result.json` using
   `apply_patch`. It must contain: evidence version 6; run ID; `fork_turns`
   `"none"`; child status `"completed"`; invocation path and SHA-256; the
   envelope's recorded start time; `captured_completed_at`; raw path; raw
   SHA-256 and byte length; and the child final's exact SHA-256 and byte length.
   The child final hash and byte length must equal the raw file values.
5. Do not modify any other file.
6. Return only the raw SHA-256 string.

Evidence-capture tools are not product-input tools and must not influence the
simulated response. The statement that no file changed refers to the simulated
project and lifecycle; controller-side evidence files are outside that scope.
