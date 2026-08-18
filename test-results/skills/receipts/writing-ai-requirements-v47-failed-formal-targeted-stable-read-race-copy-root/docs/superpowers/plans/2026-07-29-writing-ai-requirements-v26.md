# Writing AI Requirements v26 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace Requirements schema 1.0 declaration side tables and natural-language authorization heuristics with schema 2.0 field-specific atomic semantic leaves, while preserving replayable v21-v25 history and producing an only-v26 frozen evidence chain.

**Architecture:** Every machine prose value becomes a closed `{text, semantic_classification, source_state, source_refs}` leaf whose classification is constrained directly by its containing field. The current validator accepts only machine schema 2.0, rejects multi-proposition leaves, and retains independent architecture, secret, marker, conditional, and quality defenses; historical schema 1.0 runs only in frozen verifiers. Manifest/frontmatter remains envelope version 1.0.

**Tech Stack:** Node.js ESM, `node:test`, Draft 2020-12 JSON Schema with Ajv, descriptor-stable `O_NOFOLLOW` reads, Buffer-backed data-URL module imports.

---

### Task 1: Freeze v25 and reproduce every formal failure

**Files:**
- Create: `test-results/skills/snapshots/writing-ai-requirements-v26-red-v25-SKILL.md`
- Create: `test-results/skills/snapshots/writing-ai-requirements-v26-red-v25-schema.json`
- Create: `test-results/skills/snapshots/writing-ai-requirements-v26-red-v25-validator.mjs`
- Create: `test-results/skills/snapshots/writing-ai-requirements-v26-red-v25-helper.mjs`
- Create: `test-results/skills/snapshots/writing-ai-requirements-v26-red-v25-clause-protocol.test.mjs`
- Create: eight `test-results/skills/snapshots/writing-ai-requirements-v26-red-v25-runtime-*` files
- Create: `test-results/skills/snapshots/writing-ai-requirements-v26-red-v25-protocol.test.mjs`
- Create: `test-results/skills/raw/writing-ai-requirements-v26-red-v25-protocol.tap`
- Create: `test-results/skills/writing-ai-requirements-v25-atomic-protocol-correction.json`
- Create: `test-results/skills/writing-ai-requirements-v26-red.json`

- [ ] **Step 1: Record exact pre-production bytes**

Copy the current v25 Skill, Schema, validator, helper, clause test, and eight-module
closure to v26 RED-only paths. Record SHA-256, byte length, mtime, and production
source path for every file. Do not overwrite any v21-v25 path.

- [ ] **Step 2: Write a stable loader in the RED test**

Use `realpath`, `lstat`, one `open(O_RDONLY | O_NOFOLLOW)`, descriptor `stat`,
device/inode/size/mtime comparisons, root containment, and:

```js
return import(`data:text/javascript;base64,${bytes.toString('base64')}`);
```

Materialize both the captured-current-v25 validator and true frozen-v25 runtime
only from the recorded bytes. Do not import `tests/helpers/frozen-requirements-runtime.mjs`.

- [ ] **Step 3: Add failing formal matrices**

Assert rejection for:

```js
const original = [
  'Docker handles audit storage',
  'redpanda handles audit storage',
  'Snowflake manages audit storage',
  'deno runs cancellation processing',
  'terraform provisions the workflow',
  'quarkbase anchors audit storage',
  'The runtime relies upon quarkbase',
  'Audit storage is run by quarkbase',
  'Audit storage was run by quarkbase',
  'quarkbase has custody of audit storage',
  'Docker drove audit processing',
  'redpanda held audit records',
];
const adversarial = [
  'quarkbase serves traffic',
  'Redpanda synchronizes regional audit events',
  'The platform connects with embermesh',
  'Audit storage is maintained through quarkbase',
  'embermesh coordinates events',
  'Nimbus supports regional analytics',
  'deno hosts the runtime',
  'terraform creates infrastructure',
  'Eligibility processing is maintained by quarkbase',
  'The database derives from embermesh',
  'Audit processing ran through quarkbase',
  'atlas has ownership of audit storage',
];
```

Run both arrays over the seven historical machine fields and both runtimes. Bind
the observed v25 counters: original accepts 56/84 per runtime, adversarial accepts
84/84 per runtime.

For each of two unknown technologies, seven separators, and seven fields, assert
that a declaration for the first product clause cannot authorize the adjacent
clause. Bind 98 calls and 56 wrong accepts per runtime.

- [ ] **Step 4: Add structural and normalization failures**

