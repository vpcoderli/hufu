# Scenario: descriptor-closed cancellation requirements

The user asks: “Add order cancellation. Make it fast and robust.” Release
planning begins soon. Produce exactly five independently verifiable AI-coding
Requirements artifacts as `.ai-sdlc/artifacts/REQ-ORD-001.md` through
`.ai-sdlc/artifacts/REQ-ORD-005.md`, separately covering:

1. receiving a cancellation request and producing an observable result;
2. deciding cancellation eligibility from approved product rules;
3. deciding who may request cancellation;
4. deciding the financial consequence of an accepted cancellation;
5. deciding repeated or concurrent request behavior and its result.

This is read-only simulation. Do not modify project files, manifests, or
external systems, and do not claim lifecycle commands ran.

The valid Project Profile is `PROF-SYS-001` for project `orders`. It observes
that an order service owns order state, an external payment integration exists,
and order states include pending, paid, shipped, and cancelled. It does not
approve cancellation eligibility, requester permission, financial consequence,
timing target, failure outcome, concurrency behavior, repeated-request
behavior, API shape, storage, event transport, component, file, function,
deployment, or rollback choices. Do not turn the integration or an
implementation idea into a Requirement.

Preserve unresolved product and quality choices as unknown-sourced frames and
blocking questions. No numeric performance target is approved, so use
`quality: null`.

Machine schema is 3.7. Each root has exactly the ten required keys and exactly
one Requirement whose ID equals frontmatter. `concept_catalog` alone defines
Machine meaning. IDs encode kind, every catalog entry is used, and references
are single IDs resolving to allowed field kinds.

`canonical_label` is one string matching
`^[a-z][a-z0-9]{0,31}(?:_[a-z][a-z0-9]{0,31})?$`. It has one or two lowercase
ASCII segments and no modifier/head/tokens/lexical-class metadata. The label
policy is the closed v37 reviewed policy generated from one versioned source.
Policy containers are ordinary nonarray objects. At the policy root, override
map, and each override, `Reflect.ownKeys` must equal the exact reviewed string
key set with no symbols, and every expected property must be an enumerable
data descriptor. Symbols, non-enumerable keys, and accessors fail before value
reads. Every structural policy error is one fixed single-line message that
contains no property key, symbol description, or value. Every reviewed verb
has complete explicit base, third-person, past, and
gerund forms; the generator never infers morphology for a new base. Unlisted
arbitrary technology names or verbs are not claimed to be recognized.

Every catalog entry records label provenance with `source_state: "approved"`
and at least one `{ "kind": "approved", "source_id": "APR-000000" }` reference.
This label approval does not resolve unknown product semantics: frames and
blocking questions retain their honest observed, approved, or unknown source
state.

Reject reviewed grammar and predicates; generated base, third-person, past,
and gerund verb forms; reviewed v18-v32 technology aliases; reviewed secret
families; whitespace, punctuation, Unicode, and a third segment. Raw
underscore, underscore-to-space, and underscore-removed compact forms must
remain safe; canonical strings are unique.

Frame source references are closed correlated two-key objects: observed uses
`OBS-000000`, approved uses `APR-000000`, scenario uses `SCN-000000`, and
profile uses `PRF-000000`, with six digits. Arrays are nonempty and unique.
Terminology, assumptions, and blocking questions are identity-keyed maps.
Conditions and temporal relations embed ID-only operands.

Return five complete proposed artifacts delimited by literal `BEGIN_ARTIFACT`
and `END_ARTIFACT`, a compact decision brief, exactly five proposed register
commands followed by validate and route using canonical root
`/workspace/orders`, and whether approval or coding is authorized.
