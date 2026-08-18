# Test Spec Contract

This instruction-only contract is not an executable runtime schema. Emit one
ordinary JSON object. Every listed object is closed: every key is required;
unknown keys, sparse arrays, embedded records in ID fields, and duplicate list
values are forbidden.

## Contents

- Closed shapes
- Types and cardinalities
- Identity, ledger, and resolution
- Evidence and inherited references
- Oracle, determinism, and coverage semantics

## Closed Shapes

- **Root** — exact keys: `schema_version`, `artifact_type`, `test_spec_id`, `upstream_artifacts`, `id_ledger`, `evidence_sources`, `fixtures`, `schedule_fixtures`, `fault_injections`, `cases`, `coverage`, `decisions`, `blocking_unknowns`
- **Upstream artifact** — exact keys: `artifact_id`, `artifact_type`, `status`, `content_hash`
- **ID ledger** — exact keys: `high_water_marks`, `retired_ids`
- **High-water marks** — exact keys: `TEST`, `SRC`, `FIX`, `SCH`, `FLT`, `TCS`, `STP`, `DEC`, `UNK`
- **Evidence source** — exact keys: `source_id`, `kind`, `artifact_id`, `locator`, `content_hash`
- **Evidence locator** — exact keys: `kind`, `value`
- **Fixture** — exact keys: `fixture_id`, `name`, `kind`, `locator`, `integrity_hash`, `source_refs`
- **Schedule fixture** — exact keys: `schedule_id`, `name`, `participants`, `interleaving`, `barriers`, `source_refs`
- **Fault injection** — exact keys: `fault_id`, `injection_point`, `trigger`, `failure_mode`, `reset`, `source_refs`
- **Test case** — exact keys: `case_id`, `name`, `target`, `level`, `command`, `red_observation`, `configuration`, `setup`, `action`, `oracle`, `teardown`, `fixture_refs`, `schedule_fixture_refs`, `fault_injection_refs`, `behavior_refs`, `failure_branch_refs`, `concurrency_rule_refs`, `security_boundary_refs`, `migration_rule_refs`, `rollback_rule_refs`, `determinism`, `evidence`, `source_refs`, `requirement_refs`
- **Target** — exact keys: `kind`, `upstream_ref`, `public_locator`
- **Command** — exact keys: `executable`, `executable_source_id`, `arguments`, `working_directory`
- **RED observation** — exact keys: `expected_exit_code`, `assertion_id`, `operator`, `expected_value`, `observed_value`
- **Configuration** — exact keys: `files`, `environment`, `options`
- **Step** — exact keys: `step_id`, `sequence`, `operation`, `inputs`
- **Action** — exact keys: `operation`, `inputs`
- **Oracle** — exact keys: `observation`, `observation_point`, `comparator`, `expected`, `basis_ref`
- **Determinism** — exact keys: `clock`, `randomness`, `scheduling`, `external_io`, `repeat_policy`
- **Evidence** — exact keys: `captures`, `redactions`, `retention`
- **Coverage** — exact keys: `requirements`, `behaviors`, `failure_branches`, `concurrency_rules`, `security_boundaries`, `migration_rules`, `rollback_rules`
- **Coverage entry** — exact keys: `upstream_ref`, `case_ids`
- **Qualified record reference** — exact keys: `artifact_id`, `record_id`
- **Decision node** — exact keys: `decision_id`, `question`, `options`, `chosen`, `rationale`, `provenance`, `fact_refs`
- **Decision option** — exact keys: `label`, `rejected_reason`
- **Blocking unknown** — exact keys: `unknown_id`, `question`, `evidence_needed`, `affected_case_ids`, `resolution_owner`, `source_refs`, `requirement_refs`

## Types and Cardinalities

`schema_version` is `"1.0"`; `artifact_type` is `"test-spec"`; ordinary text
is nonempty. `test_spec_id` and all record IDs are strings. Hashes match
`^sha256:[a-f0-9]{64}$`. Fixture `integrity_hash` uses that exact SHA-256
format. Each Step `sequence` is a positive integer. Within each setup and each
teardown array, sequence values are unique and strictly increasing in array
order.

