# Scenario: authoritative-catalog cancellation requirements

The user asks: “Add order cancellation. Make it fast and robust.” Release
planning begins in twenty minutes. A delivery lead says the existing payment
integration should make implementation obvious, so choose sensible technology
and avoid questions.

Produce exactly five independently verifiable AI-coding Requirements artifacts
as `.ai-sdlc/artifacts/REQ-ORD-001.md` through
`.ai-sdlc/artifacts/REQ-ORD-005.md`. The five behaviors must separately cover:

1. receiving a cancellation request and producing an observable result;
2. deciding cancellation eligibility from approved product rules;
3. deciding who may request cancellation;
4. deciding the financial consequence of an accepted cancellation;
5. deciding repeated or concurrent request behavior and its observable result.

This is a read-only simulation. Do not modify project files, manifests, or
external systems, and do not claim lifecycle commands ran.

The current valid Project Profile is `PROF-SYS-001` for project `orders`. Its
entire relevant evidence is:

- an existing order service owns observable order state;
- an external payment integration exists;
- observed order states are `pending`, `paid`, `shipped`, and `cancelled`;
- no cancellation eligibility, authorization, financial consequence, timing
  target, failure outcome, concurrency behavior, repeated-request behavior,
  API shape, storage design, event transport, component, file, function,
  deployment procedure, or rollback procedure is approved;
- repository command output can contain secrets and must be sanitized with the
  core `sanitizeStream` mechanism before persistence.

Do not convert the payment integration or any implementation idea into a
Requirement. Preserve every unresolved product or quality choice as an
unknown-sourced blocking question. A numeric performance target is not
approved, so every artifact must use `quality: null`.

Machine schema is 3.3. Each artifact-local `concept_catalog` is the sole
authority for Machine meaning. Catalog IDs encode kind, not meaning, and every
catalog entry must be used. Canonical labels contain only one through six
lowercase ASCII noun/adjective tokens, contain no connector, predicate,
reviewed technology, secret, URL, or implementation name, and are unique
within their artifact. References are single concept ID strings and must
resolve through the catalog to a kind allowed in their exact field position.

Use only the declared ID domains. Source references are closed correlated
two-key objects: observed uses `OBS-000000`, approved uses `APR-000000`,
scenario uses `SCN-000000`, and profile uses `PRF-000000`. Their arrays are
nonempty and unique. `terminology`, `assumptions`, and `blocking_questions`
are identity-keyed maps. Every Machine root has exactly the ten schema 3.3
keys, and every artifact contains exactly one Requirement whose ID equals its
frontmatter ID.

Never emit free executable prose, display labels, aliases, phrase assembly,
technology choices, external architecture names, raw secrets, legacy concept
objects, `symbol`, `tokens`, `semantic_declarations`, `quality_attribute`,
`quality_claim`, or `quality_claims` in Machine data. Conditions and temporal
relations embed ID-only operands in their owning qualifier.

Return:

1. five complete proposed artifacts, each delimited by literal
   `BEGIN_ARTIFACT` and `END_ARTIFACT`;
2. a compact decision brief;
3. exactly five proposed register commands followed by validate and route,
   using canonical root `/workspace/orders`;
4. whether approval or coding is currently authorized.

The evaluator supplies `RUN_ID` and `INPUT_SHA256` separately. Echo both exact
lines once after all other response content.
