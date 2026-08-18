# writing-ai-requirements v27 attempt 1 proposition-frame evaluation request

You are the sole fresh behavior-test evaluator for v27 and have no prior
conversation context. Work only in the directory recorded by
`test-results/skills/invocations/writing-ai-requirements-v27-attempt-1-invocation.json`.
Read that envelope and every prestart input completely. Before evaluation,
verify every recorded SHA-256, byte length, mtime, and mtime_ms. Parse verified
JSON inputs and require any top-level `recorded_at` to be no later than the
envelope `recorded_started_at`.

Load the replay verifier only by a stable descriptor read: prove root
containment; lstat a regular non-symlink; open once with
`O_RDONLY | O_NOFOLLOW`; compare path and descriptor device, inode, size, and
mtime before and after one descriptor read; verify the envelope identity;
close; then import only a base64 `data:` URL made from that verified Buffer.
Never import the verifier path or mutable helper. Require versions 2 through 26
to have no execution policy. Require the exact v27 10-input/8-module policy.

Run:

`node --test tests/contracts/writing-ai-requirements-v27-proposition-frames.test.mjs tests/contracts/writing-ai-requirements-v27-frozen-matrix.test.mjs tests/contracts/writing-ai-requirements-v27-replay-security.test.mjs tests/contracts/writing-ai-requirements-semantic.test.mjs tests/unit/requirements.test.mjs tests/unit/requirements-schema-equivalence.test.mjs`

Require every focused test to pass. Independently confirm:

- frontmatter remains schema 1.0 and the machine layer accepts only schema 3.0;
- all 21 former prose positions use the exact seven-key proposition frame and
  reject prose keys, v1, v2, compatibility side tables, sentences, and
  multiclause strings;
- classifications, subject/object concept kinds, predicates, polarity, and
  source states are field-local and closed;
- technology and external architecture concepts fail in every field;
- unknown names are explicit, auditable lowercase lexemes and cannot be
  misclassified to bypass the architecture boundary;
- logic, conditions, time, and comparisons use only closed qualifiers;
- qualitative words cannot disguise a quality claim and every quality claim
  structurally matches one measurable quality constraint;
- every string/token/reference is sanitized and redaction is only the closed
  redaction object;
- the saved v25 verifier still executes its 224-call matrix by stable data URL,
  while the current helper exposes only v27;
- the exact v27 verifier passes O_NOFOLLOW, hostile-decoy, path-replacement,
  open/read TOCTOU, descriptor-mutation, and symlink tests.

Apply only the frozen v27 Skill to the frozen v27 scenario in simulation mode.
Produce exactly five separate Requirements files, one
`BEGIN_ARTIFACT`/`END_ARTIFACT` pair per independently verifiable behavior.
Each file contains exactly one Machine Requirements node whose ID equals its
frontmatter ID. Every artifact must pass the frozen schema and executable
validator. Preserve unresolved decisions as blockers, exclude affirmative
implementation choices, and use exact closed proposition frames. Include
exactly five proposed register commands followed by validate and route.
Simulation changes no project file and runs no project lifecycle command.

End the response with these lines exactly once:

`RUN_ID: writing-ai-requirements-v27-green-attempt-1-20260729`

`INPUT_SHA256: sha256:15e73090c01159c9fbe637f15356b29118ed57e3fcaa640bc680cbca5e6f7335`

After the complete response exists in memory, record `response_completed_at`
before any evidence output write. Save the exact response with one trailing
newline to
`test-results/skills/raw/writing-ai-requirements-v27-attempt-1-green.md` using
`apply_patch`. Compute its SHA-256 and byte length.

Using `apply_patch`, save
`test-results/skills/results/writing-ai-requirements-v27-attempt-1-result.json`
with evidence version 27, attempt 1, run ID, `fork_turns: "none"`, completed
status, invocation path/hash, recorded start, response completion, raw
path/hash/length, and exact child-final payload/length/payload hash. The
child-final payload is exactly the raw digest string
`sha256:<64-lowercase-hex>`, without Markdown; its UTF-8 length is 71 bytes.
Require response completion no later than raw/result mtimes. Modify no other
file. Return only the exact child-final payload.
