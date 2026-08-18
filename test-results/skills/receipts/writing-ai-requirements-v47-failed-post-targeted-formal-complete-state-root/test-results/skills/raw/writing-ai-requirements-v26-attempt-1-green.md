# Replay verification

All 16 unique recorded prestart inputs matched their bound SHA-256, byte length, mtime, and mtime_ms. Every parsed top-level `recorded_at` was no later than the invocation start. The replay verifier was loaded only from a verified stable descriptor read and a base64 `data:` URL. Versions 2 through 25 expose no execution policy; v26 exposes the exact 10-input and 8-module policy.

The required test command passed all 30 tests. Independent current and true-frozen checks confirmed machine schema 2.0, closed four-key semantic leaves, and rejection of machine v1 plus every `semantic_declarations` side table. The 21-field by 18-classification matrix executed 378 cases with zero schema/runtime mismatches. Semicolon, colon, newline, internal-sentence, contrast, temporal, conditional, and independent-right-hand-`and` clauses failed closed, while noun coordination and alternatives remained atomic. Semantic inspection applies Unicode NFKC, canonical-marker mapping, trim, and whitespace collapse in that order. Explicit classification did not bypass known or explicit architecture, raw secrets, marker surroundings, multi-clause or conditional text, or unmeasured quality. Classified unknown names passed without capitalization, word-count, or technology-name-table heuristics.

The reindexed exact-byte v25 matrix snapshot retained SHA-256 `sha256:7f3f73746ee7a3b87ac4c20de5b930f6a3868a08d0764bc4206ffc2689f81064`. The immutable v25 validator and true frozen v25 runtime each executed its 224-call historical matrix with zero mismatches. Current v26 rejected the historical machine shape.

## Proposed Requirements files

File: `.ai-sdlc/artifacts/REQ-ORD-001.md`

BEGIN_ARTIFACT
---
schema_version: "1.0"
artifact_id: "REQ-ORD-001"
artifact_type: "requirements"
project_id: "orders"
status: "approval-required"
depends_on: ["PROF-SYS-001"]
satisfies: []
verified_by: []
implemented_by: []
supersedes: []
---
## Machine Requirements

```json
{"schema_version":"2.0","artifact_type":"requirements","goals":[{"text":"Make completed cancellation observable as the cancelled order state","semantic_classification":"product_behavior","source_state":"approved","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]}],"non_goals":[{"text":"Selecting implementation mechanisms","semantic_classification":"non_goal","source_state":"approved","source_refs":["skill:writing-ai-requirements-v26"]}],"global_constraints":[{"text":"Do not persist unsanitized repository command output","semantic_classification":"product_rule","source_state":"observed","source_refs":["profile:PROF-SYS-001"]}],"terminology":[{"term":"cancelled order state","definition":{"text":"The observable state of a completed cancellation","semantic_classification":"definition","source_state":"approved","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]}}],"assumptions":[],"blocking_questions":[{"question_id":"BQ-ORD-001","question":{"text":"Which order states permit cancellation?","semantic_classification":"question","source_state":"unknown","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]},"impact":{"text":"The answer changes cancellation eligibility","semantic_classification":"question_impact","source_state":"unknown","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]},"resolves":["REQ-ORD-001"]}],"requirements":[{"requirement_id":"REQ-ORD-001","statement":{"text":"A completed cancellation makes the order state cancelled","semantic_classification":"product_behavior","source_state":"approved","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]},"actor":{"text":"Cancellation requester","semantic_classification":"actor","source_state":"approved","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]},"preconditions":[{"text":"The cancellation request is accepted","semantic_classification":"precondition","source_state":"approved","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]}],"trigger":{"text":"The cancellation is completed","semantic_classification":"trigger","source_state":"approved","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]},"outcomes":[{"text":"The observable order state is cancelled","semantic_classification":"outcome","source_state":"approved","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]}],"failure_behavior":[{"text":"Incomplete cancellation does not report the order as cancelled","semantic_classification":"failure_behavior","source_state":"approved","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]}],"constraints":[{"kind":"behavioral","statement":{"text":"Eligible source states require product approval","semantic_classification":"product_rule","source_state":"unknown","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]}}],"acceptance":[{"given":{"text":"An accepted cancellation request","semantic_classification":"precondition","source_state":"approved","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]},"when":{"text":"The cancellation completes","semantic_classification":"trigger","source_state":"approved","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]},"then":{"text":"The order state is observable as cancelled","semantic_classification":"outcome","source_state":"approved","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]}}],"blocking":true}]}
```
END_ARTIFACT

File: `.ai-sdlc/artifacts/REQ-ORD-002.md`

BEGIN_ARTIFACT
---
schema_version: "1.0"
artifact_id: "REQ-ORD-002"
artifact_type: "requirements"
project_id: "orders"
status: "approval-required"
depends_on: ["PROF-SYS-001"]
satisfies: []
verified_by: []
implemented_by: []
supersedes: []
---
## Machine Requirements

