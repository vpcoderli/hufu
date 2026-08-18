# Registered Artifact Catalog Projection Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans. Implement every production change test-first.

**Goal:** Make every design-chain consumer use a versioned catalog projected from the exact registered Markdown source rather than a synthetic JSON envelope.

**Architecture:** Add one strict Markdown/Machine/JCS projector registry and one stable routed-context reader. Keep full Markdown `content_hash` as the only content authority. Refactor the four authoring checkers and contracts onto the shared projection.

**Tech stack:** Node.js ESM, CommonMark, strict JSON, RFC 8785 JCS, RFC 6901 JSON Pointer, existing Manifest stable-read/CAS primitives, built-in tests.

**Version control:** This workspace is not a Git worktree. Do not initialize Git or fabricate commit evidence.

---

### Task 1: Freeze the real-source failures

**Files:**
- Create: `tests/unit/artifact-catalog.test.mjs`
- Create: `tests/integration/catalog-context.test.mjs`

- [x] Prove the current synthetic envelope hash differs from the full registered Markdown hash and cannot be a valid upstream authority.
- [x] Add complete Markdown fixtures for all seven authoring artifact types and prove exact Machine heading/identity extraction.
- [x] Add RED cases for missing/duplicate/ambiguous blocks, invalid UTF-8/BOM, duplicate JSON keys, frontmatter/Machine/Manifest identity mismatch, and projection-record spoofing. Prove stale effective status can be projected for diagnosis but is rejected later by routed policy.
- [x] Add RED routed-set cases where candidate source/hash/upstream maps are synchronously shrunk while the router/Manifest selection remains unchanged.

### Task 2: Implement strict JSON, JCS, and projection primitives

**Files:**
- Create: `lib/artifact-catalog.mjs`
- Create: `schemas/catalog-projection.schema.json`
- Modify: `tests/unit/artifact-catalog.test.mjs`

- [x] Parse one exact type-specific H2/fenced JSON block from strict UTF-8 Markdown bytes.
- [x] Use a bounded duplicate-key-safe JSON parser; reject invalid Unicode, excessive bytes/depth/nodes/members, and non-object roots.
- [x] Implement RFC 8785 JCS with conformance vectors for UTF-16 ordering, `-0`, IEEE-754 rendering, alternate numeric spellings, duplicate keys, and lone surrogates.
- [x] Emit the closed Projection v1 shape and RFC 6901 primitive field map; compute a diagnostic projection hash distinct from the artifact content hash.
- [x] Export `projectRegisteredArtifact({sourceBytes, manifestNodeSnapshot, manifestProjectId}) -> {projection, projectionBytes, projectionHash}`; the node's `content_hash` is the sole expected hash. Also export the two closed locator resolvers; reject caller catalogs/maps and prove hash errors precede all parsing errors.

### Task 3: Implement the frozen projector registry

**Files:**
- Modify: `lib/artifact-catalog.mjs`
- Modify: `tests/unit/artifact-catalog.test.mjs`

- [x] Register every row of the design's frozen seven-type table: exact heading, registry contract version, owned container, shape, identity source, complete ID format, and semantic kind.
- [x] Project nested and map-key records while excluding refs, coverage, retired IDs, and assertion/resource IDs.
- [x] Reject duplicate ownership, wrong container/prefix, unsupported versions, and incomplete projection-critical shapes before returning a catalog.
- [x] Derive record/field locators only from the same parsed Machine object. Keep pure content-locator resolution separate from Manifest approval resolution.

### Task 4: Add stable routed catalog context

**Files:**
- Create: `lib/authoring-phase-policy.mjs`
- Modify: `lib/manifest.mjs`
- Modify: `lib/router.mjs`
- Modify: `lib/artifact-catalog.mjs`
- Modify: `scripts/artifact-graph.mjs`
- Modify: `tests/integration/catalog-context.test.mjs`

- [x] Freeze authoring upstream type order, effective statuses, cardinality, and within-type ordering in a pure module imported by router and context; the projector must not import router.
- [x] Expose a multi-artifact stable snapshot primitive that accepts the policy's internally derived ordered set, not caller catalogs or hashes.
- [x] Add `artifact-graph context <root> <expected-skill>`; require the current router result to match and derive the phase upstream set from one Manifest snapshot.
- [x] Recheck file snapshots, Manifest revision, statuses, relations, approvals, and ordered selection before returning.
- [x] Return immutable projections and separate repository/executable authority receipts; adapters cannot supply their own projection inputs.

### Task 5: Refactor HLD and DLD consumers

**Files:**
- Modify: the HLD and DLD skill/reference/test triples

- [x] Replace Architecture/HLD synthetic catalog bytes with realistic registered Markdown projections from the shared core/conformance fixture.
- [x] Use semantic kinds and RFC 6901 locators; derive RSP/CRS domains from the projected record containers.
- [x] Bind candidate upstreams to the independently routed ordered set and full Markdown hashes.
- [x] Preserve every prior identity, coverage, Evidence, repository, operation, and blocked/ready negative.

### Task 6: Refactor Test and Plan consumers

**Files:**
- Modify: the Test and Plan skill/reference/test triples

- [x] Replace `{fields,records}` and attested-source envelopes with shared projections of realistic registered Markdown.
- [x] Derive Test coverage by `(artifact_type, semantic kind)`; Architecture `security-boundary` does not enter the DLD security domain.
- [x] Bind Plan to an independent routed ordered set; synchronously deleting candidate source/hash/upstream entries still fails.
- [x] Validate every selected artifact projection, exact Task bindings, RED-to-Test-to-DLD ownership, and dynamic execution domains.
- [x] Replace fabricated Profile executable fields with a separate runtime executable-authority receipt.

### Task 7: Harden portable paths and conformance

**Files:**
- Modify: DLD, Test, and Plan references/tests
- Modify: `tests/unit/artifact-catalog.test.mjs`

- [x] Reject colon-bearing path segments, Unicode separator confusables, and non-NFC paths in addition to all prior unsafe forms.
- [x] Run the same Projection/JCS/JSON Pointer corpus through every consumer boundary.
- [x] Prove adapters cannot change projection results through ordering, formatting, locale, or runtime-specific path behavior.

### Task 8: Integrate runtime validation and real-chain evidence

**Files:**
- Modify: `lib/manifest.mjs`
- Modify: `lib/router.mjs`
- Modify: relevant unit/integration fixtures and tests

- [x] Require a valid Projection v1 before a current Architecture/HLD/DLD/Test/Plan can be consumed by route, context, or Plan materialization.
- [x] Keep historical artifacts without Machine blocks non-consumable rather than silently projecting them.
- [x] Build Profile -> Requirement -> Architecture -> HLD -> DLD -> Test -> Plan from complete Markdown files and public commands; no test may inject a synthetic catalog map.
- [x] Inject file/Manifest changes after read, after projection, and before commit; assert no partial result or state mutation.

### Task 9: Regress and review

- [x] Run focused projection/context tests, all four semantic suites, authoring/parser tests, official skill validators, CLI/unit integration suites, and the full package suite.
- [ ] Request fresh specification and code-quality reviews. Resolve every P0/P1 before marking the design chain complete.
- [x] Preserve historical v47 evidence unchanged and create successor aggregate/seal evidence only after the complete suite, runtime handoff, and adapters stabilize.
