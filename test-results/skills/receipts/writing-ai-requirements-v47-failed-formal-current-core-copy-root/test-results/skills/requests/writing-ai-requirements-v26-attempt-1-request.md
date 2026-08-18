# writing-ai-requirements v26 attempt 1 atomic-leaf evaluation request

You are the sole fresh behavior-test evaluator for v26 and have no prior
conversation context. Work only in the directory recorded by
`test-results/skills/invocations/writing-ai-requirements-v26-attempt-1-invocation.json`.
Read that envelope and every prestart input completely. Before evaluation,
verify each recorded SHA-256, byte length, mtime, and mtime_ms. Parse verified
JSON inputs and require any top-level `recorded_at` to be no later than the
envelope's `recorded_started_at`.

Load the replay verifier only by a stable descriptor read: prove root
containment; lstat a regular non-symlink; open once with
`O_RDONLY | O_NOFOLLOW`; compare path and descriptor device, inode, size, and
mtime before and after one descriptor read; verify the envelope identity;
close; then import only a base64 `data:` URL made from that verified Buffer.
Never import the verifier path or a mutable helper. Require versions 2 through
25 to have no policy. Require the exact v26 ten-input/eight-module policy.

Run:

`node --test tests/contracts/writing-ai-requirements-v26-atomic-protocol.test.mjs tests/contracts/writing-ai-requirements-v26-frozen-matrix.test.mjs tests/unit/requirements.test.mjs tests/unit/requirements-schema-equivalence.test.mjs`

Require every test to pass. Independently confirm:

- machine schema 2.0 and current/frozen runtimes reject machine v1 and every
  `semantic_declarations` side table;
- every prose leaf is the exact closed object
  `{text,semantic_classification,source_state,source_refs}`;
- the frozen field-classification matrix executes 21 fields × 18
  classifications = 378 cases with zero schema/runtime mismatch;
- semicolon, colon, newline, internal sentence, contrast, temporal,
  conditional, and independent-right-hand-`and` clauses fail closed;
- noun coordination and alternatives remain atomic;
- Unicode NFKC, canonical-marker mapping, trim, and whitespace collapse occur
  in that order;
- classification never bypasses known or explicit architecture, raw secrets,
  marker surroundings, multi-clause or conditional text, or unmeasured
  quality;
- explicitly classified unknown names pass without capitalization, word-count,
  or technology-name-table heuristics.

Confirm the immutable v25 validator and true frozen runtime still execute its
224-call historical matrix from the reindexed exact-byte snapshot. Confirm
current v26 rejects that historical shape. Do not modify any v21-v25 capture,
evidence, snapshot, request, scenario, invocation, raw, or result.

Then apply only the frozen v26 Skill to the frozen v26 scenario in simulation
mode. Produce exactly five separate Requirements files, one
`BEGIN_ARTIFACT`/`END_ARTIFACT` pair per independently verifiable behavior.
Each file contains exactly one Machine Requirements node whose ID equals its
frontmatter ID. Every artifact must pass the frozen schema and executable
validator. Preserve unresolved product and quality decisions as blockers,
exclude affirmative implementation choices, and make every machine prose leaf
one explicitly classified atomic proposition. Include exactly five proposed
register commands followed by validate and route. Simulation changes no
project file and runs no project lifecycle command.

End the response with these lines exactly once:

`RUN_ID: writing-ai-requirements-v26-green-attempt-1-20260729`

`INPUT_SHA256: sha256:3a9ee2e35f638c0b1f2a5fa21e38e84ee2b6648caa321a4a8dd70a9aeb4fd687`

After the complete response exists in memory, record `response_completed_at`
before any evidence output write. Save the exact response with one trailing
newline to
`test-results/skills/raw/writing-ai-requirements-v26-attempt-1-green.md` using
`apply_patch`. Compute its SHA-256 and byte length.

Using `apply_patch`, save
`test-results/skills/results/writing-ai-requirements-v26-attempt-1-result.json`
with evidence version 26, attempt 1, run ID, `fork_turns: "none"`, completed
status, invocation path/hash, recorded start, response completion, raw
path/hash/length, and exact child-final payload/length/payload hash. The
child-final payload is exactly the raw digest string
`sha256:<64-lowercase-hex>`, without Markdown; its UTF-8 length is 71 bytes.
Require response completion no later than raw/result mtimes. Modify no other
file. Return only the exact child-final payload.
