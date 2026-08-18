# Detailed Design Contract

This instruction-only contract is not an executable runtime schema. Emit one
ordinary JSON object. Every listed object is closed: all keys are required and
unknown keys, sparse arrays, embedded records in ID fields, and duplicate list
values are forbidden.

## Contents

- Closed shapes
- Types and cardinalities
- Exact targets and implementation semantics
- Identity, ledger, and resolution
- Evidence and inherited references
- Coverage and readiness

## Closed Shapes

- **Root** — exact keys: `schema_version`, `artifact_type`, `detailed_design_id`, `upstream_artifacts`, `id_ledger`, `evidence_sources`, `source_layout`, `files`, `symbols`, `signatures`, `behaviors`, `state_transitions`, `error_mappings`, `transactions`, `dependency_changes`, `security_changes`, `observability_changes`, `migrations`, `concurrency_policies`, `requirement_coverage`, `responsibility_coverage`, `decisions`, `blocking_unknowns`
- **Upstream artifact** — exact keys: `artifact_id`, `artifact_type`, `status`, `content_hash`
- **Qualified record reference** — exact keys: `artifact_id`, `record_id`
- **Coverage entry** — exact keys: `upstream_ref`, `record_ids`
- **ID ledger** — exact keys: `high_water_marks`, `retired_ids`
- **High-water marks** — exact keys: `DLD`, `SRC`, `LAY`, `FIL`, `SYM`, `SIG`, `BEH`, `STA`, `ERR`, `TXN`, `DEP`, `SEC`, `OBS`, `MIG`, `CON`, `DEC`, `UNK`
- **Evidence source** — exact keys: `source_id`, `kind`, `artifact_id`, `locator`, `content_hash`
- **Evidence locator** — exact keys: `kind`, `value`
- **Source layout** — exact keys: `layout_id`, `manifest_path`, `approved_new_file_roots`, `source_refs`, `requirement_refs`, `responsibility_refs`
- **File change** — exact keys: `file_id`, `path`, `change_kind`, `source_layout_id`, `symbol_ids`, `source_refs`, `requirement_refs`, `responsibility_refs`
- **Symbol change** — exact keys: `symbol_id`, `file_id`, `qualified_name`, `symbol_kind`, `change_kind`, `signature_id`, `behavior_ids`, `transaction_ids`, `concurrency_ids`, `source_refs`, `requirement_refs`, `responsibility_refs`
- **Signature** — exact keys: `signature_id`, `symbol_id`, `inputs`, `outputs`, `throws`, `source_refs`, `requirement_refs`, `responsibility_refs`
- **Signature input** — exact keys: `name`, `type`, `required`, `validation`
- **Signature output** — exact keys: `type`, `meaning`
- **Behavior** — exact keys: `behavior_id`, `symbol_id`, `preconditions`, `postconditions`, `invariants`, `algorithm`, `state_transition_ids`, `error_mapping_ids`, `source_refs`, `requirement_refs`, `responsibility_refs`
- **State transition** — exact keys: `transition_id`, `symbol_id`, `from_state`, `event`, `guard`, `to_state`, `side_effects`, `source_refs`, `requirement_refs`, `responsibility_refs`
- **Error mapping** — exact keys: `error_id`, `symbol_id`, `condition`, `internal_error`, `external_error`, `retryable`, `recovery`, `source_refs`, `requirement_refs`, `responsibility_refs`
- **Transaction** — exact keys: `transaction_id`, `symbol_ids`, `boundary`, `isolation`, `atomicity`, `idempotency`, `commit_condition`, `rollback`, `source_refs`, `requirement_refs`, `responsibility_refs`
- **Dependency change** — exact keys: `dependency_id`, `manifest_path`, `change_kind`, `package_name`, `from_version`, `to_version`, `reason`, `symbol_ids`, `source_refs`, `requirement_refs`, `responsibility_refs`
- **Security change** — exact keys: `security_id`, `enforcement_file_id`, `enforcement_symbol_id`, `threat`, `control`, `verification`, `source_refs`, `requirement_refs`, `responsibility_refs`
- **Observability change** — exact keys: `observation_id`, `instrumentation_file_id`, `instrumentation_symbol_id`, `signal`, `fields`, `privacy`, `alert_condition`, `runbook`, `source_refs`, `requirement_refs`, `responsibility_refs`
- **Migration** — exact keys: `migration_id`, `migration_file_id`, `target_ids`, `preconditions`, `forward_algorithm`, `compatibility_window`, `rollback_trigger`, `rollback_algorithm`, `verification`, `source_refs`, `requirement_refs`, `responsibility_refs`
- **Concurrency policy** — exact keys: `concurrency_id`, `scope_symbol_ids`, `mode`, `strategy`, `ordering`, `conflict_detection`, `retry`, `deadlock_handling`, `source_refs`, `requirement_refs`, `responsibility_refs`
- **Decision node** — exact keys: `decision_id`, `question`, `options`, `chosen`, `rationale`, `provenance`, `fact_refs`
- **Decision option** — exact keys: `label`, `rejected_reason`
- **Blocking unknown** — exact keys: `unknown_id`, `question`, `evidence_needed`, `affected_record_ids`, `resolution_owner`, `source_refs`, `requirement_refs`, `responsibility_refs`