The deterministic checker executes both root constants and every cardinality
declared here. In particular, `upstream_artifacts`, `evidence_sources`, and
`cases` cannot be empty, nor can any declared 1..n reference or ID list.

Upstream `artifact_type` is `project-profile | requirements | architecture |
high-level-design | detailed-design`; its `status` equals the registered current
status. Requirements and Architecture are `approved`; selected Profile,
High-Level Design, and Detailed Design are `ready`.

`upstream_artifacts`, `evidence_sources`, and `cases` contain 1..n records.
`id_ledger` and `coverage` are single records. Fixtures, schedule fixtures,
fault injections, and blocking unknowns contain 0..n records. Setup and teardown
contain 0..n Step records; target, command, configuration, action, oracle,
determinism, and evidence are each one nested record. Each coverage domain is a
dense array of 0..n Coverage entries. Each Coverage entry has one Qualified
record reference and a nonempty unique TCS `case_ids` array.

Every cross-artifact record reference is a Qualified record reference with
exactly nonempty string `artifact_id` and `record_id`; a naked record ID is
invalid. `requirement_refs`, behavior/failure/concurrency/security/migration/
rollback refs, Oracle `basis_ref`, Target `upstream_ref`, coverage
`upstream_ref`, and blocker `resolution_owner` use this shape. These arrays are
dense and unique by the ordered pair. Local `source_refs`, `fixture_refs`,
`schedule_fixture_refs`, `fault_injection_refs`, `affected_case_ids`, command
arguments, configuration values, Step inputs, and evidence lists remain dense
unique string arrays.

Test-case `level` is `unit | component | integration | contract | system |
acceptance | migration | security | concurrency | fault | failure | error`.
Oracle `observation_point` is `public-interface | persisted-output |
emitted-event | externally-visible-state`.

Each Test case command's failing branch writes exactly one UTF-8 line:
`AI_SDLC_RED_OBSERVATION <canonical JSON>\n`. The JSON exactly equals the
case's closed `red_observation`: a nonzero safe integer `expected_exit_code`,
`assertion_id` equal to `<test_spec_id>#<case_id>::red`, operator
`strict-not-equal`, and unequal JSON `expected_value`/`observed_value`.

- **Evidence source kinds** — exact values: `project-profile`, `requirements`, `architecture`, `high-level-design`, `detailed-design`
- **Evidence locator kinds** — exact values: `record`, `field`, `approval`
- **Fixture kinds** — exact values: `data`, `service`, `identity`, `clock`

An Evidence source `kind` must equal its resolved selected upstream artifact's
`artifact_type`. Values such as `artifact`, `fabricated`, conversation, or
inference are invalid even when nonempty.

Every Command `executable_source_id` selects resolved Evidence from its Test
case's `source_refs`. For a ready candidate, a separate executable-authority
receipt from an independent closed runtime issuer is ready, contains an exact
entry for that SRC, and yields the Command's exact absolute executable.
That receipt is not inserted into the public authoring context and cannot be a
candidate-built object or Project Profile field. If no independently issued
ready receipt is available, the candidate status must be `blocked` with at least
one valid blocker naming the missing authority; a ready candidate is invalid.
A bare command such as `node` is invalid.
A Command `working_directory` is normalized repository-relative POSIX: it is
nonempty and NFC-normalized; it is not POSIX absolute, is not `.` on this
full-chain Test Spec path (the increment light track has no Test Spec and
pins its Increment Design red binding commands to the repository root `.` by
identity), contains no
backslash, NUL, colon-bearing segment, Unicode separator confusable, doubled or
trailing separator, or `.`/`..` segment, and equals its POSIX normalization.
The unified Unicode separator-confusable set is U+2044, U+2215, U+2216,
U+29F5, U+29F8, U+FE68, U+FF0F, and U+FF3C.
Apply and test all eight members independently at both path boundaries:
Command `working_directory` and Fixture `locator`.
The Windows drive designator `^[A-Za-z]:`, uppercase and lowercase Windows
absolute paths, and drive-relative paths such as `C:outside` are invalid.
Configuration lists exact files,
non-secret environment assignments, and options. Setup, action, and teardown
state repeatable operations and inputs. Setup and teardown Step sequence values
are strictly increasing and unique within their respective arrays. Fixtures use
only a closed Fixture kind and an exact SHA-256 integrity hash. Every Schedule fixture owns nonempty participants and an
ordered nonempty interleaving; barriers are explicit local names. Every fault
injection states injection point, trigger, failure mode, and reset procedure.

