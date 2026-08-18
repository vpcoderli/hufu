# Increment Track and Grilling Protocol Design

## Goal

Add a brownfield light track that compresses authoring from five artifact
types to two while reusing the execution and delivery chain unchanged, and
make grilling frontier-rounds the uniform interaction protocol for every
decision-bearing authoring skill. The canonical skill set grows from eleven
to thirteen: `writing-ai-increment` and `designing-ai-increment` join the
shared `skills/` tree for Codex, Claude, and Gemini. Adapters still translate
discovery and invocation only.

## Settled decisions

Nine decisions were settled with the human partner in three grilling rounds
(provenance: `user-decided` where the recommendation was overridden,
`recommended-accepted` otherwise):

1. Execution and delivery stay fully intact on the light track — Task
   materialization, exact RED, review reports, evidence, and finalize replay
   are shared by both tracks (recommended-accepted).
2. The light track keeps two human approval gates (user-decided; the
   one-gate recommendation was rejected).
3. Grilling decision trees persist completely: decisions, rejected
   alternatives, and per-decision provenance (recommended-accepted).
4. The two gates are two artifact types — `increment-intent` and
   `increment-design` — reusing the existing per-type gate machinery
   (recommended-accepted).
5. Track selection is grilling-escalated: `mode.value: existing` defaults to
   the light track; the intent round probes impact and blocks with
   `REQUIRES_FULL_CHAIN` when the change is architecture-level
   (recommended-accepted).
6. Executable acceptance binds in two layers: behavior-level acceptance in
   intent, exact RED command bindings in design (recommended-accepted).
7. Skill names follow the family pattern: `writing-ai-increment` and
   `designing-ai-increment` (recommended-accepted).
8. The full-chain authoring skills adopt the grilling protocol in the same
   release (user-decided; deferral was recommended). The two workstreams are
   decoupled so this scope can still be split if pressure demands it.
9. Increments form independent short chains: each depends on the current
   Profile and optionally on explicitly named delivered increments; they
   never invalidate each other (recommended-accepted).

## Track selection

`using-ai-sdlc` and the router remain the only entry authority. When the
current ready Profile has `mode.value: existing` and the graph holds no
active full-chain authoring artifact, the router routes a missing-authoring
project to `writing-ai-increment` instead of `writing-ai-requirements`.
Greenfield projects reject increment artifacts fail-closed. The intent
grilling round always probes blast radius first, using subagent-gathered
repository facts; when the probe or any settled decision shows an
architecture-level change, the intent artifact is registered `blocked` and
the router returns the full chain with reason `REQUIRES_FULL_CHAIN`. The
track decision itself is recorded in the intent Machine section with
provenance.

## Increment artifacts

`increment-intent` (`INT-<AAA>-<NNN>`, gate one) closes over: schema_version,
artifact_type, intent, non_goals, impact_probe, track_decision, acceptance,
decisions, blocking_questions. `impact_probe` entries are observed repository
facts with exact source locators, `state: observed` only. `acceptance`
entries are behavior-level observable assertions (given/when/then form) with
stable local IDs; approving intent locks what done means. No exact commands
appear at this layer.

`increment-design` (`DSN-<AAA>-<NNN>`, gate two) closes over: schema_version,
artifact_type, upstream_refs, delta_scope, red_bindings, decisions,
blocking_questions. `delta_scope` lists file/symbol write boundaries under
the detailed-design path-safety rules (NFC, repository-relative POSIX, full
Unicode-confusable rejection set). `red_bindings` map every intent acceptance
ID to one exact RED command plus a single-line `AI_SDLC_RED_OBSERVATION`
contract; coverage between acceptance and red_bindings is a bidirectional
iff. Plan materialization projects RED from `increment-design` on the light
track exactly as it projects from Test Specs on the full chain.

Decision nodes share one closed shape across both types and the upgraded
full-chain contracts: decision_id (`DEC-` + six digits), question, options
(label plus rejected_reason or null), chosen, rationale, provenance
(`user-decided | recommended-accepted | agent-observed`), fact_refs. The
frontmatter graph stays simple: intent depends on the current Profile and
optionally on delivered increment IDs; design depends on the Profile and its
intent. Increments never invalidate sibling increments; Profile staleness
propagates as today. Both types pass through the existing `GATE_RULES`
matrix unchanged; workflow gains `INTENT_APPROVAL_REQUIRED` and
`DESIGN_APPROVAL_REQUIRED` states and the router gains
`INCREMENT_INTENT_APPROVAL_REQUIRED`, `INCREMENT_DESIGN_APPROVAL_REQUIRED`,
and `REQUIRES_FULL_CHAIN` reason codes.

## Grilling interaction protocol

Every decision-bearing authoring skill carries an identical
`## Interaction Protocol` section in its reference contract; a contract test
asserts the sections are byte-identical across all carriers. The protocol:
model the open design space as a decision tree; each round asks the entire
frontier (questions whose prerequisites are settled), numbered, each with a
recommended answer; facts are the agent's job via subagent exploration and
never the user's; decisions are the user's job and always wait; a question
depending on an open question belongs to a later round; the session ends
only when the frontier is empty and the user confirms shared understanding.
Settled decisions land in the artifact's Machine `decisions` array with
provenance before registration.

Carriers: the two increment skills plus `writing-ai-requirements`,
`designing-ai-architecture`, `designing-ai-components`,
`designing-ai-implementation`, and `designing-ai-tests`.
`profiling-project` (pure fact gathering) and the execution/delivery skills
(no open design space) do not carry it. `writing-ai-requirements` gains a
`references/` directory for its contract section; the other full-chain
carriers extend their existing reference contracts. Each full-chain carrier
Machine contract adds a closed `decisions` root key and bumps its
schema/contract version by one minor step (requirements `3.7` to `3.8`);
older versions stay fail-closed.

## Testing and seal

New contract coverage follows the house layers: skill document contracts for
the two new skills (Use-when descriptions, 700-word limit, required
phrases); cross-runtime discovery updated to exactly thirteen directories;
increment semantics contracts plus two new JSON schemas with runtime
equivalence tests; router track-selection matrix units; protocol
byte-identity contract; two scenario pressure scripts including social
pressure to skip the intent gate; RED/GREEN pressure evidence recorded
through the existing evidence pipeline. The v48 successor seal closes first
on the current surface; this work lands as the next sealed surface (v49)
with the standard predecessor hash binding.

## Failure and recovery

No skill approves its own gated artifact; a model never acts as approver.
Authority unavailability is a blocked-artifact condition, never permission
to skip registration. Registration or transaction failure leaves prior
Manifest bytes unchanged. Rerouting is mandatory after every public state
change; only the returned next skill may continue. The light track adds no
new mutation surfaces: all state changes flow through the existing
register, approve, materialize-plan, task, and finalize-delivery
transactions.
