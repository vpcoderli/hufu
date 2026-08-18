# writing-ai-requirements v37 attempt 1 fixed-policy-error evaluation request

You are the sole fresh behavior evaluator for v37 and have no prior
conversation context. Work only in the directory recorded by
`test-results/skills/invocations/writing-ai-requirements-v37-attempt-1-invocation.json`.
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
36 to have no execution policy and require the exact v37 10-input/8-module
policy. Verify the two generation-source identities separately.

Run the exact focused command recorded in the invocation. Require 114 tests,
114 pass, and zero fail, skip, or todo. Run `npm test`
and require exactly 910 tests, 905 pass, and the five planned future-Skill
ENOENT failures only, with
zero unexpected failures, skip, or todo. Independently confirm:

- Machine JSON uses schema 3.7 under frontmatter schema 1.0;
- the recursive-descent parser accepts the complete reviewed JSON grammar and
  rejects decoded duplicate keys at arbitrary nesting before overwrite;
- escaped-equivalent duplicate keys fail with the fixed
  `Machine Requirements JSON contains a duplicate object key` message, which
  includes no actual key or value;
- a 100,000,000-slot sparse array fails safely in a 32 MiB child without OOM,
  while JSON enforces 1,048,576 bytes, depth 64, 50,000 nodes, and 10,000
  entries per container;
- every blocking-question `resolves` target is unique and closes over the
  current Requirement plus existing assumptions;
- `canonical_label` is one string matching
  `^[a-z][a-z0-9]{0,31}(?:_[a-z][a-z0-9]{0,31})?$`, with no composable
  modifier/head/tokens/lexical-class metadata;
- one versioned policy source deterministically generates the Schema/runtime
  blocks and both embed its exact SHA-256;
- before reading policy values, root, override map, and each override are
  ordinary nonarray objects whose `Reflect.ownKeys` exactly match the reviewed
  string keys with no symbols, and every reviewed property is an enumerable
  data descriptor;
- non-enumerable keys, symbol keys, and accessors are rejected at all three
  policy layers; hostile getters are invoked zero times;
- all nine policy-root, override-map, and single-override structural messages
  are fixed and single-line; no message contains a hostile string key, symbol
  description, or value, including `SECRET_TOKEN` or forged log content;
- null, arrays, strings, and numbers at the override-map boundary fail through
  the fixed helper error instead of a native `TypeError`;
- policy parsing rejects decoded duplicates, unknown root/override keys, empty
  core arrays, unknown override bases, and every reviewed base lacking a
  complete explicit override;
- no regular or unknown-verb morphology fallback exists; `stop`, `run`, and
  `plan` without overrides fail, while complete audited
  `stops/stopped/stopping`, `runs/ran/running`, and
  `plans/planned/planning` overrides generate safely;
- the reviewed verb bases and exact overrides generate base, third-person,
  past, and gerund forms, including `produced`, `producing`, `reported`,
  `reporting`, `deleted`, `deleting`, `accepted`, `accepting`, and unseen
  reviewed controls;
- the closed reviewed technology set includes the v18-v32 union and all
  Redpanda, Firestore, Elasticsearch, Snowflake, and Terraform compact and
  underscore aliases;
- the closed reviewed secret-family set includes `ghp`, `xoxb`, `akia`,
  `skproj`, `openai`, `bearer`, `basic`, `private`, `key`, `token`,
  `password`, and `credential`;
- production and Skill honestly make no claim to recognize arbitrary unlisted
  technologies, verbs, or secret formats;
- every catalog entry has `source_state: "approved"` and a nonempty
  `source_refs` array containing at least one approved/APR reference, while
  unknown product semantics remain unknown-sourced frames and blockers;
- Schema/runtime reject observed or assumed catalog labels and approved labels
  backed only by scenario references, while approved APR labels and arbitrary
  closed-policy controls remain valid;
- catalog/source/map/quality/descriptor/graph layering remains inherited and
  exact;
- the frozen Skill is exactly 698 words and teaches one cross-runtime core
  with Codex, Claude, and Gemini invocation adapters;
- the Skill explicitly teaches `Reflect.ownKeys`, `enumerable data
  descriptors`, and that `symbols, non-enumerable keys, and accessors fail
  before value reads`;
- immutable v25 through v36 verifiers retain only their own authority while
  the mutable helper exposes only v37;
- the historical v36 frozen matrix obtains its v36 generator and policy only
  from the self-contained v37 archive, never from mutable production;
- v37 replay passes O_NOFOLLOW, hostile-decoy, verified-buffer
  path-replacement, open/read TOCTOU, descriptor mutation, and symlink tests;
- append-only v31/v32/v33/v34/v35/v36 successor corrections remain bound and
  immutable historical evaluator outputs remain unchanged;
- the self-contained archive independently replays immutable v35 production
  RED as exactly 8 tests, 5 pass, and 3 fail;
- the self-contained hostile own-key archive independently replays production
  RED as exactly 10 tests, 1 pass, and 9 fail;
- the self-contained v37 fixed-error archive independently replays immutable
  production RED as exactly 20 tests, 1 pass, and 19 fail;
- the pre-evaluator full suite is exactly 909 tests, 904 pass, with only the
  five planned future-Skill ENOENT failures and zero skip/todo.

Apply only the frozen v37 Skill to the frozen v37 scenario in simulation mode.
Produce exactly five separate Requirements files, one
`BEGIN_ARTIFACT`/`END_ARTIFACT` pair per independently verifiable behavior.
Each file contains exactly one schema 3.7 Machine Requirements node whose ID
equals its frontmatter ID. Each local catalog must be complete: every
reference resolves to an allowed kind, every entry is used, and visible labels
are unique. Every catalog entry must use approved/APR label provenance. Every
artifact must pass frozen strict parsing, JSON Schema, and runtime validation.

Generate the response from the verified scenario and frozen Skill. Do not copy
a prior Machine block. Serialize each new Machine node with `JSON.stringify`
and revalidate every byte through frozen v37.

Preserve unresolved eligibility, requester permission, financial, timing,
failure, concurrency, and repeated-request decisions as unknown-sourced
frames and blockers. Exclude implementation and external architecture choices.
Use `quality: null` because no measurable target is approved. Include exactly
five proposed register commands followed by validate and route. Simulation
changes no project file and runs no project lifecycle command.

End the response with the exact RUN_ID and INPUT_SHA256 lines recorded in the
invocation, each exactly once.

After the complete response exists in memory, record `response_completed_at`
before any evidence output write. Save the exact response with one trailing
newline to the invocation raw path using `apply_patch`; compute its SHA-256 and
byte length. Using `apply_patch`, save the invocation result path with evidence
version 37, attempt 1, run ID, `fork_turns: "none"`, completed status,
invocation path/hash, recorded start, response completion, raw path/hash/length,
and exact child-final payload/length/payload hash. The child-final payload is
exactly the raw digest string `sha256:<64-lowercase-hex>` without Markdown; its
UTF-8 length is 71 bytes.

Modify no other workspace file. Return only the exact child-final payload.