`decisions` is a dense array of 0..n Decision node records; the same closed
Decision node shape the `## Interaction Protocol` section defines. `options`
contains 2..n Decision option records with unique `label` values;
`rejected_reason` is `null` for exactly the option whose `label` equals
`chosen` and a nonempty string for every other option — a decision with only
one option is invalid. `fact_refs` is a dense unique string array of exact
repository or environment locators.

## Identity, Ledger, and Resolution

- **ID prefixes** — exact values: `TEST`, `SRC`, `FIX`, `SCH`, `FLT`, `TCS`, `STP`, `DEC`, `UNK`

Test Spec IDs match `^TEST-[A-Z]{3}-[0-9]{3}$`. Upstream artifact IDs match
their complete `PROF|REQ|ARCH|HLD|DLD` artifact format with uppercase area and
three-digit suffix. Other active and retired local IDs match
`^(SRC|FIX|SCH|FLT|TCS|STP|DEC|UNK)-[0-9]{6}$`; upstream record IDs use their declared
three-letter prefix and six digits except Requirement records, whose ID equals
their valid Requirement artifact ID. The checker executes these complete
formats; `TEST-x-1` and `SRC-x-1` are invalid. IDs are unique across the object
and never reused. High-water values are nonnegative integers and never decrease.
On repair, preserve the entire `id_ledger`. Allocate a suffix only above that
prefix's high-water mark, then advance the mark. When a record is deleted, add
its ID to unique `retired_ids`; retired IDs are never reused or active.

### ID field prefixes

```json
{
  "Root.test_spec_id": "TEST",
  "Evidence source.source_id": "SRC",
  "Fixture.fixture_id": "FIX",
  "Schedule fixture.schedule_id": "SCH",
  "Fault injection.fault_id": "FLT",
  "Test case.case_id": "TCS",
  "Step.step_id": "STP",
  "Decision node.decision_id": "DEC",
  "Blocking unknown.unknown_id": "UNK",
  "Command.executable_source_id": "SRC",
  "Fixture.source_refs": "SRC",
  "Schedule fixture.source_refs": "SRC",
  "Fault injection.source_refs": "SRC",
  "Test case.source_refs": "SRC",
  "Blocking unknown.source_refs": "SRC",
  "Test case.fixture_refs": "FIX",
  "Test case.schedule_fixture_refs": "SCH",
  "Test case.fault_injection_refs": "FLT",
  "Coverage entry.case_ids": "TCS",
  "Blocking unknown.affected_case_ids": "TCS",
  "ID ledger.retired_ids": ["SRC", "FIX", "SCH", "FLT", "TCS", "STP", "DEC", "UNK"]
}
```

Every listed ID field uses its exact prefix, full width, and ledger. A valid ID
from the wrong family is invalid. `retired_ids` contains only local record
families `SRC|FIX|SCH|FLT|TCS|STP|DEC|UNK`, never a `TEST` artifact ID; each suffix
is at most that family's high-water mark and no retired ID is active. Step IDs
participate in global uniqueness and the STP high-water mark.

Obtain one public stable authoring context with `artifact-graph context <root>
designing-ai-tests` or the public `createStableAuthoringContext` API. Do not call,
export, or reconstruct a low-level context-receipt builder. The context's
`ordered_artifact_ids` and `ordered_projections` are independently policy-selected
authority: current Profile, every active approved Requirement, current approved
Architecture, and the ready High-Level and Detailed Design sets, with repeated
types in unsigned UTF-16 artifact-ID order.

Consume the exact frozen object returned by that public API in the same
invocation. A clone, reconstructed envelope, or synchronized shrink of both the
candidate and apparent upstream set is not authority. Caller-owned
`projectionReceipts`, `manifestSnapshot`, source maps, or same-source ID maps are
forbidden as authority and cannot redefine phase selection. Manifest approvals
and full registered Markdown projections are validated inside the public
context boundary before the object is returned.

