---
name: designing-ai-implementation
description: Use when the router explicitly returns invoke-skill with next_skill designing-ai-implementation.
---

# Designing AI Implementation

## Entry and Core Rule

Enter only when the router result has `action: invoke-skill` and
`next_skill: designing-ai-implementation`; selected IDs and diagnostics are
authoritative. Reject direct or inferred entry. For a missing artifact,
allocate a new stable artifact ID and path. For a draft or stale artifact,
preserve the router-selected artifact ID and path.

Use only the stable projector-issued context receipt from the
public `artifact-graph context` command, selecting the phase-policy
upstream set and binding every projection to its registered Markdown hash
and one Manifest revision. Reject caller artifact, source, hash,
record, approval, or expected-ID maps, even if synchronized. Never turn
convention, plausible code, or conversation into evidence. This
cross-runtime contract governs Codex, Claude, and Gemini; adapters translate
invocation only. Do not edit product source, tests, dependencies, or deployment.

## Skill Contract

```yaml
skill_contract: {"reads":["projector-issued authoring context receipt from <absolute-artifact-graph> context <root> designing-ai-implementation","separate registered repository authority receipt"],"preconditions":["context route invokes designing-ai-implementation","context Manifest revision and etag remain current","root and artifact path resolve canonically","repository authority is current or readiness remains blocked"],"writes":[".ai-sdlc/artifacts/DLD-<AAA>-<NNN>.md"],"validators":["<absolute-artifact-graph> register <root> <absolute-artifact-path>","<absolute-artifact-graph> validate <root>","<absolute-artifact-graph> route <root>"],"on_success":"write blocked or ready detailed design, register, validate, route, and stop","on_failure":"record blockers or tool failure and stop without downstream work","next_state":"router-controlled designing-ai-tests"}
```

## Detailed Design Contract

Read [Detailed Design Contract](references/detailed-design-contract.md)
completely before authoring and obey every closed shape, type, cardinality,
identity, resolution, inheritance, and coverage rule.

Run frontier rounds per its Interaction Protocol; settled decisions enter
Machine `decisions` with provenance.

Write `.ai-sdlc/artifacts/DLD-<AAA>-<NNN>.md` with flat frontmatter.
`depends_on` contains exactly the current Profile, every active approved Requirement,
the current approved Architecture, every current ready High-Level Design, and no other
artifact. `satisfies` contains exactly the active approved Requirement set.
`verified_by`, `implemented_by`, and `supersedes` remain empty
unless a registered relationship justifies an entry.

Machine `upstream_artifacts` must equal `depends_on` and bind every exact current content hash.
Validate root constants, every 1..n cardinality, complete artifact IDs, and all
six-digit local IDs with each field's declared record prefix. Execute every
closed enum. Evidence kinds are closed and bound to the selected upstream type
and status; each locator is a closed kind/value pair resolved in that exact
registered artifact.
Every cross-artifact record reference is the closed pair `artifact_id` plus
`record_id`; a naked record ID is invalid. Requirement and component-
responsibility coverage are closed entry arrays over qualified refs and use
bidirectional `iff`. Every resolution owner is a qualified Architecture Actor
reference.

For every selected ready HLD, use only its Projection v1 records in the stable
context receipt and derive the complete qualified responsibility domain from
records whose semantic `kind` is `component-responsibility`. Never parse a
synthetic catalog envelope or trust a parallel responsibility list; any
uncovered current projected component responsibility blocks.

Visible prose summarizes each **exact file** and symbol change, while one JSON
object under `## Machine Detailed Design` defines signatures, inputs and
outputs, invariants, algorithms, state and error behavior, transactions,
dependencies, security, observability, migration and rollback, and explicit
**concurrency**. New files must remain inside an evidence-approved source
layout. File/symbol and symbol/concurrency sets are bidirectionally exact.
Symbol/signature ownership is bidirectional and exactly one-to-one.
Security and Observability file/symbol pairs must share that ownership.
Never invent a path, symbol, record, or reference.

Any coverage, reference, identity, path, symbol, safety, concurrency, evidence, or decision gap
requires `status: blocked`. Empty `blocking_unknowns` plus a
complete closed contract permits `status: ready`; otherwise use
`status: blocked`.

Apply one path rule rejecting every Windows drive designator to the Source layout manifest path. Retired IDs
are local-only and cannot exceed their preserved prefix high-water mark.
Apply the same path rule to every dependency manifest. Repository evidence must
show create/add targets absent and modify/delete targets present.
Use one separate registered repository-authority path-to-exact-symbol-set
snapshot for File, Symbol,
Dependency, and repository-locator decisions; reject parallel authorities.
Validate every approved new-file root as a safe path. Enforce create/add,
delete/delete, and modify/add-or-modify-or-delete File/Symbol operations.

## Register, Validate, Route, Stop

Resolve root, artifact path, and launcher to canonical absolute paths. Write
only the Detailed Design artifact; never edit Manifest status. In order:
register, validate, route, stop. `artifact-graph validate` checks only graph and
lifecycle integrity, not Detailed Design content-schema validity. Apply the
reference contract; fail closed. Stop before test design,
execution planning, or source change.
