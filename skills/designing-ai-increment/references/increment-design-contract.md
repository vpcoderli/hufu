# Increment Design Contract

This instruction-only contract is not an executable runtime schema. Emit one
ordinary JSON object. Every listed object is closed: all keys are required
and unknown keys, sparse arrays, embedded records in ID fields, and
duplicate list values are forbidden. Raw JSON parsing rejects invalid
syntax and any duplicate object key before validation; error messages never
echo keys or values.

## Contents

- Closed shapes and cardinalities
- Identity and upstream resolution
- Delta scope and path safety
- Red bindings and acceptance coverage
- Decisions and blocking questions
- Frontmatter and status
- Interaction Protocol

## Closed Shapes

- **Root** — exact keys: `schema_version`, `artifact_type`, `upstream_refs`, `delta_scope`, `red_bindings`, `decisions`, `blocking_questions`
- **Upstream ref** — exact keys: `artifact_id`, `artifact_type`, `status`, `content_hash`
- **Delta scope entry** — exact keys: `path`, `symbol`, `change_kind`, `acceptance_refs`, `rationale`
- **Red binding** — exact keys: `acceptance_id`, `command`, `expected_exit_code`, `red_observation`
- **Red observation** — exact keys: `assertion_id`, `operator`, `expected_value`, `observed_value`
- **Decision node** — exact keys: `decision_id`, `question`, `options`, `chosen`, `rationale`, `provenance`, `fact_refs`
- **Decision option** — exact keys: `label`, `rejected_reason`
- **Blocking question** — exact keys: `question_id`, `question`, `affected_acceptance_ids`, `fact_refs`

There is no `evidence_sources` root key and no `id_ledger` root key. This
light-track contract deliberately drops both indirection layers the
full-chain contracts use: an Upstream ref's `content_hash` is itself the
exact binding, a Decision node's or Blocking question's `fact_refs` cites
its exact source directly, and local IDs need only be unique inside this
one document.

## Types and Cardinalities

### Root constants

```json
{
  "schema_version": "1.0",
  "artifact_type": "increment-design"
}
```

These values are exact constants, not merely nonempty strings. IDs and
ordinary text are nonempty strings. Hashes match `^sha256:[a-f0-9]{64}$`.
`expected_exit_code` is a nonzero safe integer. `symbol` and `rejected_reason`
are each a nonempty string or `null`; every other listed field is required
and non-null.

`upstream_refs` contains exactly two records in fixed order: the current
ready Project Profile, then the approved increment-intent this design
targets. `delta_scope` contains 1..n records. `red_bindings` and
`blocking_questions` are dense arrays and may be empty, subject to the
coverage rules below. `decisions` is a dense array of 0..n Decision node
records. `options` contains 2..n Decision option records with unique
`label` values; `rejected_reason` is `null` for exactly the option whose
`label` equals `chosen` and a nonempty string for every other option — a
decision with only one option is invalid. Every plural value is a dense
array; `acceptance_refs`, `affected_acceptance_ids`, and `fact_refs` are
unique string arrays. `fact_refs` is empty only when the decision or
blocking question needed no external fact; otherwise it cites at least one
exact repository or environment locator.

### Enum policy

```json
{
  "Delta scope entry.change_kind": ["create", "modify", "delete"],
  "Decision node.provenance": ["user-decided", "recommended-accepted", "agent-observed"],
  "Red observation.operator": ["strict-not-equal"]
}
```

Reject every nonmember before path, coverage, or provenance semantics; a
nonempty invented value is not an enum member.

## Identity and Upstream Resolution

### Artifact ID formats

```json
{
  "project-profile": "^PROF-[A-Z]{3}-[0-9]{3}$",
  "increment-intent": "^INT-[A-Z]{3}-[0-9]{3}$",
  "increment-design": "^DSN-[A-Z]{3}-[0-9]{3}$"
}
```

Validate every complete artifact ID against the format for its declared
type; prefix-only checks are insufficient. `decision_id` matches
`^DEC-[0-9]{6}$` and `question_id` matches `^BQ-[0-9]{6}$`; each is unique
within its own array. This contract carries no persistent `id_ledger`: an
`increment-design` is authored and gated in one pass, so allocate suffixes
in first-appearance order starting at `000001` and never reuse one — local
IDs need only be unique within this document, not preserved across repeated
repairs. `acceptance_id` matches `^ACC-[0-9]{6}$` and is a foreign local ID
minted by the upstream increment-intent, never allocated here.

Obtain the one public stable authoring context with `artifact-graph context
<root> designing-ai-increment`. Retain that exact frozen object for the same
invocation; it independently selects the current ready Project Profile and
the approved increment-intent and binds each to its complete registered
Markdown hash and one Manifest revision. Reject a plain object that merely
resembles the receipt and reject caller-supplied artifact maps, record
indexes, hashes, approval arrays, or reconstructed contexts, even when
synchronized. Full Markdown bytes are the only artifact content authority.

### Upstream status policy

```json
{
  "project-profile": "ready",
  "increment-intent": "approved"
}
```

Reject an unsupported upstream type, a type whose artifact ID does not
match its complete format, a status other than this type-specific value, or
a hash other than the exact current registered hash. `upstream_refs` must
equal frontmatter `depends_on` in the same order and bind each entry's exact
current type, status, and content hash. Because exactly one increment-intent
is ever in scope, `acceptance_id` resolves unambiguously inside that single
artifact without a qualifying `artifact_id`; this is a bound single-candidate
reference, not a naked one.

## Delta Scope and Path Safety

