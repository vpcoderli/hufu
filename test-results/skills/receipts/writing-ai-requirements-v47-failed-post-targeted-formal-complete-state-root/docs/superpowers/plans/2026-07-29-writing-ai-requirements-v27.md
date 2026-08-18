# Writing AI Requirements v27 Implementation Plan

## Goal

Replace machine-authoritative prose with schema 3.0 proposition frames while
preserving frozen historical execution and producing replayable RED/GREEN
evidence.

## Tasks

1. Freeze the current v26 baseline.
   - Snapshot the mutable helper, v26 semantic test, exact ten production
     inputs, v26 verifier, and production hashes.
   - Add an append-only v26 replay-path correction and an independent
     original-cause replay test.
   - Record the exact failing v27 RED TAP before production modification.

2. Introduce schema 3.0.
   - Define closed lexeme/redaction tokens, concepts, predicates, qualifier
     variants, and field-specific frame definitions.
   - Remove `semanticText`, all sentence strings, and all v1/v2 side-table
     shapes from the current schema.
   - Encode quality-claim and quality-descriptor restrictions structurally.

3. Replace current validation.
   - Validate ordinary dense arrays and closed frame/token objects.
   - Enforce field classifications, concept kinds, predicate contracts,
     source-state restrictions, quality linkage, stable IDs, and secret
     sanitization.
   - Delete natural-language atomicity, casing, word-count, open-predicate,
     marker parsing, and historical adapter logic.

4. Migrate current consumers.
   - Replace the shared current fixture helper with frame builders.
   - Migrate unit, integration, CLI, schema-equivalence, and current Skill
     contracts mechanically.
   - Keep frontmatter schema 1.0 and current machine schema 3.0 explicit.

5. Repair historical execution boundaries.
   - Make the mutable frozen-runtime helper authorize only v27.
   - Route v25 and v26 historical matrices through their saved stable
     data-URL verifiers.
   - Preserve all historical captures and add only successor corrections or
     exact-byte reindex records.

6. Add v27 security/evidence tests.
   - Execute field/classification, architecture, quality, old-shape,
     redaction-token, secret, and schema/runtime parity matrices without
     mutable-helper imports.
   - Add dead-export, hostile-decoy, path-replacement, and TOCTOU mutation
     tests against exact v27 verifier bytes.

7. Freeze and evaluate.
   - Freeze exact ten inputs and the eight-module closure.
   - Prove only-v27 policy, prestart chronology, and one evaluator attempt.
   - Validate exactly five frame-based Requirements artifacts through
     register, blocker resolution, approval, and route.

8. Verify.
   - Run focused v27 tests.
   - Run the ordinary full suite with no skip/todo.
   - Accept only the five declared future-Skill ENOENT failures.
   - Perform a final ten-binding byte-drift audit.
