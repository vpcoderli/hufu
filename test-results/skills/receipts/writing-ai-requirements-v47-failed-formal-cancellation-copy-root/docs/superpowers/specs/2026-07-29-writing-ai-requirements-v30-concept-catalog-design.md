# writing-ai-requirements v30 Authoritative Concept Catalog Design

## Status and goal

Approved on 2026-07-29. v30 gives AI coding agents machine-readable concept
meaning without returning to free prose, phrase assembly, or duplicated
kind/label references. Frontmatter remains schema 1.0. Machine Requirements
becomes schema 3.3.

The authoritative Machine layer has two deliberately different validation
boundaries:

1. JSON Schema decides closed structure, ID grammar, prefix/kind correlation,
   label token safety, local enums, and local cardinality.
2. `lib/requirements.mjs` first enforces the same structural contract, then
   performs required graph-semantic resolution: every concept reference
   exists, resolves to an allowed field kind, has one unambiguous catalog
   meaning, and every catalog entry is used.

A dangling but well-shaped reference therefore passes Schema structure and
fails runtime graph validation by design. The contract never describes that
case as Schema/runtime parity. Valid artifacts must pass both layers.

## Alternatives and selection

The selected design uses one artifact-local authoritative catalog plus
single-ID references.

- Repeating `{kind,label}` at every use was rejected because duplicates can
  conflict and increase the semantic surface in all 21 frame positions.
- Keeping meaning only in Human Summary was rejected because coding agents
  could not resolve opaque IDs from the authoritative Machine block.
- An external registry was rejected because replay and cross-runtime behavior
  would depend on mutable state outside the artifact.

Catalog entries may not be unused. This prevents an otherwise valid artifact
from carrying unreviewed labels that do not participate in its behavior.
Runtime also rejects two catalog IDs with the same canonical label sequence,
even if their kinds differ. One label therefore identifies one artifact-local
meaning.

## Root and identity maps

The exact Machine root keys are:

`schema_version`, `artifact_type`, `concept_catalog`, `goals`, `non_goals`,
`global_constraints`, `terminology`, `assumptions`, `blocking_questions`, and
`requirements`.

`requirements` is an array of exactly one Requirement because one artifact
represents one independently verifiable behavior. The other identity-bearing
collections are objects whose keys are their identities:

- `concept_catalog`: one or more kind-specific concept IDs;
- `terminology`: `TRM-[0-9]{6}` keys;
- `assumptions`: `ASM-[A-Z]{3}-[0-9]{3}` keys;
- `blocking_questions`: `BQ-[A-Z]{3}-[0-9]{3}` keys.

Empty terminology, assumption, and question maps are `{}`. Map values never
repeat their key as another ID property. A parsed JSON object cannot contain
two live values for the same identity.

Concept IDs encode kind, not meaning:

| Concept kind | ID |
|---|---|
| actor | `ACT-[0-9]{6}` |
| domain_entity | `ENT-[0-9]{6}` |
| state | `STA-[0-9]{6}` |
| event | `EVT-[0-9]{6}` |
| metric | `MET-[0-9]{6}` |
| value | `VAL-[0-9]{6}` |
| rule | `RUL-[0-9]{6}` |
| request | `RQS-[0-9]{6}` |
| outcome | `OUT-[0-9]{6}` |
| unknown | `UNK-[0-9]{6}` |
| redaction | `RDX-[0-9]{6}` |

Schema uses one `patternProperties` branch per prefix. Each branch fixes the
matching value's `concept_kind` with `const`; `additionalProperties: false`
closes the map. Runtime independently enforces the same prefix/kind mapping.

## Authoritative catalog labels

Each catalog value is exactly:

```json
{
  "concept_kind": "request",
  "canonical_label": [
    {"lexeme": "cancellation", "lexical_class": "noun"},
    {"lexeme": "request", "lexical_class": "noun"}
  ],
  "source_state": "approved",
  "source_refs": [
    {"kind": "scenario", "source_id": "SCN-000001"}
  ]
}
```

`canonical_label` is an array of one through six closed lexical items. Each
item has exactly `lexeme` and `lexical_class`. A lexeme is one lowercase ASCII
token matching `^[a-z][a-z0-9]{0,31}$`; underscores, whitespace, punctuation,
Unicode, and normalization variants are invalid. `lexical_class` is exactly
`noun` or `adjective`.

The shared Schema/runtime forbidden lexeme set contains:

- grammar and condition connectors such as `and`, `or`, `if`, `unless`,
  `when`, `then`, `before`, `after`, `during`, `until`, `otherwise`,
  `however`, `provided`, and `once`;
- every Machine predicate or verb lemma, including `produces`, `reports`,
  `preserves`, `requires`, `permits`, `prohibits`, `defines`, `assumes`,
  `blocks`, `changes`, `acts`, `exists`, `initiates`, `rejects`, and
  `selects`;
- reviewed technology lexemes including `postgres`, `postgresql`, `mysql`,
  `mongodb`, `redis`, `kubernetes`, `k8s`, `docker`, `rabbitmq`, `kafka`,
  `aws`, `s3`, `gcp`, `azure`, `react`, `vue`, `angular`, and `nodejs`.

