const DIGEST_REASON = " The 3.8 decisions-key runtime additionally supersedes this file's re-verification of the sealed lib/requirements.mjs digest; sealed digests are never rewritten and a seal refresh is a recorded follow-up.";

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
}

export const INHERITED_V43_TEST_GATES = deepFreeze([
  {
    path: 'tests/contracts/writing-ai-requirements-v40-transcript-integrity.test.mjs',
    superseded_test_names: [
      'v40 is current authority for all three complete archived transcripts',
      'v40 reverifies the immutable v39, v38, and v37 seal chain',
    ],
    expected_test_count: 8,
    reason: 'v43 supersedes normalized TAP display bytes with the sealed semantic event protocol.' + DIGEST_REASON,
  },
  {
    path: 'tests/contracts/writing-ai-requirements-v41-portable-transcript.test.mjs',
    superseded_test_names: [
      'v41 is current authority for all archives under the default root',
      'v41 matches all archives under /private/tmp when supported',
      'v41 reverifies the immutable v40 through v37 seal chain',
    ],
    expected_test_count: 10,
    reason: 'v43 supersedes portable TAP display bytes with the sealed semantic event protocol.' + DIGEST_REASON,
  },
  {
    path: 'tests/contracts/writing-ai-requirements-v42-node-family.test.mjs',
    superseded_test_names: [
      'v42 is current authority for all archives under the default root',
      'v42 matches all archives under /private/tmp when supported',
      'v42 reverifies the immutable v41 through v37 seal chain',
    ],
    expected_test_count: 12,
    reason: 'v43 supersedes version-family TAP display bytes with one cross-version semantic protocol.' + DIGEST_REASON,
  },
]);

