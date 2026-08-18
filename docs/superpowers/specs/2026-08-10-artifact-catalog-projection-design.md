# Registered Artifact Catalog Projection Design

## Purpose

Replace the design-chain's synthetic catalog envelopes with one cross-runtime
projection derived from real registered Markdown artifacts. The registered
artifact file is the only content authority. A catalog is a deterministic view,
never a second source of truth.

## Authority model

For every consumed upstream, the core must use one stable snapshot of the full
Markdown file. It first verifies `SHA-256(full bytes) == Manifest.content_hash`,
then decodes strict UTF-8, parses frontmatter, extracts the type-specific Machine
JSON block, validates projection-critical structure and identity, and projects a
catalog from that same parsed value. It never hashes a synthetic JSON envelope
and calls that the artifact `content_hash`.

The immutable source declaration and the mutable workflow state are distinct:
frontmatter carries the declared status while the Manifest node carries the
effective current status. Approval, invalidation, or staleness never requires
rewriting the artifact file. Downstream status gates use effective status.

`projection_hash` is the SHA-256 of the RFC 8785 JCS projection and exists only
in the outer API receipt. It is not a key of the closed projection, is not stored
as a second Manifest authority, and never replaces the full artifact
`content_hash`. A routed-context receipt additionally binds the Manifest revision
because effective status and approvals may change without changing source bytes.

## Exact source parsing

The complete source has strict UTF-8 without a BOM and is at most 4 MiB.
Frontmatter has exactly the existing ten keys: `schema_version`, `artifact_id`,
`artifact_type`, `project_id`, `status`, `depends_on`, `satisfies`,
`implemented_by`, `verified_by`, and `supersedes`. Identity, type, project,
and every relation agree with the registered node. Source `status` must be one
of the type's allowed declared authoring states; it is not compared for equality
with the mutable effective `node.status`. `node.path`
belongs only to the Manifest/file snapshot and is never a frontmatter field.
Declared and effective status are both valid but need not be equal.

Declared source status is closed by type: Profile `ready`; Requirements
`approval-required`; Architecture `blocked|approval-required`; HLD, DLD, Test,
and Plan `blocked|ready`. Effective status is any valid Manifest lifecycle status
for that type and may later be `approved`, `stale`, or another legal transition.

Each supported type has exactly one unindented H2 immediately followed by one
unindented `json` fenced block:

| artifact type | heading | Machine identity |
|---|---|---|
| project-profile | `Machine Profile` | frontmatter artifact ID |
| requirements | `Machine Requirements` | `/requirements/0/requirement_id` |
| architecture | `Machine Architecture` | `/architecture_id` |
| high-level-design | `Machine High-Level Design` | `/high_level_design_id` |
| detailed-design | `Machine Detailed Design` | `/detailed_design_id` |
| test-spec | `Machine Test Spec` | `/test_spec_id` |
| execution-plan | `Machine Execution Plan` | `/execution_plan_id` |

The exact byte grammar accepts LF or CRLF consistently: a line equal to the
listed `## <heading>`, zero or more blank lines, a line exactly <code>```json</code>, a
payload ending immediately before a line exactly <code>```</code>, and then newline or
EOF. Opening/closing fences are exactly three backticks, unindented, and the info
string is exactly lowercase `json`. CommonMark structure must also identify that
H2 and its next nonblank sibling fenced block; heading-like text inside code is
not a candidate. Zero, duplicate, ambiguous, wrongly cased, nested, unclosed, or
wrongly labelled blocks fail.

The payload is at most 2 MiB and is parsed with a duplicate-key-safe JSON parser
limited to depth 128, 100,000 total values, and 10,000 members in one object or
array. Pretty, reordered, or alternate-number Machine JSON is allowed; original
payload bytes are already bound by the artifact hash. The derived projection,
not the original block, is serialized with RFC 8785 JCS. JCS rejects invalid
Unicode and non-finite numbers and sorts object names by UTF-16 code units before
UTF-8 generation.

## Projection v1

The closed projection is:

```json
{"artifact_content_hash":"sha256:<full-markdown>","artifact_id":"DLD-ABC-001","artifact_type":"detailed-design","declared_status":"ready","effective_status":"ready","fields":{},"machine_contract_version":"1.0","machine_heading":"Machine Detailed Design","projection_version":"ai-sdlc/catalog-projection/1","records":{}}
```

