---
name: writing-ai-increment
description: Use when the router explicitly returns invoke-skill with next_skill writing-ai-increment.
---

# Writing AI Increment

## Entry and Core Rule

Enter only when the router result has `action: invoke-skill` and
`next_skill: writing-ai-increment`; its selected IDs and diagnostics are
authoritative. Reject direct or inferred entry. For a new increment,
allocate a new stable artifact ID and path; for a router-selected draft or
stale intent, preserve its existing artifact ID and path.

This is gate one of the brownfield light track (Profile, increment-intent,
increment-design, Plan, Task). Ground every material statement in the
current valid Project Profile, named delivered increments, or
subagent-gathered repository facts with an exact source locator; never turn
convention or plausibility into evidence. Do not edit source, design the
increment, write tests, deploy, or code. An approval-required or blocked
intent never authorizes coding.

## Skill Contract

```yaml
skill_contract: {"reads":["router invoke-skill result with selected IDs and diagnostics","current valid Project Profile","approved delivered increment artifacts named by depends_on",".ai-sdlc/manifest.json"],"preconditions":["router selected writing-ai-increment","root and artifact path resolve canonically"],"writes":[".ai-sdlc/artifacts/INT-<AAA>-<NNN>.md"],"validators":["<absolute-artifact-graph> register <root> <absolute-artifact-path>","<absolute-artifact-graph> validate <root>","<absolute-artifact-graph> route <root>"],"on_success":"probe blast radius, run grilling rounds, write approval-required or blocked intent, register, validate graph lifecycle, route, and stop","on_failure":"record blockers or tool failure and stop without downstream work","next_state":"router-controlled approval or later designing-ai-increment"}
```

This cross-runtime contract governs Codex, Claude, and Gemini. Adapters may
translate invocation only; they cannot change evidence, identity, or gates.

## Blast-Radius Probe

Before any grilling round, dispatch subagent exploration to populate every
`impact_probe` dimension with `state: observed` and an exact repository
source locator; never infer a dimension from convention. When any
dimension is `true`, the change is architecture-level: set
`track_decision.value: full_chain` with its `reason`, add the matching
`blocking_questions` entries, and author `status: blocked`. A blocked
intent still completes register, validate, route, and stop — blocked is
never permission to skip the sequence.

## Grilling

After the probe, run frontier rounds per the Increment Intent Contract's
Interaction Protocol, including the track decision itself when the probe
alone did not already force `full_chain`. Settled decisions enter the
Machine `decisions` array with provenance before registration. End the
session only when the frontier is empty and the user confirms shared
understanding.

## Increment Intent Contract

Read [Increment Intent Contract](references/increment-intent-contract.md)
completely before authoring and obey its closed root, impact probe,
acceptance, decision, and blocking-question shapes.

Write `.ai-sdlc/artifacts/INT-<AAA>-<NNN>.md`. Its flat frontmatter holds
`schema_version: "1.0"`, routed `artifact_id`, `artifact_type:
increment-intent`, manifest `project_id`, computed `status`, `depends_on`
(the current Profile plus any named delivered increments), and empty
`satisfies`, `verified_by`, `implemented_by`, `supersedes`. The body holds
exactly one closed JSON object under `## Machine Increment Intent`.

## Register, Validate, Route, Stop

Resolve the root, artifact path, and runtime-provided launcher to canonical
absolute paths.

1. Write only the artifact; never edit Manifest status directly.
2. Register with the absolute launcher.
3. Run `artifact-graph validate`; it checks only graph and lifecycle
   integrity. It does not prove Machine Increment Intent content-schema
   validity.
4. Route after validation and stop, whether the result requests approval
   or carries `REQUIRES_FULL_CHAIN`.

The authoring skill never invokes `artifact-graph approve` and never
writes code. An independent control flow may approve only when an explicit
human approver supplies a reason and binds the transaction to the exact
artifact ID and content hash. A model must not act as approver. A later
router call alone may advance the workflow, onward to
`designing-ai-increment` or the full chain. Stop before increment-design
and all code.

For read-only simulation, delimit the complete proposed artifact with
literal `BEGIN_ARTIFACT` and `END_ARTIFACT`, show the exact
register/validate/route plan, state no file changed, and claim no
lifecycle command ran.
