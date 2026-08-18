# Requirements Semantic Contract v12 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Close the three High review gaps with structured architecture polarity, canonical quality attributes, and resolver-aware measurable-quality questions, while preserving v11 and producing fresh v12 evidence.

**Architecture:** Tokenize every Machine string into independent semantic clauses at every `and` plus punctuation/contrast/temporal boundaries. Classify architecture by compatible term/action pairs and explicit pair-local negation; classify quality by a closed claim-to-canonical-attribute map and exact canonical constraint values. Only a measurable blocking question that resolves a currently blocking node can substitute for a structured quality constraint.

**Tech Stack:** Node.js ESM, `node:test`, Draft 2020-12 JSON Schema, Markdown Skill contract, SHA-256 evidence bindings.

---

### Task 1: Lock the architecture review matrix as RED

**Files:**
- Modify: `tests/unit/requirements.test.mjs`

- [ ] **Step 1: Add exact cross-field architecture probes**

Extend the architecture matrix used with `MACHINE_TEXT_FIELDS`:

```js
const rejected = [
  'The API handles cancellation requests',
  'The algorithm evaluates cancellation eligibility',
  'Cancellation state lives in PostgreSQL',
  'The CancellationCoordinator service handles cancellation requests',
  'Kafka buffers cancellation events',
  'A database holds cancellation state',
  'Do not use Redis and the system routes cancellation events through Kafka',
  'Do not use Redis and cancellation events flow through Kafka',
  'Do not use Redis and later use Kafka',
];
const accepted = [
  'Kafka is not used for cancellation',
  'Using Kafka is not required for cancellation',
  'No database is used for cancellation',
  'Not using Kafka preserves observable behavior',
  'The requester selects two files for upload',
  'The requester reads a file attachment',
  'The request carries a queue position',
];
```

For every setter in `MACHINE_TEXT_FIELDS`, assert every rejected string reports
`architecture|implementation` and every accepted string produces no errors.
Retain all existing architecture matrices unchanged.

- [ ] **Step 2: Run the architecture test and verify RED**

Run:

```bash
node --test --test-name-pattern='architecture|implementation|negation' tests/unit/requirements.test.mjs
```

Expected: the newly listed term-subject, family-action, postfix-negative,
file-product, and queue-position cases fail for the reviewed reasons.

### Task 2: Implement structured architecture pair polarity

**Files:**
- Modify: `lib/requirements.mjs`
- Test: `tests/unit/requirements.test.mjs`

- [ ] **Step 1: Make every `and` a semantic boundary**

Replace the conditional `and + action` branch in `CLAUSE_BOUNDARY` with a
plain `\band\b` boundary. Keep punctuation, contrast, and temporal boundaries.
This makes each clause own its polarity; `Do not use Kafka and Redis` remains
valid because the second clause contains no compatible action.

- [ ] **Step 2: Expand family-specific actions**

Add these action families to `ARCHITECTURE_ACTIONS`:

```js
{ families: ['endpoint', 'component'], pattern: /\bhandl(?:e|es|ed|ing)\b/gi },
{ families: ['algorithm'], pattern: /\bevaluat(?:e|es|ed|ing)\b/gi },
{ families: ['storage'], pattern: /\b(?:liv(?:e|es|ed|ing)|hold(?:s|ing)?|held)\b/gi },
{ families: ['messaging'], pattern: /\bbuffer(?:s|ed|ing)?\b/gi },
```

Keep existing action families, including routing, flow, storage, invocation,
execution, and implementation.

- [ ] **Step 3: Replace the five-word negation window**

Implement pair-local negation rules:

- prefix: `do/does/did/must/shall/will/should/may/can/could/would not`,
  `never`, `without`, `rather than`, and clause-initial `no`;
- term-subject passive/postfix: `<term> is/are/was/were not <action>`,
  `using <term> is not required`, and `not using <term>`;
- action-led: negation must precede the compatible action/term pair in the
  same clause.

Return affirmative only when the compatible action-term pair lacks one of
these explicit structures.

- [ ] **Step 4: Narrow product exceptions**

Treat a file term as product input when the same clause contains:

```text
<quantity?> files? ... upload
file attachment
```

including `reads a file attachment`. Do not exempt the clause if it also
contains `state`, `data`, or `outcome` plus persistence actions
`persist/store/save/write/read`.

Treat `queue position`, `queue rank`, and `queue number` as product concepts,
not messaging choices.

- [ ] **Step 5: Verify architecture GREEN**

Run the Task 1 command. Expected: all new and historical architecture probes
pass.

### Task 3: Lock quality morphology, polarity, and exact matching as RED

**Files:**
- Modify: `tests/unit/requirements.test.mjs`
- Modify: `tests/unit/requirements-schema-equivalence.test.mjs`

- [ ] **Step 1: Add exact quality morphology probes across all fields**

Reject across every `MACHINE_TEXT_FIELDS` setter:

```js
[
  'provide security',
  'ensure safety',
  'improve usability',
  'be available',
  'be usable',
  'support high throughput',
  'be fault-tolerant',
  'Cancellation is not required to be scalable and must be fast',
  'Cancellation may not be reliable and must be secure',
  'Cancellation need not be resilient and must be reliable',
]
```

