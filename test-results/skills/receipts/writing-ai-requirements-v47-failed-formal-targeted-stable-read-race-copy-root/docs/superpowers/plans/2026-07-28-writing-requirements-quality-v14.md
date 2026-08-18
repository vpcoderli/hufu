# Writing Requirements Quality v14 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Close frozen-runtime code-loading capabilities and the reviewed architecture, quality, and negation semantic gaps, preserve immutable history, and capture a fresh closed v14 evaluation.

**Architecture:** The historical replay helper parses every frozen module with Acorn, permits only the audited static dependency and runtime capability surface, and reads snapshots through stable no-follow handles. The requirements validator remains data-driven: architecture terms pair with compatible actions and local polarity, while quality claims require exact structured attributes unless locally negated. v13 is never rewritten; a correction records supersession and v14 binds fresh immutable snapshots.

**Tech Stack:** Node.js ESM, bundled Acorn, `node:test`, JSON Schema Draft 2020-12, Markdown Skill contracts.

---

### Task 1: Lock historical evidence and reproduce runtime escapes

**Files:**
- Modify: `tests/unit/frozen-requirements-runtime.test.mjs`
- Modify: `tests/helpers/frozen-requirements-runtime.mjs`

- [ ] **Step 1: Record immutable hashes**

Run:

```bash
find test-results/skills -type f -name '*writing-ai-requirements-v13*' -print0 \
  | sort -z | xargs -0 sha256sum
sha256sum \
  test-results/skills/writing-ai-requirements-v11-runtime-dependency-closure-correction.json \
  test-results/skills/writing-ai-requirements-v12-runtime-dependency-closure-correction.json
```

Expected: all files resolve and the v13 evidence index hashes to
`e08d1d00b9e419bbb9d3032ebdba32b87643870537d0a7bb35d5cc724d83924b`.

- [ ] **Step 2: Write capability RED probes**

Add table-driven real frozen fixtures for:

```js
eval("import('data:text/javascript,export default 1')");
(0, eval)("import('data:text/javascript,export default 1')");
new Function("return import('data:text/javascript,export default 1')")()
Function("return import('data:text/javascript,export default 1')")()
process.getBuiltinModule('fs')
process['getBuiltinModule']('fs')
const loader = process.getBuiltinModule; loader('fs')
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url); require('ajv')
```

Each fixture imports `writeFileSync` from the allowed `node:fs`, attempts to
write a marker after the probe, expects a fixed generic error, and verifies the
marker is absent.

- [ ] **Step 3: Write builtin/process RED probes**

Reject `node:module`, `node:vm`, `node:child_process`,
`node:worker_threads`, `node:cluster`, other valid but unaudited builtins,
computed process members, process aliases, and all known process loading
members. Accept only:

```js
new Set([
  'node:crypto',
  'node:fs',
  'node:fs/promises',
  'node:os',
  'node:path',
])
```

and direct noncomputed `process.argv`, `process.exitCode`, `process.getuid`,
`process.platform`, `process.pid`, and `process.kill`.

- [ ] **Step 4: Write stable snapshot RED probes**

Create fixtures where a required final snapshot path is a symlink or
non-regular file. Add a controlled swap hook to replace the file between
identity checks and ensure identity, mtime, or size drift fails closed.

- [ ] **Step 5: Write sanitization RED probes**

Use malformed source and top-level `throw new Error(<absolute secret path>)`.
Require fixed generic parse/capability/execution messages containing no
absolute path, module source, specifier, control character, or underlying
module error.

- [ ] **Step 6: Verify RED**

Run:

```bash
node --test tests/unit/frozen-requirements-runtime.test.mjs
```

Expected: new probes fail because dynamic code loaders execute, unaudited
builtins pass, symlinks are followed, or errors disclose details.

- [ ] **Step 7: Implement the minimal runtime hardening**

In the Acorn subprocess return `{requests, unsupportedCapability}` and reject:

```js
ImportExpression
direct or indirect eval
Function calls and constructors
require, module.require, createRequire
import.meta.resolve
process.getBuiltinModule, process.dlopen, process.binding, process.mainModule
computed or aliased process access
```

Use a fixed five-entry builtin set and six-entry direct process-member set.
Replace path reads with `lstat`, parent `realpath` containment, `open` using
`O_RDONLY | O_NOFOLLOW`, `FileHandle.stat`, `FileHandle.readFile`, a second
`FileHandle.stat`, and final `lstat`; compare regular-file status, device,
inode, size, mtime, and recorded hash. Wrap parse, classification, and module
execution failures in fixed generic errors.

- [ ] **Step 8: Verify GREEN**

Run:

```bash
node --test tests/unit/frozen-requirements-runtime.test.mjs
```

Expected: zero failures and all legitimate frozen lifecycle tests remain green.

### Task 2: Close architecture and quality semantics

**Files:**
- Modify: `tests/unit/requirements.test.mjs`
- Modify: `tests/contracts/writing-ai-requirements-semantic.test.mjs`
- Modify: `lib/requirements.mjs`
- Modify: `skills/writing-ai-requirements/SKILL.md`

- [ ] **Step 1: Write seven-field architecture RED tests**

