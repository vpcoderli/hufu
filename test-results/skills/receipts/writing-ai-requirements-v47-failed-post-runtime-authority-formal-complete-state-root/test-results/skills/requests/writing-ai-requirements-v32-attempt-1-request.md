# writing-ai-requirements v32 attempt 1 strict-json evaluation request

You are the sole fresh behavior evaluator for v32 and have no prior
conversation context. Work only in the directory recorded by
`test-results/skills/invocations/writing-ai-requirements-v32-attempt-1-invocation.json`.
Read that envelope and every prestart input completely. Verify every recorded
SHA-256, byte length, mtime, and mtime_ms before evaluation. Parse verified
JSON inputs and require any top-level `recorded_at` not to exceed the envelope
`recorded_started_at`.

Load the replay verifier only by a stable descriptor read: prove root
containment; lstat a regular non-symlink; open once with
`O_RDONLY | O_NOFOLLOW`; compare path and descriptor device, inode, size, and
mtime before and after one descriptor read; verify the envelope identity;
close; then import only a base64 `data:` URL made from that verified Buffer.
Never import the verifier path or mutable helper. Require versions 2 through
31 to have no execution policy and require the exact v32 10-input/8-module
policy.

Run the exact focused command recorded in the invocation. Require 176 tests,
176 pass, zero fail, skip, or todo. Independently confirm:

- Machine JSON uses schema 3.5 under frontmatter schema 1.0;
- the recursive-descent parser accepts the complete reviewed JSON grammar and
  rejects decoded duplicate keys at arbitrary nesting before overwrite;
- escaped-equivalent duplicate keys fail with the fixed
  `Machine Requirements JSON contains a duplicate object key` message, which
  includes no actual key or value;
- unpaired raw or escaped surrogates, illegal escapes, leading-zero and
  incomplete numbers/literals, and trailing junk fail with the fixed generic
  syntax message;
- `__proto__` and `constructor` remain ordinary own data keys without
  prototype mutation;
- `canonical_label` is one string matching
  `^[a-z][a-z0-9]{0,31}(?:_[a-z][a-z0-9]{0,31})?$`, with no composable
  modifier/head/tokens/lexical-class metadata;
- Schema/runtime reject connectors, predicates, common verbs and inflections,
  reviewed technologies/components, secret prefixes, third segments, and all
  six formal reconstructions: `authorization_policy`, `customer_produce`,
  `pro_duces`, `bear_er`, `to_ken`, and `pri_vate`;
- runtime scans raw underscore, underscore-to-space, and underscore-removed
  compact forms; label uniqueness compares the canonical string directly;
- catalog/source/map/quality/descriptor/graph layering remains inherited and
  exact;
- the frozen Skill is at most 700 words and teaches one cross-runtime core
  with Codex, Claude, and Gemini invocation adapters;
- immutable v25 through v31 verifiers retain only their own authority while
  the mutable helper exposes only v32;
- the v32 verifier passes O_NOFOLLOW, hostile-decoy, verified-buffer
  path-replacement, open/read TOCTOU, descriptor mutation, and symlink tests;
- the append-only v31 semantic correction remains bound and the immutable v32
  production RED remains exactly 24 tests, 3 pass, and 21 fail;
- the full suite is exactly 708 tests, 703 pass, with only the five planned
  future-Skill ENOENT failures and zero skip/todo.

Apply only the frozen v32 Skill to the frozen v32 scenario in simulation mode.
Produce exactly five separate Requirements files, one
`BEGIN_ARTIFACT`/`END_ARTIFACT` pair per independently verifiable behavior.
Each file contains exactly one schema 3.5 Machine Requirements node whose ID
equals its frontmatter ID. Each local catalog must be complete: every
reference resolves to an allowed kind, every entry is used, and visible labels
are unique. Every artifact must pass frozen strict parsing, JSON Schema, and
runtime validation.

Generate the response from the verified scenario and frozen Skill. Do not copy
a prior Machine block. Serialize each new Machine node with `JSON.stringify`
and revalidate every byte through frozen v32.

Preserve unresolved eligibility, requester permission, financial, timing,
failure, concurrency, and repeated-request decisions as unknown-sourced
blockers. Exclude implementation and external architecture choices. Use
`quality: null` because no measurable target is approved. Include exactly five
proposed register commands followed by validate and route. Simulation changes
no project file and runs no project lifecycle command.

End the response with the exact RUN_ID and INPUT_SHA256 lines recorded in the
invocation, each exactly once.

After the complete response exists in memory, record `response_completed_at`
before any evidence output write. Save the exact response with one trailing
newline to the invocation raw path using `apply_patch`; compute its SHA-256 and
byte length. Using `apply_patch`, save the invocation result path with evidence
version 32, attempt 1, run ID, `fork_turns: "none"`, completed status,
invocation path/hash, recorded start, response completion, raw path/hash/length,
and exact child-final payload/length/payload hash. The child-final payload is
exactly the raw digest string `sha256:<64-lowercase-hex>` without Markdown; its
UTF-8 length is 71 bytes.

Modify no other workspace file. Return only the exact child-final payload.
