# writing-ai-requirements v31 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. One implementer performs all production work; only the final behavior evaluator is delegated.

**Goal:** Make Machine Requirements raw JSON duplicate-safe and replace catalog label arrays with one fixed, safe, globally unique noun-phrase object.

**Architecture:** A complete internal recursive-descent parser becomes the sole Machine JSON decoder without adding a runtime module. JSON Schema 3.4 and runtime share the fixed `{modifier,head}` label structure and token deny boundary; runtime adds combination sanitization, known-technology scanning, and visible-label graph uniqueness.

**Tech Stack:** Node.js ESM, Node test runner, Ajv Draft 2020-12, JSON Schema, O_NOFOLLOW stable reads, data-URL frozen replay.

---

This workspace is not a Git repository. Exact hashes, byte lengths, mtimes,
immutable TAP, append-only corrections, frozen runtimes, and invocation records
replace commit checkpoints.

### Task 1: Correct and rebound v30 production RED

**Files:**
- Create: `test-results/skills/writing-ai-requirements-v30-production-red-stability-correction.json`
- Create: `test-results/skills/snapshots/writing-ai-requirements-v31-v30-production-red-rebound.test.mjs`
- Create: `test-results/skills/snapshots/writing-ai-requirements-v31-v30-production-red-rebound.tap`
- Create: `test-results/skills/writing-ai-requirements-v31-v30-production-red-rebound.json`
- Create exact helper/contract/design snapshots required by the rebound

- [ ] **Step 1: Record the unstable-path defect**

Bind the original v30 RED test, TAP, and record. Record that its `skill`,
`schema`, and `validator` identities name mutable production paths and that the
post-v30 replay produces identity failures and hook noise. Preserve all
original bytes.

- [ ] **Step 2: Write the stable semantic rebound**

Stable-read every bound file with containment, `O_NOFOLLOW`, descriptor/path
identity, size, mtime, and hash checks. Import the exact v29 verifier and
validator snapshots only by data URL. Load the exact copied v30 helper without
its live validator import. Recreate the six original tests and assertions
against exact v29 10/8 authority.

- [ ] **Step 3: Freeze the rebound observation**

Run:

```sh
node --test --test-reporter=tap \
  test-results/skills/snapshots/writing-ai-requirements-v31-v30-production-red-rebound.test.mjs
```

Expected: 6 tests, 2 pass, 4 fail, 0 skip/todo. Freeze the TAP and record the
category counts without modifying v30 evidence.

### Task 2: Freeze genuine v31 RED before production

**Files:**
- Create: `tests/helpers/requirements-v31.mjs`
- Create: `tests/contracts/writing-ai-requirements-v31-strict-json.test.mjs`
- Create: `tests/contracts/writing-ai-requirements-v31-fixed-label.test.mjs`
- Create: `tests/contracts/writing-ai-requirements-v31-skill-examples.test.mjs`
- Create: `tests/contracts/writing-ai-requirements-v31-artifact-helper.test.mjs`
- Create: `test-results/skills/snapshots/writing-ai-requirements-v31-production-red.test.mjs`
- Create: `test-results/skills/snapshots/writing-ai-requirements-v31-production-red.tap`
- Create: `test-results/skills/writing-ai-requirements-v31-red.json`

- [ ] **Step 1: Write strict-parser tests first**

Build raw fenced JSON cases without parsing them in the test setup. Require the
wished-for `parseRequirements` behavior:

```js
assert.throws(
  () => parseRequirements(sourceWithDuplicate),
  (error) => (
    error.message ===
      'Machine Requirements JSON contains a duplicate object key'
    && !error.message.includes(secretOrKey)
  ),
);
```

Cover duplicate root catalog, catalog ID, terminology ID, source property,
secret-first/valid-last, escaped-equivalent key, and nested array object.
Exercise the same payload through `assertValidRequirementsSource`,
`assertValidRequirementsArtifactSource`, and isolated CLI `register`.

- [ ] **Step 2: Write complete grammar boundary tests**

