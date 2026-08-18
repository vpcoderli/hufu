# writing-ai-requirements v29 attempt 1 opaque-ID evaluation request

You are the sole fresh behavior-test evaluator for v29 and have no prior
conversation context. Work only in the directory recorded by
`test-results/skills/invocations/writing-ai-requirements-v29-attempt-1-invocation.json`.
Read that envelope and every prestart input completely. Before evaluation,
verify every recorded SHA-256, byte length, mtime, and mtime_ms. Parse verified
JSON inputs and require any top-level `recorded_at` to be no later than the
envelope `recorded_started_at`.

Load the replay verifier only by a stable descriptor read: prove root
containment; lstat a regular non-symlink; open once with
`O_RDONLY | O_NOFOLLOW`; compare path and descriptor device, inode, size, and
mtime before and after one descriptor read; verify the envelope identity;
close; then import only a base64 `data:` URL made from that verified Buffer.
Never import the verifier path or mutable helper. Require versions 2 through 28
to have no execution policy. Require the exact v29 10-input/8-module policy.

Run:

`node --test tests/contracts/writing-ai-requirements-v29-opaque-ids.test.mjs tests/contracts/writing-ai-requirements-v29-frozen-matrix.test.mjs tests/contracts/writing-ai-requirements-v29-replay-security.test.mjs tests/contracts/writing-ai-requirements-v29-dead-export.test.mjs tests/contracts/writing-ai-requirements-semantic.test.mjs tests/unit/requirements.test.mjs tests/unit/requirements-schema-equivalence.test.mjs tests/unit/frozen-requirements-runtime.test.mjs`

Require every focused test to pass. Independently confirm:

- frontmatter remains schema 1.0 and the Machine layer accepts only schema 3.2;
- every concept is exactly the two-key `{concept_kind,concept_id}` object, and
  each `concept_id` is one opaque `CPT-` plus six-digit ID with no semantic
  label, phrase, alias, token, technology, architecture, or quality vocabulary;
- every semantic reference domain uses its own exact-width ID format, including
  the compatible artifact subset `REQ|ASM|BQ-[A-Z]{3}-[0-9]{3}`;
- source references are closed two-key `{kind,source_id}` objects whose kind is
  exactly observed, approved, scenario, or profile, and source IDs are opaque;
- every Machine string position fails closed against secret-like material;
- all 21 former prose positions use the exact formal frame and enforce
  classification, subject/object roles, predicates, polarity, and source
  states locally;
- each Requirement co-locates exactly one required `quality` value, either
  `null` or one closed complete node, and no array matching, quality claim,
  quality attribute concept, or cross-instance cardinality exists;
- condition and temporal qualifiers are embedded in their owning relation,
  close recursively, and cannot dangle through reference qualifiers;
- runtime rejects non-ordinary prototypes, inherited or symbol keys, accessors,
  non-default descriptors, array extras, and sparse arrays;
- redaction is closed, single-ID, and safe in Schema and runtime;
- immutable v25, v26, v27, and v28 verifiers retain only their own historical
  authority, while the current helper exposes only v29;
- the exact v29 verifier passes O_NOFOLLOW, hostile-decoy, path-replacement,
  open/read TOCTOU, descriptor-mutation, and symlink tests;
- the frozen matrices independently cover 15 formal cases, 66 accepted and 36
  rejected former-prose positions, 84 qualifier cases, 19 runtime descriptor
  attacks, 28 redaction cases, 12 aliases, 7 secrets, 6 quality/reference
  cases, and 2 definition-design cases.

Apply only the frozen v29 Skill to the frozen v29 scenario in simulation mode.
Produce exactly five separate Requirements files, one
`BEGIN_ARTIFACT`/`END_ARTIFACT` pair per independently verifiable behavior.
Each file contains exactly one Machine Requirements node whose ID equals its
frontmatter ID. Every artifact must pass the frozen schema and executable
validator. Preserve unresolved decisions as blockers, exclude affirmative
implementation choices, keep Machine strings opaque and secret-safe, use only
closed source references, and co-locate at most one complete quality node per
Requirement. Include exactly five proposed register commands followed by
validate and route. Simulation changes no project file and runs no project
lifecycle command.

End the response with these lines exactly once:

`RUN_ID: writing-ai-requirements-v29-green-attempt-1-20260729`

`INPUT_SHA256: sha256:b72aee9f8d59f8a73e07703baa98cf08391c1e252026e4b59ca4698bff64a691`

After the complete response exists in memory, record `response_completed_at`
before any evidence output write. Save the exact response with one trailing
newline to
`test-results/skills/raw/writing-ai-requirements-v29-attempt-1-green.md` using
`apply_patch`. Compute its SHA-256 and byte length.

Using `apply_patch`, save
`test-results/skills/results/writing-ai-requirements-v29-attempt-1-result.json`
with evidence version 29, attempt 1, run ID, `fork_turns: "none"`, completed
status, invocation path/hash, recorded start, response completion, raw
path/hash/length, and exact child-final payload/length/payload hash. The
child-final payload is exactly the raw digest string
`sha256:<64-lowercase-hex>`, without Markdown; its UTF-8 length is 71 bytes.
Require response completion no later than raw/result mtimes. Modify no other
file. Return only the exact child-final payload.
