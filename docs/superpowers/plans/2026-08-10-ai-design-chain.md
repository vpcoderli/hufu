# AI Design Chain Skills Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add four cross-runtime skills that produce machine-consumable high-level design, detailed design, test specifications, and execution plans.

**Architecture:** Give each skill one concise router-gated `SKILL.md`, one direct closed-contract reference, and one focused semantic test. Keep domains independent so implementation can run in parallel, then integrate through the shared authoring suite.

**Tech Stack:** Markdown/YAML skill contracts, Node.js built-in tests, CommonMark/frontmatter parser, deterministic test-local model checkers.

**Version control:** This workspace is not a Git worktree. Do not initialize Git or fabricate commit evidence.

---

### Task 1: High-Level Design skill

**Files:**
- Create: `skills/designing-ai-components/SKILL.md`
- Create: `skills/designing-ai-components/references/high-level-design-contract.md`
- Create: `tests/contracts/designing-ai-components-semantics.test.mjs`

- [ ] Confirm focused `ENOENT` RED with the exact authoring test name.
- [ ] Implement router-only entry, evidence/relationship rules, blocked/ready gate, register/validate/route/stop lifecycle, and a visible `High-Level Design Contract` containing `dependency direction` and `sequence`.
- [ ] Close component, dependency, interface-allocation, data-flow, data-ownership-reference, sequence-step/failure-branch, ID-ledger, reference-resolution, and bidirectional coverage shapes in the direct reference.
- [ ] Add a representative DAG/sequence model and reject cycles, wrong direction/kind, dangling refs, coverage mismatch, and incomplete failure branches.
- [ ] Run semantic, focused authoring, shared parser, official quick validator, and full authoring regression.

### Task 2: Detailed Design skill

**Files:**
- Create: `skills/designing-ai-implementation/SKILL.md`
- Create: `skills/designing-ai-implementation/references/detailed-design-contract.md`
- Create: `tests/contracts/designing-ai-implementation-semantics.test.mjs`

- [ ] Confirm focused `ENOENT` RED.
- [ ] Implement router-only entry, exact upstream relations, blocked/ready gate, and register/validate/route/stop lifecycle; include a visible `Detailed Design Contract` containing `exact file` and `concurrency`.
- [ ] Close file/symbol changes, signatures, invariants, algorithms, state/error/transaction rules, dependency/security/observability changes, migration/rollback, ID ledger, references, and bidirectional coverage.
- [ ] Use a representative model and reject unsafe paths, unknown symbols, conflicting writes, unspecified concurrency, dangling refs, and coverage mismatch.
- [ ] Run semantic, focused authoring, shared parser, official quick validator, and full authoring regression.

### Task 3: Test Specification skill

**Files:**
- Create: `skills/designing-ai-tests/SKILL.md`
- Create: `skills/designing-ai-tests/references/test-spec-contract.md`
- Create: `tests/contracts/designing-ai-tests-semantics.test.mjs`

- [ ] Confirm focused `ENOENT` RED.
- [ ] Implement router-only entry, exact upstream relations, blocked/ready gate, and register/validate/route/stop lifecycle; include a visible `Test Spec Contract` containing `oracle` and `covers`.
- [ ] Close case targets, levels, commands/configs, setup/action/oracle/teardown, fixtures, fault/concurrency/security/migration cases, determinism, IDs, references, and bidirectional coverage.
- [ ] Use a representative model and reject implementation-coupled oracles, missing failure/concurrency coverage, dangling refs, duplicate case identity, and coverage mismatch.
- [ ] Run semantic, focused authoring, shared parser, official quick validator, and full authoring regression.

### Task 4: Execution Plan skill

**Files:**
- Create: `skills/planning-ai-execution/SKILL.md`
- Create: `skills/planning-ai-execution/references/execution-plan-contract.md`
- Create: `tests/contracts/planning-ai-execution-semantics.test.mjs`

- [ ] Confirm focused `ENOENT` RED.
- [ ] Implement router-only entry, exact upstream hashes/relations, blocked/ready gate, and register/validate/route/stop lifecycle; include a visible `Execution Plan Contract` containing `Task DAG` and `RED`.
- [ ] Close task dependencies, exact writes/symbols, preconditions, RED/GREEN/verify observations, resource locks, rollback, evidence, IDs, references, and bidirectional coverage.
- [ ] Use a representative model and reject DAG cycles, overlapping concurrent writes/resources, missing RED observations, stale hashes, dangling refs, and coverage mismatch.
- [ ] Run semantic, focused authoring, shared parser, official quick validator, and full authoring regression; expect 8/8 only when all four tasks are complete.

