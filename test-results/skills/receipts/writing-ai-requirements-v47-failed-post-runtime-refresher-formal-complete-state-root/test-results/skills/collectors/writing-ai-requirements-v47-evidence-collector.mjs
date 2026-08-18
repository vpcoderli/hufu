import { spawnSync as nodeSpawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import {
  closeSync,
  constants as fsConstants,
  fchmodSync,
  fstatSync,
  fsyncSync,
  linkSync,
  lstatSync,
  mkdirSync,
  openSync,
  readFileSync,
  readlinkSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmdirSync,
  statSync,
  unlinkSync,
  utimesSync,
  writeSync,
} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { types } from 'node:util';

const ERROR = 'v47 evidence collector contract is invalid';
const PROTOCOL = 'ai-sdlc-v47-evidence-collector-receipt-v1';
const SCOPE = 'snapshot_scoped_pre_aggregate_historical_results';
const OUTPUT_LIMIT_BYTES = 8 * 1024 * 1024;
const BASE_CHILD_ENVIRONMENT = Object.freeze({
  LANG: 'C',
  LC_ALL: 'C',
  TZ: 'UTC',
});
const CORE_ARGV = Object.freeze([
  '--test',
  '--test-reporter=tap',
  'tests/contracts/writing-ai-requirements-v47-memory-evidence.test.mjs',
]);
const RUNTIME_VERSIONS = Object.freeze([
  '20.0.0', '20.10.0', '20.20.2', '21.0.0', '21.7.3', '22.0.0',
  '22.23.2', '23.0.0', '23.11.1', '24.0.0', '24.14.1', '25.0.0',
  '25.9.0',
]);
const CANCELLATION_COUNTS = Object.freeze({
  tests: 5,
  pass: 1,
  fail: 0,
  cancelled: 2,
  skipped: 1,
  todo: 1,
});
const CANCELLATION_FAILURE_TYPES = Object.freeze([
  'cancelledByParent',
  'testTimeoutFailure',
]);
const CANCELLATION_REPORTER_PATH =
  'tests/helpers/writing-ai-requirements-v46-semantic-reporter.mjs';
const CANCELLATION_FIXTURE_PATH =
  'test-results/skills/prototypes/writing-ai-requirements-v46-cancellation.test.mjs';
const FULL_ENOENT_FAILURES = Object.freeze([
  'designing-ai-architecture has valid discovery metadata and its required contract',
  'designing-ai-components has valid discovery metadata and its required contract',
  'designing-ai-implementation has valid discovery metadata and its required contract',
  'designing-ai-tests has valid discovery metadata and its required contract',
  'planning-ai-execution has valid discovery metadata and its required contract',
]);
const SOURCE_TREE_SEAL_PATH =
  'test-results/skills/seals/writing-ai-requirements-v47-source-tree-seal.json';
const PREDECESSOR_SEAL_PATH =
  'test-results/skills/writing-ai-requirements-v47-v46-final-seal.json';
const PREDECESSOR_SEAL_IDENTITY = Object.freeze({
  seal_path: PREDECESSOR_SEAL_PATH,
  seal_sha256: 'sha256:dac7b20226b7ddc1e5899a0ae67b94904d9c8d695fb72aa325d614858777daaa',
  seal_byte_length: 4546,
  record_count: 18,
});
const ARTIFACT_SEAL_PATH =
  'test-results/skills/seals/writing-ai-requirements-v47-artifact-seal.json';
const REQUEST_MANIFEST_PATH =
  'test-results/skills/receipts/writing-ai-requirements-v47-aggregate-request.json';
export const V47_PIPELINE_REQUEST_PATH =
  'test-results/skills/receipts/writing-ai-requirements-v47-pipeline-request.json';
const REFRESHER_PATH =
  'test-results/skills/refreshers/writing-ai-requirements-v47-aggregate-refresh.mjs';
const AGGREGATE_OUTPUT_PATH =
  'test-results/skills/writing-ai-requirements-v47.json';
const SOURCE_TREE_SEAL_WRITE_PROTOCOL =
  'ai-sdlc-v47-source-tree-seal-write-v1';
const PIPELINE_PREPARATION_PROTOCOL =
  'ai-sdlc-v47-pipeline-preparation-v1';
const SOURCE_COPY_ROOT_PATH =
  'test-results/skills/receipts/writing-ai-requirements-v47-copy-root';
const CALLER_TMPDIR_PATH =
  'test-results/skills/receipts/writing-ai-requirements-v47-caller-tmpdir';
const PIPELINE_PROTOCOL = 'ai-sdlc-v47-evidence-pipeline-v1';
const PRE_AGGREGATE_FULL_TEST_SOURCES = Object.freeze([
  'test-results/skills/red-contracts/writing-ai-requirements-v47-pathless-cancellation-correction.test.mjs',
  'test-results/skills/red-contracts/writing-ai-requirements-v47-v45-successor-copy-root-correction.test.mjs',
  'tests/contracts/authoring-skill-contract.test.mjs',
  'tests/contracts/authoring-skills.test.mjs',
  'tests/contracts/profiling-project-evidence.test.mjs',
  'tests/contracts/profiling-project-fixture.test.mjs',
  'tests/contracts/profiling-project-machine-profile.test.mjs',
  'tests/contracts/profiling-project-semantic.test.mjs',
  'tests/contracts/profiling-project-v2-evidence.test.mjs',
  'tests/contracts/profiling-project-v4-evidence.test.mjs',
  'tests/contracts/profiling-project-v5-evidence.test.mjs',
  'tests/contracts/profiling-project-v6-evidence.test.mjs',
  'tests/contracts/profiling-project-v7-evidence.test.mjs',
  'tests/contracts/profiling-project-v8-evidence.test.mjs',
  'tests/contracts/profiling-project-v9-evidence.test.mjs',
  'tests/contracts/using-ai-sdlc-evidence.test.mjs',
  'tests/contracts/using-ai-sdlc-routing.test.mjs',
  'tests/contracts/using-ai-sdlc-v3-evidence.test.mjs',
  'tests/contracts/writing-ai-requirements-evidence.test.mjs',
  'tests/contracts/writing-ai-requirements-semantic.test.mjs',
  'tests/contracts/writing-ai-requirements-temporal-corrections.test.mjs',
  'tests/contracts/writing-ai-requirements-v10-evidence.test.mjs',
  'tests/contracts/writing-ai-requirements-v11-evidence.test.mjs',
  'tests/contracts/writing-ai-requirements-v12-evidence.test.mjs',
  'tests/contracts/writing-ai-requirements-v13-evidence.test.mjs',
  'tests/contracts/writing-ai-requirements-v14-evidence.test.mjs',
  'tests/contracts/writing-ai-requirements-v15-evidence.test.mjs',
  'tests/contracts/writing-ai-requirements-v15-replay-contract-correction.test.mjs',
  'tests/contracts/writing-ai-requirements-v16-evidence.test.mjs',
  'tests/contracts/writing-ai-requirements-v17-evidence.test.mjs',
  'tests/contracts/writing-ai-requirements-v17-semantic-correction.test.mjs',
  'tests/contracts/writing-ai-requirements-v18-evidence.test.mjs',
  'tests/contracts/writing-ai-requirements-v18-semantic-security-correction.test.mjs',
  'tests/contracts/writing-ai-requirements-v18-semantics.test.mjs',
  'tests/contracts/writing-ai-requirements-v19-evidence.test.mjs',
  'tests/contracts/writing-ai-requirements-v19-open-technology-correction.test.mjs',
  'tests/contracts/writing-ai-requirements-v19-semantics.test.mjs',
  'tests/contracts/writing-ai-requirements-v2-evidence.test.mjs',
  'tests/contracts/writing-ai-requirements-v20-evidence.test.mjs',
  'tests/contracts/writing-ai-requirements-v20-invocation-context-correction.test.mjs',
  'tests/contracts/writing-ai-requirements-v20-open-technology.test.mjs',
  'tests/contracts/writing-ai-requirements-v21-canonical-marker-correction.test.mjs',
  'tests/contracts/writing-ai-requirements-v21-failed-attempt.test.mjs',
  'tests/contracts/writing-ai-requirements-v21-invocation-context.test.mjs',
  'tests/contracts/writing-ai-requirements-v22-canonical-markers.test.mjs',
  'tests/contracts/writing-ai-requirements-v22-evidence.test.mjs',
  'tests/contracts/writing-ai-requirements-v22-role-voice-product-correction.test.mjs',
  'tests/contracts/writing-ai-requirements-v23-evidence.test.mjs',
  'tests/contracts/writing-ai-requirements-v23-prestart-audit.test.mjs',
  'tests/contracts/writing-ai-requirements-v23-role-voice-product.test.mjs',
  'tests/contracts/writing-ai-requirements-v24-evidence.test.mjs',
  'tests/contracts/writing-ai-requirements-v24-open-structural.test.mjs',
  'tests/contracts/writing-ai-requirements-v24-prestart-audit.test.mjs',
  'tests/contracts/writing-ai-requirements-v25-clause-protocol.test.mjs',
  'tests/contracts/writing-ai-requirements-v25-evidence.test.mjs',
  'tests/contracts/writing-ai-requirements-v25-prestart-audit.test.mjs',
  'tests/contracts/writing-ai-requirements-v26-evidence.test.mjs',
  'tests/contracts/writing-ai-requirements-v26-frozen-matrix.test.mjs',
  'tests/contracts/writing-ai-requirements-v26-prestart-audit.test.mjs',
  'tests/contracts/writing-ai-requirements-v27-dead-export.test.mjs',
  'tests/contracts/writing-ai-requirements-v27-evidence.test.mjs',
  'tests/contracts/writing-ai-requirements-v27-frozen-matrix.test.mjs',
  'tests/contracts/writing-ai-requirements-v27-prestart-audit.test.mjs',
  'tests/contracts/writing-ai-requirements-v27-proposition-frames.test.mjs',
  'tests/contracts/writing-ai-requirements-v27-replay-security.test.mjs',
  'tests/contracts/writing-ai-requirements-v28-dead-export.test.mjs',
  'tests/contracts/writing-ai-requirements-v28-evidence.test.mjs',
  'tests/contracts/writing-ai-requirements-v28-frozen-matrix.test.mjs',
  'tests/contracts/writing-ai-requirements-v28-prestart-audit.test.mjs',
  'tests/contracts/writing-ai-requirements-v28-replay-security.test.mjs',
  'tests/contracts/writing-ai-requirements-v28-symbol-refs.test.mjs',
  'tests/contracts/writing-ai-requirements-v29-dead-export.test.mjs',
  'tests/contracts/writing-ai-requirements-v29-evidence.test.mjs',
  'tests/contracts/writing-ai-requirements-v29-frozen-matrix.test.mjs',
  'tests/contracts/writing-ai-requirements-v29-opaque-ids.test.mjs',
  'tests/contracts/writing-ai-requirements-v29-prestart-audit.test.mjs',
  'tests/contracts/writing-ai-requirements-v29-replay-security.test.mjs',
  'tests/contracts/writing-ai-requirements-v3-evidence.test.mjs',
  'tests/contracts/writing-ai-requirements-v30-artifact-helper.test.mjs',
  'tests/contracts/writing-ai-requirements-v30-concept-catalog.test.mjs',
  'tests/contracts/writing-ai-requirements-v30-dead-export.test.mjs',
  'tests/contracts/writing-ai-requirements-v30-evidence.test.mjs',
  'tests/contracts/writing-ai-requirements-v30-frozen-matrix.test.mjs',
  'tests/contracts/writing-ai-requirements-v30-prestart-audit.test.mjs',
  'tests/contracts/writing-ai-requirements-v30-replay-security.test.mjs',
  'tests/contracts/writing-ai-requirements-v30-skill-examples.test.mjs',
  'tests/contracts/writing-ai-requirements-v31-artifact-helper.test.mjs',
  'tests/contracts/writing-ai-requirements-v31-dead-export.test.mjs',
  'tests/contracts/writing-ai-requirements-v31-evidence.test.mjs',
  'tests/contracts/writing-ai-requirements-v31-fixed-label.test.mjs',
  'tests/contracts/writing-ai-requirements-v31-frozen-matrix.test.mjs',
  'tests/contracts/writing-ai-requirements-v31-prestart-audit.test.mjs',
  'tests/contracts/writing-ai-requirements-v31-replay-security.test.mjs',
  'tests/contracts/writing-ai-requirements-v31-skill-examples.test.mjs',
  'tests/contracts/writing-ai-requirements-v31-strict-json.test.mjs',
  'tests/contracts/writing-ai-requirements-v32-artifact-helper.test.mjs',
  'tests/contracts/writing-ai-requirements-v32-canonical-label.test.mjs',
  'tests/contracts/writing-ai-requirements-v32-dead-export.test.mjs',
  'tests/contracts/writing-ai-requirements-v32-evidence.test.mjs',
  'tests/contracts/writing-ai-requirements-v32-frozen-matrix.test.mjs',
  'tests/contracts/writing-ai-requirements-v32-prestart-audit.test.mjs',
  'tests/contracts/writing-ai-requirements-v32-replay-security.test.mjs',
  'tests/contracts/writing-ai-requirements-v32-skill-examples.test.mjs',
  'tests/contracts/writing-ai-requirements-v33-dead-export.test.mjs',
  'tests/contracts/writing-ai-requirements-v33-evidence.test.mjs',
  'tests/contracts/writing-ai-requirements-v33-frozen-matrix.test.mjs',
  'tests/contracts/writing-ai-requirements-v33-generated-policy.test.mjs',
  'tests/contracts/writing-ai-requirements-v33-prestart-audit.test.mjs',
  'tests/contracts/writing-ai-requirements-v33-replay-security.test.mjs',
  'tests/contracts/writing-ai-requirements-v34-dead-export.test.mjs',
  'tests/contracts/writing-ai-requirements-v34-evidence.test.mjs',
  'tests/contracts/writing-ai-requirements-v34-frozen-matrix.test.mjs',
  'tests/contracts/writing-ai-requirements-v34-prestart-audit.test.mjs',
  'tests/contracts/writing-ai-requirements-v34-quality-hardening.test.mjs',
  'tests/contracts/writing-ai-requirements-v34-replay-security.test.mjs',
  'tests/contracts/writing-ai-requirements-v35-dead-export.test.mjs',
  'tests/contracts/writing-ai-requirements-v35-evidence.test.mjs',
  'tests/contracts/writing-ai-requirements-v35-frozen-matrix.test.mjs',
  'tests/contracts/writing-ai-requirements-v35-morphology-policy.test.mjs',
  'tests/contracts/writing-ai-requirements-v35-prestart-audit.test.mjs',
  'tests/contracts/writing-ai-requirements-v35-replay-security.test.mjs',
  'tests/contracts/writing-ai-requirements-v36-dead-export.test.mjs',
  'tests/contracts/writing-ai-requirements-v36-evidence.test.mjs',
  'tests/contracts/writing-ai-requirements-v36-frozen-matrix.test.mjs',
  'tests/contracts/writing-ai-requirements-v36-own-key-policy.test.mjs',
  'tests/contracts/writing-ai-requirements-v36-prestart-audit.test.mjs',
  'tests/contracts/writing-ai-requirements-v36-replay-security.test.mjs',
  'tests/contracts/writing-ai-requirements-v36-skill-own-key.test.mjs',
  'tests/contracts/writing-ai-requirements-v36-v35-archived-red-replay.test.mjs',
  'tests/contracts/writing-ai-requirements-v36-v35-red-successor-correction.test.mjs',
  'tests/contracts/writing-ai-requirements-v37-archived-red-replay.test.mjs',
  'tests/contracts/writing-ai-requirements-v37-dead-export.test.mjs',
  'tests/contracts/writing-ai-requirements-v37-evidence.test.mjs',
  'tests/contracts/writing-ai-requirements-v37-fixed-policy-errors.test.mjs',
  'tests/contracts/writing-ai-requirements-v37-frozen-matrix.test.mjs',
  'tests/contracts/writing-ai-requirements-v37-prestart-audit.test.mjs',
  'tests/contracts/writing-ai-requirements-v37-replay-security.test.mjs',
  'tests/contracts/writing-ai-requirements-v37-skill-fixed-errors.test.mjs',
  'tests/contracts/writing-ai-requirements-v37-successor-corrections.test.mjs',
  'tests/contracts/writing-ai-requirements-v38-isolated-red-replay.test.mjs',
  'tests/contracts/writing-ai-requirements-v39-sealed-child-environment.test.mjs',
  'tests/contracts/writing-ai-requirements-v40-transcript-integrity.test.mjs',
  'tests/contracts/writing-ai-requirements-v41-portable-transcript.test.mjs',
  'tests/contracts/writing-ai-requirements-v42-node-family.test.mjs',
  'tests/contracts/writing-ai-requirements-v43-semantic-protocol.test.mjs',
  'tests/contracts/writing-ai-requirements-v44-isolated-semantic-protocol.test.mjs',
  'tests/contracts/writing-ai-requirements-v46-quality-corrections.test.mjs',
  'tests/contracts/writing-ai-requirements-v47-memory-evidence.test.mjs',
  'tests/contracts/writing-ai-requirements-v6-evidence.test.mjs',
  'tests/contracts/writing-ai-requirements-v7-evidence.test.mjs',
  'tests/contracts/writing-ai-requirements-v8-evidence.test.mjs',
  'tests/integration/cli.test.mjs',
  'tests/integration/requirements-cli.test.mjs',
  'tests/integration/route-cli.test.mjs',
  'tests/unit/frontmatter.test.mjs',
  'tests/unit/frozen-requirements-runtime.test.mjs',
  'tests/unit/graph.test.mjs',
  'tests/unit/manifest.test.mjs',
  'tests/unit/project-profile-schema-equivalence.test.mjs',
  'tests/unit/project-profile.test.mjs',
  'tests/unit/requirements-schema-equivalence.test.mjs',
  'tests/unit/requirements.test.mjs',
  'tests/unit/router.test.mjs',
  'tests/unit/schema.test.mjs',
]);
const PRE_AGGREGATE_TARGETED_TEST_SOURCES = Object.freeze([
  'test-results/skills/red-contracts/writing-ai-requirements-v47-pathless-cancellation-correction.test.mjs',
  'test-results/skills/red-contracts/writing-ai-requirements-v47-v45-successor-copy-root-correction.test.mjs',
  'tests/contracts/writing-ai-requirements-v35-dead-export.test.mjs',
  'tests/contracts/writing-ai-requirements-v35-evidence.test.mjs',
  'tests/contracts/writing-ai-requirements-v35-frozen-matrix.test.mjs',
  'tests/contracts/writing-ai-requirements-v35-morphology-policy.test.mjs',
  'tests/contracts/writing-ai-requirements-v35-prestart-audit.test.mjs',
  'tests/contracts/writing-ai-requirements-v35-replay-security.test.mjs',
  'tests/contracts/writing-ai-requirements-v36-dead-export.test.mjs',
  'tests/contracts/writing-ai-requirements-v36-evidence.test.mjs',
  'tests/contracts/writing-ai-requirements-v36-frozen-matrix.test.mjs',
  'tests/contracts/writing-ai-requirements-v36-own-key-policy.test.mjs',
  'tests/contracts/writing-ai-requirements-v36-prestart-audit.test.mjs',
  'tests/contracts/writing-ai-requirements-v36-replay-security.test.mjs',
  'tests/contracts/writing-ai-requirements-v36-skill-own-key.test.mjs',
  'tests/contracts/writing-ai-requirements-v36-v35-archived-red-replay.test.mjs',
  'tests/contracts/writing-ai-requirements-v36-v35-red-successor-correction.test.mjs',
  'tests/contracts/writing-ai-requirements-v37-archived-red-replay.test.mjs',
  'tests/contracts/writing-ai-requirements-v37-dead-export.test.mjs',
  'tests/contracts/writing-ai-requirements-v37-evidence.test.mjs',
  'tests/contracts/writing-ai-requirements-v37-fixed-policy-errors.test.mjs',
  'tests/contracts/writing-ai-requirements-v37-frozen-matrix.test.mjs',
  'tests/contracts/writing-ai-requirements-v37-prestart-audit.test.mjs',
  'tests/contracts/writing-ai-requirements-v37-replay-security.test.mjs',
  'tests/contracts/writing-ai-requirements-v37-skill-fixed-errors.test.mjs',
  'tests/contracts/writing-ai-requirements-v37-successor-corrections.test.mjs',
  'tests/contracts/writing-ai-requirements-v38-isolated-red-replay.test.mjs',
  'tests/contracts/writing-ai-requirements-v39-sealed-child-environment.test.mjs',
  'tests/contracts/writing-ai-requirements-v40-transcript-integrity.test.mjs',
  'tests/contracts/writing-ai-requirements-v41-portable-transcript.test.mjs',
  'tests/contracts/writing-ai-requirements-v42-node-family.test.mjs',
  'tests/contracts/writing-ai-requirements-v43-semantic-protocol.test.mjs',
  'tests/contracts/writing-ai-requirements-v44-isolated-semantic-protocol.test.mjs',
  'tests/contracts/writing-ai-requirements-v46-quality-corrections.test.mjs',
  'tests/contracts/writing-ai-requirements-v47-memory-evidence.test.mjs',
]);
const COLLECTOR_PATH =
  'test-results/skills/collectors/writing-ai-requirements-v47-evidence-collector.mjs';

function fail(recoveryPaths = []) {
  const error = new Error(ERROR);
  if (recoveryPaths.length > 0) {
    Object.defineProperty(error, 'recovery_paths', {
      value: Object.freeze([...recoveryPaths]),
      enumerable: false,
      configurable: false,
      writable: false,
    });
  }
  throw error;
}

function deepFreeze(value, seen = new Set()) {
  if (value === null || typeof value !== 'object' || seen.has(value)) return value;
  seen.add(value);
  for (const key of Reflect.ownKeys(value)) {
    const descriptor = Reflect.getOwnPropertyDescriptor(value, key);
    if (descriptor && Object.hasOwn(descriptor, 'value')) {
      deepFreeze(descriptor.value, seen);
    }
  }
  return Object.freeze(value);
}

function spec(category, argv, options = {}) {
  return {
    category,
    argv: [...argv],
    requested_runtime: options.requestedRuntime ?? null,
    tap: options.tap ?? true,
    expected_status: options.expectedStatus ?? 0,
    expected_signal: null,
    output_limit_bytes: OUTPUT_LIMIT_BYTES,
    evidence_kind: options.evidenceKind ?? (options.tap === false ? 'silent_success' : 'tap'),
  };
}

const AGGREGATE_CONTRACT_PATH =
  'tests/contracts/writing-ai-requirements-v47-aggregate-evidence.test.mjs';
const AGGREGATE_LAUNCHER_LAYOUT_CORRECTION_PATH =
  'test-results/skills/red-contracts/'
  + 'writing-ai-requirements-v47-aggregate-launcher-layout-correction.test.mjs';
const SERIAL_MULTI_FILE_TEST_ARGV = Object.freeze([
  '--test',
  '--test-reporter=tap',
  '--test-concurrency=1',
]);
const POST_AGGREGATE_CORE_ARGV = Object.freeze([
  '--test',
  '--test-reporter=tap',
  CORE_ARGV[2],
  AGGREGATE_CONTRACT_PATH,
]);
const POST_AGGREGATE_TARGETED_TEST_SOURCES = Object.freeze([...new Set([
  ...PRE_AGGREGATE_TARGETED_TEST_SOURCES,
  AGGREGATE_CONTRACT_PATH,
  AGGREGATE_LAUNCHER_LAYOUT_CORRECTION_PATH,
])].sort());
const POST_AGGREGATE_FULL_TEST_SOURCES = Object.freeze([...new Set([
  ...PRE_AGGREGATE_FULL_TEST_SOURCES,
  AGGREGATE_CONTRACT_PATH,
  AGGREGATE_LAUNCHER_LAYOUT_CORRECTION_PATH,
])].sort());
const POST_AGGREGATE_COMPLETE_DESCRIPTORS = [
  spec('post_aggregate_complete_current', POST_AGGREGATE_CORE_ARGV),
  spec('post_aggregate_complete_copy', POST_AGGREGATE_CORE_ARGV),
  spec('post_aggregate_complete_targeted', [
    ...SERIAL_MULTI_FILE_TEST_ARGV,
    ...POST_AGGREGATE_TARGETED_TEST_SOURCES,
  ]),
  spec('post_aggregate_complete_full', [
    ...SERIAL_MULTI_FILE_TEST_ARGV,
    ...POST_AGGREGATE_FULL_TEST_SOURCES,
  ], { expectedStatus: 1, evidenceKind: 'full_enoent_tap' }),
];
const POST_AGGREGATE_RUNTIME_DESCRIPTORS = RUNTIME_VERSIONS.map((version) => spec(
  `post_aggregate_runtime_node_${version.replaceAll('.', '_')}`,
  POST_AGGREGATE_CORE_ARGV,
  { requestedRuntime: version },
));

const CATEGORY_TABLE = [
  spec('pre_aggregate_core_current', CORE_ARGV),
  spec('pre_aggregate_core_copy', CORE_ARGV),
  ...RUNTIME_VERSIONS.map((version) => spec(
    `runtime_node_${version.replaceAll('.', '_')}`,
    CORE_ARGV,
    { requestedRuntime: version },
  )),
  spec('cancellation_probe', [
    'test-results/skills/prototypes/writing-ai-requirements-v47-pathless-cancellation-probe.mjs',
    '--pipeline-request',
    V47_PIPELINE_REQUEST_PATH,
  ], { tap: false, evidenceKind: 'cancellation_matrix' }),
  spec('pre_aggregate_core_targeted', [
    ...SERIAL_MULTI_FILE_TEST_ARGV,
    ...PRE_AGGREGATE_TARGETED_TEST_SOURCES,
  ]),
  spec('pre_aggregate_core_full', [
    ...SERIAL_MULTI_FILE_TEST_ARGV,
    ...PRE_AGGREGATE_FULL_TEST_SOURCES,
  ], { expectedStatus: 1, evidenceKind: 'full_enoent_tap' }),
  spec(
    'requirements_label_generator',
    ['scripts/generate-requirements-label-policy.mjs', '--check'],
    { tap: false },
  ),
  ...[
    ['quality_red', 'test-results/skills/red-contracts/writing-ai-requirements-v47-v46-quality-red.test.mjs'],
    ['memory_module_graph', 'tests/helpers/writing-ai-requirements-v47-memory-module-graph.mjs'],
    ['lane_controller', 'tests/helpers/writing-ai-requirements-v47-lane-controller.mjs'],
    ['memory_authority', 'tests/helpers/writing-ai-requirements-v47-memory-authority.mjs'],
    ['inherited_gates', 'tests/helpers/writing-ai-requirements-v47-inherited-gates.mjs'],
    ['memory_evidence_contract', 'tests/contracts/writing-ai-requirements-v47-memory-evidence.test.mjs'],
    ['aggregate_evidence_contract', 'tests/contracts/writing-ai-requirements-v47-aggregate-evidence.test.mjs'],
    ['evidence_collector', COLLECTOR_PATH],
    ['aggregate_refresher', 'test-results/skills/refreshers/writing-ai-requirements-v47-aggregate-refresh.mjs'],
    ['aggregate_validator', 'test-results/skills/validators/writing-ai-requirements-v47-aggregate-validator.mjs'],
  ].map(([name, source]) => spec(
    `syntax_check_v47_${name}`,
    ['--check', source],
    { tap: false },
  )),
  spec('predecessor_seal_verification', [
    COLLECTOR_PATH, '--verify-predecessor-seal', PREDECESSOR_SEAL_PATH,
  ], { tap: false, evidenceKind: 'predecessor_seal' }),
  spec('source_tree_seal_verification', [
    COLLECTOR_PATH, '--verify-source-tree-seal', SOURCE_TREE_SEAL_PATH,
  ], { tap: false, evidenceKind: 'source_tree_seal' }),
  spec('caller_tmpdir_descriptor', [
    COLLECTOR_PATH, '--verify-caller-tmpdir',
  ], { tap: false, evidenceKind: 'caller_tmpdir' }),
  spec('residue_check', [
    COLLECTOR_PATH, '--verify-residue',
  ], { tap: false, evidenceKind: 'residue' }),
  spec('artifact_seal_verification', [
    COLLECTOR_PATH, '--verify-artifact-seal', ARTIFACT_SEAL_PATH,
  ], { tap: false, evidenceKind: 'artifact_seal' }),
];

export const V47_EVIDENCE_CATEGORIES = deepFreeze(CATEGORY_TABLE);
export const V47_POST_AGGREGATE_COMPLETE_DESCRIPTORS = deepFreeze(
  POST_AGGREGATE_COMPLETE_DESCRIPTORS,
);
export const V47_POST_AGGREGATE_RUNTIME_DESCRIPTORS = deepFreeze(
  POST_AGGREGATE_RUNTIME_DESCRIPTORS,
);
export const V47_PRE_AGGREGATE_TARGETED_TEST_SOURCES = deepFreeze(
  [...PRE_AGGREGATE_TARGETED_TEST_SOURCES],
);
export const V47_EVIDENCE_PATHS = deepFreeze(
  V47_EVIDENCE_CATEGORIES.map(({ category }) => ({
    category,
    stdout_path:
      `test-results/skills/transcripts/writing-ai-requirements-v47-${category}.stdout`,
    stderr_path:
      `test-results/skills/transcripts/writing-ai-requirements-v47-${category}.stderr`,
    receipt_path:
      `test-results/skills/receipts/writing-ai-requirements-v47-${category}.json`,
  })),
);

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function ordinaryContainer(value) {
  if (value === null || typeof value !== 'object' || types.isProxy(value)) fail();
  const array = Array.isArray(value);
  const prototype = Reflect.getPrototypeOf(value);
  if (prototype !== (array ? Array.prototype : Object.prototype)) fail();
  return array;
}

function structuralJson(value, seen = new Set()) {
  if (
    value === null
    || typeof value === 'string'
    || typeof value === 'boolean'
    || (typeof value === 'number' && Number.isFinite(value))
  ) return;
  const array = ordinaryContainer(value);
  if (seen.has(value)) fail();
  seen.add(value);
  const keys = Reflect.ownKeys(value);
  if (keys.some((key) => typeof key !== 'string')) fail();
  const descriptors = new Map();
  for (const key of keys) {
    const descriptor = Reflect.getOwnPropertyDescriptor(value, key);
    if (
      !descriptor
      || !Object.hasOwn(descriptor, 'value')
      || Object.hasOwn(descriptor, 'get')
      || Object.hasOwn(descriptor, 'set')
      || (key !== 'length' && descriptor.enumerable !== true)
    ) fail();
    descriptors.set(key, descriptor);
  }
  if (array) {
    const length = descriptors.get('length');
    if (
      !length
      || length.enumerable !== false
      || length.configurable !== false
      || !Number.isSafeInteger(length.value)
      || length.value < 0
      || keys.length !== length.value + 1
    ) fail();
    for (let index = 0; index < length.value; index += 1) {
      if (keys[index] !== String(index)) fail();
    }
    if (keys.at(-1) !== 'length') fail();
  }
  for (const [key, descriptor] of descriptors) {
    if (key !== 'length') structuralJson(descriptor.value, seen);
  }
}

function cloneJson(value) {
  if (value === null || typeof value !== 'object') return value;
  const output = Array.isArray(value) ? [] : {};
  for (const key of Reflect.ownKeys(value)) {
    if (key !== 'length') {
      output[key] = cloneJson(Reflect.getOwnPropertyDescriptor(value, key).value);
    }
  }
  return output;
}

function exactKeys(value, keys) {
  if (
    Reflect.ownKeys(value).length !== keys.length
    || keys.some((key, index) => Reflect.ownKeys(value)[index] !== key)
  ) fail();
}

function exactJson(left, right) {
  if (JSON.stringify(left) !== JSON.stringify(right)) fail();
}

function categoryFor(name) {
  const found = V47_EVIDENCE_CATEGORIES.find(({ category }) => category === name);
  if (!found) fail();
  return found;
}

function decodeBase64(value) {
  if (typeof value !== 'string') fail();
  const bytes = Buffer.from(value, 'base64');
  if (bytes.toString('base64') !== value) fail();
  return bytes;
}

function parseTap(bytes) {
  let source;
  try {
    source = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    fail();
  }
  const lines = source.split('\n');
  if (lines.at(-1) !== '') fail();
  const content = lines.slice(0, -1);
  if (content.length === 0 || content[0] !== 'TAP version 13') fail();
  const results = [];
  const summaries = new Map();
  const scopes = [{ resultCount: 0, pendingName: null, childOpened: false, closed: false }];
  const summaryKeys = ['tests', 'suites', 'pass', 'fail', 'cancelled', 'skipped', 'todo'];
  let phase = 'body';
  let summaryIndex = 0;
  let fenceEligibleResult = null;
  let activeFence = null;
  const canonicalInteger = (raw, minimum) => {
    if (!/^(?:0|[1-9][0-9]*)$/.test(raw)) fail();
    const value = Number(raw);
    if (!Number.isSafeInteger(value) || value < minimum) fail();
    return value;
  };
  const canonicalDuration = (raw) => {
    const match = /^(0|[1-9][0-9]*)(?:\.([0-9]+))?$/.exec(raw);
    if (match === null) fail();
    const integer = Number(match[1]);
    const value = Number(raw);
    if (
      !Number.isSafeInteger(integer)
      || !Number.isFinite(value)
      || String(value) !== raw
      || value < 0
      || value > Number.MAX_SAFE_INTEGER
      || (
        integer === Number.MAX_SAFE_INTEGER
        && match[2] !== undefined
        && /[1-9]/.test(match[2])
      )
    ) fail();
    return value;
  };
  const scopeAtDepth = (depth) => {
    const currentDepth = scopes.length - 1;
    if (depth === currentDepth) return scopes[currentDepth];
    if (depth === currentDepth + 1) {
      const parent = scopes[currentDepth];
      if (
        parent.closed
        || parent.pendingName === null
        || parent.childOpened
      ) fail();
      parent.childOpened = true;
      const child = {
        resultCount: 0,
        pendingName: null,
        childOpened: false,
        closed: false,
      };
      scopes.push(child);
      return child;
    }
    fail();
  };
  const structuralDepth = (spaces) => {
    if (spaces.length % 4 !== 0) fail();
    return spaces.length / 4;
  };
  for (const line of content.slice(1)) {
    if (activeFence !== null) {
      if (line === `${' '.repeat(activeFence.indent)}...`) {
        activeFence = null;
        continue;
      }
      const leadingSpaces = line.match(/^ */)[0].length;
      if (leadingSpaces < activeFence.indent) fail();
      continue;
    }
    if (phase === 'summary') {
      if (summaryIndex < summaryKeys.length) {
        const key = summaryKeys[summaryIndex];
        const match = new RegExp(`^# ${key} ([0-9]+)$`).exec(line);
        if (match === null) fail();
        summaries.set(key, canonicalInteger(match[1], 0));
        summaryIndex += 1;
        continue;
      }
      const match = /^# duration_ms (.+)$/.exec(line);
      if (match === null) fail();
      canonicalDuration(match[1]);
      phase = 'done';
      continue;
    }
    if (phase === 'done') fail();
    let match = line.match(/^( *)---$/);
    if (match) {
      const indent = match[1].length;
      if (
        indent < 2
        || (indent - 2) % 4 !== 0
        || fenceEligibleResult === null
        || fenceEligibleResult.depth * 4 + 2 !== indent
        || fenceEligibleResult.fenceSeen
      ) fail();
      fenceEligibleResult.fenceSeen = true;
      activeFence = { indent };
      fenceEligibleResult = null;
      continue;
    }
    if (/^( *)\.\.\.$/.test(line)) fail();
    fenceEligibleResult = null;
    if (line === 'TAP version 13') fail();
    match = line.match(/^( *)(ok|not ok) ([0-9]+) - (.+)$/);
    if (match) {
      const depth = structuralDepth(match[1]);
      const scope = scopeAtDepth(depth);
      const result = {
        ok: match[2] === 'ok',
        number: canonicalInteger(match[3], 1),
        name: match[4],
      };
      if (
        scope.closed
        || result.number !== scope.resultCount + 1
        || (scope.pendingName === null && depth > 0)
        || (scope.pendingName !== null && scope.pendingName !== result.name)
      ) fail();
      if (scope.pendingName !== null) {
        scope.pendingName = null;
        scope.childOpened = false;
      }
      scope.resultCount += 1;
      results.push(result);
      fenceEligibleResult = { depth, fenceSeen: false };
      continue;
    }
    match = line.match(/^( *)# Subtest: (.+)$/);
    if (match) {
      const scope = scopeAtDepth(structuralDepth(match[1]));
      if (scope.closed || scope.pendingName !== null) fail();
      scope.pendingName = match[2];
      scope.childOpened = false;
      continue;
    }
    match = line.match(/^( *)1\.\.([0-9]+)$/);
    if (match) {
      const depth = structuralDepth(match[1]);
      const scope = scopeAtDepth(depth);
      const planned = canonicalInteger(match[2], 0);
      if (
        scope.closed
        || scope.pendingName !== null
        || planned !== scope.resultCount
      ) fail();
      scope.closed = true;
      if (depth > 0) {
        scopes.pop();
      } else {
        phase = 'summary';
      }
      continue;
    }
    if (
      /^(?:TAP(?=[ \t]|$)|ok(?=[ \t]|$)|not[ \t]+ok(?=[ \t]|$)|1\.\.|#[ \t]+Subtest(?=[: \t]|$)|#[ \t]+(?:tests|suites|pass|fail|cancelled|skipped|todo)(?=[ \t]|$)|#[ \t]+duration_ms(?=[ \t]|$))/.test(
        line.trimStart(),
      )
    ) fail();
    if (line === '' || line.startsWith(' ')) continue;
    fail();
  }
  if (
    phase !== 'done'
    || summaryIndex !== summaryKeys.length
    || activeFence !== null
    || scopes.length !== 1
    || !scopes[0].closed
    || summaries.size !== summaryKeys.length
  ) fail();
  const failures = results.filter(({ ok }) => !ok).map(({ name }) => name);
  if (
    summaries.get('tests') !== results.length
    || summaries.get('pass') !== (
      results.length
      - failures.length
      - summaries.get('cancelled')
      - summaries.get('skipped')
      - summaries.get('todo')
    )
    || summaries.get('fail') !== failures.length
  ) fail();
  return {
    tests: summaries.get('tests'),
    suites: summaries.get('suites'),
    pass: summaries.get('pass'),
    fail: summaries.get('fail'),
    cancelled: summaries.get('cancelled'),
    skipped: summaries.get('skipped'),
    todo: summaries.get('todo'),
    failures,
  };
}

function parseJsonBytes(bytes) {
  let source;
  try {
    source = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    fail();
  }
  if (!source.endsWith('\n')) fail();
  let value;
  try {
    value = JSON.parse(source);
  } catch {
    fail();
  }
  structuralJson(value);
  return { source, value };
}

function cancellationSourceBytes(rootAuthority, relative) {
  const matches = rootAuthority.source_tree_seal.records.filter(
    (record) => record.path === relative,
  );
  if (matches.length !== 1) fail();
  const opened = readStableRootFile(rootAuthority.canonical_cwd, relative);
  exactJson(matches[0], {
    path: relative,
    sha256: sha256(opened.bytes),
    byte_length: opened.bytes.length,
  });
  return opened.bytes;
}

function cancellationSemanticRecords(runtime) {
  const modern = RUNTIME_VERSIONS.indexOf(runtime) >= RUNTIME_VERSIONS.indexOf('24.0.0');
  const passed = (name, skip = false, todo = false) => ({
    type: 'test:pass',
    name,
    skip,
    todo,
    failure_type: null,
    error_code: null,
    error_name: null,
  });
  const cancelled = (name, failureType, skip = false, todo = false) => ({
    type: 'test:fail',
    name,
    skip,
    todo,
    failure_type: failureType,
    error_code: 'ERR_TEST_FAILURE',
    error_name: 'Error',
  });
  return [
    passed('passing runtime control'),
    cancelled('cancelled child', 'cancelledByParent'),
    cancelled(
      'timed parent cancels child',
      modern ? 'testTimeoutFailure' : 'cancelledByParent',
    ),
    modern
      ? passed('skipped control', true, false)
      : cancelled('skipped control', 'cancelledByParent', true, false),
    modern
      ? passed('todo control', false, true)
      : cancelled('todo control', 'cancelledByParent', false, true),
  ];
}

function cancellationCounts(records) {
  const kinds = records.map((record) => {
    if (record.skip) return 'skipped';
    if (record.todo) return 'todo';
    if (record.type === 'test:pass') return 'pass';
    return CANCELLATION_FAILURE_TYPES.includes(record.failure_type)
      ? 'cancelled'
      : 'fail';
  });
  return {
    tests: records.length,
    suites: 0,
    pass: kinds.filter((kind) => kind === 'pass').length,
    fail: kinds.filter((kind) => kind === 'fail').length,
    cancelled: kinds.filter((kind) => kind === 'cancelled').length,
    skipped: kinds.filter((kind) => kind === 'skipped').length,
    todo: kinds.filter((kind) => kind === 'todo').length,
  };
}

function cancellationExecutableAuthority(executable) {
  const canonical = canonicalCapturedExecutable(executable);
  if (canonical !== executable) fail();
  let descriptor;
  try {
    const pathBefore = lstatSync(canonical, { bigint: true });
    if (
      !pathBefore.isFile()
      || pathBefore.isSymbolicLink()
      || (pathBefore.mode & 0o111n) === 0n
    ) fail();
    descriptor = openSync(canonical, fsConstants.O_RDONLY | fsConstants.O_NOFOLLOW);
    const descriptorBefore = fstatSync(descriptor, { bigint: true });
    const same = (left, right) => (
      left.isFile()
      && right.isFile()
      && !left.isSymbolicLink()
      && !right.isSymbolicLink()
      && left.dev === right.dev
      && left.ino === right.ino
      && left.mode === right.mode
      && left.size === right.size
      && left.mtimeNs === right.mtimeNs
      && left.ctimeNs === right.ctimeNs
    );
    if (!same(pathBefore, descriptorBefore)) fail();
    const bytes = readFileSync(descriptor);
    const descriptorAfter = fstatSync(descriptor, { bigint: true });
    const pathAfter = lstatSync(canonical, { bigint: true });
    if (
      !same(descriptorBefore, descriptorAfter)
      || !same(descriptorAfter, pathAfter)
      || descriptorAfter.size !== BigInt(bytes.length)
      || realpathSync(canonical) !== canonical
    ) fail();
    return {
      observation_model: 'node_descriptor_two_snapshot_not_atomic_exec',
      canonical_path: canonical,
      device: String(descriptorAfter.dev),
      inode: String(descriptorAfter.ino),
      mode: `0${Number(descriptorAfter.mode & 0o777n).toString(8).padStart(3, '0')}`,
      size: String(descriptorAfter.size),
      mtime_ns: String(descriptorAfter.mtimeNs),
      ctime_ns: String(descriptorAfter.ctimeNs),
      sha256: sha256(bytes),
      byte_length: bytes.length,
    };
  } finally {
    if (descriptor !== undefined) closeSync(descriptor);
  }
}

function declaredCancellationRuntimeExecutables(request) {
  const root = realpathSync(request.cwd);
  const absolute = path.join(root, V47_PIPELINE_REQUEST_PATH);
  let opened;
  try {
    opened = readStableCanonicalFile(absolute);
  } catch (error) {
    if (error?.code === 'ENOENT') return null;
    throw error;
  }
  const { source, value } = parseJsonBytes(opened.bytes);
  if (`${JSON.stringify(value, null, 2)}\n` !== source) fail();
  exactKeys(value, [
    'package_root',
    'source_tree_seal_path',
    'artifact_seal_path',
    'request_manifest_path',
    'refresher_path',
    'expected_current_runtime',
    'expected_output_path',
    'category_requests',
  ]);
  if (value.package_root !== root || !Array.isArray(value.category_requests)) fail();
  const rows = value.category_requests.filter(({ category }) => (
    typeof category === 'string' && category.startsWith('runtime_node_')
  ));
  exactJson(
    rows.map(({ category }) => category),
    RUNTIME_VERSIONS.map((version) => `runtime_node_${version.replaceAll('.', '_')}`),
  );
  exactJson(rows.map(({ requested_runtime: runtime }) => runtime), RUNTIME_VERSIONS);
  return rows.map(({ captured_executable: executable }) => {
    const canonical = canonicalCapturedExecutable(executable);
    if (canonical !== executable) fail();
    return {
      executable: canonical,
      authority: cancellationExecutableAuthority(canonical),
    };
  });
}

function cancellationEvidence(bytes, request, rootAuthority) {
  const { source, value } = parseJsonBytes(bytes);
  if (`${JSON.stringify(value, null, 2)}\n` !== source) fail();
  exactKeys(value, [
    'evidence_version',
    'status',
    'exact_versions',
    'reporter',
    'fixture',
    'cancellation_failure_types',
    'rows',
  ]);
  if (
    value.evidence_version !== 46
    || value.status !== 'thirteen_runtime_cancellation_probe_green'
    || rootAuthority.canonical_cwd !== realpathSync(request.cwd)
    || rootAuthority.tree_identity !== request.tree_identity
  ) fail();
  exactJson(value.exact_versions, RUNTIME_VERSIONS);
  exactJson(value.cancellation_failure_types, CANCELLATION_FAILURE_TYPES);
  const reporterBytes = cancellationSourceBytes(
    rootAuthority,
    CANCELLATION_REPORTER_PATH,
  );
  const reporterSource = new TextDecoder('utf-8', { fatal: true }).decode(reporterBytes);
  if (!Buffer.from(reporterSource, 'utf8').equals(reporterBytes)) fail();
  const reporterDataUrl =
    `data:text/javascript;charset=utf-8,${encodeURIComponent(reporterSource)}`;
  exactKeys(value.reporter, [
    'path',
    'sha256',
    'byte_length',
    'data_url_sha256',
    'data_url_byte_length',
  ]);
  exactJson(value.reporter, {
    path: CANCELLATION_REPORTER_PATH,
    sha256: sha256(reporterBytes),
    byte_length: reporterBytes.length,
    data_url_sha256: sha256(reporterDataUrl),
    data_url_byte_length: Buffer.byteLength(reporterDataUrl),
  });
  const fixtureBytes = cancellationSourceBytes(
    rootAuthority,
    CANCELLATION_FIXTURE_PATH,
  );
  exactKeys(value.fixture, ['path', 'sha256', 'byte_length']);
  exactJson(value.fixture, {
    path: CANCELLATION_FIXTURE_PATH,
    sha256: sha256(fixtureBytes),
    byte_length: fixtureBytes.length,
  });
  if (!Array.isArray(value.rows) || value.rows.length !== RUNTIME_VERSIONS.length) fail();
  const declaredRuntimeExecutables = declaredCancellationRuntimeExecutables(request);
  const observedFailureTypes = [];
  const rows = value.rows.map((row, index) => {
    const runtime = RUNTIME_VERSIONS[index];
    exactKeys(row, [
      'requested_version',
      'reported_version',
      'test_process_attested_version',
      ...(declaredRuntimeExecutables === null ? [] : ['executable_authority']),
      'version_command',
      'tap_command',
      'semantic_command',
      'tap_status',
      'semantic_status',
      'runner_summary',
      'cancellation_failure_types',
      'semantic_records',
      'semantic_summary',
      'cancelled_body_executed',
    ]);
    const legacyCommand = `npx --yes --package node@${runtime} node`;
    const versionSuffix = ' --version';
    const command = declaredRuntimeExecutables === null
      ? legacyCommand
      : declaredRuntimeExecutables[index].executable;
    if (
      declaredRuntimeExecutables !== null
      && canonicalCapturedExecutable(command) !== command
    ) fail();
    if (declaredRuntimeExecutables !== null) {
      exactJson(
        row.executable_authority,
        declaredRuntimeExecutables[index].authority,
      );
    }
    if (
      row.requested_version !== runtime
      || row.reported_version !== runtime
      || row.test_process_attested_version !== runtime
      || row.version_command !== `${command}${versionSuffix}`
      || row.tap_command
        !== `${command} --test --test-reporter=tap ${CANCELLATION_FIXTURE_PATH}`
      || row.semantic_command
        !== `${command} --test --test-reporter=${reporterDataUrl} ${CANCELLATION_FIXTURE_PATH}`
      || row.tap_status !== 1
      || row.semantic_status !== 1
      || row.cancelled_body_executed !== false
    ) fail();
    exactKeys(row.runner_summary, [
      'tests',
      'suites',
      'pass',
      'fail',
      'cancelled',
      'skipped',
      'todo',
      'duration_ms',
    ]);
    if (
      typeof row.runner_summary.duration_ms !== 'number'
      || !Number.isFinite(row.runner_summary.duration_ms)
      || row.runner_summary.duration_ms < 0
    ) fail();
    exactKeys(row.semantic_summary, [
      'tests',
      'suites',
      'pass',
      'fail',
      'cancelled',
      'skipped',
      'todo',
    ]);
    if (!Array.isArray(row.semantic_records)) fail();
    for (const record of row.semantic_records) {
      exactKeys(record, [
        'type',
        'name',
        'skip',
        'todo',
        'failure_type',
        'error_code',
        'error_name',
      ]);
    }
    exactJson(row.semantic_records, cancellationSemanticRecords(runtime));
    const derived = cancellationCounts(row.semantic_records);
    exactJson(row.semantic_summary, derived);
    const runnerCounts = {};
    for (const key of Object.keys(derived)) runnerCounts[key] = row.runner_summary[key];
    exactJson(runnerCounts, derived);
    const counts = {};
    for (const key of Object.keys(CANCELLATION_COUNTS)) counts[key] = derived[key];
    exactJson(counts, CANCELLATION_COUNTS);
    const rowFailureTypes = row.semantic_records
      .filter((record) => (
        !record.skip
        && !record.todo
        && record.type === 'test:fail'
        && CANCELLATION_FAILURE_TYPES.includes(record.failure_type)
      ))
      .map((record) => record.failure_type);
    exactJson(row.cancellation_failure_types, rowFailureTypes);
    for (const type of rowFailureTypes) {
      if (!observedFailureTypes.includes(type)) observedFailureTypes.push(type);
    }
    return {
      requested_runtime: runtime,
      reported_runtime: row.reported_version,
      test_process_attested_runtime: row.test_process_attested_version,
      counts,
    };
  });
  exactJson(observedFailureTypes, CANCELLATION_FAILURE_TYPES);
  return {
    kind: 'cancellation_matrix',
    exact_versions: [...RUNTIME_VERSIONS],
    rows,
  };
}

function structuredProbeEvidence(bytes, expectedKind, expectedEvidence) {
  const { source, value } = parseJsonBytes(bytes);
  if (`${JSON.stringify(value)}\n` !== source) fail();
  exactKeys(value, ['kind', 'verified', 'evidence']);
  if (value.kind !== expectedKind || value.verified !== true) fail();
  ordinaryContainer(value.evidence);
  exactJson(value.evidence, expectedEvidence);
  return cloneJson(value);
}

function sealEvidenceForCategory(category, request) {
  const verified = verifySealFile(request.cwd, category.argv[2]);
  const evidence = {
    seal_path: verified.seal_path,
    seal_sha256: verified.seal_sha256,
    seal_byte_length: verified.seal_byte_length,
    record_count: verified.record_count,
  };
  if (category.evidence_kind === 'predecessor_seal') {
    exactJson(evidence, PREDECESSOR_SEAL_IDENTITY);
  }
  if (
    category.evidence_kind === 'source_tree_seal'
    && evidence.seal_sha256 !== request.tree_identity
  ) fail();
  return evidence;
}

function tmpdirEvidenceForRequest(request) {
  if (!Object.hasOwn(request.env, 'TMPDIR')) {
    return {
      declared: null,
      canonical_path: null,
      actual_mode: null,
    };
  }
  const declared = request.env.TMPDIR;
  const canonical = realpathSync(declared);
  const stats = statSync(canonical);
  if (!stats.isDirectory()) fail();
  return {
    declared,
    canonical_path: canonical,
    actual_mode: `0${(stats.mode & 0o777).toString(8).padStart(3, '0')}`,
  };
}

function residueEvidenceForRequest(request) {
  const root = realpathSync(request.env.TMPDIR ?? os.tmpdir());
  const residue = readdirSync(root).filter((name) => (
    name.startsWith('ai-sdlc-v46-authority-')
    || name.startsWith('ai-sdlc-v46-invocation-')
    || name.startsWith('ai-sdlc-v47-invocation-')
    || name.startsWith('ai-sdlc-v47-replay-')
  )).sort();
  if (residue.length !== 0) fail();
  return {
    canonical_root: root,
    matching_paths: residue,
  };
}

function expectedStructuredEvidence(category, request) {
  if (
    category.evidence_kind === 'predecessor_seal'
    || category.evidence_kind === 'source_tree_seal'
    || category.evidence_kind === 'artifact_seal'
  ) return sealEvidenceForCategory(category, request);
  if (category.evidence_kind === 'caller_tmpdir') {
    return tmpdirEvidenceForRequest(request);
  }
  if (category.evidence_kind === 'residue') {
    return residueEvidenceForRequest(request);
  }
  fail();
}

function categoryEvidence(category, stdout, stderr, request, rootAuthority) {
  if (category.tap) {
    const tap = parseTap(stdout);
    if (category.evidence_kind === 'full_enoent_tap') {
      exactJson(tap.failures, FULL_ENOENT_FAILURES);
      if (
        tap.fail !== FULL_ENOENT_FAILURES.length
        || tap.tests < FULL_ENOENT_FAILURES.length
        || tap.cancelled !== 0
        || tap.skipped !== 0
        || tap.todo !== 0
      ) fail();
    } else if (
      tap.tests <= 0
      || tap.pass !== tap.tests
      || tap.fail !== 0
      || tap.cancelled !== 0
      || tap.skipped !== 0
      || tap.todo !== 0
      || tap.failures.length !== 0
    ) {
      fail();
    }
    return { tap, categoryEvidence: null };
  }
  if (stderr.length !== 0) fail();
  if (category.evidence_kind === 'cancellation_matrix') {
    return {
      tap: null,
      categoryEvidence: cancellationEvidence(stdout, request, rootAuthority),
    };
  }
  if (category.evidence_kind === 'silent_success') {
    if (stdout.length !== 0) fail();
    return {
      tap: null,
      categoryEvidence: { kind: 'silent_success' },
    };
  }
  return {
    tap: null,
    categoryEvidence: structuredProbeEvidence(
      stdout,
      category.evidence_kind,
      expectedStructuredEvidence(category, request),
    ),
  };
}

function relativeSealedPath(relative) {
  if (
    typeof relative !== 'string'
    || relative.length === 0
    || path.isAbsolute(relative)
    || path.normalize(relative) !== relative
  ) fail();
  const components = relative.split(path.sep);
  if (components.some((component) => component === '' || component === '.' || component === '..')) fail();
  return components;
}

function physicallyWithinRoot(canonicalRoot, candidate) {
  const relative = path.relative(canonicalRoot, candidate);
  return relative !== '' && relative !== '..' && !relative.startsWith(`..${path.sep}`);
}

function sameStableFile(left, right) {
  return (
    left.dev === right.dev
    && left.ino === right.ino
    && left.mode === right.mode
    && left.size === right.size
    && left.mtimeNs === right.mtimeNs
    && left.ctimeNs === right.ctimeNs
  );
}

function readStableCanonicalFile(absolutePath) {
  if (
    typeof absolutePath !== 'string'
    || !path.isAbsolute(absolutePath)
    || path.normalize(absolutePath) !== absolutePath
    || realpathSync(absolutePath) !== absolutePath
  ) fail();
  const pathBefore = lstatSync(absolutePath, { bigint: true });
  if (!pathBefore.isFile() || pathBefore.isSymbolicLink()) fail();
  let descriptor;
  try {
    descriptor = openSync(
      absolutePath,
      fsConstants.O_RDONLY | fsConstants.O_NOFOLLOW,
    );
    const descriptorBefore = fstatSync(descriptor, { bigint: true });
    if (!descriptorBefore.isFile() || !sameStableFile(pathBefore, descriptorBefore)) fail();
    const bytes = readFileSync(descriptor);
    const descriptorAfter = fstatSync(descriptor, { bigint: true });
    const pathAfter = lstatSync(absolutePath, { bigint: true });
    if (
      !sameStableFile(descriptorBefore, descriptorAfter)
      || !sameStableFile(descriptorAfter, pathAfter)
      || descriptorAfter.size !== BigInt(bytes.length)
      || realpathSync(absolutePath) !== absolutePath
    ) fail();
    return { bytes, stats: descriptorAfter };
  } finally {
    if (descriptor !== undefined) closeSync(descriptor);
  }
}

function observeNpxLauncher(environment) {
  let lexicalPath;
  let lexicalBefore;
  for (const directory of environment.PATH.split(path.delimiter)) {
    const candidate = path.join(directory, 'npx');
    try {
      lexicalBefore = lstatSync(candidate, { bigint: true });
      lexicalPath = candidate;
      break;
    } catch (error) {
      if (error?.code !== 'ENOENT') fail();
    }
  }
  if (
    lexicalPath === undefined
    || (!lexicalBefore.isFile() && !lexicalBefore.isSymbolicLink())
  ) fail();
  const linkBefore = lexicalBefore.isSymbolicLink() ? readlinkSync(lexicalPath) : null;
  const realpathTarget = realpathSync(lexicalPath);
  const target = readStableCanonicalFile(realpathTarget);
  const lexicalAfter = lstatSync(lexicalPath, { bigint: true });
  const linkAfter = lexicalAfter.isSymbolicLink() ? readlinkSync(lexicalPath) : null;
  if (
    !sameStableFile(lexicalBefore, lexicalAfter)
    || linkAfter !== linkBefore
    || realpathSync(lexicalPath) !== realpathTarget
  ) fail();
  return {
    lexical_path: lexicalPath,
    lexical_type: lexicalBefore.isSymbolicLink() ? 'symbolic_link' : 'regular_file',
    lexical_mode: `0${Number(lexicalBefore.mode & 0o777n).toString(8).padStart(3, '0')}`,
    lexical_device: String(lexicalBefore.dev),
    lexical_inode: String(lexicalBefore.ino),
    lexical_byte_length: Number(lexicalBefore.size),
    readlink_target: linkBefore,
    realpath_target: realpathTarget,
    target_sha256: sha256(target.bytes),
    target_byte_length: target.bytes.length,
  };
}

function sameDirectoryIdentity(left, right) {
  return (
    left.isDirectory()
    && right.isDirectory()
    && !left.isSymbolicLink()
    && !right.isSymbolicLink()
    && left.dev === right.dev
    && left.ino === right.ino
    && left.mode === right.mode
  );
}

function sameDirectoryEnumerationIdentity(left, right) {
  return (
    sameDirectoryIdentity(left, right)
    && left.nlink === right.nlink
    && left.size === right.size
    && left.mtimeNs === right.mtimeNs
    && left.ctimeNs === right.ctimeNs
  );
}

function sameFileContentIdentity(left, right) {
  return (
    left.isFile()
    && right.isFile()
    && !left.isSymbolicLink()
    && !right.isSymbolicLink()
    && left.dev === right.dev
    && left.ino === right.ino
    && left.mode === right.mode
    && left.size === right.size
    && left.mtimeNs === right.mtimeNs
  );
}

function openStableRootParent(canonicalRoot, relative) {
  const components = relativeSealedPath(relative);
  const lexicalPath = path.join(canonicalRoot, ...components);
  if (
    realpathSync(canonicalRoot) !== canonicalRoot
    || !physicallyWithinRoot(canonicalRoot, lexicalPath)
  ) fail();
  let ancestor = canonicalRoot;
  for (const component of components.slice(0, -1)) {
    ancestor = path.join(ancestor, component);
    const stats = lstatSync(ancestor, { bigint: true });
    if (!stats.isDirectory() || stats.isSymbolicLink()) fail();
    const physical = realpathSync(ancestor);
    if (!physicallyWithinRoot(canonicalRoot, physical) || physical !== ancestor) fail();
  }
  const parent = path.dirname(lexicalPath);
  let rootDescriptor;
  let parentDescriptor;
  try {
    const rootPathStats = lstatSync(canonicalRoot, { bigint: true });
    rootDescriptor = openSync(
      canonicalRoot,
      fsConstants.O_RDONLY
        | (fsConstants.O_DIRECTORY ?? 0)
        | fsConstants.O_NOFOLLOW,
    );
    const rootDescriptorStats = fstatSync(rootDescriptor, { bigint: true });
    if (!sameDirectoryIdentity(rootPathStats, rootDescriptorStats)) fail();
    const parentPathStats = lstatSync(parent, { bigint: true });
    parentDescriptor = openSync(
      parent,
      fsConstants.O_RDONLY
        | (fsConstants.O_DIRECTORY ?? 0)
        | fsConstants.O_NOFOLLOW,
    );
    const parentDescriptorStats = fstatSync(parentDescriptor, { bigint: true });
    if (!sameDirectoryIdentity(parentPathStats, parentDescriptorStats)) fail();
    const authority = {
      canonicalRoot,
      relative,
      lexicalPath,
      parent,
      rootDescriptor,
      parentDescriptor,
      rootDescriptorStats,
      parentDescriptorStats,
    };
    revalidateRootParent(authority);
    return authority;
  } catch {
    if (parentDescriptor !== undefined) closeSync(parentDescriptor);
    if (rootDescriptor !== undefined) closeSync(rootDescriptor);
    fail();
  }
}

function revalidateRootParent(authority) {
  const rootDescriptorStats = fstatSync(authority.rootDescriptor, { bigint: true });
  const rootPathStats = lstatSync(authority.canonicalRoot, { bigint: true });
  const parentDescriptorStats = fstatSync(authority.parentDescriptor, { bigint: true });
  const parentPathStats = lstatSync(authority.parent, { bigint: true });
  if (
    !sameDirectoryIdentity(authority.rootDescriptorStats, rootDescriptorStats)
    || !sameDirectoryIdentity(rootDescriptorStats, rootPathStats)
    || !sameDirectoryIdentity(authority.parentDescriptorStats, parentDescriptorStats)
    || !sameDirectoryIdentity(parentDescriptorStats, parentPathStats)
    || realpathSync(authority.canonicalRoot) !== authority.canonicalRoot
    || realpathSync(authority.parent) !== authority.parent
    || (
      authority.parent !== authority.canonicalRoot
      && !physicallyWithinRoot(authority.canonicalRoot, authority.parent)
    )
  ) fail();
}

function closeRootParent(authority) {
  closeSync(authority.parentDescriptor);
  closeSync(authority.rootDescriptor);
}

function sameDirectoryNodeIdentity(left, right) {
  return (
    left.isDirectory()
    && right.isDirectory()
    && !left.isSymbolicLink()
    && !right.isSymbolicLink()
    && left.dev === right.dev
    && left.ino === right.ino
  );
}

function createPrivateDirectory(absolute, registerCreated) {
  let descriptor;
  let entry;
  pathAbsent(absolute);
  const previousUmask = process.umask(0);
  try {
    mkdirSync(absolute, { recursive: false, mode: 0o700 });
    entry = { absolute, identity: undefined };
    registerCreated(entry);
  } finally {
    process.umask(previousUmask);
  }
  try {
    const lexicalBefore = lstatSync(absolute, { bigint: true });
    descriptor = openSync(
      absolute,
      fsConstants.O_RDONLY
        | (fsConstants.O_DIRECTORY ?? 0)
        | fsConstants.O_NOFOLLOW,
    );
    const descriptorBefore = fstatSync(descriptor, { bigint: true });
    if (!sameDirectoryNodeIdentity(lexicalBefore, descriptorBefore)) fail();
    entry.identity = descriptorBefore;
    fchmodSync(descriptor, 0o700);
    const descriptorAfter = fstatSync(descriptor, { bigint: true });
    const lexicalAfter = lstatSync(absolute, { bigint: true });
    if (
      !sameDirectoryNodeIdentity(descriptorBefore, descriptorAfter)
      || !sameDirectoryIdentity(descriptorAfter, lexicalAfter)
      || Number(descriptorAfter.mode & 0o777n) !== 0o700
      || realpathSync(absolute) !== absolute
    ) fail();
    entry.identity = descriptorAfter;
    return entry;
  } finally {
    if (descriptor !== undefined) closeSync(descriptor);
  }
}

function readStableRootFile(canonicalRoot, relative) {
  const authority = openStableRootParent(canonicalRoot, relative);
  const { lexicalPath } = authority;
  const pinDirectory = path.join(
    canonicalRoot,
    `.v47-stable-read-${process.pid}-${randomBytes(16).toString('hex')}`,
  );
  const pinnedPath = path.join(pinDirectory, 'pinned');
  let descriptor;
  let pinIdentity;
  let pinDirectoryEntry;
  try {
    const pathBefore = lstatSync(lexicalPath, { bigint: true });
    if (!pathBefore.isFile() || pathBefore.isSymbolicLink()) fail();
    const physicalBefore = realpathSync(lexicalPath);
    if (
      !physicallyWithinRoot(canonicalRoot, physicalBefore)
      || physicalBefore !== lexicalPath
    ) fail();
    createPrivateDirectory(pinDirectory, (entry) => { pinDirectoryEntry = entry; });
    if (
      path.dirname(pinDirectory) !== canonicalRoot
    ) fail();
    revalidateRootParent(authority);
    linkSync(lexicalPath, pinnedPath);
    pinIdentity = lstatSync(pinnedPath, { bigint: true });
    const sourceLinked = lstatSync(lexicalPath, { bigint: true });
    if (
      !sameFileContentIdentity(pathBefore, sourceLinked)
      || !sameStableFile(sourceLinked, pinIdentity)
      || realpathSync(pinnedPath) !== pinnedPath
    ) fail();
    revalidateRootParent(authority);
    descriptor = openSync(
      pinnedPath,
      fsConstants.O_RDONLY | fsConstants.O_NOFOLLOW,
    );
    const descriptorBefore = fstatSync(descriptor, { bigint: true });
    if (!descriptorBefore.isFile() || !sameStableFile(pinIdentity, descriptorBefore)) fail();
    const bytes = readFileSync(descriptor);
    const descriptorAfter = fstatSync(descriptor, { bigint: true });
    const pinnedAfter = lstatSync(pinnedPath, { bigint: true });
    const pathAfter = lstatSync(lexicalPath, { bigint: true });
    const physicalAfter = realpathSync(lexicalPath);
    revalidateRootParent(authority);
    if (
      !sameStableFile(descriptorBefore, descriptorAfter)
      || !sameStableFile(descriptorAfter, pinnedAfter)
      || !sameFileContentIdentity(pinnedAfter, pathAfter)
      || descriptorAfter.size !== BigInt(bytes.length)
      || !physicallyWithinRoot(canonicalRoot, physicalAfter)
      || physicalAfter !== lexicalPath
    ) fail();
    return {
      bytes,
      dev: descriptorAfter.dev,
      ino: descriptorAfter.ino,
      mtime_ns: descriptorAfter.mtimeNs,
    };
  } finally {
    const recoveryPaths = [];
    let cleanupFailed = false;
    if (descriptor !== undefined) {
      try {
        closeSync(descriptor);
      } catch {
        cleanupFailed = true;
      }
    }
    if (pinIdentity !== undefined) {
      try {
        const recoveryPath = removeMatchingIdentity(pinnedPath, {
          dev: pinIdentity.dev,
          ino: pinIdentity.ino,
        });
        if (recoveryPath !== null) recoveryPaths.push(recoveryPath);
      } catch (error) {
        if (Array.isArray(error?.recovery_paths)) {
          recoveryPaths.push(...error.recovery_paths);
        } else {
          cleanupFailed = true;
        }
      }
    }
    if (pinDirectoryEntry !== undefined) {
      try {
        const current = lstatSync(pinDirectory, { bigint: true });
        if (
          pinDirectoryEntry.identity === undefined
          || !sameDirectoryIdentity(pinDirectoryEntry.identity, current)
        ) {
          recoveryPaths.push(pinDirectory);
        } else {
          rmdirSync(pinDirectory);
        }
      } catch {
        cleanupFailed = true;
      }
    }
    try {
      closeRootParent(authority);
    } catch {
      cleanupFailed = true;
    }
    if (recoveryPaths.length > 0) fail(recoveryPaths);
    if (cleanupFailed) fail();
  }
}

function verifySealFile(root, relativeSealPath) {
  const canonicalRoot = realpathSync(root);
  const sealOpened = readStableRootFile(canonicalRoot, relativeSealPath);
  const sealBytes = sealOpened.bytes;
  const { value: seal } = parseJsonBytes(sealBytes);
  if (!Array.isArray(seal.files) || seal.files.length === 0) fail();
  const paths = [];
  const recordObservations = [];
  for (const record of seal.files) {
    ordinaryContainer(record);
    exactKeys(record, ['path', 'sha256', 'byte_length']);
    if (
      !/^sha256:[0-9a-f]{64}$/.test(record.sha256)
      || !Number.isSafeInteger(record.byte_length)
      || record.byte_length < 0
    ) fail();
    const opened = readStableRootFile(canonicalRoot, record.path);
    if (sha256(opened.bytes) !== record.sha256 || opened.bytes.length !== record.byte_length) fail();
    paths.push(record.path);
    recordObservations.push({
      path: record.path,
      mtime_ns: opened.mtime_ns,
    });
  }
  if (
    new Set(paths).size !== paths.length
    || paths.some((value, index) => index > 0 && paths[index - 1] >= value)
  ) fail();
  return {
    canonical_root: canonicalRoot,
    seal_path: relativeSealPath,
    seal_sha256: sha256(sealBytes),
    seal_byte_length: sealBytes.length,
    record_count: paths.length,
    records: seal.files.map((record) => ({ ...record })),
    record_observations: recordObservations,
  };
}

const SOURCE_TREE_EXACT_EXCLUSIONS = new Set([
  AGGREGATE_OUTPUT_PATH,
  SOURCE_TREE_SEAL_PATH,
  ARTIFACT_SEAL_PATH,
]);
const SOURCE_TREE_PREFIX_EXCLUSIONS = Object.freeze([
  'node_modules/',
  'test-results/skills/transcripts/',
  'test-results/skills/receipts/',
]);

function sourcePathExcluded(relative, directory = false) {
  const candidate = directory ? `${relative}/` : relative;
  return SOURCE_TREE_EXACT_EXCLUSIONS.has(relative)
    || SOURCE_TREE_PREFIX_EXCLUSIONS.some((prefix) => candidate.startsWith(prefix));
}

function compareSourcePaths(left, right) {
  return left < right ? -1 : left > right ? 1 : 0;
}

function canonicalPackageRoot(root) {
  if (typeof root !== 'string' || !path.isAbsolute(root) || path.normalize(root) !== root) fail();
  const canonicalRoot = realpathSync(root);
  const stats = lstatSync(canonicalRoot, { bigint: true });
  if (!stats.isDirectory() || stats.isSymbolicLink()) fail();
  return canonicalRoot;
}

function readSourceBuildInjections(injections, allowedKeys) {
  if (injections === undefined) return Object.freeze({});
  ordinaryContainer(injections);
  const keys = Reflect.ownKeys(injections);
  if (
    keys.some((key) => typeof key !== 'string' || !allowedKeys.includes(key))
    || new Set(keys).size !== keys.length
  ) fail();
  const result = {};
  for (const key of keys) {
    const descriptor = Reflect.getOwnPropertyDescriptor(injections, key);
    if (
      !descriptor
      || !Object.hasOwn(descriptor, 'value')
      || typeof descriptor.value !== 'function'
    ) fail();
    result[key] = descriptor.value;
  }
  return Object.freeze(result);
}

function revalidateSourceRoot(canonicalRoot, rootDescriptor, rootIdentity) {
  const descriptorStats = fstatSync(rootDescriptor, { bigint: true });
  const pathStats = lstatSync(canonicalRoot, { bigint: true });
  if (
    !sameDirectoryIdentity(rootIdentity, descriptorStats)
    || !sameDirectoryIdentity(descriptorStats, pathStats)
    || realpathSync(canonicalRoot) !== canonicalRoot
  ) fail();
}

function enumerateSourcePaths(canonicalRoot, rootDescriptor, rootIdentity) {
  const paths = [];
  function walk(relativeDirectory) {
    revalidateSourceRoot(canonicalRoot, rootDescriptor, rootIdentity);
    const absoluteDirectory = relativeDirectory === ''
      ? canonicalRoot
      : path.join(canonicalRoot, ...relativeDirectory.split('/'));
    const before = lstatSync(absoluteDirectory, { bigint: true });
    if (
      !before.isDirectory()
      || before.isSymbolicLink()
      || realpathSync(absoluteDirectory) !== absoluteDirectory
      || (
        absoluteDirectory !== canonicalRoot
        && !physicallyWithinRoot(canonicalRoot, absoluteDirectory)
      )
    ) fail();
    const names = readdirSync(absoluteDirectory);
    if (names.some((name) => typeof name !== 'string' || name.length === 0)) fail();
    names.sort(compareSourcePaths);
    if (new Set(names).size !== names.length) fail();
    for (const name of names) {
      if (name === '.' || name === '..' || name.includes(path.sep)) fail();
      const relative = relativeDirectory === '' ? name : `${relativeDirectory}/${name}`;
      const absolute = path.join(canonicalRoot, ...relative.split('/'));
      const stats = lstatSync(absolute, { bigint: true });
      if (stats.isSymbolicLink()) fail();
      if (stats.isDirectory()) {
        if (!sourcePathExcluded(relative, true)) walk(relative);
      } else if (stats.isFile()) {
        if (!sourcePathExcluded(relative)) paths.push(relative);
      } else if (!sourcePathExcluded(relative)) {
        fail();
      }
    }
    const after = lstatSync(absoluteDirectory, { bigint: true });
    if (
      !sameDirectoryEnumerationIdentity(before, after)
      || realpathSync(absoluteDirectory) !== absoluteDirectory
    ) {
      fail();
    }
    revalidateSourceRoot(canonicalRoot, rootDescriptor, rootIdentity);
  }
  walk('');
  paths.sort(compareSourcePaths);
  if (
    new Set(paths).size !== paths.length
    || paths.some((value, index) => index > 0 && paths[index - 1] >= value)
  ) fail();
  return paths;
}

function readSourceRecords(canonicalRoot, paths) {
  return paths.map((relative) => {
    const opened = readStableRootFile(canonicalRoot, relative);
    return {
      path: relative,
      sha256: sha256(opened.bytes),
      byte_length: opened.bytes.length,
    };
  });
}

function sourceSealResult(records) {
  const seal = { files: records.map((record) => ({ ...record })) };
  const canonicalJson = `${JSON.stringify(seal, null, 2)}\n`;
  return deepFreeze({
    path: SOURCE_TREE_SEAL_PATH,
    canonical_json: canonicalJson,
    sha256: sha256(Buffer.from(canonicalJson)),
    byte_length: Buffer.byteLength(canonicalJson),
    record_count: records.length,
    records: records.map((record) => ({ ...record })),
  });
}

export function buildV47SourceTreeSealForContract(root, injections) {
  let rootDescriptor;
  try {
    const injected = readSourceBuildInjections(
      injections,
      ['afterEnumeration', 'afterRead', 'afterFinalEnumeration'],
    );
    const canonicalRoot = canonicalPackageRoot(root);
    const rootPathStats = lstatSync(canonicalRoot, { bigint: true });
    rootDescriptor = openSync(
      canonicalRoot,
      fsConstants.O_RDONLY
        | (fsConstants.O_DIRECTORY ?? 0)
        | fsConstants.O_NOFOLLOW,
    );
    const rootDescriptorStats = fstatSync(rootDescriptor, { bigint: true });
    if (!sameDirectoryIdentity(rootPathStats, rootDescriptorStats)) fail();
    const firstPaths = enumerateSourcePaths(
      canonicalRoot,
      rootDescriptor,
      rootDescriptorStats,
    );
    injected.afterEnumeration?.(deepFreeze({
      package_root: canonicalRoot,
      paths: [...firstPaths],
    }));
    revalidateSourceRoot(canonicalRoot, rootDescriptor, rootDescriptorStats);
    const firstRecords = readSourceRecords(canonicalRoot, firstPaths);
    injected.afterRead?.(sourceSealResult(firstRecords));
    revalidateSourceRoot(canonicalRoot, rootDescriptor, rootDescriptorStats);
    const secondPaths = enumerateSourcePaths(
      canonicalRoot,
      rootDescriptor,
      rootDescriptorStats,
    );
    exactJson(secondPaths, firstPaths);
    const secondRecords = readSourceRecords(canonicalRoot, secondPaths);
    exactJson(secondRecords, firstRecords);
    injected.afterFinalEnumeration?.(sourceSealResult(secondRecords));
    revalidateSourceRoot(canonicalRoot, rootDescriptor, rootDescriptorStats);
    const finalPaths = enumerateSourcePaths(
      canonicalRoot,
      rootDescriptor,
      rootDescriptorStats,
    );
    exactJson(finalPaths, secondPaths);
    const finalRecords = readSourceRecords(canonicalRoot, finalPaths);
    exactJson(finalRecords, secondRecords);
    revalidateSourceRoot(canonicalRoot, rootDescriptor, rootDescriptorStats);
    return sourceSealResult(finalRecords);
  } catch {
    fail();
  } finally {
    if (rootDescriptor !== undefined) closeSync(rootDescriptor);
  }
}

export function verifyV47SourceTreeSealForContract(root, candidate, injections) {
  try {
    structuralJson(candidate);
    exactKeys(candidate, ['files']);
    if (!Array.isArray(candidate.files) || candidate.files.length === 0) fail();
    const paths = [];
    for (const record of candidate.files) {
      ordinaryContainer(record);
      exactKeys(record, ['path', 'sha256', 'byte_length']);
      relativeSealedPath(record.path);
      if (
        sourcePathExcluded(record.path)
        || !/^sha256:[0-9a-f]{64}$/.test(record.sha256)
        || !Number.isSafeInteger(record.byte_length)
        || record.byte_length < 0
      ) fail();
      paths.push(record.path);
    }
    if (
      new Set(paths).size !== paths.length
      || paths.some((value, index) => index > 0 && paths[index - 1] >= value)
    ) fail();
    const built = buildV47SourceTreeSealForContract(root, injections);
    exactJson(candidate.files, built.records);
    return built;
  } catch {
    fail();
  }
}

function rollbackOwnedFiles(owned) {
  const recoveryPaths = [];
  for (const entry of [...owned].reverse()) {
    try {
      const recoveryPath = removeMatchingIdentity(entry.absolute, entry.identity);
      if (recoveryPath !== null) recoveryPaths.push(recoveryPath);
    } catch (error) {
      if (Array.isArray(error?.recovery_paths)) recoveryPaths.push(...error.recovery_paths);
      else fail(recoveryPaths);
    }
  }
  if (recoveryPaths.length > 0) fail(recoveryPaths);
}

export function writeV47SourceTreeSealForContract(root, injections) {
  const owned = [];
  try {
    const injected = readSourceBuildInjections(
      injections,
      ['afterEnumeration', 'afterRead', 'afterLink'],
    );
    const builderInjections = {};
    if (injected.afterEnumeration) builderInjections.afterEnumeration = injected.afterEnumeration;
    if (injected.afterRead) builderInjections.afterRead = injected.afterRead;
    const built = buildV47SourceTreeSealForContract(
      root,
      Object.keys(builderInjections).length === 0 ? undefined : builderInjections,
    );
    const canonicalRoot = canonicalPackageRoot(root);
    atomicWritePipelineFile(
      canonicalRoot,
      SOURCE_TREE_SEAL_PATH,
      Buffer.from(built.canonical_json),
      owned,
      injected.afterLink,
    );
    const reverified = verifyV47SourceTreeSealForContract(canonicalRoot, {
      files: built.records.map((record) => ({ ...record })),
    });
    if (
      reverified.canonical_json !== built.canonical_json
      || reverified.sha256 !== built.sha256
      || reverified.byte_length !== built.byte_length
      || !readStableRootFile(canonicalRoot, SOURCE_TREE_SEAL_PATH).bytes.equals(
        Buffer.from(built.canonical_json),
      )
    ) fail();
    return deepFreeze({
      protocol: SOURCE_TREE_SEAL_WRITE_PROTOCOL,
      source_tree_seal_path: SOURCE_TREE_SEAL_PATH,
      sha256: built.sha256,
      byte_length: built.byte_length,
      record_count: built.record_count,
    });
  } catch (error) {
    try {
      rollbackOwnedFiles(owned);
    } catch (rollbackError) {
      if (Array.isArray(rollbackError?.recovery_paths)) fail(rollbackError.recovery_paths);
      fail();
    }
    if (Array.isArray(error?.recovery_paths)) fail(error.recovery_paths);
    fail();
  }
}

function verifySourceTreeSealOnDisk(root) {
  const canonicalRoot = canonicalPackageRoot(root);
  const opened = readStableRootFile(canonicalRoot, SOURCE_TREE_SEAL_PATH);
  const parsed = parseJsonBytes(opened.bytes);
  if (`${JSON.stringify(parsed.value, null, 2)}\n` !== parsed.source) fail();
  const built = verifyV47SourceTreeSealForContract(canonicalRoot, parsed.value);
  if (
    built.canonical_json !== parsed.source
    || built.sha256 !== sha256(opened.bytes)
    || built.byte_length !== opened.bytes.length
  ) fail();
  return {
    ...built,
    canonical_root: canonicalRoot,
    mtime_ns: opened.mtime_ns,
  };
}

function pathAbsent(absolute) {
  try {
    lstatSync(absolute);
    fail();
  } catch (error) {
    if (error?.message === ERROR) throw error;
    if (error?.code !== 'ENOENT') fail();
  }
}

function createTrackedDirectory(absolute, directories) {
  return createPrivateDirectory(
    absolute,
    (entry) => { directories.push(entry); },
  );
}

function ensureTrackedDirectoryTree(canonicalRoot, relative, directories) {
  const components = relativeSealedPath(relative);
  let absolute = canonicalRoot;
  for (const component of components) {
    absolute = path.join(absolute, component);
    try {
      const stats = lstatSync(absolute, { bigint: true });
      if (!stats.isDirectory() || stats.isSymbolicLink() || realpathSync(absolute) !== absolute) {
        fail();
      }
    } catch (error) {
      if (error?.message === ERROR) throw error;
      if (error?.code !== 'ENOENT') fail();
      createTrackedDirectory(absolute, directories);
    }
    if (absolute !== canonicalRoot && !physicallyWithinRoot(canonicalRoot, absolute)) fail();
  }
  return absolute;
}

function callerTmpdirAuthority(callerTmpdir, stats) {
  return {
    canonical_path: callerTmpdir,
    device: String(stats.dev),
    inode: String(stats.ino),
    mode: `0${Number(stats.mode & 0o777n).toString(8).padStart(3, '0')}`,
    empty: true,
  };
}

function verifiedCallerTmpdirAuthorityClaim(value, expectedPath) {
  ordinaryContainer(value);
  exactKeys(value, ['canonical_path', 'device', 'inode', 'mode', 'empty']);
  if (
    value.canonical_path !== expectedPath
    || typeof expectedPath !== 'string'
    || !path.isAbsolute(expectedPath)
    || path.normalize(expectedPath) !== expectedPath
    || !/^(?:0|[1-9][0-9]*)$/.test(value.device)
    || !/^(?:0|[1-9][0-9]*)$/.test(value.inode)
    || value.mode !== '0700'
    || value.empty !== true
  ) fail();
  return cloneJson(value);
}

function verifyCallerTmpdirAuthority(
  canonicalRoot,
  callerTmpdir,
  expectedAuthority,
) {
  let descriptor;
  try {
    if (
      callerTmpdir !== path.join(canonicalRoot, CALLER_TMPDIR_PATH)
      || path.normalize(callerTmpdir) !== callerTmpdir
      || !physicallyWithinRoot(canonicalRoot, callerTmpdir)
    ) fail();
    const expected = verifiedCallerTmpdirAuthorityClaim(
      expectedAuthority,
      callerTmpdir,
    );
    const before = lstatSync(callerTmpdir, { bigint: true });
    if (
      !before.isDirectory()
      || before.isSymbolicLink()
      || Number(before.mode & 0o777n) !== 0o700
      || realpathSync(callerTmpdir) !== callerTmpdir
      || JSON.stringify(callerTmpdirAuthority(callerTmpdir, before)) !== JSON.stringify(expected)
    ) fail();
    descriptor = openSync(
      callerTmpdir,
      fsConstants.O_RDONLY
        | (fsConstants.O_DIRECTORY ?? 0)
        | fsConstants.O_NOFOLLOW,
    );
    const opened = fstatSync(descriptor, { bigint: true });
    if (
      !sameDirectoryIdentity(before, opened)
      || JSON.stringify(callerTmpdirAuthority(callerTmpdir, opened)) !== JSON.stringify(expected)
    ) fail();
    const names = readdirSync(callerTmpdir);
    const after = lstatSync(callerTmpdir, { bigint: true });
    if (
      names.length !== 0
      || !sameDirectoryEnumerationIdentity(before, after)
      || JSON.stringify(callerTmpdirAuthority(callerTmpdir, after)) !== JSON.stringify(expected)
      || Number(after.mode & 0o777n) !== 0o700
      || realpathSync(callerTmpdir) !== callerTmpdir
    ) fail();
    return expected;
  } catch {
    fail();
  } finally {
    if (descriptor !== undefined) closeSync(descriptor);
  }
}

function writeCopiedSourceFile(
  copyRoot,
  relative,
  sourceOpened,
  directories,
  files,
) {
  const parentRelative = path.posix.dirname(relative);
  if (parentRelative !== '.') {
    ensureTrackedDirectoryTree(copyRoot, parentRelative, directories);
  }
  const absolute = path.join(copyRoot, ...relative.split('/'));
  if (!physicallyWithinRoot(copyRoot, absolute)) fail();
  let descriptor;
  try {
    descriptor = openSync(
      absolute,
      fsConstants.O_WRONLY
        | fsConstants.O_CREAT
        | fsConstants.O_EXCL
        | fsConstants.O_NOFOLLOW,
      0o600,
    );
    let offset = 0;
    while (offset < sourceOpened.bytes.length) {
      const written = writeSync(
        descriptor,
        sourceOpened.bytes,
        offset,
        sourceOpened.bytes.length - offset,
      );
      if (!Number.isSafeInteger(written) || written <= 0) fail();
      offset += written;
    }
    fchmodSync(descriptor, 0o600);
    fsyncSync(descriptor);
    const completed = fstatSync(descriptor, { bigint: true });
    if (
      !completed.isFile()
      || completed.isSymbolicLink()
      || completed.size !== BigInt(sourceOpened.bytes.length)
      || Number(completed.mode & 0o777n) !== 0o600
    ) fail();
    closeSync(descriptor);
    descriptor = undefined;
    const identity = lstatSync(absolute, { bigint: true });
    files.push({
      absolute,
      identity: { dev: identity.dev, ino: identity.ino },
    });
    const sourceNanoseconds = sourceOpened.mtime_ns;
    const targetSeconds = Number(sourceNanoseconds) / 1_000_000_000 + 2;
    if (!Number.isFinite(targetSeconds)) fail();
    utimesSync(absolute, targetSeconds, targetSeconds);
    const copied = readStableRootFile(copyRoot, relative);
    if (
      !copied.bytes.equals(sourceOpened.bytes)
      || copied.mtime_ns <= sourceNanoseconds
    ) fail();
    return {
      path: relative,
      sha256: sha256(copied.bytes),
      byte_length: copied.bytes.length,
      current_mtime_ns: String(sourceNanoseconds),
      copy_mtime_ns: String(copied.mtime_ns),
    };
  } finally {
    if (descriptor !== undefined) closeSync(descriptor);
  }
}

function readPreparationInjections(injections) {
  if (injections === undefined) {
    return {
      resolveRuntime: resolveRuntimeForPreparation,
      afterCopy: undefined,
      afterPipelineLink: undefined,
    };
  }
  ordinaryContainer(injections);
  const allowed = ['resolveRuntime', 'afterCopy', 'afterPipelineLink'];
  const keys = Reflect.ownKeys(injections);
  if (
    keys.some((key) => typeof key !== 'string' || !allowed.includes(key))
    || !keys.includes('resolveRuntime')
  ) fail();
  const result = {
    resolveRuntime: undefined,
    afterCopy: undefined,
    afterPipelineLink: undefined,
  };
  for (const key of keys) {
    const descriptor = Reflect.getOwnPropertyDescriptor(injections, key);
    if (
      !descriptor
      || !Object.hasOwn(descriptor, 'value')
      || typeof descriptor.value !== 'function'
    ) fail();
    result[key] = descriptor.value;
  }
  return result;
}

function preparationResolverRequest(canonicalRoot, version) {
  return {
    package_root: canonicalRoot,
    requested_runtime: version,
    package: `node@${version}`,
    resolver_argv: [
      '--yes',
      '--package',
      `node@${version}`,
      '--',
      'node',
      '-p',
      'process.execPath',
    ],
  };
}

function resolveRuntimeForPreparation(version, request) {
  const currentExecutable = realpathSync(process.execPath);
  const currentBefore = observeExecutableAuthority(currentExecutable);
  const environment = {
    ...BASE_CHILD_ENVIRONMENT,
    PATH: [...new Set([
      path.dirname(currentExecutable),
      '/usr/bin',
      '/bin',
    ])].join(path.delimiter),
  };
  const launcher = observeNpxLauncher(environment);
  const expected = preparationResolverRequest(request.package_root, version);
  exactJson(request, expected);
  const result = readSpawnResult(nodeSpawnSync(
    currentExecutable,
    runtimeResolverArgv(launcher.realpath_target, version),
    {
      cwd: request.package_root,
      env: environment,
      encoding: null,
      maxBuffer: OUTPUT_LIMIT_BYTES,
    },
  ));
  exactJson(observeNpxLauncher(environment), launcher);
  exactJson(observeExecutableAuthority(currentExecutable), currentBefore);
  if (
    result.status !== 0
    || result.signal !== null
    || result.stderr.length !== 0
    || result.stdout.length >= OUTPUT_LIMIT_BYTES
  ) fail();
  let source;
  try {
    source = new TextDecoder('utf-8', { fatal: true }).decode(result.stdout);
  } catch {
    fail();
  }
  const match = /^([^\u0000\r\n]+)\n$/.exec(source);
  if (!match) fail();
  return canonicalCapturedExecutable(match[1]);
}

function resolvePreparationRuntimes(canonicalRoot, injected) {
  const resolved = new Map();
  for (const version of RUNTIME_VERSIONS) {
    const request = preparationResolverRequest(canonicalRoot, version);
    const executable = injected.resolveRuntime(version, deepFreeze(cloneJson(request)));
    if (
      typeof executable !== 'string'
      || executable !== canonicalCapturedExecutable(executable)
    ) fail();
    resolved.set(version, executable);
  }
  return resolved;
}

function preparedCategoryRequests(
  canonicalRoot,
  copyRoot,
  callerTmpdir,
  callerTmpdirAuthority,
  treeIdentity,
  resolvedRuntimes,
) {
  const currentExecutable = realpathSync(process.execPath);
  return V47_EVIDENCE_CATEGORIES.map((category) => ({
    category: category.category,
    captured_executable: category.requested_runtime === null
      ? currentExecutable
      : resolvedRuntimes.get(category.requested_runtime),
    requested_runtime: category.requested_runtime ?? process.versions.node,
    cwd: category.category === 'pre_aggregate_core_copy' ? copyRoot : canonicalRoot,
    current_cwd: canonicalRoot,
    tree_identity: treeIdentity,
    caller_tmpdir_authority: categoryUsesTmpdir(category)
      ? cloneJson(callerTmpdirAuthority)
      : null,
    env: {
      ...BASE_CHILD_ENVIRONMENT,
      ...(
        categoryUsesTmpdir(category)
          ? { TMPDIR: callerTmpdir }
          : {}
      ),
    },
  }));
}

function preparedPipelineRequest(
  canonicalRoot,
  copyRoot,
  callerTmpdir,
  callerTmpdirAuthority,
  sourceSeal,
  resolvedRuntimes,
) {
  return {
    package_root: canonicalRoot,
    source_tree_seal_path: SOURCE_TREE_SEAL_PATH,
    artifact_seal_path: ARTIFACT_SEAL_PATH,
    request_manifest_path: REQUEST_MANIFEST_PATH,
    refresher_path: REFRESHER_PATH,
    expected_current_runtime: process.versions.node,
    expected_output_path: AGGREGATE_OUTPUT_PATH,
    category_requests: preparedCategoryRequests(
      canonicalRoot,
      copyRoot,
      callerTmpdir,
      callerTmpdirAuthority,
      sourceSeal.sha256,
      resolvedRuntimes,
    ),
  };
}

function collectionOutputPaths() {
  return [...new Set([
    REQUEST_MANIFEST_PATH,
    ARTIFACT_SEAL_PATH,
    AGGREGATE_OUTPUT_PATH,
    ...V47_EVIDENCE_PATHS.flatMap((entry) => [
      entry.stdout_path,
      entry.stderr_path,
      entry.receipt_path,
    ]),
  ])];
}

function assertCollectionOutputsAbsent(canonicalRoot) {
  for (const relative of collectionOutputPaths()) {
    pathAbsent(path.join(canonicalRoot, relative));
  }
}

function assertPreparationOutputsAbsent(canonicalRoot) {
  assertCollectionOutputsAbsent(canonicalRoot);
  for (const relative of [
    SOURCE_COPY_ROOT_PATH,
    CALLER_TMPDIR_PATH,
    V47_PIPELINE_REQUEST_PATH,
  ]) pathAbsent(path.join(canonicalRoot, relative));
}

function cleanupPreparationFiles(files, recoveryPaths) {
  for (const entry of [...files].reverse()) {
    try {
      const recoveryPath = removeMatchingIdentity(entry.absolute, entry.identity);
      if (recoveryPath !== null) recoveryPaths.push(recoveryPath);
    } catch (error) {
      if (Array.isArray(error?.recovery_paths)) recoveryPaths.push(...error.recovery_paths);
      else recoveryPaths.push(entry.absolute);
    }
  }
}

function cleanupPreparationDirectories(directories, recoveryPaths) {
  for (const entry of [...directories].reverse()) {
    try {
      const current = lstatSync(entry.absolute, { bigint: true });
      if (
        entry.identity === undefined
        || !sameDirectoryIdentity(entry.identity, current)
      ) {
        recoveryPaths.push(entry.absolute);
        continue;
      }
      rmdirSync(entry.absolute);
    } catch (error) {
      if (error?.code !== 'ENOENT') recoveryPaths.push(entry.absolute);
    }
  }
}

function preparationReceipt(
  canonicalRoot,
  copyRoot,
  callerTmpdir,
  callerTmpdirAuthority,
  sourceSeal,
  requestBytes,
  copiedRecords,
) {
  return deepFreeze({
    protocol: PIPELINE_PREPARATION_PROTOCOL,
    package_root: canonicalRoot,
    copy_root: copyRoot,
    caller_tmpdir: callerTmpdir,
    caller_tmpdir_authority: cloneJson(callerTmpdirAuthority),
    source_tree_seal: {
      path: SOURCE_TREE_SEAL_PATH,
      sha256: sourceSeal.sha256,
      byte_length: sourceSeal.byte_length,
      record_count: sourceSeal.record_count,
    },
    pipeline_request: {
      path: V47_PIPELINE_REQUEST_PATH,
      sha256: sha256(requestBytes),
      byte_length: requestBytes.length,
      category_count: V47_EVIDENCE_CATEGORIES.length,
    },
    copied_records: copiedRecords.map((record) => ({ ...record })),
  });
}

function verifyPreparationCopySnapshot(
  canonicalRoot,
  copyRoot,
  expectedSourceSeal,
  expectedCopiedRecords,
) {
  const currentSourceSeal = verifySourceTreeSealOnDisk(canonicalRoot);
  exactJson(
    {
      path: currentSourceSeal.path,
      canonical_json: currentSourceSeal.canonical_json,
      sha256: currentSourceSeal.sha256,
      byte_length: currentSourceSeal.byte_length,
      record_count: currentSourceSeal.record_count,
      records: currentSourceSeal.records,
    },
    {
      path: expectedSourceSeal.path,
      canonical_json: expectedSourceSeal.canonical_json,
      sha256: expectedSourceSeal.sha256,
      byte_length: expectedSourceSeal.byte_length,
      record_count: expectedSourceSeal.record_count,
      records: expectedSourceSeal.records,
    },
  );
  const copyInputs = [
    ...currentSourceSeal.records.map((record) => record.path),
    SOURCE_TREE_SEAL_PATH,
  ].sort(compareSourcePaths);
  const rebuilt = copyInputs.map((relative) => {
    const current = readStableRootFile(canonicalRoot, relative);
    const copied = readStableRootFile(copyRoot, relative);
    if (!copied.bytes.equals(current.bytes) || copied.mtime_ns <= current.mtime_ns) fail();
    return {
      path: relative,
      sha256: sha256(copied.bytes),
      byte_length: copied.bytes.length,
      current_mtime_ns: String(current.mtime_ns),
      copy_mtime_ns: String(copied.mtime_ns),
    };
  });
  exactJson(rebuilt, expectedCopiedRecords);
  return currentSourceSeal;
}

export function prepareV47EvidencePipelineForContract(root, injections) {
  const ownedFiles = [];
  const ownedDirectories = [];
  const recoveryPaths = [];
  try {
    const injected = readPreparationInjections(injections);
    const canonicalRoot = canonicalPackageRoot(root);
    assertPreparationOutputsAbsent(canonicalRoot);
    const sourceSeal = verifySourceTreeSealOnDisk(canonicalRoot);
    const resolvedRuntimes = resolvePreparationRuntimes(canonicalRoot, injected);
    const copyRoot = path.join(canonicalRoot, SOURCE_COPY_ROOT_PATH);
    const callerTmpdir = path.join(canonicalRoot, CALLER_TMPDIR_PATH);
    ensureTrackedDirectoryTree(
      canonicalRoot,
      path.posix.dirname(SOURCE_COPY_ROOT_PATH),
      ownedDirectories,
    );
    createTrackedDirectory(copyRoot, ownedDirectories);
    const copyInputs = [
      ...sourceSeal.records.map((record) => record.path),
      SOURCE_TREE_SEAL_PATH,
    ].sort(compareSourcePaths);
    const copiedRecords = copyInputs.map((relative) => writeCopiedSourceFile(
      copyRoot,
      relative,
      readStableRootFile(canonicalRoot, relative),
      ownedDirectories,
      ownedFiles,
    ));
    const callerTmpdirEntry = createTrackedDirectory(callerTmpdir, ownedDirectories);
    const callerTmpdirAuthorityClaim = callerTmpdirAuthority(
      callerTmpdir,
      callerTmpdirEntry.identity,
    );
    injected.afterCopy?.(deepFreeze({
      package_root: canonicalRoot,
      copy_root: copyRoot,
      caller_tmpdir: callerTmpdir,
      copied_records: copiedRecords.map((record) => ({ ...record })),
    }));
    verifyCallerTmpdirAuthority(
      canonicalRoot,
      callerTmpdir,
      callerTmpdirAuthorityClaim,
    );
    verifyPreparationCopySnapshot(
      canonicalRoot,
      copyRoot,
      sourceSeal,
      copiedRecords,
    );
    const request = preparedPipelineRequest(
      canonicalRoot,
      copyRoot,
      callerTmpdir,
      callerTmpdirAuthorityClaim,
      sourceSeal,
      resolvedRuntimes,
    );
    const requestBytes = Buffer.from(`${JSON.stringify(request, null, 2)}\n`);
    atomicWritePipelineFile(
      canonicalRoot,
      V47_PIPELINE_REQUEST_PATH,
      requestBytes,
      ownedFiles,
      injected.afterPipelineLink,
    );
    const openedRequest = readStableRootFile(canonicalRoot, V47_PIPELINE_REQUEST_PATH);
    if (!openedRequest.bytes.equals(requestBytes)) fail();
    verifyCallerTmpdirAuthority(
      canonicalRoot,
      callerTmpdir,
      callerTmpdirAuthorityClaim,
    );
    verifyPreparationCopySnapshot(
      canonicalRoot,
      copyRoot,
      sourceSeal,
      copiedRecords,
    );
    const finalRequest = readStableRootFile(canonicalRoot, V47_PIPELINE_REQUEST_PATH);
    if (!finalRequest.bytes.equals(requestBytes)) fail();
    assertCollectionOutputsAbsent(canonicalRoot);
    verifyCallerTmpdirAuthority(
      canonicalRoot,
      callerTmpdir,
      callerTmpdirAuthorityClaim,
    );
    return preparationReceipt(
      canonicalRoot,
      copyRoot,
      callerTmpdir,
      callerTmpdirAuthorityClaim,
      sourceSeal,
      requestBytes,
      copiedRecords,
    );
  } catch (error) {
    cleanupPreparationFiles(ownedFiles, recoveryPaths);
    cleanupPreparationDirectories(ownedDirectories, recoveryPaths);
    if (Array.isArray(error?.recovery_paths)) recoveryPaths.push(...error.recovery_paths);
    if (recoveryPaths.length > 0) fail([...new Set(recoveryPaths)]);
    fail();
  }
}

export function verifyV47PreparedPipelineForContract(candidate, injections) {
  try {
    structuralJson(candidate);
    exactKeys(candidate, [
      'protocol',
      'package_root',
      'copy_root',
      'caller_tmpdir',
      'caller_tmpdir_authority',
      'source_tree_seal',
      'pipeline_request',
      'copied_records',
    ]);
    exactKeys(candidate.source_tree_seal, [
      'path', 'sha256', 'byte_length', 'record_count',
    ]);
    exactKeys(candidate.pipeline_request, [
      'path', 'sha256', 'byte_length', 'category_count',
    ]);
    if (
      candidate.protocol !== PIPELINE_PREPARATION_PROTOCOL
      || candidate.package_root !== canonicalPackageRoot(candidate.package_root)
    ) fail();
    const canonicalRoot = candidate.package_root;
    const copyRoot = path.join(canonicalRoot, SOURCE_COPY_ROOT_PATH);
    const callerTmpdir = path.join(canonicalRoot, CALLER_TMPDIR_PATH);
    if (candidate.copy_root !== copyRoot || candidate.caller_tmpdir !== callerTmpdir) fail();
    const callerTmpdirAuthorityClaim = verifiedCallerTmpdirAuthorityClaim(
      candidate.caller_tmpdir_authority,
      callerTmpdir,
    );
    const sourceSeal = verifySourceTreeSealOnDisk(canonicalRoot);
    exactJson(candidate.source_tree_seal, {
      path: SOURCE_TREE_SEAL_PATH,
      sha256: sourceSeal.sha256,
      byte_length: sourceSeal.byte_length,
      record_count: sourceSeal.record_count,
    });
    const injected = readPreparationInjections(injections);
    const resolvedRuntimes = resolvePreparationRuntimes(canonicalRoot, injected);
    const expectedRequest = preparedPipelineRequest(
      canonicalRoot,
      copyRoot,
      callerTmpdir,
      callerTmpdirAuthorityClaim,
      sourceSeal,
      resolvedRuntimes,
    );
    const requestOpened = readStableRootFile(canonicalRoot, V47_PIPELINE_REQUEST_PATH);
    const requestParsed = parseJsonBytes(requestOpened.bytes);
    if (`${JSON.stringify(requestParsed.value, null, 2)}\n` !== requestParsed.source) fail();
    exactJson(requestParsed.value, expectedRequest);
    exactJson(candidate.pipeline_request, {
      path: V47_PIPELINE_REQUEST_PATH,
      sha256: sha256(requestOpened.bytes),
      byte_length: requestOpened.bytes.length,
      category_count: V47_EVIDENCE_CATEGORIES.length,
    });
    const copyStats = lstatSync(copyRoot, { bigint: true });
    if (
      !copyStats.isDirectory()
      || copyStats.isSymbolicLink()
      || realpathSync(copyRoot) !== copyRoot
    ) fail();
    verifyCallerTmpdirAuthority(
      canonicalRoot,
      callerTmpdir,
      callerTmpdirAuthorityClaim,
    );
    const copyInputs = [
      ...sourceSeal.records.map((record) => record.path),
      SOURCE_TREE_SEAL_PATH,
    ].sort(compareSourcePaths);
    if (!Array.isArray(candidate.copied_records) || candidate.copied_records.length !== copyInputs.length) {
      fail();
    }
    const rebuiltCopies = candidate.copied_records.map((record) => ({ ...record }));
    verifyPreparationCopySnapshot(
      canonicalRoot,
      copyRoot,
      sourceSeal,
      rebuiltCopies,
    );
    return preparationReceipt(
      canonicalRoot,
      copyRoot,
      callerTmpdir,
      callerTmpdirAuthorityClaim,
      sourceSeal,
      requestOpened.bytes,
      rebuiltCopies,
    );
  } catch {
    fail();
  }
}

function observeTreeAuthority(request, category) {
  const current = verifySealFile(request.current_cwd, SOURCE_TREE_SEAL_PATH);
  const canonicalCwd = realpathSync(request.cwd);
  const copied = category.category === 'pre_aggregate_core_copy';
  if (!copied) {
    if (canonicalCwd !== current.canonical_root) fail();
    return {
      tree_identity: current.seal_sha256,
      canonical_cwd: canonicalCwd,
      current_canonical_cwd: current.canonical_root,
      copied_root_distinct: false,
      copy_mtimes_refreshed: false,
      source_tree_seal: {
        path: current.seal_path,
        sha256: current.seal_sha256,
        byte_length: current.seal_byte_length,
        record_count: current.record_count,
        records: current.records.map((record) => ({ ...record })),
      },
    };
  }
  if (canonicalCwd === current.canonical_root) fail();
  const copy = verifySealFile(canonicalCwd, SOURCE_TREE_SEAL_PATH);
  if (
    copy.seal_sha256 !== current.seal_sha256
    || copy.seal_byte_length !== current.seal_byte_length
  ) fail();
  exactJson(
    copy.record_observations.map(({ path: value }) => value),
    current.record_observations.map(({ path: value }) => value),
  );
  for (let index = 0; index < current.record_observations.length; index += 1) {
    if (!(copy.record_observations[index].mtime_ns > current.record_observations[index].mtime_ns)) fail();
  }
  return {
    tree_identity: current.seal_sha256,
    canonical_cwd: copy.canonical_root,
    current_canonical_cwd: current.canonical_root,
    copied_root_distinct: true,
    copy_mtimes_refreshed: true,
    source_tree_seal: {
      path: current.seal_path,
      sha256: current.seal_sha256,
      byte_length: current.seal_byte_length,
      record_count: current.record_count,
      records: current.records.map((record) => ({ ...record })),
    },
  };
}

function verifiedTreeAuthority(value, request, category) {
  structuralJson(value);
  exactKeys(value, [
    'tree_identity',
    'canonical_cwd',
    'current_canonical_cwd',
    'copied_root_distinct',
    'copy_mtimes_refreshed',
    'source_tree_seal',
  ]);
  exactKeys(value.source_tree_seal, [
    'path',
    'sha256',
    'byte_length',
    'record_count',
    'records',
  ]);
  const canonicalCwd = realpathSync(request.cwd);
  const currentCwd = realpathSync(request.current_cwd);
  const copied = category.category === 'pre_aggregate_core_copy';
  const records = value.source_tree_seal.records;
  if (
    value.tree_identity !== request.tree_identity
    || value.canonical_cwd !== canonicalCwd
    || value.current_canonical_cwd !== currentCwd
    || value.copied_root_distinct !== copied
    || value.copy_mtimes_refreshed !== copied
    || copied !== (canonicalCwd !== currentCwd)
    || value.source_tree_seal.path !== SOURCE_TREE_SEAL_PATH
    || value.source_tree_seal.sha256 !== value.tree_identity
    || !Number.isSafeInteger(value.source_tree_seal.byte_length)
    || value.source_tree_seal.byte_length < 1
    || !Number.isSafeInteger(value.source_tree_seal.record_count)
    || value.source_tree_seal.record_count < 1
    || !Array.isArray(records)
    || records.length !== value.source_tree_seal.record_count
  ) fail();
  const paths = [];
  for (const record of records) {
    ordinaryContainer(record);
    exactKeys(record, ['path', 'sha256', 'byte_length']);
    if (
      typeof record.path !== 'string'
      || record.path.length === 0
      || !/^sha256:[0-9a-f]{64}$/.test(record.sha256)
      || !Number.isSafeInteger(record.byte_length)
      || record.byte_length < 0
    ) fail();
    relativeSealedPath(record.path);
    paths.push(record.path);
  }
  if (
    new Set(paths).size !== paths.length
    || paths.some((pathValue, index) => index > 0 && paths[index - 1] >= pathValue)
  ) fail();
  return {
    tree_identity: value.tree_identity,
    canonical_cwd: canonicalCwd,
    current_canonical_cwd: currentCwd,
    copied_root_distinct: copied,
    copy_mtimes_refreshed: copied,
    source_tree_seal: cloneJson(value.source_tree_seal),
  };
}

export function verifyV47EvidenceCategoryTableForContract(candidate) {
  try {
    structuralJson(candidate);
    exactJson(candidate, V47_EVIDENCE_CATEGORIES);
    return deepFreeze(cloneJson(candidate));
  } catch {
    fail();
  }
}

function categoryUsesTmpdir(category) {
  return (
    category.category === 'caller_tmpdir_descriptor'
    || category.category === 'residue_check'
  );
}

function canonicalCapturedExecutable(value) {
  if (
    typeof value !== 'string'
    || !path.isAbsolute(value)
    || path.normalize(value) !== value
  ) fail();
  const lexicalBefore = lstatSync(value, { bigint: true });
  if (!lexicalBefore.isFile() && !lexicalBefore.isSymbolicLink()) fail();
  const linkBefore = lexicalBefore.isSymbolicLink() ? readlinkSync(value) : null;
  const canonical = realpathSync(value);
  const target = lstatSync(canonical, { bigint: true });
  if (!target.isFile() || target.isSymbolicLink() || (target.mode & 0o111n) === 0n) fail();
  const lexicalAfter = lstatSync(value, { bigint: true });
  const linkAfter = lexicalAfter.isSymbolicLink() ? readlinkSync(value) : null;
  if (
    !sameStableFile(lexicalBefore, lexicalAfter)
    || linkBefore !== linkAfter
    || realpathSync(value) !== canonical
  ) fail();
  return canonical;
}

function observeExecutableAuthority(value) {
  if (
    typeof value !== 'string'
    || !path.isAbsolute(value)
    || path.normalize(value) !== value
  ) fail();
  const lexicalBefore = lstatSync(value, { bigint: true });
  if (!lexicalBefore.isFile() && !lexicalBefore.isSymbolicLink()) fail();
  const linkBefore = lexicalBefore.isSymbolicLink() ? readlinkSync(value) : null;
  const canonical = realpathSync(value);
  const target = readStableCanonicalFile(canonical);
  if (
    !target.stats.isFile()
    || target.stats.isSymbolicLink()
    || (target.stats.mode & 0o111n) === 0n
  ) fail();
  const lexicalAfter = lstatSync(value, { bigint: true });
  const linkAfter = lexicalAfter.isSymbolicLink() ? readlinkSync(value) : null;
  if (
    !sameStableFile(lexicalBefore, lexicalAfter)
    || linkAfter !== linkBefore
    || realpathSync(value) !== canonical
  ) fail();
  return {
    lexical_path: value,
    lexical_type: lexicalBefore.isSymbolicLink() ? 'symbolic_link' : 'regular_file',
    readlink_target: linkBefore,
    canonical_path: canonical,
    device: String(target.stats.dev),
    inode: String(target.stats.ino),
    mode: `0${Number(target.stats.mode & 0o777n).toString(8).padStart(3, '0')}`,
    sha256: sha256(target.bytes),
    byte_length: target.bytes.length,
  };
}

function verifiedChildEnvironment(request, category) {
  const keys = categoryUsesTmpdir(category)
    ? ['LANG', 'LC_ALL', 'TZ', 'TMPDIR']
    : ['LANG', 'LC_ALL', 'TZ'];
  exactKeys(request.env, keys);
  exactJson(
    {
      LANG: request.env.LANG,
      LC_ALL: request.env.LC_ALL,
      TZ: request.env.TZ,
    },
    BASE_CHILD_ENVIRONMENT,
  );
  if (
    categoryUsesTmpdir(category)
    && (typeof request.env.TMPDIR !== 'string' || request.env.TMPDIR.length === 0)
  ) fail();
  const executableDirectory = path.dirname(
    category.requested_runtime === null
      ? canonicalCapturedExecutable(request.captured_executable)
      : realpathSync(process.execPath),
  );
  const derivedPath = [...new Set([
    executableDirectory,
    '/usr/bin',
    '/bin',
  ])].join(path.delimiter);
  return {
    ...cloneJson(request.env),
    PATH: derivedPath,
  };
}

function environmentReceipt(environment) {
  const bytes = Buffer.from(`${JSON.stringify(environment)}\n`);
  return {
    keys: Object.keys(environment),
    sha256: sha256(bytes),
    byte_length: bytes.length,
  };
}

function verifiedLauncherObservation(observer, environment) {
  const observation = observer(environment);
  structuralJson(observation);
  exactKeys(observation, [
    'lexical_path',
    'lexical_type',
    'lexical_mode',
    'lexical_device',
    'lexical_inode',
    'lexical_byte_length',
    'readlink_target',
    'realpath_target',
    'target_sha256',
    'target_byte_length',
  ]);
  if (
    typeof observation.lexical_path !== 'string'
    || !path.isAbsolute(observation.lexical_path)
    || path.normalize(observation.lexical_path) !== observation.lexical_path
    || !['regular_file', 'symbolic_link'].includes(observation.lexical_type)
    || !/^0[0-7]{3}$/.test(observation.lexical_mode)
    || !/^[0-9]+$/.test(observation.lexical_device)
    || !/^[0-9]+$/.test(observation.lexical_inode)
    || !Number.isSafeInteger(observation.lexical_byte_length)
    || observation.lexical_byte_length < 0
    || (observation.lexical_type === 'regular_file'
      ? observation.readlink_target !== null
      : typeof observation.readlink_target !== 'string')
    || typeof observation.realpath_target !== 'string'
    || !path.isAbsolute(observation.realpath_target)
    || path.normalize(observation.realpath_target) !== observation.realpath_target
    || !/^sha256:[0-9a-f]{64}$/.test(observation.target_sha256)
    || !Number.isSafeInteger(observation.target_byte_length)
    || observation.target_byte_length < 0
  ) fail();
  return cloneJson(observation);
}

function verifiedExecutableObservation(observer, value) {
  const observation = observer(value);
  structuralJson(observation);
  exactKeys(observation, [
    'lexical_path',
    'lexical_type',
    'readlink_target',
    'canonical_path',
    'device',
    'inode',
    'mode',
    'sha256',
    'byte_length',
  ]);
  if (
    observation.lexical_path !== value
    || !['regular_file', 'symbolic_link'].includes(observation.lexical_type)
    || (observation.lexical_type === 'regular_file'
      ? observation.readlink_target !== null
      : typeof observation.readlink_target !== 'string')
    || observation.canonical_path !== canonicalCapturedExecutable(value)
    || !/^[0-9]+$/.test(observation.device)
    || !/^[0-9]+$/.test(observation.inode)
    || !/^0[0-7]{3}$/.test(observation.mode)
    || !/^sha256:[0-9a-f]{64}$/.test(observation.sha256)
    || !Number.isSafeInteger(observation.byte_length)
    || observation.byte_length < 0
  ) fail();
  return cloneJson(observation);
}

function launcherAuthority(category, environment, observeLauncher) {
  if (category.requested_runtime === null) return null;
  const observation = verifiedLauncherObservation(observeLauncher, environment);
  return {
    command: 'npx',
    package: category.requested_runtime === null
      ? null
      : `node@${category.requested_runtime}`,
    before: cloneJson(observation),
    after: cloneJson(observation),
  };
}

function runtimeResolverArgv(launcherTarget, version) {
  return [
    launcherTarget,
    '--yes',
    '--package',
    `node@${version}`,
    '--',
    'node',
    '-p',
    'process.execPath',
  ];
}

function verifiedResolvedRuntime(result, request) {
  if (
    result.status !== 0
    || result.signal !== null
    || result.stderr.length !== 0
    || result.stdout.length >= OUTPUT_LIMIT_BYTES
  ) fail();
  let source;
  try {
    source = new TextDecoder('utf-8', { fatal: true }).decode(result.stdout);
  } catch {
    fail();
  }
  const match = /^([^\u0000\r\n]+)\n$/.exec(source);
  if (!match) fail();
  const resolved = match[1];
  if (
    !path.isAbsolute(resolved)
    || path.normalize(resolved) !== resolved
    || realpathSync(resolved) !== resolved
    || resolved !== request.captured_executable
  ) fail();
  return resolved;
}

function verifyExecutableAuthority(
  authority,
  request,
  category,
  expectedLauncher,
  observeExecutable,
) {
  ordinaryContainer(authority);
  exactKeys(authority, [
    'mode',
    'resolver_argv',
    'resolved_path',
    'resolver_node',
    'before_version',
    'before_payload',
    'after_payload',
  ]);
  const runtime = category.requested_runtime !== null;
  const currentExecutable = realpathSync(process.execPath);
  const freshTarget = verifiedExecutableObservation(
    observeExecutable,
    request.captured_executable,
  );
  const expectedResolverArgv = runtime
    ? runtimeResolverArgv(expectedLauncher.before.realpath_target, category.requested_runtime)
    : null;
  const freshResolverNode = runtime
    ? verifiedExecutableObservation(observeExecutable, currentExecutable)
    : null;
  exactJson(authority, {
    mode: runtime ? 'npx_resolved_runtime' : 'current_process',
    resolver_argv: expectedResolverArgv,
    resolved_path: request.captured_executable,
    resolver_node: runtime
      ? { before: freshResolverNode, after: freshResolverNode }
      : null,
    before_version: freshTarget,
    before_payload: freshTarget,
    after_payload: freshTarget,
  });
}

function verifyRequest(request) {
  structuralJson(request);
  exactKeys(request, [
    'category',
    'captured_executable',
    'requested_runtime',
    'cwd',
    'current_cwd',
    'tree_identity',
    'caller_tmpdir_authority',
    'env',
  ]);
  const category = categoryFor(request.category);
  if (
    typeof request.captured_executable !== 'string'
    || request.captured_executable.length === 0
    || typeof request.requested_runtime !== 'string'
    || !/^[0-9]+\.[0-9]+\.[0-9]+$/.test(request.requested_runtime)
    || typeof request.cwd !== 'string'
    || typeof request.current_cwd !== 'string'
    || !/^sha256:[0-9a-f]{64}$/.test(request.tree_identity)
    || (category.requested_runtime !== null
      && category.requested_runtime !== request.requested_runtime)
  ) fail();
  if (categoryUsesTmpdir(category)) {
    verifiedCallerTmpdirAuthorityClaim(
      request.caller_tmpdir_authority,
      realpathSync(request.env.TMPDIR),
    );
  } else if (request.caller_tmpdir_authority !== null) fail();
  const currentExecutable = realpathSync(process.execPath);
  if (category.requested_runtime === null) {
    if (
      request.requested_runtime !== process.versions.node
      || request.captured_executable !== currentExecutable
    ) fail();
  } else if (
    request.captured_executable !== canonicalCapturedExecutable(request.captured_executable)
  ) fail();
  verifiedChildEnvironment(request, category);
  return category;
}

function streamReceipt(bytes) {
  return {
    sha256: sha256(bytes),
    byte_length: bytes.length,
    truncated: false,
  };
}

export function verifyV47EvidenceResultForContract(
  candidate,
  expectedRequest,
  validationInjections,
) {
  try {
    structuralJson(candidate);
    structuralJson(expectedRequest);
    const category = verifyRequest(expectedRequest);
    const expectedEnvironment = verifiedChildEnvironment(expectedRequest, category);
    const validationObservers = readInjectionRecord(validationInjections);
    const rebuiltTree = verifiedTreeAuthority(
      validationObservers.observeTree(expectedRequest, category),
      expectedRequest,
      category,
    );
    exactKeys(candidate, ['raw_stdout_base64', 'raw_stderr_base64', 'receipt']);
    const receipt = candidate.receipt;
    exactKeys(receipt, [
      'protocol',
      'scope',
      'category',
      'argv',
      'captured_executable',
      'requested_runtime',
      'reported_runtime',
      'canonical_cwd',
      'tree_identity',
      'tree_authority',
      'environment',
      'executable_authority',
      'launcher_authority',
      'started_at',
      'ended_at',
      'duration_ms',
      'status',
      'signal',
      'output_limit_bytes',
      'stdout',
      'stderr',
      'tap',
      'category_evidence',
    ]);
    exactKeys(receipt.stdout, ['sha256', 'byte_length', 'truncated']);
    exactKeys(receipt.stderr, ['sha256', 'byte_length', 'truncated']);
    const stdout = decodeBase64(candidate.raw_stdout_base64);
    const stderr = decodeBase64(candidate.raw_stderr_base64);
    const parsedEvidence = categoryEvidence(
      category,
      stdout,
      stderr,
      expectedRequest,
      rebuiltTree,
    );
    if (stdout.length >= category.output_limit_bytes || stderr.length >= category.output_limit_bytes) fail();
    const start = Date.parse(receipt.started_at);
    const end = Date.parse(receipt.ended_at);
    if (
      receipt.protocol !== PROTOCOL
      || receipt.scope !== SCOPE
      || receipt.category !== category.category
      || receipt.captured_executable !== expectedRequest.captured_executable
      || receipt.requested_runtime !== expectedRequest.requested_runtime
      || receipt.reported_runtime !== expectedRequest.requested_runtime
      || receipt.canonical_cwd !== realpathSync(expectedRequest.cwd)
      || receipt.tree_identity !== expectedRequest.tree_identity
      || !Number.isFinite(start)
      || !Number.isFinite(end)
      || new Date(start).toISOString() !== receipt.started_at
      || new Date(end).toISOString() !== receipt.ended_at
      || end <= start
      || receipt.duration_ms !== end - start
      || receipt.status !== category.expected_status
      || receipt.signal !== category.expected_signal
      || receipt.output_limit_bytes !== category.output_limit_bytes
      || receipt.stdout.truncated !== false
      || receipt.stderr.truncated !== false
    ) fail();
    exactJson(receipt.argv, category.argv);
    exactJson(receipt.stdout, streamReceipt(stdout));
    exactJson(receipt.stderr, streamReceipt(stderr));
    exactKeys(receipt.tree_authority, ['pre_tree', 'post_tree', 'agreement']);
    if (receipt.tree_authority.agreement !== true) fail();
    exactJson(receipt.tree_authority.pre_tree, receipt.tree_authority.post_tree);
    exactJson(receipt.tree_authority.post_tree, rebuiltTree);
    exactJson(receipt.environment, environmentReceipt(expectedEnvironment));
    const expectedLauncher = launcherAuthority(
      category,
      expectedEnvironment,
      validationObservers.observeLauncher,
    );
    exactJson(receipt.launcher_authority, expectedLauncher);
    verifyExecutableAuthority(
      receipt.executable_authority,
      expectedRequest,
      category,
      expectedLauncher,
      validationObservers.observeExecutable,
    );
    exactJson(receipt.tap, parsedEvidence.tap);
    exactJson(receipt.category_evidence, parsedEvidence.categoryEvidence);
    return deepFreeze(cloneJson(candidate));
  } catch {
    fail();
  }
}

function readInjectionRecord(injections) {
  if (injections === undefined) {
    return {
      now: Date.now,
      observeTree: observeTreeAuthority,
      spawnSync: nodeSpawnSync,
      observeExecutable: observeExecutableAuthority,
      observeLauncher: observeNpxLauncher,
    };
  }
  ordinaryContainer(injections);
  exactKeys(injections, [
    'now',
    'observeTree',
    'spawnSync',
    'observeExecutable',
    'observeLauncher',
  ]);
  const now = Reflect.getOwnPropertyDescriptor(injections, 'now');
  const observeTree = Reflect.getOwnPropertyDescriptor(injections, 'observeTree');
  const spawn = Reflect.getOwnPropertyDescriptor(injections, 'spawnSync');
  const observeExecutable = Reflect.getOwnPropertyDescriptor(
    injections,
    'observeExecutable',
  );
  const observeLauncher = Reflect.getOwnPropertyDescriptor(injections, 'observeLauncher');
  if (
    !now
    || !observeTree
    || !spawn
    || !observeExecutable
    || !observeLauncher
    || !Object.hasOwn(now, 'value')
    || !Object.hasOwn(observeTree, 'value')
    || !Object.hasOwn(spawn, 'value')
    || !Object.hasOwn(observeExecutable, 'value')
    || !Object.hasOwn(observeLauncher, 'value')
    || typeof now.value !== 'function'
    || typeof observeTree.value !== 'function'
    || typeof spawn.value !== 'function'
    || typeof observeExecutable.value !== 'function'
    || typeof observeLauncher.value !== 'function'
  ) fail();
  return {
    now: now.value,
    observeTree: observeTree.value,
    spawnSync: spawn.value,
    observeExecutable: observeExecutable.value,
    observeLauncher: observeLauncher.value,
  };
}

function readSpawnResult(result) {
  ordinaryContainer(result);
  const read = (key) => {
    const descriptor = Reflect.getOwnPropertyDescriptor(result, key);
    if (!descriptor || !Object.hasOwn(descriptor, 'value')) fail();
    return descriptor.value;
  };
  const stdout = read('stdout');
  const stderr = read('stderr');
  const status = read('status');
  const signal = read('signal');
  const error = Reflect.getOwnPropertyDescriptor(result, 'error');
  if (
    !Buffer.isBuffer(stdout)
    || !Buffer.isBuffer(stderr)
    || !Number.isInteger(status)
    || !(signal === null || typeof signal === 'string')
    || (error && error.value !== undefined)
  ) fail();
  return { stdout: Buffer.from(stdout), stderr: Buffer.from(stderr), status, signal };
}

export function runV47EvidenceCommandForContract(request, injections) {
  try {
    const category = verifyRequest(request);
    const childEnvironment = verifiedChildEnvironment(request, category);
    const injected = readInjectionRecord(injections);
    const cwd = realpathSync(request.cwd);
    const preTree = verifiedTreeAuthority(
      injected.observeTree(request, category),
      request,
      category,
    );
    const runtimeResolver = category.requested_runtime !== null;
    const launcherRequired = runtimeResolver;
    const launcherBefore = launcherRequired
      ? verifiedLauncherObservation(injected.observeLauncher, childEnvironment)
      : null;
    const currentExecutable = realpathSync(process.execPath);
    const resolverNodeBefore = runtimeResolver
      ? verifiedExecutableObservation(injected.observeExecutable, currentExecutable)
      : null;
    const started = injected.now();
    if (!Number.isSafeInteger(started)) fail();
    const spawnOptions = {
      cwd,
      env: cloneJson(childEnvironment),
      encoding: null,
      maxBuffer: category.output_limit_bytes,
    };
    let resolverArgv = null;
    let resolvedExecutable = request.captured_executable;
    let resolverNodeAfter = null;
    if (runtimeResolver) {
      resolverArgv = runtimeResolverArgv(
        launcherBefore.realpath_target,
        category.requested_runtime,
      );
      const resolverResult = readSpawnResult(injected.spawnSync(
        currentExecutable,
        resolverArgv,
        spawnOptions,
      ));
      resolvedExecutable = verifiedResolvedRuntime(resolverResult, request);
      resolverNodeAfter = verifiedExecutableObservation(
        injected.observeExecutable,
        currentExecutable,
      );
      exactJson(resolverNodeAfter, resolverNodeBefore);
      exactJson(
        verifiedLauncherObservation(injected.observeLauncher, childEnvironment),
        launcherBefore,
      );
    }
    const targetBeforeVersion = verifiedExecutableObservation(
      injected.observeExecutable,
      resolvedExecutable,
    );
    const versionProbe = readSpawnResult(injected.spawnSync(
      targetBeforeVersion.canonical_path,
      ['--version'],
      spawnOptions,
    ));
    const versionMatch = /^v([0-9]+\.[0-9]+\.[0-9]+)\n$/.exec(
      versionProbe.stdout.toString('utf8'),
    );
    if (
      versionProbe.status !== 0
      || versionProbe.signal !== null
      || versionProbe.stderr.length !== 0
      || versionProbe.stdout.length >= category.output_limit_bytes
      || !versionMatch
      || versionMatch[1] !== request.requested_runtime
    ) fail();
    const targetBeforePayload = verifiedExecutableObservation(
      injected.observeExecutable,
      resolvedExecutable,
    );
    exactJson(targetBeforePayload, targetBeforeVersion);
    const spawned = readSpawnResult(injected.spawnSync(
      targetBeforePayload.canonical_path,
      [...category.argv],
      spawnOptions,
    ));
    const targetAfterPayload = verifiedExecutableObservation(
      injected.observeExecutable,
      resolvedExecutable,
    );
    exactJson(targetAfterPayload, targetBeforePayload);
    const launcherAfter = launcherRequired
      ? verifiedLauncherObservation(injected.observeLauncher, childEnvironment)
      : null;
    if (launcherBefore !== null) exactJson(launcherAfter, launcherBefore);
    const postTree = verifiedTreeAuthority(
      injected.observeTree(request, category),
      request,
      category,
    );
    exactJson(postTree, preTree);
    const ended = injected.now();
    if (!Number.isSafeInteger(ended) || ended <= started) fail();
    if (
      spawned.stdout.length >= category.output_limit_bytes
      || spawned.stderr.length >= category.output_limit_bytes
      || spawned.status !== category.expected_status
      || spawned.signal !== category.expected_signal
    ) fail();
    const parsedEvidence = categoryEvidence(
      category,
      spawned.stdout,
      spawned.stderr,
      request,
      postTree,
    );
    const candidate = {
      raw_stdout_base64: spawned.stdout.toString('base64'),
      raw_stderr_base64: spawned.stderr.toString('base64'),
      receipt: {
        protocol: PROTOCOL,
        scope: SCOPE,
        category: category.category,
        argv: [...category.argv],
        captured_executable: request.captured_executable,
        requested_runtime: request.requested_runtime,
        reported_runtime: versionMatch[1],
        canonical_cwd: cwd,
        tree_identity: postTree.tree_identity,
        tree_authority: {
          pre_tree: cloneJson(preTree),
          post_tree: cloneJson(postTree),
          agreement: true,
        },
        environment: environmentReceipt(childEnvironment),
        executable_authority: {
          mode: runtimeResolver ? 'npx_resolved_runtime' : 'current_process',
          resolver_argv: resolverArgv,
          resolved_path: resolvedExecutable,
          resolver_node: runtimeResolver
            ? {
                before: cloneJson(resolverNodeBefore),
                after: cloneJson(resolverNodeAfter),
              }
            : null,
          before_version: cloneJson(targetBeforeVersion),
          before_payload: cloneJson(targetBeforePayload),
          after_payload: cloneJson(targetAfterPayload),
        },
        launcher_authority: launcherBefore === null
          ? null
          : {
              command: 'npx',
              package: runtimeResolver ? `node@${category.requested_runtime}` : null,
              before: cloneJson(launcherBefore),
              after: cloneJson(launcherAfter),
            },
        started_at: new Date(started).toISOString(),
        ended_at: new Date(ended).toISOString(),
        duration_ms: ended - started,
        status: spawned.status,
        signal: spawned.signal,
        output_limit_bytes: category.output_limit_bytes,
        stdout: streamReceipt(spawned.stdout),
        stderr: streamReceipt(spawned.stderr),
        tap: parsedEvidence.tap,
        category_evidence: parsedEvidence.categoryEvidence,
      },
    };
    return verifyV47EvidenceResultForContract(candidate, request, injections);
  } catch {
    fail();
  }
}

function verifyPipelineRequest(candidate) {
  structuralJson(candidate);
  exactKeys(candidate, [
    'package_root',
    'source_tree_seal_path',
    'artifact_seal_path',
    'request_manifest_path',
    'refresher_path',
    'expected_current_runtime',
    'expected_output_path',
    'category_requests',
  ]);
  const root = realpathSync(candidate.package_root);
  if (
    candidate.package_root !== root
    || candidate.source_tree_seal_path !== SOURCE_TREE_SEAL_PATH
    || candidate.artifact_seal_path !== ARTIFACT_SEAL_PATH
    || candidate.request_manifest_path !== REQUEST_MANIFEST_PATH
    || candidate.refresher_path !== REFRESHER_PATH
    || candidate.expected_output_path !== AGGREGATE_OUTPUT_PATH
    || typeof candidate.expected_current_runtime !== 'string'
    || !/^[0-9]+\.[0-9]+\.[0-9]+$/.test(candidate.expected_current_runtime)
    || !Array.isArray(candidate.category_requests)
    || candidate.category_requests.length !== V47_EVIDENCE_CATEGORIES.length
  ) fail();
  const rootStats = lstatSync(root, { bigint: true });
  if (!rootStats.isDirectory() || rootStats.isSymbolicLink()) fail();
  const sourceSeal = verifySealFile(root, candidate.source_tree_seal_path);
  const pipelineRequestOpened = readStableRootFile(root, V47_PIPELINE_REQUEST_PATH);
  const pipelineRequestParsed = parseJsonBytes(pipelineRequestOpened.bytes);
  if (
    `${JSON.stringify(pipelineRequestParsed.value, null, 2)}\n`
      !== pipelineRequestParsed.source
  ) fail();
  exactJson(pipelineRequestParsed.value, candidate);
  let callerTmpdirAuthorityClaim = null;
  for (let index = 0; index < candidate.category_requests.length; index += 1) {
    const request = candidate.category_requests[index];
    const category = verifyRequest(request);
    if (
      category.category !== V47_EVIDENCE_CATEGORIES[index].category
      || request.current_cwd !== root
      || request.tree_identity !== sourceSeal.seal_sha256
      || request.requested_runtime
        !== (category.requested_runtime ?? candidate.expected_current_runtime)
    ) fail();
    if (categoryUsesTmpdir(category)) {
      if (callerTmpdirAuthorityClaim === null) {
        callerTmpdirAuthorityClaim = cloneJson(request.caller_tmpdir_authority);
      } else exactJson(request.caller_tmpdir_authority, callerTmpdirAuthorityClaim);
    }
  }
  if (callerTmpdirAuthorityClaim === null) fail();
  return { root, sourceSeal, pipelineRequestOpened };
}

function verifyV47PreparedCallerTmpdirAuthority(request, canonicalRoot) {
  const callerTmpdir = path.join(canonicalRoot, CALLER_TMPDIR_PATH);
  const tmpdirRequests = request.category_requests.filter((_, index) => (
    categoryUsesTmpdir(V47_EVIDENCE_CATEGORIES[index])
  ));
  if (
    tmpdirRequests.length !== 2
    || tmpdirRequests.some((entry) => entry.env.TMPDIR !== callerTmpdir)
  ) fail();
  const expectedAuthority = verifiedCallerTmpdirAuthorityClaim(
    tmpdirRequests[0].caller_tmpdir_authority,
    callerTmpdir,
  );
  exactJson(tmpdirRequests[1].caller_tmpdir_authority, expectedAuthority);
  return verifyCallerTmpdirAuthority(
    canonicalRoot,
    callerTmpdir,
    expectedAuthority,
  );
}

function aggregateRequestManifest(request) {
  const artifactEntry = V47_EVIDENCE_PATHS.at(-1);
  return {
    package_root: request.package_root,
    pipeline_request_path: V47_PIPELINE_REQUEST_PATH,
    source_tree_seal_path: request.source_tree_seal_path,
    artifact_seal_path: request.artifact_seal_path,
    refresher_path: request.refresher_path,
    artifact_seal_exclusions: {
      artifact_seal_path: request.artifact_seal_path,
      aggregate_output_path: request.expected_output_path,
      chronological_category: artifactEntry.category,
      chronological_paths: [
        artifactEntry.stdout_path,
        artifactEntry.stderr_path,
        artifactEntry.receipt_path,
      ],
    },
    expected_current_runtime: request.expected_current_runtime,
    expected_output_path: request.expected_output_path,
    entries: cloneJson(V47_EVIDENCE_PATHS),
  };
}

function pathIdentity(absolute) {
  const stats = lstatSync(absolute, { bigint: true });
  if (!stats.isFile() || stats.isSymbolicLink()) fail();
  return { dev: stats.dev, ino: stats.ino };
}

function removeMatchingIdentity(absolute, identity) {
  const quarantine = path.join(
    path.dirname(absolute),
    `.${path.basename(absolute)}.v47-quarantine-${process.pid}-${randomBytes(16).toString('hex')}`,
  );
  try {
    renameSync(absolute, quarantine);
  } catch (error) {
    if (error?.code === 'ENOENT') return null;
    fail();
  }
  const quarantined = lstatSync(quarantine, { bigint: true });
  if (
    !quarantined.isSymbolicLink()
    && quarantined.isFile()
    && quarantined.dev === identity.dev
    && quarantined.ino === identity.ino
  ) {
    unlinkSync(quarantine);
    return null;
  }
  try {
    linkSync(quarantine, absolute);
  } catch (error) {
    if (error?.code !== 'EEXIST') return quarantine;
  }
  return quarantine;
}

function atomicWritePipelineFile(root, relative, bytes, owned, afterPipelineLink) {
  relativeSealedPath(relative);
  const absolute = path.join(root, relative);
  const parent = path.dirname(absolute);
  mkdirSync(parent, { recursive: true, mode: 0o700 });
  if (
    realpathSync(parent) !== parent
    || (parent !== root && !physicallyWithinRoot(root, parent))
  ) fail();
  try {
    lstatSync(absolute);
    fail();
  } catch (error) {
    if (error?.message === ERROR) throw error;
    if (error?.code !== 'ENOENT') fail();
  }
  const temp = path.join(
    parent,
    `.${path.basename(relative)}.tmp-${process.pid}-${randomBytes(16).toString('hex')}`,
  );
  const parentAuthority = openStableRootParent(root, relative);
  let descriptor;
  let tempIdentity;
  const recoveryPaths = [];
  try {
    revalidateRootParent(parentAuthority);
    descriptor = openSync(
      temp,
      fsConstants.O_WRONLY
        | fsConstants.O_CREAT
        | fsConstants.O_EXCL
        | fsConstants.O_NOFOLLOW,
      0o600,
    );
    revalidateRootParent(parentAuthority);
    tempIdentity = pathIdentity(temp);
    fchmodSync(descriptor, 0o600);
    let offset = 0;
    while (offset < bytes.length) {
      const written = writeSync(descriptor, bytes, offset, bytes.length - offset);
      if (!Number.isSafeInteger(written) || written <= 0) fail();
      offset += written;
    }
    fsyncSync(descriptor);
    const completed = fstatSync(descriptor, { bigint: true });
    if (
      completed.dev !== tempIdentity.dev
      || completed.ino !== tempIdentity.ino
      || completed.size !== BigInt(bytes.length)
      || Number(completed.mode & 0o777n) !== 0o600
    ) fail();
    closeSync(descriptor);
    descriptor = undefined;
    revalidateRootParent(parentAuthority);
    linkSync(temp, absolute);
    owned.push({ absolute, identity: tempIdentity });
    if (afterPipelineLink !== undefined) afterPipelineLink(relative, absolute);
    revalidateRootParent(parentAuthority);
    const outputIdentity = pathIdentity(absolute);
    if (
      outputIdentity.dev !== tempIdentity.dev
      || outputIdentity.ino !== tempIdentity.ino
    ) fail();
    const tempRecovery = removeMatchingIdentity(temp, tempIdentity);
    if (tempRecovery !== null) recoveryPaths.push(tempRecovery);
    tempIdentity = undefined;
    const directoryDescriptor = openSync(
      parent,
      fsConstants.O_RDONLY | (fsConstants.O_DIRECTORY ?? 0),
    );
    try {
      fsyncSync(directoryDescriptor);
    } finally {
      closeSync(directoryDescriptor);
    }
    const stableOutput = readStableRootFile(root, relative);
    if (!stableOutput.bytes.equals(bytes)) fail();
    return {
      path: relative,
      absolute,
      dev: stableOutput.dev,
      ino: stableOutput.ino,
      sha256: sha256(stableOutput.bytes),
      byte_length: stableOutput.bytes.length,
      mtime_ms: Number(stableOutput.mtime_ns) / 1_000_000,
      bytes: Buffer.from(stableOutput.bytes),
    };
  } finally {
    let cleanupFailed = false;
    if (descriptor !== undefined) {
      try {
        closeSync(descriptor);
      } catch {
        cleanupFailed = true;
      }
    }
    if (tempIdentity !== undefined) {
      try {
        const tempRecovery = removeMatchingIdentity(temp, tempIdentity);
        if (tempRecovery !== null) recoveryPaths.push(tempRecovery);
      } catch (error) {
        if (Array.isArray(error?.recovery_paths)) {
          recoveryPaths.push(...error.recovery_paths);
        } else {
          cleanupFailed = true;
        }
      }
    }
    try {
      closeRootParent(parentAuthority);
    } catch {
      cleanupFailed = true;
    }
    if (recoveryPaths.length > 0) fail(recoveryPaths);
    if (cleanupFailed) fail();
  }
}

function exactPipelineClosure(request, sourceSeal) {
  return [...new Set([
    request.request_manifest_path,
    V47_PIPELINE_REQUEST_PATH,
    request.source_tree_seal_path,
    ...sourceSeal.records.map(({ path: value }) => value),
    ...V47_EVIDENCE_PATHS.slice(0, -1).flatMap((entry) => [
      entry.stdout_path,
      entry.stderr_path,
      entry.receipt_path,
    ]),
  ])].sort();
}

function exactArtifactOriginObservation(root, relative, opened, observation) {
  if (
    observation === null
    || typeof observation !== 'object'
    || observation.path !== relative
    || observation.absolute !== path.join(root, relative)
    || typeof observation.dev !== 'bigint'
    || typeof observation.ino !== 'bigint'
    || observation.dev !== opened.dev
    || observation.ino !== opened.ino
    || observation.sha256 !== sha256(opened.bytes)
    || observation.byte_length !== opened.bytes.length
    || !Buffer.isBuffer(observation.bytes)
    || !observation.bytes.equals(opened.bytes)
  ) fail();
}

export function buildV47ArtifactSealForContract(request, expectedOrigins) {
  try {
    const verified = verifyPipelineRequest(request);
    if (!Array.isArray(expectedOrigins)) fail();
    const expectedOwnedPaths = [
      request.request_manifest_path,
      ...V47_EVIDENCE_PATHS.slice(0, -1).flatMap((entry) => [
        entry.stdout_path,
        entry.stderr_path,
        entry.receipt_path,
      ]),
    ];
    if (expectedOrigins.length !== expectedOwnedPaths.length) fail();
    const origins = new Map();
    for (let index = 0; index < expectedOrigins.length; index += 1) {
      const observation = expectedOrigins[index];
      if (
        observation === null
        || typeof observation !== 'object'
        || observation.path !== expectedOwnedPaths[index]
        || origins.has(observation.path)
      ) fail();
      origins.set(observation.path, observation);
    }
    const manifestOpened = readStableRootFile(verified.root, request.request_manifest_path);
    const parsedManifest = parseJsonBytes(manifestOpened.bytes);
    if (`${JSON.stringify(parsedManifest.value, null, 2)}\n` !== parsedManifest.source) fail();
    exactJson(parsedManifest.value, aggregateRequestManifest(request));
    const records = exactPipelineClosure(request, verified.sourceSeal).map((relative) => {
      const opened = readStableRootFile(verified.root, relative);
      if (origins.has(relative)) {
        exactArtifactOriginObservation(verified.root, relative, opened, origins.get(relative));
      }
      return {
        path: relative,
        sha256: sha256(opened.bytes),
        byte_length: opened.bytes.length,
      };
    });
    for (const [relative, observation] of origins) {
      exactArtifactOriginObservation(
        verified.root,
        relative,
        readStableRootFile(verified.root, relative),
        observation,
      );
    }
    const seal = { files: records };
    const canonicalJson = `${JSON.stringify(seal, null, 2)}\n`;
    return deepFreeze({
      path: request.artifact_seal_path,
      canonical_json: canonicalJson,
      sha256: sha256(Buffer.from(canonicalJson)),
      byte_length: Buffer.byteLength(canonicalJson),
      record_count: records.length,
      records,
    });
  } catch {
    fail();
  }
}

function readPipelineInjections(injections) {
  if (injections === undefined) {
    return {
      collectCategory: async (category, _context, request) => (
        runV47EvidenceCommandForContract(request)
      ),
      afterPipelineLink: undefined,
    };
  }
  ordinaryContainer(injections);
  const hasAfterLink = Object.hasOwn(injections, 'afterPipelineLink');
  exactKeys(
    injections,
    hasAfterLink ? ['collectCategory', 'afterPipelineLink'] : ['collectCategory'],
  );
  const descriptor = Reflect.getOwnPropertyDescriptor(injections, 'collectCategory');
  if (!descriptor || !Object.hasOwn(descriptor, 'value') || typeof descriptor.value !== 'function') {
    fail();
  }
  let afterPipelineLink;
  if (hasAfterLink) {
    const afterDescriptor = Reflect.getOwnPropertyDescriptor(injections, 'afterPipelineLink');
    if (
      !afterDescriptor
      || !Object.hasOwn(afterDescriptor, 'value')
      || typeof afterDescriptor.value !== 'function'
    ) fail();
    afterPipelineLink = afterDescriptor.value;
  }
  return { collectCategory: descriptor.value, afterPipelineLink };
}

function verifiedPipelineCapture(value, category, afterTime) {
  structuralJson(value);
  exactKeys(value, ['raw_stdout_base64', 'raw_stderr_base64', 'receipt']);
  ordinaryContainer(value.receipt);
  const stdout = decodeBase64(value.raw_stdout_base64);
  const stderr = decodeBase64(value.raw_stderr_base64);
  const start = Date.parse(value.receipt.started_at);
  const end = Date.parse(value.receipt.ended_at);
  if (
    value.receipt.category !== category.category
    || !Number.isFinite(start)
    || !Number.isFinite(end)
    || new Date(start).toISOString() !== value.receipt.started_at
    || new Date(end).toISOString() !== value.receipt.ended_at
    || start <= afterTime
    || end <= start
  ) fail();
  return { stdout, stderr, start, end };
}

function verifyPipelineEvidenceFiles(root, candidate, pipelineRequest) {
  const observations = [];
  for (let index = 0; index < V47_EVIDENCE_PATHS.length; index += 1) {
    const paths = V47_EVIDENCE_PATHS[index];
    const entry = candidate.entries[index];
    const stdoutOpened = readStableRootFile(root, paths.stdout_path);
    const stderrOpened = readStableRootFile(root, paths.stderr_path);
    const receiptOpened = readStableRootFile(root, paths.receipt_path);
    const parsedReceipt = parseJsonBytes(receiptOpened.bytes);
    if (`${JSON.stringify(parsedReceipt.value, null, 2)}\n` !== parsedReceipt.source) fail();
    const receipt = parsedReceipt.value;
    ordinaryContainer(receipt);
    if (
      receipt.category !== paths.category
      || receipt.started_at !== entry.started_at
      || receipt.ended_at !== entry.ended_at
    ) fail();
    for (const [key, bytes] of [
      ['stdout', stdoutOpened.bytes],
      ['stderr', stderrOpened.bytes],
    ]) {
      ordinaryContainer(receipt[key]);
      exactKeys(receipt[key], ['sha256', 'byte_length', 'truncated']);
      exactJson(receipt[key], {
        sha256: sha256(bytes),
        byte_length: bytes.length,
        truncated: false,
      });
    }
    if (index === V47_EVIDENCE_PATHS.length - 1) {
      verifyV47EvidenceResultForContract(
        {
          raw_stdout_base64: stdoutOpened.bytes.toString('base64'),
          raw_stderr_base64: stderrOpened.bytes.toString('base64'),
          receipt: cloneJson(receipt),
        },
        pipelineRequest.category_requests[index],
      );
    }
    observations.push({
      paths,
      stdout: Buffer.from(stdoutOpened.bytes),
      stderr: Buffer.from(stderrOpened.bytes),
      receipt: Buffer.from(receiptOpened.bytes),
    });
  }
  for (const observation of observations) {
    if (
      !readStableRootFile(root, observation.paths.stdout_path).bytes.equals(observation.stdout)
      || !readStableRootFile(root, observation.paths.stderr_path).bytes.equals(observation.stderr)
      || !readStableRootFile(root, observation.paths.receipt_path).bytes.equals(observation.receipt)
    ) fail();
  }
}

async function waitForObservedClockAfter(value) {
  while (Date.now() <= value) {
    await new Promise((resolve) => setTimeout(resolve, 1));
  }
}

export async function runV47EvidencePipelineForContract(request, injections) {
  const owned = [];
  try {
    const verified = verifyPipelineRequest(request);
    if (injections === undefined) {
      verifyV47PreparedCallerTmpdirAuthority(request, verified.root);
    }
    const pipelineInjections = readPipelineInjections(injections);
    const collect = pipelineInjections.collectCategory;
    const manifest = aggregateRequestManifest(request);
    const manifestBytes = Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`);
    const manifestIdentity = atomicWritePipelineFile(
      verified.root,
      request.request_manifest_path,
      manifestBytes,
      owned,
      pipelineInjections.afterPipelineLink,
    );
    const artifactOrigins = [manifestIdentity];
    const entries = [];
    let afterTime = verified.sourceSeal.record_observations.reduce(
      (maximum, observation) => Math.max(maximum, Number(observation.mtime_ns) / 1_000_000),
      Math.max(
        Number(readStableRootFile(verified.root, request.source_tree_seal_path).mtime_ns)
          / 1_000_000,
        Number(verified.pipelineRequestOpened.mtime_ns) / 1_000_000,
      ),
    );
    for (let index = 0; index < V47_EVIDENCE_CATEGORIES.length - 1; index += 1) {
      const category = V47_EVIDENCE_CATEGORIES[index];
      await waitForObservedClockAfter(afterTime);
      const result = await collect(
        category,
        { after_mtime_ms: afterTime, artifact_seal: null },
        request.category_requests[index],
      );
      const capture = verifiedPipelineCapture(result, category, afterTime);
      const paths = V47_EVIDENCE_PATHS[index];
      artifactOrigins.push(atomicWritePipelineFile(
        verified.root,
        paths.stdout_path,
        capture.stdout,
        owned,
        pipelineInjections.afterPipelineLink,
      ));
      artifactOrigins.push(atomicWritePipelineFile(
        verified.root,
        paths.stderr_path,
        capture.stderr,
        owned,
        pipelineInjections.afterPipelineLink,
      ));
      artifactOrigins.push(atomicWritePipelineFile(
        verified.root,
        paths.receipt_path,
        Buffer.from(`${JSON.stringify(result.receipt, null, 2)}\n`),
        owned,
        pipelineInjections.afterPipelineLink,
      ));
      entries.push({
        ...cloneJson(paths),
        started_at: result.receipt.started_at,
        ended_at: result.receipt.ended_at,
      });
      afterTime = capture.end;
    }
    await waitForObservedClockAfter(afterTime);
    const built = buildV47ArtifactSealForContract(request, artifactOrigins);
    const artifactIdentity = atomicWritePipelineFile(
      verified.root,
      request.artifact_seal_path,
      Buffer.from(built.canonical_json),
      owned,
      pipelineInjections.afterPipelineLink,
    );
    if (!(artifactIdentity.mtime_ms > afterTime)) fail();
    await waitForObservedClockAfter(artifactIdentity.mtime_ms);
    const lastIndex = V47_EVIDENCE_CATEGORIES.length - 1;
    const artifactCategory = V47_EVIDENCE_CATEGORIES[lastIndex];
    const artifactResult = await collect(
      artifactCategory,
      {
        after_mtime_ms: artifactIdentity.mtime_ms,
        artifact_seal: {
          path: built.path,
          sha256: built.sha256,
          byte_length: built.byte_length,
          record_count: built.record_count,
          records: cloneJson(built.records),
        },
      },
      request.category_requests[lastIndex],
    );
    const artifactCapture = verifiedPipelineCapture(
      artifactResult,
      artifactCategory,
      artifactIdentity.mtime_ms,
    );
    const artifactPaths = V47_EVIDENCE_PATHS[lastIndex];
    atomicWritePipelineFile(
      verified.root,
      artifactPaths.stdout_path,
      artifactCapture.stdout,
      owned,
      pipelineInjections.afterPipelineLink,
    );
    atomicWritePipelineFile(
      verified.root,
      artifactPaths.stderr_path,
      artifactCapture.stderr,
      owned,
      pipelineInjections.afterPipelineLink,
    );
    atomicWritePipelineFile(
      verified.root,
      artifactPaths.receipt_path,
      Buffer.from(`${JSON.stringify(artifactResult.receipt, null, 2)}\n`),
      owned,
      pipelineInjections.afterPipelineLink,
    );
    entries.push({
      ...cloneJson(artifactPaths),
      started_at: artifactResult.receipt.started_at,
      ended_at: artifactResult.receipt.ended_at,
    });
    const pipeline = {
      protocol: PIPELINE_PROTOCOL,
      package_root: verified.root,
      category_order: V47_EVIDENCE_CATEGORIES.map(({ category }) => category),
      entries,
      request_manifest: {
        path: request.request_manifest_path,
        sha256: manifestIdentity.sha256,
        byte_length: manifestIdentity.byte_length,
      },
      artifact_seal: {
        path: request.artifact_seal_path,
        sha256: built.sha256,
        byte_length: built.byte_length,
        record_count: built.record_count,
        records: cloneJson(built.records),
        mtime_ms: artifactIdentity.mtime_ms,
      },
      exclusions: cloneJson(manifest.artifact_seal_exclusions),
    };
    return verifyV47EvidencePipelineForContract(pipeline);
  } catch (error) {
    const recoveryPaths = Array.isArray(error?.recovery_paths)
      ? [...error.recovery_paths]
      : [];
    for (const entry of [...owned].reverse()) {
      try {
        const recoveryPath = removeMatchingIdentity(entry.absolute, entry.identity);
        if (recoveryPath !== null) recoveryPaths.push(recoveryPath);
      } catch (cleanupError) {
        if (Array.isArray(cleanupError?.recovery_paths)) {
          recoveryPaths.push(...cleanupError.recovery_paths);
        }
      }
    }
    fail(recoveryPaths);
  }
}

export function verifyV47EvidencePipelineForContract(candidate) {
  try {
    structuralJson(candidate);
    exactKeys(candidate, [
      'protocol',
      'package_root',
      'category_order',
      'entries',
      'request_manifest',
      'artifact_seal',
      'exclusions',
    ]);
    if (
      candidate.protocol !== PIPELINE_PROTOCOL
      || candidate.package_root !== realpathSync(candidate.package_root)
    ) fail();
    exactJson(
      candidate.category_order,
      V47_EVIDENCE_CATEGORIES.map(({ category }) => category),
    );
    if (!Array.isArray(candidate.entries) || candidate.entries.length !== V47_EVIDENCE_PATHS.length) {
      fail();
    }
    let previousEnd = 0;
    for (let index = 0; index < candidate.entries.length; index += 1) {
      const entry = candidate.entries[index];
      ordinaryContainer(entry);
      exactKeys(entry, [
        'category',
        'stdout_path',
        'stderr_path',
        'receipt_path',
        'started_at',
        'ended_at',
      ]);
      exactJson(
        {
          category: entry.category,
          stdout_path: entry.stdout_path,
          stderr_path: entry.stderr_path,
          receipt_path: entry.receipt_path,
        },
        V47_EVIDENCE_PATHS[index],
      );
      const start = Date.parse(entry.started_at);
      const end = Date.parse(entry.ended_at);
      if (
        !Number.isFinite(start)
        || !Number.isFinite(end)
        || new Date(start).toISOString() !== entry.started_at
        || new Date(end).toISOString() !== entry.ended_at
        || start <= previousEnd
        || end <= start
      ) fail();
      previousEnd = end;
    }
    const artifactOpened = readStableRootFile(candidate.package_root, ARTIFACT_SEAL_PATH);
    const artifact = verifySealFile(candidate.package_root, ARTIFACT_SEAL_PATH);
    exactKeys(candidate.request_manifest, ['path', 'sha256', 'byte_length']);
    const manifest = readStableRootFile(candidate.package_root, candidate.request_manifest.path);
    const manifestParsed = parseJsonBytes(manifest.bytes);
    if (`${JSON.stringify(manifestParsed.value, null, 2)}\n` !== manifestParsed.source) fail();
    const pipelineRequest = readStableRootFile(
      candidate.package_root,
      V47_PIPELINE_REQUEST_PATH,
    );
    const pipelineRequestParsed = parseJsonBytes(pipelineRequest.bytes);
    if (
      `${JSON.stringify(pipelineRequestParsed.value, null, 2)}\n`
        !== pipelineRequestParsed.source
    ) fail();
    const verifiedRequest = verifyPipelineRequest(pipelineRequestParsed.value);
    exactJson(manifestParsed.value, aggregateRequestManifest(pipelineRequestParsed.value));
    verifyPipelineEvidenceFiles(
      candidate.package_root,
      candidate,
      pipelineRequestParsed.value,
    );
    exactJson(candidate.request_manifest, {
      path: REQUEST_MANIFEST_PATH,
      sha256: sha256(manifest.bytes),
      byte_length: manifest.bytes.length,
    });
    const expectedClosure = [...new Set([
      REQUEST_MANIFEST_PATH,
      V47_PIPELINE_REQUEST_PATH,
      SOURCE_TREE_SEAL_PATH,
      ...verifiedRequest.sourceSeal.records.map(({ path: value }) => value),
      ...V47_EVIDENCE_PATHS.slice(0, -1).flatMap((entry) => [
        entry.stdout_path,
        entry.stderr_path,
        entry.receipt_path,
      ]),
    ])].sort();
    exactJson(artifact.records.map(({ path: value }) => value), expectedClosure);
    exactKeys(candidate.artifact_seal, [
      'path',
      'sha256',
      'byte_length',
      'record_count',
      'records',
      'mtime_ms',
    ]);
    exactJson(candidate.artifact_seal, {
      path: ARTIFACT_SEAL_PATH,
      sha256: artifact.seal_sha256,
      byte_length: artifact.seal_byte_length,
      record_count: artifact.record_count,
      records: artifact.records,
      mtime_ms: candidate.artifact_seal.mtime_ms,
    });
    if (
      !Number.isFinite(candidate.artifact_seal.mtime_ms)
      || candidate.artifact_seal.mtime_ms
        !== Number(artifactOpened.mtime_ns) / 1_000_000
      || !(candidate.artifact_seal.mtime_ms > Date.parse(candidate.entries.at(-2).ended_at))
      || !(Date.parse(candidate.entries.at(-1).started_at) > candidate.artifact_seal.mtime_ms)
    ) fail();
    const artifactEntry = V47_EVIDENCE_PATHS.at(-1);
    exactJson(candidate.exclusions, {
      artifact_seal_path: ARTIFACT_SEAL_PATH,
      aggregate_output_path: AGGREGATE_OUTPUT_PATH,
      chronological_category: artifactEntry.category,
      chronological_paths: [
        artifactEntry.stdout_path,
        artifactEntry.stderr_path,
        artifactEntry.receipt_path,
      ],
    });
    return deepFreeze(cloneJson(candidate));
  } catch {
    fail();
  }
}

function readCanonicalPipelineManifest(absolute) {
  const opened = readStableCanonicalFile(absolute);
  const parsed = parseJsonBytes(opened.bytes);
  if (`${JSON.stringify(parsed.value, null, 2)}\n` !== parsed.source) fail();
  const verified = verifyPipelineRequest(parsed.value);
  if (absolute !== path.join(verified.root, V47_PIPELINE_REQUEST_PATH)) fail();
  return cloneJson(parsed.value);
}

export async function runV47EvidencePipelineCliForContract(argv) {
  try {
    structuralJson(argv);
    if (
      argv.length !== 2
      || argv[0] !== '--pipeline-request'
      || typeof argv[1] !== 'string'
    ) fail();
    const request = readCanonicalPipelineManifest(argv[1]);
    return await runV47EvidencePipelineForContract(request);
  } catch {
    fail();
  }
}

function probeRecord(kind, evidence) {
  return {
    kind,
    verified: true,
    evidence,
  };
}

function sealProbe(kind, relativeSealPath) {
  const verified = kind === 'source_tree_seal' && relativeSealPath === SOURCE_TREE_SEAL_PATH
    ? verifySourceTreeSealOnDisk(process.cwd())
    : verifySealFile(process.cwd(), relativeSealPath);
  return probeRecord(kind, {
    seal_path: verified.seal_path ?? verified.path,
    seal_sha256: verified.seal_sha256 ?? verified.sha256,
    seal_byte_length: verified.seal_byte_length ?? verified.byte_length,
    record_count: verified.record_count,
  });
}

function tmpdirProbe() {
  const declared = process.env.TMPDIR ?? null;
  if (declared === null) {
    return probeRecord('caller_tmpdir', {
      declared: null,
      canonical_path: null,
      actual_mode: null,
    });
  }
  const canonical = realpathSync(declared);
  const stats = statSync(canonical);
  if (!stats.isDirectory()) fail();
  return probeRecord('caller_tmpdir', {
    declared,
    canonical_path: canonical,
    actual_mode: `0${(stats.mode & 0o777).toString(8).padStart(3, '0')}`,
  });
}

function residueProbe(rootArgument) {
  const root = realpathSync(rootArgument ?? os.tmpdir());
  const residue = readdirSync(root).filter((name) => (
    name.startsWith('ai-sdlc-v46-authority-')
    || name.startsWith('ai-sdlc-v46-invocation-')
    || name.startsWith('ai-sdlc-v47-invocation-')
    || name.startsWith('ai-sdlc-v47-replay-')
  )).sort();
  if (residue.length !== 0) fail();
  return probeRecord('residue', {
    canonical_root: root,
    matching_paths: residue,
  });
}

function readDispatcherCallbacks(injections) {
  if (injections === undefined) {
    return { preparePipeline: prepareV47EvidencePipelineForContract };
  }
  ordinaryContainer(injections);
  exactKeys(injections, ['preparePipeline']);
  const descriptor = Reflect.getOwnPropertyDescriptor(injections, 'preparePipeline');
  if (
    !descriptor
    || !Object.hasOwn(descriptor, 'value')
    || typeof descriptor.value !== 'function'
  ) fail();
  return { preparePipeline: descriptor.value };
}

export function dispatchV47CollectorCliForContract(argv, injections) {
  if (arguments.length > 1 && injections === undefined) fail();
  structuralJson(argv);
  const [flag, ...rest] = argv;
  if (injections !== undefined && flag !== '--prepare-pipeline') fail();
  if (flag === '--build-source-tree-seal' && rest.length === 1) {
    const root = canonicalPackageRoot(rest[0]);
    if (root !== rest[0] || realpathSync(process.cwd()) !== root) fail();
    return writeV47SourceTreeSealForContract(root);
  }
  if (flag === '--prepare-pipeline' && rest.length === 1) {
    const root = canonicalPackageRoot(rest[0]);
    if (root !== rest[0] || realpathSync(process.cwd()) !== root) fail();
    const callbacks = readDispatcherCallbacks(injections);
    return callbacks.preparePipeline(root);
  }
  if (flag === '--verify-predecessor-seal' && rest.length === 1) {
    return sealProbe('predecessor_seal', rest[0]);
  }
  if (flag === '--verify-source-tree-seal' && rest.length === 1) {
    return sealProbe('source_tree_seal', rest[0]);
  }
  if (flag === '--verify-artifact-seal' && rest.length === 1) {
    return sealProbe('artifact_seal', rest[0]);
  }
  if (flag === '--verify-caller-tmpdir' && rest.length === 0) {
    return tmpdirProbe();
  }
  if (flag === '--verify-residue' && rest.length <= 1) {
    return residueProbe(rest[0]);
  }
  fail();
}

if (
  process.argv[1] !== undefined
  && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  try {
    const argv = process.argv.slice(2);
    const result = argv[0] === '--pipeline-request'
      ? await runV47EvidencePipelineCliForContract(argv)
      : dispatchV47CollectorCliForContract(argv);
    process.stdout.write(`${JSON.stringify(result)}\n`);
  } catch {
    process.stderr.write(`${ERROR}\n`);
    process.exitCode = 1;
  }
}
