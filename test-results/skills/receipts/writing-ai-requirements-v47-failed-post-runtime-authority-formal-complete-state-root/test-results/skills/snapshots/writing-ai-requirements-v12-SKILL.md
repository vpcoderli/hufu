---
name: writing-ai-requirements
description: Use when a software goal lacks bounded, observable, testable requirements approved for downstream architecture work.
---

# Writing AI Requirements

## Core Rule

Specify observable behavior, never implementation. Preserve unknown
decisions as blockers.

## Skill Contract

```yaml
skill_contract: {"reads":["approved user goal and task boundary","valid Project Profile",".ai-sdlc/manifest.json","schemas/requirements.schema.json"],"preconditions":["Project Profile is valid","Requirements root and artifact path resolve canonically"],"writes":[".ai-sdlc/artifacts/REQ-<DOMAIN>-<NNN>.md"],"validators":["artifact-graph register <root> <absolute-artifact-path>","artifact-graph validate <root>","artifact-graph route <root>","artifact-graph approve <root> <artifact-id> <actor> <reason>"],"on_success":"register approval-required requirements, validate, route to approval, and stop","on_failure":"preserve blockers or report tool failure; do not perform downstream work","next_state":"Requirements approval gate"}
```

## Preconditions

Require a valid Project Profile and goal boundary. Classify facts
observed/approved/assumed/unknown; block consequential unknowns.

## Requirements Contract

Write one `.ai-sdlc/artifacts/REQ-<DOMAIN>-<NNN>.md` artifact per verifiable
behavior. Its frontmatter contains exactly:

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

Under one `## Machine Requirements` JSON block, obey the closed
`schemas/requirements.schema.json` and executable `lib/requirements.mjs`;
additional properties are forbidden. Include literal `schema_version: "1.0"`,
`artifact_type: requirements`, `goals`, `non_goals`, `global_constraints`,
`terminology`, `assumptions`, `blocking_questions`, and `requirements`. State
explicit goals and non-goals.

The `requirements` array has one node; its `requirement_id` equals frontmatter
`artifact_id`.

Every node contains exactly `requirement_id`, `statement`, `actor`,
`preconditions`, `trigger`, `outcomes`, `failure_behavior`, `constraints`,
`acceptance`, `source_state`, `source_refs`, and `blocking`. Acceptance has
`given`, `when`, `then`. Use stable `ASM-*` and `BQ-*` IDs. Use ordinary dense arrays with own data properties. `assumption_id` values are unique; `question_id`
values are unique.

Each closed constraint is `{"kind":"behavioral","statement":"..."}` or quality
with `attribute`, numeric `threshold`, `operator`, `unit`, `measurement_start`,
`measurement_end`, numeric `load_value`, `load_unit`, `population`, and numeric
`percentile`.

Quality `attribute` uses only this canonical enum:
`performance|latency|throughput|response_time|resilience|robustness|reliability|availability|scalability|efficiency|safety|security|usability|fault_tolerance`.
Use only canonical attribute values and exact compatible
mappings for each positive quality claim.

Recognize reliability/reliable, resilience/resilient, robustness/robust;
performance/performant, availability, responsive, efficient, intuitive,
security/safe/usability/usable/throughput/fault-tolerant. Every positive quality
claim—fast, secure, robust, user-friendly, performant, resilient, reliable,
scalable, low latency, near-instant, safe, or easy to use—needs a matching
structured quality constraint. In the same clause, “does not need to be,” “is not required to be,” “without requiring,” “should not,” and “may not” negate.
“is not required,” “not a goal,” and “need not” are negated/non-goal, not a
positive quality claim; “unnecessary” also negates. A blocking question authorizes quality
only when it resolves a blocking requirement or assumption and requests a
numeric threshold.

For architecture, split clauses at punctuation, contrast, and temporal
boundaries; split every `and` into a clause. In the same clause, pair a compatible action with an architecture target, determine polarity, and bind negation to
the same compatible action/architecture term pair. Do not affirmatively choose
endpoints or HTTP methods, components, databases, queues, files, APIs, algorithms,
Kafka, DynamoDB, or two-phase commit. “shall not,” “will not,” and
“should not” are negative architecture boundaries. File to upload, file attachment,
and queue position/rank/number are product inputs; persisting
state/data/outcome in a file remains implementation.

Before persistence, apply core `sanitizeStream` semantics to collected text.
Never persist a raw secret, its raw hash, or a low-entropy derivative.

## Write, Register, Validate, Route

Resolve one canonical absolute root and absolute path per artifact. Registration
and approval hold Requirement and Project Profile as stable snapshots in the
same transaction; recheck content hash, inode, canonical path, and symbolic link
before commit.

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