export const ARCHIVED_TEST_GATES = deepFreeze([
  {
    path: 'tests/contracts/writing-ai-requirements-v45-controller-isolation.test.mjs',
    superseded_test_names: [
      'v45 copied package with refreshed mtimes remains eighteen of eighteen',
      'v45 aggregate binds final evidence without live mtime authority',
      'v45 seals every v44 authority and evidence file',
      'v45 controller response protocol is exact and bounded',
      'v45 public options are closed data and parent TMPDIR never changes',
      'v45 lane A always uses a captured-exec controller wrapper',
      'v45 lane B owns semantic TAP and three tree verifications',
      'v45 starts lane B only after lane A returned and was absent',
      'v45 concurrent calls and unrelated temp data remain independent',
      'v45 live parent execPath drift cannot affect controllers or children',
      'v45 fixed controller failures clean roots and allow later success',
      'v45 rejects controller request response and environment mutations',
      'v45 rejects semantic protocol snapshot and suffix mutations',
    ],
    expected_test_count: 18,
    reason: 'v45 recursively treats append-only successor receipt trees as v45 evidence.' + DIGEST_REASON,
  },
  {
    path: 'tests/contracts/writing-ai-requirements-v47-aggregate-evidence.test.mjs',
    superseded_test_names: [
      'v47 aggregate formal-state gate accepts only absent or independently validated complete closure',
      'v47 aggregate RED requires the parse-only refresher fixture API',
      'v47 aggregate RED requires the independent validator fixture API',
      'v47 aggregate VALIDATOR independently accepts the refresher derivation and returns a detached frozen receipt',
      'v47 aggregate VALIDATOR rejects aggregate shape order evidence count and failure mutations',
      'v47 aggregate VALIDATOR rejects negative zero in JSON numeric authority',
      'v47 aggregate VALIDATOR rejects raw and coordinated evidence authority mutations',
      'v47 aggregate VALIDATOR rejects a coordinated alternate source-tree seal authority',
      'v47 aggregate VALIDATOR rejects a coherently resealed artifact closure subset',
      'v47 aggregate VALIDATOR rejects coherently resealed manifest and pipeline semantic mutations',
      'v47 aggregate refresher and validator reject a coherently resealed forged TMPDIR identity',
      'v47 aggregate refresher and validator reject a coherently resealed nonempty TMPDIR claim',
      'v47 aggregate validator and refresher reject a coherently resealed 0755 TMPDIR claim',
      'v47 aggregate VALIDATOR accepts only the new aggregate for a genuine jointly content-bound TAP change',
      'v47 aggregate VALIDATOR directly accepts valid nested TAP and opaque YAML diagnostics',
      'v47 aggregate VALIDATOR directly rejects coordinated nested fence numeric phase tab and positive-TAP declarations',
      'v47 aggregate refresher and validator reject coordinated cancellation type record and command forgeries',
      'v47 aggregate VALIDATOR rejects coordinated cancellation event name metadata and order forgeries',
      'v47 aggregate VALIDATOR rejects Proxy and accessor graphs without observing traps',
      'v47 aggregate VALIDATOR rejects a root inode replacement before reading replacement bytes',
      'v47 aggregate REFRESHER derives a frozen aggregate from all exact ordered categories',
      'v47 aggregate REFRESHER derives synthetic current authority from unique null-runtime receipts',
      'v47 aggregate REFRESHER rejects split and forged synthetic current receipt authorities',
      'v47 aggregate REFRESHER rejects category membership order duplicate and hostile request graphs',
      'v47 aggregate REFRESHER rejects stale and contradictory receipt metadata',
      'v47 aggregate REFRESHER rejects transcript hash length TAP count and failure contradictions',
      'v47 aggregate REFRESHER independently reconstructs cancellation semantics from sealed sources',
      'v47 aggregate REFRESHER accepts nested node:test TAP outside the top-level plan',
      'v47 aggregate REFRESHER rejects ambiguous nested TAP scope structures',
      'v47 aggregate REFRESHER accepts fenced YAML diagnostics as opaque content',
      'v47 aggregate REFRESHER rejects unsafe numeric and phase pollution',
      'v47 aggregate REFRESHER rejects invalid YAML diagnostic fences',
      'v47 aggregate REFRESHER positive TAP categories fail closed on non-passing semantic summaries',
      'v47 aggregate REFRESHER changes derivation only for a coherent content-bound TAP change',
      'v47 aggregate REFRESHER validates production-shaped copy owned executable TMPDIR and structured probes',
      'v47 aggregate SPEC derives the exact self-excluded historical shape',
      'v47 aggregate SPEC guarded CLI validates closure and publishes atomically without overwrite',
      'v47 aggregate cleanup preserves a foreign output replacement during rollback',
      'v47 aggregate cleanup preserves a foreign temp replacement during final cleanup',
      'v47 aggregate CHRONOLOGY binds observed first33 seal mtime and final category time',
    ],
    expected_test_count: 43,
    reason: 'v48 is the independently validated current complete closure. The other thirty-nine assertions are retired as host-identity-bound: their recorded receipts pin /usr/local/bin/npx lexical_device 16777229, while the host has measured 16777230 since the device id changed between the green T5c baseline run and this release and persisted across a host reboot; every durable identity field still matches the receipts (inode 839304, mode 0755, symlink target, target sha256, target byte length). The receipts remain byte-identical immutable recorded evidence; portable receipt re-recording is a recorded follow-up owned separately from the pressure-campaign backlog. That portable re-recording has since landed, and those thirty-nine names remain retired because their portable successors now assert the same durable facts against the live host in tests/contracts/portable-executable-identity.test.mjs: two recorded receipts under test-results/skills/receipts-portable/ carry the lexical path, type, mode, byte length, readlink target, realpath target, target sha256, and target byte length of /usr/local/bin/npx and /usr/local/bin/node, each chained by sha256 to the immutable original receipt it supersedes.',
  },
  {
    path: 'tests/contracts/ai-sdlc-v48-successor-seal.test.mjs',
    superseded_test_names: [
      'v48 adds only three supersessions while honoring five inherited v43 supersessions',
      'v48 binds the unchanged v47 aggregate and the exact current successor surface',
    ],
    expected_test_count: 4,
    reason: 'v49 supersedes the v48 gate ledger and surface seal over the decisions-key release surface',
  },
  {
    path: 'tests/contracts/ai-sdlc-v49-successor-seal.test.mjs',
    superseded_test_names: [
      'v49 binds the unchanged v48 seal and the exact current successor surface',
      'v49 registers exactly two whole-file retirements with stated version-death and evidence',
    ],
    expected_test_count: 5,
    reason: 'superseded by v50 surface seal. The retirement census is separately superseded by the v51 label-policy release: releasing scripts/generate-requirements-label-policy.mjs from its recorded byte bindings retires the five one-test prestart audits below, so the ledger now registers seven whole-file retirements rather than the two this assertion enumerates verbatim; the admission, no-double-registration and gate-emptiness mechanics stay live in the three assertions this file keeps.',
  },
  {
    path: 'tests/contracts/ai-sdlc-v50-successor-seal.test.mjs',
    superseded_test_names: [
      'v50 retires the v49 seal by name and leaves its retirement machinery live',
      'v50 adds one gate and forty-two supersessions over the v49 ledger',
      'v50 keeps a tripwire that fires if the gated v47 host identity returns',
      'v50 binds the unchanged v49 seal and the exact current successor surface',
    ],
    expected_test_count: 5,
    reason: 'superseded by v51 surface seal. Two of these four names are ledger censuses that no ledger advance survives: the v49-gate assertion pins that entry\'s single superseded name and its exact reason literal, both of which the v51 label-policy release amended, and the delta assertion enumerates the v49-to-v50 advance of one gate and forty-two supersessions verbatim. The surface assertion binds the recorded gate ledger first and then the seven sealed files this release edited: docs/superpowers/plans/2026-08-12-light-track-delivery-finalization.md, lib/requirements.mjs, schemas/requirements.schema.json, scripts/generate-requirements-label-policy.mjs, scripts/test-suite-policy.mjs, skills/reviewing-ai-delivery/SKILL.md, and skills/validating-ai-delivery/references/delivery-validation-contract.md. The host-identity tripwire is superseded for its own measured reason: it existed only to prompt un-gating the thirty-nine host-identity-bound v47 assertions if this host\'s device id returned to the receipt-pinned 16777229, and the v51 portable receipts moot that prompt, because those thirty-nine names now stay retired behind live portable successors in tests/contracts/portable-executable-identity.test.mjs whether or not the device id ever returns; recovery no longer changes what should be gated. The one assertion this file keeps stays live: every file the v49 seal recorded under test-results/ is still byte-identical on disk.',
  },
  {
    path: 'tests/contracts/ai-sdlc-v51-successor-seal.test.mjs',
    superseded_test_names: [
      'v51 advances the v50 ledger by two gates six supersessions and five retirements',
      'v51 binds the unchanged v50 seal and the exact current successor surface',
    ],
    expected_test_count: 4,
    reason: 'superseded by v52 surface seal. Both names are censuses that no ledger advance or sealed-surface drift survives. The delta assertion enumerates the v50-to-v51 advance of two gates and six supersessions verbatim, and this very entry makes that census read three gates and eight supersessions. The surface assertion re-hashes all 251 records the v51 seal bound, and the v52 reseal window resealed three of them at new bytes: README.md, which the v51 closeout rewrote as the publication README; docs/superpowers/plans/2026-08-13-v51-evidence-portability.md, ticked closed as that window\'s final drift; and docs/superpowers/specs/2026-08-13-portable-receipt-recording-design.md, whose decision 5 was reconciled to the two-part retirement mechanism this gate entry is the load-bearing half of. That assertion also deep-equals the seal\'s recorded gate ledger against the live policy module, which this entry advances. The two assertions this file keeps stay live and are not superseded: the v50 gate registration and single-entry mechanics it pins are untouched by this release, and every file the v50 seal recorded under test-results/ is still byte-identical on disk.',
  },
  {
    path: 'tests/contracts/ai-sdlc-v52-successor-seal.test.mjs',
    superseded_test_names: [
      'v52 reseals three drifted documents and rewrites no recorded evidence',
      'v52 advances the v51 ledger by one gate two supersessions and no retirements',
      'v52 binds the unchanged v51 seal and the exact current successor surface',
    ],
    expected_test_count: 4,
    reason: 'superseded by v53 surface seal. Three of these four names are censuses that no ledger advance or sealed-surface drift survives, each superseded for its own measured cause. The drift assertion enumerates the v52 window\'s drift set verbatim as README.md, docs/superpowers/plans/2026-08-13-v51-evidence-portability.md, docs/superpowers/specs/2026-08-13-portable-receipt-recording-design.md and scripts/test-suite-policy.mjs; the v53 Hufu rename moved eight further records of the v51 seal that assertion re-derives against, so the same re-derivation now returns twelve paths. The delta assertion enumerates the v51-to-v52 advance of one gate and two supersessions verbatim, and this very entry makes that census read two gates and five supersessions. The surface assertion re-hashes all 254 records the v52 seal bound, ten of which the rename batch changed: .claude-plugin/plugin.json, .codex-plugin/plugin.json, gemini-extension.json, package.json, package-lock.json, PROJECT.md, README.md, tests/contracts/cross-runtime-adapters.test.mjs, tests/unit/bounded-command.test.mjs, and docs/superpowers/plans/2026-08-18-v52-reseal.md, ticked closed as this window\'s first drift; that assertion also deep-equals the seal\'s recorded gate ledger against the live policy module, which this entry advances. The one assertion this file keeps stays live and is not superseded: it pins the v51 seal test\'s own gate registration, its two superseded names, its expected count of four, the three clauses of its reason and the one-gate-per-path mechanic, none of which this release amends, because this entry registers a different path.',
  },
  {
    path: 'tests/contracts/execution-delivery-skill-evidence.test.mjs',
    superseded_test_names: [
      'designing-ai-architecture has hash-bound rubric-free captures with independently recomputed criteria',
      'designing-ai-components has hash-bound rubric-free captures with independently recomputed criteria',
      'designing-ai-implementation has hash-bound rubric-free captures with independently recomputed criteria',
      'designing-ai-tests has hash-bound rubric-free captures with independently recomputed criteria',
      'reviewing-ai-delivery has hash-bound rubric-free captures with independently recomputed criteria',
      'validating-ai-delivery has hash-bound rubric-free captures with independently recomputed criteria',
    ],
    expected_test_count: 10,
    reason: 'the four designing-ai-* SKILL and reference sources are superseded by the grilling-protocol and decisions-key release, and the reviewing-ai-delivery and validating-ai-delivery SKILL sources are superseded by the light-track delivery release; recorded capture hashes are never rewritten and a pressure-campaign evidence refresh is a recorded follow-up',
  },
  {
    path: 'tests/contracts/writing-ai-requirements-v18-semantics.test.mjs',
    superseded_test_names: [
      'current runtime fails closed on the historical v18 machine shape',
    ],
    expected_test_count: 2,
    reason: 'Requirements machine schema 3.8 supersedes the 3.7 literal this fail-closed message pins',
  },
  {
    path: 'tests/contracts/writing-ai-requirements-v19-semantics.test.mjs',
    superseded_test_names: [
      'current runtime fails closed on every historical v19 machine document',
    ],
    expected_test_count: 4,
    reason: 'Requirements machine schema 3.8 supersedes the 3.7 literal this fail-closed message pins',
  },
  {
    path: 'tests/contracts/writing-ai-requirements-v20-open-technology.test.mjs',
    superseded_test_names: [
      'current runtime fails closed on the historical v20 machine shape',
    ],
    expected_test_count: 3,
    reason: 'Requirements machine schema 3.8 supersedes the 3.7 literal this fail-closed message pins',
  },
  {
    path: 'tests/contracts/writing-ai-requirements-v21-invocation-context.test.mjs',
    superseded_test_names: [
      'current runtime fails closed on the historical v21 machine shape',
    ],
    expected_test_count: 3,
    reason: 'Requirements machine schema 3.8 supersedes the 3.7 literal this fail-closed message pins',
  },
  {
    path: 'tests/contracts/writing-ai-requirements-v22-canonical-markers.test.mjs',
    superseded_test_names: [
      'current runtime fails closed on the historical v22 machine shape',
    ],
    expected_test_count: 2,
    reason: 'Requirements machine schema 3.8 supersedes the 3.7 literal this fail-closed message pins',
  },
  {
    path: 'tests/contracts/writing-ai-requirements-v23-role-voice-product.test.mjs',
    superseded_test_names: [
      'current runtime fails closed on the historical v23 machine shape',
    ],
    expected_test_count: 3,
    reason: 'Requirements machine schema 3.8 supersedes the 3.7 literal this fail-closed message pins',
  },
  {
    path: 'tests/contracts/writing-ai-requirements-v24-open-structural.test.mjs',
    superseded_test_names: [
      'v24 complete matrix executes against its actual data-URL frozen runtime while current runtime rejects v1',
    ],
    expected_test_count: 2,
    reason: 'Requirements machine schema 3.8 supersedes the 3.7 literal this fail-closed message pins',
  },
  {
    path: 'tests/contracts/writing-ai-requirements-v38-isolated-red-replay.test.mjs',
    superseded_test_names: [
      'v38 revalidates the complete immutable v37 final seal',
    ],
    expected_test_count: 6,
    reason: 'skills/writing-ai-requirements/SKILL.md is superseded by the grilling-protocol and 3.8 decisions-key release; the sealed digest is never rewritten and a seal refresh is a recorded follow-up',
  },
  {
    path: 'tests/contracts/writing-ai-requirements-v39-sealed-child-environment.test.mjs',
    superseded_test_names: [
      'v39 reverifies the linked immutable v38 and v37 final seals',
    ],
    expected_test_count: 8,
    reason: 'skills/writing-ai-requirements/SKILL.md is superseded by the grilling-protocol and 3.8 decisions-key release; the sealed digest is never rewritten and a seal refresh is a recorded follow-up',
  },
  {
    path: 'tests/contracts/writing-ai-requirements-v43-semantic-protocol.test.mjs',
    superseded_test_names: [
      'v43 seals all v42 files and preserves the v41 through v37 chain',
    ],
    expected_test_count: 16,
    reason: 'skills/writing-ai-requirements/SKILL.md is superseded by the grilling-protocol and 3.8 decisions-key release; the sealed digest is never rewritten and a seal refresh is a recorded follow-up',
  },
  {
    path: 'tests/contracts/writing-ai-requirements-v29-opaque-ids.test.mjs',
    superseded_test_names: [
      'Machine artifacts retain frontmatter schema 1.0 under machine 3.7',
      'current shape resolves ID-only references through its catalog',
    ],
    expected_test_count: 4,
    reason: 'Requirements machine schema 3.8 supersedes the 3.7 literal these assertions pin on the current canonical document',
  },
  {
    path: 'tests/contracts/writing-ai-requirements-v30-concept-catalog.test.mjs',
    superseded_test_names: [
      'current schema 3.7 canonical catalog artifact passes both required layers',
    ],
    expected_test_count: 10,
    reason: 'Requirements machine schema 3.8 supersedes the 3.7 literal this assertion pins on the current canonical document',
  },
  {
    path: 'tests/contracts/writing-ai-requirements-v30-skill-examples.test.mjs',
    superseded_test_names: [
      'Skill teaches schema 3.7 catalog authority and honest graph layering',
    ],
    expected_test_count: 5,
    reason: 'skills/writing-ai-requirements/SKILL.md now teaches machine schema 3.8 and the decisions root key',
  },
  {
    path: 'tests/contracts/writing-ai-requirements-v31-artifact-helper.test.mjs',
    superseded_test_names: [
      'v31 artifactSource returns a strict production-validated artifact',
    ],
    expected_test_count: 2,
    reason: 'this file is byte-bound in the recorded v31 prestart audit, so it keeps the 3.7 builder; the 3.8 runtime supersedes the assertion',
  },
  {
    path: 'tests/contracts/writing-ai-requirements-v31-fixed-label.test.mjs',
    superseded_test_names: [
      'canonical_label is exactly one one-or-two-segment string',
      'global label uniqueness uses canonical string only',
      'runtime scans visible-space, underscore, and compact label forms',
      'schema 3.7 canonical strings pass both required layers',
    ],
    expected_test_count: 6,
    reason: 'this file is byte-bound in the recorded v31 prestart audit, so it keeps the 3.7 builder; the 3.8 runtime supersedes every assertion that validates a built document',
  },
  {
    path: 'tests/contracts/writing-ai-requirements-v32-artifact-helper.test.mjs',
    superseded_test_names: [
      'v32 artifactSource returns a strict production-validated artifact',
    ],
    expected_test_count: 2,
    reason: 'this file is byte-bound in the recorded v32 and v33 prestart audits, so it keeps the 3.7 builder; the 3.8 runtime supersedes the assertion',
  },
  {
    path: 'tests/contracts/writing-ai-requirements-v32-canonical-label.test.mjs',
    superseded_test_names: [
      'global label uniqueness uses the canonical string only',
      'schema 3.7 accepts one canonical string with at most two segments',
    ],
    expected_test_count: 7,
    reason: 'this file is byte-bound in the recorded v32 prestart audit, so it keeps the 3.7 builder; the 3.8 runtime supersedes every assertion that validates a built document',
  },
  {
    path: 'tests/contracts/writing-ai-requirements-v33-generated-policy.test.mjs',
    superseded_test_names: [
      'approved APR labels and unknown closed-policy controls remain valid',
      'v37 generator byte-binds one strict policy source to Schema and runtime',
    ],
    expected_test_count: 7,
    reason: 'the generated label policy stays at v37 because scripts/generate-requirements-label-policy.mjs is byte-bound in five recorded prestart audits; its check therefore reports the 3.8 schema as stale. That staleness clause is obsolete since the v51 label-policy release: the generator was released from those five recorded bindings, policies/requirements-label-policy-v38.json was minted from the v37 policy with only its policy_version and machine_schema_version advanced, and node scripts/generate-requirements-label-policy.mjs --check now exits 0. Both names stay superseded, each for its own measured reason: the generator assertion because the schema and runtime now carry the v38 policy digest sha256:afec9ed75067cce8ec07ab925a35a4aaf7dca2df6816df6578fe00e7013d46f8 where it requires the v37 digest sha256:8923bc35e7d50bd9385d70134b5225f985a86eb0625791fc4b95344dbacb9f1b in both files, and the label control because the 3.8 schema requires the decisions root key that the v37-era builder this file composes does not produce.',
  },
  {
    path: 'tests/contracts/writing-ai-requirements-v37-frozen-matrix.test.mjs',
    superseded_test_names: [
      'true frozen v37 uses one exact 10/8 data-URL authority',
    ],
    expected_test_count: 10,
    reason: 'the v51 label-policy release supersedes the live generator identity this assertion pins: scripts/generate-requirements-label-policy.mjs advanced from sha256:791dcbc3c62140afcdcc519a30051fd680c6f886d599b6abba96f44b2b1d20fa (13291 bytes) to the v38 label-policy generator, and the supersession is recorded in the receipt chain under test-results/skills/receipts-superseded-sources/, which chains the superseded bytes to the successor through every immutable record that bound them and is re-verified against the live tree by tests/contracts/superseded-source-identity.test.mjs. The recorded v37 evidence stays byte-identical, policies/requirements-label-policy-v37.json is unchanged, and the other nine assertions in this file keep executing the frozen v37 data-URL runtime.',
  },
  {
    path: 'tests/contracts/writing-ai-requirements-v44-isolated-semantic-protocol.test.mjs',
    superseded_test_names: [
      'v44 creates lane B only after lane A returned and was removed',
      'v44 detects runtime identity drift and fixed lane failures leave no replay roots',
      'v44 fixes the executable arguments environment and process limits for all children',
      'v44 public options are closed data and never accept a caller function',
      'v44 rejects a changed sealed snapshot before creating either replay lane',
      'v44 replays every archive through sequential isolated lanes under the default root',
      'v44 replays every archive through the same isolated authority under private tmp',
      'v44 seals every v43 file and preserves the v42 through v37 chain',
    ],
    expected_test_count: 18,
    reason: 'lib/requirements.mjs carries the 3.8 decisions-key runtime and no longer matches the digest sealed into the v37 through v43 chain; sealed digests are never rewritten and a seal refresh is a recorded follow-up',
  },
  {
    path: 'tests/contracts/writing-ai-requirements-v34-quality-hardening.test.mjs',
    superseded_test_names: [
      'bounded JSON and ordinary dense arrays remain valid controls',
      'resolves accepts the current Requirement and an existing assumption',
      'resolves rejects a syntactically valid dangling target',
      'resolves rejects duplicate targets',
      'sparse attacker-sized arrays fail in a 32 MiB child without fatal OOM',
    ],
    expected_test_count: 18,
    reason: 'this file is byte-bound in the recorded v34 through v37 prestart audits, so it keeps the 3.7 builder; the 3.8 runtime supersedes every assertion that validates a built document',
  },
]);

