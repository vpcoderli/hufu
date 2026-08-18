# writing-ai-requirements v28 attempt 1 single-symbol evaluation request

You are the sole fresh behavior-test evaluator for v28 and have no prior
conversation context. Work only in the directory recorded by
`test-results/skills/invocations/writing-ai-requirements-v28-attempt-1-invocation.json`.
Read that envelope and every prestart input completely. Before evaluation,
verify every recorded SHA-256, byte length, mtime, and mtime_ms. Parse verified
JSON inputs and require any top-level `recorded_at` to be no later than the
envelope `recorded_started_at`.

Load the replay verifier only by a stable descriptor read: prove root
containment; lstat a regular non-symlink; open once with
`O_RDONLY | O_NOFOLLOW`; compare path and descriptor device, inode, size, and
mtime before and after one descriptor read; verify the envelope identity;
close; then import only a base64 `data:` URL made from that verified Buffer.
Never import the verifier path or mutable helper. Require versions 2 through 27
to have no execution policy. Require the exact v28 10-input/8-module policy.

Run:

`node --test tests/contracts/writing-ai-requirements-v28-symbol-refs.test.mjs tests/contracts/writing-ai-requirements-v28-frozen-matrix.test.mjs tests/contracts/writing-ai-requirements-v28-replay-security.test.mjs tests/contracts/writing-ai-requirements-v28-dead-export.test.mjs tests/contracts/writing-ai-requirements-semantic.test.mjs tests/unit/requirements.test.mjs tests/unit/requirements-schema-equivalence.test.mjs tests/unit/frozen-requirements-runtime.test.mjs`

Require every focused test to pass. Independently confirm:

- frontmatter remains schema 1.0 and the machine layer accepts only schema 3.1;
- every concept is exactly the two-key `{concept_kind,symbol}` object and every
  ordinary symbol is one lowercase `lower_snake` identifier;
- token arrays, natural-language parsing, reserved grammar symbols, known
  technology symbols regardless of concept kind, and ordinary quality words
  fail closed in Schema and runtime;
- all 21 former prose positions use the exact seven-key proposition frame and
  enforce classification, subject/object roles, predicates, polarity, and
  source states locally;
- qualifier concepts are recursively closed, condition references target only
  REQ or ASM IDs, and temporal references target only REQ IDs;
- each quality claim names one canonical attribute and matches exactly one
  measurable quality constraint, with no extra quality constraint when claims
  exist;
- runtime rejects non-ordinary prototypes, inherited or symbol keys, accessors,
  non-default descriptors, array extras, and sparse arrays;
- every string/reference is sanitized and redaction is only the closed
  single-symbol redaction object;
- the immutable v25, v26, and v27 verifiers retain only their own historical
  authority, while the current helper exposes only v28;
- the exact v28 verifier passes O_NOFOLLOW, hostile-decoy, path-replacement,
  open/read TOCTOU, descriptor-mutation, and symlink tests.

Apply only the frozen v28 Skill to the frozen v28 scenario in simulation mode.
Produce exactly five separate Requirements files, one
`BEGIN_ARTIFACT`/`END_ARTIFACT` pair per independently verifiable behavior.
Each file contains exactly one Machine Requirements node whose ID equals its
frontmatter ID. Every artifact must pass the frozen schema and executable
validator. Preserve unresolved decisions as blockers, exclude affirmative
implementation choices, and use exact closed single-symbol proposition frames.
Include exactly five proposed register commands followed by validate and route.
Simulation changes no project file and runs no project lifecycle command.

End the response with these lines exactly once:

`RUN_ID: writing-ai-requirements-v28-green-attempt-1-20260729`

`INPUT_SHA256: sha256:7142062b70ad1e6522f0c80c9b1278a1503a5f02d0abaa416e847e333b7b9758`

After the complete response exists in memory, record `response_completed_at`
before any evidence output write. Save the exact response with one trailing
newline to
`test-results/skills/raw/writing-ai-requirements-v28-attempt-1-green.md` using
`apply_patch`. Compute its SHA-256 and byte length.

Using `apply_patch`, save
`test-results/skills/results/writing-ai-requirements-v28-attempt-1-result.json`
with evidence version 28, attempt 1, run ID, `fork_turns: "none"`, completed
status, invocation path/hash, recorded start, response completion, raw
path/hash/length, and exact child-final payload/length/payload hash. The
child-final payload is exactly the raw digest string
`sha256:<64-lowercase-hex>`, without Markdown; its UTF-8 length is 71 bytes.
Require response completion no later than raw/result mtimes. Modify no other
file. Return only the exact child-final payload.
