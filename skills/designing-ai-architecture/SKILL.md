---
name: designing-ai-architecture
description: Use when the router explicitly returns invoke-skill with next_skill designing-ai-architecture.
---

# Designing AI Architecture

## Entry and Core Rule

Enter only when the router result has `action: invoke-skill` and
`next_skill: designing-ai-architecture`; its selected IDs and diagnostics are
authoritative. Reject direct or inferred entry. For a missing artifact,
allocate a new stable artifact ID and path. For a draft or stale artifact,
preserve the router-selected artifact ID and path.

Base every material statement on the current valid Project Profile, active
approved Machine Requirements, or registered evidence.
Never turn convention or plausibility into evidence. Do not edit source,
design components, write tests, deploy, or code. Architecture approval does not
authorize coding.

## Skill Contract

```yaml
skill_contract: {"reads":["router invoke-skill result with selected IDs and diagnostics","current valid Project Profile","all active approved Machine Requirements",".ai-sdlc/manifest.json","registered evidence"],"preconditions":["router selected designing-ai-architecture","root and artifact path resolve canonically"],"writes":[".ai-sdlc/artifacts/ARCH-<AAA>-<NNN>.md"],"validators":["<absolute-artifact-graph> register <root> <absolute-artifact-path>","<absolute-artifact-graph> validate <root>","<absolute-artifact-graph> route <root>"],"on_success":"write blocked or approval-required architecture, register, validate graph lifecycle, route, and stop","on_failure":"record blockers or tool failure and stop without downstream work","next_state":"router-controlled approval or later designing-ai-components"}
```

This cross-runtime contract governs Codex, Claude, and Gemini. Adapters may
translate invocation only; they cannot change evidence, identity, or gates.

## Architecture Contract

Read [Machine Architecture Contract](references/machine-architecture-contract.md)
completely before authoring and obey its closed root, nested records, types,
cardinalities, IDs, and reference rules.

Run frontier rounds per its Interaction Protocol; settled decisions enter
Machine `decisions` with provenance.

Write `.ai-sdlc/artifacts/ARCH-<AAA>-<NNN>.md`. Its flat frontmatter contains
`schema_version: "1.0"`, routed `artifact_id`, `artifact_type: architecture`,
manifest `project_id`, computed `status`, and five relationship arrays.
`depends_on` contains exactly the current Profile plus every active approved
Requirement and no other artifact. `satisfies` contains exactly the same active
approved Requirement set. `verified_by`, `implemented_by`, and `supersedes`
remain empty unless a registered relationship justifies an entry.

The invariant is `domain(requirement_coverage) = active-approved-requirement-IDs = satisfies = depends_on - {current-profile-ID}`.
Any mismatch blocks.

A visible **Decision Brief** records the choice, rejected alternatives,
trade-offs, evidence, unresolved decisions, and approval question. It must agree
with exactly one closed JSON object under `## Machine Architecture`. Explicit
**data ownership** names authoritative storage and write authority. Never invent
a required record or reference.

Nonempty `blocking_unknowns` requires `status: blocked`, never
`approval-required`, and never approve. Only empty `blocking_unknowns` plus
complete requirement coverage permits `status: approval-required`; otherwise
use `status: blocked`.

## Register, Validate, Route, Stop

Resolve the root, artifact path, and runtime-provided launcher to canonical
absolute paths.

1. Write only the computed-status artifact; never edit Manifest status.
2. Register with the absolute launcher.
3. Run `artifact-graph validate`; it checks only graph and lifecycle. It does
   not prove Machine Architecture content-schema validity.
4. Route after validation and stop, including when approval is requested.

The authoring skill never invokes `artifact-graph approve`. An independent
control flow may approve only when an explicit human approver supplies a reason
and binds the transaction to the exact artifact ID and content hash. A model
must not act as approver. A later router call alone may advance the workflow.
Stop before component design and all code.
