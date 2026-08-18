# Execution Plan Contract

Emit one closed object; reject unknown keys, sparse arrays, duplicate lists,
naked IDs, and embedded records.

## Closed shapes

- **Root** — exact keys: `schema_version`, `artifact_type`, `execution_plan_id`, `upstream_artifacts`, `id_ledger`, `evidence_sources`, `tasks`, `coverage`, `blocking_unknowns`
- **Upstream** — exact keys: `artifact_id`, `artifact_type`, `status`, `content_hash`
- **ID ledger** — exact keys: `high_water_marks`, `retired_ids`; marks are exactly `PLAN`, `SRC`, `TSK`, `UNK`
- **Evidence source** — exact keys: `source_id`, `kind`, `artifact_id`, `locator`, `content_hash`; locator keys are exactly `kind`, `value`
- **Task** — exact keys: `artifact_id`, `task_id`, `title`, `dependency_ids`, `upstream_bindings`, `preconditions`, `authorized_writes`, `red`, `green`, `verifications`, `resource_claims`, `rollback`, `completion_evidence`, `source_refs`, `requirement_refs`, `design_refs`, `test_refs`
- **Binding** — exact keys: `artifact_id`, `content_hash`; qualified-ref keys are exactly `artifact_id`, `record_id`
- **Write** — exact keys: `path`, `symbols`, `operation`, `file_ref`, `symbol_refs`; operation exact values: `create`, `modify`, `delete`
- **Command** — exact keys: `executable`, `arguments`, `working_directory`, `executable_source_id`
- **RED** — exact keys: `command`, `assertion_ref`, `assertion_id`, `expected_failing_observation`; observation keys are exactly `expected_exit_code`, `assertion_id`, `operator`, `expected_value`, `observed_value`
- **GREEN** — exact keys: `minimal_action`; **Verification**: `command`, `expected_observation`; **Resource claim**: `resource`, `lock`; **Rollback**: `trigger`, `actions`, `command`, `expected_observation`; **Completion evidence**: `claim`, `command`, `expected_observation`
- **Coverage** — exact keys: `requirements`, `designs`, `tests`; entry keys are exactly `upstream_ref`, `task_ids`
- **Blocking unknown** — exact keys: `unknown_id`, `question`, `evidence_needed`, `affected_task_ids`, `resolution_owner`, `source_refs`, `requirement_refs`

Root constants are schema `1.0` and type `execution-plan`. Arrays are
dense/unique; required collections are nonempty. Every active
`PLAN|SRC|TSK|UNK` suffix is within high-water. Retired `SRC|TSK|UNK` IDs stay
within their marks and are never active or reused.

## Authority and resolution

Projection authority is the frozen `createStableAuthoringContext`
instance. It applies `selectAuthoringUpstreamArtifactIds` and shared
`projectRegisteredArtifact` to full registered Markdown. Reject caller contexts,
clones/maps, and synchronized shrinkage. Plan upstreams equal every Projection v1
row's ID, type, status, order, and full-Markdown hash. Issuer validates
the full Manifest approval ledger.

Each qualified ref resolves inside its projection and prefix-matches its kind:
Requirement
`REQ=requirement` with `record_id=artifact_id`; DLD mapping is exactly
`LAY=source-layout,FIL=file-change,SYM=symbol-change,SIG=signature,BEH=behavior,STA=state-transition,ERR=error-mapping,TXN=transaction-rule,DEP=dependency-change,SEC=security-boundary,OBS=observability-change,MIG=migration-rule,CON=concurrency-rule`;
Test `TCS=test-case`; blocker owner `ACT=actor`. Candidate kinds have no authority.

Evidence kind is `artifact`; locator kinds are `record`, `field`, `approval`,
`executable`. Fields use an RFC 6901 JSON Pointer. Approval equals its artifact
ID. Executables use a separate closed, issuer-authenticated
`ai-sdlc/executable-authority/1` SRC-keyed receipt, never Profile. Public-context
default is `blocked`; a ready Plan rejects it.

Require the exact runtime-issued
`ai-sdlc/prior-plan-mapping-authority/1` receipt. This prior-Plan mapping
authority is separate from public context and executable authority.
Status `absent` with `NO_REGISTERED_PRIOR_PLAN` alone permits a new Plan.
Status `present` signs the prior Plan ID, full-Markdown hash, and one-to-one
`artifact_id`/`task_id` mapping. The issuer accepts one exact runtime-observed
registered Plan artifact receipt bound to the same public context. Its private
full Markdown undergoes a single strict parse jointly deriving Plan ID,
full-source hash, and both `artifact_id`/`task_id` directions. There is no issuer
API for separate caller-parsed snapshot and source bytes. The candidate keeps
old pairs; deletion and fresh pairs are allowed, rebinding is not. A
caller-owned prior or candidate-equivalent receipt has no authority; missing,
cloned, reconstructed, or self-signed receipts are invalid.

## Task semantics

Bindings equal the upstream-order union of sources and refs. Dependencies are
acyclic; each Task path has one Symbol-merged Write; Task pairs have disjoint writes/resources.
Task `artifact_id` matches `^TASK-[A-Z0-9]+-[0-9]{3}$`; it and `task_id` form a
candidate-global one-to-one pair. Stable repair preserves both directions.
Dependencies and coverage use local `task_id` only.

RED command and observation exactly equal projected `Test case.command` and
`Test case.red_observation`; the command emits exactly
`AI_SDLC_RED_OBSERVATION <canonical JSON>\n`. Any mismatch is invalid. Every projected
`Test case.behavior_refs` entry is a Task DLD ref. Its
`Behavior.value.symbol_id` resolves to an authorized Task Symbol write. File
path/operation equal FIL; Symbol name/ownership equal SYM.
Every distinct command projected by Task `test_refs` has one verification with
that exact `Test case.command`; shared commands may cover multiple refs, and
final validation reruns all.

Reject ASCII controls U+0000..U+001F/U+007F; absolute, drive, traversal,
backslash, doubled/trailing paths; colon-bearing ADS; every Unicode separator confusable;
require NFC. Set: U+2044, U+2215, U+2216, U+29F5, U+29F8, U+FE68, U+FF0F, U+FF3C.

Derive domains from every Requirement, listed DLD kind, and Test case. Coverage
is bidirectional iff: a Task ID occurs exactly when its Task contains the ref.
Reject omissions, extras, or synchronized shrinkage.

`blocked` iff blockers are nonempty and resolve Tasks, Evidence, approved
Requirements, and an Architecture Actor. `ready` iff blockers are empty and all
authority is ready. Planning never runs commands or changes product files.
