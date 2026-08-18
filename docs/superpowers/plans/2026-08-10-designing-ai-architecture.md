# Designing AI Architecture Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a cross-runtime `designing-ai-architecture` skill that emits evidence-linked, approval-gated Architecture artifacts for downstream AI coding.

**Architecture:** Keep the runtime-neutral workflow in one concise `SKILL.md` and put exact nested record shapes in one progressively loaded reference. Leave invocation translation to later Codex, Claude, and Gemini adapters; treat current `artifact-graph validate` only as graph/lifecycle validation.

**Tech Stack:** Markdown skill contract, YAML frontmatter, Node.js built-in test runner, CommonMark contract parser, Codex `quick_validate.py`.

**Version control:** This workspace is not a Git worktree. Do not initialize Git or fabricate commit evidence; use passing test output as the task checkpoint.

---

### Task 1: Add the Architecture core skill

**Files:**
- Create: `skills/designing-ai-architecture/SKILL.md`
- Verify: `tests/contracts/authoring-skills.test.mjs`
- Verify: `tests/contracts/authoring-skill-contract.test.mjs`

- [ ] **Step 1: Confirm the focused RED**

Run:

```sh
/usr/local/bin/node --test --test-reporter=tap --test-name-pattern='designing-ai-architecture' tests/contracts/authoring-skills.test.mjs
```

Expected: one failing test with `ENOENT` for `skills/designing-ai-architecture/SKILL.md`.

- [ ] **Step 2: Create the minimal cross-runtime skill**

Create a `SKILL.md` with exactly `name` and `description` frontmatter. Make the description start with `Use when`. Keep the complete file at or below 700 words. Include these executable sections:

1. A core rule that forbids invention and coding.
2. A machine-readable Skill Contract naming inputs, output, validators, failure behavior, and next state.
3. An `Architecture Contract` section that visibly defines `data ownership` and a `Decision Brief`.
4. A closed Machine Architecture field list with stable IDs, evidence references, requirement coverage, failure/security/quality boundaries, and blocking unknowns.
5. A register/validate/route/approve lifecycle that stops before component design and code.

- [ ] **Step 3: Run the focused GREEN**

Run:

```sh
/usr/local/bin/node --test --test-reporter=tap --test-name-pattern='designing-ai-architecture' tests/contracts/authoring-skills.test.mjs
```

Expected: one test, one pass, zero failures.

- [ ] **Step 4: Validate skill packaging**

Run:

```sh
python3 /Users/sakya/.codex/skills/.system/skill-creator/scripts/quick_validate.py skills/designing-ai-architecture
```

Expected: validation succeeds with no frontmatter or naming error.

- [ ] **Step 5: Run contract regression tests**

Run:

```sh
/usr/local/bin/node --test --test-reporter=tap tests/contracts/authoring-skill-contract.test.mjs
/usr/local/bin/node --test --test-reporter=tap tests/contracts/authoring-skills.test.mjs
```

Expected: the contract parser suite passes; the full authoring suite reports only the four still-missing downstream skills as failures.

- [ ] **Step 6: Self-review the artifact**

Run:

```sh
rg -n 'TBD|TODO|implement later|fill in' skills/designing-ai-architecture/SKILL.md
wc -w skills/designing-ai-architecture/SKILL.md
```

Expected: `rg` finds no placeholders and the word count is at most 700.

### Task 2: Close quality-review bypasses

**Files:**
- Modify: `skills/designing-ai-architecture/SKILL.md`
- Create: `skills/designing-ai-architecture/references/machine-architecture-contract.md`
- Create: `tests/contracts/designing-ai-architecture-semantics.test.mjs`

- [ ] **Step 1: Write and run a focused semantic RED**

Add tests that require: router-only discovery; exact `depends_on`/`satisfies` rules; `blocked` status for nonempty blockers; authoring never invokes approval; an independent approval bound to actor, reason, artifact ID, and content hash; a direct reference from `SKILL.md`; closed nested record definitions; stable ID patterns; resolvable `source_refs` and `requirement_refs`; and set equality between active approved Requirements, frontmatter relations, and `requirement_coverage`.

Run:

```sh
/usr/local/bin/node --test --test-reporter=tap tests/contracts/designing-ai-architecture-semantics.test.mjs
```

Expected: failure against the first implementation because the reference and fail-closed gates are absent.

- [ ] **Step 2: Implement the review correction**

Revise the core skill to enter only from the router, preserve selected IDs on repair, distinguish `blocked` from `approval-required`, make graph relations exact, stop after route, and forbid self-approval. Add the one-level reference with exact root and nested keys, types, cardinalities, ID patterns, reference resolution, ownership/write authority, interface errors/compatibility, quality stimuli/measures, failure detection/recovery, security controls, deployment/rollback, observability ownership, risks, blockers, and coverage equality. State that graph validation is not content-schema validation.

- [ ] **Step 3: Run correction GREEN and regressions**

Run:

```sh
/usr/local/bin/node --test --test-reporter=tap tests/contracts/designing-ai-architecture-semantics.test.mjs
/usr/local/bin/node --test --test-reporter=tap --test-name-pattern='designing-ai-architecture' tests/contracts/authoring-skills.test.mjs
/usr/local/bin/node --test --test-reporter=tap tests/contracts/authoring-skill-contract.test.mjs
```

Expected: every command exits zero; the architecture semantic and discovery contracts are green and the shared parser remains 31/31.
