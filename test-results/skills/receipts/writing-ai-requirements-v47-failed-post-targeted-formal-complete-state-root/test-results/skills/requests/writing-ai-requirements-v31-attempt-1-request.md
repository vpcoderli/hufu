# writing-ai-requirements v31 attempt 1 strict-json evaluation request

You are the sole fresh behavior evaluator for v31 and have no prior
conversation context. Work only in the directory recorded by
`test-results/skills/invocations/writing-ai-requirements-v31-attempt-1-invocation.json`.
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
30 to have no execution policy and require the exact v31 10-input/8-module
policy.

Run the exact focused command recorded in the invocation. Require 179 tests,
179 pass, zero fail, skip, or todo. Independently confirm:

- Machine JSON uses schema 3.4 under frontmatter schema 1.0;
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
- `canonical_label` is exactly `{modifier:null|string,head:string}`, with one
  required noun head and at most one noun/adjective modifier;
- Schema/runtime reject connectors, predicates, common verbs, reviewed
  technologies/components, secret prefixes, three tokens, `rabbit` plus `mq`,
  and `bearer` plus a following token;
- runtime scans visible-space, underscore, and compact label forms and label
  uniqueness uses visible modifier/head only;
- catalog/source/map/quality/descriptor/graph layering remains inherited and
  exact;
- the frozen Skill is at most 700 words and teaches one cross-runtime core
  with Codex, Claude, and Gemini invocation adapters;
- immutable v25 through v30 verifiers retain only their own authority while
  the mutable helper exposes only v31;
- the v31 verifier passes O_NOFOLLOW, hostile-decoy, verified-buffer
  path-replacement, open/read TOCTOU, descriptor mutation, and symlink tests;
- the corrected stable v30 RED rebound remains exactly 6/2/4 and the immutable
  v31 production RED remains exactly 7/2/5;
- the full suite has only the five planned future-Skill ENOENT failures and
  zero skip/todo.

Apply only the frozen v31 Skill to the frozen v31 scenario in simulation mode.
Produce exactly five separate Requirements files, one
`BEGIN_ARTIFACT`/`END_ARTIFACT` pair per independently verifiable behavior.
Each file contains exactly one schema 3.4 Machine Requirements node whose ID
equals its frontmatter ID. Each local catalog must be complete: every
reference resolves to an allowed kind, every entry is used, and visible labels
are unique. Every artifact must pass frozen strict parsing, JSON Schema, and
runtime validation.

You may use the immutable v30 exact-five raw only as a semantic seed after
verifying its aggregate identity. If used, transform each label into the fixed
v31 form, set schema 3.4, serialize with `JSON.stringify`, and revalidate every
byte through frozen v31. Never copy an unvalidated Machine block.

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
version 31, attempt 1, run ID, `fork_turns: "none"`, completed status,
invocation path/hash, recorded start, response completion, raw path/hash/length,
and exact child-final payload/length/payload hash. The child-final payload is
exactly the raw digest string `sha256:<64-lowercase-hex>` without Markdown; its
UTF-8 length is 71 bytes.

Modify no other workspace file. Return only the exact child-final payload.
