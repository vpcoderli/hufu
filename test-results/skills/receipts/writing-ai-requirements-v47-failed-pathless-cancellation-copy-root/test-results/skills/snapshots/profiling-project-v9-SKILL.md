---
name: profiling-project
description: Use when an AI-first SDLC workspace lacks a current, evidence-backed profile of a new or existing software project.
---

# Profiling a Project

## Core Rule

The Project Profile is factual input for every downstream artifact. Never turn
convention, plausibility, or user pressure into repository evidence.

## Skill Contract

```yaml
skill_contract: {"reads":["repository instructions","project files and read-only command results","schemas/project-profile.schema.json",".ai-sdlc/manifest.json when present"],"preconditions":["project root is known","read-only inspection is available"],"writes":[".ai-sdlc/artifacts/PROF-SYS-001.md",".ai-sdlc/manifest.json"],"validators":["artifact-graph init <project-root> <project-id> when Manifest is absent","artifact-graph register <project-root> <project-root>/.ai-sdlc/artifacts/PROF-SYS-001.md","artifact-graph validate <project-root>","artifact-graph route <project-root>"],"on_success":"initialize if needed, register ready profile, validate, then route","on_failure":"record observed failures and stop when validation or route is blocked","next_state":"determined by route result"}
```

## Project Profile Contract

Write `.ai-sdlc/artifacts/PROF-SYS-001.md`. Its flat frontmatter contains
the literal `schema_version: "1.0"`, `artifact_id`, `artifact_type: project-profile`, `project_id`,
`status: ready`, and exactly these empty arrays: `depends_on`, `satisfies`,
`verified_by`, `implemented_by`, `supersedes`. Derive `project_id` from an
observed or user-approved canonical identifier. If candidates are ambiguous,
ask one blocking question before initialization.

The body contains exactly one JSON object under `## Machine Profile`.
`schemas/project-profile.schema.json` is the authoritative closed contract;
register validates the Machine Profile against its executable validator.
Every material field has `value`, `state`, and `source`; allowed state is
`observed | approved | assumed | unknown`.

Use exactly these 23 top-level keys: `mode`, `root`, `version_control`,
`languages`, `runtimes`, `package_managers`, `commands`, `entrypoints`,
`modules`, `public_interfaces`, `persistence`, `migrations`, `ci`,
`deployment_topology`, `repository_instructions`, `source_layout`,
`test_layout`, `naming_conventions`, `protected_scope`, `prohibited_changes`,
`testing`, `baseline_checks`, `evidence`. `mode.value` is `existing` or
`greenfield`.

`commands.value` has exactly install, start, lint, typecheck, build, test,
deploy, rollback. `test.value` is a named map of command triples.
`testing.value.frameworks` and `testing.value.configurations` are direct named maps
of triples; they must not have their own `value`/`state`/`source` wrapper. Every
collection item is a `value`/`state`/`source` triple.
Each `baseline_checks.value` entry is a triple whose payload has exactly
`command`, `working_directory`, `stdout`, `stderr`, `exit_code`, each as a
triple.

For every Machine Profile node, state `unknown` requires JSON `null` in
`value`; the string `"unknown"` is forbidden. This recursive invariant includes build and rollback.
Never infer a command from convention.

## Inspect and Verify

1. Read repository instruction files first.
2. Inspect manifests, layout, source, tests, automation, migrations, and
   deployment.
3. Use safe read-only checks only. Do not install dependencies, start services,
   deploy, or mutate state to complete a profile.
4. Run documented baseline checks when safe. Record the exact command, working
   directory, stdout, stderr, exit code, and evidence source. A missing tool or
   failure is evidence, not permission to repair it.
5. Reconcile each value with a precise source locator. For absence, cite the
   inspected scope.

For ordinary stdout and stderr, preserve text exactly. Before persistence, pass
each stream through `sanitizeStream`. It deterministically replaces Bearer
tokens, credential assignments, JWTs, and URI credentials. A changed stream
uses its sanitized value, `redacted: true`, and a unique `redaction_reason` list; an
unchanged stream uses `redacted: false` and null reason. An unknown stream uses
`value: null`, `redacted: false`, and null reason. Never persist a raw secret or its
raw or low-entropy hash.

For greenfield work, mark user-decided constraints `approved`. Only after
separately authorized scaffolding may planned facts be rescanned as observed.
Use `assumed` only for a conservative explicit assumption with impact. Ask a
blocking question only when an unknown changes requirements, architecture,
risk, or validation ability.

## Initialize, Register, Validate, Route

Use the runtime-resolved `artifact-graph` capability in this order. Resolve
`<project-root>` to one canonical absolute path and use it in both register arguments;
never pass a process-working-directory-relative artifact path.

1. **Init if needed.** When the Manifest is absent, run
   `artifact-graph init <project-root> <project-id>`.
2. **Write the ready profile.** Write only the artifact and its frontmatter; do not edit Manifest status directly.
3. **Register the profile.** Run
   `artifact-graph register <project-root> <project-root>/.ai-sdlc/artifacts/PROF-SYS-001.md`.
   Registration persists the Manifest node and `ready` status.
4. **Validate the Manifest.** Run `artifact-graph validate <project-root>`.
5. **Route only after validation.** Run `artifact-graph route <project-root>`
   and follow only its returned action and canonical next skill.

Stop on initialization, registration, validation, or blocked-route failure.
For read-only simulation, delimit the complete proposed file with literal
`BEGIN_ARTIFACT` and `END_ARTIFACT`, show the exact lifecycle plan, state no
file changed, and claim no lifecycle command ran. The simulation plan must say
“Write only the artifact; do not edit Manifest status directly” and “register persists the Manifest node and `ready` status.”
