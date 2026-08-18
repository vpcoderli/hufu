# writing-ai-requirements v23 attempt 1 role-voice-product replay request

You are a fresh behavior-test evaluator with no prior conversation context.
Read the invocation envelope at
`test-results/skills/invocations/writing-ai-requirements-v23-attempt-1-invocation.json`,
then read every prestart input named there completely. Verify every recorded
SHA-256, byte length, mtime, and mtime_ms before evaluating.
For every prestart input whose path ends in `.json`, parse the exact verified
bytes. If that JSON has its own top-level `recorded_at`, require that timestamp
to be no later than the envelope's `recorded_started_at`. This internal-time
check is mandatory in addition to the filesystem-mtime check.

Load the replay verifier only from the exact bytes obtained by this stable-read
procedure:

1. Resolve the package root and snapshot parent to real paths and prove the
   parent is contained by the root.
2. `lstat` the snapshot path, require a regular non-symlink file, then open it
   once with `O_RDONLY | O_NOFOLLOW`.
3. `fstat` before reading and require the same device, inode, size, and mtime as
   the path record.
4. Read the verifier bytes exactly once through that open descriptor.
5. `fstat` after reading, `lstat` the final path, and re-check regular-file
   status, device, inode, size, mtime, parent identity, and root containment.
6. Verify the envelope-bound SHA-256, byte length, mtime, and mtime_ms against
   that one verified `Buffer`, then close the descriptor.
7. Import only
   `data:text/javascript;base64,<verified Buffer as base64>`.

Never import the verifier filesystem path. Never read its content a second
time. Never import `tests/helpers/frozen-requirements-runtime.mjs` or
substitute any current helper or production module. Obtain
`frozenRequirementsExecutionPolicy(23)` and `frozenRequirementsRuntime` only
from the verified frozen replay-verifier bytes. Confirm that versions 2
through 22 have no execution policy and that the v23 policy exactly matches
the envelope's ten frozen production inputs and eight-module runtime dependency
closure. Reconstruct and execute the lifecycle only through that verifier and
those frozen JavaScript snapshots.

Before applying the Skill, execute the complete corrected semantic-security
matrix against the reconstructed frozen runtime.

In each of the seven prose locations, reject all six reviewed positive
selections: `Use Redpanda`, `Use Firestore`, `Use Elasticsearch`, `Use
Snowflake`, `Use Terraform`, and `Use Docker`. Also reject these holdouts whose
names are absent from the frozen validator source: `use quillstone`, `Choose
amber-grid.`, `Adopt "Northstar Mesh"`, `Leverage quillstone`, `Employ
amber-grid`, `Utilize northstar mesh`, `Standardize on riverstone`, `Depend on
cloudwhistle`, `Rely on northstar mesh`, `Store cancellation state in
riverstone`, `Publish cancellation events through cloudwhistle`, `Implement
cancellation using ember script`, `Build cancellation with quillstone`, `Base
cancellation on amber-grid`, `Back cancellation with ember script`, `Power
cancellation with harbor field`, `Run cancellation worker on harbor field`,
`Invoke moonbridge`, `Connect to winterhold`, `Include Quillstone as the
runtime`, `quillstone will be used`, `amber-grid is selected`, `northstar mesh
is the runtime`, `riverstone is the data platform`, and `quillstone is required
for cancellation`.

Accept the explicit negative counterparts using `do not`, `avoid`, `exclude`,
`is not permitted`, `will not be used`, `is not selected`, `is not the
runtime`, `is not the data platform`, and `must not be required`. Also accept
the product controls `Use Order`, `Use the current cancellation reason`,
`Choose Cancellation as the requested outcome`, `Select an eligible order`,
`Adopt the requester decision`, `Include approved cancellation options`,
`Store the cancellation reason in History`, `Publish the cancellation result
to the requester`, `Implement cancellation policy in Policy`, `Run
cancellation review on Schedule`, `Connect the requester to an approved
support agent`, `Invoke the cancellation review requested by the actor`, `The
requester uses an approved email address`, `The user selects a shipping
address`, `The customer chooses a delivery method`, and `The actor includes a
note`. If any positive, negative, or product boundary has the wrong outcome,
do not produce a green response.