### Task 5: Close cross-artifact identity and domain consistency

**Files:**
- Modify: the four skill/reference/test triples created by Tasks 1-4

- [ ] Add a shared closed qualified record-reference shape `{artifact_id, record_id}` to every reference and reject naked cross-artifact IDs. Bind `artifact_id` to one exact-current-hash upstream record.
- [ ] Replace object maps keyed by local upstream IDs with closed coverage-entry arrays and enforce bidirectional equality between qualified upstream refs and local records.
- [ ] Use qualified Architecture Actor refs for every resolution owner.
- [ ] Make HLD dependency edges and interface allocations biconditional; reject an allocation without its matching DAG edge.
- [ ] Make DLD behavior/state, behavior/error, and symbol/transaction relations bidirectional and same-symbol.
- [ ] Bind every Plan write authorization to qualified DLD file/symbol refs and require path/symbol equality.
- [ ] Compare Test upstream/Evidence hashes to exact registered hashes and reject a different well-formed SHA-256.
- [ ] Make every representative fixture satisfy all declared exact-key shapes; have each checker enforce exact keys before domain semantics.
- [ ] Run each correction as RED then GREEN, all semantic suites, all focused authoring tests, the shared parser, official validators, and the complete authoring suite.

### Task 6: Close semantic-oracle gaps

**Files:**
- Modify: the four skill/reference/test triples created by Tasks 1-4

- [ ] Add the current ready Project Profile and exact hash to HLD `depends_on` and `upstream_artifacts`; validate upstream artifact type/status, ID formats, and Evidence source kinds.
- [ ] Execute DLD File↔Symbol and Symbol↔Concurrency biconditionals in the checker and reject reverse mismatches.
- [ ] Define Test oracle independence by allowed upstream authority references rather than lexical similarity; require concurrency schedules and fault injections for their respective cases.
- [ ] Qualify Plan Requirement refs, validate exact registered Profile type/status, require a decisive RED assertion identity and observation, and require exclusive locks for concurrent write/resource claims.
- [ ] Add one negative mutation per correction, prove RED then GREEN, and rerun all short semantic/discovery/package checks plus full authoring.

### Task 7: Close remaining executable-contract gaps

**Files:**
- Modify: the four skill/reference/test triples created by Tasks 1-4

- [ ] Make every checker enforce root constants, every declared 1..n cardinality, and the complete artifact/local-ID formats; add a malformed-ID negative for each skill.
- [ ] Make HLD reject every empty mandatory design domain, including dependencies, allocations, ownership, flows, and sequences; add a ready-model negative that removes all such domains.
- [ ] Execute the DLD Symbol↔Signature ownership biconditional and reject both mismatch directions.
- [ ] Classify Test cases from level and resolved target/risk kinds as well as coverage refs, so concurrency cannot omit an interleaving schedule and fault/error cases cannot omit fault injection.
- [ ] Make Plan blocker Requirement refs qualified and fully resolved, and validate blocker source refs.
- [ ] Replace the Plan RED lexical heuristic with a closed decisive-observation record containing nonzero exit, assertion identity, expected value, observed value, and a machine-comparable mismatch; reject equality and missing fields.
- [ ] Define and enforce closed Evidence source kind/type policies in HLD, DLD, Test, and Plan.
- [ ] Prove every independent-review counterexample RED then GREEN, rerun the merged semantic/discovery/official-validator checks, and require a fresh specification review before quality review.

### Task 8: Execute direct type, locator, and command contracts

**Files:**
- Modify: the four skill/reference/test triples created by Tasks 1-4

