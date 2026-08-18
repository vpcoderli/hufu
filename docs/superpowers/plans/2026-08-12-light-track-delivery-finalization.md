# Light-Track Delivery Finalization Implementation Plan (T5c)

> **For agentic workers:** use test-driven development. Execute with
> superpowers:subagent-driven-development. Steps use checkbox syntax for
> tracking. Spec:
> `docs/superpowers/specs/2026-08-12-light-track-delivery-finalization-design.md`

**Goal:** A brownfield increment reaches `complete/DELIVERED` through
`finalize-delivery` with the same atomic replay-verified semantics as the
full chain; verified authority on the light track is the Increment Design.

**Architecture:** Three sites inside the existing `finalizeDelivery`
transaction become track-parameterized through the already-shared track
authority (`resolveArtifactTrack` / `TRACK_TYPE_POLICY`); no new mutation
surfaces, no new artifact types, no new track predicate. The release ends
with a v50 successor seal superseding v49.

**Tech Stack:** Node >= 20, node:test, ajv 8.20.0, commonmark 0.31.2. No
new dependencies.

## Global Constraints

- NOT a git repository: no commit steps; a task is done when its focused
  `node --test` invocation passes from the project root.
- Never modify `test-results/` except the new v50 seal JSON; never edit
  historical `writing-ai-requirements-v*` files; retirement only via
  `scripts/test-suite-policy.mjs` mechanisms.
- NEVER run `node scripts/generate-requirements-label-policy.mjs` — it
  rewrites `schemas/requirements.schema.json` back to 3.7 and un-ships the
  v49 release (byte-bound generator, no in-repo guard possible).
- One shared track authority only: any new track branching must read
  `resolveArtifactTrack` / `TRACK_TYPE_POLICY`-derived values; a second
  "is light track" definition is a review-rejectable defect.
- `## Interaction Protocol` sections are byte-pinned — never touch them.
  SKILL.md files stay <= 700 words (contract-enforced).
- Machine JSON: closed root keys; error messages never echo keys or values.
- Full-suite exit criterion: `npm test` clean shell 0 fail INCLUDING the
  new v50 seal test, with the v49 seal test retired via
  `ARCHIVED_TEST_GATES` (superseded by v50 surface seal) in Task 5.

---

### Task 1: Track-parameterized finalization transaction

**Files:**
- Modify: `lib/delivery-transaction.mjs` (three sites: :299-302 demand,
  :303-310 depends_on composition, :394-396 verified marking; plus the
  `verified_test_ids` result at :417 stays keyed as-is)
- Modify: `lib/graph.mjs` ONLY if `TRACK_TYPE_POLICY` needs a
  `finalize_verifies` (or reuse of `coverage_tests`) column — prefer
  reusing `coverage_tests` (it already names test-spec vs
  increment-design per track; do not add a column that duplicates it)