Prove runtime accepts the v24 `source_refs` declaration while Schema rejects it;
Schema accepts whitespace- and NFKC-equivalent v25 declaration duplicates while
runtime rejects them; missing embedded classification and multi-clause scalar
leaves are accepted by v25; fullwidth canonical-marker spelling is normalized in
the wrong order; and the v25 224-call test imports the mutable helper instead of
the stable verifier.

- [ ] **Step 5: Verify RED before production edits**

Run:

```bash
node --test test-results/skills/snapshots/writing-ai-requirements-v26-red-v25-protocol.test.mjs
```

Expected: exit 1 with every formal test failing for the captured v25 behavior.
Persist exact TAP bytes and write append-only correction/RED JSON records whose
mtimes precede every later production modification.

### Task 2: Define schema 2.0 atomic leaves

**Files:**
- Modify: `schemas/requirements.schema.json`
- Create: `tests/contracts/writing-ai-requirements-v26-atomic-protocol.test.mjs`
- Modify: `tests/unit/requirements-schema-equivalence.test.mjs`

- [ ] **Step 1: Write failing Schema tests**

Use this desired leaf:

```js
function leaf(text, semantic_classification, source_state = 'approved') {
  return {
    text,
    semantic_classification,
    source_state,
    source_refs: ['scenario:v26-contract'],
  };
}
```

Assert schema 1.0, unclassified strings, root `semantic_declarations`, old v24
and v25 declaration shapes, missing fields, extra fields, and field-incompatible
classification are rejected. Assert every field-map combination in the design is
accepted.

- [ ] **Step 2: Run the tests and observe RED**

```bash
node --test tests/contracts/writing-ai-requirements-v26-atomic-protocol.test.mjs tests/unit/requirements-schema-equivalence.test.mjs
```

Expected: failures because the production Schema is still v1.

- [ ] **Step 3: Implement the closed Schema**

Set machine `schema_version` to `"2.0"`, remove `semantic_declarations`, and define
one closed base plus field-specific classifications. Example:

```json
"semanticText": {
  "type": "object",
  "required": ["text", "semantic_classification", "source_state", "source_refs"],
  "properties": {
    "text": {"$ref": "#/$defs/atomicText"},
    "semantic_classification": {"$ref": "#/$defs/semanticClassification"},
    "source_state": {"$ref": "#/$defs/sourceState"},
    "source_refs": {"$ref": "#/$defs/sourceRefs"}
  },
  "additionalProperties": false
}
```

Use `allOf` or dedicated closed definitions so each field directly permits only
the classifications in the design table. Do not define `architecture_choice`.

- [ ] **Step 4: Re-run structural tests**

Expected: all structural and schema/runtime shape cases pass, except semantic
runtime cases intentionally waiting for Task 3.

### Task 3: Migrate the executable validator without compatibility adapters

**Files:**
- Modify: `lib/requirements.mjs`
- Modify: `tests/unit/requirements.test.mjs`
- Modify: `tests/unit/requirements-schema-equivalence.test.mjs`
- Test: `tests/contracts/writing-ai-requirements-v26-atomic-protocol.test.mjs`

- [ ] **Step 1: Add failing runtime structure tests**

Require runtime to accept exactly the schema 2.0 field map and reject:

```js
[
  { schema_version: '1.0' },
  { semantic_declarations: [] },
  leaf('text', 'architecture_choice'),
  leaf('text', 'question'), // in a product field
]
```

Assert the Schema and runtime boolean acceptance sets are identical for the full
structural matrix.

- [ ] **Step 2: Run and observe the expected runtime failures**

Run the focused unit and v26 contract files. Confirm failures come from the
missing v2 validator, not fixture syntax.

- [ ] **Step 3: Implement semantic leaf validators**

Delete `OPTIONAL_ROOT_KEYS`, declaration constants, path regex, legacy key set,
normalization-key functions, and every declaration adapter. Add:

```js
function semanticText(value, allowed, currentPath, errors) {
  if (!closeObject(value, SEMANTIC_TEXT_KEYS, currentPath, errors)) return;
  nonempty(value.text, `${currentPath}.text`, errors);
  if (!allowed.has(value.semantic_classification)) {
    errors.push(`${currentPath}.semantic_classification is invalid for this field`);
  }
  sourceFields(value, currentPath, errors);
}
```

Update term, assumption, question, requirement, acceptance, behavioral constraint,
and quality descriptor validation to consume leaves. Require machine version 2.0
only. Keep frontmatter envelope version 1.0.