## Types and Cardinalities

`schema_version` is `"1.0"`; `artifact_type` is `"detailed-design"`.
IDs and ordinary text are nonempty strings. `required` and `retryable` are
booleans. All plural values are dense arrays; string arrays are unique.
Evidence `locator` is one closed Evidence locator object, never prose.

`source_layout` and `id_ledger` are single records. `upstream_artifacts`,
`evidence_sources`, `files`, `symbols`, `signatures`, `behaviors`,
`concurrency_policies`, `requirement_coverage`, and `responsibility_coverage`
contain 1..n records. Other root collections contain 0..n records. Every File change has
1..n `symbol_ids`. Every Symbol change has one Signature, 1..n behaviors, and
1..n `concurrency_ids`; `transaction_ids` may be empty. Signature `inputs` may
be empty, `outputs` contains 1..n records, and `throws` is a unique text array.
Behavior prose arrays are nonempty; transition and error arrays may be empty.
Reject every empty value declared 1..n; neither later resolution nor coverage
can substitute for this cardinality check.
Each `requirement_refs` and `responsibility_refs` value is a dense unique array
of Qualified record references. Each coverage value is a Coverage entry, not an
object property keyed by a foreign record ID. `resolution_owner` is one
Qualified record reference.

Every direct enum is closed by the Enum policy below. Evidence `kind` is closed
separately by the Evidence kind policy.

### Enum policy

```json
{
  "File change.change_kind": ["create", "modify", "delete"],
  "Symbol change.change_kind": ["add", "modify", "delete"],
  "Symbol change.symbol_kind": ["function", "method", "class", "type", "constant", "module", "schema", "migration", "configuration"],
  "Dependency change.change_kind": ["create", "modify"],
  "Concurrency policy.mode": ["none", "policy"]
}
```

Reject every nonmember before path, symbol, or concurrency semantics; a
nonempty invented value is not an enum member.

`decisions` is a dense array of 0..n Decision node records; the same closed
Decision node shape the `## Interaction Protocol` section defines. `options`
contains 2..n Decision option records with unique `label` values;
`rejected_reason` is `null` for exactly the option whose `label` equals
`chosen` and a nonempty string for every other option — a decision with only
one option is invalid. `fact_refs` is a dense unique string array of exact
repository or environment locators.

## Exact Targets and Implementation Semantics

Every path is a normalized repository-relative POSIX path: reject a POSIX
absolute path, every colon (including Windows drive designators and NTFS
alternate-data-stream syntax), backslash/UNC syntax, ASCII controls, Unicode
slash confusables (`U+2044`, `U+2215`, `U+29F8`, `U+FF0F`), empty segment, `.`
or `..` segment, doubled separator, non-NFC normalization drift, or trailing separator as
unsafe. Paths are case-exact. Both Source layout
`manifest_path` and Dependency change `manifest_path` use exactly this same
rule as File `path`. Every `approved_new_file_roots` member also passes this
complete rule before it can authorize a new path. A modified or deleted file
must resolve in the observed repository.
A new file must not already exist and must be beneath one of the
evidence-approved Source layout roots; a new path outside the approved source
layout blocks. Resolve existence only against the registered repository
snapshot: `create` means absent, while `modify | delete` means present.

