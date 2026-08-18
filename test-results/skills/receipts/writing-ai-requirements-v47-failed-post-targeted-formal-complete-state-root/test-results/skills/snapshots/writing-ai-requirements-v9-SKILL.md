---
name: writing-ai-requirements
description: Use when a software goal lacks bounded, observable, testable requirements approved for downstream architecture work.
---

# Writing AI Requirements

## Core Rule

Specify observable behavior, never implementation. Preserve unknown product
decisions as blockers.

## Skill Contract

```yaml
skill_contract: {"reads":["approved user goal and task boundary","valid Project Profile",".ai-sdlc/manifest.json","schemas/requirements.schema.json"],"preconditions":["Project Profile is valid","Requirements root and artifact path resolve canonically"],"writes":[".ai-sdlc/artifacts/REQ-<DOMAIN>-<NNN>.md"],"validators":["artifact-graph register <root> <absolute-artifact-path>","artifact-graph validate <root>","artifact-graph route <root>","artifact-graph approve <root> <artifact-id> <actor> <reason>"],"on_success":"register approval-required requirements, validate, route to approval, and stop","on_failure":"preserve blockers or report tool failure; do not perform downstream work","next_state":"Requirements approval gate"}
```

## Preconditions

Require a valid Project Profile and goal boundary. Use observed, approved,
assumed, or unknown facts. Ask a blocker when an answer changes outcomes, risk,
or acceptance; never invent decisions.

## Requirements Contract

Write one artifact per independently verifiable behavior; never combine nodes.
Every file uses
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

The `requirements` array contains exactly one node. Its `requirement_id` equals
frontmatter `artifact_id`. Copy needed context; each
blocking question's `resolves` list names only the sole requirement ID.

Every node contains exactly `requirement_id`, `statement`, `actor`,
`preconditions`, `trigger`, `outcomes`, `failure_behavior`, `constraints`,
`acceptance`, `source_state`, `source_refs`, and `blocking`. Acceptance has
concrete `given`, `when`, and `then` strings. Use stable `ASM-*` and `BQ-*` IDs;
each blocking question names the requirement IDs it resolves. Use
ordinary dense arrays with own data properties. `assumption_id` values are
unique; `question_id` values are unique.

Each constraint is closed. Behavioral form is
`{"kind":"behavioral","statement":"..."}`. Quality form has `kind: quality`,
`attribute`, numeric `threshold`, `operator`, `unit`, `measurement_start`,
`measurement_end`, numeric `load_value`, `load_unit`, `population`, and numeric
`percentile`.

Recognize noun/adjective pairs: reliability/reliable, resilience/resilient,
robustness/robust; performance/performant, availability, responsive, efficient,
and intuitive. Every positive quality claim—including fast, secure, robust,
user-friendly, performant, resilient, reliable, scalable, low latency,
near-instant, safe, or easy to use—needs a matching structured quality constraint.
Determine negation in the same clause: “does not need to be,” “is not required to be,” “without requiring,” “should not,” and “may not.”
Negated/non-goal forms “is not required,” “not a goal,” and “need not” are not positive quality claims. Otherwise block.

For architecture, split text into clauses at punctuation, contrast, and temporal
boundaries. In the same clause, pair a compatible action with an architecture target, then determine polarity. Do not affirmatively choose endpoints or HTTP
methods, components, databases, queues, files, APIs, algorithms, Kafka,
DynamoDB, or two-phase commit. “shall not,” “will not,” and “should not” are
negative architecture boundaries. A “file to upload” or “file attachment”
denotes product inputs; writing state to a file remains implementation.

Before persistence, apply core `sanitizeStream` semantics to collected text.
Never persist a raw secret, its raw hash, or a low-entropy derivative.

## Write, Register, Validate, Route

Resolve one canonical absolute root and absolute path per artifact. Registration and
approval hold Requirement and Project Profile as stable snapshots in the same transaction.
Recheck content hash, inode, canonical path, and symbolic link
status before commit.

1. **Write only the artifacts.** Do not edit Manifest status directly.
2. **Register every artifact separately.** For each file run
   `artifact-graph register <root> <absolute-artifact-path>`; stop on failure.
3. **Validate the Manifest.** Run `artifact-graph validate <root>`.
4. **Route to the gate.** Run `artifact-graph route <root>`; it must request
   approval for every approval-required Requirements ID. Report a missing or
   extra selected ID and stop.

Present scope, non-goals, assumptions, acceptance, and blockers. Approval does
not mean coding is authorized.

After all blockers resolve, approve each selected artifact separately with
`artifact-graph approve <root> <artifact-id> <actor> <reason>`. Reason is
mandatory. Approval validates current bytes and records actor, reason, and the
same content hash. After every approval, run
`artifact-graph route <root>`. Architecture may begin only when every current
Requirements artifact is approved. Never infer an actor or reason.

For simulation, emit one separate `BEGIN_ARTIFACT` / `END_ARTIFACT` pair per
complete file and identify its intended path. State that no file changed and no
command ran. List every per-file register command, then validate and route, as
proposed actions without claiming execution.