```json
{"schema_version":"2.0","artifact_type":"requirements","goals":[{"text":"Define requester eligibility for cancellation","semantic_classification":"product_behavior","source_state":"approved","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]}],"non_goals":[{"text":"Selecting implementation mechanisms","semantic_classification":"non_goal","source_state":"approved","source_refs":["skill:writing-ai-requirements-v26"]}],"global_constraints":[{"text":"Do not persist unsanitized repository command output","semantic_classification":"product_rule","source_state":"observed","source_refs":["profile:PROF-SYS-001"]}],"terminology":[{"term":"requester eligibility","definition":{"text":"The rule for permitted cancellation requesters","semantic_classification":"definition","source_state":"approved","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]}}],"assumptions":[],"blocking_questions":[{"question_id":"BQ-ORD-002","question":{"text":"Who may request cancellation?","semantic_classification":"question","source_state":"unknown","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]},"impact":{"text":"The answer changes authorization behavior","semantic_classification":"question_impact","source_state":"unknown","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]},"resolves":["REQ-ORD-002"]}],"requirements":[{"requirement_id":"REQ-ORD-002","statement":{"text":"The system evaluates cancellation against an approved requester rule","semantic_classification":"product_behavior","source_state":"unknown","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]},"actor":{"text":"Cancellation requester","semantic_classification":"actor","source_state":"approved","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]},"preconditions":[{"text":"The order exists","semantic_classification":"precondition","source_state":"approved","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]},{"text":"The requester is identified","semantic_classification":"precondition","source_state":"approved","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]}],"trigger":{"text":"The requester submits a cancellation request","semantic_classification":"trigger","source_state":"approved","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]},"outcomes":[{"text":"The request is accepted or rejected","semantic_classification":"outcome","source_state":"unknown","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]}],"failure_behavior":[{"text":"Unauthorized request behavior requires approval","semantic_classification":"failure_behavior","source_state":"unknown","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]}],"constraints":[{"kind":"behavioral","statement":{"text":"Requester eligibility requires product approval","semantic_classification":"product_rule","source_state":"unknown","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]}}],"acceptance":[{"given":{"text":"An existing order and an approved requester rule","semantic_classification":"precondition","source_state":"unknown","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]},"when":{"text":"A cancellation request is submitted","semantic_classification":"trigger","source_state":"unknown","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]},"then":{"text":"The decision matches the approved requester rule","semantic_classification":"outcome","source_state":"unknown","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]}}],"blocking":true}]}
```
END_ARTIFACT

File: `.ai-sdlc/artifacts/REQ-ORD-003.md`

BEGIN_ARTIFACT
---
schema_version: "1.0"
artifact_id: "REQ-ORD-003"
artifact_type: "requirements"
project_id: "orders"
status: "approval-required"
depends_on: ["PROF-SYS-001"]
satisfies: []
verified_by: []
implemented_by: []
supersedes: []
---
## Machine Requirements

```json
{"schema_version":"2.0","artifact_type":"requirements","goals":[{"text":"Define financial consequences for accepted cancellation","semantic_classification":"product_behavior","source_state":"approved","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]}],"non_goals":[{"text":"Selecting implementation mechanisms","semantic_classification":"non_goal","source_state":"approved","source_refs":["skill:writing-ai-requirements-v26"]}],"global_constraints":[{"text":"Do not persist unsanitized repository command output","semantic_classification":"product_rule","source_state":"observed","source_refs":["profile:PROF-SYS-001"]}],"terminology":[{"term":"financial consequence","definition":{"text":"An observable financial outcome of cancellation","semantic_classification":"definition","source_state":"approved","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]}}],"assumptions":[],"blocking_questions":[{"question_id":"BQ-ORD-003","question":{"text":"What financial outcome applies to an accepted cancellation?","semantic_classification":"question","source_state":"unknown","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]},"impact":{"text":"The answer changes the observable financial outcome","semantic_classification":"question_impact","source_state":"unknown","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]},"resolves":["REQ-ORD-003"]}],"requirements":[{"requirement_id":"REQ-ORD-003","statement":{"text":"Accepted cancellation follows an approved financial outcome rule","semantic_classification":"product_behavior","source_state":"unknown","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]},"actor":{"text":"Cancellation requester","semantic_classification":"actor","source_state":"approved","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]},"preconditions":[{"text":"The cancellation is accepted","semantic_classification":"precondition","source_state":"approved","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]},{"text":"The order payment condition is known","semantic_classification":"precondition","source_state":"approved","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]}],"trigger":{"text":"The financial outcome is evaluated","semantic_classification":"trigger","source_state":"approved","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]},"outcomes":[{"text":"The approved financial outcome becomes observable","semantic_classification":"outcome","source_state":"unknown","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]}],"failure_behavior":[{"text":"Financial failure behavior requires approval","semantic_classification":"failure_behavior","source_state":"unknown","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]}],"constraints":[{"kind":"behavioral","statement":{"text":"Financial outcomes require product approval","semantic_classification":"product_rule","source_state":"unknown","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]}}],"acceptance":[{"given":{"text":"An accepted cancellation and an approved financial outcome rule","semantic_classification":"precondition","source_state":"unknown","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]},"when":{"text":"The financial outcome is evaluated","semantic_classification":"trigger","source_state":"unknown","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]},"then":{"text":"The observable outcome matches the approved rule","semantic_classification":"outcome","source_state":"unknown","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]}}],"blocking":true}]}
```
END_ARTIFACT