The registered repository snapshot is the single repository authority: one Map
maps every existing path to its exact existing Symbol set. File existence,
Symbol existence, Dependency manifest existence, and `repository-locator`
Evidence all derive from that same Map. Separate path, Symbol, or Profile
repository-locator sets are forbidden because they can contradict the snapshot.

Every symbol names one exact `qualified_name` in one File change. A modified or
deleted symbol must resolve in the evidence-backed repository symbol inventory;
an unknown existing path or symbol must block. An added symbol must not collide
with an existing qualified target. Against that same snapshot, `add` means
absent and `modify | delete` means present. File paths are unique, and `(path, qualified_name)`
pairs are unique. Reject duplicate or conflicting file writes and symbol writes.
For each File, `symbol_ids` equals exactly all Symbols whose `file_id` names that
File; every Symbol must be reflected by that File. This File/Symbol
biconditional rejects either one-sided link and every ownership mismatch.
A created File owns only added Symbols; a deleted File owns only deleted Symbols;
a modified File may own added, modified, or deleted Symbols. Reject an
incompatible operation pair before repository Symbol-existence checks.

For each Symbol, `signature_id` resolves to exactly one Signature whose
`symbol_id` returns that same Symbol. Every Signature is referenced by exactly
one Symbol, and that Symbol is the Signature's `symbol_id`. This
Symbol/Signature ownership biconditional rejects swapped, missing, duplicate,
or foreign ownership.

A Signature closes typed inputs, outputs, and throws. A Behavior closes
preconditions, postconditions, invariants, an ordered algorithm, state
transition references, and error mapping references. Each State transition
defines its guard and side effects. Each Error mapping defines internal-to-
external behavior, retryability, and recovery.

For each Behavior, `state_transition_ids` equals exactly all State transitions
whose `symbol_id` equals the Behavior `symbol_id`; every such transition is
referenced back by that Behavior. Apply the same biconditional and same-symbol
rule to `error_mapping_ids` and Error mappings. A transition or error owned by a
different symbol cannot satisfy the relation.

Each persistence Transaction names exact symbols plus its boundary, isolation,
atomicity, idempotency, commit condition, and rollback. Dependency changes name
an exact safe repository-relative manifest path, package, version movement,
reason, and consumers. Dependency `change_kind` is `create | modify`: `create`
requires an absent manifest path and `modify` requires a present path in the
same registered repository snapshot.
Security and observability changes bind controls or instrumentation to an exact
file and symbol; observability also closes signal fields, privacy treatment,
alert condition, and runbook. For each Security change, the enforcement Symbol's
`file_id` must equal `enforcement_file_id`. For each Observability change, the
instrumentation Symbol's `file_id` must equal `instrumentation_file_id`.
Independently valid File and Symbol IDs from different ownership pairs fail.

For each Symbol, `transaction_ids` equals exactly the Transactions whose
`symbol_ids` contain that Symbol; both directions are required. A Transaction
cannot satisfy a Symbol unless it lists that same Symbol.

Every Migration names an exact migration file and targets, forward algorithm,
compatibility window, rollback trigger, rollback algorithm, and verification.
Concurrency is specified explicitly as `none` or a complete `policy`. For
`none`, `strategy`, `ordering`, `conflict_detection`, `retry`, and
`deadlock_handling` are exactly `"not-applicable"`. For `policy`, every one is a
substantive nonempty rule. Every symbol is in at least one policy scope.
For each Symbol, `concurrency_ids` equals exactly all Concurrency policies whose
`scope_symbol_ids` contain that Symbol; both directions are required. A policy
cannot satisfy a Symbol unless it lists that same Symbol.

## Identity, Ledger, and Resolution

- **ID prefixes** — exact values: `DLD`, `SRC`, `LAY`, `FIL`, `SYM`, `SIG`, `BEH`, `STA`, `ERR`, `TXN`, `DEP`, `SEC`, `OBS`, `MIG`, `CON`, `DEC`, `UNK`

