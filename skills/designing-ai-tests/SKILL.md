---
name: designing-ai-tests
description: Use when the router explicitly returns invoke-skill with next_skill designing-ai-tests.
---

# Designing AI Tests

## Entry and Core Rule

Enter only when the router returns `action: invoke-skill` and
`next_skill: designing-ai-tests`. For a missing artifact, allocate a new stable artifact ID and path.
For a draft or stale artifact, preserve the router-selected artifact ID and path.

Obtain one public stable authoring context with
`artifact-graph context <root> designing-ai-tests`. Retain that exact frozen object in the same invocation. Its
`ordered_artifact_ids` and `ordered_projections` are the only upstream
authority. Reject clones, reconstructed or reduced contexts, caller catalogs,
projection receipts, Manifest snapshots, hashes, and coverage matrices.
Resolution uses the frozen internal type/kind matrix.

Use only registered evidence and selected current upstreams. Never invent
behavior, commands, paths, symbols, results, or coverage. Never edit product source.
Do not implement tests, migrate, deploy, or code. This contract is identical
in Codex, Claude, and Gemini; adapters translate invocation only.

## Skill Contract

```yaml
skill_contract: {"reads":["exact public stable authoring context for designing-ai-tests","ordered Projection v1 rows derived from full registered Markdown","Manifest approvals validated inside the public context boundary","independently issued executable authority receipt","independently issued fixture-byte authority"],"preconditions":["router selected designing-ai-tests","root and artifact path resolve canonically","stable context route invokes designing-ai-tests","all ordered upstream IDs and full Markdown hashes are current"],"writes":[".ai-sdlc/artifacts/TEST-<AAA>-<NNN>.md"],"validators":["<absolute-artifact-graph> register <root> <absolute-artifact-path>","<absolute-artifact-graph> validate <root>","<absolute-artifact-graph> route <root>"],"on_success":"write blocked or ready test specification, register, validate graph lifecycle, route, and stop","on_failure":"record blockers or tool failure and stop without product work","next_state":"router-controlled planning-ai-execution or designing-ai-tests repair"}
```

## Test Spec Contract

Read [Test Spec Contract](references/test-spec-contract.md) completely before authoring and obey it.
Run frontier rounds per its Interaction Protocol; settled decisions enter
Machine `decisions` with provenance.
Emit one closed JSON object under
`## Machine Test Spec`.

Every case has an independently observable **oracle** and **covers** upstream
records through bidirectional coverage. Derive risk jointly from level,
resolved target kind, and refs: concurrency requires an interleaving schedule;
fault, failure, or error requires fault injection. Deleting refs cannot evade
an obligation. Oracle authority resolves only to an approved Requirement or
non-algorithmic Architecture/HLD contract, never DLD, source, or private
symbols.
Its command's intended failing branch emits the exact single-line
`AI_SDLC_RED_OBSERVATION <canonical JSON>` envelope declared by the case's
closed `red_observation`; a generic crash or same-exit failure is not RED.

Cross-artifact refs are selected exact-hash `{artifact_id, record_id}` pairs.
Projection v1 rows come only from full registered Markdown. Bind Machine
upstreams exactly to context ID/type/status/hash order. Derive coverage from
`(artifact_type, semantic kind)`, not prefixes; Architecture security records
never enter the DLD security domain. Resolve record, RFC 6901 field, and current
approval locators through shared projector APIs.

Fixture authority comes from independent issued bytes whose normalized
repository-relative locator and computed SHA-256 match. Commands require a
separate authentic executable receipt; Profile fields grant no executable
authority. If no independent ready receipt exists, the candidate must be `blocked` with a valid blocker for every affected case and exact case/SRC evidence.
Paths are NFC repository-relative POSIX paths and reject absolute, traversal,
backslash, colon/drive, control, empty/dot, and separator-confusable forms.
Validate all constants, cardinalities, exact prefixes, high-water marks, step
order, determinism, schedules, injections, and bidirectional coverage.

Frontmatter `depends_on` contains exactly the current Profile, every active approved Requirement, current approved Architecture, routed ready High-Level Design, routed ready Detailed Design, and no other artifact. Upstream invalidation propagates the Test Spec to `stale`. `satisfies` contains exactly
the active approved Requirement set. `verified_by`, `implemented_by`, and
`supersedes` stay empty unless a registered relationship justifies them.

Nonempty `blocking_unknowns` occurs if and only if `status: blocked`; empty
`blocking_unknowns` occurs if and only if `status: ready`. Any reference,
identity, locator, command, fixture, step, oracle, determinism, schedule,
injection, or coverage gap requires `status: blocked`.

## Register, Validate, Route, Stop

Resolve root, artifact, and launcher to canonical absolute paths. Write only
the Test Spec. Register, validate, route, and stop. `artifact-graph validate`
checks only graph and lifecycle, not Test Spec content-schema validity. Stop
before test implementation, execution planning, and product code.

This sequence is mandatory for the blocked path too. Missing executable
authority does not permit an early prose-only stop: retain the frozen public
context, require independent fixture authority, write the blocked Test Spec,
register, validate, route, and only then stop. Reporting only blockers or RED
rules is incomplete.
