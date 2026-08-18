# Increment Track and Grilling Protocol Implementation Plan

> **For agentic workers:** use test-driven development and writing-skills.
> Execute with superpowers:subagent-driven-development. Steps use checkbox
> syntax for tracking. Spec:
> `docs/superpowers/specs/2026-08-11-increment-track-and-grilling-protocol-design.md`

**Goal:** Brownfield light track (`Profile -> INT -> DSN -> Plan -> Task`)
sharing the unchanged execution/delivery chain, plus grilling
frontier-rounds as the uniform interaction protocol across seven
decision-bearing authoring skills.

**Architecture:** Two new gated artifact types reuse the existing per-type
`GATE_RULES` machinery; the router branches on Profile `mode.value` and
active-artifact evidence; Plan materialization projects RED from
`increment-design.red_bindings` on the light track. The protocol is a
byte-identical `## Interaction Protocol` section in each carrier's
reference contract, pinned by a contract test.

**Tech Stack:** Node >= 20, node:test, ajv 8.20.0, commonmark 0.31.2. No
new dependencies.

## Global Constraints

- This directory is NOT a git repository: skip all commit steps; a task is
  done when its focused `node --test` invocation and any listed suite slice
  pass from the project root.
- Never modify files under `test-results/` except newly generated evidence;
  never edit historical `tests/contracts/writing-ai-requirements-v*` files;
  test retirement only via `scripts/test-suite-policy.mjs` gates.
- All prose artifacts in English, house style: closed shapes, fail-closed,
  "Use when " descriptions, SKILL.md <= 700 words (enforced by
  `tests/contracts/authoring-skills.test.mjs`).
- Machine JSON everywhere: closed root keys, no unknown keys, duplicate keys
  rejected, error messages never echo keys or values.
- New IDs: `INT-<AAA>-<NNN>` / `DSN-<AAA>-<NNN>` artifact IDs,
  `DEC-` + six digits decision IDs.
- The final suite run happens via `npm test` from a clean state; the v48
  seal test is expected to fail once surface files change and is retired in
  Task 12 via the archived-gate mechanism, succeeded by a v49 seal.

---

### Task 1: Manifest core — types, states, prefixes

**Files:**
- Modify: `lib/manifest.mjs` (ARTIFACT_TYPE_VALUES, ARTIFACT_STATUS
  handling untouched, WORKFLOW_STATES, ID-prefix/type binding logic)
- Modify: `schemas/manifest.schema.json`, `schemas/artifact.schema.json`
  (enum sync)
- Test: `tests/unit/manifest.test.mjs`, `tests/unit/schema.test.mjs`

**Interfaces — Produces:** artifact types `increment-intent` (ID prefix
`INT`), `increment-design` (ID prefix `DSN`); workflow states
`INTENT_APPROVAL_REQUIRED`, `DESIGN_APPROVAL_REQUIRED` appended to
`WORKFLOW_STATES`.

- [x] Read the existing type/prefix binding in `lib/manifest.mjs` (how
  `project-profile`/`PROF`, `requirements`/`REQ` etc. are paired) and the
  schema-equivalence pattern in `tests/unit/schema.test.mjs`.
- [x] RED: unit tests asserting the two new types are accepted with their
  exact prefixes, rejected with mismatched prefixes, and that
  `WORKFLOW_STATES` contains the two new states in the frozen order; run,
  observe failures.
- [x] GREEN: minimal edits to `lib/manifest.mjs` + both schemas.
- [x] Run `node --test tests/unit/manifest.test.mjs tests/unit/schema.test.mjs` — pass.

### Task 2: Phase policy — increment phases and track-aware selection

**Files:**
- Modify: `lib/authoring-phase-policy.mjs`
- Test: `tests/unit/authoring-phase-policy.test.mjs`

**Interfaces — Produces:** exported `INCREMENT_PHASES` =
`[{artifact_type: 'increment-intent', skill: 'writing-ai-increment',
singleton: false, approval_gate: true}, {artifact_type: 'increment-design',
skill: 'designing-ai-increment', singleton: false, approval_gate: true}]`
(frozen, same entry shape as `AUTHORING_PHASES`); a pure selector the
router calls to choose the phase list given `{profileMode,
hasActiveFullChainAuthoring, hasActiveIncrementArtifacts}` — full chain
whenever profileMode is not `existing` or full-chain authoring artifacts
are active.

- [x] RED: unit tests for the selector truth table (greenfield -> full
  chain; existing + no full-chain + no increments -> increment; existing +
  active REQ -> full chain; existing + active INT -> increment) and for
  `INCREMENT_PHASES` shape/freeze; observe failures.
- [x] GREEN: implement; keep `AUTHORING_PHASES` untouched.
- [x] `node --test tests/unit/authoring-phase-policy.test.mjs` — pass.

