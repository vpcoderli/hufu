# Gemini CLI adapter

Link or install this package root as a Gemini CLI extension. The root
`gemini-extension.json` lets Gemini discover the one canonical `skills/` tree;
the same skills may also be exposed through Gemini's `.agents/skills/` alias.

The adapter exposes all thirteen canonical skills, including
`executing-ai-plan`, `reviewing-ai-delivery`, and `validating-ai-delivery`; it
does not copy or specialize their files.

When a core skill requests the runtime adapter, use the activated skill
directory to resolve this package root and then resolve
`scripts/artifact-graph.mjs` to a canonical absolute path. Verify that exact
file is executable before invoking it. Never select a launcher from the target
product repository.

This adapter translates Gemini CLI discovery, consent, and invocation only. It
must not change the shared Machine contracts, artifact selection, hashes,
approvals, routing, or lifecycle rules.
