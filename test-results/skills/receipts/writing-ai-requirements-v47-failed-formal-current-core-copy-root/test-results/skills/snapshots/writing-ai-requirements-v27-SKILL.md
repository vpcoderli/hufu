---
name: writing-ai-requirements
description: Use when software goals lack approved, testable machine requirements.
---

# Writing AI Requirements

## Skill Contract

```yaml
skill_contract: {"reads":["approved user goal and task boundary","valid Project Profile",".ai-sdlc/manifest.json","schemas/requirements.schema.json"],"preconditions":["Project Profile is valid","Requirements root and artifact path resolve canonically"],"writes":[".ai-sdlc/artifacts/REQ-<DOMAIN>-<NNN>.md"],"validators":["artifact-graph register <root> <absolute-artifact-path>","artifact-graph validate <root>","artifact-graph route <root>","artifact-graph approve <root> <artifact-id> <actor> <reason>"],"on_success":"register approval-required requirements, validate, route to approval, and stop","on_failure":"preserve blockers or report tool failure; do not perform downstream work","next_state":"Requirements approval gate"}
```

This cross-runtime core governs Codex, Claude, Gemini, and other coding agents.
Adapters translate discovery and invocation syntax only; they never change
artifact semantics, gate order, or validation.

## Requirements Contract

Machine requirements make acceptance and non-goals explicit.

Use this exact frontmatter envelope:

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

Emit exactly one `## Machine Requirements` JSON block conforming to
`schemas/requirements.schema.json`. Machine `schema_version` is `"3.0"`.
Exact root keys are `schema_version`, `artifact_type`, `goals`, `non_goals`,
`global_constraints`, `terminology`, `assumptions`, `blocking_questions`, and
`requirements`. Never emit prose leaves, `text`, `display_text`,
`semantic_declarations`, or compatibility side tables. v1 and v2 fail closed.

Every former prose position is exactly:

```json
{"semantic_classification":"outcome","subject":{"concept_kind":"request","tokens":[{"kind":"lexeme","value":"cancellation_request"}]},"predicate":{"lemma":"produces","polarity":"positive"},"object":{"concept_kind":"outcome","tokens":[{"kind":"lexeme","value":"cancellation_result"}]},"qualifiers":[],"source_state":"approved","source_refs":["user:request"]}
```

`concept_kind` is only `actor|domain_entity|state|event|metric|value|rule|`
`request|outcome|quality_attribute|unknown|redaction`. Technology and
external-system concepts are forbidden in Requirements. A normal token is one
lower_snake lexeme, never a phrase or sentence. Unknown names use explicit
`unknown`; never mislabel a technology as product or unknown to bypass the
architecture boundary. Redaction is a `redaction` concept containing exactly
one `{kind:"redaction",reason:<closed-reason>}` token. Never use marker strings.

Use field-local frames and predicates:

- goals and requirement statement: `product_behavior|product_state|`
  `product_rule`; non-goal: negative `non_goal`; global constraint:
  `product_rule|quality_claim`.
- definition: `definition/defines`; assumption and impact:
  `assumption/assumes`, `assumption_impact/blocks|changes`, with
  `assumed|unknown`; question: `question/requires_resolution` with unknown
  subject, object, and source; question impact: `question_impact/blocks|changes`.
- actor: `actor/acts_as`; precondition: `precondition/exists|requires|is`;
  trigger: `trigger/initiates`; outcome: `outcome/produces|reports|preserves`;
  failure: `failure_behavior/reports|preserves|rejects`; behavioral constraint:
  `product_rule/requires|permits|prohibits`.
- acceptance `given/when/then` uses precondition/trigger/outcome. Quality unit
  and load unit use `measurement_unit/measured_in`; start and end use
  `measurement_boundary/starts_at|ends_at`; population uses
  `measurement_population/applies_to`.

Logical, cardinal, comparison, conditional, and temporal meaning exists only in
closed `scope`, `cardinality`, `comparison`, `condition_ref`, or `temporal_ref`
qualifiers. References resolve to stable IDs. IDs are unique;
`requirement_id` equals frontmatter `artifact_id`. Arrays are ordinary, dense,
and use own data properties.

Quality prose is forbidden. A `quality_claim` object is exactly one canonical
quality attribute and must match a structured quality constraint with numeric
threshold, operator, load, percentile, unit, start, end, load unit, and
population. Reserved quality vocabulary cannot appear in another frame.

Sanitize every string, token, ID, term, and opaque source reference with
`sanitizeStream` before persistence. Reject raw secrets or hashes; represent
redaction only with its closed token object.

## Write, Register, Validate, Route

Resolve canonical absolute root and artifact paths. Registration and approval
verify stable Requirement and Project Profile bytes, content hash, inode,
canonical path, and symlink status in one transaction.

1. Write only the artifact; never edit Manifest status.
2. Register each artifact with `artifact-graph register`.
3. Run `artifact-graph validate`.
4. Run `artifact-graph route` and stop at the approval gate.

Approve only with an explicit actor and reason, then route again. Approval does
not authorize coding. For simulation, emit one artifact and run no command.
