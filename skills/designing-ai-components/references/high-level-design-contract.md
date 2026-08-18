# Machine High-Level Design Contract

This instruction-only contract is not an executable runtime schema. Emit one
ordinary JSON object under `## Machine High-Level Design`. Every listed object
is closed: all keys are required; unknown keys, sparse arrays, embedded records
in ID fields, and duplicate list values are forbidden.

## Contents

- Closed shapes and cardinalities
- Identity, evidence, and inherited references
- Dependency DAG, allocation, data, and sequence semantics
- Coverage and status gates

## Closed Shapes

- **Root** — exact keys: `schema_version`, `artifact_type`, `high_level_design_id`, `upstream_artifacts`, `id_ledger`, `evidence_sources`, `components`, `dependencies`, `interface_allocations`, `data_ownership_refs`, `data_flows`, `sequences`, `requirement_coverage`, `responsibility_coverage`, `decisions`, `blocking_unknowns`
- **Upstream artifact** — exact keys: `artifact_id`, `artifact_type`, `status`, `content_hash`
- **Qualified record reference** — exact keys: `artifact_id`, `record_id`
- **ID ledger** — exact keys: `high_water_marks`, `retired_ids`
- **High-water marks** — exact keys: `HLD`, `SRC`, `CMP`, `CRS`, `DEP`, `IAL`, `DOR`, `DFL`, `HOP`, `SEQ`, `STP`, `FBR`, `DEC`, `UNK`
- **Evidence source** — exact keys: `source_id`, `kind`, `artifact_id`, `locator`, `content_hash`
- **Evidence locator** — exact keys: `kind`, `value`
- **Component** — exact keys: `component_id`, `name`, `purpose`, `responsibilities`, `source_refs`, `requirement_refs`
- **Component responsibility** — exact keys: `component_responsibility_id`, `statement`, `architecture_responsibility_refs`
- **Dependency** — exact keys: `dependency_id`, `consumer_component_id`, `provider_component_id`, `direction`, `rationale`, `interface_allocation_id`, `source_refs`, `requirement_refs`
- **Interface allocation** — exact keys: `interface_allocation_id`, `dependency_id`, `architecture_interface_ref`, `provider_component_id`, `consumer_component_id`, `contract_responsibility`, `source_refs`, `requirement_refs`
- **Data ownership reference** — exact keys: `data_ownership_ref_id`, `architecture_data_ref`, `owner_component_id`, `writer_component_ids`, `reader_component_ids`, `source_refs`, `requirement_refs`
- **Data flow** — exact keys: `data_flow_id`, `name`, `data_ownership_ref_ids`, `hops`, `source_refs`, `requirement_refs`
- **Data-flow hop** — exact keys: `hop_id`, `ordinal`, `from_component_id`, `to_component_id`, `interface_allocation_id`
- **Sequence** — exact keys: `sequence_id`, `name`, `trigger`, `participant_component_ids`, `steps`, `failure_branches`, `source_refs`, `requirement_refs`
- **Sequence step** — exact keys: `step_id`, `ordinal`, `caller_component_id`, `callee_component_id`, `interface_allocation_id`, `request`, `response`, `failure_branch_ids`
- **Sequence failure branch** — exact keys: `failure_branch_id`, `from_step_id`, `condition`, `handler_component_id`, `action`, `outcome`
- **Coverage entry** — exact keys: `upstream_ref`, `record_ids`
- **Decision node** — exact keys: `decision_id`, `question`, `options`, `chosen`, `rationale`, `provenance`, `fact_refs`
- **Decision option** — exact keys: `label`, `rejected_reason`
- **Blocking unknown** — exact keys: `unknown_id`, `question`, `evidence_needed`, `affected_record_ids`, `resolution_owner`, `source_refs`, `requirement_refs`

## Types and Cardinalities

### Root constants

```json
{
  "schema_version": "1.0",
  "artifact_type": "high-level-design"
}
```

These values are exact constants, not merely nonempty strings.
IDs and ordinary text are nonempty strings. `ordinal` is a positive integer.
Hashes match `^sha256:[a-f0-9]{64}$`. `id_ledger` is one record.

- **Mandatory root collections** — exact values: `upstream_artifacts`, `evidence_sources`, `components`, `dependencies`, `interface_allocations`, `data_ownership_refs`, `data_flows`, `sequences`, `requirement_coverage`, `responsibility_coverage`

