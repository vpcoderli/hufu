# Writing AI Requirements v34 quality hardening

## Decision

Machine schema 3.7 preserves the v33 semantic model and closes three
availability/integrity gaps. The exact v33 evaluator evidence and snapshots
remain immutable; v34 receives a new frozen authority and evaluator.

## Bounded hostile-container inspection

`ordinaryArraySnapshot` first proves an ordinary Array, reads its ordinary
`length` descriptor, rejects lengths above 10,000, obtains `Reflect.ownKeys`
once, and requires exactly `length + 1` keys. It then checks `length` and every
numeric index with own data descriptors. It never constructs an
attacker-length expected-key array. Object maps also reject more than 10,000
entries before validation.

A 32 MiB heap child using `new Array(100000000)` must return the ordinary dense
array diagnostic without a fatal process error.

## Bounded raw Machine JSON

Before allocating parsed containers, the strict parser enforces:

- Machine JSON UTF-8 bytes: at most 1,048,576;
- nesting depth: at most 64 containers;
- parsed values: at most 50,000 nodes;
- entries in one object or array: at most 10,000.

Each limit has one fixed non-leaking diagnostic. Duplicate-key and generic
syntax diagnostics remain unchanged. Limits are deterministic and apply before
the prohibited allocation or recursion.

## Closed blocker resolution

Runtime graph audit builds a resolvable set from the sole current Requirement
ID and the keys of the assumptions map. Every
`blocking_questions.*.resolves` ID must occur in that set exactly once.
Current Requirement and existing assumption targets pass; dangling and
duplicate targets fail. This is intentionally runtime graph validation beyond
local JSON Schema.

## Strict generated policy

The authoritative v34 policy is read with decoded duplicate-key rejection.
Policy root keys and every verb override entry are exact closed sets. All
top-level alias/base arrays and the third-person, past, and gerund override
arrays are nonempty; `additional` is an array and may be empty. Overrides for
unknown bases and unknown/typo override fields fail.

The generator validates every derived verb group and requires audited
overrides for reviewed exceptional forms, including `admit`. It exports pure
parse/validate/generate functions and accepts `--policy <path>` with both
`--check` and `--write`, so temporary-policy tests can prove duplicate,
unknown-key, empty-array, typo, new-verb, technology, and secret behavior.
Production `--check` uses the same strict path.

## Frozen authority

The runtime policy remains embedded, preserving exactly eight runtime modules.
v34 freezes exactly ten production inputs. Policy and generator remain exactly
two separately bound generation sources.
