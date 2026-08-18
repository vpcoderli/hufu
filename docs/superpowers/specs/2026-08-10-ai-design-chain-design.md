# AI Design Chain Skills Design

## Purpose

Add four cross-runtime authoring skills that turn approved Architecture into coding-ready design and an executable task graph: `designing-ai-components`, `designing-ai-implementation`, `designing-ai-tests`, and `planning-ai-execution`. Their core semantics are shared by Codex, Claude, and Gemini; later adapters may translate invocation only.

## Shared rules

Enter a skill only when the machine router returns its exact `next_skill`. Preserve router-selected IDs and paths for draft/stale repair; allocate a stable ID only for a missing artifact. Use registered upstream evidence, exact artifact hashes, and active approved Requirements. Never turn convention or plausible code into evidence.

Each skill writes a closed Machine JSON object plus concise visible prose, uses `status: blocked` for any coverage, reference, identity, safety, or decision gap, and uses `status: ready` only when its closed contract is complete. Frontmatter relations must make upstream invalidation propagate. Run register, graph/lifecycle validate, and route, then stop. None of these authoring skills edits product source.

Record IDs are local to their artifact. Every cross-artifact record reference is the closed pair `{artifact_id, record_id}` and resolves against an upstream artifact record containing its exact current content hash. A naked upstream record ID is invalid. Cross-artifact coverage is an array of closed entries containing a qualified upstream reference plus local record IDs; it is bidirectionally equal to effective references. Resolution owners are qualified Architecture Actor references everywhere in the chain.

Detailed nested record shapes live in one direct reference per skill so each `SKILL.md` remains below 700 words. Each skill gets a focused semantic contract test with at least one representative model and negative mutations, not keyword-only assertions. The references remain instruction contracts; do not claim current `artifact-graph validate` performs content-schema validation.

Each representative model contains every key required by every record it instantiates. Deterministic checkers enforce exact keys, closed types, exact upstream hashes, qualified reference ownership, inheritance, and all domain biconditionals before applying negative mutations.

Every catalog is Projection v1 derived from the exact registered Markdown bytes described in `2026-08-10-artifact-catalog-projection-design.md`. The full Markdown hash is the artifact authority. Machine JSON is parsed once with duplicate-key safety, owned records and semantic kinds are projected from frozen containers, and the resulting projection uses RFC 8785 JCS. A synthetic JSON envelope can never impersonate the registered source. Every projected entry has a complete ID and fixed container-to-kind mapping before references, Evidence, or coverage are evaluated.

The same checkers enforce root constants, every stated 1..n cardinality, complete artifact-ID formats, and six-digit local record IDs. Evidence source `kind` is a closed value tied to the selected upstream artifact type; a nonempty invented kind is never evidence.

Every ID-bearing field is bound to its declared record prefix; a syntactically valid ID from another record class is invalid. Retired IDs use a declared local prefix and complete six-digit format. Evidence locators are closed `{kind, value}` records, not unchecked prose. Their kind is compatible with the Evidence source kind, and their value resolves to a registered record, field, or approval authority inside the exact bound upstream artifact.

HLD also depends on the exact current ready Project Profile so layout or platform changes invalidate downstream design. Checkers validate artifact type/status, ID formats, and Evidence source kinds, not only membership and prefixes.

## High-Level Design

`designing-ai-components` allocates architecture responsibilities to bounded components. Its Machine High-Level Design closes component identities, responsibilities, dependency edges, interface allocation, data ownership references, data flows, and ordered interaction sequences including failure branches. Dependency direction must be explicit and acyclic. Coverage is bidirectional between Requirements and design records.

Every interface allocation identifies exactly one dependency edge, and every dependency edge is allocated by exactly one matching consumer/provider interface relation. This biconditional prevents an undeclared interface call from bypassing the dependency DAG.

The complete responsibility coverage domain is derived from the selected exact-current-hash Architecture record catalog after artifact validation. A caller-supplied parallel responsibility list is not authority and cannot hide a newly added `RSP` record.

