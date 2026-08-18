# Increment Intent Contract

This instruction-only contract is not an executable runtime schema. Emit one
ordinary JSON object. Every listed object is closed: all keys are required
and unknown keys, sparse arrays, embedded records in ID fields, and
duplicate list values are forbidden. Raw JSON parsing rejects invalid
syntax and any duplicate object key before validation; error messages never
echo keys or values.

## Contents

- Closed shapes
- Types and cardinalities
- Identity, ledger, and resolution
- Interaction Protocol

## Closed Shapes

- **Root** — exact keys: `schema_version`, `artifact_type`, `intent`, `non_goals`, `impact_probe`, `track_decision`, `acceptance`, `decisions`, `blocking_questions`
- **Impact probe** — exact keys: `public_interface_reach`, `data_model_reach`, `deployment_topology_reach`, `module_boundary_reach`
- **Probe triple** — exact keys: `value`, `state`, `source`
- **Track decision** — exact keys: `value`, `reason`, `decision_ref`
- **Acceptance criterion** — exact keys: `acceptance_id`, `given`, `when`, `then`
- **Decision node** — exact keys: `decision_id`, `question`, `options`, `chosen`, `rationale`, `provenance`, `fact_refs`
- **Decision option** — exact keys: `label`, `rejected_reason`
- **Blocking question** — exact keys: `question_id`, `question`, `reason`, `fact_refs`

There is no `evidence_sources` root key and no `id_ledger` root key. This
light-track contract deliberately drops both indirection layers the
full-chain contracts use: a Probe triple's `source` is itself the exact
locator, and local IDs need only be unique inside this one document.

## Types and Cardinalities

`schema_version` is `"1.0"`; `artifact_type` is `"increment-intent"`. IDs
and ordinary text are nonempty strings.

`intent` is one nonempty string stating what this increment changes and
why. `non_goals` is a dense array of 1..n unique nonempty strings naming
explicit exclusions.

`impact_probe` is exactly one Impact probe record — never a map, never a
subset of its four dimensions. Each dimension holds one Probe triple.
`public_interface_reach` asks whether the change adds, removes, or alters a
public interface, exported symbol, or schema consumed outside this module.
`data_model_reach` asks whether it alters persisted data shape, a
migration, or a storage schema. `deployment_topology_reach` asks whether it
adds, removes, or reconfigures a service, runtime, deployment unit, or
external dependency boundary. `module_boundary_reach` asks whether it
crosses an independently owned module or component boundary. Every Probe
triple's `state` is the literal constant `"observed"`; any other value,
including `"unknown"`, is rejected — this contract has no unknown-fact
escape. `value` is boolean. `source` is a nonempty exact repository or
environment locator produced by subagent exploration, never convention or
plausibility. When a dimension cannot be conclusively resolved through
available exploration, record `value: true` with a `source` citing the
exploration attempted and its limit; an unresolved dimension is never
recorded `false`.

`track_decision.value` is `"light"` or `"full_chain"`. `reason` is `null`
when `value` is `"light"` and exactly the literal string
`"REQUIRES_FULL_CHAIN"` when `value` is `"full_chain"`. `decision_ref` is
one `decision_id` resolving to the `decisions` entry that settled track
selection.

`acceptance` is a dense array of 1..n unique Acceptance criterion records.
`acceptance_id` matches `^ACC-[0-9]{6}$`. `given`, `when`, and `then` are
nonempty strings; `then` states exactly one observable, externally
checkable assertion, never a compound of several — split a compound result
into separate entries. No exact command appears at this layer; binding
exact RED commands to these IDs is `increment-design`'s job.