`fields` maps RFC 6901 JSON Pointers to every primitive Machine leaf, including
`null`. Pointer tokens escape `~` as `~0` and `/` as `~1`; arrays use decimal
indices and empty-string object keys use an empty token. `records` maps each
owned active record ID to exact keys `kind`, `pointer`, and `value`. The pointer
always identifies the exact copied record value, such as `/actors/0`, never only
its container. `value` is an exact deep copy from the parsed Machine object.
Qualified references,
coverage values, retired IDs, upstream IDs, resource IDs, and assertion IDs do
not become owned records merely because they look like IDs.

Record kind is derived from the frozen `(artifact_type, machine_contract_version,
container, identity field)` projector. It is never read from an author-provided
parallel `kind` map. Every owned record occurs in exactly one allowed container,
has the complete ID required by that container, and is globally unique in the
Machine artifact. Contract versions are registry values: Profile
`project-profile/1`, Requirements `3.7`, and Architecture/HLD/DLD/Test/Plan
`1.0`; Profile does not pretend to contain a source `schema_version`.

### Frozen owned-record registry

Every array row projects each element; `single` projects the object itself;
`map` obtains identity from each map key. Regexes are complete. A row is both an
allowlist and ownership declaration; ID-looking values outside these paths are
references/resources and are excluded.