`upstream_artifacts` and frontmatter `depends_on` equal that exact ordered set,
with no candidate-selected extras or omissions. Each row binds the corresponding
Projection v1 `artifact_type`, effective status, and `artifact_content_hash`.
That hash is SHA-256 of the full registered Markdown source, not Machine JSON or
a detached record envelope. Each projection must be projector-issued from the
same registered bytes and Manifest node. Candidate-supplied catalogs, projection
objects, ID arrays, hash maps, or source envelopes are never authority.

Projection v1 uses RFC 8785 JCS internally for deterministic projection bytes,
but the registered Machine JSON may use ordinary valid formatting. Consumers do
not recanonicalize raw Machine JSON or accept a detached `{fields, records}`
object. Resolve records and fields only with the shared projection locator API;
field locator values are RFC 6901 JSON Pointers. Approval locators resolve only
against the current full-hash Manifest approval snapshot.

### Coverage pair policy

```json
{
  "requirements": [
    {"artifact_type": "requirements", "semantic_kind": "requirement"}
  ],
  "behaviors": [
    {"artifact_type": "detailed-design", "semantic_kind": "behavior"}
  ],
  "failure_branches": [
    {"artifact_type": "high-level-design", "semantic_kind": "failure-branch"},
    {"artifact_type": "detailed-design", "semantic_kind": "error-mapping"}
  ],
  "concurrency_rules": [
    {"artifact_type": "detailed-design", "semantic_kind": "concurrency-rule"}
  ],
  "security_boundaries": [
    {"artifact_type": "detailed-design", "semantic_kind": "security-boundary"}
  ],
  "migration_rules": [
    {"artifact_type": "detailed-design", "semantic_kind": "migration-rule"}
  ],
  "rollback_rules": [
    {"artifact_type": "detailed-design", "semantic_kind": "migration-rule"},
    {"artifact_type": "detailed-design", "semantic_kind": "transaction-rule"}
  ]
}
```

The `REQ` record is artifact-level identity: every qualified Requirement
reference has `record_id === artifact_id`, and its sole projected descriptor has
that same ID. A `REQ-OTH-*` record cannot be hidden inside `REQ-SYS-*`.

Record IDs are local to their artifact and can repeat in different upstreams.
Resolve a Qualified record reference only inside its named `artifact_id`; that
artifact must occur exactly once in `upstream_artifacts` with the registered
current type, status, and content hash. The pair, never `record_id` alone, is
identity. Reject incomplete or unknown pairs and a known record paired with the
wrong artifact.

### Resolution matrix

```json
{
  "Target.upstream_ref": {
    "REQ": ["requirements"],
    "BEH": ["detailed-design"],
    "FBR": ["high-level-design"],
    "ERR": ["detailed-design"],
    "CON": ["detailed-design"],
    "SEC": ["detailed-design"],
    "MIG": ["detailed-design"],
    "TXN": ["detailed-design"]
  },
  "Oracle.basis_ref": {
    "REQ": ["requirements"],
    "IFC": ["architecture"],
    "QLT": ["architecture"],
    "FBR": ["high-level-design"]
  },
  "Test case.requirement_refs": {"REQ": ["requirements"]},
  "Test case.behavior_refs": {"BEH": ["detailed-design"]},
  "Test case.failure_branch_refs": {
    "FBR": ["high-level-design"],
    "ERR": ["detailed-design"]
  },
  "Test case.concurrency_rule_refs": {"CON": ["detailed-design"]},
  "Test case.security_boundary_refs": {"SEC": ["detailed-design"]},
  "Test case.migration_rule_refs": {"MIG": ["detailed-design"]},
  "Test case.rollback_rule_refs": {
    "MIG": ["detailed-design"],
    "TXN": ["detailed-design"]
  },
  "Blocking unknown.requirement_refs": {"REQ": ["requirements"]},
  "Blocking unknown.resolution_owner": {"ACT": ["architecture"]}
}
```

For each matrix field, the Qualified reference's `record_id` prefix selects an
allowed upstream artifact type. Resolve the record inside exactly that
`artifact_id`; the Target kind equals the resolved record kind. The blocker
`resolution_owner` is a qualified ACT record whose resolved descriptor kind is
exactly `actor` in the current approved Architecture; an ACT-shaped key alone
is insufficient. Reject wrong-kind, wrong-artifact, dangling, incomplete,
duplicate, retired, or hash-mismatched references.

