---
name: designing-ai-increment
description: Use when the router explicitly returns invoke-skill with next_skill designing-ai-increment.
---

# Designing AI Increment

## Entry and Core Rule

Enter only when the router result has `action: invoke-skill` and
`next_skill: designing-ai-increment`; its selected IDs, path, and
diagnostics are authoritative. Reject direct or inferred entry. For a
missing artifact, allocate a new stable artifact ID and path; for a draft or
stale artifact, preserve the router-selected artifact ID and path.

Use only the projector-issued context receipt from `artifact-graph context
<root> designing-ai-increment`. It binds the current ready Project Profile
and the approved increment-intent this design targets to their complete
Markdown hashes. Reject caller-supplied artifact maps, record indexes,
hashes, approval arrays, or reconstructed contexts, even when synchronized.
Never turn convention, plausible code, or informal session statements into
evidence.

This contract is identical in Codex, Claude, and Gemini; adapters translate
invocation only and cannot change evidence, identity, relationships, or
gates. No skill approves its own gated artifact. Do not edit product
source, execute a plan, deploy, or write code.

## Skill Contract

```yaml
skill_contract: {"reads":["projector-issued authoring context receipt from <absolute-artifact-graph> context <root> designing-ai-increment"],"preconditions":["context route invokes designing-ai-increment","context Manifest revision and etag remain current","root and artifact path resolve canonically","upstream increment-intent is approved"],"writes":[".ai-sdlc/artifacts/DSN-<AAA>-<NNN>.md"],"validators":["<absolute-artifact-graph> register <root> <absolute-artifact-path>","<absolute-artifact-graph> validate <root>","<absolute-artifact-graph> route <root>"],"on_success":"write approval-required or blocked increment design, register, validate graph lifecycle, route, and stop","on_failure":"record blockers or tool failure and stop without downstream work","next_state":"router-controlled"}
```

## Interaction Protocol

Before authoring, run grilling frontier rounds exactly per the reference
contract's `## Interaction Protocol`: ask the whole open frontier each
round, numbered with a recommended answer; gather facts yourself; put every
decision to the user and wait; stop only when the frontier is empty and the
user confirms shared understanding. Enter every settled decision into the
Machine `decisions` array with provenance before registration.

## Increment Design Contract

Read [Increment Design Contract](references/increment-design-contract.md)
completely before authoring; obey every closed shape, cardinality,
path-safety, and coverage rule.

Write `.ai-sdlc/artifacts/DSN-<AAA>-<NNN>.md`. Its flat frontmatter holds
`schema_version: "1.0"`, routed `artifact_id`, `artifact_type:
increment-design`, manifest `project_id`, and computed `status`.
`depends_on` contains exactly the current ready Project Profile and the
approved increment-intent, in that order; `satisfies` contains exactly that
increment-intent's artifact ID. Invalidation of either upstream propagates
and marks this artifact stale.

Machine `upstream_refs` equals `depends_on` and binds each artifact's exact
current type, status, and content hash. `delta_scope` lists every file or
symbol write boundary this design authorizes; validate each `path` under
the closed path-safety rule set and ground each entry in the upstream
intent's probe evidence and acceptance criteria — never expand scope beyond
what that evidence supports.

Compile every intent acceptance into exactly one `red_bindings` entry: the
exact RED command, its nonzero `expected_exit_code`, and a single-line
`AI_SDLC_RED_OBSERVATION` canonical-JSON contract, observed against the
current repository before recording it. A generic crash or same-exit
failure is not RED. Acceptance and `red_bindings` cover each other by
bidirectional iff; a gap requires a matching `blocking_questions` entry.

Any path-safety, coverage, identity, or decision gap requires `status:
blocked`, never `approval-required`, and never approve. Only empty
`blocking_questions` plus fully grounded delta_scope and a red_binding for
every acceptance permits `status: approval-required`; otherwise use
`status: blocked`. Visible prose must agree with exactly one closed JSON
object under `## Machine Increment Design`.

## Register, Validate, Route, Stop

Resolve root, artifact path, and launcher to canonical absolute paths.
Write only the computed-status artifact; never edit Manifest status.
Register it, run `artifact-graph validate`, route after validation, and
stop. Graph validation checks only graph and lifecycle integrity; it does
not prove Machine Increment Design content-schema validity. Apply the
reference contract yourself and fail closed.

Use only `context`, `register`, `validate`, and `route`; never `approve` —
approval is the user's separate action, not this skill's. Never write,
edit, or execute product source, tests, or configuration, and never
materialize a plan. Never fabricate a RED observation or run a command
outside the registered repository. Only a later router call may advance;
do no downstream work.