| type | contract | container traversal pattern | shape | identity | complete ID | semantic kind |
|---|---|---|---|---|---|---|
| project-profile | `project-profile/1` | — | — | — | — | — |
| requirements | `3.7` | `/concept_catalog` | map | key | `^(ACT|ENT|STA|EVT|MET|VAL|RUL|RQS|OUT|UNK|RDX)-[0-9]{6}$` | prefix map: actor, domain-entity, state, event, metric, value, rule, request, outcome, unknown-concept, redaction |
| requirements | `3.7` | `/terminology` | map | key | `^TRM-[0-9]{6}$` | term |
| requirements | `3.7` | `/assumptions` | map | key | `^ASM-[A-Z]{3}-[0-9]{3}$` | assumption |
| requirements | `3.7` | `/blocking_questions` | map | key | `^BQ-[A-Z]{3}-[0-9]{3}$` | blocking-question |
| requirements | `3.7` | `/requirements` | array | `requirement_id` | `^REQ-[A-Z]{3}-[0-9]{3}$` | requirement |
| requirements | `3.7` | `/requirements/*/quality` | optional single | `quality_id` | `^QLT-[0-9]{6}$` | quality-requirement |
| architecture | `1.0` | `/evidence_sources` | array | `source_id` | `^SRC-[0-9]{6}$` | evidence-source |
| architecture | `1.0` | `/decision_brief` | single | `decision_id` | `^DEC-[0-9]{6}$` | decision |
| architecture | `1.0` | `/actors` | array | `actor_id` | `^ACT-[0-9]{6}$` | actor |
| architecture | `1.0` | `/stores` | array | `store_id` | `^STR-[0-9]{6}$` | store |
| architecture | `1.0` | `/trust_zones` | array | `trust_zone_id` | `^TRZ-[0-9]{6}$` | trust-zone |
| architecture | `1.0` | `/system_boundaries` | array | `boundary_id` | `^BND-[0-9]{6}$` | system-boundary |
| architecture | `1.0` | `/responsibilities` | array | `responsibility_id` | `^RSP-[0-9]{6}$` | responsibility |
| architecture | `1.0` | `/interfaces` | array | `interface_id` | `^IFC-[0-9]{6}$` | interface-contract |
| architecture | `1.0` | `/data_ownership` | array | `data_id` | `^DAT-[0-9]{6}$` | data-ownership |
| architecture | `1.0` | `/runtime_topology` | array | `topology_id` | `^TOP-[0-9]{6}$` | runtime-topology |
| architecture | `1.0` | `/runtime_topology/*/nodes` | array | `node_id` | `^NOD-[0-9]{6}$` | runtime-node |
| architecture | `1.0` | `/quality_scenarios` | array | `quality_id` | `^QLT-[0-9]{6}$` | quality-contract |
| architecture | `1.0` | `/failure_handling` | array | `failure_id` | `^FLR-[0-9]{6}$` | failure-handling |
| architecture | `1.0` | `/security_boundaries` | array | `security_id` | `^SEC-[0-9]{6}$` | security-boundary |
| architecture | `1.0` | `/deployment` | array | `deployment_id` | `^DEP-[0-9]{6}$` | deployment |
| architecture | `1.0` | `/observability` | array | `observation_id` | `^OBS-[0-9]{6}$` | observability |
| architecture | `1.0` | `/risks` | array | `risk_id` | `^RSK-[0-9]{6}$` | risk |
| architecture | `1.0` | `/blocking_unknowns` | array | `unknown_id` | `^UNK-[0-9]{6}$` | blocking-unknown |
| high-level-design | `1.0` | `/evidence_sources` | array | `source_id` | `^SRC-[0-9]{6}$` | evidence-source |
| high-level-design | `1.0` | `/components` | array | `component_id` | `^CMP-[0-9]{6}$` | component |
| high-level-design | `1.0` | `/components/*/responsibilities` | array | `component_responsibility_id` | `^CRS-[0-9]{6}$` | component-responsibility |
| high-level-design | `1.0` | `/dependencies` | array | `dependency_id` | `^DEP-[0-9]{6}$` | dependency |
| high-level-design | `1.0` | `/interface_allocations` | array | `interface_allocation_id` | `^IAL-[0-9]{6}$` | interface-allocation |
| high-level-design | `1.0` | `/data_ownership_refs` | array | `data_ownership_ref_id` | `^DOR-[0-9]{6}$` | data-ownership-reference |
| high-level-design | `1.0` | `/data_flows` | array | `data_flow_id` | `^DFL-[0-9]{6}$` | data-flow |
| high-level-design | `1.0` | `/data_flows/*/hops` | array | `hop_id` | `^HOP-[0-9]{6}$` | data-flow-hop |
| high-level-design | `1.0` | `/sequences` | array | `sequence_id` | `^SEQ-[0-9]{6}$` | sequence |
| high-level-design | `1.0` | `/sequences/*/steps` | array | `step_id` | `^STP-[0-9]{6}$` | sequence-step |
| high-level-design | `1.0` | `/sequences/*/failure_branches` | array | `failure_branch_id` | `^FBR-[0-9]{6}$` | failure-branch |
| high-level-design | `1.0` | `/blocking_unknowns` | array | `unknown_id` | `^UNK-[0-9]{6}$` | blocking-unknown |
| detailed-design | `1.0` | `/evidence_sources` | array | `source_id` | `^SRC-[0-9]{6}$` | evidence-source |
| detailed-design | `1.0` | `/source_layout` | single | `layout_id` | `^LAY-[0-9]{6}$` | source-layout |
| detailed-design | `1.0` | `/files` | array | `file_id` | `^FIL-[0-9]{6}$` | file-change |
| detailed-design | `1.0` | `/symbols` | array | `symbol_id` | `^SYM-[0-9]{6}$` | symbol-change |
| detailed-design | `1.0` | `/signatures` | array | `signature_id` | `^SIG-[0-9]{6}$` | signature |
| detailed-design | `1.0` | `/behaviors` | array | `behavior_id` | `^BEH-[0-9]{6}$` | behavior |
| detailed-design | `1.0` | `/state_transitions` | array | `transition_id` | `^STA-[0-9]{6}$` | state-transition |
| detailed-design | `1.0` | `/error_mappings` | array | `error_id` | `^ERR-[0-9]{6}$` | error-mapping |
| detailed-design | `1.0` | `/transactions` | array | `transaction_id` | `^TXN-[0-9]{6}$` | transaction-rule |
| detailed-design | `1.0` | `/dependency_changes` | array | `dependency_id` | `^DEP-[0-9]{6}$` | dependency-change |
| detailed-design | `1.0` | `/security_changes` | array | `security_id` | `^SEC-[0-9]{6}$` | security-boundary |
| detailed-design | `1.0` | `/observability_changes` | array | `observation_id` | `^OBS-[0-9]{6}$` | observability-change |
| detailed-design | `1.0` | `/migrations` | array | `migration_id` | `^MIG-[0-9]{6}$` | migration-rule |
| detailed-design | `1.0` | `/concurrency_policies` | array | `concurrency_id` | `^CON-[0-9]{6}$` | concurrency-rule |
| detailed-design | `1.0` | `/blocking_unknowns` | array | `unknown_id` | `^UNK-[0-9]{6}$` | blocking-unknown |
| test-spec | `1.0` | `/evidence_sources` | array | `source_id` | `^SRC-[0-9]{6}$` | evidence-source |
| test-spec | `1.0` | `/fixtures` | array | `fixture_id` | `^FIX-[0-9]{6}$` | fixture |
| test-spec | `1.0` | `/schedule_fixtures` | array | `schedule_id` | `^SCH-[0-9]{6}$` | schedule-fixture |
| test-spec | `1.0` | `/fault_injections` | array | `fault_id` | `^FLT-[0-9]{6}$` | fault-injection |
| test-spec | `1.0` | `/cases` | array | `case_id` | `^TCS-[0-9]{6}$` | test-case |
| test-spec | `1.0` | `/cases/*/setup` | array | `step_id` | `^STP-[0-9]{6}$` | step |
| test-spec | `1.0` | `/cases/*/teardown` | array | `step_id` | `^STP-[0-9]{6}$` | step |
| test-spec | `1.0` | `/blocking_unknowns` | array | `unknown_id` | `^UNK-[0-9]{6}$` | blocking-unknown |
| execution-plan | `1.0` | `/evidence_sources` | array | `source_id` | `^SRC-[0-9]{6}$` | evidence-source |
| execution-plan | `1.0` | `/tasks` | array | `task_id` | `^TSK-[0-9]{6}$` | task |
| execution-plan | `1.0` | `/blocking_unknowns` | array | `unknown_id` | `^UNK-[0-9]{6}$` | blocking-unknown |

