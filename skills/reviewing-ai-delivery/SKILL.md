---
name: reviewing-ai-delivery
description: Use when the router explicitly returns invoke-skill with next_skill reviewing-ai-delivery.
---

# Reviewing AI Delivery

## Entry and authority

Enter only for router output `action: invoke-skill` and
`next_skill: reviewing-ai-delivery`. Resolve root, report path, and packaged
`artifact-graph` launcher to absolute paths. Review every selected implemented
Task and any selected report; do not infer scope from the working tree alone.

Run `<absolute-artifact-graph> validate <root>` first. Bind each diff hunk to
the registered Requirements, Architecture/HLD/DLD records, and Test cases
(full chain) or the Increment Intent's acceptance criteria and the Increment
Design's `red_bindings` and `delta_scope` (light track), plus the Machine
Execution Plan, Machine Task authorized writes, exact RED observation, and
completion evidence. Re-run focused checks when needed. Do not edit product
code while acting as reviewer.

## Skill Contract

```yaml
skill_contract: {"reads":["router result","selected implemented Machine Tasks","registered Requirements, designs, and Tests (full chain) or Increment Intent and Increment Design (light track), and Plan","exact source diff and execution observations"],"preconditions":["router selected reviewing-ai-delivery","selected Task authority is current","review scope equals selected Tasks"],"writes":["one .ai-sdlc/artifacts/REPORT-<AAA>-<NNN>.md per selected Task"],"validators":["<absolute-artifact-graph> register <root> <absolute-report-path>","<absolute-artifact-graph> task rework <root> <task-id>","<absolute-artifact-graph> task complete <root> <task-id>","<absolute-artifact-graph> validate <root>","<absolute-artifact-graph> route <root>"],"on_success":"register one accepted Machine Delivery Report per Task before completing it","on_failure":"register changes-required and return its Task to execution","next_state":"router-controlled executing-ai-plan, reviewing-ai-delivery, or validating-ai-delivery"}
```

## Delivery Review Contract

Read [Delivery Review Contract](references/delivery-review-contract.md) fully.
Write one report artifact per selected Task, each with exactly one
`## Machine Delivery Report` JSON block. Frontmatter type is
`delivery-report`; `reviewed_task_ids` contains that one Task and `depends_on`
equals it.

Record every executed review check. An accepted report uses frontmatter status
`completed`. Copy `execution_authority_sha256` only from that Task's latest
successful `task implement` output. Record `reviewed_sources` from the current
final bytes at every authorized Task path; the runtime requires the exact path,
state, and SHA-256 list to remain unchanged. A changes-required report uses status `ready`, covers exactly one
Task, and contains at least one failed check, open finding, or blocker. A correctness, security, data-loss,
contract, test, or write-authority defect is a finding with reproducible
evidence. Any blocking finding keeps `review_status: changes-required`; never
hide it behind a passing summary. `accepted` requires all checks pass, no open
findings, and no blockers.

Register the report before any Task transition. For changes-required, call
`<absolute-artifact-graph> task rework <root> <task-id>`; the transaction
supersedes every current report for that Task and each transitive successor,
returns the reviewed Task to in-progress, and returns begun successors to ready
`dependency-replay`. Route and stop; successors require ordered replay and
fresh reports.
After an accepted
report is registered, route must remain `reviewing-ai-delivery` and select the
report plus its implemented Tasks. Only then call
`<absolute-artifact-graph> task complete <root> <task-id>` for every reviewed
Task. Validate, route, and stop.

Do not compress a changes-required response into “return to rework.” It is
incomplete unless it names `execution_authority_sha256`, `reviewed_sources`,
register-before-`task rework`, report supersession, the reviewed Task's
`in-progress` state, route-and-stop, no reviewer source edits, and the fresh
accepted report required before `task complete`.

## Stop boundary

Never mark a Test Specification (full chain) or Increment Design (light track)
verified, write Delivery Evidence, finalize delivery, mutate Manifest status
directly, or accept a report based only on frontmatter status.
