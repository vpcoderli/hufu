---
name: designing-ai-components
description: Use when the router explicitly returns invoke-skill with next_skill designing-ai-components.
---

# Designing AI Components

## Entry and Core Rule

Enter only when the router result has `action: invoke-skill` and
`next_skill: designing-ai-components`; its selected IDs, path, and diagnostics
are authoritative. Reject direct or inferred entry. For a missing artifact,
allocate a new stable artifact ID and path. For a draft or stale artifact,
preserve the router-selected artifact ID and path.

Use only the projector-issued context receipt from public `artifact-graph
context`, holding in phase-policy order current ready Project Profile,
every active approved Requirement, current approved Architecture, and
projections bound to Markdown hashes. Reject caller-supplied maps, indexes,
hashes, arrays, or reconstructed contexts, even when synchronized.
Never turn convention, plausible code, or session statements into
evidence. Do not edit source, decide files or symbols,
write tests, execute a plan, deploy, or code.

## Skill Contract

```yaml
skill_contract: {"reads":["projector-issued authoring context receipt from <absolute-artifact-graph> context <root> designing-ai-components"],"preconditions":["context route invokes designing-ai-components","context Manifest revision and etag remain current","root and artifact path resolve canonically"],"writes":[".ai-sdlc/artifacts/HLD-<AAA>-<NNN>.md"],"validators":["<absolute-artifact-graph> register <root> <absolute-artifact-path>","<absolute-artifact-graph> validate <root>","<absolute-artifact-graph> route <root>"],"on_success":"write blocked or ready high-level design, register, validate graph lifecycle, route, and stop","on_failure":"record blockers or tool failure and stop without downstream work","next_state":"router-controlled designing-ai-implementation"}
```

Codex, Claude, and Gemini adapters translate invocation only; they cannot change
evidence, identity, relationships, or gates.

## High-Level Design Contract

Read [Machine High-Level Design Contract](references/high-level-design-contract.md)
completely before authoring; obey every shape, cardinality, ID, reference,
dependency direction, coverage, and sequence rule.

Run frontier rounds per its Interaction Protocol; settled decisions enter
Machine `decisions` with provenance.

Write `.ai-sdlc/artifacts/HLD-<AAA>-<NNN>.md`. Its flat frontmatter contains
`schema_version: "1.0"`, routed `artifact_id`,
`artifact_type: high-level-design`, manifest `project_id`, computed `status`, and
five relationship arrays. `depends_on` contains exactly the context receipt's
ordered phase-policy set: the current ready Project Profile, every active
approved Requirement in unsigned UTF-16 ID order, then the current approved
Architecture, with no other artifact.
`satisfies` contains exactly the same active approved Requirement set.
`verified_by`, `implemented_by`, and `supersedes` stay empty unless a registered
relationship justifies an entry. Invalidation of the Project Profile,
Architecture, or any Requirement propagates and marks this artifact stale.

Machine `upstream_artifacts` must equal `depends_on` in the same order and bind
each artifact's exact current registered type, status, and content hash. Every
cross-artifact record ref is the closed pair `{artifact_id, record_id}` and its
artifact must be in that table; a naked upstream record ID is invalid. Coverage
is a closed-entry array whose qualified upstream refs are bidirectionally equal
to local records' refs. Every blocker `resolution_owner` is a qualified Actor
ref in the current Architecture.

Derive the complete responsibility domain from Architecture projection records
whose semantic `kind` is `responsibility`. The receipt already binds that
projection to full registered Markdown bytes and one Manifest revision. Never
parse a synthetic catalog envelope or accept a parallel responsibility list;
any uncovered current projected responsibility blocks readiness.

Root constants fix `schema_version` and `artifact_type`; all mandatory 1..n root
collections are nonempty. Each ID-bearing field uses its exact declared prefix
and complete format; retired IDs are well-formed, declared, and inactive. Every
Evidence locator is the closed `{kind, value}` object and resolves to a
registered Profile field, artifact record, or Manifest approval authority.
Approval evidence therefore resolves a registered Manifest approval authority.

Every material design statement owns registered evidence and qualified
Requirement refs. The Machine JSON allocates Architecture responsibilities to
bounded components, an acyclic dependency DAG, interface allocations, data
ownership references, data flows, and ordered sequences with failure branches.
Each dependency edge and interface allocation identify each other once and
agree on consumer and provider. Sequence calls use that allocation and edge.

Any coverage, reference, identity, dependency, or sequence gap requires
`status: blocked`. Use `status: ready` only when the entire closed contract is
complete and `blocking_unknowns` is empty; otherwise block. Visible prose must
agree with exactly one closed JSON object under `## Machine High-Level Design`.

## Register, Validate, Route, Stop

Resolve root, artifact path, and launcher to canonical absolute paths. Write
only the computed-status artifact; never edit Manifest status.
Register it, run `artifact-graph validate`, route after validation and stop.
Graph validation checks only graph and lifecycle integrity; it does not prove
Machine High-Level Design content-schema validity. Apply the reference contract;
stop on failure. Only a later router call may advance; do no downstream work.
