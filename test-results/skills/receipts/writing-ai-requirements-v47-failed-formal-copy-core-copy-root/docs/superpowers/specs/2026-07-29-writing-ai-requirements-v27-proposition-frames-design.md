# Writing AI Requirements v27 Proposition Frames

## Decision

Machine Requirements schema 3.0 contains no authoritative natural-language
sentence. Every former prose position becomes a closed proposition frame or an
existing closed scalar. Natural-language summaries may appear only outside the
Machine Requirements block and are explicitly non-authoritative.

The frontmatter and Manifest envelopes remain schema 1.0. Current validation
accepts only machine schema 3.0. Historical v1 and v2 artifacts execute only
through their frozen version runtimes.

## Frame

Every semantic frame has exactly:

```json
{
  "semantic_classification": "outcome",
  "subject": {
    "concept_kind": "domain_entity",
    "tokens": [{"kind": "lexeme", "value": "cancellation_request"}]
  },
  "predicate": {"lemma": "produces", "polarity": "positive"},
  "object": {
    "concept_kind": "outcome",
    "tokens": [{"kind": "lexeme", "value": "cancellation_result"}]
  },
  "qualifiers": [],
  "source_state": "approved",
  "source_refs": ["user:request"]
}
```

Lexemes use lowercase ASCII snake case, contain no whitespace or punctuation,
and exclude logical, contrast, temporal, and conditional connector words.
Predicate lemmas use the same single-lexeme grammar. A canonical redaction is
not text: it is the closed token
`{"kind":"redaction","reason":"bearer_token"}` with a closed reason enum.
`source_refs` remain opaque provenance strings and never contribute semantics.

Requirements concepts use a closed enum:
`actor`, `domain_entity`, `state`, `event`, `metric`, `value`, `rule`,
`request`, `outcome`, `quality_attribute`, `unknown`, and `redaction`.
The general concept-kind vocabulary also names `external_system` and
`technology`, but Requirements frames reject both. Architecture-binding and
implementation predicate lemmas are denied. Known technology detection remains
a secondary lowercase-token check; capitalization and word count have no
decision role.

Qualifiers are a closed tagged union:

- `scope`: one Requirements concept;
- `cardinality`: closed operator plus finite numeric value;
- `comparison`: closed operator plus finite numeric value and unit concept;
- `condition_ref`: one stable requirement or assumption ID;
- `temporal_ref`: closed temporal relation plus one stable requirement ID.

No qualifier accepts a sentence or arbitrary relation string.

## Field Mapping

| Former prose position | Classification | Structural restriction |
|---|---|---|
| goals | `product_behavior\|product_state\|product_rule` | non-technology subject/object; no quality attribute |
| non_goals | `non_goal` | negative polarity |
| global_constraints | `product_rule\|quality_claim` | quality claim requires a `quality_attribute` object |
| terminology.definition | `definition` | predicate lemma `defines`; no quality attribute |
| assumptions.statement | `assumption` | source `assumed\|unknown` |
| assumptions.impact | `assumption_impact` | source `assumed\|unknown` |
| blocking_questions.question | `question` | predicate `requires_resolution`; source `unknown`; unknown object |
| blocking_questions.impact | `question_impact` | source `unknown` |
| requirement.statement | `product_behavior\|product_state\|product_rule` | no quality attribute |
| requirement.actor | `actor` | actor subject; predicate `acts_as` |
| requirement.preconditions | `precondition` | non-technology concepts |
| requirement.trigger | `trigger` | actor/event/request subject |
| requirement.outcomes | `outcome` | outcome/state/value object |
| requirement.failure_behavior | `failure_behavior` | outcome/state object |
| behavioral constraint statement | `product_rule` | rule object |
| acceptance.given | `precondition` | non-technology concepts |
| acceptance.when | `trigger` | actor/event/request subject |
| acceptance.then | `outcome` | outcome/state/value object |
| quality unit | `measurement_unit` | metric subject; value object |
| quality measurement start/end | `measurement_boundary` | event subject; metric object |
| quality load unit | `measurement_unit` | metric subject; value object |
| quality population | `measurement_population` | request/event/domain subject; metric object |

The 21 classification test selectors treat both measurement boundaries as one
field class and both measurement-unit positions as one field class, matching
the established matrix grain.

## Quality and Safety

An affirmative `quality_claim` structurally names one canonical
`quality_attribute` token, and runtime validation requires a matching quality
constraint on the sole requirement. Quality-reserved tokens are rejected in
actor, definition, assumption, question, ordinary behavior, and measurement
descriptor frames. A quality constraint keeps numeric threshold, load,
percentile, and operators; all former descriptor strings become typed frames.

Every string, lexeme, redaction reason, and provenance reference passes secret
sanitization. Schema and runtime accept the same closed redaction-token shape.
There is no marker parsing, sentence atomicity regex, CamelCase classifier,
open-predicate authorization, or semantic side table in the current runtime.

## Historical and Evidence Boundary

The mutable helper authorizes only v27; v2-v26 fail closed. v25 and v26 matrices
load their saved verifier bytes through stable descriptor reads and base64 data
URLs. The v26 RED path-drift defect receives an append-only correction and an
independent original-cause replay. v27 freezes the current v26 helper, RED test,
ten production snapshots, verifier, and stdout before production changes.

The v27 verifier must survive a hostile mutable-helper decoy, path replacement,
and descriptor-time mutation. Prestart binds exactly ten inputs and an
eight-module runtime closure, authorizes only v27, and permits one fresh
evaluator attempt.
