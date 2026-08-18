# Claude Code adapter

Load the package root as a Claude Code plugin; its
`.claude-plugin/plugin.json` exposes the one canonical `skills/` tree. During
local development, launch Claude Code with `--plugin-dir` followed by this
package's absolute path.

The adapter exposes all thirteen canonical skills, including
`executing-ai-plan`, `reviewing-ai-delivery`, and `validating-ai-delivery`; it
does not copy or specialize their files.

When a core skill requests the runtime adapter, resolve the loaded plugin root
and then resolve `scripts/artifact-graph.mjs` beneath it to a canonical absolute
path. Verify that exact file is executable before invoking it. Do not substitute
a launcher found in the target product repository.

This adapter translates Claude Code discovery, namespace, and invocation only.
It must not change the shared Machine contracts, artifact selection, hashes,
approvals, routing, or lifecycle rules.
