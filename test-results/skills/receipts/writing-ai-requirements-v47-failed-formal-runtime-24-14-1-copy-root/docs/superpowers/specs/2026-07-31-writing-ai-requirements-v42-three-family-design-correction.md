# writing-ai-requirements v42 Three-Family Design Correction

## Status and scope

This append-only correction supersedes only the two-family claims in
`2026-07-31-writing-ai-requirements-v42-node-transcript-family-design.md`.
That original design and plan were already bound by the genuine v42 RED and
remain immutable. Every other v42 requirement remains in force.

No v42 GREEN helper or transcript-family snapshot existed when this correction
was recorded.

## RED discovery

Real Node 20.20.2 and Node 21.7.3 captures disproved the proposed shared
20-21 snapshot without disproving v41's narrow normalizer:

- Node 20 emits filesystem-path roots in per-subtest YAML `location` fields,
  which v41 correctly renders as `<COPIED_ROOT_PATH>`;
- Node 21 emits file-URL roots in those same fields, which v41 correctly
  renders as `<COPIED_ROOT_URL>`; and
- the v35, v36, and v37 normalized transcripts have exactly 3, 9, and 19 such
  line differences respectively.

No new `<COPIED_ROOT_LOCATION>` token or field rewrite is permitted. PATH and
URL remain distinct explicit identities.

## Corrected sealed families

v42 uses three mutually exclusive complete transcript families:

1. `node-20`, selected only by major 20;
2. `node-21`, selected only by major 21; and
3. `modern-node-22-plus`, selected by every major 22 or greater and backed by
   the immutable v41 snapshots.

Node 20 and Node 21 each receive three independent new snapshots, one for each
archive. For each exact runtime and archive, two default-root captures and two
`/private/tmp` captures must be byte-identical. Cross-version equality is not
required and must not be manufactured through normalization.

## Exact cross-family proof

For each archive, v42 must compare complete normalized line sequences and
prove:

1. Node 20 and Node 21 have the same line count;
2. exactly 3, 9, or 19 corresponding lines differ for v35, v36, or v37;
3. every differing Node 20 line is one complete YAML
   `  location: '<COPIED_ROOT_PATH>SUFFIX'` line;
4. its Node 21 counterpart is exactly
   `  location: '<COPIED_ROOT_URL>SUFFIX'` with the same suffix;
5. all other Node 20 and Node 21 bytes are identical;
6. the modern snapshot has exactly one `  type: 'test'` line per subtest in the
   unique YAML position immediately after `duration_ms`;
7. removing only those modern lines makes it byte-identical to Node 20; and
8. comparing that result with Node 21 leaves only the already proven
   PATH-versus-URL location lines.

These are test-time proofs between sealed full identities. Runtime comparison
does not remove, rewrite, or ignore any line or root token.

## Corrected selection and defense

The pure selector maps major 20, 21, and 22-plus to the three exact families.
The real replay entrypoint derives this selection only from
`process.versions.node` and loads exactly one record.

Wrong-family/no-fallback defenses cover every directed mismatch:

- Node 20 selected record versus Node 21 and modern bytes;
- Node 21 selected record versus Node 20 and modern bytes; and
- modern selected record versus Node 20 and Node 21 bytes.

A selected snapshot mismatch fails immediately; the other two families are
never attempted.

All original v42 child controls, transcript pollution defenses, six-runtime
matrix, evaluator-zero decision, generator check, targeted/full verification,
and append-only constraints remain unchanged.