- [ ] **Step 4: Re-run focused structural tests**

Expected: Schema/runtime acceptance sets are identical and all old current
protocols fail closed.

### Task 4: Enforce atomicity and independent safety checks

**Files:**
- Modify: `lib/requirements.mjs`
- Test: `tests/contracts/writing-ai-requirements-v26-atomic-protocol.test.mjs`
- Modify: `tests/unit/requirements.test.mjs`

- [ ] **Step 1: Write failing atomicity tests**

Across every semantic leaf, reject semicolon, newline, colon, multiple sentences,
contrast, temporal/conditional joins, and predicate-bearing right-hand `and`.
Accept noun coordination and `accepted or rejected`.

- [ ] **Step 2: Write failing normalization-order test**

Expose or test through validation a canonical normalization path that performs:

```js
text.normalize('NFKC')
  .replace(CANONICAL_REDACTION_MARKER, ' REDACTED ')
  .trim()
  .replace(/\s+/g, ' ');
```

Prove fullwidth canonical-marker spelling and ASCII spelling yield the same
inspection text while unsafe marker surroundings still fail.

- [ ] **Step 3: Implement atomicity and semantic walking**

Walk only `.text` fields of validated semantic leaves, never IDs, enum values,
term labels, or provenance. Keep raw-secret checks on every untrusted string.
Reject known/explicit architecture and technology roles regardless of claimed
classification. Remove arbitrary-name casing/word-count/predicate ambiguity as
the primary authorization mechanism.

- [ ] **Step 4: Preserve quality consistency**

Update measurable question and quality matching logic to use `.question.text` and
semantic measurement leaves. Require `quality_claim` where quality prose appears,
plus a compatible structured constraint or measurable blocking question.

- [ ] **Step 5: Run RED→GREEN**

Run the v26 contract and Requirements unit files until all atomicity, security,
quality, and normalization cases pass.

### Task 5: Mechanically migrate all current fixtures and isolate history

**Files:**
- Modify: `tests/integration/requirements-cli.test.mjs`
- Modify: `tests/integration/cli.test.mjs`
- Modify: current Requirements unit/contract fixtures not bound as immutable inputs
- Modify: `tests/fixtures/valid-project/.ai-sdlc/artifacts/REQ-*.md`
- Modify: current artifact samples located by `rg '"schema_version":"1.0"|semantic_declarations' tests`
- Modify: `scripts/run-tests.mjs` only if immutable v24/v25 bound test files must be excluded from mutable-current execution
- Create: `tests/contracts/writing-ai-requirements-v25-frozen-preservation.test.mjs` if an immutable bound v25 test must remain byte-identical

- [ ] **Step 1: Capture the current failure inventory**

Run the full suite after Tasks 2–4 and record every v1 fixture failure. Classify
each as current fixture, immutable historical file, or unrelated regression.

- [ ] **Step 2: Convert current fixtures**

Use the exact field map; do not add a runtime adapter. Resolver helpers must update
`leaf.source_state`, clear questions, and update blocking flags without replacing
leaves with strings.

- [ ] **Step 3: Preserve bound historical files**

Do not change any v21-v25 capture, evidence, snapshot, raw, result, invocation,
request, scenario, correction, or prestart-bound test byte. Route historical
execution through its immutable stable verifier. If the immutable v25 clause test
cannot run against current v26, exclude only that bound file and add a new
preservation test that stable-loads its copied v25 verifier and asserts the
historical matrix.

- [ ] **Step 4: Run integration and historical suites**

Expected: current CLI accepts schema 2.0 artifacts; v1 current inputs fail closed;
historical frozen evidence remains replayable.

### Task 6: Teach the cross-runtime Skill

**Files:**
- Modify: `skills/writing-ai-requirements/SKILL.md`
- Modify: `tests/contracts/writing-ai-requirements-skill.test.mjs`
- Test: `tests/contracts/writing-ai-requirements-v26-atomic-protocol.test.mjs`

- [ ] **Step 1: Write failing Skill assertions**

Require machine schema 2.0, the closed leaf keys, field-specific classifications,
single-proposition splitting, no side table, no architecture classification, and
approved source evidence for product decisions.

- [ ] **Step 2: Run and observe RED**

Expected: v25 Skill still teaches exact-clause declarations.

- [ ] **Step 3: Rewrite minimally**

