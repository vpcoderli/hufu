---
name: writing-ai-requirements
description: Use when software goals lack approved, testable machine requirements.
---

# Writing AI Requirements

## Skill Contract

```yaml
skill_contract: {"reads":["approved user goal and task boundary","valid Project Profile",".ai-sdlc/manifest.json","schemas/requirements.schema.json"],"preconditions":["Project Profile is valid","Requirements root and artifact path resolve canonically"],"writes":[".ai-sdlc/artifacts/REQ-<AAA>-<NNN>.md"],"validators":["artifact-graph register <root> <absolute-artifact-path>","artifact-graph validate <root>","artifact-graph route <root>","artifact-graph approve <root> <artifact-id> <actor> <reason>"],"on_success":"register approval-required requirements, validate, route to approval, and stop","on_failure":"preserve blockers or report tool failure; do not perform downstream work","next_state":"Requirements approval gate"}
```

This cross-runtime core governs Codex, Claude, Gemini, and other coding agents.
Adapters translate discovery and invocation syntax only; they never change
artifact semantics, gate order, or validation.

## Requirements Contract

Machine requirements make acceptance and non-goals explicit.

Use this exact frontmatter envelope:

```yaml
schema_version: "1.0"
artifact_id: REQ-<AAA>-<NNN>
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
`schemas/requirements.schema.json`; Machine `schema_version` is `"3.2"`.
Exact root keys are `schema_version`, `artifact_type`, `goals`, `non_goals`,
`global_constraints`, `terminology`, `assumptions`, `blocking_questions`, and
`requirements`. Human explanations stay outside Machine Requirements. v1, v2,
and 3.1 fail closed.

Every proposition frame has exactly `semantic_classification`, `subject`,
`predicate`, `object`, `qualifiers`, `source_state`, and `source_refs`:

```json
{"semantic_classification":"outcome","subject":{"concept_kind":"request","concept_id":"CPT-000002"},"predicate":{"lemma":"produces","polarity":"positive"},"object":{"concept_kind":"outcome","concept_id":"CPT-000003"},"qualifiers":[],"source_state":"approved","source_refs":[{"kind":"scenario","source_id":"SRC-000001"}]}
```

A concept is exactly `{concept_kind,concept_id}`. Kinds are
`actor|domain_entity|state|event|metric|value|rule|request|outcome|unknown|`
`redaction`; Technology and external-system concepts are forbidden. IDs use
ordinary ASCII and reject Unicode digits, lookalikes, and normalization
variants. Never add `symbol`, `tokens`, `name`, `label`, or `text`.

Use these exact patterns: ^CPT-[0-9]{6}$, ^SRC-[0-9]{6}$,
^TRM-[0-9]{6}$, ^QLT-[0-9]{6}$, ^REQ-[A-Z]{3}-[0-9]{3}$,
^ASM-[A-Z]{3}-[0-9]{3}$, and ^BQ-[A-Z]{3}-[0-9]{3}$. `source_refs` is a
nonempty array of closed `{kind,source_id}` objects; kind is
observed|approved|scenario|profile. These closed enums and IDs make Machine
strings structurally safe. Reject free strings, raw secrets, credentialed URI,
and JWT values.

Use field-local frames and predicates:

- goals/statement: `product_behavior|product_state|product_rule`; non-goal:
  negative `non_goal`; global constraint: `product_rule`.
- terminology: `definition/defines`; uncertainty:
  `assumption/assumes`, `assumption_impact/blocks|changes`,
  `question/requires_resolution`, `question_impact/blocks|changes`.
- requirement: `actor/acts_as`, `precondition/exists|requires|is`,
  `trigger/initiates`, `outcome/produces|reports|preserves`,
  `failure_behavior/reports|preserves|rejects`; behavioral constraints use
  `product_rule/requires|permits|prohibits`. The acceptance given/when/then reuses
  precondition/trigger/outcome.

Apply Schema subject/object kind enums at each position; never infer roles from
human text. Closed qualifiers are `scope`, `cardinality`, `comparison`,
`condition`, and `temporal`. A condition embeds relation plus
`{subject,operator,object}`. A temporal qualifier embeds relation plus an event.
Never emit reference-only qualifiers.

Each Requirement requires `quality: null | one closed node`. A non-null node
keeps target, attribute, operator, threshold, unit, claim and measurement in
the same node, with its source state and refs. There is no cross-array
cardinality or matching scan. For multiple quality attributes, emit separate Requirement artifacts.
Definition roles never encode quality attributes.

`requirement_id` equals frontmatter `artifact_id`. Arrays are ordinary and
dense. Runtime additionally requires ordinary prototypes, exact own keys, and
enumerable writable configurable data descriptors; descriptor hardening is
runtime-only, not JSON Schema.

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