`decisions` is a dense array of 1..n Decision node records; the track
decision alone guarantees at least one entry. `options` contains 2..n
Decision option records with unique `label` values; `rejected_reason` is
`null` for exactly the option whose `label` equals `chosen` and a nonempty
string for every other option — a decision with only one option is
invalid. `provenance` is closed to `user-decided | recommended-accepted |
agent-observed`. `fact_refs` is a dense array of 0..n unique strings; each
entry is either one of the four Impact probe dimension names or an exact
repository/environment locator at the same precision as a Probe triple
`source`.

`blocking_questions` is a dense array of 0..n Blocking question records.
`question_id` matches `^BQ-[0-9]{6}$`. `question` is a nonempty string
naming the blocking condition. `reason` is closed to the literal string
`"REQUIRES_FULL_CHAIN"` — the only blocking condition this gate
recognizes, because the Interaction Protocol never allows an open frontier
question to reach registration. `fact_refs` is a nonempty array containing
only Impact probe dimension names, never a free-form locator.

## Identity, Ledger, and Resolution

### ID field prefixes

```json
{
  "Decision node.decision_id": "DEC",
  "Acceptance criterion.acceptance_id": "ACC",
  "Blocking question.question_id": "BQ"
}
```

The frontmatter `artifact_id` (not a Machine JSON field) matches
`^INT-[A-Z]{3}-[0-9]{3}$`. `decision_id`, `acceptance_id`, and
`question_id` each combine their exact prefix with six digits; a
correctly-shaped ID from the wrong family is invalid. IDs are unique across
the object. Allocate suffixes in first-appearance order starting at
`000001`.

Unlike the five full-chain contracts, this contract carries no persistent
`id_ledger`: an `increment-intent` is authored and gated in one pass, so
local IDs need only be unique within this document, not preserved across
repeated repairs.

`track_decision.decision_ref` resolves to exactly one `decisions[].decision_id`
whose `question` concerns track selection and whose `chosen` equals
`track_decision.value`; a dangling or mismatched reference is invalid.
Once approved, every `acceptance_id` is immutable — `increment-design`
binds each `red_bindings` entry to exactly one by this exact ID.

### Status relations

```json
{"left": "status: blocked", "operator": "iff", "right": "blocking_questions is nonempty"}
```

```json
{"left": "blocking_questions is nonempty", "operator": "iff", "right": "track_decision.value == \"full_chain\""}
```

`blocking_questions` contains exactly one entry per Impact probe dimension
whose `value` is `true`, each with `reason: "REQUIRES_FULL_CHAIN"` and
`fact_refs` naming that dimension. Empty `blocking_questions` requires
`status: approval-required` and `track_decision.value: "light"`; any
dimension observed `true` requires `status: blocked`. Reject either
direction of a mismatch.

`artifact-graph validate` checks only graph and lifecycle integrity; it
does not prove Machine Increment Intent content-schema validity. Apply
this instruction contract before registration and fail closed on any
violation.

## Interaction Protocol

Author decisions through grilling frontier rounds before writing the
artifact. Model the open design space as a decision tree: every decision
branches into the decisions that hang off it. The frontier is every
decision whose prerequisites are already settled. Ask the whole frontier in
one round: number each question and give a recommended answer. A question
whose answer depends on another question still open in this round belongs
to a later round. Wait for the user's answers before the next round.

Facts are the agent's job, never the user's. When a frontier question needs
a fact from the repository or environment, gather it through subagent
exploration and cite its exact source; a running exploration is an
unsettled prerequisite, so only questions downstream of it wait. Decisions
are the user's job: put each to the user and wait. Never convert a
recommendation into a decision without the user's answer.

The session ends only when the frontier is empty and the user confirms
shared understanding. Before registration, every settled decision enters
the Machine `decisions` array as a closed node: `decision_id` (`DEC-` plus
six digits), `question`, `options` (each with `label` and `rejected_reason`
or null), `chosen`, `rationale`, `provenance` (`user-decided`,
`recommended-accepted`, or `agent-observed`), and `fact_refs`. Silent
assumptions are forbidden; an unasked question is an open frontier entry,
not a default.
