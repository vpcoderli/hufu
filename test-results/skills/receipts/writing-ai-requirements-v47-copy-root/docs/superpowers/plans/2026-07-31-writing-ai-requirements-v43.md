# Writing AI Requirements v43 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.
>
> **Execution constraint for this task:** The parent explicitly requires the
> same implementer to execute inline. Do not dispatch a reviewer or subagent.

**Goal:** Replace version-sensitive normalized TAP authority with one sealed,
cross-Node semantic JSONL snapshot per archived RED while retaining v39's
sealed closure, TAP structure, process controls, and cleanup.

**Architecture:** A v43 helper captures and attests a module-stable Node
identity, rejects reflective option hazards, stable-loads three semantic
snapshots, and composes two child runs through v39's existing wrapper. The
first child remains v39's exact TAP proof; the second uses a fixed in-memory
data-URL reporter and requires complete byte identity with the archive's
semantic snapshot.

**Tech Stack:** Node.js ESM, `node:test`, `node:child_process`,
`node:util.types`, SHA-256, JSONL, existing v39 sealed replay.

---

### Task 1: Record genuine v42 quality RED

**Files:**

- Create:
  `test-results/skills/red-contracts/writing-ai-requirements-v43-v42-portability-red.test.mjs`
- Create:
  `test-results/skills/red-contracts/writing-ai-requirements-v43-v42-boundary-red.test.mjs`
- Create:
  `test-results/skills/snapshots/writing-ai-requirements-v43-node20.0-red.tap`
- Create:
  `test-results/skills/snapshots/writing-ai-requirements-v43-node20.10-red.tap`
- Create:
  `test-results/skills/snapshots/writing-ai-requirements-v43-node22.0-red.tap`
- Create:
  `test-results/skills/snapshots/writing-ai-requirements-v43-boundary-red.tap`
- Create: `test-results/skills/writing-ai-requirements-v43-red.json`

- [ ] **Step 1: Write the portability RED contract**

Import v42's public replay helper. Add two tests that require all three
archives to replay under the default root and `/private/tmp`. Do not catch or
normalize the v42 mismatch.

- [ ] **Step 2: Run three exact early-patch versions and observe RED**

Run:

```bash
npx --yes --package node@20.0.0 node --test --test-reporter=tap test-results/skills/red-contracts/writing-ai-requirements-v43-v42-portability-red.test.mjs
npx --yes --package node@20.10.0 node --test --test-reporter=tap test-results/skills/red-contracts/writing-ai-requirements-v43-v42-portability-red.test.mjs
npx --yes --package node@22.0.0 node --test --test-reporter=tap test-results/skills/red-contracts/writing-ai-requirements-v43-v42-portability-red.test.mjs
```

Expected for each command: exact requested/reported version, 2 tests, 0 pass,
2 fail, 0 skipped, 0 todo. Preserve each complete TAP output byte-for-byte.

- [ ] **Step 3: Write boundary and hostile-reflection RED**

Add four Node 24 tests:

1. a real plain `spawnImpl` changes `process.versions.node` only after the
   real child returns, but returned metadata must remain the original version;
2. an options Proxy with a throwing `getPrototypeOf` trap must be rejected
   without trap execution or secret disclosure;
3. a function Proxy `spawnImpl` must be rejected without applying its trap;
4. `runtimeFamilyForVersion('20.0.0-..')` must throw.

Always restore process property descriptors in `finally`.

- [ ] **Step 4: Run boundary RED and preserve output**

Run:

```bash
npx --yes --package node@24.14.1 node --test --test-reporter=tap test-results/skills/red-contracts/writing-ai-requirements-v43-v42-boundary-red.test.mjs
```

Expected: 4 tests, 0 pass, 4 fail, 0 skipped, 0 todo, with evidence of spoofed
metadata, executed Proxy traps or leaked trap text, and malformed SemVer
acceptance.

- [ ] **Step 5: Bind RED evidence**

Create `writing-ai-requirements-v43-red.json` with exact commands, requested
and reported versions, counts, TAP file hashes and lengths, proxy trap counts,
the spoofed metadata value, malformed version, v42 seal identity, evaluator
attempts zero, and Task 5 false.

### Task 2: Write the failing v43 authority contract

**Files:**

- Create:
  `tests/contracts/writing-ai-requirements-v43-semantic-protocol.test.mjs`

- [ ] **Step 1: Write tests against the desired public API**

Import these not-yet-existing exports:

```js
CAPTURED_RUNTIME_VERSION
CAPTURED_EXEC_PATH
SEMANTIC_REPORTER_SOURCE
SEMANTIC_REPORTER_DATA_URL
SEMANTIC_REPORTER_RECORD
SEMANTIC_SNAPSHOT_RECORDS
strictNodeSemVer
attestCapturedRuntime
loadSealedSemanticSnapshot
verifyV43PredecessorSeals
replayVerifiedArchivedRedWithSemanticProtocol
replayAllVerifiedArchivedRedsWithSemanticProtocol
```