In this registry only, `*` is a traversal metatoken meaning every element of the
preceding validated array; it is not an RFC 6901 token and never appears in an
emitted pointer. `optional single` is absent only when the schema permits null.

The production registry and an independently handwritten conformance corpus both
freeze this table. Tests never generate expected projections by iterating the
production registry. A consumer-specific map is forbidden.

### Pure projection API

The core export is exactly:

```text
projectRegisteredArtifact({
  sourceBytes: Uint8Array,
  manifestNodeSnapshot: <closed immutable node>,
  manifestProjectId: "..."
}) -> {projection, projectionBytes, projectionHash}
```

It accepts no separate expected hash: the only expected hash is the closed
`manifestNodeSnapshot.content_hash`. It accepts no catalog, records, fields,
kind map, declared hash map, approval
result, or selected artifact set. Error order is stable: full-byte hash mismatch
precedes UTF-8, frontmatter, Markdown, JSON, and projection errors. The returned
projection is the closed object above; `projectionBytes` is its JCS UTF-8 and
`projectionHash` hashes only those bytes. A stale effective status may be
projected for diagnosis; routed-context policy decides whether it is consumable.

`manifestNodeSnapshot` is an ordinary data object with exactly `artifact_id`,
`artifact_type`, `status`, `path`, `content_hash`, `depends_on`, `satisfies`,
`implemented_by`, `verified_by`, and `supersedes`. Relation values are dense
ordinary string arrays. Extra/symbol/accessor properties, exotic prototypes,
mutable array subclasses, and missing keys fail before source parsing. The
projector compares full bytes only with this node's `content_hash`.

## Locator authority

Machine content locators are closed records:

```json
{"kind":"record","value":"FIL-000001"}
{"kind":"field","value":"/files/0/path"}
```

Record and field locators resolve only through the projection derived from the
same full source snapshot. Approval locators resolve through the same Manifest
approval ledger and require the approval hash to equal the full artifact hash.
Repository and executable locators are separate runtime authorities; they are
not fabricated Machine fields. Field locators use RFC 6901 rather than dotted
paths.

