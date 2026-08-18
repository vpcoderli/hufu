# writing-ai-requirements v31 Strict JSON and Fixed Label Design

## Status and goal

Approved on 2026-07-29. v31 closes two authority gaps in Machine
Requirements: raw JSON duplicate keys that disappear before validation, and
catalog labels whose array metadata permits more than one visible meaning.
Frontmatter remains schema 1.0. Machine Requirements becomes schema 3.4.

v31 preserves the v30 catalog, graph resolution, correlated sources,
identity-keyed maps, local quality, descriptor hardening, artifact helper,
approval, routing, stable-loader security, and exact 10-input/8-module replay.

## Selected architecture

The selected JSON implementation is a complete recursive-descent parser inside
`lib/requirements.mjs`. It does not add a ninth runtime module. A duplicate
scanner followed by `JSON.parse` was rejected because two grammars could drift.
A third-party parser was rejected because it would add mutable dependency and
replay surfaces.

The selected label is one closed object:

```json
{"modifier": "cancellation", "head": "request"}
```

`modifier` is either `null` or one safe token. `head` is one safe token.
The head position denotes a noun; the optional modifier denotes a noun or
adjective. An array does not express those roles, while one slug cannot expose
the combinations that require safety review.

## Strict JSON grammar and duplicate audit

`parseRequirements` extracts the sole fenced JSON payload and calls the strict
parser. Every other Requirements path calls `parseRequirements`, including
`assertValidRequirementsSource`, `assertValidRequirementsArtifactSource`,
approval readiness, and CLI registration.

The parser accepts only JSON whitespace and the complete JSON grammar:

- object, array, string, number, `true`, `false`, and `null`;
- number grammar
  `-?(0|[1-9][0-9]*)(\.[0-9]+)?([eE][+-]?[0-9]+)?`;
- string escapes `"`, `\`, `/`, `b`, `f`, `n`, `r`, `t`, and exactly four
  hexadecimal digits after `u`;
- exactly one top-level value followed only by JSON whitespace.

Each object owns a fresh set of decoded keys. The parser decodes a key before
checking the set, so `"head"` and `"he\u0061d"` are identical. It rejects the
second occurrence before parsing its value. The public duplicate error is
exactly `Machine Requirements JSON contains a duplicate object key`; it never
contains the key or either value. Other syntax errors use the existing fixed
invalid-JSON message.

Escaped and raw Unicode must be scalar-valid. A high surrogate must be
immediately paired with a low surrogate in the same representation; a lone
high or low surrogate is invalid. Illegal or incomplete Unicode escapes,
leading-zero numbers, incomplete literals, and trailing junk are invalid.

Objects are ordinary `Object.prototype` objects. Properties are installed
with `Object.defineProperty` using enumerable, configurable, writable data
descriptors. Therefore `__proto__` and `constructor` are ordinary own keys,
cannot mutate the prototype, and participate in the same duplicate rule.
Arrays are dense ordinary arrays constructed by `push`.

Positive parser tests cover escaped quotes, Unicode scalars, arrays, signed
fractional exponent numbers, literals, `__proto__`, and `constructor`.
Negative tests cover duplicates at root, catalog, terminology, source, and
nested levels; secret-first/valid-last overwrite attempts; escaped-equivalent
keys; invalid escapes; unpaired surrogates; leading zeros; and trailing junk.

## Fixed canonical label

Every catalog entry keeps exactly `concept_kind`, `canonical_label`,
`source_state`, and `source_refs`. `canonical_label` now has exactly:

```json
{
  "modifier": "cancellation",
  "head": "request"
}
```

Both non-null tokens match `^[a-z][a-z0-9]{0,31}$`. Schema and runtime share a
reviewed deny set containing:

- grammar and condition connectors;
- Machine predicate lemmas and common verb forms, including `delete` and
  `deletes`;
- reviewed technology aliases and components, including `rabbit`, `mq`,
  `node`, `js`, and the v30 technology list;
- credential or secret prefixes including `bearer`, `authorization`, `token`,
  `secret`, `password`, `passwd`, `credential`, `private`, `ssh`, `sk`, and
  `pk`.

The deny boundary is deliberately conservative. A legitimate domain noun that
collides with a reviewed technology component or secret prefix must use a
different approved noun phrase. This trades label breadth for replayable
safety and is not a claim that a finite deny set detects all future terms.

The exact two fields make a three-token label such as
`customer deletes order` structurally impossible. `rabbit` plus `mq` fails
because both components are denied. `bearer` plus `abcd` fails at the
modifier.

Runtime additionally constructs the visible-space, underscore, and compact
forms of `modifier` plus `head`. It runs every form through `sanitizeStream`
and a reviewed known-technology form scan. This closes split aliases and
credential shapes without changing the Schema/runtime layering: local
serialized rules stay in parity; graph existence and role resolution remain
runtime-only.

## Visible-label uniqueness

The only uniqueness key is the normalized visible phrase:

```text
modifier == null ? head : modifier + " " + head
```

Tokens are already lowercase ASCII, and the final key is trimmed once.
Concept kind, source state, source references, catalog ID, and all other
metadata are excluded. Two IDs that both visibly mean `customer` are
duplicates even when their kind or provenance differs.

Catalog entries must still be referenced, prefixes must match kinds, every
reference must exist and resolve to an allowed role, and every source identity
must correlate with its kind.

## Stable historical correction and RED

The v30 production RED test bound live Skill, Schema, and validator paths. Its
saved TAP is a valid historical observation, but replay after v30 production
advancement fails identity checks and adds hook noise. v31 appends a correction
without changing the original test, TAP, or record.

A rebound snapshot binds the exact v29 Skill, Schema, validator, ten inputs,
eight runtime modules, replay verifier, v30 helper, contracts, and design
bytes that governed the original observation. It imports verified bytes only
through data URLs and reproduces the original six semantic tests with exactly
two passes and four failures.

Before production changes, v31 freezes exact v30 Skill, Schema, validator,
helper, ten inputs, eight modules, and verifier. The immutable v31 RED covers:

1. raw duplicate keys at every required nesting and entry point;
2. escaped-equivalent keys and non-leaking duplicate diagnostics;
3. complete strict grammar, Unicode, prototype-name, and junk boundaries;
4. the fixed label object and the three required unsafe-label cases;
5. visible-label uniqueness independent of old lexical metadata;
6. the corrected v30 RED rebound and exact-v30 identity drift protection.

Tests must be observed failing for the missing v31 behavior before production
or Skill edits.

## Skill and completion evidence

The Skill remains cross-runtime: the core contract is shared, while
Codex/Claude/Gemini adapters translate invocation only. It teaches strict raw
JSON, no duplicate keys, schema 3.4, fixed labels, conservative deny
boundaries, graph validation, local quality, and write-register-validate-route
in no more than 700 words.

Completion requires current-only v31 replay authority, immutable v25-v30
verifiers with only their own historical authority, exact 10 frozen inputs and
8 runtime modules, one fresh `fork_turns: "none"` evaluator, five separate
simulated Requirements artifacts, full frozen lifecycle replay, zero
skip/todo, and only the five planned future-Skill `ENOENT` failures.
