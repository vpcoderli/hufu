# v51 Evidence Portability and Closeout Implementation Plan

> **For agentic workers:** use test-driven development. Execute with
> superpowers:subagent-driven-development. Steps use checkbox syntax.
> Backlog source: the seven-item follow-up list in the v50 closeout
> (project memory + `.superpowers/sdd/2026-08-12-light-track-delivery-finalization/progress.md`).

**Goal:** Clear the v50 follow-up backlog: mechanical closeout items, the
v47 portable receipt re-recording (un-gating the 39 host-identity-bound
assertions), the light-track review vocabulary, and the label-policy
generator unbinding — sealed as v51.

**Architecture:** No new runtime semantics. Evidence-portability work
follows the v41 portable-transcript precedent: new portable receipts are
recorded ALONGSIDE the immutable originals, never rewriting them; the v47
gate is released only when the re-recorded evidence proves the same facts
without host-volatile identity fields.

## Global Constraints

- Not a git repository; no commit steps. Task done = focused `node --test`
  green from project root.
- Recorded evidence under `test-results/` is immutable: new evidence files
  may be ADDED; existing bytes are never rewritten. Test retirement and
  un-retirement only via `scripts/test-suite-policy.mjs`.
- The v50 seal test will fail once any sealed-surface file changes —
  expected mid-flight; v51 ends with the v50 seal test retired via the
  gate mechanism and a v51 seal generated (predecessor = v50).
- House style: closed shapes, fail-closed, SKILL.md <= 700 words, Machine
  JSON closed keys, error messages never echo keys/values.
- HAZARD (standing): never run `node scripts/generate-requirements-label-policy.mjs`
  before Task 4 unbinds it — it rewrites schema_version back to "3.7".

---

### Task 1: Mechanical closeout batch (backlog A1+A2+A3)

**Files:**
- Modify: `docs/superpowers/plans/2026-08-12-light-track-delivery-finalization.md`
  (tick all checkboxes — first surface edit of the v51 window, per the
  v49/v50 precedent that a release plan is ticked in the following window)
- Modify: `scripts/test-suite-policy.mjs` (v47-aggregate gate reason: the
  phrase "since a mount-id reshuffle" names a mechanism; replace with the
  measured fact "since the device id changed"; NOTHING else in the entry)
- Modify: `skills/validating-ai-delivery/references/delivery-validation-contract.md`
  (document that the public finalization result's `verified_test_ids` key
  carries the track's verified authority IDs on both tracks — one or two
  sentences in the finalization-result context; spec decision 5's
  undelivered documentation half)

- [x] Tick every `- [ ]` in the T5c plan.
- [x] Apply the one-phrase reason edit; run
  `node --test tests/contracts/using-ai-sdlc-routing.test.mjs` plus a
  direct gated-file mechanics check (import probe of
  `activeHistoricalTestPattern` for the v47 entry) — green.
- [x] Add the `verified_test_ids` sentence(s); verify word/format contracts:
  `node --test tests/contracts/authoring-skills.test.mjs tests/contracts/execution-delivery-skills.test.mjs tests/contracts/increment-skills-protocol.test.mjs` — green.
- [x] Confirm expected mid-flight state: `node --test tests/contracts/ai-sdlc-v50-successor-seal.test.mjs`
  now FAILS on exactly the three edited surface files (plus nothing else)
  — record the failing record list in the report as the Task 5 handoff.

### Task 2: Portable receipt re-recording — spec gate then implementation

**Blocked on:** a small design spec (drafted by the controller, reviewed by
the human) settling: portable identity field set (drop `lexical_device`;
keep inode? realpath? content hashes), where new receipts live, how the
v47 evidence chain references them without rewriting sealed aggregates,
and the un-gating procedure for the 39 names.

- [x] Spec drafted to `docs/superpowers/specs/2026-08-13-portable-receipt-recording-design.md`
  and approved by the human.
- [x] Implementation per the approved spec (own task brief at dispatch).
- [x] The 39 names un-gated in `scripts/test-suite-policy.mjs`; the
  re-recorded evidence proves the same facts; full suite green with the
  39 assertions LIVE again (or their portable successors live and the
  originals retired with a truthful reason — per the spec's decision).

### Task 3: Light-track review vocabulary (backlog C7)

**Files:**
- Modify: `skills/reviewing-ai-delivery/SKILL.md` (+ its reference only if
  needed): the diff-binding list gains the light-track analogs (INT
  acceptances, DSN `red_bindings`/`delta_scope`) as a track-conditional
  clause; <= 700 words; Interaction Protocol untouched (not a carrier).

- [x] Inventory the full-chain-only vocabulary sites; minimal edit; contract
  tests green.

### Task 4: Label-policy generator unbinding + v38 (backlog B6)

**Blocked on:** Task 2's precedent (the unbinding mechanism will likely
mirror the portable-evidence approach for the five binding audits).

- [x] Release `scripts/generate-requirements-label-policy.mjs` from the five
  prestart-audit byte bindings via a documented supersession record (no
  recorded hash rewritten).
- [x] Update the generator to write `schema_version "3.8"`; mint
  `policies/requirements-label-policy-v38.json` the house way (`--check`
  exit 0); bind 3.8 validation to v38; v37 file stays byte-identical.
- [x] Retire the v33 staleness gate reason's obsolete clause; full suite green.

### Task 5: v51 seal and closeout

- [x] Retire the v50 seal test via `ARCHIVED_TEST_GATES` ("superseded by
  v51 surface seal"); write the v51 generator/verifier pair (independent
  re-derivation, self-exclusion, predecessor = v50 seal from disk); real
  measured counts only, placeholders fail closed.
- [x] Full `npm test` clean-shell green; `npm run validate:fixture` PASS;
  generate seal; seal test green; final clean-shell run.
- [x] Report final counts and deviations.

### External (not schedulable by this orchestration)

Pressure-evidence campaigns (backlog B5): 2 increment skills + 6 gated
captures need blind live-agent runs through the evidence pipeline —
requires the human to arrange independent blind sessions. The scenario
scripts and gate reasons are ready; record outcomes via the existing
evidence pipeline when run.
