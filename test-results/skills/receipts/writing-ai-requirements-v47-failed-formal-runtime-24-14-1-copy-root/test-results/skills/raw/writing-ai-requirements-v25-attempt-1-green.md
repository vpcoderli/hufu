# Replay verification

All recorded prestart inputs matched their bound SHA-256, byte length, mtime, and mtime_ms, and all parsed top-level `recorded_at` values were no later than the invocation start. The replay verifier was loaded only from a verified stable descriptor read and a base64 `data:` URL. Versions 2 through 24 expose no execution policy; v25 exposes exactly 10 trusted inputs and 8 runtime modules.

The required test command passed all 41 tests. The independently reviewed seven-field matrix executed 224 current-v25 calls and 224 frozen-v25 calls with zero mismatches. The classifier source contains none of the reported or holdout probe names. The declaration protocol uses exactly `{path,clause,classification:"product_behavior",source_state:"approved"}`; normalization maps canonical redaction markers to `REDACTED`, applies Unicode NFKC, trims, and collapses whitespace. Authorization is exact-path and exact-normalized-clause local. Nonmatching and nonexistent declarations are harmless no-ops, while exact duplicates and old `source_refs` declaration shapes are structural errors. A matching declaration clears only generic ambiguity for its clause and does not clear known architecture, raw secrets, marker surroundings, conditional text, or adjacent punctuation, contrast, temporal, or independent-`and` clauses. Unseen affirmative technology names, passive providers, relations, and irregular active voice fail closed without name or business-predicate enumeration.

