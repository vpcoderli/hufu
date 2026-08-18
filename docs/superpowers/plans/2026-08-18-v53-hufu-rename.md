# v53 Hufu Rename Implementation Plan

> **For agentic workers:** execute with superpowers:subagent-driven-development.
> Decision provenance: the human chose the rename (user-decided,
> 2026-08-18) after a naming review; brand-only — public identifiers
> (`artifact-graph` CLI, `ai-sdlc-v*` seal filenames, artifact ID prefixes)
> are deliberately unchanged.

**Goal:** Rename the project brand from AxiomForge to **Hufu (虎符)** — the
tiger tally: a split token whose two halves must match exactly before
authority may execute, the project's own verification model — and seal the
surface as v53, folding in the v52 plan-tick drift.

**Architecture:** Brand strings only, in lockstep with the contract mirror
that pins them. No runtime, skill-contract, or evidence semantics change.

## Global Constraints

- Not a git repository; no commit steps.
- Recorded evidence under `test-results/` is immutable; the only authorized
  write this window is the new v53 seal JSON.
- Brand-only rename: `package.json` `bin` stays `artifact-graph`; seal
  filenames keep the `ai-sdlc-` prefix; no lib/, skills/, schemas/,
  policies/ file changes.
- The v52 seal test goes red as drifts land — expected mid-flight; the
  window ends with it gated and a green v53 seal test.

---

### Task 1: Rename batch + v52 plan tick

**Files (the complete measured blast radius — 9 + 1 drift):**
- Modify: `package.json` (`name`: `axiomforge-ai-sdlc` → `hufu`),
  `package-lock.json` (both name fields, via `npm install --package-lock-only`
  or manual sync)
- Modify: `.claude-plugin/plugin.json`, `.codex-plugin/plugin.json`,
  `gemini-extension.json` (`name`: `axiomforge` → `hufu`; author/displayName/
  developerName: `AxiomForge contributors` → `Hufu contributors`,
  `AxiomForge` → `Hufu`; codex `defaultPrompt`: `Use AxiomForge…` →
  `Use Hufu…`)
- Modify: `tests/contracts/cross-runtime-adapters.test.mjs` — the contract
  mirror pinning every field above, updated in LOCKSTEP (RED first: update
  the mirror, observe it fail against the old manifests, then update the
  manifests, observe green)
- Modify: `README.md` (title `# Hufu (虎符)`; new tagline carrying the
  tiger-tally story — "the split tally: authority executes only when both
  halves match" — mapped in one sentence to the seal/verifier model; every
  `axiomforge` path/URL/namespace token → `hufu`; the AxiomForge name may
  remain once as "formerly AxiomForge" for continuity)
- Modify: `PROJECT.md` (identity: Project **Hufu（虎符）**, package `hufu`,
  plugin `hufu`; a dated rename record with the rationale and the
  brand-vs-identifier boundary)
- Modify: `tests/unit/bounded-command.test.mjs` (tmpdir prefix
  `axiomforge-bounded-` → `hufu-bounded-`, cosmetic consistency)
- Modify: `docs/superpowers/plans/2026-08-18-v52-reseal.md` (tick all
  checkboxes — drift #1, following-window precedent)

- [ ] RED: update the contract mirror first; run
  `node --test tests/contracts/cross-runtime-adapters.test.mjs` — observe
  the manifest-field failures.
- [ ] GREEN: apply the manifest + package + docs edits; the same test passes.
- [ ] `node --test tests/unit/bounded-command.test.mjs` — green.
- [ ] Repo-wide grep: zero case-insensitive `axiomforge` outside
  `docs/superpowers/` history, `.superpowers/` ledgers, and the single
  allowed "formerly AxiomForge" continuity mention.
- [ ] Tick the v52 plan; zero `- [ ]` remain.
- [ ] Record the mid-flight v52-seal drift list (expect: README, PROJECT,
  three manifests, package.json, package-lock if sealed, the two test
  files, the v52 plan — verify against the seal's actual record set and
  report the exact list as the Task 2 handoff).

### Task 2: v53 seal and closeout

- [ ] Retire the v52 seal test's failing names via `ARCHIVED_TEST_GATES`
  ("superseded by v53 surface seal"; per-name reasoning, survivors live).
- [ ] Clean-shell `caffeinate -i npm test` — 0 fail pre-seal (flake policy
  unchanged: retry once on the known executable-authority name only).
- [ ] v53 generator/verifier per the v52 pattern (predecessor = v52 seal
  from disk; real measured counts fail-closed; hand-add this plan + the
  v53 generator; plan-only docs deviation recorded like v52; compute the
  serial∩gated overlap from `SERIAL_CURRENT_TEST_PATHS` instead of the
  `gates - 1` literal — the v52 review's forward-copy warning).
- [ ] Generate seal; v53 seal test green; final clean-shell `npm test` +
  `npm run validate:fixture` — exact counts.
