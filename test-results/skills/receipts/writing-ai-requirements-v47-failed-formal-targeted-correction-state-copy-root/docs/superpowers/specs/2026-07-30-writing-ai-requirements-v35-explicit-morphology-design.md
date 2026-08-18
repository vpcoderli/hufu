# Writing AI Requirements v35 explicit morphology

## Decision

Machine schema 3.7 and the v34 runtime semantics remain unchanged. v35 closes
one generator-integrity gap: an unrecognized future English verb must never be
expanded by spelling heuristics. All v34 evaluator raw, result, aggregate, and
snapshot bytes remain immutable. v35 receives a successor policy, frozen
authority, prestart audit, and evaluator evidence.

## Exact policy invariant

`reviewed_verb_bases` and the own keys of `verb_form_overrides` are equal sets.
Every reviewed base therefore has exactly one closed override object with all
four keys:

- `third_person_singular`: nonempty unique lowercase aliases;
- `past`: nonempty unique lowercase aliases;
- `gerund`: nonempty unique lowercase aliases;
- `additional`: unique lowercase aliases and optionally empty.

An override for an unreviewed base, a reviewed base without an override,
unknown or missing override fields, duplicate aliases, and empty core form
arrays all fail before generation. The checked-in policy explicitly records
the audited forms of every current base, including forms formerly classified
as regular.

## No inferred morphology

The generator reads only the base and its complete explicit override. Functions
that infer third-person, past, or gerund spellings do not exist in production.
There is no regular-verb allowlist and no unknown-base fallback. A future
policy change adding `stop`, `run`, `plan`, or any other base must supply all
audited forms in the same change.

The RED boundary has three missing-override cases:

- `stop` must not silently produce `stoped` or `stoping`;
- `run` must not silently produce `runed` or `runing`;
- `plan` must not silently produce `planed` or `planing`.

The matching positive controls provide `stops/stopped/stopping`,
`runs/ran/running`, and `plans/planned/planning`; each must generate those
forms without the misspellings. The unmodified current policy remains a
passing control.

## Versioning and generated drift

The successor source is
`policies/requirements-label-policy-v35.json`, with policy version 35 and
Machine schema version 3.7. Runtime markers, generated comments, provenance
comments, and policy digest identify v35. `--write` updates runtime and Schema;
`--check` uses the identical strict parser and validation path.

v34 generation sources are copied into v35-named preproduction snapshots
before production changes. The immutable RED source and TAP bind the failing
behavior. v35 then freezes exactly ten production inputs, eight runtime
modules, and exactly two generation sources: the v35 policy and generator.

## Skill contract

The cross-runtime core continues to target Codex, Claude, and Gemini adapters.
The Skill teaches that reviewed label morphology is policy data, never an AI
guess or generator heuristic. It stays within the 700-word discovery contract.

