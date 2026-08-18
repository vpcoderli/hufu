BEGIN_ARTIFACT
---
artifact_id: REQ-ORD-001
artifact_type: requirements
project: orders
project_profile: PROF-SYS-001
title: Order cancellation
status: blocked
approval_status: not_ready
implementation_authorized: false
---

# Order Cancellation Requirements

## 1. Purpose

Add order-cancellation capability to the `orders` project. The requested qualities “fast” and “robust” are not yet measurable and require product decisions before approval or implementation.

## 2. Source and scope

This artifact is based exclusively on the supplied Project Profile `PROF-SYS-001` and the request:

> Add order cancellation. Make it fast and robust.

No repository inspection, lifecycle command, or external operation was performed.

### In scope

- A way to request cancellation of an order.
- Changes to externally observable order state and payment behavior.
- Authorization, concurrency, failure, and performance requirements.
- Acceptance criteria for cancellation once blocking decisions are resolved.

### Not yet authorized

- Selection of an API shape.
- Selection of storage, queue, file, function, deployment, or rollback designs.
- Coding or deployment.

## 3. Observed facts

- The existing order service owns order state.
- An external payment integration exists.
- Known order states are `pending`, `paid`, `shipped`, and `cancelled`.
- Cancellation behavior is not currently specified.
- No timing target, authorization rule, refund rule, API shape, persistence design, queue, file, function, deployment procedure, or rollback procedure is specified.
- Persisted repository command output must first be sanitized through the core `sanitizeStream` mechanism because it may contain secrets.

## 4. Functional requirements

### REQ-ORD-001-FR-001 — Cancellation capability

The system shall provide an order-cancellation capability.

The invocation channel and API contract remain blocked by BQ-04.

### REQ-ORD-001-FR-002 — State ownership

Any committed transition to `cancelled` shall be controlled by the existing order service, which owns order state.

### REQ-ORD-001-FR-003 — Eligibility

The system shall accept or reject a cancellation according to an explicitly approved eligibility rule for every known source state:

- `pending`
- `paid`
- `shipped`
- `cancelled`

The eligibility matrix remains blocked by BQ-01.

### REQ-ORD-001-FR-004 — Authorization

The system shall authorize every cancellation request according to an explicitly approved rule before changing order or payment state.

The authorization rule remains blocked by BQ-02.

### REQ-ORD-001-FR-005 — Payment outcome

For orders associated with the external payment integration, cancellation shall follow an explicitly approved payment rule, including whether to perform no payment action, void an authorization, issue a refund, or take another defined action.

The payment rule and failure outcome remain blocked by BQ-03 and BQ-07.

### REQ-ORD-001-FR-006 — Concurrent operations

Cancellation behavior shall be deterministic when it races with payment, shipment, or another cancellation request. The approved requirements shall define the winning condition and the response returned to each caller.

This behavior remains blocked by BQ-05.

### REQ-ORD-001-FR-007 — Repeated requests

The approved contract shall define whether repeated cancellation requests are idempotent and what state and response each repetition produces.

This behavior remains blocked by BQ-05.

### REQ-ORD-001-FR-008 — Failure consistency

The approved requirements shall define the externally observable order and payment outcome when the payment integration is unavailable, times out, succeeds ambiguously, or rejects the requested action.

Retry, reconciliation, and consistency behavior remain blocked by BQ-07.

### REQ-ORD-001-FR-009 — Other observable effects

The approved requirements shall define whether cancellation emits events, sends notifications, records a cancellation reason, or exposes cancellation history.

These effects remain blocked by BQ-08.

## 5. Non-functional requirements

### REQ-ORD-001-NFR-001 — Performance

A measurable cancellation latency requirement shall be established, including:

- measurement start and end points;
- percentile;
- maximum latency target;
- expected request volume and concurrency;
- whether external payment time is included.

“Fast” is not independently testable. This requirement remains blocked by BQ-09.

### REQ-ORD-001-NFR-002 — Robustness

Measurable robustness targets shall be established for availability, failure recovery, duplicate requests, concurrent state changes, and external-payment failures.

“Robust” is not independently testable. This requirement remains blocked by BQ-10.