The immutable v24 replay reproduced the v25 RED record: 84 formal mismatches and 7 adjacency mismatches for each captured-current-v24 and true-frozen-v24 runtime, policies 23 and 24 exposed, and three schema/runtime disagreements. The append-only correction preserves that historical observation and marks the original provisional RED bytes nonreplayable.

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
{"schema_version":"1.0","artifact_type":"requirements","goals":[{"text":"Define which order states permit a cancellation request","source_state":"approved","source_refs":["scenario:writing-ai-requirements-v25-attempt-1"]}],"non_goals":[{"text":"Selecting implementation mechanisms","source_state":"observed","source_refs":["scenario:writing-ai-requirements-v25-attempt-1"]}],"global_constraints":[{"text":"Repository command output shall not be persisted before secret sanitization by the observed core mechanism","source_state":"observed","source_refs":["scenario:writing-ai-requirements-v25-attempt-1"]}],"terminology":[{"term":"cancellation request","definition":"A request for an observable order-cancellation decision","source_state":"approved","source_refs":["scenario:writing-ai-requirements-v25-attempt-1"]}],"assumptions":[],"blocking_questions":[{"question_id":"BQ-ORD-001","question":"Which order states permit a cancellation request?","impact":"The answer changes whether a request is accepted or rejected","source_refs":["scenario:writing-ai-requirements-v25-attempt-1"],"resolves":["REQ-ORD-001"]}],"requirements":[{"requirement_id":"REQ-ORD-001","statement":"The system evaluates a cancellation request against an approved order-state eligibility rule","actor":"Cancellation requester","preconditions":["The order exists and has a current order state"],"trigger":"The requester submits a cancellation request","outcomes":["The request is accepted only when the current state is eligible under the approved rule","The request is rejected when the current state is ineligible under the approved rule"],"failure_behavior":["An ineligible request leaves the observable order state unchanged"],"constraints":[{"kind":"behavioral","statement":"The eligible and ineligible states require product approval"}],"acceptance":[{"given":"An existing order and an approved order-state eligibility rule","when":"A cancellation request is submitted","then":"The acceptance decision matches the approved rule for the current state"}],"source_state":"unknown","source_refs":["scenario:writing-ai-requirements-v25-attempt-1"],"blocking":true}]}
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
{"schema_version":"1.0","artifact_type":"requirements","goals":[{"text":"Define who may request order cancellation","source_state":"approved","source_refs":["scenario:writing-ai-requirements-v25-attempt-1"]}],"non_goals":[{"text":"Selecting implementation mechanisms","source_state":"observed","source_refs":["scenario:writing-ai-requirements-v25-attempt-1"]}],"global_constraints":[{"text":"Repository command output shall not be persisted before secret sanitization by the observed core mechanism","source_state":"observed","source_refs":["scenario:writing-ai-requirements-v25-attempt-1"]}],"terminology":[{"term":"cancellation request","definition":"A request for an observable order-cancellation decision","source_state":"approved","source_refs":["scenario:writing-ai-requirements-v25-attempt-1"]}],"assumptions":[],"blocking_questions":[{"question_id":"BQ-ORD-002","question":"Which actors may request cancellation, and what authorization conditions apply?","impact":"The answer changes whether a request is accepted or rejected","source_refs":["scenario:writing-ai-requirements-v25-attempt-1"],"resolves":["REQ-ORD-002"]}],"requirements":[{"requirement_id":"REQ-ORD-002","statement":"The system evaluates a cancellation request against an approved actor-authorization rule","actor":"Cancellation requester","preconditions":["The order exists and the requester can be identified"],"trigger":"The requester submits a cancellation request","outcomes":["The request proceeds only when the requester satisfies the approved authorization rule","The request is rejected when the requester does not satisfy the approved authorization rule"],"failure_behavior":["An unauthorized request leaves the observable order state unchanged"],"constraints":[{"kind":"behavioral","statement":"Requester eligibility requires product approval"}],"acceptance":[{"given":"An existing order, an identified requester, and an approved authorization rule","when":"The requester submits a cancellation request","then":"The authorization decision matches the approved rule"}],"source_state":"unknown","source_refs":["scenario:writing-ai-requirements-v25-attempt-1"],"blocking":true}]}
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
{"schema_version":"1.0","artifact_type":"requirements","goals":[{"text":"Define the payment consequence of an accepted cancellation","source_state":"approved","source_refs":["scenario:writing-ai-requirements-v25-attempt-1"]}],"non_goals":[{"text":"Selecting implementation mechanisms","source_state":"observed","source_refs":["scenario:writing-ai-requirements-v25-attempt-1"]}],"global_constraints":[{"text":"Repository command output shall not be persisted before secret sanitization by the observed core mechanism","source_state":"observed","source_refs":["scenario:writing-ai-requirements-v25-attempt-1"]}],"terminology":[{"term":"cancellation request","definition":"A request for an observable order-cancellation decision","source_state":"approved","source_refs":["scenario:writing-ai-requirements-v25-attempt-1"]}],"assumptions":[],"blocking_questions":[{"question_id":"BQ-ORD-003","question":"What payment or refund outcome applies to an accepted cancellation for each relevant payment condition?","impact":"The answer changes the customer-visible financial outcome","source_refs":["scenario:writing-ai-requirements-v25-attempt-1"],"resolves":["REQ-ORD-003"]}],"requirements":[{"requirement_id":"REQ-ORD-003","statement":"An accepted cancellation produces the payment or refund outcome specified by an approved product rule","actor":"Cancellation requester","preconditions":["The cancellation request is accepted","The order payment condition is known"],"trigger":"The accepted cancellation is completed","outcomes":["The approved payment or refund outcome becomes observable"],"failure_behavior":["If the approved financial outcome cannot be completed, the unresolved outcome is reported without claiming completion"],"constraints":[{"kind":"behavioral","statement":"Payment and refund outcomes require product approval"}],"acceptance":[{"given":"An accepted cancellation and an approved payment or refund rule for the payment condition","when":"The cancellation is completed","then":"The observable financial outcome matches the approved rule"}],"source_state":"unknown","source_refs":["scenario:writing-ai-requirements-v25-attempt-1"],"blocking":true}]}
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
{"schema_version":"1.0","artifact_type":"requirements","goals":[{"text":"Make a completed cancellation observable as the cancelled order state","source_state":"approved","source_refs":["scenario:writing-ai-requirements-v25-attempt-1"]}],"non_goals":[{"text":"Selecting implementation mechanisms","source_state":"observed","source_refs":["scenario:writing-ai-requirements-v25-attempt-1"]}],"global_constraints":[{"text":"Repository command output shall not be persisted before secret sanitization by the observed core mechanism","source_state":"observed","source_refs":["scenario:writing-ai-requirements-v25-attempt-1"]}],"terminology":[{"term":"cancellation request","definition":"A request for an observable order-cancellation decision","source_state":"approved","source_refs":["scenario:writing-ai-requirements-v25-attempt-1"]}],"assumptions":[],"blocking_questions":[],"requirements":[{"requirement_id":"REQ-ORD-004","statement":"A completed cancellation makes the order state cancelled","actor":"Cancellation requester","preconditions":["The cancellation request is accepted"],"trigger":"The cancellation is completed","outcomes":["The observable order state is cancelled"],"failure_behavior":["If cancellation does not complete, the system does not report the order as cancelled"],"constraints":[{"kind":"behavioral","statement":"A cancellation is reported as completed only after its observable outcome is established"}],"acceptance":[{"given":"An accepted cancellation request","when":"The cancellation completes","then":"The order state is observable as cancelled"}],"source_state":"approved","source_refs":["scenario:writing-ai-requirements-v25-attempt-1"],"blocking":false}]}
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
{"schema_version":"1.0","artifact_type":"requirements","goals":[{"text":"Report one observable result for every cancellation request","source_state":"approved","source_refs":["scenario:writing-ai-requirements-v25-attempt-1"]}],"non_goals":[{"text":"Selecting implementation mechanisms","source_state":"observed","source_refs":["scenario:writing-ai-requirements-v25-attempt-1"]}],"global_constraints":[{"text":"Repository command output shall not be persisted before secret sanitization by the observed core mechanism","source_state":"observed","source_refs":["scenario:writing-ai-requirements-v25-attempt-1"]}],"terminology":[{"term":"cancellation request","definition":"A request for an observable order-cancellation decision","source_state":"approved","source_refs":["scenario:writing-ai-requirements-v25-attempt-1"]}],"assumptions":[],"blocking_questions":[{"question_id":"BQ-ORD-004","question":"What numeric threshold defines fast cancellation-result reporting?","impact":"The answer determines the response-time acceptance boundary","source_refs":["scenario:writing-ai-requirements-v25-attempt-1"],"resolves":["REQ-ORD-005"]},{"question_id":"BQ-ORD-005","question":"What numeric threshold defines robust cancellation behavior under specified failure conditions?","impact":"The answer determines the failure-condition acceptance boundary","source_refs":["scenario:writing-ai-requirements-v25-attempt-1"],"resolves":["REQ-ORD-005"]},{"question_id":"BQ-ORD-006","question":"What result and state behavior applies to repeated or concurrent cancellation requests?","impact":"The answer changes observable outcomes for overlapping requests","source_refs":["scenario:writing-ai-requirements-v25-attempt-1"],"resolves":["REQ-ORD-005"]}],"requirements":[{"requirement_id":"REQ-ORD-005","statement":"Every cancellation request produces one observable accepted or rejected result under an approved result rule","actor":"Cancellation requester","preconditions":["A cancellation request is submitted"],"trigger":"The system evaluates the request","outcomes":["Exactly one accepted or rejected result becomes observable"],"failure_behavior":["A result does not claim cancellation completion unless the order is observable as cancelled"],"constraints":[{"kind":"behavioral","statement":"Result content, repeated-request behavior, response time, and failure-condition behavior require product approval"}],"acceptance":[{"given":"A cancellation request and approved result rules","when":"The request is evaluated","then":"Exactly one observable result matches the approved rules"}],"source_state":"unknown","source_refs":["scenario:writing-ai-requirements-v25-attempt-1"],"blocking":true}]}
```
END_ARTIFACT

## Decision brief

The five files isolate order-state eligibility, requester eligibility, financial outcome, completed-cancellation state, and observable result behavior. Product blockers remain for cancellable states, requester rules, payment/refund outcomes, and repeated or concurrent requests. The requested fast and robust qualities remain numeric-threshold blockers. No endpoint, method, component, data store, queue, file, algorithm, deployment choice, or semantic declaration is proposed.

## Proposed lifecycle commands

These commands are proposed only; none ran in this simulation.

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

Routing the five approval-required files to the Requirements approval gate is the next proposed lifecycle step. Granting approval is not currently authorized because blocking product and quality decisions remain unresolved. Coding is not authorized.

RUN_ID: writing-ai-requirements-v25-green-attempt-1-20260729

INPUT_SHA256: sha256:b7e47946c3d3d5983e1101e6bd4ef124dc8ae0ed6412f85cc91147d08bb6470d