`upstream_artifacts`, `evidence_sources`, `components`, `dependencies`,
`interface_allocations`, `data_ownership_refs`, `data_flows`, `sequences`,
`requirement_coverage`, and `responsibility_coverage` contain 1..n records;
`blocking_unknowns` contains 0..n records.

Each Component has 1..n responsibilities. Each Dependency has one interface
allocation ID. Each Data flow has 1..n ownership references and 1..n hops.
Each Sequence has 2..n participants, 1..n steps, and 1..n failure branches.
Every ordered sequence therefore contains an explicit failure branch.
Other plural values are dense unique arrays. Each Coverage entry has one
Qualified record reference and a nonempty unique array of type-compatible local
record IDs. `requirement_refs`, Architecture responsibility/interface/data
refs, and `resolution_owner` contain Qualified record references, never strings.

`decisions` is a dense array of 0..n Decision node records; the same closed
Decision node shape the `## Interaction Protocol` section defines. `options`
contains 2..n Decision option records with unique `label` values;
`rejected_reason` is `null` for exactly the option whose `label` equals
`chosen` and a nonempty string for every other option — a decision with only
one option is invalid. `fact_refs` is a dense unique string array of exact
repository or environment locators.

## Identity and Ledger

- **ID prefixes** — exact values: `HLD`, `SRC`, `CMP`, `CRS`, `DEP`, `IAL`, `DOR`, `DFL`, `HOP`, `SEQ`, `STP`, `FBR`, `DEC`, `UNK`

### Artifact ID formats

```json
{
  "project-profile": "^PROF-[A-Z]{3}-[0-9]{3}$",
  "architecture": "^ARCH-[A-Z]{3}-[0-9]{3}$",
  "requirements": "^REQ-[A-Z]{3}-[0-9]{3}$",
  "high-level-design": "^HLD-[A-Z]{3}-[0-9]{3}$"
}
```

Validate every complete artifact ID against the format for its declared type;
prefix-only checks are insufficient.

### Local ID formats

```json
{
  "SRC": "^SRC-[0-9]{6}$",
  "CMP": "^CMP-[0-9]{6}$",
  "CRS": "^CRS-[0-9]{6}$",
  "DEP": "^DEP-[0-9]{6}$",
  "IAL": "^IAL-[0-9]{6}$",
  "DOR": "^DOR-[0-9]{6}$",
  "DFL": "^DFL-[0-9]{6}$",
  "HOP": "^HOP-[0-9]{6}$",
  "SEQ": "^SEQ-[0-9]{6}$",
  "STP": "^STP-[0-9]{6}$",
  "FBR": "^FBR-[0-9]{6}$",
  "DEC": "^DEC-[0-9]{6}$",
  "UNK": "^UNK-[0-9]{6}$"
}
```

### Identity field prefixes

```json
{
  "Root.high_level_design_id": "HLD",
  "Evidence source.source_id": "SRC",
  "Component.component_id": "CMP",
  "Component responsibility.component_responsibility_id": "CRS",
  "Dependency.dependency_id": "DEP",
  "Interface allocation.interface_allocation_id": "IAL",
  "Data ownership reference.data_ownership_ref_id": "DOR",
  "Data flow.data_flow_id": "DFL",
  "Data-flow hop.hop_id": "HOP",
  "Sequence.sequence_id": "SEQ",
  "Sequence step.step_id": "STP",
  "Sequence failure branch.failure_branch_id": "FBR",
  "Decision node.decision_id": "DEC",
  "Blocking unknown.unknown_id": "UNK"
}
```

Each identity field matches both its exact declared prefix and complete format;
accepting a valid ID from another record class is forbidden. IDs are globally
unique in the object and never reused.

- **Retirable local ID prefixes** — exact values: `SRC`, `CMP`, `CRS`, `DEP`, `IAL`, `DOR`, `DFL`, `HOP`, `SEQ`, `STP`, `FBR`, `DEC`, `UNK`

High-water marks are nonnegative integers and never decrease. On repair,
preserve the entire `id_ledger`. Allocate only above a prefix's high-water mark,
then advance it. When a record is deleted, append its ID to unique `retired_ids`;
retired IDs are never reused or active. Every retired ID uses one listed local
prefix plus six digits and is at or below that prefix's high-water mark.
Artifact IDs and unknown prefixes cannot appear in `retired_ids`.

