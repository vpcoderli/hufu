# writing-ai-requirements v42 Modern Assertion Separator Design Correction

## Status and scope

This second append-only empirical correction extends the sealed-family
relationship proof in
`2026-07-31-writing-ai-requirements-v42-three-family-design-correction.md`.
It does not change the three runtime families, any snapshot identity, or v41
normalization.

At discovery time the first v42 helper existed, but its family-relationship
check failed with `Node20/modern difference is not exactly the type lines`.
No final v42 contract or aggregate existed.

## Additional observed difference

The v35 and v36 relationships are unchanged:

- modern v35 becomes Node20 after removing its eight exact
  `  type: 'test'` lines; and
- modern v36 becomes Node20 after removing its ten exact type lines.

The modern v37 transcript has two exact additions relative to Node20:

1. twenty exact `  type: 'test'` lines in the previously defined unique YAML
   position; and
2. nineteen exact four-space lines, each including its newline as five bytes.

Each four-space line occurs in exactly one failed subtest. Its immediately
preceding line is that assertion diff's final `    - ...` line and its
immediately following line is exactly `  code: 'ERR_ASSERTION'`. The sole
passing subtest has no such line.

After removing only those 20 and 19 proven lines in the test-time relationship
proof, every remaining modern v37 byte equals Node20 v37. An LCS audit over the
complete line sequences has length 460, equal to the complete Node20 sequence,
with 19 modern insertions, zero Node20 deletions, and zero replacements.

## Proof-only transformation

The sealed-family relationship proof may construct comparison-only line
sequences. It must:

- remove a line only when it equals the complete exact type line and is in the
  already specified unique YAML position;
- for v37 only, remove a line only when it equals four spaces, belongs to a
  failed subtest, follows that assertion diff's final `    - ...` line, and
  precedes the exact assertion code line;
- require exactly one such four-space line in each of the 19 failed subtests
  and zero in the passing subtest; and
- require the final comparison bytes to equal Node20 exactly.

No broad empty-line or whitespace filtering is permitted.

The runtime verifier never performs this proof transformation. It continues to
compare the selected complete snapshot's occurrence counts, byte length,
SHA-256, and all normalized bytes.

## Remaining relationships

Node20 versus Node21 remains limited to the already bound 3, 9, and 19 complete
YAML location lines with PATH versus URL root tokens and identical suffixes.

Node21 versus modern is proved by composing and directly validating both exact
relationships: after the proof-only modern additions are removed, only those
same location-token lines may differ.

All wrong-family/no-fallback defenses, six-version runtime matrix, child
controls, evaluator-zero decision, and append-only constraints remain
unchanged.
