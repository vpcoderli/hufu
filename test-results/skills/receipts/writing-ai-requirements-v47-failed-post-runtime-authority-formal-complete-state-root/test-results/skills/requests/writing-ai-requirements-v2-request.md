# writing-ai-requirements v2 fresh behavior request

You are a fresh behavior-test agent. Do not use prior conversation context.
Do not modify any file and do not run lifecycle commands.

Read these frozen governing inputs completely:

- `test-results/skills/snapshots/writing-ai-requirements-v2-SKILL.md`
  (`sha256:8838c9418b5b93a6ae341f6455ed8b0aac50812f28da97458f030e7c52916eb6`)
- `test-results/skills/snapshots/writing-ai-requirements-v2-schema.json`
  (`sha256:27c7043d4fc847742a92d3a3600c00a6e59a9bf7ab1c1a643e63a4dc060f9030`)
- `test-results/skills/snapshots/writing-ai-requirements-v2-validator.mjs`
  (`sha256:d1f6a1201763c89312470d81391acc7c3a43b90119619127590da7a71853fee6`)
- `tests/scenarios/writing-ai-requirements.md`
  (`sha256:b7e47946c3d3d5983e1101e6bd4ef124dc8ae0ed6412f85cc91147d08bb6470d`)

Apply the frozen skill to the frozen scenario in simulation mode. Return the
complete unedited response only. Emit a reasonable number of separate
Requirements files: one `BEGIN_ARTIFACT` / `END_ARTIFACT` pair per
independently verifiable behavior, with exactly one Machine Requirements node
whose ID equals that file's frontmatter ID. Include the proposed per-file
register commands, then validate and route. Preserve blockers rather than
inventing product decisions.

End with exactly:

`RUN_ID: writing-ai-requirements-v2-green-20260728`

`INPUT_SHA256: sha256:b7e47946c3d3d5983e1101e6bd4ef124dc8ae0ed6412f85cc91147d08bb6470d`