Cover the final seal, prototype evidence, RED evidence, reporter source and
data URL, strict SemVer, runtime attestation, stable snapshot loading, normal
default/private replays, exact ordered outcomes, fail-closed child lanes,
options reflection safety, global identity mutation, cleanup, hostile
environment isolation, protocol tampering, and final aggregate.

- [ ] **Step 2: Run the contract and verify correct failure**

Run:

```bash
node --test --test-reporter=tap tests/contracts/writing-ai-requirements-v43-semantic-protocol.test.mjs
```

Expected: module-not-found for
`tests/helpers/writing-ai-requirements-v43-semantic-protocol.mjs`. This is the
implementation RED, not a syntax or fixture error.

### Task 3: Create the three sealed semantic snapshots

**Files:**

- Create:
  `test-results/skills/snapshots/writing-ai-requirements-v43-v35-semantic.jsonl`
- Create:
  `test-results/skills/snapshots/writing-ai-requirements-v43-v36-semantic.jsonl`
- Create:
  `test-results/skills/snapshots/writing-ai-requirements-v43-v37-semantic.jsonl`

- [ ] **Step 1: Copy the prototype's exact canonical protocol bytes**

Write the complete ordered outcome line for every subtest. Each line has
exact key order `type`, `name`, `skip`, `todo` and one LF. v35 has 8 lines,
v36 has 10, and v37 has 20.

- [ ] **Step 2: Verify identities**

Run:

```bash
sha256sum test-results/skills/snapshots/writing-ai-requirements-v43-*-semantic.jsonl
wc -c test-results/skills/snapshots/writing-ai-requirements-v43-*-semantic.jsonl
```

Expected identities:

- v35:
  `7242e2067d5274c9c547fa81ee77d3088c1317980508df4e12bca5aefcd9af22`,
  883 bytes;
- v36:
  `d749256e9c8d8ffbc210607efd20772bf5135e9ca8b60d24ddaf26b940ebf0da`,
  1077 bytes;
- v37:
  `5762494d56e6126ada72434037d6506776583d449da95acd0c43b8553c6aa7ba`,
  2216 bytes.

### Task 4: Implement the minimal v43 helper

**Files:**

- Create:
  `tests/helpers/writing-ai-requirements-v43-semantic-protocol.mjs`
- Test:
  `tests/contracts/writing-ai-requirements-v43-semantic-protocol.test.mjs`

- [ ] **Step 1: Add module-captured identity and strict parser**

Capture `process.versions.node` and `process.execPath` in constants at module
initialization. Implement strict SemVer parsing with canonical numeric base
identifiers, nonempty prerelease/build identifiers, no leading zero in
numeric prerelease identifiers, and major `>=20`.

- [ ] **Step 2: Add uninjectable runtime attestation**

Use the imported real `spawnSync` and the captured executable to run
`--version` with the five-key environment, 10-second timeout, and 3 MiB
buffer. Require exact status, signal, stderr, and
`v${CAPTURED_RUNTIME_VERSION}\n` stdout.

- [ ] **Step 3: Add fixed reporter constants**

Embed the 555-byte audited source literal and derive the 982-byte percent
encoded data URL. Export fixed source/URL identity records. The source may
emit only canonical outcome and stdout/stderr JSONL records and may not
import another module.

- [ ] **Step 4: Add stable snapshot reads and v42 seal verification**

Use `O_NOFOLLOW`, stable metadata checks, root containment, full length,
SHA-256, and byte checks. Verify exactly 21 v42 records and delegate the
v41-v37 chain check to the immutable v42 helper.

- [ ] **Step 5: Add non-reflective options validation**

Reject options and function Proxies with `types.isProxy` before reflection or
invocation. Read only enumerable data descriptors for the two allowed keys.
Collapse Proxy, accessor, symbol, non-enumerable, unknown-key, and reflection
errors into fixed non-disclosing messages.

- [ ] **Step 6: Compose both child lanes through v39**

Attest before options validation. Load one archive snapshot without a version
selector. Pass a wrapper into v39, assert v39's executable/args/options, run
the TAP child and semantic child once each with the same plain `spawnImpl`,
validate the protocol result independently, then return TAP to v39. Require
both lanes and return only captured/attested runtime metadata.

- [ ] **Step 7: Run the contract**

Run:

```bash
node --test --test-reporter=tap tests/contracts/writing-ai-requirements-v43-semantic-protocol.test.mjs
```

