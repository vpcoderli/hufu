# writing-ai-requirements v32 Canonical String Design

## Status and goal

v32 closes two v31 semantic failures without changing the strict JSON parser,
catalog graph, source correlation, maps, local quality, artifact helper,
approval, routing, or stable replay architecture. Machine Requirements becomes
schema 3.5. Frontmatter remains schema 1.0.

## Canonical label

`canonical_label` is one canonical string:

```json
"cancellation_request"
```

It matches:

```text
^[a-z][a-z0-9]{0,31}(?:_[a-z][a-z0-9]{0,31})?$
```

It therefore has one or two lowercase ASCII segments and no composable
`modifier`, `head`, `tokens`, or `lexical_class` fields. The string is both the
visible identity and the global uniqueness key.

## Schema safety boundary

Schema applies two negative patterns to the complete string:

1. a segment pattern rejects reviewed grammar/connectors, predicate verbs and
   common base/inflected forms, secret prefixes/families, and known technology
   forms/aliases when either segment equals one;
2. a compact pattern permits an optional underscore between every character
   of each reviewed word and rejects the whole label when removing the single
   allowed underscore reconstructs that word.

The compact pattern closes `pro_duces`, `bear_er`, `to_ken`, `pri_vate`, and
technology splits such as `post_gres`. The segment pattern closes
`customer_produce` and `authorization_policy`. Both are regular expressions
without lookaround so Draft 2020-12 implementations share the boundary.

## Runtime safety boundary

Runtime constructs exactly three forms from the canonical string:

- raw underscore form;
- underscore-to-space form;
- underscore-removed compact form.

Every form executes `sanitizeStream` plus reviewed technology, verb, and
secret-prefix scans. Grammar/connectors are checked at the segment boundary.
Schema is the serialized local contract; runtime repeats it defensively and
retains graph-only existence, role, reference, and uniqueness validation.

## History and RED

The v31 raw/result/aggregate remain immutable. An append-only correction binds
their exact identities and marks the evaluator semantically failed because its
third artifact contains three `authorization` modifiers.

Before production edits, v32 freezes exact v31 bytes. Its immutable RED covers
the six formal attacks:

1. `authorization/policy`;
2. `customer/produce`;
3. `pro/duces`;
4. `bear/er`;
5. `to/ken`;
6. `pri/vate`.

Each attack is observed accepted by the v31 Schema, pre-production current
runtime, and true frozen v31 runtime. The same three layers accept the
contaminated evaluator artifact. Strict duplicate-key parsing remains green.

## Completion

v32 completion requires schema 3.5, current-only v32 replay authority, immutable
v25-v31 historical verifiers, exact ten frozen inputs and eight runtime
modules, one fresh `fork_turns: "none"` evaluator, five clean artifacts,
zero skip/todo, and only the five planned future-Skill `ENOENT` failures.
