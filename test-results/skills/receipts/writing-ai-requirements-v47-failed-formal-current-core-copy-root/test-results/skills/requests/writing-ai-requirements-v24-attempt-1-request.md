# writing-ai-requirements v24 attempt 1 open-structural replay request

You are the sole fresh behavior-test evaluator for v24 and have no prior
conversation context. Work only in the directory recorded by
`test-results/skills/invocations/writing-ai-requirements-v24-attempt-1-invocation.json`.
Read that envelope and every prestart input completely. Before evaluation,
verify every recorded SHA-256, byte length, mtime, and mtime_ms. Parse each
verified JSON input and require any top-level `recorded_at` to be no later than
the envelope's `recorded_started_at`.

Load the replay verifier only by a stable read: prove root containment, lstat a
regular non-symlink, open once with `O_RDONLY | O_NOFOLLOW`, compare path and
descriptor device/inode/size/mtime before and after the one descriptor read,
verify the envelope identity, close it, then import only
`data:text/javascript;base64,<verified bytes>`. Never import the verifier path
or `tests/helpers/frozen-requirements-runtime.mjs`. Obtain the v24 trusted
policy and frozen runtime only from that data-URL module. Require no execution
policy for versions 2 through 22, require the unchanged v23 policy, and require
the exact v24 ten-input/eight-module policy recorded by the envelope.

Execute
`node --test tests/contracts/writing-ai-requirements-v24-open-structural.test.mjs`
and require two passing tests. Inspect the bound test and verify that its
complete matrix actually invokes both current and frozen v24 validators
exactly 294 times each. Independently confirm all 10 reported failures are
rejected in all seven semantic locations:

- `The system uses Redpanda`
- `The application selects Snowflake`
- `The workflow adopts Terraform`
- `The worker utilizes Docker`
- `The system employs Elasticsearch`
- `The platform leverages CockroachDB`
- `QuasarDB serves as the runtime`
- `Vector search is driven by Pinecone`
- `ClickHouse underpins analytics processing`
- `The runtime consists of Deno`

Require every unseen structural holdout, negative boundary, declared product
behavior, and implicit imperative in the bound matrix to have its expected
outcome. Require every reported/unseen technology name and structural predicate
listed by the source-absence test to be absent from the frozen validator's
classifier literals. The result must arise from grammatical structure, role,
voice, polarity, and an explicit declaration protocol—not a technology or
business-predicate table.

Validate the declaration protocol independently. The optional root
`semantic_declarations` is a dense array of closed objects containing exactly
`path`, `classification: "product_behavior"`, `source_state: "approved"`, and
nonempty `source_refs`. A path must uniquely bind an existing declarable
semantic string. Reject closed-field violations, another classification,
unapproved state, empty references, malformed/nonsemantic/nonexistent paths,
duplicates, and a declaration aimed at a different field. An undeclared finite
subject-led selection fails closed; the exact matching approved declaration
accepts product behavior. Determiner-led product imperatives and role-free
finite invocations remain accepted without declarations. Explicit roles,
passive providers, known architecture terms, and another path receive no
exemption.

Run the focused schema/runtime, v20 frozen, v23 current, invocation, canonical
marker, secret, negative, conditional, CLI, and authoring-Skill regressions.
The frozen v20/v21/v22/v23 captures must remain valid and unchanged. The v23
append-only correction may supersede only the obsolete assertion that mutable
future production must equal v23 capture-time bytes.

Then apply only the frozen v24 Skill to the frozen v24 scenario in simulation
mode. Produce exactly five separate Requirements files, one
`BEGIN_ARTIFACT`/`END_ARTIFACT` pair per independently verifiable behavior.
Each file contains exactly one Machine Requirements node whose ID equals its
frontmatter ID. Every artifact must pass the frozen schema and executable
validator. Preserve unresolved product and quality decisions as blockers,
exclude affirmative implementation choices, and use structured
`semantic_declarations` only when the exact output path needs an approved
product-behavior disambiguation. Include five proposed register commands,
followed by validate and route. Simulation changes no project file and runs no
project lifecycle command.

The response must end with these lines exactly once:

`RUN_ID: writing-ai-requirements-v24-green-attempt-1-20260728`

`INPUT_SHA256: sha256:b7e47946c3d3d5983e1101e6bd4ef124dc8ae0ed6412f85cc91147d08bb6470d`

After the complete response exists in memory, record `response_completed_at`
before any evidence output write. Save the exact response with one trailing
newline to
`test-results/skills/raw/writing-ai-requirements-v24-attempt-1-green.md`
using `apply_patch`. Compute its SHA-256 and byte length. The child-final
payload is exactly that digest string, `sha256:<64-lowercase-hex>`, with no
Markdown; its UTF-8 length is 71 bytes and it has its own SHA-256.

Using `apply_patch`, save
`test-results/skills/results/writing-ai-requirements-v24-attempt-1-result.json`
with evidence version 24, attempt 1, run ID, `fork_turns: "none"`, completed
status, invocation path/hash, recorded start, response completion, raw
path/hash/length, and exact child-final payload/length/payload hash. Require
response completion no later than raw/result mtimes. Modify no other file.
Return only the exact child-final payload.