- [ ] Bind every ID-bearing field to its declared prefix, including nested and retired IDs; a valid ID of the wrong record class must fail.
- [ ] Replace opaque Evidence locator prose with one closed locator shape and resolve it against the exact selected upstream record/field/approval authority at the bound hash.
- [ ] Execute every DLD closed enum and enforce File/Symbol co-ownership for Security and Observability changes.
- [ ] Execute Test fixture kinds/hashes, strict setup/teardown sequence ordering, absolute evidence-backed executables, and normalized repository-relative working directories.
- [ ] Make Test status exactly `blocked` iff blockers are nonempty and `ready` iff blockers are empty.
- [ ] Apply the same executable/source and working-directory safety rules to every Plan command.
- [ ] Bind each Plan RED assertion identity to one of the containing Task's qualified Test case refs; unrelated assertion identities fail.
- [ ] Reproduce all Task 7 review counterexamples as RED, implement GREEN, rerun merged checks, and request another fresh specification review.

### Task 9: Bind integrity, retirement, and RED-to-write semantics

**Files:**
- Modify: the DLD, Test, and Plan skill/reference/test triples

- [ ] Apply the normalized safe-path checker to DLD `source_layout.manifest_path` as well as File paths.
- [ ] Restrict retired IDs to declared local record families, exclude artifact IDs, and require every retired numeric suffix to be at or below its family high-water mark.
- [ ] Resolve each Test fixture locator against an external registered fixture snapshot and require its integrity hash to equal the snapshot's computed SHA-256; reject missing/outside paths and merely plausible hashes.
- [ ] Require nonempty ordered setup and teardown for every concurrency-, fault-, failure-, or error-classified Test case.
- [ ] Enrich the Plan's exact-hash Test catalog with each TCS command and resolved DLD design targets.
- [ ] Require the Plan RED command to equal the asserted TCS command and require its resolved DLD targets to belong to the Task and owner-connect to every authorized write symbol; arbitrary args or an unrelated filled-in Test ref fail.
- [ ] Reproduce all Task 8 review counterexamples as RED, implement GREEN, rerun merged and package checks, then request fresh specification review.

### Task 10: Close repository-existence and catalog-attestation gaps

**Files:**
- Modify: the DLD and Plan skill/reference/test triples

- [ ] Apply the complete normalized safe-path rule to every Dependency-change `manifest_path`.
- [ ] Enforce repository existence by operation: File `create` target is absent, `modify|delete` target exists; Symbol `add` target is absent, `modify|delete` target exists.
- [ ] Represent external DLD and TEST catalogs as stable source-byte snapshots whose computed SHA-256 equals the independently registered upstream hash.
- [ ] Parse or deterministically derive catalog records only from those attested bytes; never accept a mutable record map beside an unrelated hash table.
- [ ] Reproduce the Task 9 catalog-forgery and create-existing-path counterexamples as RED, implement GREEN, rerun merged/package checks, and request fresh specification review.

### Task 11: Use one repository authority and exact Task bindings

**Files:**
- Modify: the DLD and Plan skill/reference/test triples

- [ ] Replace independent path, symbol, and repository-locator collections with one registered repository snapshot mapping each existing path to its exact symbol set; derive all existence and repository Evidence resolution from it.
- [ ] Add closed `change_kind: create|modify` to every Dependency change and apply operation-sensitive existence to its manifest path.
- [ ] Correct the representative repository snapshot so a File declared `create` is absent and no symbol can exist under an absent file.
- [ ] Define each Plan Task's required upstream binding set as the exact ordered projection of its Requirement/design/test refs plus the artifacts reached by its owned Evidence sources.
- [ ] Reject every missing or extra Task binding, including an unbound executable source and unrelated Profile/DLD/Test bindings.
- [ ] Require attested catalog bytes to be canonical duplicate-free JSON before deriving records.
- [ ] Reproduce all Task 10 review counterexamples as RED, implement GREEN, rerun merged/package checks, and request fresh specification review.

### Task 12: Revalidate attested content and derive coverage domains

**Files:**
- Modify: the DLD and Plan skill/reference/test triples

- [ ] Validate every DLD `approved_new_file_roots` entry with the complete normalized repository-relative safe-path rule.
- [ ] Enforce the File/Symbol operation matrix: File create owns only added Symbols, File delete owns only deleted Symbols, and File modify may own added/modified/deleted Symbols.
- [ ] Make Plan revalidate every authorized write path and the closed `create|modify|delete` operation even when equal to an attested DLD record.
- [ ] Remove static Plan coverage-domain fixtures. Derive Requirement domains from selected approved Requirement upstreams, Test domains from every TCS in selected attested TEST catalogs, and design domains from every execution-relevant record in selected attested DLD catalogs.
- [ ] Reject an added attested TCS or DLD record that is missing from Task refs/coverage.
- [ ] Reproduce all Task 11 review counterexamples as RED, implement GREEN, rerun merged/package checks, and request fresh specification review.

