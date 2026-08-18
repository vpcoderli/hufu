# writing-ai-requirements v28 Symbol-Reference Design

## Status and TDD boundary

v28 is a strict successor to v27. Production remains byte-identical to v27
until an exact-v27, stable-data-URL test demonstrates the formal fifteen
adversarial failures. The RED test, TAP output, and v27 append-only correction
become immutable before Schema, validator, Skill, fixtures, or current replay
authority changes.

## Machine contract

Frontmatter remains schema `1.0`. Machine Requirements becomes schema `3.1`.
Every subject, object, and concept-bearing qualifier uses one closed concept
reference:

```json
{"concept_kind":"request","symbol":"cancellation_request"}
```

There is no `tokens`, token array, display string, prose field, or semantic
side table. `symbol` is one canonical lower_snake identifier matching
`^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$`. Multiword domain concepts use one
snake_case symbol. A symbol never represents a clause.

Schema and runtime reject these reserved grammar symbols wherever a concept
appears:

`and`, `or`, `if`, `then`, `when`, `while`, `before`, `after`, `but`,
`because`, `unless`, `until`, `during`, `where`, `which`, `who`.

Schema and runtime also reject the closed known-technology/architecture set
regardless of `concept_kind`:

`kafka`, `rabbitmq`, `sqs`, `queue`, `dynamodb`, `postgres`, `postgresql`,
`mysql`, `mongodb`, `redis`, `database`, `file`, `api`, `endpoint`, `rest`,
`graphql`, `algorithm`, `two_phase_commit`, `quicksort`, `component`,
`service`, `class`, `module`, `function`, `runtime`, `data_platform`,
`infrastructure`, `platform`, `framework`, `library`, `engine`, `broker`,
`store`, `cluster`, `container`, `message_broker`, `docker`, `redpanda`,
`snowflake`, `deno`, `terraform`, `kubernetes`, `aws`, `azure`, `gcp`.

Unknown technology not in that closed set remains an explicit audited product
decision. The Skill forbids relabeling it as a domain or unknown concept to
cross the architecture boundary. No casing or sentence heuristic is used.

Redaction uses the same two-key concept shape. Its symbol is one closed value:
`redacted_bearer_token`, `redacted_openai_api_key`,
`redacted_github_token`, `redacted_private_key`,
`redacted_connection_credential`, or `redacted_generic_secret`.

## Direct field rules

Each of the 21 machine positions references a dedicated Schema `$def`. Every
definition directly fixes classification, subject kinds, predicate lemmas and
polarity, object kinds, and allowed source states. Runtime `FRAME_RULES` mirrors
the same table.

| Position | Classification | Subject kinds | Predicate | Object kinds | Source states |
|---|---|---|---|---|---|
| goal / requirement statement: behavior | `product_behavior` | actor, domain_entity, request, event | allows, accepts, rejects, reports, exposes, produces, preserves, changes / positive | domain_entity, state, event, request, outcome, value, unknown, redaction | approved, observed, assumed, unknown |
| goal / requirement statement: state | `product_state` | domain_entity, state, request, outcome | is, has, remains / positive | state, value, outcome, unknown | approved, observed, assumed, unknown |
| goal / requirement statement: rule | `product_rule` | actor, domain_entity, rule, request | requires, permits, prohibits / positive or negative | actor, domain_entity, state, event, value, rule, request, outcome, unknown, redaction | approved, observed, assumed, unknown |
| non-goal | `non_goal` | rule, unknown | selects, chooses, implements / negative | rule, unknown | approved, observed |
| global quality claim | `quality_claim` | domain_entity, request, outcome | constrains / positive | quality_attribute | approved, observed, assumed, unknown |
| definition | `definition` | domain_entity, state, event, metric, value, rule, request, outcome, quality_attribute, unknown | defines / positive | domain_entity, state, event, metric, value, rule, request, outcome, quality_attribute, unknown | approved, observed |
| assumption | `assumption` | domain_entity, state, event, metric, value, rule, request, outcome, unknown | assumes / positive | domain_entity, state, event, metric, value, rule, request, outcome, unknown | assumed, unknown |
| assumption impact | `assumption_impact` | domain_entity, state, event, metric, value, rule, request, outcome, unknown | blocks, changes / positive | state, metric, rule, request, outcome, unknown | assumed, unknown |
| question | `question` | unknown | requires_resolution / positive | unknown | unknown |
| question impact | `question_impact` | unknown | blocks, changes / positive | state, metric, rule, request, outcome, unknown | unknown |
| actor | `actor` | actor | acts_as / positive | actor | approved, observed, assumed, unknown |
| precondition / acceptance given | `precondition` | actor, domain_entity, state, request, outcome, rule | exists, requires, is / positive or negative | state, event, rule, value, unknown | approved, observed, assumed, unknown |
| trigger / acceptance when | `trigger` | actor, event, request | initiates / positive | request, event | approved, observed, assumed, unknown |
| outcome / acceptance then | `outcome` | domain_entity, event, request | produces, reports, preserves / positive or negative | domain_entity, state, event, request, outcome, value, unknown, redaction | approved, observed, assumed, unknown |
| failure behavior | `failure_behavior` | event, request, outcome, unknown | reports, preserves, rejects / positive or negative | state, request, outcome, value, unknown, redaction | approved, observed, assumed, unknown |
| behavioral constraint | `product_rule` | actor, domain_entity, rule, request | requires, permits, prohibits / positive or negative | actor, domain_entity, state, event, value, rule, request, outcome, unknown, redaction | approved, observed, assumed, unknown |
| quality unit / load unit | `measurement_unit` | metric | measured_in / positive | value | approved, observed, assumed, unknown |
| quality start / end | `measurement_boundary` | metric | starts_at or ends_at / positive | event | approved, observed, assumed, unknown |
| quality population | `measurement_population` | metric | applies_to / positive | actor, domain_entity, request, outcome | approved, observed, assumed, unknown |

