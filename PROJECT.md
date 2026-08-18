# Hufu project charter

## Identity

- Project: **Hufu**（虎符）
- Package: `hufu`
- Cross-runtime plugin/extension name: `hufu`
- Public runtime command: `artifact-graph`

## Naming

Renamed from AxiomForge to **Hufu（虎符）** (user-decided, 2026-08-18).
Rationale: the prior Forge-namespace branding was crowded, and the
tiger-tally metaphor — a split token whose two halves must match exactly
before authority may execute — maps directly onto this project's
split-authority verification model, where an agent's proposed hash is
granted no authority until the runtime independently recomputes and
matches it. Brand-vs-identifier boundary: this is a brand-only rename —
the public runtime command (`artifact-graph`) and the `ai-sdlc-*` seal
filenames are identifiers, not brand surface, and are unchanged.

## Mission

Turn software intent into exact, registered, machine-authoritative artifacts
that AI coding agents can safely execute. The primary consumer is an AI agent;
human-readable prose is a review surface, never the execution authority.

## Product boundary

Hufu owns one canonical thirteen-skill workflow, one artifact/graph
runtime, and thin Codex, Claude, and Gemini discovery adapters. It covers
Profile, Requirements, Architecture, HLD, DLD, Test Spec, Execution Plan,
materialized Task, Delivery Report, and Delivery Evidence, plus a brownfield
light track of Increment Intent and Increment Design that rejoins the same
Plan and Task stages.

It does not choose product requirements, approve its own gated artifacts,
silently expand write scope, deploy a product, or let runtime adapters change
core semantics.

## Reliability model

- closed Machine JSON shapes and stable IDs;
- full-Markdown SHA-256 registration and stale propagation;
- independent approval, executable, repository, and prior-Plan authority;
- exact RED observation before implementation;
- bounded Task writes and runtime-observed verification;
- fresh review source snapshots and independent delivery replay;
- atomic Manifest transactions with precommit revalidation;
- one canonical core shared across supported runtimes.

## Delivery gates

The project is releasable only when focused runtime tests, all contract/unit/
integration tests, real Node 20 compatibility, skill/plugin validators, actual
RED/GREEN skill pressure evidence, cross-runtime adapter checks, independent
P0/P1 review, and the current successor seal all pass from fresh state.