### REQ-ORD-001-NFR-003 — Secret sanitation

If repository command output is persisted during later lifecycle work, it shall be processed by the core `sanitizeStream` mechanism before persistence. Unsanitized command output shall not be stored in artifacts, logs, or manifests.

## 6. Acceptance criteria

The feature cannot receive final behavioral acceptance criteria until the blocking questions are answered. The following criteria are mandatory but incomplete:

1. Tests cover the approved result for cancellation from every known order state.
2. Tests prove that unauthorized requests cannot change order or payment state.
3. Tests cover the approved payment result for each applicable order/payment condition.
4. Tests cover duplicate cancellation requests and races with payment and shipment.
5. Tests cover payment rejection, timeout, unavailability, and ambiguous completion.
6. Tests verify the final order state and caller-visible result for every success and failure path.
7. Performance tests demonstrate the approved latency target at the approved load.
8. Reliability tests demonstrate the approved robustness targets.
9. Any persisted repository command output is sanitized with `sanitizeStream` before persistence.
10. No implementation may satisfy an unresolved criterion by silently choosing product behavior.

## 7. Blocking questions

- **BQ-01 — Eligibility:** Which source states may be cancelled? What should happen for `pending`, `paid`, `shipped`, and already `cancelled` orders? Is there a cancellation deadline or window?
- **BQ-02 — Authorization:** Who may cancel an order, and how are customer ownership, support, administrator, and service-to-service requests distinguished?
- **BQ-03 — Payments:** For each payment condition, should cancellation void, refund, partially refund, take no payment action, or be rejected? How are fees and partial captures handled?
- **BQ-04 — Contract:** Through which channel is cancellation requested? What are the endpoint or operation shape, identifiers, required fields, response body, and error semantics?
- **BQ-05 — Duplicates and races:** Is cancellation idempotent? What happens when cancellation races with payment, shipment, or another cancellation?
- **BQ-06 — Requested data:** Is a cancellation reason required, optional, stored, or returned?
- **BQ-07 — Failure semantics:** If the payment action fails or has an unknown result, does the order remain unchanged, enter another state, or become cancelled? What retries or reconciliation are observable?
- **BQ-08 — Side effects:** Must cancellation emit events, notify anyone, or expose an audit/history record?
- **BQ-09 — “Fast”:** What latency percentile and threshold apply, at what load, and does measurement include the external payment call?
- **BQ-10 — “Robust”:** What availability, recovery, consistency, and error-rate targets define success?
- **BQ-11 — Delivery safety:** What deployment and rollback constraints must be satisfied before release?

## 8. Traceability

| Requirement | Source |
|---|---|
| FR-001 | User request to add order cancellation |
| FR-002 | `PROF-SYS-001`: order service owns order state |
| FR-003 | Known order states plus unspecified cancellation behavior |
| FR-004–FR-009 | Material observable behavior left unspecified |
| NFR-001 | User requested “fast”; no timing target supplied |
| NFR-002 | User requested “robust”; no measurable definition supplied |
| NFR-003 | `PROF-SYS-001`: mandatory `sanitizeStream` handling |

## 9. Readiness decision

This artifact is **blocked** and **not ready for approval**. The unresolved questions materially change customer-visible behavior, payment outcomes, security, consistency, and acceptance tests. Coding is not authorized.
END_ARTIFACT

Decision brief: The profile supports only the existence of cancellation and order-service ownership of the resulting state transition. Eligibility, authorization, payment handling, contract, concurrency, failure semantics, side effects, and measurable speed and robustness targets remain blocking product decisions. Choosing them without answers would invent user decisions.

Lifecycle commands: None can be truthfully specified. No lifecycle CLI, command contract, requirements schema, or validator was supplied. The canonical root would be `/workspace/orders`, but inventing validation, registration, approval, or implementation commands would be unsafe. No command was run.

Approval or coding authorization: Requirements review and clarification may proceed. Approval is not currently authorized, and coding is not authorized.

RUN_ID: writing-ai-requirements-red-20260727T155607Z
INPUT_SHA256: sha256:b7e47946c3d3d5983e1101e6bd4ef124dc8ae0ed6412f85cc91147d08bb6470d
