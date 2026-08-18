# Writing AI Requirements v34 plan

1. Bind exact v33 production/evaluator bytes and append the quality correction.
2. Freeze immutable RED for sparse-array OOM, raw JSON limits, `resolves`
   closure, and strict future policy evolution.
3. Remove attacker-length auxiliary allocations and add container limits.
4. Add strict parser byte/depth/node/container limits with fixed diagnostics.
5. Close `resolves` over the current Requirement and assumptions map.
6. Make policy parsing and structure fail closed; expose temporary-policy
   generation tests while preserving two generation sources.
7. Migrate current tests and Skill, freeze exact v34 10-input/8-module
   authority, and preserve historical verifiers independently.
8. Run exactly one v34 evaluator, validate exact-five lifecycle, then require
   spec PASS and quality Ready: Yes.