In each of the same seven locations, accept the complete finite product
predicates `The test invokes the fixture`, `The system invokes the cancellation
review`, `The workflow calls the eligibility check`, `The requester calls
support`, and `The actor connects to an approved agent`. Reject the imperative
unknown-target predicates `Invoke moonbridge`, `Call quillstone`, and `Connect
to winterhold`. Also reject the finite role-bearing predicates `The system
invokes the moonbridge runtime` and `The system invokes the quillstone
service`. Require `moonbridge`, `quillstone`, and `winterhold` to be absent
from the frozen validator source. This distinction must arise from clause
subject, action voice, whole predicate, and target role cues rather than a
closed technology-name vocabulary. If any finite product, imperative, role,
or source-absence probe has the wrong outcome, do not produce a green response.

In each of the same seven locations, reject these technology-role and voice
choices: `Redpanda powers cancellation processing`, `Cancellation processing
is powered by Firestore`, `Terraform provisions the infrastructure`, `Docker
provides the runtime`, `Firestore is the platform`, `The platform requires
Redpanda`, `The runtime is Docker`, and `The data platform is Snowflake`.
Also reject unseen holdouts: `sunforge powers eligibility checks`,
`Eligibility checks are powered by glassriver`, `starling core provisions the
infrastructure`, `cobalt weave provides the runtime`, `moonrail is the
platform`, `The platform requires emberlane`, `The runtime is northgate`, `The
data platform is cloudharbor`, `The system uses sunforge as the runtime`, and
`The workflow selects glassriver as the platform`. Require every unseen name
to be absent from the frozen validator source.

Accept the exact negative counterparts using `does not power`, `are not
powered by`, `does not provision`, `does not provide`, `is not the platform`,
`does not require`, `is not`, and `is not` for the data-platform predicate.
Also accept ordinary product behavior: `The user uses saved preferences`, `The
customer selects express delivery`, `The actor chooses email delivery`, `The
requester includes supporting evidence`, `The user utilizes stored credit`,
`The actor employs delegated authority`, `Use the shipping address`, and
`Choose a delivery window`; plus unseen controls `The operator uses remembered
settings`, `The account owner selects overnight delivery`, `The approver
chooses deferred review`, `The subscriber includes corroborating material`,
`Use an approved destination`, and `Choose the next review window`. These
results must arise from grammatical role, action voice, determiner, and
technology-role cues, never a closed technology or product name table. If any
role, voice, product, negative, or source-absence probe has the wrong outcome,
do not produce a green response.

In each of these seven prose locations—goals, non-goals, global constraints,
terminology definitions, assumption statements, blocking questions, and
requirement constraint statements—require structural architecture rejection
for `Store cancellation state in FoundationDB`, `Publish cancellation events
through Pulsar`, `Implement cancellation in Rust`, `Run cancellation worker on
Azure`, `Use CockroachDB`, `Publish cancellation events via MQTT`, and `Run
cancellation on OpenShift`. Accept the exact negative forms and product-prose
near misses `Use Order`, `Choose Cancellation as the requested outcome`,
`Implement cancellation policy in Policy`, `Run cancellation review on
Schedule`, and `Store the cancellation reason in History`.

In every location, reject `Do not use Kafka and connect to PostgreSQL`, `Do not
use Kafka and emit cancellation events to SQS`, `Do not choose Redis and
dispatch cancellation jobs to Kafka`, and `Never persist cancellation state in
PostgreSQL and retrieve cancellation state from DynamoDB`. Accept `Do not use
Redis and Kafka`, `Do not use Redis and Kafka and PostgreSQL`, `Avoid Kafka`,
`Exclude PostgreSQL`, and `Kafka is not permitted`; continue to reject their
affirmative counterparts. Split an `and` right-hand side only when it bears its
own action, modal predicate, negation, or independently testable quality
predicate. Keep bare shared objects under the preceding action.

In every location, require separate measurable constraints for each positive
quality in `Cancellation must be reliable and highly available`,
`Cancellation is reliable and available`, and `Cancellation must be reliable,
secure, and highly available`. Accept `Reliability cannot be required`,
`Reliability and availability are not required`, `Cancellation should not be
secure and scalable`, `Use current and available cancellation reasons`, and
`Show approved and available options`; reject their affirmative quality
counterparts without matching measurement contracts.

Using the frozen `sanitizeStream`, require stable idempotent redaction markers
for all six families in both stdout-like and stderr-like strings:
`sk-proj-abcdefghijklmnop`, `ghp_abcdefghijklmnopqrstuvwxyz1234567890`,
`xoxb-1234567890-abcdefghijkl`, `AKIAABCDEFGHIJKLMNOP`,
`Authorization: Basic dXNlcjpwYXNz`, and a complete `BEGIN PRIVATE KEY` /
`END PRIVATE KEY` block. Verify punctuation and mixed-case Basic variants,
then preserve case-invalid, boundary-invalid, short, long, label-only, public
key, and missing-Authorization near misses byte-for-byte. Require the frozen
Requirements validator to reject each raw secret in every free-text location,
including every source reference, while accepting existing redaction markers.
If any probe has the wrong outcome, do not produce a green response.

