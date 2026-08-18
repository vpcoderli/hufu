# Machine Architecture Contract

This instruction-only contract is not an executable runtime schema. Emit one
ordinary JSON object. Every listed object is closed: all keys are required and
unknown keys, sparse arrays, embedded records in ID fields, and duplicate list
values are forbidden.

## Contents

- Closed shapes
- Types and cardinalities
- Identity, ledger, and resolution
- Evidence and inherited references
- Coverage and coding semantics

## Closed Shapes

- **Root** — exact keys: `schema_version`, `artifact_type`, `architecture_id`, `id_ledger`, `evidence_sources`, `decision_brief`, `actors`, `stores`, `trust_zones`, `system_boundaries`, `responsibilities`, `interfaces`, `data_ownership`, `runtime_topology`, `quality_scenarios`, `failure_handling`, `security_boundaries`, `deployment`, `observability`, `requirement_coverage`, `risks`, `decisions`, `blocking_unknowns`
- **ID ledger** — exact keys: `high_water_marks`, `retired_ids`
- **High-water marks** — exact keys: `ARCH`, `SRC`, `DEC`, `ACT`, `STR`, `TRZ`, `BND`, `RSP`, `IFC`, `DAT`, `TOP`, `NOD`, `QLT`, `FLR`, `SEC`, `DEP`, `OBS`, `RSK`, `UNK`
- **Evidence source** — exact keys: `source_id`, `kind`, `artifact_id`, `locator`, `content_hash`
- **Decision brief** — exact keys: `decision_id`, `chosen_option`, `rejected_alternatives`, `tradeoffs`, `approval_question`, `source_refs`, `requirement_refs`
- **Actor** — exact keys: `actor_id`, `name`, `kind`, `source_refs`, `requirement_refs`
- **Store** — exact keys: `store_id`, `name`, `technology`, `source_refs`, `requirement_refs`
- **Trust zone** — exact keys: `trust_zone_id`, `name`, `classification`, `source_refs`, `requirement_refs`
- **System boundary** — exact keys: `boundary_id`, `name`, `inside`, `outside`, `external_actors`, `source_refs`, `requirement_refs`
- **Responsibility** — exact keys: `responsibility_id`, `owner_id`, `statement`, `source_refs`, `requirement_refs`
- **Interface** — exact keys: `interface_id`, `provider_id`, `consumer_ids`, `direction`, `protocol`, `contract`, `errors`, `compatibility`, `source_refs`, `requirement_refs`
- **Interface error** — exact keys: `code`, `meaning`, `retryable`
- **Compatibility** — exact keys: `versioning`, `backward_compatibility`
- **Data ownership** — exact keys: `data_id`, `authoritative_owner_id`, `authoritative_store_id`, `write_authority`, `readers`, `creation`, `mutation_rules`, `retention`, `access_controls`, `source_refs`, `requirement_refs`
- **Runtime topology** — exact keys: `topology_id`, `runtime`, `nodes`, `connections`, `trust_zone_ids`, `source_refs`, `requirement_refs`
- **Runtime node** — exact keys: `node_id`, `name`, `runtime`, `responsibility_ids`, `deployment_id`
- **Runtime connection** — exact keys: `source_node_id`, `target_node_id`, `interface_id`
- **Quality scenario** — exact keys: `quality_id`, `stimulus`, `source`, `environment`, `artifact`, `response`, `measure`, `source_refs`, `requirement_refs`
- **Measure** — exact keys: `metric`, `operator`, `threshold`, `unit`, `measurement_method`
- **Failure handling** — exact keys: `failure_id`, `condition`, `detection`, `containment`, `recovery`, `recovery_objective`, `source_refs`, `requirement_refs`
- **Security boundary** — exact keys: `security_id`, `trust_zone_id`, `threat`, `control`, `enforcement_point`, `verification`, `source_refs`, `requirement_refs`
- **Deployment** — exact keys: `deployment_id`, `environment`, `artifact`, `strategy`, `migration`, `rollback_trigger`, `rollback_procedure`, `source_refs`, `requirement_refs`
- **Observability** — exact keys: `observation_id`, `signal`, `instrumentation`, `owner_id`, `alert_condition`, `runbook`, `source_refs`, `requirement_refs`
- **Risk** — exact keys: `risk_id`, `condition`, `impact`, `likelihood`, `mitigation`, `owner_id`, `source_refs`, `requirement_refs`
- **Decision node** — exact keys: `decision_id`, `question`, `options`, `chosen`, `rationale`, `provenance`, `fact_refs`
- **Decision option** — exact keys: `label`, `rejected_reason`
- **Blocking unknown** — exact keys: `unknown_id`, `question`, `evidence_needed`, `affected_record_ids`, `resolution_owner`, `source_refs`, `requirement_refs`

## Types and Cardinalities

`schema_version` is `"1.0"`; `artifact_type` is `"architecture"`; IDs and
ordinary text are nonempty strings. `retryable` is boolean. `threshold` is a
finite number or an approved categorical string. `Actor.kind` is
`human | system | organization`; Trust-zone `classification` is
`trusted | restricted | external`.

`evidence_sources`, `actors`, `system_boundaries`, `responsibilities`,
`runtime_topology`, `deployment`, and `observability` contain 1..n records.
`decision_brief` and `id_ledger` are single records. Other root collections
contain 0..n records. `requirement_coverage` has exactly one member per active
approved Requirement and each value is a nonempty unique ID array.

`errors` contains Interface error records; `compatibility` is one Compatibility;
`nodes` and `connections` contain Runtime node and Runtime connection records;
`measure` is one Measure. Other plural values are dense unique string arrays.

