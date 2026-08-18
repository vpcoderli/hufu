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

Require a valid Project Profile and the user's goal and boundary. Read only
observed, approved, assumed, or unknown facts. Ask a blocking question when an
answer changes observable outcomes, risk, or acceptance; never convert absence
into a user decision.

## Requirements Contract

Write one artifact whose frontmatter is exactly the core fields:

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

Create one stable `REQ-<DOMAIN>-<NNN>` node per independently verifiable
behavior. Every node contains exactly `requirement_id`, `statement`, `actor`,
`preconditions`, `trigger`, `outcomes`, `failure_behavior`, `constraints`,
`acceptance`, `source_state`, `source_refs`, and `blocking`. Every acceptance
entry has concrete `given`, `when`, and `then` strings. Use stable `ASM-*` and
`BQ-*` IDs; each blocking question names the requirement IDs it resolves.

Replace fast, secure, robust, and user-friendly with a threshold, unit,
measurement boundary, and load where applicable; otherwise set the affected
node blocking and add a resolving question.
Do not choose components, databases, queues, files, APIs, or algorithms.
Do not invent speculative edge cases as requirements.

Before persistence, apply core `sanitizeStream` semantics to collected text.
Never persist a raw secret, its raw hash, or a low-entropy derivative.

## Write, Register, Validate, Route

Resolve one canonical absolute root and absolute artifact path.

1. **Write only the artifact.** Do not edit Manifest status directly.
2. **Register the artifact.** Run
   `artifact-graph register <root> <absolute-artifact-path>`.
3. **Validate the Manifest.** Run `artifact-graph validate <root>`.
4. **Route to the gate.** Run `artifact-graph route <root>`; it must stop with
   the Requirements approval action. Report any different action and stop.

Present a compact decision brief: scope, non-goals, assumptions, acceptance
summary, and blockers. Approval does not mean coding is authorized.

Only after all blocking assumptions, blocking nodes, and blocking questions are
resolved and explicit approval names the current content, run
`artifact-graph approve <root> <artifact-id> <actor> <reason>`. This capability
records actor, reason, and current content hash. Then run
`artifact-graph route <root>` and follow its returned action. Never infer an
actor or approval reason.

For simulation, delimit the complete proposal with `BEGIN_ARTIFACT` and
`END_ARTIFACT`; state that no file changed and no command ran. List the exact
commands as proposed actions without claiming execution.
