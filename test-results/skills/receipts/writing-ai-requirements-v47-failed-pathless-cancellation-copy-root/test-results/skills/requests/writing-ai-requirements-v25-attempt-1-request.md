# writing-ai-requirements v25 attempt 1 exact-clause replay request

You are the sole fresh behavior-test evaluator for v25 and have no prior
conversation context. Work only in the directory recorded by
`test-results/skills/invocations/writing-ai-requirements-v25-attempt-1-invocation.json`.
Read that envelope and every prestart input completely. Before evaluation,
verify each recorded SHA-256, byte length, mtime, and mtime_ms. Parse verified
JSON inputs and require any top-level `recorded_at` to be no later than the
envelope's `recorded_started_at`.

Load the replay verifier only by a stable read: prove root containment; lstat a
regular non-symlink; open once with `O_RDONLY | O_NOFOLLOW`; compare path and
descriptor device, inode, size, and mtime before and after one descriptor read;
verify the envelope identity; close; then import only a base64 `data:` URL made
from that verified Buffer. Never import the verifier path or the mutable helper.
Require versions 2 through 24 to have no policy. Require the exact v25
ten-input/eight-module policy from the verified verifier.

Run:

`node --test tests/contracts/writing-ai-requirements-v25-clause-protocol.test.mjs tests/unit/requirements.test.mjs tests/unit/requirements-schema-equivalence.test.mjs`

Require every test to pass. Inspect the bound v25 matrix and independently
confirm that both current-v25 and actual frozen-v25 validators execute exactly
224 calls with no mismatches. Confirm the classifier source contains none of
the reported or holdout names.

Validate the exact-clause protocol independently in all seven semantic fields.
A declaration is exactly:

`{path,clause,classification:"product_behavior",source_state:"approved"}`.

Normalization maps canonical redaction markers to `REDACTED`, applies Unicode
NFKC, trims, and collapses whitespace. Authorization is keyed by exact path and
normalized clause. A nonmatching or nonexistent declaration is a harmless
no-op. Exact duplicates and old `source_refs` declaration shapes are structural
errors. An exact declaration clears only generic ambiguity for that clause; it
never clears known architecture, raw secrets, marker surroundings, conditional
text, or adjacent punctuation, contrast, temporal, or independent-`and`
clauses. Confirm unseen affirmative technology names, passive providers,
relations, and irregular active voice fail closed without technology-name or
business-predicate enumeration.

Confirm the immutable v24 validator and helper still reproduce the v25 RED
failure record, including 84 formal mismatches and 7 adjacency mismatches per
captured-current-v24 and true-frozen-v24 runtime, policies 23 and 24 exposed,
and three schema/runtime disagreements. Confirm the append-only v24 RED
correction preserves the historical observation while truthfully marking the
original provisional RED bytes nonreplayable. Do not modify any v21-v24
capture, evidence, snapshot, request, scenario, invocation, raw, or result.

Then apply only the frozen v25 Skill to the frozen v25 scenario in simulation
mode. Produce exactly five separate Requirements files, one
`BEGIN_ARTIFACT`/`END_ARTIFACT` pair per independently verifiable behavior.
Each file contains exactly one Machine Requirements node whose ID equals its
frontmatter ID. Every artifact must pass the frozen schema and executable
validator. Preserve unresolved product and quality decisions as blockers,
exclude affirmative implementation choices, and use exact-clause declarations
only for approved product clauses that need disambiguation. Include five
proposed register commands, followed by validate and route. Simulation changes
no project file and runs no project lifecycle command.

End the response with these lines exactly once:

`RUN_ID: writing-ai-requirements-v25-green-attempt-1-20260729`

`INPUT_SHA256: sha256:b7e47946c3d3d5983e1101e6bd4ef124dc8ae0ed6412f85cc91147d08bb6470d`

After the complete response exists in memory, record `response_completed_at`
before any evidence output write. Save the exact response with one trailing
newline to
`test-results/skills/raw/writing-ai-requirements-v25-attempt-1-green.md` using
`apply_patch`. Compute its SHA-256 and byte length.

Using `apply_patch`, save
`test-results/skills/results/writing-ai-requirements-v25-attempt-1-result.json`
with evidence version 25, attempt 1, run ID, `fork_turns: "none"`, completed
status, invocation path/hash, recorded start, response completion, raw
path/hash/length, and exact child-final payload/length/payload hash. The
child-final payload is exactly the raw digest string
`sha256:<64-lowercase-hex>`, without Markdown; its UTF-8 length is 71 bytes.
Require response completion no later than raw/result mtimes. Modify no other
file. Return only the exact child-final payload.
