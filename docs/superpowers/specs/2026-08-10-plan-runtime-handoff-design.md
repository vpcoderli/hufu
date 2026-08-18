# Plan Runtime Handoff Design

## Purpose

Turn a validated Machine Execution Plan into real registered `task` artifacts and provide atomic task lifecycle transitions. The router must reach `executing-ai-plan` from public runtime commands, without tests or agents editing Manifest state directly.

## Current gap

Plan Tasks are local `TSK-*` JSON records. `register` creates only the `execution-plan` node, while the router selects only registered `artifact_type: task` nodes. No public command materializes Tasks, advances workflow state, or atomically keeps Task status aligned with `execution_state`. Coverage reads only Requirement outbound relations, so approved Requirements would have to be rewritten to gain implementation or verification coverage. Re-registering changed content also does not stale reverse dependents.

## Stable identities and Task artifacts

Every Plan Task gains a required, globally stable `artifact_id` matching `^TASK-[A-Z0-9]+-[0-9]{3}$`; its existing `task_id` remains the plan-local six-digit identity. The pair is one-to-one within the Plan and across the active Manifest.

Materialization writes one immutable `.ai-sdlc/artifacts/TASK-*.md` source per Plan Task. Its frontmatter is closed and includes `artifact_type: task`, `status: ready`, the project ID, the Plan plus exact upstream and predecessor Task dependencies, Requirement IDs projected into `satisfies`, Test Spec IDs in `verified_by`, and empty `implemented_by`/`supersedes` unless justified. Its machine body preserves the Plan ID/hash, local Task ID, authorized writes, RED/GREEN, verifications, resource claims, rollback, and completion-evidence contract.

## Runtime validator

`lib/execution-plan.mjs` parses exactly one `## Machine Execution Plan` JSON object and validates the materialization-critical contract: closed root and Task shapes, root constants, complete IDs, exact registered upstream hashes/type/status, unique Plan-Task mapping, qualified Requirement/DLD/Test references, write authorization, closed RED observation, DAG acyclicity, and coverage equality. It fails closed and returns no partial Task model.

Instruction tests remain useful authoring oracles, but runtime materialization never treats them as executable validation.

## Atomic materialization

`artifact-graph materialize-plan <root> <plan-id>` accepts only a registered current `ready` Plan. It creates or verifies every deterministic Task source, opens stable snapshots, then performs one locked Manifest commit that registers the complete Task set and changes `workflow_state` to `PLAN_READY`. The commit rechecks the Plan, upstream hashes, Task snapshots, active-ID collisions, and exact task-set equality immediately before rename.

Failure before commit leaves zero registered Tasks and no workflow advance. Safe identical unregistered Task sources may be reused on retry; conflicting sources block. Repairing a Plan preserves mapped Task artifact IDs. Removed derived Tasks become `superseded`; an active or completed Task cannot be silently replaced.

Planning's success sequence becomes register Plan, materialize Plan, validate, route, stop. Planning still never edits product code.

## Task lifecycle transaction

`artifact-graph task <start|implement|complete|block> <root> <task-id> [reason]` uses a registered-artifact transaction and one Manifest commit. Allowed transitions are closed:

- `ready -> in-progress` adds the Task to `active_tasks`;
- `in-progress -> implemented` retains it in `active_tasks`;
- `implemented -> completed` removes it from `active_tasks` and adds it to `completed_tasks`;
- an allowed executable state may become `blocked` with recorded evidence and is removed from execution sets.

The command checks the expected current state, router executability, dependency statuses, stale upstreams, and set consistency before mutation. `active_tasks` equals all `in-progress|implemented` Tasks; `completed_tasks` equals all `completed|verified|delivered` Tasks. Workflow movement is deterministic and occurs in the same commit.

## Graph semantics

Ready-task dependency policy is type-specific: current Profile/design/plan artifacts may be `ready`, Requirements and Architecture must be currently `approved`, and predecessor Tasks must be `implemented|completed|verified|delivered`. Every other or stale state blocks execution.

Coverage derives logical reverse relations without modifying approved Requirements. A `test-spec.satisfies` edge contributes Requirement verification coverage; a `task.satisfies` edge contributes implementation coverage. Existing valid Requirement outbound relations may be unioned for compatibility, but conflicting or wrong-kind relations fail closed.

When re-registering an artifact changes its content hash, the same locked commit records an invalidation and transitively marks every active reverse dependent `stale`. This closes the window in which a ready Plan or Task could execute against superseded DLD, Test, Profile, Requirement, or Architecture content.

## Verification boundary

Unit tests exercise parsing, validation, identity mapping, transitions, reverse coverage, dependency policy, and invalidation. CLI integration tests must use only public commands for Plan -> Task -> executing route and task lifecycle. Failure-injection tests prove that validation, snapshot, or Manifest-save failures register no partial Task set and leave prior Manifest bytes unchanged.