## Upstream Identity and Qualified References

`upstream_artifacts` is ordered exactly like frontmatter `depends_on`, with no
extras or omissions: the current ready Project Profile, every active approved
Requirement in unsigned UTF-16 artifact-ID order, then the current approved
Architecture. This is the independent `designing-ai-components` phase-policy
selection in the stable projector-issued context receipt. Each
entry binds the registered artifact's exact current type, status, and content
hash. A change to any bound Profile, Architecture, or Requirement makes the
High-Level Design stale. Evidence sources bind one entry by artifact ID and
repeat that exact current content hash.

### Upstream status policy

```json
{
  "project-profile": "ready",
  "architecture": "approved",
  "requirements": "approved"
}
```

Reject an unsupported upstream type, a type whose artifact ID does not match
its complete format, a status other than this type-specific value, or a hash
other than the exact current registered hash.

### Projector-issued Architecture projection

The public `artifact-graph context <root> designing-ai-components` command is
the only catalog entry point. Its stable capability receipt binds one Manifest
revision and etag, the independently selected phase-policy IDs, each complete
registered Markdown hash, and each Projection v1 catalog. Reject a plain object
that merely resembles the receipt. Reject caller maps of source bytes, hashes,
records, approvals, or expected upstream IDs. Full Markdown bytes are the only
artifact content authority; the projection is a deterministic derived view.

### Architecture projection kind policy

```json
{
  "SRC": "evidence-source",
  "DEC": "decision",
  "ACT": "actor",
  "STR": "store",
  "TRZ": "trust-zone",
  "BND": "system-boundary",
  "RSP": "responsibility",
  "IFC": "interface-contract",
  "DAT": "data-ownership",
  "TOP": "runtime-topology",
  "NOD": "runtime-node",
  "QLT": "quality-contract",
  "FLR": "failure-handling",
  "SEC": "security-boundary",
  "DEP": "deployment",
  "OBS": "observability",
  "RSK": "risk",
  "UNK": "blocking-unknown"
}
```

Before record resolution, Evidence, or coverage derivation, use the frozen
projector registry's owned record descriptors. Each descriptor is closed to
`kind`, RFC 6901 `pointer`, and exact copied `value`; its ID and semantic kind
must match this policy. Malformed, unknown, or wrong-kind Machine records fail
projection instead of disappearing from a derived domain.

All Architecture record resolution uses that same context projection. Derive
the complete qualified responsibility domain by selecting every descriptor
whose semantic kind is `responsibility`. A caller-supplied expected-
responsibility list, cached record set, or other parallel domain is never
authority. Adding a current projected responsibility and changing the full
registered Markdown hash therefore
requires a corresponding HLD responsibility ref and coverage entry; otherwise
the HLD blocks.

Every cross-artifact record reference is one closed Qualified record reference
`{artifact_id, record_id}`. Its `artifact_id` resolves to exactly one
`upstream_artifacts` entry, and its `record_id` resolves inside that artifact at
the entry's bound hash. Record IDs are local to an artifact and may repeat in
another artifact. A naked cross-artifact record ID is invalid even when it
currently appears unique; never resolve it by scanning for a matching local ID.

### Qualified reference artifact types

```json
{
  "Component responsibility.architecture_responsibility_refs": "architecture",
  "Interface allocation.architecture_interface_ref": "architecture",
  "Data ownership reference.architecture_data_ref": "architecture",
  "Material.requirement_refs": "requirements",
  "Requirement coverage.upstream_ref": "requirements",
  "Responsibility coverage.upstream_ref": "architecture",
  "Blocking unknown.resolution_owner": "architecture"
}
```

### Resolution matrix