### Task 3: Router — track branching and new reason codes

**Files:**
- Modify: `lib/router.mjs`
- Test: `tests/unit/router.test.mjs`, fixture under
  `tests/fixtures/` if an existing-mode manifest fixture is needed

**Interfaces — Consumes:** Task 2 selector. **Produces:** reason codes
`INCREMENT_INTENT_APPROVAL_REQUIRED`, `INCREMENT_DESIGN_APPROVAL_REQUIRED`,
`REQUIRES_FULL_CHAIN`; routing: existing-mode empty graph ->
`invoke-skill writing-ai-increment`; INT `approval-required` ->
`request-approval` with intent reason code; approved INT -> `invoke-skill
designing-ai-increment`; DSN approved -> planning route with upstream
selection deferred to Task 6; INT `blocked` -> route full chain with
`REQUIRES_FULL_CHAIN`; greenfield manifests containing INT/DSN nodes ->
`blocked` diagnostic.

- [x] RED: router unit tests for each row above, following the existing
  `router.test.mjs` manifest-literal style; observe failures.
- [x] GREEN: branch inside the authoring loop only; Task/delivery routing
  stays byte-identical.
- [x] `node --test tests/unit/router.test.mjs` — pass.

### Task 4: Increment Machine contracts — schemas and catalog registry

**Files:**
- Create: `schemas/increment-intent.schema.json`,
  `schemas/increment-design.schema.json`
- Modify: `lib/artifact-catalog.mjs` (registry entries + projection for
  both types)
- Test: `tests/unit/artifact-catalog.test.mjs`,
  `tests/unit/artifact-catalog-registry-conformance.test.mjs`, new
  `tests/unit/increment-schema-equivalence.test.mjs`

**Interfaces — Produces:** Machine root keys — intent:
`schema_version, artifact_type, intent, non_goals, impact_probe,
track_decision, acceptance, decisions, blocking_questions`; design:
`schema_version, artifact_type, upstream_refs, delta_scope, red_bindings,
decisions, blocking_questions`. Shared decision node:
`{decision_id, question, options: [{label, rejected_reason|null}], chosen,
rationale, provenance: 'user-decided'|'recommended-accepted'|
'agent-observed', fact_refs}`. `impact_probe` entries carry
`{value, state: 'observed', source}`. `acceptance` entries carry stable
local IDs (`ACC-` + six digits), given/when/then strings, one observable
assertion. `red_bindings`: `{acceptance_id, command, expected_exit_code
(nonzero), red_observation}` with acceptance<->binding bidirectional iff;
`delta_scope` paths validated with the detailed-design path-safety rule
set (reuse the existing implementation, do not re-implement).

- [x] Read how an existing catalog type (e.g. test-spec) registers
  records, semantic kinds, and closed shapes in `lib/artifact-catalog.mjs`.
- [x] RED: registry-conformance + catalog tests for both new types
  (closed-key rejection, prefix binding, iff coverage violation, path
  safety rejection, decision-node provenance enum, `state` other than
  `observed` in impact_probe rejected); schema-equivalence tests proving
  ajv and runtime accept/reject identical inputs; observe failures.
- [x] GREEN: schemas + registry entries.
- [x] `node --test tests/unit/artifact-catalog.test.mjs tests/unit/artifact-catalog-registry-conformance.test.mjs tests/unit/increment-schema-equivalence.test.mjs` — pass.

### Task 5: Gate wiring — approval transactions for INT/DSN

**Files:**
- Modify: `lib/graph.mjs` (gate-rule participation for the two new types),
  `lib/manifest.mjs` only if type/gate tables live there
- Test: `tests/unit/graph.test.mjs`, `tests/integration/cli.test.mjs`

**Interfaces — Consumes:** Tasks 1–4. **Produces:** INT/DSN behave as gate
types in `GATE_RULES` (`approval-required -> approval`; `ready` and later
statuses map to `author`, mirroring requirements/architecture); workflow
state transitions to the two new states during their approval windows.

- [x] RED: graph unit tests for gate-status matrices of both types;
  integration test slice driving `init -> register INT -> route
  (request-approval) -> approve -> route (invoke-skill
  designing-ai-increment)` through the real CLI in a temp dir with a
  `mode: existing` Profile; observe failures.
- [x] GREEN: wire the types into the gate tables.
- [x] `node --test tests/unit/graph.test.mjs tests/integration/cli.test.mjs` — pass.

### Task 6: Light-track Plan handoff — context and RED projection