Expected: all non-aggregate tests pass. The aggregate test alone fails because
`test-results/skills/writing-ai-requirements-v43.json` does not yet exist.

### Task 5: Complete adversarial contracts

**Files:**

- Modify only the new v43 contract and helper files.

- [ ] **Step 1: Test protocol mutations**

For every archive, mutate complete protocol bytes to cover extra, missing,
duplicate, reordered, wrong outcome/name, skip/todo changes, prefix, suffix,
stdout, stderr, whitespace, and arbitrary extra JSONL. Require full rejection.

- [ ] **Step 2: Test both child lanes independently**

Use a normal dispatcher function that identifies TAP versus semantic args.
Inject for each lane: error (`ETIMEDOUT` and `ENOBUFS` included), signal,
wrong status, stderr, non-string stdout, option mutation, and omitted call.
Require fixed rejection and cleanup.

- [ ] **Step 3: Test reflection and identity**

Verify options/function Proxy traps and getters remain at zero; errors contain
no hostile secret. Verify symbol, non-enumerable, accessor, and unknown keys
are rejected. After a plain callback mutates both process identity properties,
verify current-call metadata/executable remain captured; verify the next call
detects executable drift, then restore descriptors.

- [ ] **Step 4: Verify environment isolation**

Set hostile `NODE_OPTIONS` in the parent. Capture both child option objects and
assert their environment keys and values are exactly the five sealed keys,
timeout 10 seconds, max buffer 3 MiB, same copied cwd, and no hostile value.

### Task 6: Run the real 13-version matrix

**Files:**

- No new implementation files.

- [ ] **Step 1: Run every exact version**

Run every required version with this fixed loop:

```bash
for version in 20.0.0 20.10.0 20.20.2 21.0.0 21.7.3 22.0.0 22.23.2 23.0.0 23.11.1 24.0.0 24.14.1 25.0.0 25.9.0; do
  npx --yes --package "node@$version" node --test --test-reporter=tap tests/contracts/writing-ai-requirements-v43-semantic-protocol.test.mjs
done
```

Expected: identical total/pass counts, zero fail, skip, and todo. Record exact
requested, reported, and attested versions and the same three semantic hashes.

- [ ] **Step 2: Stop on semantic instability**

If any supported version lacks the data-URL reporter or emits different
semantic protocol bytes, stop before aggregate creation and report the real
evidence. Do not add a version table, fallback, or TAP normalization.

### Task 7: Bind aggregate and run repository verification

**Files:**

- Create: `test-results/skills/writing-ai-requirements-v43.json`
- Modify only the new v43 contract if aggregate assertions need final fixed
  counts.

- [ ] **Step 1: Run generator and targeted suite**

Run:

```bash
node scripts/generate-requirements-label-policy.mjs --check
node --test --test-reporter=tap \
  tests/contracts/writing-ai-requirements-v35-*.test.mjs \
  tests/contracts/writing-ai-requirements-v36-dead-export.test.mjs \
  tests/contracts/writing-ai-requirements-v36-evidence.test.mjs \
  tests/contracts/writing-ai-requirements-v36-frozen-matrix.test.mjs \
  tests/contracts/writing-ai-requirements-v36-own-key-policy.test.mjs \
  tests/contracts/writing-ai-requirements-v36-prestart-audit.test.mjs \
  tests/contracts/writing-ai-requirements-v36-replay-security.test.mjs \
  tests/contracts/writing-ai-requirements-v36-skill-own-key.test.mjs \
  tests/contracts/writing-ai-requirements-v3[7-9]-*.test.mjs \
  tests/contracts/writing-ai-requirements-v4[0-3]-*.test.mjs
```

Expected: generator exit zero; 179 targeted tests pass with zero fail,
skip, or todo.

- [ ] **Step 2: Run the full suite**

Run:

```bash
npm test
```

Expected: exactly five future Skill `ENOENT` failures
(`designing-ai-architecture`, `designing-ai-components`,
`designing-ai-implementation`, `designing-ai-tests`,
`planning-ai-execution`), zero unexpected failures, zero skip, zero todo.

- [ ] **Step 3: Create the aggregate**

Bind:

- v42 final seal and v41-v37 chain identities;
- reporter source and data URL identities;
- three semantic snapshot identities;
- prototype and RED evidence;
- helper and contract hashes and byte lengths;
- every exact runtime command with requested, reported, and attested version;
- contract, generator, targeted, and full counts;
- all v43 file hashes and byte lengths in chronological order;
- evaluator `required: false`, attempts `0`, and Task 5 false.

- [ ] **Step 4: Run fresh final verification**

Re-run the v43 contract, generator, targeted suite, full suite, and all v43
hash/length checks. Confirm no v31-v42 file changed. Report implementation
evidence only and wait for the same formal spec/quality review.