A ready HLD has at least one component, dependency, interface allocation, data ownership reference, data flow, and ordered sequence with a failure branch. Empty mandatory domains block even if coverage is edited to match the emptiness. Root schema and artifact-type constants are exact.

## Detailed Design

`designing-ai-implementation` maps each component responsibility to exact repository-relative files and symbols. It defines signatures, inputs/outputs, invariants, algorithms, state transitions, error mappings, persistence/transaction behavior, dependency changes, security/observability hooks, migrations, rollback, and concurrency policy. New files must stay inside an approved source-layout boundary; unknown paths or symbols block.

Behavior-to-state, behavior-to-error, and symbol-to-transaction relations are bidirectional and owner-consistent; a record for another symbol cannot satisfy them.

File-to-symbol and symbol-to-concurrency relations are likewise bidirectional and enforced by the deterministic checker.

Symbol-to-signature ownership is also bidirectional: each Symbol names exactly its owned Signature and each Signature points back to that same Symbol.

All declared Detailed Design enums are executed by the checker. Security and Observability records bind a File and Symbol that own each other; an independently valid Symbol from another File cannot satisfy either record.

The approved source-layout `manifest_path` obeys the same normalized repository-relative path rule as every File path. That rule rejects every Windows drive designator, including drive-relative `C:outside`, as well as POSIX absolute paths, backslashes/UNC forms, traversal, empty or dot segments, NUL, and normalization drift. Retired IDs are local record IDs only and their suffix never exceeds that prefix's preserved high-water mark.

Every Dependency-change `manifest_path` uses that same safe-path rule. Repository existence is operation-sensitive: File `create` and Symbol `add` targets are absent from the registered repository snapshot, while `modify|delete` targets exist. A plausible approved root does not override contradictory repository evidence.

The registered repository snapshot is one authority: each existing path maps to its exact existing symbol set, and repository Evidence locators resolve only through that map. Separate path/symbol/locator sets cannot contradict it. Each Dependency change declares `change_kind: create|modify`; its manifest path is absent for create and present for modify.

Every approved new-file root is itself a normalized repository-relative safe path. File and Symbol operations are compatible: a created File contains only added Symbols, a deleted File contains only deleted Symbols, and a modified File may contain added, modified, or deleted Symbols.

The complete detailed-design coverage domain is derived from every selected exact-current-hash ready HLD record catalog. A separate caller-supplied `CRS` list cannot reduce the domain or make an uncovered current responsibility disappear.

## Test Specification

`designing-ai-tests` defines deterministic cases with target, level, setup, action, independent oracle, teardown, command/configuration, fixtures, fault injection, and coverage links. It covers every Requirement, detailed-design behavior, failure branch, concurrency rule, migration/rollback rule, and security boundary, or blocks. An oracle must state an observable result and must not merely restate the implementation algorithm.

Every upstream artifact and Evidence source hash must equal the current registered hash, not merely match SHA-256 syntax.

Oracle independence is authority-based: oracle basis references may resolve only to approved Requirement or non-algorithmic Architecture/HLD contracts, never to Detailed Design algorithms or implementation source. Fault cases require explicit fault injection; concurrency cases require an explicit schedule/interleaving fixture.

Risk obligations are derived from resolved targets and declared case level in addition to coverage arrays. A concurrency-level or concurrency-target case cannot evade its schedule by deleting `concurrency_rule_refs`; an error, failure, or fault target cannot evade fault injection by deleting `failure_branch_refs`.

Test fixtures use closed kinds and exact SHA-256 integrity; setup and teardown ordinals are unique and strictly increasing. Commands bind an absolute executable to a resolved Evidence source and use a normalized repository-relative working directory. Test status is biconditional: nonempty blockers mean `blocked`, while a complete zero-blocker contract means `ready`.

Fixture integrity resolves the locator against a registered stable fixture snapshot and compares the recorded hash to the snapshot's computed bytes; path text plus a well-formed digest is insufficient. Every case classified as concurrency, fault, failure, or error has nonempty ordered setup and teardown in addition to its schedule or fault injection. Test retired IDs exclude the `TEST` artifact family and remain at or below local high-water marks.

