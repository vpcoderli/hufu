# writing-ai-requirements v36 archived RED and own-key design

## Status and scope

This append-only successor repairs two v35 review findings without changing
any v35 raw output, result, aggregate, snapshot, invocation, or frozen runtime
record. Machine Requirements remains schema 3.7 under frontmatter schema 1.0.
The v36 work has two boundaries:

1. make the genuine v35 preproduction RED independently executable from a
   final archive location; and
2. close every policy-object own-key and descriptor bypass before reading
   policy values.

No morphology inference, open vocabulary, runtime adapter change, artifact
shape change, or historical evidence rewrite is in scope.

## Decision: self-contained mirrored RED closure

The v35 test snapshot is byte-valid but not executable at its archive path:
its `../../scripts` import resolves outside the captured files. v36 will add a
minimal mirrored package closure whose paths preserve the original test's
relative imports:

```text
writing-ai-requirements-v36-v35-red-closure/
  tests/contracts/writing-ai-requirements-v35-production-red.test.mjs
  scripts/generate-requirements-label-policy.mjs
  policies/requirements-label-policy-v34.json
  lib/{requirements,frontmatter,project-profile}.mjs
  test-results/skills/{raw,results,snapshots,...}
```

The closure contains only bytes required by the original eight tests:

- the exact immutable v35 RED test;
- the exact v35-captured preproduction v34 generator and policy;
- the exact v34 parser and its two imports;
- the v34 raw, result, aggregate, frozen-runtime record, ten frozen inputs,
  and replay verifier read by the historical-identity control.

The copied test remains byte-identical and runs unchanged. It cannot resolve
the current package generator, current policy, or current runtime because its
package root and every relative import terminate inside the archive closure.

A v36 manifest records every closure-relative path, SHA-256, and byte length.
A normal passing contract verifies the manifest is complete and unique,
asserts the archived test/generator/policy match their original capture
identities, rejects any import escape or current-production reference, runs
the archived test with Node, parses its TAP, and requires exactly:

- 8 tests;
- 5 pass;
- 3 fail;
- 0 skipped or todo;
- only the missing-override `stop`, `run`, and `plan` tests fail.

The contract treats subprocess exit status 1 as the expected RED outcome.
Module-resolution errors, missing files, different counts, or different
failing test names are contract failures. A v36 successor correction binds
the original v35 RED record, immutable source/TAP, and the new closure
manifest rather than editing any v35 file.

## Decision: exact own keys before values

Policy objects are JSON-shaped security inputs, not general JavaScript
objects. Validation will use one descriptor-safe helper for the policy root,
the complete override map, and each individual override.

For each object the helper will:

1. require a non-null, non-array object whose prototype is exactly
   `Object.prototype`;
2. obtain keys with `Reflect.ownKeys`;
3. reject every symbol and require exact equality with the expected string
   key set;
4. obtain own property descriptors without evaluating values;
5. require every expected property to be an enumerable data descriptor; and
6. return descriptor values only after all keys and descriptors pass.

The root expects the nine policy keys. The override map expects exactly the
reviewed verb bases. Each override expects exactly
`third_person_singular`, `past`, `gerund`, and `additional`. Validation then
iterates the reviewed bases and reads each override from the already-checked
descriptor map. Security decisions must not use `Object.keys`,
`Object.entries`, property getters, or bracket reads before closure.

Frozen ordinary data objects remain valid even when non-writable or
non-configurable; enumerability and data-descriptor shape are the relevant
JSON boundary.

## Error and leakage behavior

Unknown, missing, symbol, non-enumerable, or accessor-backed properties fail
with fixed structural error classes. No accessor is invoked, and errors do
not stringify hostile keys or values. Existing valid-policy and explicit
morphology behavior remains unchanged.

## Strict TDD and immutable RED

Before production changes, a v36 hostile-property test will exercise the
current generator through ten cases:

- one ordinary current-policy control;
- non-enumerable unknown and symbol keys at the policy root;
- an accessor-backed required root field;
- non-enumerable unknown and symbol keys on the override map;
- an accessor-backed reviewed-base override;
- non-enumerable unknown and symbol keys on one override; and
- an accessor-backed required override field.

Each accessor case asserts zero getter calls. Current v35 production is
expected to produce exactly 10 tests, 1 pass, and 9 fail for the intended
bypass reason. The test, v35 pre-fix generator/policy, parser dependencies,
TAP, and RED record will be frozen into a second final archive closure before
implementation. The archived RED must reproduce 10/1/9 from its final path.

Only after both historical replay and hostile-property RED identities are
frozen may production advance to policy v36. GREEN requires the active hostile
suite to pass, both archived RED suites to retain their recorded outcomes, the
generator check to pass, current frozen authority to expose only v36, and all
historical v25-v35 authorities and v34/v35 evaluator evidence to remain
byte-identical.

## Acceptance

v36 is acceptable only when:

- the archived v35 RED replays as 8/5/3 without current production inputs;
- the archived v36 hostile RED replays as 10/1/9 from its final path;
- a passing contract parses and asserts both RED outcomes;
- every policy layer rejects hidden, symbol, and accessor properties without
  invoking getters;
- valid explicit morphology and generated output remain deterministic;
- v35 raw/result/aggregate/snapshots are unchanged; and
- the later frozen evaluator flow uses one fresh attempt with the established
  prestart, exact-five lifecycle, evidence, and full-suite gates.