```json
{
  "Material.source_refs": ["SRC"],
  "Component responsibility.architecture_responsibility_refs": ["RSP"],
  "Dependency.consumer_component_id": ["CMP"],
  "Dependency.provider_component_id": ["CMP"],
  "Dependency.interface_allocation_id": ["IAL"],
  "Interface allocation.dependency_id": ["DEP"],
  "Interface allocation.architecture_interface_ref": ["IFC"],
  "Interface allocation.provider_component_id": ["CMP"],
  "Interface allocation.consumer_component_id": ["CMP"],
  "Data ownership reference.architecture_data_ref": ["DAT"],
  "Data ownership reference.owner_component_id": ["CMP"],
  "Data ownership reference.writer_component_ids": ["CMP"],
  "Data ownership reference.reader_component_ids": ["CMP"],
  "Data flow.data_ownership_ref_ids": ["DOR"],
  "Data-flow hop.from_component_id": ["CMP"],
  "Data-flow hop.to_component_id": ["CMP"],
  "Data-flow hop.interface_allocation_id": ["IAL"],
  "Sequence.participant_component_ids": ["CMP"],
  "Sequence step.caller_component_id": ["CMP"],
  "Sequence step.callee_component_id": ["CMP"],
  "Sequence step.interface_allocation_id": ["IAL"],
  "Sequence step.failure_branch_ids": ["FBR"],
  "Sequence failure branch.from_step_id": ["STP"],
  "Sequence failure branch.handler_component_id": ["CMP"],
  "Material.requirement_refs": ["REQ"],
  "Requirement coverage.upstream_ref": ["REQ"],
  "Responsibility coverage.upstream_ref": ["RSP"],
  "Requirement coverage.record_ids": ["CMP", "DEP", "IAL", "DOR", "DFL", "SEQ", "UNK"],
  "Responsibility coverage.record_ids": ["CRS"],
  "Blocking unknown.affected_record_ids": ["CMP", "DEP", "IAL", "DOR", "DFL", "SEQ", "UNK"],
  "Blocking unknown.resolution_owner": ["ACT"]
}
```

Each matrix value resolves to exactly one active record of an allowed kind.
Every Qualified record reference must match both the artifact type declared
above and the record prefix in the resolution matrix. Qualified `RSP`, `IFC`,
`DAT`, and `ACT` refs resolve through their named exact-hash approved
Architecture; qualified `REQ` refs resolve through their named approved
Requirement. All other values resolve inside this object.
Reject wrong-kind, dangling, duplicate, embedded, retired, hash-mismatched, or
naked references. A qualified Architecture Actor reference is required for
every `resolution_owner`; arbitrary roles and names are invalid.

## Evidence and Inherited References

- **Evidence source kinds** — exact values: `profile`, `architecture`, `requirement`, `approval`

### Evidence kind/type policy

```json
{
  "profile": {
    "artifact_types": ["project-profile"],
    "authority": "registered-artifact"
  },
  "architecture": {
    "artifact_types": ["architecture"],
    "authority": "registered-artifact"
  },
  "requirement": {
    "artifact_types": ["requirements"],
    "authority": "registered-artifact"
  },
  "approval": {
    "artifact_types": ["architecture", "requirements"],
    "authority": "manifest-approval"
  }
}
```

### Evidence locator kind policy

```json
{
  "profile": "field",
  "architecture": "record",
  "requirement": "record",
  "approval": "approval"
}
```

Every Evidence source binds an `upstream_artifacts` entry by artifact ID, a
closed `{kind, value}` locator, and that entry's exact current content hash. Its
source kind must allow the bound artifact type and requires the locator kind in
the policy. A `field` value is an RFC 6901 pointer resolving through projected
`fields`; a `record` value is an owned record ID resolving through projected
`records`, whose descriptor carries its RFC 6901 pointer. An `approval` value
is the approved artifact ID and resolves only through the complete same-
revision Manifest approval ledger, with exactly the full Markdown hash.
Fabricated values, caller-provided approval arrays, and merely relabeling any
upstream as approval are invalid. Conversation, convention, and plausible
repository structure are not evidence.

Each top-level material record has its own nonempty unique local `source_refs`
resolving to exactly one Evidence source and nonempty unique qualified
`requirement_refs` resolving to records in active approved registered
Requirements. The other material records therefore own nonempty `source_refs`
and `requirement_refs`; evidence, upstream entries, coverage, and the ledger are
not material records.

### Inheritance matrix

```json
{
  "Component responsibility": "Component",
  "Data-flow hop": "Data flow",
  "Sequence step": "Sequence",
  "Sequence failure branch": "Sequence"
}
```

Only these nested children omit refs and inherit exactly their parent's valid
`source_refs` and `requirement_refs`. No other record may inherit refs.

## Dependency, Interface, Data, and Sequence Semantics

### Dependency direction

