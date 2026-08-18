# Writing AI Requirements v26 Atomic Semantics Design

## Goal

Replace Requirements schema 1.0 path-and-clause declarations and open-ended
natural-language authorization with a schema 2.0 protocol in which every machine
prose leaf carries one closed, field-valid semantic classification and exactly one
atomic clause.

The Markdown artifact envelope remains `schema_version: "1.0"` because it is the
Manifest transport protocol. The `## Machine Requirements` document advances to
`schema_version: "2.0"`. Current v26 accepts only the new machine protocol.
Historical v1 documents remain executable only through their immutable frozen
verifiers.

## Chosen Architecture

Use one closed `semanticText` shape:

```json
{
  "text": "The system reports one observable result",
  "semantic_classification": "product_behavior",
  "source_state": "approved",
  "source_refs": ["user:order-cancellation"]
}
```

Every prose-bearing field references a field-specific specialization of this
shape. JSON Schema directly constrains `semantic_classification`; the executable
validator repeats the same structural rule and adds security, atomicity,
cross-node, quality, and approval checks. There is no root
`semantic_declarations` collection, path lookup, clause lookup, normalization
identity key, or legacy adapter.

The rejected alternatives are:

1. Keep a declaration side table: this preserves two sources of truth and
   path/normalization disagreement.
2. Use one unrestricted classification enum everywhere: this permits invalid
   classifications such as a question labeled as product behavior.
3. Retain schema 1.0 compatibility in the current validator: this creates the
   adapter surface that v26 explicitly removes.

## Field Map

| Machine field | Shape | Allowed classification |
|---|---|---|
| `goals[]` | semantic leaf | `product_behavior`, `product_state`, `product_rule` |
| `non_goals[]` | semantic leaf | `non_goal` |
| `global_constraints[]` | semantic leaf | `product_rule`, `quality_claim` |
| `terminology[].definition` | semantic leaf | `definition` |
| `assumptions[].statement` | semantic leaf | `assumption` |
| `assumptions[].impact` | semantic leaf | `assumption_impact` |
| `blocking_questions[].question` | semantic leaf | `question` |
| `blocking_questions[].impact` | semantic leaf | `question_impact` |
| `requirements[].statement` | semantic leaf | `product_behavior`, `product_state`, `product_rule` |
| `requirements[].actor` | semantic leaf | `actor` |
| `requirements[].preconditions[]` | semantic leaf | `precondition` |
| `requirements[].trigger` | semantic leaf | `trigger` |
| `requirements[].outcomes[]` | semantic leaf | `outcome` |
| `requirements[].failure_behavior[]` | semantic leaf | `failure_behavior` |
| behavioral `constraints[].statement` | semantic leaf | `product_rule` |
| `acceptance[].given` | semantic leaf | `precondition` |
| `acceptance[].when` | semantic leaf | `trigger` |
| `acceptance[].then` | semantic leaf | `outcome` |
| quality `unit`, `load_unit` | semantic leaf | `measurement_unit` |
| quality `measurement_start`, `measurement_end` | semantic leaf | `measurement_boundary` |
| quality `population` | semantic leaf | `measurement_population` |

Identifiers, `term`, enum discriminators, numeric measurements, graph relations,
and strings inside `source_refs` are protocol metadata rather than machine prose
and remain scalar.

Parent objects no longer duplicate `source_state` or `source_refs`; provenance is
owned by each semantic leaf. Questions gain provenance and state on both their
question and impact leaves. Quality measurement descriptors also become
auditable leaves.

`architecture_choice` is not a legal Requirements classification. A missing,
extra, unknown, or field-incompatible classification is rejected by both Schema
and runtime.

## Atomic-Clause Contract

Each `text` is one semantic proposition. A leaf fails closed when it contains:

- semicolon, newline, carriage return, or colon separators;
- more than one sentence or an internal sentence terminator;
- contrast coordination such as `but`, `however`, `whereas`, `although`,
  `though`, or `yet`;
