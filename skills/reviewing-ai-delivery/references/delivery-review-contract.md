# Delivery Review Contract

Emit one closed object under `## Machine Delivery Report`. Unknown keys,
duplicate IDs, sparse arrays, unregistered Tasks, and prose-only evidence fail.

## Closed shapes

- Root exact keys: `schema_version`, `artifact_type`, `artifact_id`,
  `project_id`, `reviewed_task_ids`, `execution_authority_sha256`,
  `reviewed_sources`, `review_status`, `checks`, `findings`, `blockers`.
- Reviewed source exact keys: `path`, `state`, `sha256`. The stable,
  duplicate-free path set equals the reviewed Task's complete authorized write
  set; state is `present|absent`, and present bytes use a SHA-256 digest.
- Check exact keys: `check_id`, `task_id`, `command`, `result`, `observation`.
  IDs match `RVW-<six digits>`; result is `pass|fail`.
- Finding exact keys: `finding_id`, `task_id`, `severity`, `status`,
  `statement`, `evidence`. IDs match `FND-<six digits>`; severity is
  `P0|P1|P2|P3`; status is `open|resolved`.
- Blocker exact keys: `blocker_id`, `task_id`, `statement`; IDs match
  `BLK-<six digits>`.

Root constants are schema `1.0`, type `delivery-report`. Artifact identity uses
`REPORT-<AAA>-<NNN>`. Each report covers exactly one Task:
`reviewed_task_ids` contains one ID and exactly equals frontmatter `depends_on`.
Every nested `task_id` equals that ID. Multiple selected Tasks require separate
reports, preventing one failed Task from consuming another Task's review state.
`execution_authority_sha256` exactly copies the review authority returned by
the latest successful `task implement`; it binds this report to that Task's
current implementation cycle and final authorized source snapshot.
`reviewed_sources` independently binds the final workspace bytes observed
during review. Pre-repair, reconstructed, stale hashes, or post-report source
changes fail.

`review_status` is `accepted|changes-required`. Accepted uses frontmatter
status `completed` and is biconditional with
all checks passing, no open finding, and no blocker. A blocking or open finding
requires changes-required, frontmatter status `ready`, and exactly one reviewed
Task. Register that report, then call public `task rework`; runtime atomically
supersedes that report plus every current report for each transitive successor.
Every transitive successor report is superseded.
It returns the source Task to in-progress and each begun successor to ready
`dependency-replay`, preserving each successor's full invalidation-time source
snapshot and affected ancestor cycles. Ordered replay accepts only fresh
ancestor authority and requires fresh accepted reports.
Register accepted reports before Task completion; runtime
parses the full Machine block and refuses frontmatter-only acceptance.
