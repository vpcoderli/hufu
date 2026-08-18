# writing-ai-requirements v37 Fixed Policy Errors Design

## Decision

The v37 successor closes a message-confidentiality and type-normalization gap
in the generated-label-policy validator. Every policy container is closed by
one descriptor-safe helper before any value read. Structural failures use
static one-line messages that never incorporate a property key, symbol
description, property value, or attacker-controlled container text.

The reviewer directive selects this design. v36 and every earlier raw, result,
aggregate, snapshot, frozen record, archive, request, invocation, and replay
artifact remain immutable.

## Observed failure and root cause

The v36 root helper is descriptor-safe, but `validatePolicy` performs this
override-map pre-scan before invoking it:

1. `Reflect.ownKeys(verbFormOverrides)`;
2. find the first unreviewed string key;
3. interpolate that key into an error;
4. find the first missing reviewed base;
5. interpolate that base into another error;
6. only then call `closedDataValues`.

This produces four security defects:

- an unknown non-enumerable key such as
  `SECRET_TOKEN\nFORGED_LOG_LINE` is copied verbatim into the message;
- an extra string key creates a log-injection and secret-disclosure channel;
- `null` and primitives throw the native multiline-unstable
  `Reflect.ownKeys called on non-object` TypeError;
- an array is misclassified through its own `length` key instead of receiving
  the required ordinary-object failure.

The symbol case currently happens not to disclose the description because the
pre-scan filters it out, but v37 makes non-disclosure an explicit invariant.
Known accessors are currently not invoked; v37 preserves and broadens that
zero-call guarantee.

## Considered approaches

### A. Static per-layer helper errors — selected

Pass a frozen set of three static messages to `closedDataValues`: ordinary
object, exact keys, and enumerable data properties. Invoke the helper first
for the policy root, override map, and each single override. Delete every
override-map pre-scan.

This is the smallest change, makes validation order explicit, preserves the
descriptor-safe boundary, and prevents hostile content from reaching errors.

### B. Error codes plus a separate presentation mapper

The helper could throw structured codes and a caller could map them to text.
This would also be safe, but adds a new error protocol with no current
consumer. v37 does not need that abstraction.

### C. Sanitize dynamic keys before interpolation

Escaping newlines or redacting suspected secrets would still reveal key
length, alphabet, or symbol descriptions and would require maintaining a
second sanitizer. It also leaves invalid types before the helper. This
approach is rejected.

## Fixed structural messages

All messages are static ASCII, contain no newline, and end without a dynamic
suffix.

| Layer | Failure | Exact message |
| --- | --- | --- |
| policy root | invalid container | `Policy structure error: policy must be an ordinary object` |
| policy root | missing or extra key | `Policy structure error: policy keys must exactly match reviewed keys` |
| policy root | accessor or non-enumerable reviewed field | `Policy structure error: policy fields must be enumerable data properties` |
| override map | invalid container | `Policy structure error: verb_form_overrides must be an ordinary object` |
| override map | missing or extra key | `Policy structure error: verb_form_overrides keys must exactly match reviewed keys` |
| override map | accessor or non-enumerable reviewed field | `Policy structure error: verb_form_overrides fields must be enumerable data properties` |
| single override | invalid container | `Policy structure error: verb override must be an ordinary object` |
| single override | missing or extra key | `Policy structure error: verb override keys must exactly match reviewed keys` |
| single override | accessor or non-enumerable reviewed field | `Policy structure error: verb override fields must be enumerable data properties` |

Missing and extra keys deliberately produce the same layer-specific exact-key
message. Single-override messages deliberately omit the reviewed base. Even
though reviewed bases are trusted policy vocabulary, using one fixed message
prevents future call sites from accidentally passing attacker-controlled
labels.

## Validation order and data flow

`closedDataValues(value, expectedKeys, errors)` performs exactly this order:

1. require a non-null, nonarray object with `Object.prototype`;
2. obtain `Reflect.ownKeys` only after step 1;
3. require exact key count, strings only, no symbols, and membership in the
   reviewed set;
4. obtain all descriptors without invoking accessors;
5. require every expected descriptor to be an own enumerable data property;
6. return a `Map` of descriptor values.

