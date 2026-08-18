# writing-ai-requirements v30 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. One implementer performs production work and evaluator preparation; only the final behavior evaluator is delegated.

**Goal:** Add an authoritative, safe concept catalog to Machine Requirements schema 3.3 and require runtime graph-semantic resolution for every concept reference.

**Architecture:** JSON Schema closes maps, IDs, catalog definitions, labels, sources, frames, and quality locally. The production runtime first mirrors structural validation and then resolves single-ID references through the catalog, enforces field roles, rejects duplicate meanings and orphan entries, and retains JavaScript descriptor hardening.

**Tech Stack:** Node.js ESM, Node test runner, Ajv Draft 2020-12, JSON Schema, O_NOFOLLOW stable reads, data-URL frozen replay.

---

This workspace is not a Git repository. Exact hashes, byte lengths, mtimes,
immutable TAP, append-only corrections, frozen runtimes, and invocation records
replace commit checkpoints.

### Task 1: Correct and rebound v29 RED

**Files:**
- Create: `test-results/skills/writing-ai-requirements-v29-red-stability-correction.json`
- Create: `test-results/skills/snapshots/writing-ai-requirements-v30-v29-red-rebound.test.mjs`
- Create: `test-results/skills/snapshots/writing-ai-requirements-v30-v29-red-rebound.tap`
- Create: `test-results/skills/writing-ai-requirements-v30-v29-red-rebound.json`

- [ ] **Step 1: Write the append-only correction**

Record that
`writing-ai-requirements-v29-red-v28-adversarial.test.mjs` statically imports
mutable `lib/requirements.mjs`; preserve its bytes and result but withdraw the
claim that its current-v28 branch remains replayable after successors.

- [ ] **Step 2: Write the rebound test**

Stable-read exact v28 record, Schema, validator, verifier, matrix, and
`requirements-v28.mjs` identities. Import only verified data URLs. Recreate the
27 cases and classify six tests exactly as the original evidence: two pass,
four fail.

- [ ] **Step 3: Run and freeze rebound evidence**

Run:

```sh
node --test --test-reporter=tap test-results/skills/snapshots/writing-ai-requirements-v30-v29-red-rebound.test.mjs
```

Expected: 6 tests, 2 pass, 4 fail, with failures caused by the four documented
v28 semantic categories rather than mutable imports or identity errors.

### Task 2: Freeze a genuine v30 production RED

**Files:**
- Create: `tests/helpers/requirements-v30.mjs`
- Create: `tests/contracts/writing-ai-requirements-v30-concept-catalog.test.mjs`
- Create: `tests/contracts/writing-ai-requirements-v30-skill-examples.test.mjs`
- Create: `tests/contracts/writing-ai-requirements-v30-artifact-helper.test.mjs`
- Create: `test-results/skills/snapshots/writing-ai-requirements-v30-production-red.tap`
- Create: `test-results/skills/writing-ai-requirements-v30-red.json`

- [ ] **Step 1: Create the canonical 3.3 fixture**

Use catalog entries such as:

```js
concept_catalog: {
  'RQS-000001': {
    concept_kind: 'request',
    canonical_label: [
      { lexeme: 'cancellation', lexical_class: 'noun' },
      { lexeme: 'request', lexical_class: 'noun' },
    ],
    source_state: 'approved',
    source_refs: [{ kind: 'scenario', source_id: 'SCN-000001' }],
  },
}
```

Frames use `subject: 'RQS-000001'` and `object: 'OUT-000001'`.
Terminology, assumptions, and questions are ID-keyed maps. The single
Requirement uses a `kind: "quality"` node or `null`.

- [ ] **Step 2: Write structural and graph RED separately**

Structural tests require prefix/kind correlation, one-to-six noun/adjective
label items, forbidden lexemes, source prefix/kind correlation,
`uniqueItems`, closed identity maps, and exact local quality. Graph tests prove
a well-shaped dangling ref passes Schema but runtime rejects it, and runtime
rejects wrong field kinds, orphan entries, and duplicate labels.

