# Portable Receipt Recording Design (v51 Task 2)

## Goal

Restore the executable-identity coverage lost to the v50 host-drift gate,
permanently and portably: equivalent assertions live in the suite again,
recorded evidence stays immutable, and no future mount-id change can
retire coverage a second time.

## The structural fact this design accepts

The 39 gated assertions compare immutable recorded receipts (pinning
`lexical_device: 16777229`) against the live host. Historical test files
are unmodifiable and the receipts are byte-bound into the v47 evidence
chains, so those 39 assertions can never pass again on this host. "Un-gate
the 39" is not an achievable state; "supersede them with portable
equivalents" is. The v50 gate reason is then upgraded from host-drift
retirement to a truthful supersession — the semantics the gate ledger was
built for.

## Settled decisions (drafted for review)

1. **Portable identity field set.** A portable receipt asserts only
   host-stable facts: `lexical_path`, `lexical_type`, `lexical_mode`,
   `lexical_byte_length`, `readlink_target`, `realpath_target`,
   `target_sha256`, `target_byte_length`. Volume-bound fields
   (`lexical_device`, `lexical_inode`) are RECORDED as context but never
   asserted. Rationale: device ids proved reshuffle-prone; inodes do not
   survive volume restores; content and shape identity carry the entire
   security meaning of the original assertions.
2. **New evidence is added, never rewritten.** Portable re-observations are
   recorded to `test-results/skills/receipts-portable/` with a
   `recorded_at` timestamp and a `supersedes` pointer naming the original
   receipt path + sha256. Original receipts stay byte-identical; the v47
   chains that bind them remain intact.
3. **Coverage returns as a new live contract test** (e.g.
   `tests/contracts/portable-executable-identity.test.mjs`): for each
   distinct executable the 39 assertions covered, one portable assertion
   comparing the portable receipt's asserted fields against the live host,
   plus one assertion that the portable receipt's `supersedes` hash matches
   the immutable original on disk (chaining new evidence to old).
4. **The v47 gate stays; its reason is amended once** to record the
   supersession: the 39 names remain retired, now because portable
   successors assert the same durable facts live in
   `tests/contracts/portable-executable-identity.test.mjs`. Measured-facts
   discipline holds; the drift history stays in the reason as recorded
   background.
5. **The v50 tripwire is retired by two mechanisms, not one** (its
   purpose — prompting un-gating on host recovery — is mooted: recovery
   no longer changes what should be gated). The load-bearing half is gate
   retirement: `scripts/test-suite-policy.mjs`'s `ARCHIVED_TEST_GATES`
   entry for `tests/contracts/ai-sdlc-v50-successor-seal.test.mjs`
   supersedes the tripwire's test name in that entry's
   `superseded_test_names`, because the v50 verifier file stays on disk
   and the runner keeps invoking it — a successor verifier omitting a
   test does not by itself retire it. The v51 seal verifier separately
   omits a corresponding test, with the reason stated in a comment at its
   call site. (Reconciled 2026-08-18: the v51 Task 5 review proved the
   original single-mechanism wording above incomplete.)
6. **Generator unbinding (Task 4) reuses this mechanism**: the five
   prestart audits that byte-bind `generate-requirements-label-policy.mjs`
   get portable successor records the same way, releasing the generator
   for the 3.8 rewrite without touching any recorded byte.

## Scope

In: the portable receipt recorder (a small script under `scripts/`,
deterministic output ordering, no Date.now in sealed paths — timestamps
come from an explicit argument), the portable receipts for every
executable the 39 assertions covered, the new contract test, the one
gate-reason amendment, tripwire retirement.

Out: pressure campaigns; any edit to historical `writing-ai-requirements-v*`
files or existing `test-results/` bytes; label-policy v38 itself (Task 4,
which only reuses the mechanism).

## Failure and recovery

The new contract test fails closed if a portable receipt is missing, its
`supersedes` hash mismatches the original, or any asserted field diverges
from the live host. A future host change that alters content identity
(target sha256) fails loudly — as it should; a future volume reshuffle
changes nothing.
