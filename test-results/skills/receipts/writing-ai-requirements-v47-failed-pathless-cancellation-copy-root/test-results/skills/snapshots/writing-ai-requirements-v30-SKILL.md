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
`schemas/requirements.schema.json`; Machine `schema_version` is `"3.3"`.
Exact root keys are `schema_version`, `artifact_type`, `concept_catalog`,
`goals`, `non_goals`, `global_constraints`, `terminology`, `assumptions`,
`blocking_questions`, and `requirements`. Human explanations stay outside
Machine Requirements. Earlier versions fail closed.

Every proposition frame has exactly `semantic_classification`, `subject`,
`predicate`, `object`, `qualifiers`, `source_state`, and `source_refs`:

### Catalog and frame example

```json
{
  "catalog_entry": {
    "concept_kind": "request",
    "canonical_label": [
      {"lexeme": "cancellation", "lexical_class": "noun"},
      {"lexeme": "request", "lexical_class": "noun"}
    ],
    "source_state": "approved",
    "source_refs": [
      {"kind": "scenario", "source_id": "SCN-000001"}
    ]
  },
  "frame": {
    "semantic_classification": "product_behavior",
    "subject": "RQS-000001",
    "predicate": {"lemma": "produces", "polarity": "positive"},
    "object": "OUT-000001",
    "qualifiers": [],
    "source_state": "approved",
    "source_refs": [
      {"kind": "scenario", "source_id": "SCN-000001"}
    ]
  }
}
```

`concept_catalog` is authoritative. Frame and qualifier references are one ID
string and never repeat kind or label. Prefixes encode kind:
`ACT|ENT|STA|EVT|MET|VAL|RUL|RQS|OUT|UNK|RDX`, followed by six ASCII digits.
Each catalog value is exactly `concept_kind`, `canonical_label`,
`source_state`, and `source_refs`. A canonical label has one through six
lowercase ASCII noun/adjective tokens; reject grammar connectors, predicate
lemmas, reviewed technology names, underscores, whitespace, punctuation,
Unicode, secrets, URLs, and credentials.

Source kind and ID prefix must correspond: `observed/OBS`,
`approved/APR`, `scenario/SCN`, and `profile/PRF`, followed by six ASCII
digits. `source_refs` is nonempty and unique. `terminology`, `assumptions`, and
`blocking_questions` are identity-keyed maps; values do not repeat their map
key as a property. Empty maps are `{}`.

Schema validates structure, local enums, prefix/kind correlation, and local
cardinality. The runtime resolves the concept graph and additionally rejects
dangling or wrong-kind references, an unused catalog entry, and a duplicate canonical label.
A structurally valid dangling ID is expected to pass Schema
and fail runtime. A deliverable artifact must pass both layers.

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

Apply runtime subject/object kind rules at each position; never infer roles
from human text. Closed qualifiers are `scope`, `cardinality`, `comparison`,
`condition`, and `temporal`. A condition contains relation and an ID-only
`{subject,operator,object}`. A temporal qualifier contains relation and one
event ID.

Each Requirement requires `quality: null | one closed node`. A non-null node
keeps target, attribute, operator, threshold, unit, measurement, source state,
and source refs in the same node.

### Quality example

```json
{
  "kind": "quality",
  "quality_id": "QLT-000001",
  "target": "OUT-000001",
  "attribute": "response_time",
  "operator": "<=",
  "threshold": 250,
  "unit": "milliseconds",
  "measurement": {
    "start_event": "EVT-000001",
    "end_event": "EVT-000002",
    "load_value": 100,
    "load_unit": "requests_per_second",
    "population": "RQS-000001",
    "percentile": 95
  },
  "source_state": "approved",
  "source_refs": [
    {"kind": "scenario", "source_id": "SCN-000001"}
  ]
}
```

For multiple quality attributes, emit separate Requirement artifacts.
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