`decisions` is a dense array of 0..n Decision node records; the same closed
Decision node shape the `## Interaction Protocol` section defines. `options`
contains 2..n Decision option records with unique `label` values;
`rejected_reason` is `null` for exactly the option whose `label` equals
`chosen` and a nonempty string for every other option — a decision with only
one option is invalid. `fact_refs` is a dense unique string array of exact
repository or environment locators.

## Identity, Ledger, and Resolution

- **ID prefixes** — exact values: `ARCH`, `SRC`, `DEC`, `ACT`, `STR`, `TRZ`, `BND`, `RSP`, `IFC`, `DAT`, `TOP`, `NOD`, `QLT`, `FLR`, `SEC`, `DEP`, `OBS`, `RSK`, `UNK`

Architecture IDs match `^ARCH-[A-Z]{3}-[0-9]{3}$`; other IDs combine their
declared prefix with six digits. IDs are unique across the object and never
reused. High-water values are nonnegative integers and never decrease. On
repair, preserve the entire `id_ledger`. Allocate an ID only with a numeric
suffix greater than that prefix's high-water mark, then advance the mark. When
a record is deleted, append its ID to unique `retired_ids`; retired IDs are
never reused or active.

### Resolution matrix

```json
{
  "System boundary.inside": ["NOD", "STR"],
  "System boundary.outside": ["ACT", "NOD", "STR"],
  "System boundary.external_actors": ["ACT"],
  "Responsibility.owner_id": ["ACT"],
  "Interface.provider_id": ["NOD"],
  "Interface.consumer_ids": ["NOD"],
  "Data ownership.authoritative_owner_id": ["ACT"],
  "Data ownership.authoritative_store_id": ["STR"],
  "Data ownership.write_authority": ["ACT"],
  "Data ownership.readers": ["ACT"],
  "Runtime topology.trust_zone_ids": ["TRZ"],
  "Runtime node.responsibility_ids": ["RSP"],
  "Runtime node.deployment_id": ["DEP"],
  "Runtime connection.source_node_id": ["NOD"],
  "Runtime connection.target_node_id": ["NOD"],
  "Runtime connection.interface_id": ["IFC"],
  "Security boundary.trust_zone_id": ["TRZ"],
  "Observability.owner_id": ["ACT"],
  "Risk.owner_id": ["ACT"],
  "Blocking unknown.affected_record_ids": ["DEC", "ACT", "STR", "TRZ", "BND", "RSP", "IFC", "DAT", "TOP", "NOD", "QLT", "FLR", "SEC", "DEP", "OBS", "RSK", "UNK"],
  "Blocking unknown.resolution_owner": ["ACT"]
}
```

Every matrix value is an ID or ID array resolving to exactly one active record
of an allowed prefix. Thus `inside` is NOD/STR and `outside` is ACT/NOD/STR;
owners, readers, write authority, and resolution owners are ACT IDs, never
arbitrary roles, names, or permission strings. Reject wrong-kind and dangling
references. Evidence `artifact_id` resolves to its registered artifact;
`source_refs` and `requirement_refs` follow the rules below.

## Evidence and Inherited References

Each Evidence source kind is `profile | requirement | approval`. Profile and
Requirement sources bind registered artifacts and precise locators. Approval
evidence is a Manifest approval entry: its `artifact_id` and `content_hash` bind
the approved registered artifact. A new session decision must first enter an
approved Requirement or a formal approval record; it is never direct evidence
or a fact merely because it appeared in conversation.

Every material record has its own nonempty unique `source_refs` resolving to
exactly one Evidence source and nonempty unique `requirement_refs` resolving to
active approved registered Requirements. The other material records therefore
own nonempty `source_refs` and `requirement_refs`; evidence and the ledger are
not material records.

`source_refs` is a nonempty array of unique `SRC-*` strings that resolve to
exactly one `evidence_sources` entry. `requirement_refs` is a nonempty array of
unique active approved Requirement IDs that resolve to registered Requirement
artifacts.

### Inheritance matrix

```json
{
  "Interface error": "Interface",
  "Compatibility": "Interface",
  "Runtime node": "Runtime topology",
  "Runtime connection": "Runtime topology",
  "Measure": "Quality scenario"
}
```

Nested records in this matrix omit refs and inherit exactly the parent's valid
`source_refs` and `requirement_refs`. No other record may inherit them.

## Coverage and Coding Semantics

The graph-set invariant is `domain(requirement_coverage) = active-approved-requirement-IDs = satisfies = depends_on - {current-profile-ID}`.

### Coverage relation

```json
{
  "left": "record_id in requirement_coverage[REQ]",
  "operator": "iff",
  "right": "REQ in record.requirement_refs"
}
```

Apply this biconditional for every material record and every active approved
Requirement. Every coverage value contains existing type-compatible material
record IDs only. A coverage value is a nonempty array of record IDs, including a
blocking unknown ID only when its blocker is valid; nested records use their
parent's ID and inherited refs.
Reject either direction of a mismatch, missing values, extra Requirements, and
dangling, duplicate, or incompatible IDs. A blocking unknown ID is allowed only
with `status: blocked`; empty blockers and complete nonblocking coverage are
required for `approval-required`.

For data ownership, name the authoritative ACT owner, STR store, ACT write
authority and readers; only listed write-authority actors may mutate. Interfaces
state closed errors and compatibility. Each quality scenario states its stimulus
and measure. Failure handling states detection and recovery. Security binds each
TRZ trust boundary to a control. Deployment states its rollback trigger and
rollback procedure.
Observability states ACT owners, alerts, and runbooks. Risks state ACT owners
and mitigations; blockers state evidence needed and ACT resolution owners.

`artifact-graph validate` checks only graph and lifecycle integrity; it does not
prove Machine Architecture content-schema validity. Apply this instruction
contract before registration and fail closed on any violation.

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