- Test: `tests/integration/plan-materialization.test.mjs` (or a focused
  new `tests/integration/light-track-finalize.test.mjs` if the existing
  file's helpers don't reach finalize — implementer's call, report it)

**Interfaces — Consumes:** `resolveArtifactTrack(nodes)` from
`lib/authoring-phase-policy.mjs`; `TRACK_TYPE_POLICY[track].coverage_tests`
from `lib/graph.mjs` (values: `'test-spec'` | `'increment-design'`).
**Produces:** finalizeDelivery accepts a light-track manifest whose
verification-authority set is the current `increment-design` nodes with
statuses in `['approved', 'verified']` (full chain unchanged:
`['ready', 'verified']` test-specs); Evidence `depends_on` =
`[...reportIds, ...authorityIds, ...taskIds]` with authorityIds being the
track's demanded set in ID order; the verified-marking loop targets that
same set; result `verified_test_ids` carries those IDs on both tracks.

- [x] Read the three sites and the track threading already present at
  `lib/delivery-transaction.mjs:233-243`; read how
  `TRACK_TYPE_POLICY` rows are consumed in `lib/graph.mjs`.
- [x] RED: an integration test driving a full light-track project
  (reuse the cli.test E2E fixture pattern: existing-mode Profile ->
  INT approved -> DSN approved -> Plan -> materialize -> task start ->
  implement -> report accepted -> task complete -> Evidence registered)
  to `finalize-delivery`, asserting today's failure message
  `Delivery finalization requires current ready Test Specifications`;
  plus status-matrix RED cases (light track with a DSN still
  `approval-required` -> reject; with zero DSNs -> reject).
- [x] GREEN: parameterize the three sites via the track policy; the
  demand-status pair is `['approved', 'verified']` for
  increment-design, `['ready', 'verified']` for test-spec.
- [x] Extend the test: post-finalize assertions — DSN statuses
  `verified`, Evidence `delivered`, workflow `DELIVERED`, result
  `verified_test_ids` deepEqual the DSN IDs, `coverage()` verified
  domain complete, route `complete/DELIVERED`.
- [x] Run the focused file + guards:
  `node --test tests/integration/plan-materialization.test.mjs tests/integration/cli.test.mjs tests/unit/graph.test.mjs tests/unit/delivery-artifacts.test.mjs` — pass.

### Task 2: Delivery-path type-bound diagnostics sweep

**Files:**
- Modify: `lib/router.mjs` and/or `lib/graph.mjs` — ONLY the delivery-path
  diagnostics/reason paths still hard-bound to `test-spec`
- Test: `tests/unit/router.test.mjs`, `tests/unit/graph.test.mjs`

**Interfaces — Consumes:** same track policy as Task 1. **Produces:** on a
light-track manifest, the routes/diagnostics between `task complete` and
`finalize-delivery` (REVIEW_REQUIRED -> REVIEW_ACCEPTED ->
VALIDATION_REQUIRED -> VERIFYING -> DELIVERED progression) never demand or
name `test-spec`; full-chain outputs byte-identical.

- [x] Sweep: `grep -n "test-spec" lib/router.mjs lib/graph.mjs` and
  classify every hit as (a) already track-parameterized, (b) authoring-path
  (out of scope), or (c) delivery-path type-bound — list the classification
  in the report; fix only (c).
- [x] RED: router/graph unit tests for each (c) site on a light-track
  manifest literal (expect wrong demand today); observe failures. If the
  sweep finds ZERO (c) sites, write the light-track delivery-progression
  unit test anyway (REVIEWING -> VERIFYING routes with DSN-based graphs),
  confirm it passes, and report the task as sweep-clean.
- [x] GREEN: parameterize (c) sites via the shared policy.
- [x] `node --test tests/unit/router.test.mjs tests/unit/graph.test.mjs` — pass.

### Task 3: Delivery skills wording — track-conditional verified target

**Files:**
- Modify: `skills/reviewing-ai-delivery/SKILL.md`,
  `skills/validating-ai-delivery/SKILL.md`,
  `skills/reviewing-ai-delivery/references/delivery-review-contract.md`,
  `skills/validating-ai-delivery/references/delivery-validation-contract.md`

**Interfaces — Produces:** every sentence naming Test Specs as the
verified/finalization target becomes track-conditional ("current Test
Specifications (full chain) or current approved Increment Designs (light
track)" — adapt to house voice, keep it to one clause per site); neither
skill gains an Interaction Protocol section (not carriers); word caps hold.

- [x] Inventory: grep both SKILL.md + both references for
  `Test Spec`/`test-spec`/`verified`; list the sites needing the clause.
- [x] Edit minimally; verify `wc -w` <= 700 per SKILL.md and required
  phrases still present.
- [x] `node --test tests/contracts/authoring-skills.test.mjs tests/contracts/execution-delivery-skills.test.mjs tests/contracts/increment-skills-protocol.test.mjs` — pass
  (protocol test proves no protocol section was touched or added).

### Task 4: Failure battery and brownfield-history E2E

**Files:**
- Modify: the Task-1 test file (extend) and/or
  `tests/integration/cli.test.mjs`
- Test: same files

**Interfaces — Consumes:** Task 1's green finalize path. **Produces:** the
release-critical proofs: (1) brownfield fixture — light-track finalize
succeeds with superseded full-chain history present (superseded REQ + TEST
+ TASK trio in the manifest, exercising the v49 superseded-skip rules at
finalization); (2) forged Evidence output (tampered stdout hash) aborts
with Manifest byte-identical; (3) source drift between Evidence
registration and finalize aborts with Manifest byte-identical; (4) mixed
evidence — light-track finalize attempted while an ACTIVE full-chain
test-spec exists — fails closed (full-chain rules demanded, light
finalize refused); (5) unknown/ambiguous track at the parser fails closed
(already covered in v49 unit tests — assert once through the transaction).

- [x] RED-first for each of the five cases (the brownfield case may pass
  immediately if Task 1 was thorough — verify and report rather than
  forcing a failure); byte-identical Manifest assertions via pre/post
  file reads, following the house pattern in cli.test.mjs tamper tests.
- [x] `node --test <task-1 file> tests/integration/cli.test.mjs` — pass.

### Task 5: v50 seal and closeout

**Files:**
- Create: `scripts/create-v50-successor-seal.mjs`,
  `tests/contracts/ai-sdlc-v50-successor-seal.test.mjs`
- Modify: `scripts/test-suite-policy.mjs` (retire the v49 seal test via
  `ARCHIVED_TEST_GATES`, reason "superseded by v50 surface seal"),
  `test-results/skills/ai-sdlc-v50-successor-seal.json` (generated)

**Interfaces — Consumes:** v49 seal pair as the pattern (generator and
verifier re-derive the surface INDEPENDENTLY — copy the convention, not a
shared module); predecessor block = v49 seal `{path, sha256, byte_length}`
computed from disk. **Produces:** sealed current surface including every
file Tasks 1-4 changed; suite green including the v50 test.

- [x] Write generator + verifier following the v49 pair byte-for-byte in
  structure (surface roots, recordFor, self-exclusion, verification block
  from real measured counts).
- [x] Retire the v49 seal test through the policy gate with its exact
  current test-name list.
- [x] Generate: `node scripts/create-v50-successor-seal.mjs > test-results/skills/ai-sdlc-v50-successor-seal.json`.
- [x] `node --test tests/contracts/ai-sdlc-v50-successor-seal.test.mjs` — pass.
- [x] Full `npm test` from a clean shell — 0 fail; `npm run validate:fixture` — PASS.
- [x] Report final counts and any deviations from this plan.
