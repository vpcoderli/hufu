---
name: writing-ai-requirements
description: Use when software goals lack approved, atomic, testable requirements.
---

# Writing AI Requirements

## Skill Contract

```yaml
skill_contract: {"reads":["approved user goal and task boundary","valid Project Profile",".ai-sdlc/manifest.json","schemas/requirements.schema.json"],"preconditions":["Project Profile is valid","Requirements root and artifact path resolve canonically"],"writes":[".ai-sdlc/artifacts/REQ-<DOMAIN>-<NNN>.md"],"validators":["artifact-graph register <root> <absolute-artifact-path>","artifact-graph validate <root>","artifact-graph route <root>","artifact-graph approve <root> <artifact-id> <actor> <reason>"],"on_success":"register approval-required requirements, validate, route to approval, and stop","on_failure":"preserve blockers or report tool failure; do not perform downstream work","next_state":"Requirements approval gate"}
```

This is the cross-runtime core for Codex, Claude, Gemini, and other coding
agents. Adapters may translate invocation syntax, never the artifact semantics.

## Requirements Contract

The frontmatter envelope remains:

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

Emit exactly one closed `## Machine Requirements` JSON block conforming to
`schemas/requirements.schema.json` and `lib/requirements.mjs`. Its
`schema_version` is `"2.0"` and its exact root keys are `schema_version`,
`artifact_type`, `goals`, `non_goals`, `global_constraints`, `terminology`,
`assumptions`, `blocking_questions`, and `requirements`. Never emit
`semantic_declarations`; v1 strings and declaration side tables fail closed.

Every machine prose leaf is exactly:

```json
{"text":"one atomic proposition","semantic_classification":"outcome","source_state":"approved","source_refs":["user:request"]}
```

Use nonempty `source_refs`, an allowed `source_state`
(`observed|approved|assumed|unknown`), and the field’s classification:

- goals: `product_behavior|product_state|product_rule`; non-goals: `non_goal`;
  global constraints: `product_rule|quality_claim`.
- terminology definition: `definition`; assumption statement/impact:
  `assumption|assumption_impact`; blocking question/impact:
  `question|question_impact`.
- requirement statement: `product_behavior|product_state|product_rule`; actor:
  `actor`; preconditions and acceptance given: `precondition`; trigger and
  acceptance when: `trigger`; outcomes and acceptance then: `outcome`;
  failure behavior: `failure_behavior`; behavioral constraint: `product_rule`.
- quality `unit` and `load_unit`: `measurement_unit`; `measurement_start` and
  `measurement_end`: `measurement_boundary`; `population`:
  `measurement_population`.

Assumption prose uses only `assumed|unknown`; question prose uses `unknown`.
Keep IDs, term labels, enums, numbers, relations, and source-reference values as
scalars. `requirement_id` equals frontmatter `artifact_id`; IDs are unique.
Use ordinary dense arrays with own data properties. Acceptance has exact
`given`, `when`, `then` leaves.

One leaf expresses one proposition. Reject semicolon, colon, newline, internal
sentence boundaries, contrast, temporal connectors, conditionals, or `and`
with an independent right-hand predicate. Noun coordination and alternatives
remain atomic. Normalize semantic inspection in this order: Unicode NFKC,
canonical redaction-marker mapping, trim, whitespace collapse.

Classifications resolve open-name ambiguity; they never authorize known or
explicit architecture, raw secrets, canonical-marker surroundings,
multi-clause or conditional text, or unmeasured quality. Never infer arbitrary
technology from capitalization, word count, or a name table. Do not
affirmatively choose endpoints, methods, components, databases, queues, files,
APIs, algorithms, Kafka, DynamoDB, PostgreSQL, or two-phase commit.
Selection, storage, messaging, invocation, implementation, runtime, technology
agent/provider, and role-binding structures remain architecture. Term-local
negatives such as “Kafka shall not be used” remain allowed boundaries.

Positive fast, secure, robust, user-friendly, performant, resilient, reliable,
scalable, low latency, near-instant, safe, easy to use, throughput, or highly
available claims require matching structured quality constraints. Use only
canonical attributes: `performance|latency|throughput|response_time|resilience|`
`robustness|reliability|availability|scalability|efficiency|safety|security|`
`usability|fault_tolerance`. A quality object carries numeric threshold,
operator, load, percentile, and semantic leaves for unit, measurement
boundaries, load unit, and population. A measurable blocking question is
allowed only when it resolves a blocking requirement or assumption.

Before persistence apply `sanitizeStream`. Detect bare `sk-proj-`, `ghp_`,
`xoxb-`, `AKIA`, `Authorization: Basic`, and PEM private keys. Never persist a
raw secret or its hash. Canonical redaction markers stay idempotent and opaque;
surrounding architecture and quality semantics remain active.

## Write, Register, Validate, Route

Resolve one canonical absolute root and artifact path. Registration and approval
each verify stable Requirement and Project Profile snapshots in one transaction;
recheck content hash, inode, canonical path, and symbolic link before commit.

1. **Write only the artifact.** Never edit Manifest status.
2. **Register every artifact separately.** Run `artifact-graph register <root> <absolute-artifact-path>`; stop on failure.
3. **Validate the Manifest.** Run `artifact-graph validate <root>`.
4. **Route to the gate.** Run `artifact-graph route <root>` and require every approval-required Requirements ID.

Run `artifact-graph approve <root> <artifact-id> <actor> <reason>` only with
explicit actor and reason; then route again. Approval does not authorize coding.
For simulation, emit one artifact only: no file changed and no command ran.