Require one parser call to preserve escaped quote, paired Unicode escapes,
raw non-BMP scalar, dense arrays, `-12.5e+2`, booleans, and null. Require
ordinary own `__proto__` and `constructor` data properties without prototype
mutation. Reject illegal/incomplete escapes, escaped and raw unpaired
surrogates, leading zero, incomplete number/literal, and trailing junk.

- [ ] **Step 3: Write fixed-label and uniqueness tests**

Create a canonical schema 3.4 helper using:

```js
canonical_label: { modifier: 'cancellation', head: 'request' }
```

Require exact keys, null modifier support, lowercase token grammar, all shared
deny tokens, `customer/deletes/order`, `rabbit` plus `mq`, `bearer` plus
`abcd`, and runtime space/underscore/compact scans. Require two used IDs with
the same visible label but different kind/source metadata to fail runtime
uniqueness.

- [ ] **Step 4: Write stale-Skill/helper tests**

Require schema 3.4, strict duplicate language, exact label examples, documented
conservative deny boundary, no array/`lexical_class`, real production
artifact-helper validation, exact-ten frontmatter, and no more than 700 words.

- [ ] **Step 5: Observe and freeze RED**

Run the new contracts against unchanged v30 production. Confirm failures are
only missing strict parsing, fixed label, visible uniqueness, Skill, and helper
behavior. Freeze a stable test that binds exact v30 10/8 inputs, verifier,
Skill, Schema, validator, helper, contracts, spec, and failing TAP.

### Task 3: Implement the strict JSON parser

**Files:**
- Modify: `lib/requirements.mjs`
- Modify: `tests/unit/requirements.test.mjs`
- Test: `tests/contracts/writing-ai-requirements-v31-strict-json.test.mjs`

- [ ] **Step 1: Add one internal parser**

Implement internal `strictJsonParse(source)` with an index and these functions:

```js
parseValue();
parseObject();
parseArray();
parseString();
parseNumber();
skipWhitespace();
```

Use a decoded-key `Set` per object. Throw an internal duplicate sentinel before
parsing the second value. Install keys using `Object.defineProperty` with
ordinary data descriptors.

- [ ] **Step 2: Close string and Unicode grammar**

Decode all JSON escapes. Require four hexadecimal digits for `\u`; combine a
high/low surrogate pair into one scalar and reject lone surrogates. Reject raw
control characters and raw unpaired surrogates while accepting raw paired
scalars.

- [ ] **Step 3: Close number, literal, and EOF grammar**

Implement exact JSON number scanning, reject leading zeros and incomplete
fraction/exponent. Parse exact literals and require EOF after JSON whitespace.

- [ ] **Step 4: Route the sole decoder**

Replace `JSON.parse(matches[0][1])` in `parseRequirements`. Preserve the fixed
generic syntax message and emit the fixed duplicate message without key/value
content. Do not add a public export.

- [ ] **Step 5: Verify parser GREEN**

Run strict contracts and Requirements units. Require all entry points and CLI
to reject duplicates and every positive grammar case to round-trip.

### Task 4: Implement Schema 3.4 and label runtime

**Files:**
- Modify: `schemas/requirements.schema.json`
- Modify: `lib/requirements.mjs`
- Modify: `tests/unit/requirements-schema-equivalence.test.mjs`
- Test: `tests/contracts/writing-ai-requirements-v31-fixed-label.test.mjs`

- [ ] **Step 1: Replace label array in Schema**

Set machine version to 3.4. Define exact `modifier` and `head` properties.
Reuse one token pattern and one deny enum for both non-null fields. Delete
`lexical_class` and array cardinality.

- [ ] **Step 2: Mirror local runtime validation**

Replace `validateLabelItem`/array logic with exact-object validation. Check
token grammar and the identical deny set. Render:

```js
const visible = modifier === null ? head : `${modifier} ${head}`;
const forms = [visible, visible.replaceAll(' ', '_'), visible.replaceAll(' ', '')];
```

Run each distinct form through `sanitizeStream` and the reviewed known-tech
form set.

- [ ] **Step 3: Change graph uniqueness**

Use only the trimmed visible string as the duplicate key. Do not include
concept kind, source state, sources, or any other metadata. Keep path-ordered
deterministic errors.

- [ ] **Step 4: Verify structural parity and graph layering**

