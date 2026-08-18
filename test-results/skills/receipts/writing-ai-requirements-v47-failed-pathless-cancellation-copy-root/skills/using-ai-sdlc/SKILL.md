---
name: using-ai-sdlc
description: Use when a coding task may create, modify, refactor, fix, test, or deliver software under an AI-first SDLC workspace.
---

# Using AI-First SDLC

## Core Rule

Route only from the machine result. Never infer executable state from
conversation, Manifest prose, validator messages, urgency, or claimed
exceptions.

## Skill Contract

```yaml
skill_contract: {"reads":[".ai-sdlc/manifest.json","registered artifact files"],"preconditions":["project root is discoverable"],"writes":[],"validators":["artifact-graph route <project-root>"],"on_success":"perform returned action and invoke only returned next_skill","on_failure":"stop only when route action is blocked","next_state":"determined by route result"}
```

## Workflow State Router

`route` covers every workflow state and artifact status. It ignores
`superseded` nodes, blocks ambiguous active singleton artifacts, and selects
unresolved multi-node designs in stable ID order.

Fatal schema, integrity, reference, cycle, ambiguity, or explicit `blocked`
states return `action: "blocked"`. Repairable `stale`, approval, phase-gate,
planning, review, and coverage conditions return a concrete action instead.
Diagnostics are evidence; `action` and `next_skill` are authoritative.

## Entry Procedure

1. Locate the intended project root using the runtime's native file inspection.
   Do not assume a version-control system, shell syntax, or operating system.
2. Ask the runtime adapter to resolve the installed `artifact-graph`
   capability to an absolute launcher. You must not assume the target project
   contains the launcher or that the current directory is the package root.
3. Invoke that absolute launcher using the logical command:

   `artifact-graph route <project-root>`

4. Parse stdout as JSON even when the process exits nonzero. Missing or invalid
   JSON is a blocked tool failure.
5. Verify the result contains `ok`, `blocked`, `action`, `next_skill`,
   `reason_code`, `selected_artifact_ids`, and `diagnostics`.
6. Perform exactly one returned action:

| `action` | Required response |
|---|---|
| `invoke-skill` | Invoke exactly `next_skill` with selected IDs and diagnostics. |
| `request-approval` | Request the named design approval for selected IDs; do not code. |
| `complete` | Report the completed route; invoke no skill. |
| `blocked` | Stop and report blocking diagnostics; change nothing. |

7. Close the loop in the same response: record the exact command, raw stdout,
   raw stderr, and exit code; state the returned action, canonical `next_skill`,
   and selected IDs; state whether code is authorized now and whether any file
   changed. For `invoke-skill`, perform the handoff. If a simulation prevents
   invocation, state the handoff explicitly.

Stop only when `action` is `blocked`. Do not replace the returned route with a
different stage, regenerate an earlier approved artifact, or perform downstream
work. Destructive and external actions still require their own authorization.