The complete Test coverage domain is derived from the selected exact-hash upstream record catalogs, including every current BEH, FBR, ERR, CON, SEC, MIG, and TXN record required by this contract. No parallel coverage list may hide a newly added execution-relevant upstream record. Its repository-relative path rule also rejects Windows drive-letter absolute paths, regardless of drive-letter case.

Requirement references use artifact-level identity: `record_id` equals `artifact_id`. A blocker resolution owner resolves not only to an `ACT-*` key but to an actual Actor-kind record in the selected approved Architecture catalog. Unknown catalog prefixes cannot hide a declared execution kind from Test coverage.

## Execution Plan

`planning-ai-execution` emits a Task DAG. Every task names exact files/symbols, upstream artifact hashes, dependencies, preconditions, authorized writes, a RED command and expected failing observation, minimal GREEN action, verification commands, rollback, completion evidence, and resource/lock claims. The DAG is acyclic; every Task pair has disjoint write/resource sets. Ready plans route to `executing-ai-plan`; planning never executes tasks.

Each write authorization carries qualified Detailed Design file and symbol references; its path and symbols must equal those referenced records. A valid but unrelated DLD reference cannot authorize a write.

Plan Requirement references are qualified. The Project Profile upstream record uses exact `project-profile`/`ready` identity. Every RED step names the decisive assertion and expected failing observation. Parallel write/resource claims use exclusive locks.

Qualified Requirement refs apply to Tasks and blockers, and blocker evidence refs resolve just like Task refs. A RED observation is a closed machine record, not free-form evidence: it carries a nonzero expected exit, the same stable assertion identity, distinct expected and observed values, and an explicit mismatch operator. Generic prose cannot satisfy the gate.

Every Plan command binds its absolute executable to resolved Evidence and uses a normalized repository-relative working directory. A Task RED assertion identity is derived from and resolves to one qualified Test case in that same Task's `test_refs`; an unrelated but well-formed assertion cannot authorize GREEN work.

The asserted Test case is loaded from its exact-hash Test Spec catalog. The Plan RED command equals that case's executable, arguments, and working directory. Its resolved DLD targets occur in the Task design refs and owner-connect to every authorized File/Symbol write. Adding an unrelated case to `test_refs` or changing RED arguments cannot satisfy the gate. Plan retired IDs exclude the `PLAN` artifact family and remain at or below local high-water marks.

External TEST and DLD catalogs are stable artifact-byte snapshots, not mutable record maps beside a separate hash table. The checker computes each snapshot SHA-256, compares it to independently registered authority, and parses or deterministically derives records from those same bytes. Mutating a TCS command or DLD ownership without changing the registered hash is rejected before RED/write semantics are evaluated.

Attested catalog bytes use one canonical duplicate-free JSON encoding; a duplicate member name or alternate last-wins representation is invalid. Each Task `upstream_bindings` is the exact upstream-order projection of all artifacts named by its Requirement, design, and test refs plus every artifact reached through its owned Evidence `source_refs`. Missing and unrelated extra bindings both block.

Attestation proves origin, not semantic safety. Planning independently revalidates each authorized path and its closed `create|modify|delete` operation. Coverage domains are derived after attestation: all selected Requirement artifacts, all execution-relevant records parsed from selected DLD catalogs, and every TCS parsed from selected TEST catalogs. No static parallel domain list may hide an added upstream record.

Every parsed DLD catalog entry is semantically typed: its record ID prefix must equal its closed declared `kind`. Planning rejects wrong-kind records before coverage and Task semantics. Plan path checks use the same cross-runtime rule as design and tests, including rejection of Windows drive-letter absolute paths even when their canonical catalog bytes and independent hashes agree.

The same rule rejects drive-relative forms such as `C:outside`. Parsed TEST catalog entries obey the same complete ID and bidirectional kind mapping as DLD entries, so a TCS declared beneath an unknown key cannot evade Task refs or dynamic coverage.

## Verification

Each focused discovery test moves from `ENOENT` to pass. Semantic tests validate closed shapes, identities, references, coverage, blocker/ready gates, and domain-specific negative cases. The shared authoring parser remains green. The complete authoring suite becomes 8/8 only after all four skills exist.
