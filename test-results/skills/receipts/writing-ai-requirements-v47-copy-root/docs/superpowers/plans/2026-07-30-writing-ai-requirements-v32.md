# writing-ai-requirements v32 Implementation Plan

> **Required:** test-driven-development, writing-skills, and
> verification-before-completion.

**Goal:** Replace composable fixed labels with one compact-safe canonical
string and correct the semantically invalid v31 evaluator record.

**Architecture:** Schema 3.5 owns the portable string grammar and negative
patterns. Runtime repeats the boundary over raw, spaced, and compact forms.
The exact-byte replay helper advances only to v32; old verifiers remain
unchanged.

- [ ] Bind the v31 semantic failure with an append-only correction.
- [ ] Freeze exact pre-production v31 bytes and capture immutable v32 RED.
- [ ] Add active schema/runtime/helper/Skill contracts and observe RED.
- [ ] Implement schema 3.5 and runtime canonical-string validation.
- [ ] Update the helper, examples, and cross-runtime Skill within 700 words.
- [ ] Freeze exact ten inputs and eight modules; build current-only v32 replay.
- [ ] Run matrix, security, dead-export, strict-parser, graph/source/map/quality,
      artifact-helper, and full-package verification.
- [ ] Audit prestart identities and invoke exactly one fresh evaluator.
- [ ] Bind exact-five output and final evidence without changing history.
