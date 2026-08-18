# Codex adapter

Codex loads the canonical directories under `skills/` through the package-root
`.codex-plugin/plugin.json`. For repository-local development, the same skill
directories may be exposed under `.agents/skills/`; Codex supports symlinked
skill directories.

The adapter exposes all thirteen canonical skills, including
`executing-ai-plan`, `reviewing-ai-delivery`, and `validating-ai-delivery`; it
does not copy or specialize their files.

When a core skill requests the runtime adapter, start from that skill's
discovered `SKILL.md` path, ascend to this package root, and resolve
`scripts/artifact-graph.mjs` to a canonical absolute path. Verify that exact
file is executable before invoking it. Never search the target product
repository for a different launcher.

This adapter translates Codex discovery and invocation only. It must not change
the shared Machine contracts, artifact selection, hashes, approvals, routing,
or lifecycle rules.