Every `delta_scope[*].path` is a normalized repository-relative POSIX path:
reject a POSIX absolute path, every colon (including Windows drive
designators and NTFS alternate-data-stream syntax), backslash/UNC syntax,
ASCII controls, the unified Unicode separator-confusable set (`U+2044`,
`U+2215`, `U+2216`, `U+29F5`, `U+29F8`, `U+FE68`, `U+FF0F`, `U+FF3C`), empty
segment, `.` or `..` segment, doubled separator, non-NFC normalization
drift, or trailing separator as unsafe. Paths are case-exact. The Windows
drive designator `^[A-Za-z]:`, uppercase and lowercase Windows absolute
paths, and drive-relative paths such as `C:outside` are invalid. Apply and
test all eight confusable members independently against
`delta_scope[*].path`.

Resolve existence only against the registered repository snapshot: `create`
means the path is currently absent; `modify | delete` means it is currently
present. A null `symbol` names a whole-file boundary; a non-null `symbol`
names one boundary within that file and does not by itself authorize the
rest of the file. Every entry's `acceptance_refs` is a nonempty unique array
of upstream `acceptance_id` values this boundary serves, and `rationale` is
a nonempty string grounding the boundary in the upstream intent's
impact-probe evidence — never a bare restatement of `path`. An entry
traceable to no upstream acceptance, or citing no probe evidence, is scope
creep and blocks.

## Red Bindings and Acceptance Coverage

Each `red_bindings[*]` compiles exactly one upstream acceptance criterion
into one exact, currently observed RED command. `command` is the nonempty
exact shell command, authored against the repository root and written as a
single-space token sequence (`^\S+( \S+)*$`: no leading, trailing, doubled,
or non-space whitespace), because Plan materialization pins every light-track
Task command to the repository root and binds its `executable` plus
`arguments` to this string token for token. `expected_exit_code` is the
nonzero exit code that command currently, actually produces. The command's failing branch writes
exactly one UTF-8 line: `AI_SDLC_RED_OBSERVATION <canonical JSON>\n`, whose
JSON exactly equals `red_observation` merged with the record's own
`expected_exit_code`: `assertion_id` equal to `<this artifact's
artifact_id>#<acceptance_id>::red`, `operator` exactly `strict-not-equal`,
and unequal JSON `expected_value`/`observed_value`. A generic crash or a
same-exit failure is not RED; the observation must be specific to the bound
acceptance criterion.

### Coverage relation

```json
{
  "operator": "iff",
  "left": "acceptance_id in upstream increment-intent.acceptance[*].acceptance_id",
  "right": "acceptance_id in red_bindings[*].acceptance_id"
}
```

Apply this bidirectional `iff` between the upstream intent's acceptance set
and `red_bindings`. Reject either direction of a mismatch, a duplicate
`acceptance_id` inside `red_bindings`, or a `red_bindings[*].acceptance_id`
that does not resolve inside the upstream increment-intent. An acceptance
criterion missing its binding is valid only when a `blocking_questions`
entry names it in `affected_acceptance_ids`.

## Decisions and Blocking Questions

`decisions` uses the closed Decision node shape defined by the `##
Interaction Protocol` section below; mirror it exactly, including
`options[*]` closed to `label` and `rejected_reason`. `chosen` equals
exactly one `options[*].label`. This is the same shared shape
`increment-intent` uses for its own `decisions` array.

**Blocking question** entries record an open frontier question or an
unresolved gap that a decision alone cannot close — for example, a RED
command that cannot currently be observed in this environment, or a write
boundary that cannot yet be safely scoped. `question_id` is unique within
`blocking_questions`; `question` is a nonempty string naming the blocking
condition; `affected_acceptance_ids` is a nonempty unique array of upstream
`acceptance_id` values this question blocks; `fact_refs` cites the exact
repository or environment locator, if any, behind the gap. Unlike
`increment-intent`'s single `"REQUIRES_FULL_CHAIN"` reason, this gate
recognizes any genuine coverage or observability gap. `blocking_questions`
never records a silently accepted default.

## Frontmatter and Status

Its flat frontmatter holds `schema_version: "1.0"`, routed `artifact_id`
(`^DSN-[A-Z]{3}-[0-9]{3}$`), `artifact_type: increment-design`, manifest
`project_id`, and computed `status`. `depends_on` contains exactly the
current ready Project Profile and the approved increment-intent, in that
order, and no other artifact; `satisfies` contains exactly that
increment-intent's artifact ID. `verified_by`, `implemented_by`, and
`supersedes` stay empty unless a registered relationship justifies an
entry. Invalidation of the Profile or the increment-intent propagates and
marks this artifact stale.

There is no `status` key in the Machine object; frontmatter `status` is
computed.

### Status relations

```json
{"left": "status: approval-required", "operator": "iff", "right": "blocking_questions is empty and red_bindings covers every upstream acceptance_id"}
```

```json
{"left": "status: blocked", "operator": "iff", "right": "any path-safety, identity, upstream, or coverage gap exists"}
```

`approval-required` and `blocked` are the only two statuses this type may
declare. Increment Design is an approval gate, exactly like increment-intent
and architecture: an unblocked design opens the user's approval window, it
never declares itself `ready`, and this skill never approves it.

Any path-safety, identity, upstream, or coverage gap — including any
acceptance without a red_binding not covered by a blocking question —
requires `status: blocked`, never `approval-required`; only a complete
closed contract with empty `blocking_questions` and full acceptance
coverage permits `status: approval-required`.
`artifact-graph validate` checks only graph and lifecycle integrity; it does
not prove Machine Increment Design content-schema validity. Apply this
instruction contract before registration and fail closed on every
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
