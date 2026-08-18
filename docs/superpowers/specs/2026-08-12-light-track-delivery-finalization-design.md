# Light-Track Delivery Finalization Design (T5c)

> Code citations below are verified against live source as of 2026-08-12
> (post-v49 surface).

## Goal

Close the light track's last mile: a brownfield increment that has executed
its Tasks can register Delivery Reports and Delivery Evidence and pass
`finalize-delivery` to a `complete/DELIVERED` route, with the same atomic,
replay-verified semantics the full chain has. After this change the light
track is `Profile -> INT -> DSN -> Plan -> Task -> Report -> Evidence ->
DELIVERED` end to end; nothing in the full chain's delivery behavior
changes.

## Settled decisions

1. `finalize-delivery` marks the current approved Increment Designs
   `verified` on the light track — the DSN is the RED-binding carrier and
   the structural analog of the Test Spec, which is exactly what the full
   chain marks. Increment Intents stay `approved`, as Requirements do
   (recommended-accepted, by symmetry; coverage over INT acceptance IDs is
   already the light-track domain since the v49 release).
2. Evidence replays Task verification and completion-evidence commands
   only — identical to the full chain. DSN `red_bindings` are NOT replayed
   at finalization: their observational role ends at `task start` (a RED
   command that still fails after implementation would contradict the
   delivered state; the GREEN proof lives in the Task's verification
   commands) (recommended-accepted).
3. One `delivery-evidence` artifact type serves both tracks — the parser
   and command layers are already track-threaded ('.'-by-identity landed in
   the v49 release); no new artifact type, no new Machine shape
   (recommended-accepted).
4. The v49 successor seal is superseded by a v50 seal at the end of this
   release, same generator/verifier-independence convention
   (mechanical consequence).
5. The public finalization result keeps its `verified_test_ids` key on
   both tracks — on the light track it carries the verified Increment
   Design IDs. Renaming or forking the key would break the frozen public
   output shape for no enforcement gain; the reference contracts document
   that the field carries the track's verified authority IDs (drafted for
   review).

## Blocking sites this release removes

All sit inside `finalizeDelivery` in `lib/delivery-transaction.mjs` and
were identified, with rulings, during the v49 release (line numbers
verified live):

- `lib/delivery-transaction.mjs:299-302`: the finalization precondition
  demands current `test-spec` nodes (nonempty, every status
  `ready`/`verified`). On the light track the demanded set becomes the
  current `increment-design` nodes (statuses `approved`/`verified`),
  resolved through the same shared track authority
  (`resolveArtifactTrack` / `TRACK_TYPE_POLICY`) the validate/coverage
  rules already use — one predicate, no new track logic.
- `lib/delivery-transaction.mjs:303-310`: Evidence `depends_on` must equal
  `[...reportIds, ...verification-authority IDs, ...taskIds]`; the middle
  segment is the track's demanded set above (Test Specs on the full
  chain, Increment Designs on the light track), same ordering rule.
- `lib/delivery-transaction.mjs:394-396`: the `verified`-marking loop —
  track-parameterized target type, identical atomicity: every check
  passes or the Manifest is untouched.

Confirmed needing NO change: the coverage gates at `:312-317` and
`:400-404` already read the track-aware `coverage()` domains shipped in
v49 (their `requirements`/`with_tests` keys carry INT-acceptance domains
on the light track), and the Evidence parser at `:233-243` is already
track-threaded (`track: resolveArtifactTrack(...)`).

## Scope

In scope:

- Track-aware finalization preconditions and verified-marking in
  `lib/delivery-transaction.mjs`, driven by the existing shared track
  policy (no second track predicate — the v49 review's standing
  constraint).
- Evidence `depends_on`/coverage equality against the light-track domains
  (INT acceptances covered by verified DSNs and completed Tasks), reusing
  the `coverage()` shape shipped in v49.
- Router delivery-phase rows for the light track only where a diagnostic
  or reason code is type-bound to `test-spec`; the `WORKFLOW_ROUTE_MATRIX`
  rows themselves are track-agnostic and stay untouched.
- Minimal wording updates in `reviewing-ai-delivery` and
  `validating-ai-delivery` SKILL.md/reference contracts where they name
  Test Specs as the verified target ("marks current Test Specs verified"
  becomes track-conditional), inside the 700-word caps, Interaction
  Protocol sections untouched (neither skill is a carrier).
- Release-critical E2E: extend the light-track CLI test through
  `task complete` -> Delivery Report (accepted) -> Delivery Evidence ->
  `finalize-delivery` -> `validate` PASS -> coverage with nonzero
  `verified` -> route `complete/DELIVERED`. Superseded full-chain history
  present in the fixture (the brownfield population), exercising the
  v49-hardened superseded-skip rules at finalization.
- Failure tests: forged Evidence output, post-registration source drift,
  and a light-track finalize attempted while a full-chain Test Spec is
  active (mixed evidence) — all must abort with the Manifest byte-identical.
- v50 successor seal over the changed surface, predecessor = v49 seal.

Out of scope (unchanged rulings from v49):

- Pressure-campaign evidence for the increment skills and the four edited
  designing-ai-* skills (gated follow-up; blind live-agent work).
- Label-policy v38 / generator unbinding (first follow-up of the next
  maintenance cycle; the generator hazard stands).
- Any change to full-chain delivery semantics, Report shapes, or the
  review skill's per-Task report discipline.

## Reliability model

Same as the house: the finalization transaction re-authorizes executable
identity, re-verifies current source hashes against the reviewed
snapshots, independently re-runs every bound command without a shell,
compares observations byte-for-byte, and commits atomically only if the
resulting route is `complete/DELIVERED`. The only new degrees of freedom
this release introduces are the track-parameterized demanded-artifact type
and verified-marking target; both flow from the one shared track
authority, so a mixed or ambiguous graph fails closed exactly as validate
and coverage already do.

## Failure and recovery

No new mutation surfaces: all state changes remain inside the existing
`finalize-delivery` transaction. A failed precondition, replay mismatch,
drifted source, or unknown track leaves prior Manifest bytes unchanged and
the workflow in `VERIFYING`. Rerouting after every public state change
remains mandatory; only a fresh `complete/DELIVERED` route constitutes
delivery.
