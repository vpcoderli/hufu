---
name: executing-ai-plan
description: Use when the router explicitly returns invoke-skill with next_skill executing-ai-plan.
---

# Executing AI Plan

## Entry and authority

Enter only for router output `action: invoke-skill` and
`next_skill: executing-ai-plan`. Use its exact `selected_artifact_ids`; never
select a Task from chat, filename, or a stale Plan. Resolve the project root and
the packaged `artifact-graph` launcher to absolute paths.

Run `<absolute-artifact-graph> validate <root>` and
`<absolute-artifact-graph> route <root>` before editing. Stop if either fails,
the route changes, an approval is no longer current, a dependency is stale, or
the Task is not selected. The runtime revalidates every materialized Machine
Task against its current registered Machine Execution Plan.

## Skill Contract

```yaml
skill_contract: {"reads":["router result","registered Plan and selected Machine Tasks","registered Requirements, designs, and Test Specifications","authorized source files"],"preconditions":["router selected executing-ai-plan","graph and registered artifacts validate","selected Task dependencies are executable"],"writes":["only Task authorized File/Symbol writes","tests named by the selected Task"],"validators":["<absolute-artifact-graph> task start <root> <task-id>","exact Task RED command","Task verification and completion-evidence commands","<absolute-artifact-graph> task implement <root> <task-id>","<absolute-artifact-graph> validate <root>","<absolute-artifact-graph> route <root>"],"on_success":"leave the selected Task implemented with captured RED and GREEN observations","on_failure":"restore or block the Task with concrete evidence","next_state":"router-controlled executing-ai-plan or reviewing-ai-delivery"}
```

## Task Execution Contract

Read [Task Execution Contract](references/task-execution-contract.md) fully.
For one selected Task at a time:

1. Re-read its closed `## Machine Task`; check preconditions, upstream hashes,
   predecessor states, exclusive resource claims, and authorized File/Symbol
   writes.
2. For a ready Task, including a transitive successor marked for
   `dependency-replay`, call `<absolute-artifact-graph> task start <root>
   <task-id>`. Start first verifies the persistent materialization or cascade
   snapshot and permits only exact source changes explained by successfully
   executed dependencies; it never absorbs unexplained drift. For an
   in-progress source Task returned by `task rework`, do not start again; first
   reproduce the changes-required report finding.
3. On first execution, `task start` runs the exact RED command. Require its
   single `AI_SDLC_RED_OBSERVATION <canonical JSON>` line and nonzero exit to
   equal the exact RED observation in both Task and projected Test case. A generic crash or
   same-exit mismatch is not RED. The transaction already made this observation;
   do not run `red.command` a second time.
   On review rework, preserve the original RED record and capture the
   report-finding mismatch before editing. A dependency replay also preserves
   the original RED record: its `task start` does not rerun RED.
4. Apply only `green.minimal_action` or the minimum report correction within authorized writes. Do not expand
   scope, change an unlisted symbol, or silently install/migrate/deploy. Runtime
   enforces file paths and bytes; inspect the actual diff so Symbol scope is
   checked explicitly and can be rechecked by delivery review. Name the closed
   Machine field as `authorized_writes`; do not replace it with a prose-derived
   scope.
5. Prepare to invoke `task implement`; that single runtime transaction will
   independently run every verification and completion-evidence command and
   require exit zero.
6. Call `<absolute-artifact-graph> task implement <root> <task-id>`, validate,
   route, and stop.

Exactly-once ownership must be explicit in the operating decision: call
`task start` once and never manually rerun its RED command; call `task
implement` once and never manually rerun its verification or
completion-evidence commands. State both manual-rerun prohibitions explicitly
when handing off the next actions; “the runtime runs it” alone is insufficient.
Also name the exact RED observation and state that execution never calls `task
complete`; review owns that transition.

On any mismatch, stop edits. Apply the declared rollback when safe, rerun its
command, and call `<absolute-artifact-graph> task block <root> <task-id>
<reason>` if execution cannot remain valid. Never call `task complete`; review
owns that transition.

## Stop boundary

Do not write a Delivery Report or Evidence, approve artifacts, mutate the
Manifest directly, or claim review/delivery. Process another Task only when a
fresh route again selects it.