### Task 13: Derive every upstream domain and close cross-runtime identity safety

**Files:**
- Modify: the four skill/reference/test triples

- [ ] Remove the parallel HLD responsibility-domain input. After validating the selected current Architecture artifact and hash, derive the complete `RSP` domain from that artifact's attested record catalog; an added current `RSP` missing from HLD coverage must block.
- [ ] Remove the parallel DLD responsibility-domain input. After validating every selected ready HLD and hash, derive the complete `CRS` domain from those artifacts' attested record catalogs; an added current `CRS` missing from DLD coverage must block.
- [ ] Remove the parallel Test coverage-domain input. Derive all required BEH/FBR/ERR/CON/SEC/MIG/TXN domains from the selected exact-hash upstream catalogs; an added execution-relevant record missing from Test coverage must block.
- [ ] In Plan, require every parsed DLD catalog entry's record ID prefix to equal its declared closed `kind`; a synchronized canonical snapshot containing `ERR-...: {kind: "BEH"}` must block before coverage or Task validation.
- [ ] Extend the normalized repository-relative path rule in Test and Plan to reject Windows drive-letter absolute paths case-insensitively, in addition to POSIX absolute paths, backslashes, empty/dot segments, traversal, and normalization drift.
- [ ] First reproduce all five Task 12 review counterexamples as genuine RED, then implement GREEN without weakening prior exact-hash, canonical-byte, exact-coverage, or blocker/ready checks.
- [ ] Rerun all four semantic suites, shared authoring/parser tests, official validators, and the full package suite; request a fresh adversarial specification review before quality review.

### Task 14: Unify catalog typing, path safety, and canonical bytes

**Files:**
- Modify: the four skill/reference/test triples

- [ ] Validate every attested catalog key with its complete artifact/local ID format before using it. Require a closed bidirectional mapping between every execution-relevant record ID prefix and declared record kind; an unknown or wrong prefix never disappears from a dynamically derived coverage domain.
- [ ] In HLD reject malformed Architecture responsibility IDs such as `RSP-x`; in DLD reject malformed HLD responsibility IDs such as `CRS-x`, even when canonical bytes, independent hash, refs, and coverage are synchronized.
- [ ] In Test require every Requirement artifact-level `record_id` to equal its `artifact_id`, and require every blocker resolution owner to resolve to an actual `ACT` record kind in the selected approved Architecture catalog.
- [ ] In Test and Plan reject a catalog record whose execution kind conflicts with or is hidden by its ID prefix, including `XYZ-...` declared as `security-boundary` or `TCS`.
- [ ] Apply one cross-runtime repository-relative path rule everywhere: reject any Windows drive designator `^[A-Za-z]:`, including drive-relative forms, in addition to all existing POSIX absolute, UNC/backslash, traversal, empty/dot segment, NUL, and normalization failures.
- [ ] Replace insertion-order round trips with one explicit RFC 8785 JSON Canonicalization Scheme contract for every attested catalog. Canonical bytes are UTF-8 JCS output of the parsed value; a semantically identical object with reordered members must fail unless its bytes match that unique encoding.
- [ ] First reproduce every Task 13 review counterexample as RED, then implement GREEN without weakening exact identity/hash, selected-upstream equality, dynamic coverage, Evidence resolution, or blocked/ready gates.
- [ ] Rerun all semantic, authoring/parser, official validator, and package gates, then require another fresh adversarial specification review.

### Task 15: Replace synthetic catalogs with registered Markdown projection

**Design and execution plan:**
- `docs/superpowers/specs/2026-08-10-artifact-catalog-projection-design.md`
- `docs/superpowers/plans/2026-08-10-artifact-catalog-projection.md`

- [x] Implement the shared Projection v1 core and stable routed context before further consumer-specific catalog hardening.
- [x] Refactor all four skill/reference/test triples to consume catalogs projected from full registered Markdown bytes and full artifact hashes.
- [x] Fix Plan independent selected-set authority, Test artifact-type-aware coverage, unified semantic kinds/locators, runtime executable authority, and remaining portable-path ambiguities.
- [ ] Require a real complete-Markdown design-chain integration path and fresh adversarial review before quality review.