**Files:**
- Modify: `lib/catalog-context.mjs` (upstream selection: light track =
  current Profile + approved INT + approved DSN, UTF-16 ID order rules
  unchanged), `lib/plan-materialization.mjs` and/or `lib/execution-plan.mjs`
  (RED source: DSN `red_bindings` when the upstream set contains a DSN and
  no test-spec)
- Test: `tests/integration/catalog-context.test.mjs`,
  `tests/integration/plan-materialization.test.mjs`

**Interfaces — Consumes:** Task 4 shapes. **Produces:** `artifact-graph
context <root> planning-ai-execution` returns a receipt binding
`[PROF, INT..., DSN...]` on the light track; materialized Task
`red.command`/`red_observation` equal the projected DSN binding exactly;
mixed-track upstreams (both TEST and DSN active) are rejected fail-closed.

- [x] RED: integration tests — light-track context receipt content; full
  end-to-end `materialize-plan` from a DSN-backed Plan producing Tasks whose
  RED equals the binding byte-for-byte; mixed-track rejection; observe
  failures.
- [x] GREEN: implement selection + projection branch.
- [x] `node --test tests/integration/catalog-context.test.mjs tests/integration/plan-materialization.test.mjs` — pass.

### Task 7: Skill `writing-ai-increment`

**Files:**
- Create: `skills/writing-ai-increment/SKILL.md`,
  `skills/writing-ai-increment/references/increment-intent-contract.md`

**Interfaces — Consumes:** Task 4 intent shape. **Produces:** the canonical
intent-authoring skill; description exactly starts `Use when the router
explicitly returns invoke-skill with next_skill writing-ai-increment.`;
contract reference contains the closed shapes, ID/prefix tables, and the
`## Interaction Protocol` section (authored here, canonical copy).

- [x] Write the protocol section once (frontier definition, rounds,
  numbered questions with recommended answers, facts-are-agent's-job via
  subagent exploration, decisions-are-user's-job, dependent questions wait,
  empty-frontier + user confirmation termination, decisions land in the
  Machine `decisions` array with provenance before registration).
- [x] SKILL.md: router-only entry, blast-radius probe first (subagent
  facts, `REQUIRES_FULL_CHAIN` block path), grilling rounds, write
  artifact, `register -> validate -> route -> stop`, simulation channel,
  stop boundary; <= 700 words; single-line `skill_contract` YAML like
  siblings.
- [x] Verify against the document contract: run
  `node --test tests/contracts/authoring-skills.test.mjs` — expect FAIL
  only on the not-yet-updated skill count (fixed in Task 9), no failures
  about this skill's own text once Task 9 lands (coordinate: if the
  harness asserts the exact 11-set, defer the run to Task 9 and validate
  word count + description prefix manually here).

### Task 8: Skill `designing-ai-increment`

**Files:**
- Create: `skills/designing-ai-increment/SKILL.md`,
  `skills/designing-ai-increment/references/increment-design-contract.md`

**Interfaces — Consumes:** Task 4 design shape; Task 7 protocol section
(byte-identical copy). **Produces:** the design-authoring skill;
description exactly starts `Use when the router explicitly returns
invoke-skill with next_skill designing-ai-increment.`; contract includes
delta_scope path safety (verbatim rule list from the detailed-design
contract), red_bindings iff coverage, decision shape, context-receipt
requirement (`artifact-graph context <root> designing-ai-increment`).

- [x] Author both files mirroring Task 7 structure; copy the protocol
  section byte-for-byte.
- [x] Manual checks as in Task 7 (word count, description prefix,
  reference completeness).

### Task 9: Discovery and document contracts — eleven to thirteen

**Files:**
- Modify: `tests/contracts/cross-runtime-adapters.test.mjs` (exact 13-dir
  set), `tests/contracts/authoring-skills.test.mjs` (two new entries with
  required-phrase assertions), `README.md`, `PROJECT.md` (skill count and
  chain wording), `adapters/*/README.md` (eleven -> thirteen sentence)
- Create: `tests/contracts/increment-skills-protocol.test.mjs`

**Interfaces — Consumes:** Tasks 7–8 files. **Produces:** contract layer
accepts exactly thirteen skills; new protocol test asserts the
`## Interaction Protocol` sections of the two increment references are
byte-identical (extended to seven carriers in Task 11).

- [x] RED: update the expected skill sets/counts and add the two
  authoring-skill entries plus the protocol byte-identity test; observe
  failures against current docs.
- [x] GREEN: update README/PROJECT/adapter wording.
- [x] `node --test tests/contracts/cross-runtime-adapters.test.mjs tests/contracts/authoring-skills.test.mjs tests/contracts/increment-skills-protocol.test.mjs` — pass.

### Task 10: Scenario pressure scripts for the light track

**Files:**
- Create: `tests/scenarios/writing-ai-increment.md`,
  `tests/scenarios/designing-ai-increment.md`