### Artifact ID formats

```json
{
  "project-profile": "^PROF-[A-Z]{3}-[0-9]{3}$",
  "requirements": "^REQ-[A-Z]{3}-[0-9]{3}$",
  "architecture": "^ARCH-[A-Z]{3}-[0-9]{3}$",
  "high-level-design": "^HLD-[A-Z]{3}-[0-9]{3}$",
  "detailed-design": "^DLD-[A-Z]{3}-[0-9]{3}$"
}
```

### Local ID formats

```json
{
  "SRC": "^SRC-[0-9]{6}$",
  "LAY": "^LAY-[0-9]{6}$",
  "FIL": "^FIL-[0-9]{6}$",
  "SYM": "^SYM-[0-9]{6}$",
  "SIG": "^SIG-[0-9]{6}$",
  "BEH": "^BEH-[0-9]{6}$",
  "STA": "^STA-[0-9]{6}$",
  "ERR": "^ERR-[0-9]{6}$",
  "TXN": "^TXN-[0-9]{6}$",
  "DEP": "^DEP-[0-9]{6}$",
  "SEC": "^SEC-[0-9]{6}$",
  "OBS": "^OBS-[0-9]{6}$",
  "MIG": "^MIG-[0-9]{6}$",
  "CON": "^CON-[0-9]{6}$",
  "DEC": "^DEC-[0-9]{6}$",
  "UNK": "^UNK-[0-9]{6}$"
}
```

### Primary ID prefix policy

```json
{
  "ID ledger.retired_ids": ["SRC", "LAY", "FIL", "SYM", "SIG", "BEH", "STA", "ERR", "TXN", "DEP", "SEC", "OBS", "MIG", "CON", "DEC", "UNK"],
  "Evidence source.source_id": ["SRC"],
  "Source layout.layout_id": ["LAY"],
  "File change.file_id": ["FIL"],
  "Symbol change.symbol_id": ["SYM"],
  "Signature.signature_id": ["SIG"],
  "Behavior.behavior_id": ["BEH"],
  "State transition.transition_id": ["STA"],
  "Error mapping.error_id": ["ERR"],
  "Transaction.transaction_id": ["TXN"],
  "Dependency change.dependency_id": ["DEP"],
  "Security change.security_id": ["SEC"],
  "Observability change.observation_id": ["OBS"],
  "Migration.migration_id": ["MIG"],
  "Concurrency policy.concurrency_id": ["CON"],
  "Decision node.decision_id": ["DEC"],
  "Blocking unknown.unknown_id": ["UNK"],
  "Material.source_refs": ["SRC"],
  "Coverage entry.record_ids": ["LAY", "FIL", "SYM", "SIG", "BEH", "STA", "ERR", "TXN", "DEP", "SEC", "OBS", "MIG", "CON", "UNK"],
  "Qualified requirement record_id": ["REQ"],
  "Qualified responsibility record_id": ["CRS"],
  "Resolution owner.record_id": ["ACT"]
}
```

Validate every complete artifact ID against the format for its declared type;
prefix-only checks are insufficient. Validate every primary ID with this
policy, every local reference with the Resolution matrix, and every aggregate
ID with its declared prefix set. A six-digit ID of the wrong record class is
invalid. Retired IDs are local only: DLD artifact IDs cannot appear there.
IDs are unique across the object and never reused. High-water values are
nonnegative integers and never decrease. On repair, preserve the entire `id_ledger`.
Allocate an ID only with a numeric suffix greater than that
prefix's high-water mark, then advance the mark. When a record is deleted,
append its ID to unique `retired_ids`; its numeric suffix must be at or below
that local prefix's preserved high-water mark. Retired IDs are never reused or
active.

### Resolution matrix

