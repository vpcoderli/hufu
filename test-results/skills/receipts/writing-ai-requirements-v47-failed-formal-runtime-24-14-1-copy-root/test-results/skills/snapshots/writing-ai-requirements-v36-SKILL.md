---
name: writing-ai-requirements
description: Use when software goals lack approved, testable machine requirements.
---

# Writing AI Requirements

## Skill Contract

```yaml
skill_contract: {"reads":["approved user goal and task boundary","valid Project Profile",".ai-sdlc/manifest.json","schemas/requirements.schema.json"],"preconditions":["Project Profile is valid","Requirements root and artifact path resolve canonically"],"writes":[".ai-sdlc/artifacts/REQ-<AAA>-<NNN>.md"],"validators":["artifact-graph register <root> <absolute-artifact-path>","artifact-graph validate <root>","artifact-graph route <root>","artifact-graph approve <root> <artifact-id> <actor> <reason>"],"on_success":"register approval-required requirements, validate, route to approval, and stop","on_failure":"preserve blockers or report tool failure; do not perform downstream work","next_state":"Requirements approval gate"}
```

This cross-runtime core governs Codex, Claude, and Gemini.
Adapters translate invocation only, never semantics or gates.

## Requirements Contract

Frontmatter envelope:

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

Emit exactly one `## Machine Requirements` fenced JSON block conforming to
`schemas/requirements.schema.json`; Machine `schema_version` is `"3.7"`.
Exact root keys are `schema_version`, `artifact_type`, `concept_catalog`,
`goals`, `non_goals`, `global_constraints`, `terminology`, `assumptions`,
`blocking_questions`, and `requirements`. Human explanations stay outside
Machine Requirements. Explicit acceptance and non-goals are required.
Earlier versions fail closed.

Raw JSON rejects invalid syntax, Unicode, trailing input, or a duplicate object key
before validation; its error never includes the key or value.
Limits: 1,048,576 UTF-8 bytes; depth 64; 50,000 nodes; 10,000 container entries.

Frames contain `semantic_classification`, `subject`,
`predicate`, `object`, `qualifiers`, `source_state`, and `source_refs`.
Frame and qualifier references are one ID string.

### Catalog and frame example

```json
{
  "catalog_entry": {
    "concept_kind": "request",
    "canonical_label": "cancellation_request",
    "source_state": "approved",
    "source_refs": [{"kind": "approved", "source_id": "APR-000001"}]
  },
  "frame": {
    "semantic_classification": "product_behavior",
    "subject": "RQS-000001",
    "predicate": {"lemma": "produces", "polarity": "positive"},
    "object": "OUT-000001",
    "qualifiers": [],
    "source_state": "approved",
    "source_refs": [{"kind": "scenario", "source_id": "SCN-000001"}]
  }
}
```

`concept_catalog` is authoritative. IDs use
`ACT|ENT|STA|EVT|MET|VAL|RUL|RQS|OUT|UNK|RDX` plus six ASCII digits.
Catalog values contain `concept_kind`, `canonical_label`,
`source_state`, and `source_refs`. `canonical_label` is one lowercase ASCII
noun string with one or two segments:
`^[a-z][a-z0-9]{0,31}(?:_[a-z][a-z0-9]{0,31})?$`. It has no `modifier`,
`head`, tokens, or lexical metadata. Versioned closed policy stores explicit
base/3sg/past/gerund forms; generation never infers morphology. Every base has
a complete override. Policy closure uses `Reflect.ownKeys` and enumerable data descriptors;
symbols, non-enumerable keys, and accessors fail before value reads. It includes
v18–v32 technology aliases and secrets under policy SHA-256.
Unknown verbs and technologies are not algorithmically recognized. Runtime
scans raw underscore, underscore-to-space, and compact forms; splitting at `_`
cannot evade validation. Unlisted labels require an approved audit source.
Uniqueness uses the canonical string.

Source kind and prefix correspond: `observed/OBS`, `approved/APR`,
`scenario/SCN`, `profile/PRF`, then six digits. A catalog entry has
`source_state: "approved"` and at least one `approved/APR` reference; this
approves its label, not product semantics. Unknown meaning stays in
`concept_kind: "unknown"` and unknown-sourced frames or blockers. Other
`source_refs` arrays are nonempty and unique.
Identity-keyed maps never repeat their key inside values; empty maps are `{}`.

Schema validates closed local fields. Runtime resolves the graph and rejects
dangling, wrong-kind, unused, unsafe, or duplicate catalog entries. Each
blocking-question `resolves` target is unique and names the current Requirement
or an existing assumption. Both layers pass.

Field-local predicates remain closed: goals use
`product_behavior|product_state|product_rule`; non-goals use negative
`non_goal`; definitions use `definition/defines`; uncertainty uses
`assumption/assumes` and `question/requires_resolution`; requirements use
`actor/acts_as`, `precondition/exists|requires|is`, `trigger/initiates`,
`outcome/produces|reports|preserves`, and
`failure_behavior/reports|preserves|rejects`. Acceptance reuses those fields.
Qualifiers are only `scope`, `cardinality`, `comparison`, `condition`, or
`temporal`. A condition embeds ID-only `subject`, `operator`, and `object`; a
temporal qualifier embeds one event ID.

Each Requirement has `quality: null | one closed node`; target and measurement
stay in that same node.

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
  "source_refs": [{"kind": "scenario", "source_id": "SCN-000001"}]
}
```

For multiple quality attributes, use separate Requirement artifacts.
`requirement_id` equals frontmatter `artifact_id`. Arrays are dense; runtime
requires ordinary prototypes and exact ordinary own data
properties. Descriptor hardening is runtime-only.

## Write, Register, Validate, Route

Resolve canonical absolute root and artifact paths. Registration and approval
verify stable artifact/profile bytes, content hash, inode,
canonical path, and symlink status.

1. Write only the artifact; never edit Manifest status.
2. Register each artifact with `artifact-graph register`.
3. Run `artifact-graph validate`.
4. Run `artifact-graph route` and stop at approval.

Approve only with explicit actor and reason, then route again. Approval does
not authorize coding. For simulation, emit one artifact and run no command.