- [ ] **Step 3: Write real Skill/design example RED**

Extract fenced examples from the v30 design and current Skill. Wrap fragments
in a complete canonical artifact and require both Schema and production
`assertValidRequirementsArtifactSource` acceptance. Before the Skill edit, the
current 3.2 example must fail the v30 teaching contract.

- [ ] **Step 4: Write artifact-helper RED**

Require exported `artifactSource` to call production
`assertValidRequirementsArtifactSource`, return a valid source, emit exactly
ten frontmatter keys, default to `approval-required`, and bind the sole
Requirement ID to frontmatter.

- [ ] **Step 5: Freeze RED before production**

Stable-bind the existing v29 frozen record, ten inputs, eight runtime modules,
replay verifier, current contract bytes, helper bytes, production
Skill/Schema/runtime hashes, and failing TAP. Expected failures cover catalog,
label/source safety, graph layering, examples/quality, and artifact helper.

### Task 3: Implement Schema 3.3

**Files:**
- Modify: `schemas/requirements.schema.json`
- Test: `tests/contracts/writing-ai-requirements-v30-concept-catalog.test.mjs`

- [ ] **Step 1: Add catalog and identity defs**

Add per-prefix `patternProperties` branches for ACT, ENT, STA, EVT, MET, VAL,
RUL, RQS, OUT, UNK, and RDX. Each value has exactly:

```json
["concept_kind", "canonical_label", "source_state", "source_refs"]
```

Use `const` for the branch kind. Add one-to-six closed lexical items and the
shared forbidden lexeme enum.

- [ ] **Step 2: Replace concept objects by IDs**

Make subject, object, scope, condition subject/object, temporal event, quality
target, start/end event, and population generic kind-specific concept ID
strings. Keep field meaning out of Schema cross-reference claims.

- [ ] **Step 3: Close source and identity maps**

Use source `oneOf` for OBS/APR/SCN/PRF prefix correlation and
`uniqueItems: true`. Convert terminology, assumptions, and blocking questions
to `patternProperties` maps; keep exactly one Requirement.

- [ ] **Step 4: Match quality documentation**

Require `kind: "quality"` and remove every claim property. Preserve one local
node or `null`.

- [ ] **Step 5: Verify structural GREEN**

Run the structural subset. Require canonical documents and intentional
dangling refs to pass Schema; malformed IDs, labels, source pairs, maps, and
quality must fail.

### Task 4: Implement runtime graph semantics

**Files:**
- Modify: `lib/requirements.mjs`
- Modify: `tests/unit/requirements.test.mjs`
- Modify: `tests/unit/requirements-schema-equivalence.test.mjs`

- [ ] **Step 1: Mirror structural validation**

Add exact keys, prefix maps, forbidden lexemes, source uniqueness, map
validation, quality shape, and dense ordinary-container checks.

- [ ] **Step 2: Build one graph reference index**

Traverse all 21 frame positions plus qualifiers and quality. For each use,
store path, ID, and allowed kind set. Resolve against `concept_catalog` and
emit deterministic path-ordered errors for missing and wrong-kind entries.

- [ ] **Step 3: Enforce catalog closure**

Reject unused catalog IDs and duplicate serialized canonical-label sequences.
Independently reject prefix/kind mismatch even though Schema already closes
serialized input.

- [ ] **Step 4: Split equivalence tests honestly**

Keep Schema/runtime parity only for structural JSON cases. Assert separately
that a well-shaped dangling document is structurally accepted, while
wrong-kind, orphan, and duplicate-label documents reach the explicitly
declared structural result and are rejected by runtime graph audit.

- [ ] **Step 5: Verify runtime GREEN**

Run v30 contracts and requirements units. Require zero skip/todo and no legacy
3.2 acceptance.

### Task 5: Make Skill and helpers executable