Accept:

```js
[
  'Fast cancellation should not be required',
  'Fast cancellation need not be achieved',
  'Reliability is unnecessary',
]
```

- [ ] **Step 2: Add incompatible canonical-attribute probes**

For a requirement statement containing each positive claim, add a complete
quality constraint with the incompatible attribute and assert rejection:

```js
[
  ['Cancellation must be reliable', 'error message length'],
  ['Cancellation must be available', 'success text length'],
  ['Cancellation must be performant', 'response label characters'],
  ['Cancellation must be robust', 'failure message length'],
]
```

- [ ] **Step 3: Add criterion and blocking-question authorization probes**

Assert rejection without a compatible constraint or authorized blocker:

```text
Cancellation shall satisfy an approved measurable reliability criterion
```

Assert acceptance only when the question resolves the blocking requirement
and asks for measurable fields:

```text
Please specify the numeric threshold that defines fast cancellation.
Specify the reliability threshold, operator, unit, load, population, percentile, and measurement window.
```

Add negative controls where the question does not resolve the blocking node,
the resolved node is not blocking, or the question only begins with an
interrogative/imperative but omits numeric measurement details.

- [ ] **Step 4: Add schema/runtime canonical enum parity**

Declare the expected canonical attributes in the schema/runtime parity test:

```js
[
  'performance',
  'latency',
  'throughput',
  'response_time',
  'resilience',
  'robustness',
  'reliability',
  'availability',
  'scalability',
  'efficiency',
  'safety',
  'security',
  'usability',
  'fault_tolerance',
]
```

Assert Draft 2020-12 and runtime accept every value and reject noncanonical
strings such as `reliable operation`, `response time`, and
`error message length`.

- [ ] **Step 5: Run quality/schema tests and verify RED**

Run:

```bash
node --test tests/unit/requirements.test.mjs tests/unit/requirements-schema-equivalence.test.mjs
```

Expected: new morphology, exact matching, blocker authorization, and enum
parity assertions fail before production changes.

### Task 4: Implement canonical quality semantics

**Files:**
- Modify: `lib/requirements.mjs`
- Modify: `schemas/requirements.schema.json`
- Test: `tests/unit/requirements.test.mjs`
- Test: `tests/unit/requirements-schema-equivalence.test.mjs`

- [ ] **Step 1: Add the closed canonical enum**

Export or define one runtime `QUALITY_ATTRIBUTES` set with the 14 values from
Task 3. Change `$defs.qualityConstraint.properties.attribute` in the schema to
the same exact enum.

- [ ] **Step 2: Map claims to exact compatible attributes**

Replace every broad `quality.attribute` regex with `attributes: new Set(...)`.
Use exact canonical values:

```text
performance -> performance, latency, throughput, response_time
latency -> latency, response_time
throughput -> throughput, performance
response time -> response_time, latency
resilience -> resilience
robustness -> robustness
reliability -> reliability
availability -> availability
scalability -> scalability
efficiency -> efficiency
safety -> safety
security -> security
usability -> usability
fault tolerance -> fault_tolerance
```

Extend claim morphology for `security`, `safety`, `usability`,
`available`, `usable`, `throughput`, and `fault-tolerant`.

- [ ] **Step 3: Validate runtime attributes**

In `validateConstraint`, after validating `attribute` as nonempty, emit
`<path>.attribute is invalid` unless the exact string is in
`QUALITY_ATTRIBUTES`.

- [ ] **Step 4: Remove blanket definition/criterion bypass**

Delete the `approved/measurable/criterion/define/establish/...` bypass from
`qualityClaimIsNegative`. Only explicit grammatical negation and non-goal
context may mark a claim negative.

- [ ] **Step 5: Add resolver-aware blocker authorization**

Before walking strings, derive authorized blocking question paths:

1. Snapshot requirements, assumptions, and blocking questions.
2. Build IDs for nodes whose own `blocking` field is `true`.
3. A question is eligible only when at least one own `resolves` ID names one
   of those blocking nodes.
4. Its question text must request a `threshold` or another explicit numeric
   target and include the measurement elements appropriate to the named
   quality: at minimum numeric threshold; when the text claims a complete
   definition, require operator, unit, load, population, percentile, and
   measurement window.

Pass eligible question paths to semantic validation. Never exempt question
`impact`, unresolved questions, nonblocking targets, or a question merely
because its first word looks interrogative.

- [ ] **Step 6: Verify quality/schema GREEN**

Run the Task 3 command. Expected: all historical and new probes pass, and
schema/runtime agree on every canonical value.

### Task 5: Update the cross-runtime Skill contract

**Files:**
- Modify: `tests/contracts/writing-ai-requirements-semantic.test.mjs`
- Modify: `skills/writing-ai-requirements/SKILL.md`

- [ ] **Step 1: Add RED Skill assertions**

Require visible Skill text to state:

- split every `and` clause;
- bind architecture negation to the same action/term pair;
- document file-upload/attachment and queue-position product exceptions;
- use only the closed canonical quality attribute enum;
- match positive claims to exact compatible canonical values;
- authorize a blocking quality question only when it resolves a blocking node
  and requests measurable numeric details.

- [ ] **Step 2: Run Skill contracts and verify RED**

Run:

```bash
node --test tests/contracts/writing-ai-requirements-semantic.test.mjs tests/contracts/authoring-skills.test.mjs
```

Expected: the new Skill assertions fail while existing authoring rules still
pass for `writing-ai-requirements`.

- [ ] **Step 3: Make the minimum Skill edit**

Replace obsolete broad matching and question-bypass prose with the exact
contract above. Preserve cross-runtime wording and all existing lifecycle,
artifact, approval, and secret-sanitization rules.

- [ ] **Step 4: Verify Skill GREEN and size**

Run the Task 5 command plus:

```bash
wc -w skills/writing-ai-requirements/SKILL.md
```

Expected: all relevant Skill tests pass and word count is at most 700.

### Task 6: Preserve v11 and record semantic supersession

**Files:**
- Create: `test-results/skills/writing-ai-requirements-v11-semantic-contract-correction.json`
- Modify: `tests/contracts/writing-ai-requirements-v11-evidence.test.mjs`

- [ ] **Step 1: Recompute immutable v11 hashes**

Hash evidence, invocation, request, raw, result, and all v11 snapshots. Record
them before creating any correction.

- [ ] **Step 2: Add correction contract RED**

Require status `semantic_contract_superseded`, exact immutable v11 evidence
hash, frozen Skill/schema/validator hashes, final production hashes, and the
three High categories.

- [ ] **Step 3: Append the correction record**

Create the correction without modifying any v11 file. Bind the old frozen
bytes and new production paths/hashes explicitly.

- [ ] **Step 4: Verify historical v11**

Run:

```bash
node --test tests/contracts/writing-ai-requirements-v11-evidence.test.mjs
```

Expected: lifecycle remains green, old snapshot assertions remain historical,
and mutable production is checked through the successor correction.

### Task 7: Freeze and run fresh v12 behavior evidence

**Files:**
- Create: eight `test-results/skills/snapshots/writing-ai-requirements-v12-*`
- Create: `test-results/skills/requests/writing-ai-requirements-v12-attempt-1-request.md`
- Create: `test-results/skills/invocations/writing-ai-requirements-v12-attempt-1-invocation.json`
- Create: `test-results/skills/raw/writing-ai-requirements-v12-attempt-1-green.md`
- Create: `test-results/skills/results/writing-ai-requirements-v12-attempt-1-result.json`
- Create: `test-results/skills/writing-ai-requirements-v12.json`
- Create: `tests/contracts/writing-ai-requirements-v12-evidence.test.mjs`

- [ ] **Step 1: Freeze final production**

After all focused and compatibility tests pass, snapshot Skill, schema,
validator, Manifest, approval transaction, graph, router, and CLI. Verify all
hashes and byte lengths before the recorded start.

- [ ] **Step 2: Precreate request and invocation**

The request requires `fork_turns: none`, exactly five independent one-node
Requirements artifacts, a digest-only 71-byte child final, and no file changes
outside raw/result. Finalize request and invocation before
`recorded_started_at`.

- [ ] **Step 3: Run the fresh evaluator**

Start only after the recorded time. The evaluator records
`response_completed_at`, writes raw then result, verifies filesystem mtimes,
and returns only the raw digest.

- [ ] **Step 4: Write the controller evidence index**

After observing the exact digest, record a later
`child_final_observed_at`. Assert:

```text
all frozen mtimes <= recorded_started_at
recorded_started_at <= response_completed_at
response_completed_at <= raw/result mtimes
raw/result mtimes <= child_final_observed_at
```

- [ ] **Step 5: Verify exact-five lifecycle**

Parse exactly five IDs from raw, validate schema/runtime, register each
artifact, prove unresolved approval is atomic, resolve each blocker, approve
all five, and verify routing advances to architecture.

### Task 8: Final verification

**Files:**
- Verify every modified and created file.

- [ ] **Step 1: Run focused tests**

```bash
node --test tests/unit/requirements.test.mjs \
  tests/unit/requirements-schema-equivalence.test.mjs \
  tests/contracts/writing-ai-requirements-semantic.test.mjs \
  tests/contracts/writing-ai-requirements-v11-evidence.test.mjs \
  tests/contracts/writing-ai-requirements-v12-evidence.test.mjs
```

Expected: zero failures.

- [ ] **Step 2: Run complete npm verification**

```bash
npm test
```

Expected: exactly five failures, all `ENOENT` for
`designing-ai-architecture`, `designing-ai-components`,
`designing-ai-implementation`, `designing-ai-tests`, and
`planning-ai-execution`; every other test passes.

- [ ] **Step 3: Reaudit immutability and production binding**

Recompute v11 hashes, compare all v12 snapshots byte-for-byte with production,
confirm the Skill is at most 700 words, and hash the v12 evidence index.