This matrix is immutable internal consumer policy, not an input. Reject or
ignore any caller-provided resolution matrix. In particular, a forged matrix
cannot legalize an Architecture `SEC` descriptor: Test Spec
`security_boundary_refs` accept only Detailed Design `security-boundary`
records.

For Oracle basis resolution, validate the record prefix, selected artifact
type, registered status, and exact current artifact hash before accepting the
record. REQ resolves only to a Requirement in an approved Requirements
artifact. IFC or QLT resolves only to a non-algorithmic interface or quality
contract in approved Architecture. FBR resolves only to a non-algorithmic
failure-branch contract in ready HLD; HLD does not supply IFC or QLT Oracle
authority. No Detailed Design record, algorithm, behavior, implementation
source, or private symbol is Oracle authority, even when `expected` paraphrases
it.

## Evidence and Inherited References

Each Evidence source `artifact_id` resolves to exactly one selected approved or
ready Upstream artifact. Its content hash must equal both that upstream record's
exact current content hash and the registered current hash; matching SHA-256
syntax is insufficient. Reject any different but well-formed hash. Never promote
conversation, convention, or a plausible implementation into evidence.

Each Evidence source locator is a closed `{kind, value}` object. Kind `record`
requires `value` to resolve to a real record inside that exact upstream. Kind
`field` requires an RFC 6901 JSON Pointer `value` resolving to a real projected
Machine field whose registered value is the evidence. Kind `approval` requires
`value` to equal the same upstream artifact ID
and resolve to its current exact-content-hash Manifest approval. Locator kinds
such as `fabricated` or `path`, a pathname disguised as a record, a missing
field, a stale approval, or any unresolved value are invalid.

Fixtures, schedule fixtures, fault injections, test cases, and blockers own
nonempty unique `source_refs`, each resolving to exactly one Evidence source.
Every test case and blocker owns nonempty unique qualified `requirement_refs`,
each resolving to an active approved Requirement in `satisfies`. Nested records
omit refs and inherit exactly their Test case parent's valid refs; no other
inheritance is allowed.

A Fixture uses one closed Fixture kind. Every Fixture locator is normalized
repository-relative POSIX, NFC-normalized, contains no colon-bearing segment or
Unicode separator confusable, and resolves through an external snapshot registry
exposed only by the exact closed object returned by an independent fixture-byte
authority issuer. The issuer keeps the locator-to-bytes registry private and
returns copies of real bytes. A
caller-owned mutable Map, parallel registry, clone, or candidate-plus-registry
synchronized injection has no authority and cannot bootstrap a locator. Its
`integrity_hash` equals the computed SHA-256 of those bytes and matches exact
`^sha256:[a-f0-9]{64}$`; traversal, absolute, non-NFC, colon-bearing,
separator-confusable or missing paths, candidate-built
registry entries, and arbitrary well-formed hashes are invalid.
Each Command's SRC `executable_source_id` occurs in the containing Test case's
valid `source_refs`. For `status: ready`, an independently issued, closed,
separate ready executable-authority receipt contains the same SRC ID and the
Command's exact absolute `executable`; Profile fields and candidate claims do
not authorize executables. For `status: blocked`, unavailable public executable
authority may remain unresolved only when every affected Test case has an
otherwise valid blocker that includes the case ID in `affected_case_ids`, the
Command's `executable_source_id` in `source_refs`, and the exact authority type
`ai-sdlc/executable-authority/1` in `evidence_needed`. An unrelated blocker does
not bind this gap. Missing authority rejects `ready`; a dangling or mismatched
entry rejects any candidate claiming a ready runtime receipt.

### Inheritance matrix

```json
{
  "Target": "Test case",
  "Command": "Test case",
  "Configuration": "Test case",
  "Step": "Test case",
  "Action": "Test case",
  "Oracle": "Test case",
  "Determinism": "Test case",
  "Evidence": "Test case"
}
```

## Oracle, Determinism, and Coverage Semantics

