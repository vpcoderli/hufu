---
name: planning-ai-execution
description: Use when the router explicitly returns invoke-skill with next_skill planning-ai-execution.
---

# Planning AI Execution

## Entry and authority

Enter only for router output `action: invoke-skill` and
`next_skill: planning-ai-execution`. Preserve its selected Plan ID/path, or
allocate them once when absent. This skill is instruction-only and behaves the
same in Codex, Claude, and Gemini; adapters translate invocation only.

Consume the direct frozen result of public `createStableAuthoringContext` for
this skill. It derives ordered Projection v1 rows from full registered Markdown
with `projectRegisteredArtifact` and IDs with independent
`selectAuthoringUpstreamArtifactIds` phase policy. Reject a
clone, hand-built context, caller Manifest, projection receipt, source-byte,
hash, record, approval, or expected-upstream map. Validate every selected row,
semantic kind, exact full-Markdown content hash, type, effective status, and
order before validating the candidate Plan.

The public context executable authority defaults to closed `blocked`. A
`ready` Plan requires a separate, closed, issuer-authenticated
`ai-sdlc/executable-authority/1` receipt. Never invent an executable field in
Project Profile.

Every check also requires the exact closed receipt from the independent runtime
`ai-sdlc/prior-plan-mapping-authority/1` issuer. This prior-Plan mapping
authority is separate from both the public stable authoring context and
executable authority. `absent` confirms no registered prior Plan and permits
creation; `present` binds the current registered Plan ID/full-Markdown hash and
both directions of every Task `artifact_id`/`task_id` pair. The issuer accepts
one runtime-observed registered Plan receipt bound to the same public context,
parses its private full Markdown once, and jointly derives Plan ID, full-source
hash, and mappings. It has no split snapshot/source-byte API. Reject caller
priors, clones, candidate-equal snapshots, and self-signed receipts.

## Skill Contract

```yaml
skill_contract: {"reads":["router invoke-skill result","direct public stable authoring context","every ordered Projection v1 derived from full registered Markdown","closed executable-authority receipt","exact runtime-issued prior-Plan mapping authority receipt"],"preconditions":["router selected planning-ai-execution","artifact root and path are canonical","phase-selected projections are current"],"writes":[".ai-sdlc/artifacts/PLAN-<AAA>-<NNN>.md"],"validators":["<absolute-artifact-graph> register <root> <absolute-artifact-path>","<absolute-artifact-graph> validate <root>","<absolute-artifact-graph> route <root>"],"on_success":"register a blocked Plan then validate, route, and stop; or register a ready Plan, materialize its exact Task set, validate, route, and stop","on_failure":"record blockers or stop on authority/tool failure without executing work","next_state":"router-controlled executing-ai-plan or planning-ai-execution repair"}
```

## Execution Plan Contract

Read [Execution Plan Contract](references/execution-plan-contract.md) fully.
Emit one closed JSON object under `## Machine Execution Plan`. Derive dynamic
Requirement, execution-relevant DLD, and Test case domains from every selected
Projection v1 row. Task bindings are the exact upstream-order projection of all
artifacts named by Task refs and Evidence.

RED uses the projected real `Test case.command` and copies its exact
`Test case.red_observation`; its
`Test case.behavior_refs` lead through DLD Behavior ownership to exact Symbol and
File write authority. Commands use only the separate executable receipt.
Every distinct command projected by Task Test refs gets one exact verification replay.
Evidence fields are RFC 6901 pointers; approvals rely on the context issuer's
full Manifest approval-ledger validation. Enforce exact identities, acyclic Task DAG,
bidirectional coverage, exclusive-resource/write ordering, rollback, and
completion evidence. Every active PLAN/SRC/TSK/UNK suffix is within high-water;
retired IDs stay inactive. Paths reject all ASCII controls and all eight listed
Unicode separator confusables in the reference. Each Task owns a stable global
`artifact_id` paired one-to-one with local `task_id`; repairs preserve the pair,
while independently issued `present` prior-Plan authority permits deletion and
fresh pairs but forbids rebinding either old side. Dependencies and coverage
keep local IDs. Never execute tasks, edit product code/tests, install, migrate,
deploy, or approve.

Frontmatter uses schema `1.0`, routed identity, type `execution-plan`, project
ID, computed status, and all five relation arrays. `depends_on` equals the
context's full ordered artifact set; `satisfies` equals approved Requirements.
Machine upstreams repeat `depends_on` order and exact hashes. Any defect or
unavailable executable authority requires `blocked` with a valid blocker;
`ready` requires no blockers and complete authority.

## Register, validate, route, stop

Write only the Plan artifact. Resolve root, artifact path, and launcher to
absolute paths. For a blocked Plan: register, validate, route, then stop; never
call `materialize-plan`. For a ready Plan: register, call `materialize-plan`
for its exact Task set, validate, route, then stop. Graph validation proves
graph/lifecycle integrity, not Plan content semantics; apply this contract
first. Never mutate Manifest status directly.

Unavailable or caller-only authority is a blocked-Plan condition, not permission
to stop before authoring. Do not return a prose-only rejection: write the valid
blocked Plan with authority blockers, register, validate, route, and stop.
Only tool or path failure stops without that artifact.
