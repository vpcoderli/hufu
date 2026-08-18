# Designing AI Architecture Design

## Purpose

Create a cross-runtime core skill that converts approved Machine Requirements and an evidence-backed Project Profile into one approval-gated Architecture artifact optimized for downstream AI coding. Codex, Claude, and Gemini adapters may translate invocation mechanics later; they must not change this core contract, its evidence rules, or its approval gate.

## Selected approach

Use a concise instruction core plus one progressively loaded machine-contract reference. Keep discovery metadata, entry gates, and the operating procedure in `SKILL.md`; define every nested Machine Architecture record in `references/machine-architecture-contract.md` because the package does not yet contain an architecture-specific executable schema. Do not claim schema validation that the current runtime cannot perform. Treat `artifact-graph validate` only as graph and lifecycle validation.

The artifact has two complementary views:

- A short Decision Brief records the chosen option, rejected alternatives, trade-offs, and approval question.
- A closed Machine Architecture JSON object records stable IDs, system boundaries, responsibility, data ownership, interfaces, runtime topology, quality scenarios, failure handling, security boundaries, deployment, observability, requirement coverage, risks, and unresolved decisions.

Repository evidence and approved requirements are authoritative. Conventions and plausible technologies are not evidence. Every material choice carries source references; every requirement is covered or explicitly blocked. Unknowns that could change boundaries, ownership, interfaces, persistence, security, deployment, or quality behavior stop the handoff.

The router is the only entry authority. A missing artifact allocates a new stable ID; a draft or stale artifact preserves the selected ID and path. Frontmatter `depends_on` names the current Profile and every active approved Requirement; `satisfies` names exactly those Requirements. `verified_by`, `implemented_by`, and `supersedes` are empty unless a registered relationship justifies them. These graph references make upstream invalidation propagate to Architecture.

Nonempty `blocking_unknowns` produces `status: blocked`, never `approval-required`; the authoring skill does not invoke approval. Only a separate control flow may approve an exact artifact ID and content hash after an explicitly identified human approver supplies the reason. Even approved Architecture does not authorize coding.

## Lifecycle

Write `.ai-sdlc/artifacts/ARCH-<AAA>-<NNN>.md`. Use `status: blocked` when blocking unknowns exist; otherwise use `status: approval-required`. Register it through the absolute `artifact-graph` launcher, validate the graph, route, and stop. The authoring skill never invokes approval. Only an independent explicit approval transaction may allow a later router call to advance to `designing-ai-components`; architecture approval never authorizes code changes.

## Scope

This increment creates `skills/designing-ai-architecture/SKILL.md`, its one-level machine-contract reference, and a focused semantic contract test. It does not add an executable architecture schema, mutate the router, create runtime-specific adapter metadata, or implement downstream component design. Those are separate planned increments.

## Verification

The focused authoring contract must move from `ENOENT` to pass. The skill must have exactly the required frontmatter fields, a router-bound description beginning with `Use when`, a real `Architecture Contract` section containing the visible phrases `data ownership` and `Decision Brief`, and at most 700 words. A focused semantic test must prove the exact relationship rule, blocked-state gate, independent approval rule, reference existence, closed nested records, reference resolution, and set-equality coverage rule. The general skill validator and full authoring contract must also pass for this skill while the four unimplemented downstream skills remain red.