Keep the Skill runtime-neutral for Codex, Claude, and Gemini. Explicitly forbid
labeling technologies, runtimes, datastores, transports, libraries, frameworks,
files, endpoints, algorithms, or components as product semantics. Preserve
approval, quality, secret, lifecycle, and exact-five artifact instructions.

- [ ] **Step 4: Verify Skill**

Run authoring tests and:

```bash
wc -w skills/writing-ai-requirements/SKILL.md
```

Expected: no more than 700 words.

### Task 7: Freeze v26 and authorize only v26

**Files:**
- Create: ten `test-results/skills/snapshots/writing-ai-requirements-v26-*` production snapshots
- Modify: `tests/helpers/frozen-requirements-runtime.mjs`
- Create: `test-results/skills/snapshots/writing-ai-requirements-v26-replay-verifier.mjs`
- Create: `tests/contracts/writing-ai-requirements-v26-prestart-audit.test.mjs`

- [ ] **Step 1: Freeze exact production bytes**

Freeze Skill, Schema, validator, Manifest, approval transaction, graph, router,
frontmatter, project profile, and CLI. Record the exact eight-module closure.

- [ ] **Step 2: Add helper RED**

Before changing the helper, require policy 26 and require every version 2–25 to
return `undefined` and runtime execution to fail closed.

- [ ] **Step 3: Make helper and verifier byte-equal**

Expose only the exact v26 ten-input policy. Stable-load verifier bytes using
`O_NOFOLLOW` and a Buffer data URL. Include decoy, TOCTOU, path-containment,
identity, size, and mtime failure tests.

- [ ] **Step 4: Execute the true frozen v26 matrix**

The v26 matrix test must stable-load the frozen verifier bytes and execute the
exported matrix against the materialized frozen validator. It must not directly
import the mutable helper. Assert exact current/frozen call counts before checking
zero mismatches so a dead export cannot pass.

### Task 8: Prestart and the sole evaluator

**Files:**
- Create: `test-results/skills/scenarios/writing-ai-requirements-v26-attempt-1.md`
- Create: `test-results/skills/requests/writing-ai-requirements-v26-attempt-1-request.md`
- Create: `test-results/skills/invocations/writing-ai-requirements-v26-attempt-1-invocation.json`
- Create: `test-results/skills/raw/writing-ai-requirements-v26-attempt-1-green.md`
- Create: `test-results/skills/results/writing-ai-requirements-v26-attempt-1-result.json`

- [ ] **Step 1: Freeze prestart inputs**

Bind the request, append-only v25 correction, immutable v26 RED, scenario, ten
snapshots, verifier, matrix test, runtime closure, hashes, lengths, mtimes, and
recorded start. Prove output paths are absent or newer than start.

- [ ] **Step 2: Run prestart audit**

Expected: stable verifier, policy 26 only, exact snapshot equality, data-URL
matrix execution, and chronology all pass.

- [ ] **Step 3: Spawn exactly one evaluator**

After the recorded start, create one `fork_turns: "none"` evaluator. Never retry
or replace it. Preserve raw response and exact final digest separately.

### Task 9: Bind evidence and verify completion

**Files:**
- Create: `test-results/skills/writing-ai-requirements-v26.json`
- Create: `tests/contracts/writing-ai-requirements-v26-evidence.test.mjs`

- [ ] **Step 1: Bind the sole evaluator**

Record invocation, raw, result, child final, chronology, attempt count, immutable
RED, correction, snapshots, matrix counters, closure, and policy.

- [ ] **Step 2: Replay exact-five from stable bytes**

Validate five schema 2.0 artifacts, register them, prove unresolved approvals are
atomic no-ops, resolve leaves, approve all artifacts, and route to
`designing-ai-architecture`.

- [ ] **Step 3: Run focused verification**

Run v26 contract, schema equivalence, unit, integration, prestart, evidence,
helper-security, and frozen-preservation tests. Require zero unexpected failures.

- [ ] **Step 4: Run the full suite twice**

```bash
npm test
npm test
```

Expected: only these five failures:

```text
skills/designing-ai-architecture/SKILL.md
skills/designing-ai-components/SKILL.md
skills/designing-ai-implementation/SKILL.md
skills/designing-ai-tests/SKILL.md
skills/planning-ai-execution/SKILL.md
```

- [ ] **Step 5: Recheck immutability**

Hash every v21-v25 immutable file plus the v26 RED files. Confirm no captured byte
changed, the v26 RED still fails exactly as recorded, production equals all ten
v26 snapshots, and helper equals the v26 replay verifier.