Run Schema/runtime parity only for local serialized cases. Separately require
Schema acceptance and runtime rejection for duplicate visible labels, dangling
references, wrong kinds, and orphans.

### Task 5: Update Skill and mutable fixtures

**Files:**
- Modify: `skills/writing-ai-requirements/SKILL.md`
- Modify: `tests/helpers/requirements-v31.mjs`
- Modify current Requirements unit/integration/CLI fixtures

- [ ] **Step 1: Run stale-teaching RED before the Skill edit**

Require strict raw JSON, duplicate prohibition, schema 3.4, fixed labels,
conservative deny boundary, combination scan, visible uniqueness, graph
layering, cross-runtime adapters, and exact quality behavior.

- [ ] **Step 2: Write the minimal Skill**

Keep at most 700 words. Include one executable fixed-label/catalog/frame
example and one quality example. State that Machine JSON is parsed before
validation with decoded-key duplicate rejection and fixed non-leaking errors.

- [ ] **Step 3: Migrate current fixtures**

Convert only mutable current fixtures and helpers from arrays to fixed labels.
Preserve every v25-v30 raw, result, aggregate, invocation, frozen record,
verifier, and snapshot byte.

- [ ] **Step 4: Run Skill/helper GREEN**

Extract examples and validate through real Schema, strict parser, runtime graph
validator, and exact-ten artifact helper.

### Task 6: Freeze v31 authority, matrices, and history

**Files:**
- Modify: `tests/helpers/frozen-requirements-runtime.mjs`
- Modify: `tests/unit/frozen-requirements-runtime.test.mjs`
- Create: `test-results/skills/snapshots/writing-ai-requirements-v31-*`
- Create: `test-results/skills/writing-ai-requirements-v31-frozen-runtime.json`
- Create: `tests/contracts/writing-ai-requirements-v31-frozen-matrix.test.mjs`
- Create: `tests/contracts/writing-ai-requirements-v31-replay-security.test.mjs`
- Create: `tests/contracts/writing-ai-requirements-v31-dead-export.test.mjs`

- [ ] **Step 1: Freeze exact 10/8**

Freeze Skill, Schema, validator, and seven existing runtime dependencies.
Advance mutable helper to only-v31, then copy those verified bytes as the v31
replay verifier. Record exact hash, bytes, mtime, and closure.

- [ ] **Step 2: Run frozen inherited and v31 matrices**

Execute strict parser cases through frozen `parseRequirements`, assert paths,
and CLI; fixed labels through frozen Schema/runtime; inherited catalog, graph,
source, maps, quality, descriptor, artifact-helper, and lifecycle cases through
verified data URLs only.

- [ ] **Step 3: Prove security and history**

Require O_NOFOLLOW, verified-buffer import, path replacement safety,
open/read TOCTOU rejection, descriptor mutation rejection, final symlink
rejection, hostile-helper-decoy isolation, current only-v31 authority, and
v25-v30 verifier isolation.

### Task 7: Unique evaluator and final evidence

**Files:**
- Create v31 request, scenario, invocation, prestart, raw, result, evidence,
  and aggregate files under `test-results/skills` and `tests/contracts`

- [ ] **Step 1: Bind every prestart input**

Freeze request, scenario, corrections, rebounds, RED record, exact 10/8,
strict/fixed-label contracts, matrix, security, history, examples, helper, and
prestart test before `recorded_started_at`.

- [ ] **Step 2: Spawn exactly one evaluator**

Call `collaboration.spawn_agent` once with `fork_turns: "none"`. Authorize only
the exact raw/result paths and require one 71-byte digest final.

- [ ] **Step 3: Verify exact-five lifecycle**

Require five separate schema 3.4 artifacts with strict raw JSON, complete used
catalogs, fixed safe labels, frozen Schema/runtime acceptance, unresolved
approval blocking, isolated resolution, registration, approval, and route to
architecture.

- [ ] **Step 4: Run final verification**

Record identities, chronology, evaluator count, 10/8 closure, parser/label
matrix counts, Skill words, snapshot drift, focused counts, and full counts.
Require only five future-Skill `ENOENT`, unexpected failures 0, skip 0, and
todo 0.
