---
name: writing-ai-requirements
description: Use when a software goal lacks approved, testable requirements for architecture.
---

# Writing AI Requirements

## Core Rule

Specify behavior, not implementation; block unknowns.

## Skill Contract

```yaml
skill_contract: {"reads":["approved user goal and task boundary","valid Project Profile",".ai-sdlc/manifest.json","schemas/requirements.schema.json"],"preconditions":["Project Profile is valid","Requirements root and artifact path resolve canonically"],"writes":[".ai-sdlc/artifacts/REQ-<DOMAIN>-<NNN>.md"],"validators":["artifact-graph register <root> <absolute-artifact-path>","artifact-graph validate <root>","artifact-graph route <root>","artifact-graph approve <root> <artifact-id> <actor> <reason>"],"on_success":"register approval-required requirements, validate, route to approval, and stop","on_failure":"preserve blockers or report tool failure; do not perform downstream work","next_state":"Requirements approval gate"}
```

## Preconditions

Require valid Project Profile/goal boundaries. Classify
observed/approved/assumed/unknown; block consequential unknowns.

## Requirements Contract

Write one `.ai-sdlc/artifacts/REQ-<DOMAIN>-<NNN>.md` per behavior:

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

One `## Machine Requirements` JSON block obeys
`schemas/requirements.schema.json` and executable `lib/requirements.mjs`;
forbid additional properties. Include `schema_version: "1.0"`,
`artifact_type: requirements`, `goals`, `non_goals`, `global_constraints`,
`terminology`, `assumptions`, `blocking_questions`, and `requirements`.

`requirements` has one node whose `requirement_id` equals frontmatter `artifact_id`.

Every node has exactly `requirement_id`, `statement`, `actor`,
`preconditions`, `trigger`, `outcomes`, `failure_behavior`, `constraints`,
`acceptance`, `source_state`, `source_refs`, and `blocking`. Acceptance has
`given`, `when`, `then`. Use stable `ASM-*`/`BQ-*` IDs and ordinary dense arrays with own data properties.
`assumption_id` values are unique; `question_id` values are unique.

Constraints are `{"kind":"behavioral","statement":"..."}` or quality objects with
`attribute`, numeric `threshold`, `operator`, `unit`, `measurement_start`,
`measurement_end`, numeric `load_value`, `load_unit`, `population`, and numeric
`percentile`.

Quality `attribute` enum:
`performance|latency|throughput|response_time|resilience|robustness|reliability|availability|scalability|efficiency|safety|security|usability|fault_tolerance`.
Use only canonical attribute values and exact compatible mappings for each positive quality claim.

Recognize reliability/reliable, resilience/resilient, robustness/robust;
performance/performant, availability, responsive, efficient, intuitive,
security/safe/usability/usable/throughput/fault-tolerant. Every positive quality
claim—fast, secure, robust, user-friendly, performant, resilient, reliable,
scalable, highly available, low latency, near-instant, safe, or easy to use—needs
a matching structured quality constraint. In the same clause, “does not need to be,”
“is not required to be,” “without requiring,” “should not,” and “may not” negate.
“is not required,” “not a goal,” and “need not” are negated/non-goals, not a
positive quality claim; “Reliability should be unnecessary” is negated. A blocking question
authorizes quality only when it resolves a blocking requirement or assumption and
requests a numeric threshold.

For architecture, split clauses at punctuation/contrast/temporal boundaries;
split every `and` into a clause except coordinated terms under one action.
Each architecture term is an implementation choice by default. In the same clause,
a compatible action and architecture target determine polarity. Bind negation
in the same compatible action/architecture term pair.
Only term-local negation or that term's precise product-language exception can
exempt it. Do not affirmatively choose
endpoints or HTTP methods, components, databases, queues, files, APIs, algorithms,
Kafka, DynamoDB, or two-phase commit. Enqueue to Kafka, query PostgreSQL, service
request processing, and state backed by PostgreSQL are affirmative.
“Kafka shall not be used,” “Kafka will not be used,” “Kafka should not be used,”
“Using Kafka should not be required,” “Kafka cannot be used,” and “Use of Kafka
is prohibited” are negative architecture boundaries. File to upload, file attachment, and
queue position/rank/number are product inputs only for that exact term;
persisting state/data/outcome in a file remains implementation.

Before persistence, apply core `sanitizeStream`; never persist a raw secret, its
raw hash, or a low-entropy derivative.

## Write, Register, Validate, Route

Resolve one canonical absolute root and absolute path per artifact. Registration
and approval hold Requirement and Project Profile stable snapshots in the same transaction;
recheck content hash, inode, canonical path, and symbolic link before commit.

1. **Write only the artifacts.** Do not edit Manifest status directly.
2. **Register every artifact separately.** For each file run
   `artifact-graph register <root> <absolute-artifact-path>`; stop on failure.
3. **Validate the Manifest.** Run `artifact-graph validate <root>`.
4. **Route to the gate.** Run `artifact-graph route <root>`; it must request
   every approval-required Requirements ID. Report missing/extra IDs and stop.

Approval does not mean coding is authorized.

After blockers resolve, approve each selected artifact with
`artifact-graph approve <root> <artifact-id> <actor> <reason>`. Reason is
mandatory. Approval validates bytes and records actor, reason, and content hash.
After every approval, run `artifact-graph route <root>`. Architecture may begin
only when all Requirements are approved. Never infer actor or reason.

For simulation, emit one `BEGIN_ARTIFACT` / `END_ARTIFACT` pair per file with
its path; state no file changed and no command ran; list per-file register,
validate, and route commands without claiming execution.
