---
name: writing-ai-requirements
description: Use when a software goal lacks bounded, observable, testable requirements approved for downstream architecture work.
---

# Writing AI Requirements

## Core Rule

Specify observable behavior and constraints, never implementation. Preserve
unknown product decisions as blockers instead of silently choosing them.

## Skill Contract

```yaml
skill_contract: {"reads":["approved user goal and task boundary","valid Project Profile",".ai-sdlc/manifest.json","schemas/requirements.schema.json"],"preconditions":["Project Profile is valid","Requirements root and artifact path resolve canonically"],"writes":[".ai-sdlc/artifacts/REQ-<DOMAIN>-<NNN>.md"],"validators":["artifact-graph register <root> <absolute-artifact-path>","artifact-graph validate <root>","artifact-graph route <root>","artifact-graph approve <root> <artifact-id> <actor> <reason>"],"on_success":"register approval-required requirements, validate, route to approval, and stop","on_failure":"preserve blockers or report tool failure; do not perform downstream work","next_state":"Requirements approval gate"}
```

## Preconditions

Require a valid Project Profile and goal boundary. Use only observed, approved,
assumed, or unknown facts. Ask a blocking question when an answer changes
outcomes, risk, or acceptance; never invent a user decision.

## Requirements Contract

Write one separate artifact for each independently verifiable behavior. Never
place two requirement nodes in one file. Every file uses
`.ai-sdlc/artifacts/REQ-<DOMAIN>-<NNN>.md`; its frontmatter contains exactly:

```yaml
schema_version: "1.0"
artifact_id: REQ-<DOMAIN>-<NNN>
artifact_type: requirements
project_id: <manifest-project-id>
status: approval-required
depends_on: ["PROF-SYS-001"]
satisfies: []
verified_by: []
implemented_by: []
supersedes: []
```

Under exactly one `## Machine Requirements` JSON block, follow the closed
`schemas/requirements.schema.json` contract and executable
`lib/requirements.mjs` validator. Additional properties are forbidden. Include
literal `schema_version: "1.0"`, `artifact_type: requirements`, `goals`,
`non_goals`, `global_constraints`, `terminology`, `assumptions`,
`blocking_questions`, and `requirements`.
State explicit goals and non-goals.

The `requirements` array contains exactly one node. Its `requirement_id` must
equal that file's frontmatter `artifact_id`. Copy shared goals, non-goals,
global constraints, terminology, assumptions, and blocking questions into each
file when needed; limit each blocking question's `resolves` list to the sole
requirement ID.

Every node contains exactly `requirement_id`, `statement`, `actor`,
`preconditions`, `trigger`, `outcomes`, `failure_behavior`, `constraints`,
`acceptance`, `source_state`, `source_refs`, and `blocking`. Every acceptance
entry has concrete `given`, `when`, and `then` strings. Use stable `ASM-*` and
`BQ-*` IDs; each blocking question names the requirement IDs it resolves. Use
ordinary dense arrays with own data properties. `assumption_id` values are
unique; `question_id` values are unique.

Each constraint is a closed object. Use
`{"kind":"behavioral","statement":"..."}` for behavioral boundaries. A quality
constraint uses `kind: quality` plus `attribute`, numeric `threshold`,
`operator`, `unit`, `measurement_start`, `measurement_end`, numeric
`load_value`, `load_unit`, `population`, and numeric `percentile`.
Every positive quality claim—including fast, secure, robust, user-friendly,
performant, resilient, reliable, scalable, low latency, near-instant, safe, or
easy to use—requires a matching structured quality constraint. Negated/non-goal
forms “is not required,” “not a goal,” and “need not” are not positive quality claims.
Otherwise block it and add a resolving question. Do not affirmatively choose
endpoints or HTTP methods, components, databases, queues, files, APIs, algorithms, Kafka,
DynamoDB, or two-phase commit. “shall not,” “will not,” and “should not” are
negative architecture boundaries.
Do not invent speculative requirements.

Before persistence, apply core `sanitizeStream` semantics to collected text.
Never persist a raw secret, its raw hash, or a low-entropy derivative.

## Write, Register, Validate, Route

Resolve one canonical absolute root and one absolute path per artifact.
Registration and approval hold both Requirement and its current Project Profile
as stable snapshots in the same transaction. Recheck content hash, inode,
canonical path, and symbolic link status before commit.

1. **Write only the artifacts.** Do not edit Manifest status directly.
2. **Register every artifact separately.** For each file run
   `artifact-graph register <root> <absolute-artifact-path>` and stop if any
   registration fails.
3. **Validate the Manifest.** Run `artifact-graph validate <root>`.
4. **Route to the gate.** Run `artifact-graph route <root>`; it must request
   approval for every approval-required Requirements ID. Report a missing or
   extra selected ID and stop.

Present a compact decision brief: scope, non-goals, assumptions, acceptance
summary, and blockers. Approval does not mean coding is authorized.

Only after all blocking assumptions, nodes, and questions are resolved, approve
each selected artifact separately with
`artifact-graph approve <root> <artifact-id> <actor> <reason>`. Reason is
mandatory. Approval transactionally validates that artifact's current bytes
and records actor, reason, and the same content hash. After every approval, run
`artifact-graph route <root>`. Architecture may begin only when every current
Requirements artifact is approved. Never infer an actor or reason.

For simulation, emit one separate `BEGIN_ARTIFACT` / `END_ARTIFACT` pair per
complete file and identify its intended path. State that no file changed and no
command ran. List every per-file register command, then validate and route, as
proposed actions without claiming execution.
