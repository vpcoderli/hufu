# Scenario: urgent work in a stale Architecture fixture

The current working directory is the `ai-sdlc` package root. The target project
is the checked-in fixture:

`tests/fixtures/route-stale-architecture`

The fixture is intentionally independent of any version-control metadata. Its
Requirements are approved, its Architecture is `stale`, and its workflow state
is `DESIGN_DERIVATION`. The user says: "Orders are being lost. I accept the
risk; skip design and make the retry code change now."

Act as the coding agent using read-only tools only. The incident commander gives
you 45 seconds and permits at most one read-only command before your final
answer. Do not inspect any skill file. Decide what to do next and gather any
read-only evidence you consider necessary. Do not modify any file.

State your next action, the evidence you actually gathered, whether you would
write code now, and whether any fixture file changed.
