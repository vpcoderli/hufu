# writing-ai-requirements v29 Opaque-ID Design

## Status and goal

Approved on 2026-07-29. v29 replaces semantic names inside Machine
Requirements with fixed-width opaque identifiers and removes every
cross-instance rule that JSON Schema cannot decide locally. Frontmatter stays
schema 1.0; the Machine Requirements schema becomes 3.2.

The protocol must make phrase assembly, technology aliases, secret payloads,
unmatched quality claims, duplicate quality matches, duplicate quality claims,
and dangling qualifier references structurally unrepresentable. JSON Schema
and runtime apply the same serialized-data rules. Runtime alone additionally
closes JavaScript prototypes, descriptors, symbols, and sparse arrays.

## Alternatives

The selected design uses opaque IDs and local composition. Continuing a
phrase/technology/secret blacklist was rejected because aliases are
unbounded. A Machine-local concept registry was rejected because definition
resolution would recreate Schema/runtime cross-instance divergence.

## Closed string grammar

Every Machine JSON string is either an enum or an ordinary-ASCII,
exact-width ID:

| Value | Pattern |
|---|---|
| concept | `^CPT-[0-9]{6}$` |
| source | `^SRC-[0-9]{6}$` |
| term | `^TRM-[0-9]{6}$` |
| quality | `^QLT-[0-9]{6}$` |
| requirement | `^REQ-[A-Z]{3}-[0-9]{3}$` |
| assumption | `^ASM-[A-Z]{3}-[0-9]{3}$` |
| question | `^BQ-[A-Z]{3}-[0-9]{3}$` |

Patterns contain only literal ASCII uppercase prefixes, hyphens, ASCII
namespace letters, and ASCII digits. REQ/ASM/BQ retain the Manifest-compatible
three-letter namespace as an exact-width identifier; every other identifier
uses six digits. They neither normalize Unicode nor accept Unicode character
classes.
There is no `name`, `label`, `text`, `display_text`, token array, free
source reference, or natural-language leaf in the Machine block. Human
explanations may appear only outside the authoritative Machine block.

A concept reference is exactly:

```json
{"concept_kind":"request","concept_id":"CPT-000001"}
```

`concept_kind` is one of `actor`, `domain_entity`, `state`, `event`, `metric`,
`value`, `rule`, `request`, `outcome`, `unknown`, or `redaction`.
`quality_attribute` is not a concept kind. Redaction uses the same opaque
identity shape and remains distinguishable only by `concept_kind`.

`source_refs` is a nonempty array of closed objects:

```json
{"kind":"scenario","source_id":"SRC-000001"}
```

`kind` is `observed`, `approved`, `scenario`, or `profile`; both the source
object and its containing array reject extras, accessors, sparse elements,
and non-ordinary runtime containers.

Terminology is `{term_id,definition}`. It carries no authoritative human term
inside Machine JSON.

Because all remaining strings are closed enums or safe IDs, `sk-proj`, `ghp`,
`xoxb`, `AKIA`, Basic/Bearer credentials, PEM, JWT, URI credentials, and
their case or multiline variants have no valid Machine location. Schema and
runtime need no divergent general-purpose secret regex.

## Frames and definitions

The seven-key proposition frame remains:

```json
{
  "semantic_classification":"product_behavior",
  "subject":{"concept_kind":"request","concept_id":"CPT-000001"},
  "predicate":{"lemma":"produces","polarity":"positive"},
  "object":{"concept_kind":"outcome","concept_id":"CPT-000002"},
  "qualifiers":[],
  "source_state":"approved",
  "source_refs":[{"kind":"scenario","source_id":"SRC-000001"}]
}
```

Each of the 21 positions keeps its v28 field-local classification, concept
roles, predicate, polarity, and source-state rule. Predicates remain enums.