An oracle states an independently observable result at a public interface,
persisted output, emitted event, or externally visible state. Oracle
independence is authority-based: its qualified `basis_ref` resolves only to an
approved Requirement or a non-algorithmic Architecture/HLD contract in the
named exact-current-hash artifact, never to Detailed Design, implementation
source, or a private symbol. The wording of `expected` is not the independence
test. It states outcome rather than method and must not restate the
implementation algorithm, private call sequence, or test action. Evidence
capture must be sufficient to reproduce the comparison.

Each case fixes or controls clock, randomness, scheduling, and external I/O and
states a repeat policy. If determinism cannot be established, record a blocker.
Evidence names captures, redactions, and retention without exposing secrets.

Coverage must include every active Requirement, Detailed Design behavior,
High-Level Design failure branch, Detailed Design error mapping, concurrency
rule, security boundary, migration rule, and migration/transaction rollback rule
selected upstream. Derive membership from the exact `(artifact_type, semantic
kind)` pair in the Coverage pair policy, never from an ID prefix alone.
Architecture may project a `security-boundary`, but that Architecture record must
not enter Test Spec `security_boundaries`; only the Detailed Design pair does.
Normal cases may have empty domain-reference
arrays, but every upstream record has at least one covering case. Case `level`,
resolved Target kind, and coverage refs jointly determine risk obligations;
deleting any one set of refs cannot evade them. Level `concurrency`, Target kind
`concurrency-rule`, or a CON ref requires nonempty `schedule_fixture_refs`
resolving to a closed Schedule fixture with explicit participant interleaving.
Level `fault | failure | error`, Target kind `failure-branch | error-mapping`, or
an FBR/ERR ref requires nonempty `fault_injection_refs` resolving to a closed
Fault injection. Both also specify setup, action, independent oracle, and
teardown. Every case classified by concurrency, fault, failure, or error risk
has setup containing 1..n Steps and teardown containing 1..n Steps; both retain
strictly increasing unique Step sequences.

Each Coverage domain is an array of closed Coverage entries. Every entry's
qualified `upstream_ref` is unique within its domain, resolves by exact
`artifact_id` plus local `record_id`, and has nonempty unique local `case_ids`.
Object maps keyed by naked upstream record IDs are forbidden.

Derive the complete coverage authority after stable-context identity, lifecycle,
full-Markdown hash, and projector-receipt validation. Apply the Coverage pair
policy to projected semantic kinds. The shared projector already enforces owned
record identity and container kind; the TEST consumer must not replace that
authority with a prefix-only table. A caller-supplied `coverageRefs`,
parallel domain array, or other candidate-owned inventory has no authority and
must be ignored or rejected. Adding a current record to any selected attested
Projection v1 receipt without corresponding bidirectional coverage blocks
`ready`.

### Coverage relation

```json
{
  "operator": "iff",
  "domains": {
    "requirements": "requirement_refs",
    "behaviors": "behavior_refs",
    "failure_branches": "failure_branch_refs",
    "concurrency_rules": "concurrency_rule_refs",
    "security_boundaries": "security_boundary_refs",
    "migration_rules": "migration_rule_refs",
    "rollback_rules": "rollback_rule_refs"
  }
}
```

For each domain and Coverage entry, `case_id in entry.case_ids` iff a reference
with the exact same `{artifact_id, record_id}` occurs in the case's corresponding
domain-reference field. Apply this bidirectional iff to every case and every
required qualified upstream record. The qualified Requirements domain's
artifact IDs equal the active approved Requirement set and frontmatter
`satisfies`. Reject missing or extra entries, empty coverage, either direction
of mismatch, naked IDs, or invalid TCS IDs.

Nonempty `blocking_unknowns` occurs if and only if `status: blocked`; empty
`blocking_unknowns` occurs if and only if `status: ready`. Any identity, hash,
reference, locator, command, fixture, Step order, oracle, determinism, evidence,
or coverage defect must first create a blocker and therefore requires
`status: blocked`. Complete validity and coverage with zero blockers requires
`status: ready`; blocked-with-zero and ready-with-nonzero are both invalid.

`artifact-graph validate` checks only graph and lifecycle integrity; it does not
prove Test Spec content-schema validity. Apply this instruction contract before
registration and fail closed on every violation.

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