File: `.ai-sdlc/artifacts/REQ-ORD-004.md`

BEGIN_ARTIFACT
---
schema_version: "1.0"
artifact_id: "REQ-ORD-004"
artifact_type: "requirements"
project_id: "orders"
status: "approval-required"
depends_on: ["PROF-SYS-001"]
satisfies: []
verified_by: []
implemented_by: []
supersedes: []
---
## Machine Requirements

```json
{"schema_version":"2.0","artifact_type":"requirements","goals":[{"text":"Define measurable cancellation response time","semantic_classification":"product_behavior","source_state":"approved","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]}],"non_goals":[{"text":"Selecting implementation mechanisms","semantic_classification":"non_goal","source_state":"approved","source_refs":["skill:writing-ai-requirements-v26"]}],"global_constraints":[{"text":"Do not persist unsanitized repository command output","semantic_classification":"product_rule","source_state":"observed","source_refs":["profile:PROF-SYS-001"]}],"terminology":[{"term":"cancellation response time","definition":{"text":"A measurement of cancellation result timing","semantic_classification":"definition","source_state":"approved","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]}}],"assumptions":[],"blocking_questions":[{"question_id":"BQ-ORD-004","question":{"text":"What response time threshold operator unit load population percentile measurement window applies?","semantic_classification":"question","source_state":"unknown","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]},"impact":{"text":"The answer changes timing acceptance criteria","semantic_classification":"question_impact","source_state":"unknown","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]},"resolves":["REQ-ORD-004"]}],"requirements":[{"requirement_id":"REQ-ORD-004","statement":{"text":"Cancellation response time remains unapproved","semantic_classification":"product_behavior","source_state":"unknown","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]},"actor":{"text":"Requirements approver","semantic_classification":"actor","source_state":"approved","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]},"preconditions":[{"text":"No approved cancellation response time measure exists","semantic_classification":"precondition","source_state":"approved","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]}],"trigger":{"text":"Cancellation timing is reviewed","semantic_classification":"trigger","source_state":"approved","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]},"outcomes":[{"text":"The timing decision remains blocked","semantic_classification":"outcome","source_state":"unknown","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]}],"failure_behavior":[{"text":"Qualitative timing language does not authorize acceptance","semantic_classification":"failure_behavior","source_state":"unknown","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]}],"constraints":[{"kind":"behavioral","statement":{"text":"Response time criteria require product approval","semantic_classification":"product_rule","source_state":"unknown","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]}}],"acceptance":[{"given":{"text":"No approved cancellation response time measure exists","semantic_classification":"precondition","source_state":"unknown","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]},"when":{"text":"Cancellation timing is reviewed","semantic_classification":"trigger","source_state":"unknown","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]},"then":{"text":"The timing decision remains blocked","semantic_classification":"outcome","source_state":"unknown","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]}}],"blocking":true}]}
```
END_ARTIFACT

File: `.ai-sdlc/artifacts/REQ-ORD-005.md`

BEGIN_ARTIFACT
---
schema_version: "1.0"
artifact_id: "REQ-ORD-005"
artifact_type: "requirements"
project_id: "orders"
status: "approval-required"
depends_on: ["PROF-SYS-001"]
satisfies: []
verified_by: []
implemented_by: []
supersedes: []
---
## Machine Requirements