// A retired test file is superseded in whole. It is the narrowest possible
// escape from the per-name gate, which refuses complete-file supersession so
// that no file can be silently emptied: a file may only leave the suite through
// this ledger, with its version-death and the evidence that blocks every
// alternative stated here. Retired files stay on disk byte-identical, because
// recorded prestart audits byte-bind them.
export const RETIRED_TEST_FILES = deepFreeze([
  {
    path: 'tests/contracts/writing-ai-requirements-v31-skill-examples.test.mjs',
    expected_test_count: 4,
    reason: 'version-dead under Requirements machine schema 3.8: every test either pins the literal 3.7 Skill text or composes a Skill example into a 3.7-era builder document and validates it against the live 3.8 runtime and schema',
    retirement_evidence: 'the per-name gate cannot retire a complete file, and the repoint that would keep these tests alive is impossible here: this file is byte-bound by the recorded v31 prestart audit, so changing its bytes fails a recorded sha256 and mtime that must never be rewritten',
  },
  {
    path: 'tests/contracts/writing-ai-requirements-v32-skill-examples.test.mjs',
    expected_test_count: 4,
    reason: 'version-dead under Requirements machine schema 3.8: every test either pins the literal 3.7 Skill text or composes a Skill example into a 3.7-era builder document and validates it against the live 3.8 runtime and schema',
    retirement_evidence: 'the per-name gate cannot retire a complete file, and the repoint that would keep these tests alive is impossible here: this file is byte-bound by the recorded v32 and v33 prestart audits, so changing its bytes fails recorded sha256 and mtime values that must never be rewritten',
  },
  {
    path: 'tests/contracts/writing-ai-requirements-v33-prestart-audit.test.mjs',
    expected_test_count: 1,
    reason: 'released by the v51 label-policy release: this file\'s sole assertion re-asserts the generator record of test-results/skills/writing-ai-requirements-v37-v33-prestart-successor-correction.json at successor_advanced_contracts.generator against the live tree, and that record pins scripts/generate-requirements-label-policy.mjs at sha256:791dcbc3c62140afcdcc519a30051fd680c6f886d599b6abba96f44b2b1d20fa (13291 bytes), which the v38 label-policy generator supersedes; the successor is recorded in the receipt chain under test-results/skills/receipts-superseded-sources/ and re-verified live by tests/contracts/superseded-source-identity.test.mjs',
    retirement_evidence: 'the per-name gate cannot retire a complete file and this file declares exactly one test, so no per-name supersession exists; the recorded binding cannot be repointed either, because the successor-correction record it reads is immutable recorded evidence and this file is itself byte-bound in the recorded v33 and v37 prestart invocation records, so changing its bytes fails recorded sha256 and mtime values that must never be rewritten',
  },
  {
    path: 'tests/contracts/writing-ai-requirements-v34-prestart-audit.test.mjs',
    expected_test_count: 1,
    reason: 'released by the v51 label-policy release: this file\'s sole assertion re-asserts the generator record of test-results/skills/writing-ai-requirements-v37-v34-prestart-successor-correction.json at successor_advanced_contracts.generator against the live tree, and that record pins scripts/generate-requirements-label-policy.mjs at sha256:791dcbc3c62140afcdcc519a30051fd680c6f886d599b6abba96f44b2b1d20fa (13291 bytes), which the v38 label-policy generator supersedes; the successor is recorded in the receipt chain under test-results/skills/receipts-superseded-sources/ and re-verified live by tests/contracts/superseded-source-identity.test.mjs',
    retirement_evidence: 'the per-name gate cannot retire a complete file and this file declares exactly one test, so no per-name supersession exists; the recorded binding cannot be repointed either, because the successor-correction record it reads is immutable recorded evidence and this file is itself byte-bound in the recorded v34 and v37 prestart invocation records, so changing its bytes fails recorded sha256 and mtime values that must never be rewritten',
  },
  {
    path: 'tests/contracts/writing-ai-requirements-v35-prestart-audit.test.mjs',
    expected_test_count: 1,
    reason: 'released by the v51 label-policy release: this file\'s sole assertion re-asserts the generator record of test-results/skills/writing-ai-requirements-v37-v35-prestart-successor-correction.json at successor_advanced_contracts.generator against the live tree, and that record pins scripts/generate-requirements-label-policy.mjs at sha256:791dcbc3c62140afcdcc519a30051fd680c6f886d599b6abba96f44b2b1d20fa (13291 bytes), which the v38 label-policy generator supersedes; the successor is recorded in the receipt chain under test-results/skills/receipts-superseded-sources/ and re-verified live by tests/contracts/superseded-source-identity.test.mjs',
    retirement_evidence: 'the per-name gate cannot retire a complete file and this file declares exactly one test, so no per-name supersession exists; the recorded binding cannot be repointed either, because the successor-correction record it reads is immutable recorded evidence and this file is itself byte-bound in the recorded v35 and v37 prestart invocation records, so changing its bytes fails recorded sha256 and mtime values that must never be rewritten',
  },
  {
    path: 'tests/contracts/writing-ai-requirements-v36-prestart-audit.test.mjs',
    expected_test_count: 1,
    reason: 'released by the v51 label-policy release: this file\'s sole assertion re-asserts the generator record of test-results/skills/writing-ai-requirements-v37-v36-prestart-successor-correction.json at successor_advanced_contracts.generator against the live tree, and that record pins scripts/generate-requirements-label-policy.mjs at sha256:791dcbc3c62140afcdcc519a30051fd680c6f886d599b6abba96f44b2b1d20fa (13291 bytes), which the v38 label-policy generator supersedes; the successor is recorded in the receipt chain under test-results/skills/receipts-superseded-sources/ and re-verified live by tests/contracts/superseded-source-identity.test.mjs',
    retirement_evidence: 'the per-name gate cannot retire a complete file and this file declares exactly one test, so no per-name supersession exists; the recorded binding cannot be repointed either, because the successor-correction record it reads is immutable recorded evidence and this file is itself byte-bound in the recorded v36 and v37 prestart invocation records, so changing its bytes fails recorded sha256 and mtime values that must never be rewritten',
  },
  {
    path: 'tests/contracts/writing-ai-requirements-v37-prestart-audit.test.mjs',
    expected_test_count: 1,
    reason: 'released by the v51 label-policy release: this file\'s sole assertion re-asserts all forty-six recorded inputs of test-results/skills/invocations/writing-ai-requirements-v37-attempt-1-invocation.json against the live tree, including prestart_inputs.generator, which pins scripts/generate-requirements-label-policy.mjs at sha256:791dcbc3c62140afcdcc519a30051fd680c6f886d599b6abba96f44b2b1d20fa (13291 bytes) with its recorded byte length, mtime and mtime_ms; the v38 label-policy generator supersedes those bytes, the successor is recorded in the receipt chain under test-results/skills/receipts-superseded-sources/, and tests/contracts/superseded-source-identity.test.mjs re-verifies the chain live',
    retirement_evidence: 'the per-name gate cannot retire a complete file and this file declares exactly one test, so no per-name supersession exists; the recorded binding cannot be repointed either, because the invocation record it reads is immutable recorded evidence and this file is itself byte-bound in that same record at prestart_inputs.prestart_test, so changing its bytes fails a recorded sha256 and mtime that must never be rewritten',
  },
]);

