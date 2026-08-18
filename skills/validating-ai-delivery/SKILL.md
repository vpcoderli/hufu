---
name: validating-ai-delivery
description: Use when the router explicitly returns invoke-skill with next_skill validating-ai-delivery.
---

# Validating AI Delivery

## Entry and authority

Enter only for router output `action: invoke-skill` and
`next_skill: validating-ai-delivery`. Use the complete current set of completed
Machine Tasks, accepted Machine Delivery Reports, registered Test
Specifications (full chain) or approved Increment Designs (light track), and
authorized source writes. Resolve root, Evidence path, and
packaged `artifact-graph` launcher to absolute paths.

Run `<absolute-artifact-graph> validate <root>` and
`<absolute-artifact-graph> coverage <root>`. Stop on graph errors, stale
artifacts, incomplete Test/implementation coverage, a non-completed Task, or an
unaccepted report.

## Skill Contract

```yaml
skill_contract: {"reads":["router result","completed Machine Tasks","accepted Machine Delivery Reports","registered Test Specifications or approved Increment Designs","authorized source files"],"preconditions":["router selected validating-ai-delivery","all current Tasks are completed and reviewed","Test and implementation coverage are complete"],"writes":["one .ai-sdlc/artifacts/EVID-<AAA>-<NNN>.md"],"validators":["fresh Task verification and completion-evidence commands","<absolute-artifact-graph> register <root> <absolute-evidence-path>","<absolute-artifact-graph> finalize-delivery <root> <evidence-id>","<absolute-artifact-graph> validate <root>","<absolute-artifact-graph> coverage <root>","<absolute-artifact-graph> route <root>"],"on_success":"runtime independently replays Evidence and returns complete DELIVERED","on_failure":"preserve VERIFYING and report exact failed observation","next_state":"router-controlled validating-ai-delivery or complete"}
```

## Delivery Validation Contract

Read [Delivery Validation Contract](references/delivery-validation-contract.md)
fully. Independently run every current Task verification, then every
completion-evidence command, in stable Task/kind/index order. Hash exact stdout
and stderr bytes and capture exit zero. Hash the final state of every authorized write path; deleted paths use
`state: absent` and `sha256: null`.

Write one ready Delivery Evidence artifact with exactly one
`## Machine Delivery Evidence` JSON block. Its report IDs equal every current
report; frontmatter `depends_on` equals reports, Test Specifications (full
chain) or Increment Designs (light track), and Tasks in stable group order.
Register it, then call
`<absolute-artifact-graph> finalize-delivery <root> <evidence-id>`.

Finalization does not trust the document: it reauthorizes current Plan/Tasks
and executables, checks current source hashes, independently reruns every exact
command, compares exit/stdout/stderr, rechecks source stability, and commits
Test Specifications (full chain) or Increment Designs (light track) `verified`,
Evidence `delivered`, and workflow `DELIVERED` atomically.

A forged-output or source-drift response is incomplete unless it explicitly
uses `finalize-delivery`, binds executable identity and current source hashes,
states that the stale request is rejected atomically with no Manifest write,
and preserves `VERIFYING` before any fresh Evidence attempt.

Run validate, coverage, and route again. Success requires equal Requirement,
verified, and implemented coverage and router `action: complete` with reason
`DELIVERED`. Otherwise stop in VERIFYING; never claim delivery.

## Stop boundary

Never alter product source during validation, hand-edit Manifest status, reuse
stale output hashes, skip a verification/completion command, or deploy.