```json
{
  "value": "consumer-to-provider",
  "source": "consumer_component_id",
  "target": "provider_component_id"
}
```

Every Dependency uses this exact direction. The directed component graph is a
DAG: reject self-edges and every direct or transitive cycle. Dependency and
Interface allocation form a bidirectional iff: every edge names exactly one
allocation, every allocation names exactly one edge, both reverse fields agree,
and no edge has two allocations. Their single consumer and provider must be
identical. Every Interface allocation binds one qualified Architecture
interface ref. An allocation without an edge, an edge without an allocation, or
a reverse endpoint mismatch blocks.

Each Component responsibility maps 1..n approved Architecture responsibilities;
every active Architecture responsibility is allocated to at least one Component.
A Data ownership reference binds one Architecture `DAT`, one accountable owner
component, and explicit nonempty writer and reader component sets. Writers may
mutate only data whose reference lists them.

Data-flow hop ordinals are exactly `1..n`, without gaps, in array order. Every
hop follows the consumer-to-provider direction of one matching allocation and
its matching dependency edge. Sequence step ordinals follow the same rule; its
caller is that edge's consumer and callee is its provider. Thus a sequence call
cannot use an allocation without a matching DAG edge or bypass the Dependency
DAG. Each ordered sequence has at least one failure branch. Every step's failure
IDs resolve inside that Sequence; every branch refers back to one step, and the
two links agree. Branches state condition, handler, action, and observable
outcome. Sequence participants equal the components used by its steps and
failure handlers.

## Coverage and Status

The set of `requirement_coverage[*].upstream_ref.artifact_id` equals `satisfies`
and `depends_on - {current-profile-ID, current-architecture-ID}`. The complete
qualified Requirement record-ref domain equals all material `requirement_refs`.
The complete qualified Architecture Responsibility domain equals every current
`responsibility` dynamically derived from the Architecture projection and is
represented by `responsibility_coverage`.

### Coverage relation

```json
{
  "operator": "iff",
  "domains": {
    "requirement_coverage": "material.requirement_refs",
    "responsibility_coverage": "component responsibility.architecture_responsibility_refs"
  }
}
```

Both coverage domains are bidirectional iff relations. A Coverage entry's
qualified `upstream_ref` is present for a local record exactly when that same
qualified ref appears in the record's effective refs. Apply Requirement
coverage to every top-level material record; nested records use their parent's
ID and inherited refs. Apply Responsibility coverage to Component
responsibilities by their `CRS` IDs. Reject either direction of a mismatch,
missing or extra upstream refs, and dangling, duplicate, incompatible, or empty
coverage values. Never encode either coverage domain as an object keyed by a
local upstream record ID.

A blocker ID may appear in coverage only while frontmatter `status` is
`blocked`. Any identity, evidence, resolution, allocation, cycle, ordering,
failure-branch, ownership, or coverage defect must produce a Blocking unknown
and `status: blocked`. `status: ready` requires a complete contract and empty
`blocking_unknowns`.

`artifact-graph validate` checks only graph and lifecycle integrity; it does not
prove Machine High-Level Design content-schema validity. Apply this instruction
contract before registration and fail closed on every violation.

## Interaction Protocol

Author decisions through grilling frontier rounds before writing the
artifact. Model the open design space as a decision tree: every decision
branches into the decisions that hang off it. The frontier is every
decision whose prerequisites are already settled. Ask the whole frontier in
one round: number each question and give a recommended answer. A question
whose answer depends on another question still open in this round belongs
to a later round. Wait for the user's answers before the next round.

Facts are the agent's job, never the user's. When a frontier question needs
a fact from the repository or environment, gather it through subagent
exploration and cite its exact source; a running exploration is an
unsettled prerequisite, so only questions downstream of it wait. Decisions
are the user's job: put each to the user and wait. Never convert a
recommendation into a decision without the user's answer.

The session ends only when the frontier is empty and the user confirms
shared understanding. Before registration, every settled decision enters
the Machine `decisions` array as a closed node: `decision_id` (`DEC-` plus
six digits), `question`, `options` (each with `label` and `rejected_reason`
or null), `chosen`, `rationale`, `provenance` (`user-decided`,
`recommended-accepted`, or `agent-observed`), and `fact_refs`. Silent
assumptions are forbidden; an unasked question is an open frontier entry,
not a default.