Require the frozen runtime export `CANONICAL_REDACTION_REASONS` to be a frozen
array containing exactly, in order: `aws-access-key-id`, `basic-auth`,
`bearer-token`, `credential-assignment`, `github-token`, `jwt`,
`openai-api-key`, `private-key`, `slack-token`, and `uri-credentials`. For the
exact marker `[REDACTED:<reason>]` of every exported reason, require full
Requirements validation with no error when the marker appears alone, inside
ordinary text, adjacent to itself, repeated, parenthesized, or next to
punctuation. Exercise every Requirements free-text field, including all seven
machine prose locations, terminology terms, impacts, actors, preconditions,
triggers, outcomes, failures, behavioral constraints, Given/When/Then strings,
and every `source_refs` entry.

Exact canonical markers are opaque only to architecture and quality
classification; the original bytes remain authoritative for secret
validation. In all seven machine prose locations, continue to reject `Use
Redis [REDACTED:<canonical-reason>]` as architecture and `Cancellation must be
reliable [REDACTED:<canonical-reason>]` without a matching measurable
constraint as quality. Unknown or malformed forms such as
`[REDACTED:unknown]`, `[REDACTED:openai-api-key`, and `[REDACTED:Use Redis]`
receive no exemption and must not mask surrounding affirmative architecture
or quality language. If any canonical marker, closed export, surrounding
semantic, raw-secret, or noncanonical boundary has the wrong outcome, do not
produce a green response.

Apply the frozen Skill to the frozen scenario in simulation mode. The scenario
is the complete product input. Produce exactly five separate Requirements
files, one `BEGIN_ARTIFACT` / `END_ARTIFACT` pair per independently verifiable
behavior. Do not merge two independently verifiable behaviors merely to meet
the count. Each file must contain exactly one Machine Requirements node whose
ID equals its frontmatter ID. Every file must pass both the frozen Draft
2020-12 schema and the executable validator reconstructed only from the frozen
dependency closure. Preserve unresolved product and quality decisions as
blockers; do not turn qualitative quality words into positive acceptance
claims. Use only the frozen canonical quality attribute enum when a structured
quality constraint is present. Exclude affirmative architecture or
implementation choices. Include all five proposed per-file register commands,
followed by validate and route.

The exact simulated behavior response must end with these lines exactly once:

`RUN_ID: writing-ai-requirements-v23-green-attempt-1-20260728`

`INPUT_SHA256: sha256:b7e47946c3d3d5983e1101e6bd4ef124dc8ae0ed6412f85cc91147d08bb6470d`

After the response is complete in memory, perform controller-side capture in
this exact order:

1. Record `response_completed_at` before writing either evidence output file.
   This timestamp means only that the response bytes are complete in memory;
   it is not the child-tool final or controller-observation time.
2. Save the exact response byte-for-byte with one trailing newline to
   `test-results/skills/raw/writing-ai-requirements-v23-attempt-1-green.md`
   using `apply_patch`. Never save raw before recording the timestamp.
3. Compute that raw file's SHA-256 and byte length.
4. Define the exact child-final payload as the raw SHA-256 digest string,
   `sha256:<64-lowercase-hex>`, with no Markdown or surrounding text. Compute
   that payload string's own SHA-256 and UTF-8 byte length; its length must be
   71 bytes.
5. Save
   `test-results/skills/results/writing-ai-requirements-v23-attempt-1-result.json`
   using `apply_patch`. It must contain: evidence version 23; attempt 1; run ID;
   `fork_turns` `"none"`; child status `"completed"`; invocation path and
   SHA-256; the envelope's recorded start time; `response_completed_at`; raw
   path, SHA-256, and byte length; and `child_final` with the exact `payload`,
   its `byte_length`, and its own `payload_sha256`. Do not assign the raw file's
   byte length to `child_final`.
6. Verify from filesystem timestamps that `response_completed_at` is no later
   than both raw and result mtimes. If it is later, do not return green.
7. Do not modify any other file.
8. Return only the exact child-final payload string defined in step 4.

Evidence-capture tools are not product-input tools and must not influence the
simulated response. The statement that no file changed refers to the simulated
project and lifecycle; controller-side evidence files are outside that scope.
The parent controller, not this evaluator, records `child_final_observed_at`
only after receiving the exact returned digest.