For every machine text field, require rejection of:

```text
Enqueue cancellation events in Kafka
Query PostgreSQL for cancellation state
The CancellationCoordinator service processes cancellation requests
Cancellation state is backed by PostgreSQL
```

- [ ] **Step 2: Write seven-field quality RED tests**

For every machine text field, require unmeasured-quality rejection of:

```text
Cancellation must be highly available
```

and verify `Cancellation must not be highly available` remains accepted.

- [ ] **Step 3: Write seven-field negative-boundary RED tests**

For every machine text field, require acceptance of:

```text
Kafka shall not be used
Kafka will not be used
Kafka should not be used
Using Kafka should not be required
Reliability should be unnecessary
```

- [ ] **Step 4: Verify semantic RED**

Run:

```bash
node --test tests/unit/requirements.test.mjs \
  tests/contracts/writing-ai-requirements-semantic.test.mjs
```

Expected: reviewed positive probes are accepted and reviewed negative probes
produce architecture or quality errors.

- [ ] **Step 5: Implement minimal semantic patterns**

Extend compatible action families with enqueue, query, process, and backed-by.
Allow optional `be` in modal passive architecture negation and modal
`be unnecessary` for quality polarity. Recognize an optional adverb between
`be|remain|stay` and `available`. Update Skill prose to state the same contract
while keeping it at 700 words or fewer.

- [ ] **Step 6: Verify semantic GREEN**

Run:

```bash
node --test tests/unit/requirements.test.mjs \
  tests/unit/requirements-schema-equivalence.test.mjs \
  tests/contracts/writing-ai-requirements-semantic.test.mjs
wc -w skills/writing-ai-requirements/SKILL.md
```

Expected: zero failures and Skill word count at most 700.

### Task 3: Preserve v13 and append semantic supersession

**Files:**
- Create: `test-results/skills/writing-ai-requirements-v13-semantic-contract-correction.json`
- Modify: `tests/contracts/writing-ai-requirements-v13-evidence.test.mjs`

- [ ] **Step 1: Write correction RED contract**

Require the correction to have `status: "semantic_contract_superseded"`,
`capture_status: "invalid"`, bind every old v13 evidence/request/result/raw/
invocation/snapshot file by exact SHA-256 and byte length, list the four
reviewed semantic counterexamples, and state that history remains immutable.

- [ ] **Step 2: Verify RED**

Run:

```bash
node --test tests/contracts/writing-ai-requirements-v13-evidence.test.mjs
```

Expected: failure because the correction file does not exist.

- [ ] **Step 3: Add correction and verify GREEN**

Create the correction from already recorded hashes without modifying any bound
file, then rerun the v13 contract. Re-run the original hash command and require
byte-identical results.

### Task 4: Freeze and capture v14

**Files:**
- Create: `test-results/skills/snapshots/writing-ai-requirements-v14-*`
- Create: `test-results/skills/requests/writing-ai-requirements-v14-attempt-1-request.md`
- Create: `test-results/skills/invocations/writing-ai-requirements-v14-attempt-1-invocation.json`
- Create: `test-results/skills/raw/writing-ai-requirements-v14-attempt-1-green.md`
- Create: `test-results/skills/results/writing-ai-requirements-v14-attempt-1-result.json`
- Create: `test-results/skills/writing-ai-requirements-v14.json`
- Create: `tests/contracts/writing-ai-requirements-v14-evidence.test.mjs`

- [ ] **Step 1: Freeze ten production inputs**

After all production tests are green, copy exact bytes for Skill, schema, and
the eight-module JavaScript closure to v14 snapshot paths. Record SHA-256,
byte length, mtime_ms, and ISO mtime for every frozen input.

- [ ] **Step 2: Write the invocation before starting the child**

Bind request, scenario, ten snapshots, and the sorted eight-module closure.
Record `fork_turns: "none"` and a start timestamp that is no earlier than all
input mtimes.

- [ ] **Step 3: Run one fresh evaluator**

Dispatch with `fork_turns: "none"`. The evaluator reads only the invocation and
frozen inputs, produces exactly five one-node artifacts, captures the exact raw
response, and returns only its 71-byte `sha256:<64-hex>` digest.

- [ ] **Step 4: Record and validate evidence**

Record response completion before raw/result mtimes and controller observation
after the child final. Exercise the frozen natural lifecycle: exact-five parse,
schema and validator pass, blockers prevent approval, resolved nodes register,
all five approve, and route advances only after all approvals.

### Task 5: Final verification

**Files:**
- Test all files above.

- [ ] **Step 1: Run focused contracts**

Run the frozen-runtime, requirements, schema-equivalence, semantic, and all
requirements evidence tests. Expected: zero failures.

- [ ] **Step 2: Run full suite**

Run:

```bash
npm test
```

Expected: only the five pre-existing future authoring Skill ENOENT failures.

- [ ] **Step 3: Recheck immutability and drift**

Verify all original v11/v12/v13 hashes, every correction binding, all v14
snapshot records, ten snapshot-to-production byte comparisons, eight runtime
closure entries, the exact 71-byte child digest, and Skill word count.
