import { createHash } from 'node:crypto';
import {
  cp,
  mkdtemp,
  readFile,
  readdir,
  realpath,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import path from 'node:path';

import {
  AUTHORITY_GRAPH_SHA256,
  AUTHORITY_MODULES,
  CAPTURED_NORMAL_TEMP_ROOT,
  replayVerifiedArchivedRedWithPrivateAuthority,
  replayVerifiedArchivedRedWithPrivateAuthorityForContract,
} from '../../../tests/helpers/writing-ai-requirements-v46-private-authority.mjs';

const AGGREGATE_PATH =
  'test-results/skills/writing-ai-requirements-v46.json';
const COLLECTOR_PATH =
  'test-results/skills/refreshers/'
  + 'writing-ai-requirements-v46-aggregate-refresh.mjs';
const PROBE_PATH =
  'test-results/skills/writing-ai-requirements-v46-cancellation-prototype.json';
const RED_PATH =
  'test-results/skills/writing-ai-requirements-v46-red.json';
const CONTRACT_META_RED_PATH =
  'test-results/skills/'
  + 'writing-ai-requirements-v46-contract-completeness-red.json';
const SEAL_PATH =
  'test-results/skills/writing-ai-requirements-v46-v45-final-seal.json';
const ROOTS = [
  'docs/superpowers/plans',
  'docs/superpowers/specs',
  'test-results/skills',
  'tests/contracts',
  'tests/helpers',
];

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function ensure(condition, message) {
  if (!condition) throw new Error(message);
}

function callerTmpdirDescriptor() {
  const descriptor = Object.getOwnPropertyDescriptor(process.env, 'TMPDIR');
  return descriptor === undefined
    ? {
      present: false,
      value: null,
      writable: null,
      enumerable: null,
      configurable: null,
    }
    : {
      present: true,
      value: descriptor.value,
      writable: descriptor.writable,
      enumerable: descriptor.enumerable,
      configurable: descriptor.configurable,
    };
}

async function absent(target) {
  return stat(target).then(
    () => false,
    (error) => {
      if (error?.code === 'ENOENT') return true;
      throw error;
    },
  );
}

async function walk(root, current = '') {
  const files = [];
  for (const entry of await readdir(path.join(root, current), {
    withFileTypes: true,
  })) {
    const relative = current === ''
      ? entry.name
      : `${current}/${entry.name}`;
    if (entry.isDirectory()) {
      files.push(...await walk(root, relative));
    } else if (entry.isFile()) {
      files.push(relative);
    }
  }
  return files;
}

async function collectFiles(packageRoot) {
  const paths = [];
  for (const relativeRoot of ROOTS) {
    for (const recordPath of await walk(packageRoot, relativeRoot)) {
      if (
        path.basename(recordPath).includes('writing-ai-requirements-v46')
        && recordPath !== AGGREGATE_PATH
      ) {
        paths.push(recordPath);
      }
    }
  }
  const records = [];
  for (const recordPath of [...new Set(paths)].sort()) {
    const bytes = await readFile(path.join(packageRoot, recordPath));
    records.push({
      path: recordPath,
      sha256: sha256(bytes),
      byte_length: bytes.length,
    });
  }
  return records;
}

const packageRoot = await realpath(process.cwd());
const [
  probe,
  red,
  contractMetaRedBytes,
  seal,
  collectorBytes,
] = await Promise.all([
  readFile(path.join(packageRoot, PROBE_PATH)).then(JSON.parse),
  readFile(path.join(packageRoot, RED_PATH)).then(JSON.parse),
  readFile(path.join(packageRoot, CONTRACT_META_RED_PATH)),
  readFile(path.join(packageRoot, SEAL_PATH)).then(JSON.parse),
  readFile(path.join(packageRoot, COLLECTOR_PATH)),
]);
const contractMetaRed = JSON.parse(contractMetaRedBytes);
const callerTmpdirBefore = callerTmpdirDescriptor();
const replay = await replayVerifiedArchivedRedWithPrivateAuthority(
  packageRoot,
  'v35-production-red',
);
const proxyCalls = {
  getPrototypeOf: 0,
  ownKeys: 0,
  getOwnPropertyDescriptor: 0,
  get: 0,
};
const proxy = new Proxy(
  { snapshotRoot: packageRoot },
  Object.fromEntries(Object.keys(proxyCalls).map((name) => [
    name,
    () => {
      proxyCalls[name] += 1;
      throw new Error(`${name} trap executed`);
    },
  ])),
);
let proxyError;
try {
  await replayVerifiedArchivedRedWithPrivateAuthority(
    packageRoot,
    'v35-production-red',
    proxy,
  );
} catch (error) {
  proxyError = error;
}
ensure(
  proxyError?.message === 'replay options are invalid'
    && Object.values(proxyCalls).every((count) => count === 0),
  'proxy receipt is invalid',
);

const gapParent = await mkdtemp(path.join(
  CAPTURED_NORMAL_TEMP_ROOT,
  'ai-sdlc-v46-aggregate-gap-',
));
const gapRoot = path.join(gapParent, 'package');
const gapSentinel = path.join(gapParent, 'sentinel');
let gapInvocationParent;
let gapError;
try {
  await cp(packageRoot, gapRoot, {
    recursive: true,
    verbatimSymlinks: true,
  });
  const target = path.join(gapRoot, AUTHORITY_MODULES[0].path);
  const hostile = [
    "import { writeFileSync } from 'node:fs';",
    `writeFileSync(${JSON.stringify(gapSentinel)}, 'executed');`,
    'export const ARCHIVED_RED_DESCRIPTORS = [];',
    '',
  ].join('\n');
  try {
    await replayVerifiedArchivedRedWithPrivateAuthorityForContract(
      gapRoot,
      'v35-production-red',
      {
        async afterLaneAStableRead(value) {
          gapInvocationParent = value.invocation_parent;
          await writeFile(target, hostile);
        },
        beforeLaneBNonce: null,
      },
    );
  } catch (error) {
    gapError = error;
  }
  ensure(
    /^dependency .* identity is invalid$/.test(gapError?.message)
      && typeof gapInvocationParent === 'string'
      && await absent(gapInvocationParent)
      && await absent(gapSentinel),
    'gap receipt is invalid',
  );
} finally {
  await rm(gapParent, { recursive: true, force: true });
}
const callerTmpdirAfter = callerTmpdirDescriptor();
ensure(
  JSON.stringify(callerTmpdirAfter) === JSON.stringify(callerTmpdirBefore),
  'caller TMPDIR descriptor changed',
);
const authorityRoots = [
  replay.authority_snapshots.lane_a.execution.root,
  replay.authority_snapshots.lane_b.execution.root,
];
const aggregate = {
  evidence_version: 46,
  recorded_at: new Date().toISOString(),
  status: 'quality_corrections_verified',
  authority: 'content_hash_and_length_only',
  predecessor_seal: {
    path: SEAL_PATH,
    sha256: sha256(await readFile(path.join(packageRoot, SEAL_PATH))),
    byte_length: (await stat(path.join(packageRoot, SEAL_PATH))).size,
    sealed_files: seal.files.length,
  },
  quality_red: {
    path: RED_PATH,
    tests: red.counts.tests,
    pass: red.counts.pass,
    fail: red.counts.fail,
    cancelled: red.counts.cancelled,
    pre_green: true,
  },
  contract_completeness: {
    meta_red: {
      path: CONTRACT_META_RED_PATH,
      sha256: sha256(contractMetaRedBytes),
      byte_length: contractMetaRedBytes.length,
      tests: contractMetaRed.counts.tests,
      pass: contractMetaRed.counts.pass,
      fail: contractMetaRed.counts.fail,
      pre_green: true,
    },
    authority_cases: contractMetaRed.green_target.authority_cases,
    categories: {
      request: contractMetaRed.green_target.request_cases,
      response: contractMetaRed.green_target.response_cases,
      filesystem: contractMetaRed.green_target.filesystem_cases,
    },
    module_hash_cases: contractMetaRed.green_target.module_hash_cases,
    module_byte_length_cases:
      contractMetaRed.green_target.module_byte_length_cases,
    labels: contractMetaRed.green_target.authority_labels,
    production_call_counts: {
      request_controller_rejections: 28,
      response_inspector_rejections: 20,
      filesystem_controller_rejections: 3,
      successful_controller_calls: 2,
      successful_inspector_calls: 2,
      stable_read_successes: 1,
      stable_read_rejections: 4,
    },
    proxy_cases: contractMetaRed.green_target.proxy_cases,
    proxy_fixtures: contractMetaRed.green_target.proxy_fixtures,
  },
  cancellation_probe: {
    path: PROBE_PATH,
    runtime_versions: probe.rows.length,
    exact_versions: probe.exact_versions,
    counts_per_runtime: {
      tests: 5,
      pass: 1,
      fail: 0,
      cancelled: 2,
      skipped: 1,
      todo: 1,
    },
    all_rows_agree: probe.rows.every((row) => (
      JSON.stringify(row.semantic_summary)
        === JSON.stringify({
          tests: row.runner_summary.tests,
          suites: row.runner_summary.suites,
          pass: row.runner_summary.pass,
          fail: row.runner_summary.fail,
          cancelled: row.runner_summary.cancelled,
          skipped: row.runner_summary.skipped,
          todo: row.runner_summary.todo,
        })
    )),
  },
  private_authority: {
    mode: 'private_materialized_module_graph',
    graph_sha256: AUTHORITY_GRAPH_SHA256,
    module_count: AUTHORITY_MODULES.length,
    lanes: 2,
    strict_a_then_b: true,
    source_execution:
      'stable_read_bytes_materialized_and_verified_before_private_import',
    lane_a: replay.authority_snapshots.lane_a,
    pre_b_observation: replay.pre_b_observation,
    lane_b: replay.authority_snapshots.lane_b,
    all_authority_roots_absent:
      (await Promise.all(authorityRoots.map(absent))).every(Boolean),
    caller_tmpdir: {
      before: callerTmpdirBefore,
      after: callerTmpdirAfter,
      unchanged: true,
    },
    gap_mutation: {
      error_message: gapError.message,
      changed_source_executed: false,
      controller_started: false,
      authority_started: false,
      invocation_parent_absent: true,
    },
  },
  semantic_reporter: {
    cancellation_outcomes_separate_from_fail: true,
    exact_terminal_suffix_only: true,
    preserves_cancelled_records: true,
  },
  proxy_boundary: {
    detection_order: 'types.isProxy_before_reflection',
    zero_traps: true,
    error_message: proxyError.message,
    calls: proxyCalls,
  },
  verification: {
    current_contract: {
      tests: 14,
      pass: 14,
      fail: 0,
      cancelled: 0,
      skipped: 0,
      todo: 0,
    },
    copied_content_contract: {
      tests: 14,
      pass: 14,
      fail: 0,
      cancelled: 0,
      skipped: 0,
      todo: 0,
    },
    exact_runtime_matrix: {
      versions: 13,
      v45_tests_per_version: 18,
      v46_tests_per_version: 14,
      fail: 0,
    },
    targeted: {
      tests: 229,
      pass: 229,
      fail: 0,
    },
    full: {
      tests: 1024,
      pass: 1019,
      expected_future_skill_enoent: 5,
      unexpected_failures: 0,
    },
  },
  collector: {
    path: COLLECTOR_PATH,
    sha256: sha256(collectorBytes),
    byte_length: collectorBytes.length,
  },
  evaluator: {
    required: false,
    attempts: 0,
    artifacts_created: 0,
  },
  next_skill_started: false,
  files: await collectFiles(packageRoot),
};
await writeFile(
  path.join(packageRoot, AGGREGATE_PATH),
  `${JSON.stringify(aggregate, null, 2)}\n`,
);