- conditional or temporal clause joins such as `if`, `unless`, `before`,
  `after`, `until`, `once`, or a subordinate `when`;
- an independent right-hand clause introduced by `and`.

Noun phrases and enum-like alternatives such as “an order and its requester” or
“accepted or rejected” remain legal. Multi-proposition content must be split
into array items or explicit structure nodes. Fields that used to be scalar are
objects; existing list fields already supply the split boundary.

The validator normalizes only for classification/security inspection, in this
strict order:

1. Unicode NFKC;
2. canonical redaction-marker mapping to `REDACTED`;
3. trim;
4. whitespace collapse.

Normalization never grants authorization or creates identity keys.

## Semantic and Security Validation

Classification is the auditable authorization boundary, not proof that the
content is safe. The validator still rejects:

- known technologies and explicit architecture or implementation roles,
  selections, targets, paths, endpoints, algorithms, components, storage, and
  messaging mechanisms;
- raw secrets and unsafe text surrounding canonical redaction markers;
- conditional or multi-clause prose;
- positive quality language without a compatible structured quality constraint
  or a measurable blocking question;
- field-incompatible classification, source state, source references, malformed
  dense arrays, duplicate IDs, and dangling `resolves` relations.

The main defense for arbitrary unseen technology is no longer casing, token
count, or a business-predicate vocabulary. Schema rejects unclassified prose.
If an author explicitly misclassifies an unknown technology, the decision is at
least visible and source-bound; the Skill forbids that action and requires
approved evidence. When a technology role is structurally explicit, runtime
rejects it regardless of the claimed product classification.

## Migration

The migration is intentionally breaking:

- delete `semantic_declarations` and all v24/v25 declaration adapters;
- mechanically convert every current fixture, sample, CLI input, evaluator
  resolver, and current test helper to semantic leaves;
- keep Manifest/frontmatter envelope version 1.0 and machine body version 2.0;
- make current schema and runtime reject every v1 body;
- preserve every v21-v25 immutable capture, evidence, snapshot, raw, result,
  invocation, request, and scenario byte;
- replay historical behavior only through stable frozen verifiers. Historical
  tests that depended on mutable current production must be replaced or routed
  to their captured verifier without mutating the captured files.

## RED and Evidence Protocol

Before any production modification:

1. Freeze exact v25 Skill, Schema, validator, helper, current matrix test, and
   the eight-module runtime closure.
2. Add an append-only v25 correction describing the five formal failures.
3. Create a stable data-URL RED verifier and test that replay the exact frozen
   bytes.
4. Demonstrate failures for 24 unknown-technology probes across seven fields and
   both runtimes, 98 adjacency cases per runtime, old v24/v25 declarations,
   missing classification, multi-clause leaves, marker-order normalization, and
   schema/runtime acceptance disagreement.
5. Record immutable test/TAP/correction/RED hashes, byte lengths, timestamps,
   exact counters, and nonzero RED exit.

After green:

- freeze exact ten v26 inputs and eight-module closure;
- expose only policy 26, with versions 2–25 failing closed;
- load the v26 verifier from stable bytes through a Buffer-backed data URL;
- execute both current and actual frozen matrices with explicit call counts;
- run prestart audit, one context-free evaluator attempt, O_NOFOLLOW/TOCTOU and
  decoy checks, exact-five lifecycle, and two full suites;
- accept only the five future-Skill ENOENT failures.

## Skill Contract

`writing-ai-requirements/SKILL.md` remains runtime-neutral and at most 700 words.
It teaches Codex, Claude, and Gemini to:

- emit machine schema 2.0 semantic leaves;
- choose only the field-permitted classification;
- split every independent proposition into its own node;
- never label a technology, mechanism, runtime, datastore, transport, or code
  structure as product semantics;
- require approved source evidence for product decisions;
- preserve unknowns as assumptions or blocking questions rather than inventing
  implementation details.