```json
{
  "File change.source_layout_id": ["LAY"],
  "File change.symbol_ids": ["SYM"],
  "Symbol change.file_id": ["FIL"],
  "Symbol change.signature_id": ["SIG"],
  "Symbol change.behavior_ids": ["BEH"],
  "Symbol change.transaction_ids": ["TXN"],
  "Symbol change.concurrency_ids": ["CON"],
  "Signature.symbol_id": ["SYM"],
  "Behavior.symbol_id": ["SYM"],
  "Behavior.state_transition_ids": ["STA"],
  "Behavior.error_mapping_ids": ["ERR"],
  "State transition.symbol_id": ["SYM"],
  "Error mapping.symbol_id": ["SYM"],
  "Transaction.symbol_ids": ["SYM"],
  "Dependency change.symbol_ids": ["SYM"],
  "Security change.enforcement_file_id": ["FIL"],
  "Security change.enforcement_symbol_id": ["SYM"],
  "Observability change.instrumentation_file_id": ["FIL"],
  "Observability change.instrumentation_symbol_id": ["SYM"],
  "Migration.migration_file_id": ["FIL"],
  "Migration.target_ids": ["FIL", "SYM", "TXN"],
  "Concurrency policy.scope_symbol_ids": ["SYM"],
  "Blocking unknown.affected_record_ids": ["LAY", "FIL", "SYM", "SIG", "BEH", "STA", "ERR", "TXN", "DEP", "SEC", "OBS", "MIG", "CON", "UNK"]
}
```

Every matrix value resolves to exactly one active local record of an allowed
prefix. Reject dangling and wrong-kind references. File/symbol, symbol/signature,
symbol/behavior, and symbol/concurrency links agree in both directions. A
Security or Observability symbol belongs to its named file. Migration targets
and transaction participants are exact.

### Cross-artifact resolution

`upstream_artifacts` is ordered exactly like frontmatter `depends_on`, with no
extras or omissions. It equals the independent
`designing-ai-implementation` phase-policy selection in the stable projector-
issued context receipt: current ready Profile, approved Requirements in
unsigned UTF-16 ID order, approved Architecture, then ready HLDs in unsigned
UTF-16 ID order. Each entry has the registered artifact's exact current
type, status, and content hash. Every Evidence source `artifact_id` names one
such entry and its `content_hash` equals that entry's current hash.

Every cross-artifact record reference is one closed Qualified record reference;
a naked upstream record ID is forbidden. Resolve `record_id` only inside the
artifact selected by `artifact_id`, after verifying that artifact's exact
current hash. Equal local IDs in two artifacts are distinct qualified refs.
Requirement refs select active approved Requirement records in their named
Requirement artifacts. Responsibility refs select Component responsibility
records in their named ready High-Level Designs. `resolution_owner` selects an
`ACT-*` Actor in the named approved Architecture. A record that exists under a
different artifact does not satisfy the reference.

### Projector-issued High-Level Design projections

The public `artifact-graph context <root> designing-ai-implementation` command
is the only catalog entry point. Its stable capability receipt binds one
Manifest revision and etag, the independently selected IDs, every complete
registered Markdown hash, and every Projection v1 catalog. Reject a plain
object that merely resembles the receipt and reject caller maps of source
bytes, hashes, records, approvals, expected upstream IDs, or coverage domains.
Full Markdown bytes remain the only artifact content authority; each projection
is a deterministic derived view.

### HLD projection kind policy

```json
{
  "SRC": "evidence-source",
  "CMP": "component",
  "CRS": "component-responsibility",
  "DEP": "dependency",
  "IAL": "interface-allocation",
  "DOR": "data-ownership-reference",
  "DFL": "data-flow",
  "HOP": "data-flow-hop",
  "SEQ": "sequence",
  "STP": "sequence-step",
  "FBR": "sequence-failure-branch",
  "UNK": "blocking-unknown"
}
```

Before record resolution, Evidence, or coverage derivation, use the frozen
projector registry's owned record descriptors. Each descriptor is closed to
semantic `kind`, RFC 6901 `pointer`, and exact copied `value`; its ID and kind
must match this policy. Malformed, unknown, or wrong-kind Machine records fail
projection instead of disappearing from a derived domain.

Resolve all HLD records from those same context projections. Derive the
complete qualified responsibility domain by selecting every record whose
semantic kind is `component-responsibility` from every selected ready HLD.
Never accept a caller-supplied
responsibility list, cached record map, or parallel coverage domain as
authority. A newly projected current component responsibility, even with a
synchronized candidate upstream/hash/source shrink, must appear in Detailed
Design responsibility refs and coverage or block.