`resolveContentLocator(projection, locator)` accepts only `record|field`.
Approval uses `{ "kind": "approval", "value": "<artifact-id>" }` and is
resolved only by `resolveApprovalLocator(manifestSnapshot, projection, locator)`.
The value must equal the projected artifact ID and that exact artifact entry in
the same Manifest snapshot must equal the projected ID/type/hash/effective status.
Only `requirements` and `architecture` are approval-bearing types; effective
status must be `approved`, and the current approval ledger must contain the same
artifact ID and full Markdown hash. An old approval hash never resolves.
The existing audit-ledger validator must accept that same snapshot before lookup;
an independently supplied approvals array is forbidden. Approval receipts are
outside Projection/JCS.

## Selected upstream authority

The selected ordered upstream set comes from one shared, pure
`authoring-phase-policy` module and one
Manifest snapshot. Candidate `upstream_artifacts`, caller hash maps, source-byte
maps, or catalog maps never define that set. Candidate upstreams must exactly
equal the independently selected order, and every full file hash, type, and
effective status must equal the corresponding registered snapshot.

For registered downstream operations, an anchor artifact's registered
`depends_on` is rechecked against the routed phase policy. For authoring context,
the public core command verifies the current router result and derives the phase
set itself; adapters may not provide IDs. The phase policy freezes type order,
required effective status, singleton/multiple cardinality, and unsigned UTF-16
artifact-ID order within a repeated type. Dependency direction is
`phase-policy <- router` and `phase-policy <- catalog-context -> artifact-catalog`;
the projector never imports the router.

### Authoring upstream policy

Every row uses the listed type order. A repeated type contains all current
matching artifacts in unsigned UTF-16 artifact-ID order.

| expected skill | ordered upstream type/status/cardinality |
|---|---|
| `profiling-project` | empty ordered set |
| `writing-ai-requirements` | project-profile `ready` exactly 1 |
| `designing-ai-architecture` | project-profile `ready` exactly 1; requirements `approved` 1..n |
| `designing-ai-components` | project-profile `ready` exactly 1; requirements `approved` 1..n; architecture `approved` exactly 1 |
| `designing-ai-implementation` | project-profile `ready` exactly 1; requirements `approved` 1..n; architecture `approved` exactly 1; high-level-design `ready` 1..n |
| `designing-ai-tests` | project-profile `ready` exactly 1; requirements `approved` 1..n; architecture `approved` exactly 1; high-level-design `ready` 1..n; detailed-design `ready` 1..n |
| `planning-ai-execution` | project-profile `ready` exactly 1; requirements `approved` 1..n; architecture `approved` exactly 1; high-level-design `ready` 1..n; detailed-design `ready` 1..n; test-spec `ready` 1..n |

Superseded artifacts are excluded; blocked or stale candidates make the policy
unsatisfied instead of being silently skipped when they are the current required
stage output. The phase-policy unit tests freeze repair/replacement selection.

## Consumer semantics

HLD derives Architecture responsibility coverage from projected Architecture
`responsibility` records. DLD derives responsibility coverage from projected HLD
`component-responsibility` records. Test derives domains by both artifact type
and semantic kind, so an Architecture security boundary cannot be mistaken for
a Detailed Design security change. Plan derives DLD and Test execution domains
from projected records and validates the exact independently routed upstream set.

All repository-relative paths reject POSIX absolute paths, backslashes/UNC,
Windows drive designators, traversal, empty/dot segments, NUL, normalization
drift, colon-bearing segments, Unicode separator confusables, and non-NFC text.

## Snapshot and transaction boundary

The core opens all selected files as one optimistic snapshot set from one
Manifest revision. Each path is root-contained, non-symlink, and a regular file;
identity, size, times, realpath, bytes, and hash are rechecked after projection.
Before a downstream registration or materialization commit, it rechecks the
Manifest revision, routed selection, nodes, approval/status, relationships, and
all open snapshots. Any change fails with no partial output or Manifest mutation.

Adapters for Codex, Claude, and Gemini invoke this core or replay its conformance
corpus. They do not implement Markdown parsing, JCS, projection, selection, or
locator rules independently.

## Compatibility

Do not rewrite v47 or any historical seal. Projection v1 is successor evidence.
Legacy artifacts without a valid Machine block may remain readable as historical
files but cannot be used as current catalog authority for new downstream design
or execution.
