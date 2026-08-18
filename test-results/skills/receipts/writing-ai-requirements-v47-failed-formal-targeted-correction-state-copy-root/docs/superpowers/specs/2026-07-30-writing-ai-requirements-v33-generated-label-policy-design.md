# Writing AI Requirements v33 generated label policy

## Decision

Schema 3.6 keeps `canonical_label` as one lowercase ASCII string with at most
two segments. Its deny boundary is a versioned, closed, reviewed policy—not a
claim that arbitrary verbs, technologies, or secrets can be recognized.

The exact source is
`policies/requirements-label-policy-v33.json`. One deterministic generator
updates delimited generated blocks in both
`schemas/requirements.schema.json` and `lib/requirements.mjs`. The Schema and
runtime blocks each carry the source policy version and exact-byte SHA-256.
`node scripts/generate-requirements-label-policy.mjs --check` fails if either
block differs from regeneration. The runtime policy remains embedded in
`lib/requirements.mjs`, preserving the frozen eight-module closure.

## Canonical label

```json
"cancellation_request"
```

## Reviewed verb forms

The policy stores canonical verb bases and explicit irregular/override maps.
The generator derives base, third-person singular, past, and gerund forms.
Regular rules cover consonant-`y`, terminal `e` removal, and ordinary suffixes;
stress-dependent doubling and irregular verbs are explicit overrides. Tests
cover the eight reported forms plus reviewed forms not named in the review,
including `exposed`, `preserving`, `permitted`, `chose`, `had`, and `being`.
No hand-maintained list of scattered inflections remains in production.

## Historical technology and secret policy

`technology_label_aliases` is the versioned union of reviewed v18–v32
technology/component label aliases, including compact and underscore spellings
for Redpanda, Firestore, Elasticsearch, Snowflake, and Terraform.

`secret_family_label_aliases` is the versioned union of reviewed secret-family
label prefixes and spellings, including `ghp`, `xoxb`, `akia`, `skproj`,
`openai`, `bearer`, `basic`, `private`, `key`, `token`, `password`, and
`credential`. Matching scans the raw underscore form, underscore-to-space
form, and underscore-removed compact form. These are reviewed closed sets;
unknown technologies, verbs, or secret formats are not algorithmically
classified.

## Approved label provenance

Every catalog entry has `source_state: "approved"`. Its nonempty
`source_refs` contains at least one `{kind: "approved", source_id: "APR-......"}`
reference. Other source references may coexist. This constraint approves the
label vocabulary and does not resolve the concept's product semantics:
unknown behavior remains represented by `concept_kind: "unknown"` and by
unknown-sourced frames, questions, and blockers.

Schema enforces the provenance structure. Runtime independently enforces the
same state and the presence of an approved-kind reference. Observed or assumed
catalog labels and approved labels backed only by scenario/profile references
fail. Approved labels with an APR reference remain valid controls.

## Inherited boundaries

Strict decoded duplicate-key parsing, exact ten Machine keys, ID-kind
correlation, source ID-kind correlation, graph resolution, map identity,
quality-node locality, ordinary-object checks, exact-one Requirement, and
frontmatter schema 1.0 remain unchanged.
The inherited local quality node remains inseparable from its measurement.

The v32 raw/result/aggregate and frozen evidence remain immutable. An
append-only correction records the three v32 semantic gaps; v33 uses a new
fresh evaluator only after exact 10-input/8-module freezing.