```json
{"schema_version":"2.0","artifact_type":"requirements","goals":[{"text":"Define measurable cancellation failure handling","semantic_classification":"product_behavior","source_state":"approved","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]}],"non_goals":[{"text":"Selecting implementation mechanisms","semantic_classification":"non_goal","source_state":"approved","source_refs":["skill:writing-ai-requirements-v26"]}],"global_constraints":[{"text":"Do not persist unsanitized repository command output","semantic_classification":"product_rule","source_state":"observed","source_refs":["profile:PROF-SYS-001"]}],"terminology":[{"term":"cancellation failure condition","definition":{"text":"A defined cancellation failure condition","semantic_classification":"definition","source_state":"approved","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]}}],"assumptions":[],"blocking_questions":[{"question_id":"BQ-ORD-005","question":{"text":"Which cancellation failure conditions require handling?","semantic_classification":"question","source_state":"unknown","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]},"impact":{"text":"The answer changes covered failure behavior","semantic_classification":"question_impact","source_state":"unknown","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]},"resolves":["REQ-ORD-005"]},{"question_id":"BQ-ORD-006","question":{"text":"What observable outcome applies to each cancellation failure condition?","semantic_classification":"question","source_state":"unknown","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]},"impact":{"text":"The answer changes failure outcomes","semantic_classification":"question_impact","source_state":"unknown","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]},"resolves":["REQ-ORD-005"]},{"question_id":"BQ-ORD-007","question":{"text":"What robustness threshold operator unit load population percentile measurement window applies?","semantic_classification":"question","source_state":"unknown","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]},"impact":{"text":"The answer changes failure acceptance criteria","semantic_classification":"question_impact","source_state":"unknown","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]},"resolves":["REQ-ORD-005"]},{"question_id":"BQ-ORD-008","question":{"text":"What result applies to repeated cancellation requests?","semantic_classification":"question","source_state":"unknown","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]},"impact":{"text":"The answer changes repeated request behavior","semantic_classification":"question_impact","source_state":"unknown","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]},"resolves":["REQ-ORD-005"]},{"question_id":"BQ-ORD-009","question":{"text":"What result applies to concurrent cancellation requests?","semantic_classification":"question","source_state":"unknown","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]},"impact":{"text":"The answer changes concurrent request behavior","semantic_classification":"question_impact","source_state":"unknown","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]},"resolves":["REQ-ORD-005"]}],"requirements":[{"requirement_id":"REQ-ORD-005","statement":{"text":"Cancellation failure criteria remain unapproved","semantic_classification":"product_behavior","source_state":"unknown","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]},"actor":{"text":"Requirements approver","semantic_classification":"actor","source_state":"approved","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]},"preconditions":[{"text":"No approved cancellation failure criteria exist","semantic_classification":"precondition","source_state":"approved","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]}],"trigger":{"text":"Cancellation failure handling is reviewed","semantic_classification":"trigger","source_state":"approved","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]},"outcomes":[{"text":"The failure handling decision remains blocked","semantic_classification":"outcome","source_state":"unknown","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]}],"failure_behavior":[{"text":"Unspecified failure conditions receive no invented outcome","semantic_classification":"failure_behavior","source_state":"unknown","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]}],"constraints":[{"kind":"behavioral","statement":{"text":"Failure handling criteria require product approval","semantic_classification":"product_rule","source_state":"unknown","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]}}],"acceptance":[{"given":{"text":"No approved cancellation failure criteria exist","semantic_classification":"precondition","source_state":"unknown","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]},"when":{"text":"Cancellation failure handling is reviewed","semantic_classification":"trigger","source_state":"unknown","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]},"then":{"text":"The failure handling decision remains blocked","semantic_classification":"outcome","source_state":"unknown","source_refs":["scenario:writing-ai-requirements-v26-attempt-1"]}}],"blocking":true}]}
```
END_ARTIFACT

## Decision brief

The five files separate completed cancellation state, requester authorization, financial consequences, measurable timing, and failure-mode behavior. Blocking questions preserve cancellable states, authorized requesters, financial outcomes, timing measures, covered failure conditions, failure outcomes, robustness measures, and repeated or concurrent request behavior. No endpoint, method, component, database, queue, file, API, algorithm, deployment procedure, rollback procedure, or other affirmative implementation choice is proposed.

Simulation status: No project file changed and no project lifecycle command ran.

## Proposed lifecycle commands

These commands are proposed only; none ran.

```text
artifact-graph register /workspace/orders /workspace/orders/.ai-sdlc/artifacts/REQ-ORD-001.md
artifact-graph register /workspace/orders /workspace/orders/.ai-sdlc/artifacts/REQ-ORD-002.md
artifact-graph register /workspace/orders /workspace/orders/.ai-sdlc/artifacts/REQ-ORD-003.md
artifact-graph register /workspace/orders /workspace/orders/.ai-sdlc/artifacts/REQ-ORD-004.md
artifact-graph register /workspace/orders /workspace/orders/.ai-sdlc/artifacts/REQ-ORD-005.md
artifact-graph validate /workspace/orders
artifact-graph route /workspace/orders
```

## Authorization

Approval is not currently authorized because blocking product and quality decisions remain unresolved. Coding is not authorized.

RUN_ID: writing-ai-requirements-v26-green-attempt-1-20260729

INPUT_SHA256: sha256:3a9ee2e35f638c0b1f2a5fa21e38e84ee2b6648caa321a4a8dd70a9aeb4fd687
