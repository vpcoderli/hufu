---
name: writing-ai-requirements
description: Use when software goals lack approved, testable requirements.
---

# Writing AI Requirements

## Skill Contract

```yaml
skill_contract: {"reads":["approved user goal and task boundary","valid Project Profile",".ai-sdlc/manifest.json","schemas/requirements.schema.json"],"preconditions":["Project Profile is valid","Requirements root and artifact path resolve canonically"],"writes":[".ai-sdlc/artifacts/REQ-<DOMAIN>-<NNN>.md"],"validators":["artifact-graph register <root> <absolute-artifact-path>","artifact-graph validate <root>","artifact-graph route <root>","artifact-graph approve <root> <artifact-id> <actor> <reason>"],"on_success":"register approval-required requirements, validate, route to approval, and stop","on_failure":"preserve blockers or report tool failure; do not perform downstream work","next_state":"Requirements approval gate"}
```

## Requirements Contract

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

Closed `## Machine Requirements` JSON obeys
`schemas/requirements.schema.json` and `lib/requirements.mjs`; keys:
`schema_version`,`artifact_type`,`goals`,`non_goals`,`global_constraints`,`terminology`,`assumptions`,`blocking_questions`,`requirements`,`semantic_declarations`(optional).

Node `requirement_id` equals frontmatter `artifact_id`; fields:
`requirement_id`,`statement`,`actor`,`preconditions`,`trigger`,`outcomes`,`failure_behavior`,`constraints`,`acceptance`,`source_state`,`source_refs`,`blocking`;
acceptance has `given`,
`when`, `then`. Use ordinary dense arrays with own data properties.
`assumption_id` is unique; `question_id` is unique.

Constraint: statement or quality object with
`attribute`,`threshold`,`load_value`,`percentile`,`operator`,`unit`,`measurement_start`,`measurement_end`,`load_unit`,`population`.

`performance|latency|throughput|response_time|resilience|robustness|reliability|availability|scalability|efficiency|safety|security|usability|fault_tolerance`.
Only canonical attributes; exact compatible positive quality claim mappings.

Recognize reliability/reliable, resilience/resilient, robustness/robust,
performance/performant, availability, responsive, efficient, intuitive,
security/safe/usability/usable/throughput/fault-tolerant. Every positive quality
claim—including fast,secure,robust,user-friendly,performant,resilient,reliable,
scalable,low latency,near-instant,safe,easy to use,or highly available—needs a
matching structured quality constraint. “reliable and highly available” needs reliability and availability.

In the same clause, “does not need to be,” “is not required to be,” “without requiring,” “should not,” and “may not” negate.
“is not required,” “not a goal,” and “need not” are negated/non-goals, not a positive quality claim.
“Reliability should be unnecessary,” “Reliability cannot be required,” and “Reliability and availability are not required” are negated.
A blocking question authorizes quality only when it resolves a blocking requirement or assumption and requests a numeric threshold.

Architecture: split clauses at punctuation/contrast/temporal boundaries; split
every `and` clause with an independent RHS predicate; retain coordinated terms.
Connect,emit,dispatch,retrieve start an independent predicate.
Each architecture term is an implementation choice by default. Selection,
storage, messaging, invocation, implementation, or runtime actions make
previously unseen technology targets architecture choices by default; only
narrow product/domain objects and term-local negatives are exempt.
Imperative targets with technology roles, technology agents, passive
providers, role-complements/open-active-shapes, and reverse role bindings stay architectural; determiner-led
imperatives and finite subject-led role-free invocations are product behavior.
Same clause compatible action and architecture target determine polarity;
negation binds the same compatible action/architecture term pair.

For finite subject-led role-free selections or ambiguous active product clauses,
emit `semantic_declarations` entries
`{path,clause,classification:"product_behavior",source_state:"approved"}`.
Normalize with Unicode NFKC; map each canonical redaction marker to `REDACTED`,
trim, then collapse whitespace. Authorization requires the
exact path and normalized clause. A nonmatching declaration is a no-op.
The declaration only clears that clause's generic ambiguity; it cannot clear known
architecture, raw secrets, marker surroundings, conditional text, or
adjacent clauses. Never infer unknown technology from capitalization or a name table.
Otherwise ambiguity fails closed as architecture. Declarations are
portable data, not runtime-specific instructions.

Only term-local negation or that term's precise product-language exception can exempt it.
Do not affirmatively choose endpoints, methods, components, databases, queues, files, APIs, algorithms, Kafka, DynamoDB, or two-phase commit.
Enqueue,query,process,and backed by are affirmative.
“Kafka shall not be used,” “Kafka will not be used,” “Kafka should not be used,” and “Using Kafka should not be required” are negative architecture boundaries.
“Do not connect to PostgreSQL,” “Avoid Kafka,” “Exclude PostgreSQL,” and “Kafka is not permitted.”
File to upload, file attachment, and queue position/rank/number are product inputs; persisting state in a file is implementation.

Before persistence apply `sanitizeStream`. Detect bare
`sk-proj-`|`ghp_`|`xoxb-`|`AKIA`|`Authorization: Basic`|PEM private key values.
Never persist raw secrets/hashes. Canonical redaction markers stay idempotent/architecture/quality-opaque; surrounding semantics remain active.

## Write, Register, Validate, Route

Resolve one canonical absolute root and absolute path per artifact. Registration: Requirement and Project Profile stable snapshots, same transaction; approval: Requirement and Project Profile stable snapshots, same transaction. Recheck content hash, inode, canonical path, and symbolic link before commit.

1. **Write only the artifacts.** Never edit Manifest status.
2. **Register every artifact separately.** Run `artifact-graph register <root> <absolute-artifact-path>`; stop on failure.
3. **Validate the Manifest.** Run `artifact-graph validate <root>`.
4. **Route to the gate.** Run `artifact-graph route <root>`; require every approval-required Requirements ID; stop on missing/extra IDs.

Run `artifact-graph approve <root> <artifact-id> <actor> <reason>`; actor/reason are mandatory. Approve, then route. Architecture begins after all approvals. Approval does not mean coding is authorized.

For simulation, emit one artifact pair/file; no file changed and no command ran; list register/validate/route without claiming execution.