This is a closed reviewed vocabulary boundary, not a claim that a finite
denylist recognizes every future technology alias or every English verb.
Labels remain nouns/adjectives, and approved source evidence is required.
The restricted lowercase token grammar has no location for raw credentials,
URLs, JWTs, PEM blocks, Unicode confusables, or multiline material.

Human Summary may render catalog labels for reviewers. It is never a source of
Machine meaning; agents resolve IDs only through `concept_catalog`.

## Sources

Source reference identity also encodes kind:

| Source kind | ID |
|---|---|
| observed | `OBS-[0-9]{6}` |
| approved | `APR-[0-9]{6}` |
| scenario | `SCN-[0-9]{6}` |
| profile | `PRF-[0-9]{6}` |

A reference is a closed two-key object. Schema `oneOf` correlates `kind` and
`source_id` directly. Every `source_refs` array is nonempty and has
`uniqueItems: true`; runtime rejects duplicate source identities and hostile
JavaScript containers independently.

## Frames and graph resolution

Frame `subject` and `object` are single concept ID strings:

```json
{
  "semantic_classification": "outcome",
  "subject": "RQS-000001",
  "predicate": {"lemma": "produces", "polarity": "positive"},
  "object": "OUT-000001",
  "qualifiers": [],
  "source_state": "approved",
  "source_refs": [{"kind": "scenario", "source_id": "SCN-000001"}]
}
```

Scope, condition operands, temporal events, quality targets, measurement
events, and populations use the same single-ID reference. JSON Schema checks
only the closed ID grammar in reference positions. Runtime resolves every ID
and applies the existing field-local role tables for all 21 frame positions,
condition state operands, temporal event operands, scope, and quality
measurement roles.

Runtime builds one reference-use index and rejects:

- a reference absent from the catalog;
- a catalog kind not allowed in its field position;
- a prefix/kind mismatch;
- a catalog entry never referenced;
- duplicate canonical label sequences;
- non-ordinary objects, inherited or symbol keys, accessors, non-default
  descriptors, sparse arrays, and array extras.

Schema/runtime structural parity tests cover serialized local rules. Separate
runtime graph-audit tests cover the five graph failures above. Tests must not
misclassify intentional structural acceptance of a dangling ID as a parity
defect.

## Local quality

Every Requirement requires `quality`. It is either `null` or exactly one
closed node:

```json
{
  "kind": "quality",
  "quality_id": "QLT-000001",
  "target": "OUT-000001",
  "attribute": "response_time",
  "operator": "<=",
  "threshold": 250,
  "unit": "milliseconds",
  "measurement": {
    "start_event": "EVT-000001",
    "end_event": "EVT-000002",
    "load_value": 100,
    "load_unit": "requests_per_second",
    "population": "RQS-000001",
    "percentile": 95
  },
  "source_state": "approved",
  "source_refs": [{"kind": "scenario", "source_id": "SCN-000001"}]
}
```

`kind: "quality"` is required. There is no `claim`, `quality_claim`,
`quality_claims`, or independent quality constraint. Multiple quality
attributes require separate Requirement artifacts, each with one Requirement
and no more than one quality node. The design and Skill examples are extracted
by tests, wrapped in a complete artifact, and passed through the production
Schema and `assertValidRequirementsArtifactSource`.

## Artifact helper and frontmatter

The canonical test artifact helper imports and calls production
`assertValidRequirementsArtifactSource` before returning a source. It emits
exactly ten frontmatter keys:

`schema_version`, `artifact_id`, `artifact_type`, `project_id`, `status`,
`depends_on`, `satisfies`, `verified_by`, `implemented_by`, and `supersedes`.

The helper default status is `approval-required`; its Machine Requirement ID
equals frontmatter `artifact_id`. Negative tests mutate a previously validated
source or use a test-local serializer rather than weakening the canonical
helper.

## Stable RED and historical authority

No v29 artifact is rewritten. An append-only correction records that the
immutable v29 RED test imported mutable `lib/requirements.mjs`, so its
“current-v28” branch is not stable after successor changes.

A rebound test stable-loads and hash-binds the saved exact-v28 Schema,
validator, replay verifier, 10-input/8-module record, matrix, and v28 fixture.
The v28 validator snapshot is the saved current-v28 byte identity, so the test
reproduces the original six tests with two passes and four failures without
importing current production. If any required saved identity is unavailable,
the evidence marks only that branch nonreplayable; it never substitutes
current bytes.

Before v30 production changes, a v30 contract and its TAP output are frozen
against exact v29 10/8 authority. RED covers five classes:

1. catalog and kind-specific concept identity;
2. canonical-label and source-identity safety;
3. intentional Schema-structural/runtime-graph layering;
4. exact quality documentation and real example execution;
5. production-validated artifact helper and exact-ten frontmatter.

## Completion evidence

v30 inherits the formal field-position, qualifier, quality, descriptor,
redaction, source, and stable-loader security matrices. The mutable replay
helper exposes only v30; immutable v25 through v29 verifiers retain only their
own authority.

Completion requires exact 10 frozen inputs and 8 runtime modules, one fresh
`fork_turns: "none"` evaluator, exactly five simulated Requirements artifacts,
full frozen lifecycle replay, Skill no longer than 700 words, cross-model core
plus Codex/Claude/Gemini adapter wording, zero skip/todo, and only the five
planned future-Skill `ENOENT` failures in the controlled full suite.
