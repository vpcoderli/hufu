# Delivery Validation Contract

Emit one closed object under `## Machine Delivery Evidence`. Unknown keys,
duplicate IDs, sparse arrays, self-selected commands, and unbound source files
fail.

## Closed shapes

- Root exact keys: `schema_version`, `artifact_type`, `artifact_id`,
  `project_id`, `report_ids`, `source_files`, `test_runs`,
  `delivery_decision`, `blockers`.
- Source file exact keys: `path`, `state`, `sha256`. State is
  `present|absent`; present requires `sha256:<64 lowercase hex>`, absent
  requires null.
- Test run exact keys: `run_id`, `task_id`, `run_kind`, `run_index`, `command`,
  `expected_exit_code`, `stdout_sha256`, `stderr_sha256`.
- Command exact keys: `executable`, `executable_source_id`, `arguments`,
  `working_directory`.

Root constants are schema `1.0`, type `delivery-evidence`, and
`delivery_decision: delivered`; `blockers` is empty. Artifact identity uses
`EVID-<AAA>-<NNN>` and status starts `ready`. Report IDs equal all current
accepted reports. Source files equal the sorted union of current Task
authorized writes. Runs equal every Task `verifications.command`, followed by
every `completion_evidence.command`, in stable Task ID, run-kind, then
zero-based run-index order. `run_kind` is `verification|completion-evidence`;
runtime assigns `RUN-<six digits>`.
Expected exit is zero. `stdout_sha256` and `stderr_sha256` hash exact bytes.

## Runtime authority

Evidence is a replay request, not proof. Finalization validates current
registered artifacts, exact accepted reports, completed Tasks, Plan authority,
coverage, source hashes, and executable `X_OK`/identity. It independently runs
every command without a shell, compares all observations, and rechecks source
and executable stability. Missing, forged, stale, changed, failed, timed-out,
or oversized observations abort without a Manifest write. Only the successful
transaction changes Test Specification (full chain) or Increment Design (light
track) status to verified, Evidence status to delivered, and workflow to
DELIVERED. The public finalization result's `verified_test_ids` key is stable
across both tracks and carries the verified verification-authority artifact
IDs: Test Specifications (full chain) or Increment Designs (light track).