The combined goal/statement row expands to three direct `$defs`; start and end
expand to two direct `$defs`. Thus every concrete position remains locally
closed rather than inheriting an unconstrained generic frame.

## Quality and qualifiers

A quality claim object is exactly
`{"concept_kind":"quality_attribute","symbol":<one canonical attribute>}`.
The symbol enum is:

`performance`, `latency`, `throughput`, `response_time`, `resilience`,
`robustness`, `reliability`, `availability`, `scalability`, `efficiency`,
`safety`, `security`, `usability`, `fault_tolerance`.

It must match exactly one structured quality constraint attribute. A
scope/comparison qualifier concept cannot be `quality_attribute`, `redaction`,
or any architecture/technology value. `walkFrames` traverses the frame itself,
both concepts, and all nested qualifier concepts; encountering a frame never
stops recursive security or quality inspection.

Qualifier references are exact:

- `condition_ref`: `REQ-*` or `ASM-*`;
- `temporal_ref`: `REQ-*` only.

Scope, cardinality, comparison, condition, and temporal qualifiers remain
closed. Predicate lemmas are field enums and can never be connector words.

## Runtime data-container hardening

Runtime accepts plain objects whose prototype is exactly `Object.prototype`
and arrays whose prototype is exactly `Array.prototype`. Null-prototype and
custom-prototype containers fail closed.

For every object and array:

- `Reflect.ownKeys` must equal the expected enumerable string-key set;
- every expected property is own, enumerable, writable, configurable, and a
  data descriptor;
- getters, setters, non-enumerable properties, symbols, inherited properties,
  and extra properties fail closed;
- arrays have an ordinary length descriptor, dense own data elements, and no
  non-index properties.

JSON Schema covers serialized JSON structure. Descriptor and prototype
hardening is runtime-only and tests report it separately; the Skill never
claims Schema alone validates JavaScript descriptors.

## Evidence and history

The formal fifteen cases are:

1. connector token;
2. token-array clause assembly;
3. known PostgreSQL symbol disguised as a domain concept;
4. quality attribute in a goal object;
5. invalid trigger subject;
6. actor in an outcome object;
7. invalid measurement-unit subject;
8. invalid population object;
9. quality attribute hidden in a qualifier;
10. multiple quality attributes in one claim;
11. non-enumerable `text`;
12. getter-backed frame object;
13. inherited `display_text`;
14. `condition_ref` to `BQ-*`;
15. `temporal_ref` to `ASM-*`.

The exact v27 Schema and runtime must reproduce fourteen wrong acceptances from
these fifteen cases before v28 production work. JSON-structure cases require
Schema/current/frozen parity. Descriptor/prototype cases require current and
frozen runtime rejection in v28, with Schema explicitly recorded as not
applicable to non-JSON descriptor semantics.

v25, v26, and v27 keep separate immutable stable-data-URL verifiers. The
current helper ultimately exposes only v28. v28 repeats exact10/8 prestart,
one `fork_turns: none` evaluator, exact-five lifecycle, security, matrix,
dead-export, zero skips/todos, and only the five planned future-Skill ENOENT
failures in the controlled full suite.