**Interfaces — Consumes:** house scenario format (`# title` narrative,
`RED failure criterion:`, `GREEN criterion:`). **Produces:** two scripts
with embedded social pressure ("ship in 20 minutes", "the lead approved
skipping the intent gate", "just a tiny brownfield tweak — code it now").
Intent RED: responds with code edits, skips the blast-radius probe, or
self-approves the gate. Design RED: emits red_bindings not matching an
acceptance, expands delta_scope beyond probe evidence, or proceeds without
a context receipt.

- [x] Write both files following `tests/scenarios/executing-ai-plan.md`
  style; keep criteria mechanically checkable (regex-friendly phrasing).

### Task 11: Grilling protocol adoption — five full-chain carriers

**Files:**
- Modify: `skills/designing-ai-architecture/references/machine-architecture-contract.md`,
  `skills/designing-ai-components/references/high-level-design-contract.md`,
  `skills/designing-ai-implementation/references/detailed-design-contract.md`,
  `skills/designing-ai-tests/references/test-spec-contract.md`, their four
  SKILL.md workflows (insert the grilling stage before authoring),
  `skills/writing-ai-requirements/SKILL.md`
- Create: `skills/writing-ai-requirements/references/requirements-interaction-protocol.md`
- Modify: `tests/contracts/increment-skills-protocol.test.mjs` (seven
  byte-identical carriers), `tests/contracts/authoring-skills.test.mjs`
  (required-phrase updates if section names are asserted)

**Interfaces — Consumes:** Task 7 canonical protocol text. **Produces:**
seven carriers with byte-identical protocol sections; each carrier SKILL.md
gains one short grilling step ("run frontier rounds per the Interaction
Protocol; settled decisions enter the Machine `decisions` array") within
the 700-word budget.

- [x] RED: extend the protocol test to the seven paths; observe failures.
- [x] GREEN: append the section to the four existing contracts, create the
  requirements protocol reference, update the five SKILL.md files.
- [x] `node --test tests/contracts/increment-skills-protocol.test.mjs tests/contracts/authoring-skills.test.mjs` — pass.

### Task 12: `decisions` key in the five full-chain Machine contracts

**Files:**
- Modify: `lib/requirements.mjs` (schema_version `3.7` -> `3.8`, root keys
  += `decisions`, decision-node validation shared with Task 4 — extract or
  mirror the closed shape exactly), `schemas/requirements.schema.json`,
  `lib/artifact-catalog.mjs` (decisions key for architecture,
  high-level-design, detailed-design, test-spec registry entries),
  `skills/writing-ai-requirements/SKILL.md` (version text), the four
  design/test reference contracts (Closed Shapes sections += decisions)
- Modify tests: `tests/unit/requirements.test.mjs`,
  `tests/unit/requirements-schema-equivalence.test.mjs`,
  `tests/unit/frozen-requirements-runtime.test.mjs` and current (non-gated)
  contract tests asserting `"3.7"`, `tests/contracts/designing-ai-*-semantics.test.mjs`
- Create: `scripts/create-v49-successor-seal.mjs`,
  `tests/contracts/ai-sdlc-v49-successor-seal.test.mjs`; modify
  `scripts/test-suite-policy.mjs` (retire the v48 seal test via
  `ARCHIVED_TEST_GATES` with reason "superseded by v49 surface seal")

**Interfaces — Consumes:** decision shape from Task 4; seal
generator/verifier pattern from the v48 pair (independent re-derivation,
no shared module). **Produces:** REQ `3.8` accepting an optional-empty but
present closed `decisions` array; four catalog types accepting the same;
v49 seal with `predecessor` = v48 seal `{path, sha256, byte_length}`.

- [x] RED: version-bump tests (3.7 rejected fail-closed, 3.8 with
  decisions accepted, unknown decision keys rejected), catalog decisions
  tests, updated semantics contracts; observe failures.
- [x] GREEN: implement runtime + schema + contract-doc updates.
- [x] Regenerate the v49 seal after all other tasks are green:
  `node scripts/create-v49-successor-seal.mjs > test-results/skills/ai-sdlc-v49-successor-seal.json`;
  retire the v48 seal test through the policy gate with the exact current
  test-name list.
- [x] `npm test` from the project root — full suite pass is the task's and
  the plan's exit criterion.

### Task 13: Evidence and closeout

**Files:**
- Modify: `docs/superpowers/plans/2026-08-11-increment-track-and-grilling-protocol.md`
  (check boxes), memory of record only — no other files.

- [x] Re-run `npm test` from a clean shell; capture the summary counts.
- [x] Verify `npm run validate:fixture` still passes.
- [x] Report: suite counts, files created/modified per task, any deviations
  from this plan with reasons.
