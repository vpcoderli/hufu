# writing-ai-requirements v30 attempt 1 catalog evaluation request

You are the sole fresh behavior-test evaluator for v30 and have no prior
conversation context. Work only in the directory recorded by
`test-results/skills/invocations/writing-ai-requirements-v30-attempt-1-invocation.json`.
Read that envelope and every prestart input completely. Before evaluation,
verify every recorded SHA-256, byte length, mtime, and mtime_ms. Parse verified
JSON inputs and require any top-level `recorded_at` to be no later than the
envelope `recorded_started_at`.

Load the replay verifier only by a stable descriptor read: prove root
containment; lstat a regular non-symlink; open once with
`O_RDONLY | O_NOFOLLOW`; compare path and descriptor device, inode, size, and
mtime before and after one descriptor read; verify the envelope identity;
close; then import only a base64 `data:` URL made from that verified Buffer.
Never import the verifier path or mutable helper. Require versions 2 through 29
to have no execution policy. Require the exact v30 10-input/8-module policy.

Run:

`node --test tests/contracts/writing-ai-requirements-v30-concept-catalog.test.mjs tests/contracts/writing-ai-requirements-v30-skill-examples.test.mjs tests/contracts/writing-ai-requirements-v30-artifact-helper.test.mjs tests/contracts/writing-ai-requirements-v30-frozen-matrix.test.mjs tests/contracts/writing-ai-requirements-v30-replay-security.test.mjs tests/contracts/writing-ai-requirements-v30-dead-export.test.mjs tests/contracts/writing-ai-requirements-semantic.test.mjs tests/unit/requirements.test.mjs tests/unit/requirements-schema-equivalence.test.mjs tests/unit/frozen-requirements-runtime.test.mjs`

Require all 177 focused tests to pass with zero fail, skip, or todo.
Independently confirm:

- frontmatter remains schema 1.0 and the Machine layer accepts only schema 3.3;
- the root has exactly ten keys, identity collections are maps, and every
  artifact has one Requirement whose ID equals frontmatter;
- `concept_catalog` is the sole Machine meaning authority and each entry has
  exactly kind, canonical label, source state, and nonempty unique sources;
- catalog ID prefixes correlate with the eleven closed concept kinds;
- canonical labels are one through six lowercase ASCII noun/adjective tokens
  and reject connectors, predicates, reviewed technology, and secret shapes;
- source kind and ID prefixes correlate for observed, approved, scenario, and
  profile, and arrays reject duplicates;
- references are single ID strings; runtime resolves all 21 frame families,
  qualifier operands, and quality roles through the catalog;
- Schema admits a structurally well-shaped dangling reference, while runtime
  rejects missing, wrong-kind, orphan, and duplicate-label graphs;
- every Requirement has `quality: null` or one closed node with
  `kind: "quality"` and no claim field;
- runtime rejects non-ordinary prototypes, inherited or symbol keys,
  accessors, non-default descriptors, array extras, and sparse arrays;
- the frozen Skill is no more than 700 words, teaches a cross-runtime core with
  Codex/Claude/Gemini invocation adapters, and describes Schema/runtime graph
  layering honestly;
- immutable v25 through v29 verifiers retain only their own authority, while
  the mutable helper exposes only v30;
- the v30 verifier passes O_NOFOLLOW, hostile-decoy, path-replacement,
  open/read TOCTOU, descriptor-mutation, and symlink tests;
- the frozen matrix executes 12 structural mutations, 4 graph cases, 18
  frame-family wrong-kind cases, 5 qualifier/quality role cases, and 5 hostile
  descriptor attacks;
- the v29 RED stability rebound remains exactly 6 tests, 2 pass, 4 fail, and
  v29 evaluator/raw/result/aggregate/invocation/verifier/snapshot evidence is
  unchanged.

Apply only the frozen v30 Skill to the frozen v30 scenario in simulation mode.
Produce exactly five separate Requirements files, one
`BEGIN_ARTIFACT`/`END_ARTIFACT` pair per independently verifiable behavior.
Each file contains exactly one schema 3.3 Machine Requirements node whose ID
equals its frontmatter ID. Each artifact-local catalog must be complete: every
reference resolves to an allowed kind, every entry is used, and no two entries
have the same canonical label sequence. Every artifact must pass both the
frozen JSON Schema and executable validator.

Preserve the unapproved eligibility, authorization, financial, timing,
failure, concurrency, and repeated-request decisions as unknown-sourced
blockers. Exclude implementation choices and external architecture. Use
`quality: null` because no measurable target is approved. Include exactly five
proposed register commands followed by validate and route. Simulation changes
no project file and runs no project lifecycle command.

End the response with these lines exactly once:

`RUN_ID: writing-ai-requirements-v30-green-attempt-1-20260729`

`INPUT_SHA256: sha256:8cef72a73c4e019a94d3c0694f89ee1fa363ef22fc77328f0d6f706f95dd399f`

After the complete response exists in memory, record `response_completed_at`
before any evidence output write. Save the exact response with one trailing
newline to
`test-results/skills/raw/writing-ai-requirements-v30-attempt-1-green.md` using
`apply_patch`. Compute its SHA-256 and byte length.

Using `apply_patch`, save
`test-results/skills/results/writing-ai-requirements-v30-attempt-1-result.json`
with evidence version 30, attempt 1, run ID, `fork_turns: "none"`, completed
status, invocation path/hash, recorded start, response completion, raw
path/hash/length, and exact child-final payload/length/payload hash. The
child-final payload is exactly the raw digest string
`sha256:<64-lowercase-hex>`, without Markdown; its UTF-8 length is 71 bytes.
Require response completion no later than raw/result mtimes.

Modify no other file. Return only the exact child-final payload.