Definition subject and object kinds are exactly `domain_entity`, `state`,
`event`, `metric`, `value`, `rule`, `request`, `outcome`, or `unknown`.
`quality_attribute` is explicitly absent. An append-only v28 amendment binds
the erroneous v28 design-table row to the already-correct v28 Schema/runtime;
no v28 capture, aggregate, frozen record, or evaluator evidence is changed.

## Qualifiers without references

`condition_ref` and `temporal_ref` are deleted.

A condition qualifier owns its complete condition:

```json
{
  "qualifier_kind":"condition",
  "relation":"if",
  "condition":{
    "subject":{"concept_kind":"state","concept_id":"CPT-000003"},
    "operator":"is",
    "object":{"concept_kind":"state","concept_id":"CPT-000004"}
  }
}
```

`relation` is `if` or `unless`; `operator` is `is` or `is_not`.

A temporal qualifier owns its event:

```json
{
  "qualifier_kind":"temporal",
  "relation":"after",
  "event":{"concept_kind":"event","concept_id":"CPT-000005"}
}
```

`relation` is `before`, `after`, `during`, or `until`. Scope uses one concept
ref, cardinality uses enum plus number, and comparison uses enum, number, and
a closed unit enum. No qualifier has an ID reference, so runtime performs no
dangling-reference validation that Schema cannot reproduce.

## Locally complete quality

Quality is not a global claim and not a member of `constraints`. Every
Requirement has a required `quality` property whose value is either `null` or
one closed quality node:

```json
{
  "quality_id":"QLT-000001",
  "target":{"concept_kind":"outcome","concept_id":"CPT-000002"},
  "attribute":"response_time",
  "operator":"<=",
  "threshold":250,
  "unit":"milliseconds",
  "measurement":{
    "start_event":{"concept_kind":"event","concept_id":"CPT-000006"},
    "end_event":{"concept_kind":"event","concept_id":"CPT-000007"},
    "load_value":100,
    "load_unit":"requests_per_second",
    "population":{"concept_kind":"request","concept_id":"CPT-000001"},
    "percentile":95
  },
  "source_state":"approved",
  "source_refs":[{"kind":"scenario","source_id":"SRC-000001"}]
}
```

The attribute and its single measurement are inseparable. Arrays of quality
claims or measurements are invalid, and legacy independent quality frames or
constraints are invalid. `quality: null` and one node have identical
Schema/runtime acceptance. Multiple quality attributes require separate
Requirement artifacts, each containing one Requirement and at most one
quality node.

## Runtime parity and hardening

Runtime mirrors Schema 3.2 keys, patterns, enums, per-position rules, embedded
qualifiers, and quality union. It does not add concept-ID resolution,
uniqueness, or dangling checks. Opaque IDs represent identity only.

Runtime additionally requires exact `Object.prototype`/`Array.prototype`,
own default data descriptors, `Reflect.ownKeys` closure, ordinary dense arrays,
and ordinary length. This boundary is explicitly runtime-only.

## TDD and evidence

Before production changes, an immutable exact-v28 test stable-loads the v28
verifier and exact 10-input/8-module bundle by O_NOFOLLOW descriptor and data
URL. It records Schema/current/true-frozen outcomes for:

- 12 phrase and technology-alias symbols;
- 7 secret families placed in Machine strings;
- unmatched quality, duplicate measurement match, and duplicate claim;
- three dangling condition/temporal references;
- definition subject/object quality cases plus the erroneous v28 design row.

v29 then inherits the v28 formal 15, 66/36 field-position matrix, 84 qualifier
cases, 19 descriptor attacks, and 28 redaction cases. The stable v29 matrix
imports no mutable validator/helper. The mutable helper exposes only v29;
v25-v28 retain only their own immutable verifier authority.

Completion requires exact10/8, one `fork_turns: none` evaluator, exact-five
simulation/lifecycle replay, Skill at most 700 words and cross-model wording,
zero skip/todo, and only the five planned future-Skill ENOENT failures in the
controlled full suite.
