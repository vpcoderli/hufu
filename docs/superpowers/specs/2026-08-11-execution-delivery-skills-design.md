# Execution and Delivery Skills Design

## Goal

Complete the canonical eleven-skill AI-first SDLC chain with
`executing-ai-plan`, `reviewing-ai-delivery`, and
`validating-ai-delivery`. These skills are shared unchanged by Codex, Claude,
and Gemini. Adapters translate discovery and invocation only.

## Authority boundary

Each skill enters only for an exact successful public router result naming that
skill. Selected IDs are authority, not hints. Every state change uses the
absolute installed `artifact-graph` launcher. Product repositories cannot
substitute a launcher or mutate Manifest task/workflow state directly.

`executing-ai-plan` consumes only registered materialized Task artifacts. It
starts a selected ready Task, reproduces its exact RED observation, performs
only its authorized File/Symbol writes, runs its closed verification commands,
and marks it implemented. A missing RED mismatch, out-of-scope write, changed
upstream, failed command, or absent completion evidence blocks the Task.
Materialization binds the initial bytes of every Plan-authorized path. Start
permits later differences only when exact successful transitive-dependency
authority explains them; repeated materialization cannot rebase drift.
The language-neutral runtime enforces complete file paths, states, and byte
hashes; Symbol scope remains an explicit execution and review diff check.

`reviewing-ai-delivery` reviews the exact Task diff against Requirement,
design, Test, Plan, and Task authority. It emits one registered closed Machine
Delivery Report per Task. Accepted reports use completed status and have no
unresolved blocking finding. Each report binds both the current Task execution
cycle and final reviewed source snapshot; Plan Tasks have pairwise-disjoint
paths/resources. A ready changes-required report authorizes atomic `task rework`,
which supersedes the source report and every transitive-successor report,
returns the source Task to in-progress, and returns begun successors to ready
dependency replay with full invalidation snapshots and ancestor-cycle floors.
Replay start accepts only changes proven by already replayed affected ancestors;
fresh accepted reports are required. The
router must remain in review while implemented Tasks exist, even after an
accepted report is registered; this permits the public Task complete
transaction to close every reviewed Task before validation.

`validating-ai-delivery` reruns independent Test Spec and Task verification
commands, validates the artifact graph, records coverage, authorized-source
hashes, and output digests, and emits one registered ready closed Machine
Delivery Evidence artifact. A new
`artifact-graph finalize-delivery <root> <evidence-id>` transaction requires the
current validating route, completed Tasks, accepted reports, ready evidence,
and complete test/task coverage domains. It reauthorizes executable identity
and OS execute policy, checks current source hashes, independently reruns exact
Task completion commands, and compares exit/stdout/stderr before marking the
Evidence delivered. It marks current Test Specs verified, moves workflow to
`DELIVERED`, and commits only if the resulting
public route is `complete/DELIVERED`.

## Machine artifacts

Delivery Report and Delivery Evidence use core frontmatter schema `1.0`, all
five relation arrays, one exact H2 JSON block, duplicate-free JSON, closed
keys, stable IDs, qualified artifact references, command/result evidence, and
blocker/status biconditionals. Their references specify the complete shapes.
Graph validation continues to validate registration, relations, state, and
integrity; production delivery parsers and transactions enforce the richer
Machine contracts at routing and mutation boundaries.

## Failure and recovery

No skill approves its own design authority. No failed command advances state.
Task block and delivery blocker records carry concrete evidence. Registration
or transaction failure leaves prior Manifest bytes unchanged. Rerouting is
mandatory after every public state change; only the returned next skill may
continue.