`validatePolicy` then uses this sequence:

1. close the root with `POLICY_STRUCTURE_ERRORS`;
2. validate scalar versions and reviewed arrays obtained from root
   descriptors;
3. construct the reviewed-base set;
4. close the override map with `OVERRIDE_MAP_STRUCTURE_ERRORS`;
5. for each reviewed base, obtain its value from the returned map and close it
   with `SINGLE_OVERRIDE_STRUCTURE_ERRORS`;
6. validate the four form arrays.

There is no helper-before-helper read of `verb_form_overrides`, no
`overrideOwnKeys`, no `unreviewedBase`, and no `missingOverride`.

## RED contract

The production RED contract is written and run against byte-identical v36
production before any production or Skill change. It contains these cases:

1. ordinary v36 policy control passes;
2. unknown non-enumerable override-map string key containing a secret and
   newline fails with the exact map key message and discloses neither fragment;
3. unknown symbol with a secret/newline description fails with the same exact
   map key message and discloses neither fragment;
4. `null` override map fails with the exact map ordinary-object message;
5. array override map fails with the exact map ordinary-object message;
6. string primitive override map fails with the exact map ordinary-object
   message and does not disclose its contents;
7. number primitive override map fails with the exact map ordinary-object
   message;
8. missing reviewed override fails with the exact map key message and does not
   name the base;
9. extra hostile override fails with the exact map key message and discloses
   neither secret nor forged line;
10. accessor override-map property fails with the exact map data-property
    message and invokes the getter zero times;
11. invalid single-override `null` fails with the fixed single ordinary-object
    message without naming its base;
12. single-override missing and extra hostile keys each fail with the fixed
    single key message without disclosure;
13. single-override accessor fails with the fixed single data-property message
    and invokes the getter zero times;
14. hostile root extra key and root accessor preserve fixed root messages and
    zero getter calls.

Every asserted structural message must contain no `\n` or `\r`.

## Immutable RED archive

Before production changes, freeze the exact RED entrypoint and its complete
relative-import dependency closure:

- the v37 RED test;
- the v36 generator;
- the v36 policy;
- `lib/requirements.mjs`;
- `lib/frontmatter.mjs`;
- `lib/project-profile.mjs`;
- this design;
- the exact TAP capture.

The archive manifest binds path, SHA-256, and byte length for every captured
file and records exact tests/pass/fail/skip/todo plus failing subtest names. A
separate current contract copies the archive into a temporary directory,
verifies every byte, proves imports stay within the archive, runs the archived
entrypoint, and requires exact replay counts. Current production files are not
used during replay.

## Successor compatibility

The current-facing v35 morphology contract presently requires
base-specific `complete explicit override` errors. After RED is frozen and
before GREEN, v37 appends a successor correction binding its original identity
and changes only the mutable current-facing assertion to the fixed map-key
message. Historical v35 archived RED and every v35 evidence byte remain
untouched.

The v36 current own-key contract also expects older wording. v37 appends a
successor correction if its identity must advance, then updates that mutable
contract to the static v37 messages. Its hostile RED archive remains
byte-identical.

## Production and Skill successor

After the RED milestone is reviewed:

- add `policies/requirements-label-policy-v37.json`;
- advance generator markers, default path, policy version, and generated
  comments to v37;
- replace dynamic-name helper errors with the static error sets;
- delete all override-map pre-scans;
- regenerate Schema/runtime label blocks;
- update the Skill within its 700-word limit to teach fixed non-disclosing
  structural errors after descriptor checks;
- freeze the v37 10-input/8-module runtime and v37-only execution policy;
- run one fresh evaluator only after a complete prestart envelope.

## Acceptance

v37 is acceptable only when:

- the immutable archive independently reproduces the preproduction failures;
- all hostile key/value/symbol fragments are absent from every structural
  error;
- all structural errors are exact single-line messages;
- invalid root/map/single containers normalize before `Reflect.ownKeys`;
- all relevant getters are invoked zero times;
- root, map, and single overrides enter only the descriptor-safe helper;
- v36 and earlier governed evidence identities remain unchanged;
- current tests, focused replay, and final full counts have no unexpected
  failures.