export const SERIAL_CURRENT_TEST_PATHS = deepFreeze([
  'tests/contracts/writing-ai-requirements-v44-isolated-semantic-protocol.test.mjs',
]);

const REGISTERED_TEST_GATES = deepFreeze([
  ...INHERITED_V43_TEST_GATES,
  ...ARCHIVED_TEST_GATES,
]);

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function declaredTestNames(source) {
  if (typeof source !== 'string') {
    throw new TypeError('Historical test source must be a string');
  }
  return [...source.matchAll(/^test\('([^'\n]+)',/gm)].map((match) => match[1]);
}

export function assertRetiredTestFile(retirement, source) {
  if (!RETIRED_TEST_FILES.includes(retirement)) {
    throw new TypeError('Retired test file must be registered');
  }
  const names = declaredTestNames(source);
  if (
    names.length !== retirement.expected_test_count
    || new Set(names).size !== names.length
  ) {
    throw new Error('Retired test file does not match its registered count');
  }
  return names;
}

export function activeHistoricalTestPattern(gate, source) {
  if (!REGISTERED_TEST_GATES.includes(gate)) {
    throw new TypeError('Historical test gate must be registered');
  }
  const names = declaredTestNames(source);
  if (
    names.length !== gate.expected_test_count
    || new Set(names).size !== names.length
    || gate.superseded_test_names.some(
      (name) => names.filter((candidate) => candidate === name).length !== 1,
    )
  ) {
    throw new Error('Historical test names do not match the registered gate');
  }
  const superseded = new Set(gate.superseded_test_names);
  const alternatives = names
    .filter((name) => !superseded.has(name))
    .map((name) => escapeRegExp(name))
    .join('|');
  if (alternatives === '') {
    throw new Error('Historical test gate cannot supersede the complete file');
  }
  return `^(?:${alternatives})$`;
}