**Files:**
- Modify: `skills/writing-ai-requirements/SKILL.md`
- Modify: `tests/helpers/requirements-v30.mjs`
- Modify: `tests/contracts/writing-ai-requirements-semantic.test.mjs`
- Modify: current integration/CLI requirements fixtures

- [ ] **Step 1: Run stale-teaching RED**

Require schema 3.3, catalog authority, safe labels, ID-only refs, source
prefixes, graph-layer wording, exact quality, map identities, and
production-validated artifact helper before editing Skill.

- [ ] **Step 2: Teach the minimal cross-model protocol**

Keep the Skill at most 700 words. State that Codex/Claude/Gemini adapters only
translate invocation. Include one exact-ten frontmatter example, one catalog
entry/frame example, and one exact non-null quality example with
`kind: "quality"` and no claim.

- [ ] **Step 3: Validate examples as artifacts**

Make `artifactSource` import production
`assertValidRequirementsArtifactSource`, default to `approval-required`, and
emit all ten keys. Extract design/Skill examples and pass them through real
Schema/runtime.

- [ ] **Step 4: Migrate mutable fixtures**

Update current requirements tests and CLI fixtures to v30. Preserve every
v25-v29 snapshot, raw, result, aggregate, invocation, and verifier byte.

### Task 6: Freeze v30 authority and matrices

**Files:**
- Modify: `tests/helpers/frozen-requirements-runtime.mjs`
- Modify: `tests/unit/frozen-requirements-runtime.test.mjs`
- Create: `test-results/skills/snapshots/writing-ai-requirements-v30-*`
- Create: `test-results/skills/writing-ai-requirements-v30-frozen-runtime.json`
- Create: `tests/contracts/writing-ai-requirements-v30-frozen-matrix.test.mjs`
- Create: `tests/contracts/writing-ai-requirements-v30-replay-security.test.mjs`
- Create: `tests/contracts/writing-ai-requirements-v30-dead-export.test.mjs`

- [ ] **Step 1: Freeze exact 10/8**

Freeze Skill, Schema, validator, and seven runtime dependencies. Record exact
hash, bytes, mtime, and closure. Advance the mutable helper to only-v30, then
copy those verified bytes as the v30 replay verifier.

- [ ] **Step 2: Run inherited and v30 matrices**

Execute inherited formal field, qualifier, quality, descriptor, redaction, and
source cases plus catalog prefix, label, identity map, graph, example, and
artifact-helper matrices using only frozen bytes.

- [ ] **Step 3: Prove stable security and history**

Require O_NOFOLLOW, verified-buffer data URL, path-replacement safety,
open/read TOCTOU rejection, descriptor mutation rejection, final-symlink
rejection, hostile-helper-decoy isolation, current only-v30 authority, and
v25-v29 verifier isolation.

### Task 7: Unique evaluator and completion evidence

**Files:**
- Create: v30 request, scenario, invocation, raw, result, prestart, evidence,
  and aggregate files under `test-results/skills` and `tests/contracts`

- [ ] **Step 1: Bind prestart inputs**

Freeze request, scenario, corrections, RED records, exact10/8, matrix,
security, history, examples, artifact helper, and prestart test before
`recorded_started_at`.

- [ ] **Step 2: Spawn exactly one evaluator**

Call `collaboration.spawn_agent` once with `fork_turns: "none"`. Authorize only
the exact raw/result paths and require one 71-byte digest final.

- [ ] **Step 3: Verify exact-five lifecycle**

Require five separate schema 3.3 artifacts with complete used catalogs,
production helper validation, unresolved approval blocking, isolated frozen
resolution, registration, approval, and route to architecture.

- [ ] **Step 4: Run final verification**

Record exact identities, chronology, evaluator count, 10/8 closure, matrix
counts, Skill words, snapshot drift, focused counts, and full-suite counts.
Require five planned future-Skill `ENOENT`, unexpected failures 0, skip 0, and
todo 0.