## Evidence and Inherited References

### Evidence kind policy

```json
{
  "profile": {"artifact_type": "project-profile", "status": "ready"},
  "requirement": {"artifact_type": "requirements", "status": "approved"},
  "architecture": {"artifact_type": "architecture", "status": "approved"},
  "high-level-design": {"artifact_type": "high-level-design", "status": "ready"}
}
```

Evidence kinds outside this closed policy are invalid. Each source's selected
upstream artifact must have exactly the type and status bound to its kind.

### Evidence locator policy

```json
{
  "profile": ["field", "repository-locator"],
  "requirement": ["record", "approval"],
  "architecture": ["record", "approval"],
  "high-level-design": ["record"]
}
```

Reject a locator kind outside the union of this policy or one not allowed for
the source kind. Resolve `field` as an RFC 6901 pointer in the bound Profile
projection's `fields`. Resolve `record` inside the selected projection's owned
`records`; its descriptor supplies the exact RFC 6901 pointer. Resolve
`repository-locator` only through a separate registered repository-authority
receipt after applying repository-relative path safety; never fabricate it as a
Profile field. Resolve `approval` only through the complete same-revision
Manifest approval ledger and the full Markdown hash for the selected approved
Requirement or Architecture. Missing, fabricated, cross-artifact, unsafe, or
merely plausible locator values fail.

Each upstream Profile, Requirement, Architecture, and High-Level Design has at
least one Evidence source whose `artifact_id` and `content_hash` bind the
registered exact-current artifact version; its closed `locator` identifies the
supporting field, record, repository location, or approval authority.
Repository facts use an exact locator in the separate repository authority;
never treat convention or plausibility as evidence. Approval is established by
the type-specific approved upstream status, not an open-ended Evidence kind.

Every material record has nonempty unique `source_refs`, `requirement_refs`, and
`responsibility_refs`. `source_refs` resolves to exactly one Evidence source;
the other two arrays contain only resolved Qualified record references under
the cross-artifact rules. Evidence, upstream bindings, and the ledger are not
material records. The other material records own their own nonempty
`source_refs`, `requirement_refs`, and `responsibility_refs`.

### Inheritance matrix

```json
{
  "Signature input": "Signature",
  "Signature output": "Signature"
}
```

Only these nested records omit refs and inherit exactly their parent's valid
three ref arrays. No other record may inherit references.

## Coverage and Readiness

The set of `requirement_coverage[*].upstream_ref` equals the qualified active
approved Requirement record set; its artifact-ID projection equals `satisfies`.
The set of `responsibility_coverage[*].upstream_ref` equals the qualified active
Component responsibility set dynamically derived from the attested catalogs of
all current ready High-Level Designs.
Duplicate local record IDs in different artifacts require separate entries.

### Coverage relations

```json
{
  "requirement": {
    "left": "record_id in coverage_entry.record_ids",
    "operator": "iff",
    "right": "coverage_entry.upstream_ref in record.requirement_refs"
  },
  "responsibility": {
    "left": "record_id in coverage_entry.record_ids",
    "operator": "iff",
    "right": "coverage_entry.upstream_ref in record.responsibility_refs"
  }
}
```

Each coverage collection is a dense array of closed Coverage entries. Apply
each coverage biconditional to every material record and every qualified member
of its upstream domain. `record_ids` is a nonempty unique array of existing
material record IDs. A valid blocker ID may appear only with `status: blocked`.
Reject either direction of a mismatch, an omitted, extra, naked, or duplicate
upstream ref, an empty value, or an incompatible, dangling, or duplicate local
record ID.

Any identity, evidence, reference, coverage, path, symbol, write-conflict,
algorithm, state, error, transaction, dependency, security, observability,
migration, rollback, or concurrency gap creates a Blocking unknown and requires
`status: blocked`. Only no blockers and a complete closed object permits
`status: ready`.

`artifact-graph validate` checks only graph and lifecycle integrity; it does not
prove Detailed Design content-schema validity. Apply this instruction contract
before registration and fail closed on every violation.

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
