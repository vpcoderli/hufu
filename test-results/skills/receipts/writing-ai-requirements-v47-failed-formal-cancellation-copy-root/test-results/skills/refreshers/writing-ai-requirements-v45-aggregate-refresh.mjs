import { createHash } from 'node:crypto';
import {
  readFile,
  readdir,
  realpath,
  stat,
  writeFile,
} from 'node:fs/promises';
import path from 'node:path';

import {
  exerciseV45FixedControllerFailureForContract,
  replayVerifiedArchivedRedWithControllerIsolation,
} from '../../../tests/helpers/writing-ai-requirements-v45-controller-isolation.mjs';

const AGGREGATE_PATH =
  'test-results/skills/writing-ai-requirements-v45.json';
const COLLECTOR_PATH =
  'test-results/skills/refreshers/'
  + 'writing-ai-requirements-v45-aggregate-refresh.mjs';
const PROTOTYPE_PATH =
  'test-results/skills/writing-ai-requirements-v45-diagnostic-prototype.json';
const ROOTS = [
  'docs/superpowers/plans',
  'docs/superpowers/specs',
  'test-results/skills',
  'tests/contracts',
  'tests/helpers',
];
const FAILURE_POINTS = [
  'lane_a_tap',
  'lane_b_semantic',
  'lane_b_tap',
];

function ensure(condition, message) {
  if (!condition) throw new Error(message);
}

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function callerTmpdirDescriptor() {
  const descriptor = Object.getOwnPropertyDescriptor(process.env, 'TMPDIR');
  if (descriptor === undefined) {
    return {
      present: false,
      value: null,
      writable: null,
      enumerable: null,
      configurable: null,
    };
  }
  return {
    present: true,
    value: descriptor.value,
    writable: descriptor.writable,
    enumerable: descriptor.enumerable,
    configurable: descriptor.configurable,
  };
}

async function isAbsent(target) {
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
        path.basename(recordPath).includes('writing-ai-requirements-v45')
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

async function assertResponseRootsAbsent(response) {
  ensure(
    response.root_absent_after_return === true
      && await isAbsent(response.temporary_root),
    'controller response root is not absent',
  );
}

async function collectCleanupReceipt(packageRoot, failurePoint) {
  const before = callerTmpdirDescriptor();
  const failurePromise = exerciseV45FixedControllerFailureForContract(
    packageRoot,
    'v35-production-red',
    failurePoint,
  );
  const queuedSuccessPromise = failurePromise.then(() => (
    replayVerifiedArchivedRedWithControllerIsolation(
      packageRoot,
      'v35-production-red',
    )
  ));
  const [failure, queuedSuccess] = await Promise.all([
    failurePromise,
    queuedSuccessPromise,
  ]);
  const after = callerTmpdirDescriptor();
  ensure(
    JSON.stringify(after) === JSON.stringify(before),
    'caller TMPDIR descriptor changed',
  );
  const failedController = failurePoint === 'lane_a_tap'
    ? failure.lane_a
    : failure.lane_b;
  ensure(failedController.outcome === 'fixed_failure', 'failure was not fixed');
  await assertResponseRootsAbsent(failedController);
  await assertResponseRootsAbsent(failure.lane_a);
  if (failure.lane_b !== null) await assertResponseRootsAbsent(failure.lane_b);
  ensure(
    failure.invocation_parent.root_absent_after_return === true
      && await isAbsent(failure.invocation_parent.temporary_root),
    'failure invocation parent is not absent',
  );
  await assertResponseRootsAbsent(queuedSuccess.lane_a);
  await assertResponseRootsAbsent(queuedSuccess.lane_b);
  ensure(
    queuedSuccess.outcome === 'success'
      && queuedSuccess.invocation_parent.root_absent_after_return === true
      && await isAbsent(queuedSuccess.invocation_parent.temporary_root),
    'queued success cleanup is incomplete',
  );
  return {
    failure_point: failurePoint,
    error_marker: failedController.error_message.split(':', 1)[0],
    error_message: failedController.error_message,
    controller_response: failedController,
    invocation_parent: failure.invocation_parent,
    caller_tmpdir: {
      before,
      after,
      unchanged: true,
    },
    queued_success: {
      queued: true,
      outcome: queuedSuccess.outcome,
      runtime_version: queuedSuccess.runtime_version,
      runtime_exec_path: queuedSuccess.runtime_exec_path,
      sequence: queuedSuccess.sequence,
      lane_a: queuedSuccess.lane_a,
      lane_b: queuedSuccess.lane_b,
      invocation_parent: queuedSuccess.invocation_parent,
    },
  };
}

const packageRoot = await realpath(process.cwd());
const aggregate = JSON.parse(await readFile(
  path.join(packageRoot, AGGREGATE_PATH),
  'utf8',
));
const prototype = JSON.parse(await readFile(
  path.join(packageRoot, PROTOTYPE_PATH),
  'utf8',
));
const receipts = [];
for (const failurePoint of FAILURE_POINTS) {
  receipts.push(await collectCleanupReceipt(packageRoot, failurePoint));
}
const collectorBytes = await readFile(path.join(packageRoot, COLLECTOR_PATH));
aggregate.recorded_at = new Date().toISOString();
aggregate.diagnostic_probe.raw_trailing_event_vector =
  prototype.terminal_suffix_rule.raw_trailing_event_vector;
aggregate.controller_protocol.fixed_failure_classification =
  'exact_marker_observed_calls_sequence_tree_and_semantic_state';
aggregate.fixed_failure_cleanup = {
  collector: {
    path: COLLECTOR_PATH,
    sha256: sha256(collectorBytes),
    byte_length: collectorBytes.length,
  },
  collected_at: new Date().toISOString(),
  receipts,
};
aggregate.files = await collectFiles(packageRoot);
await writeFile(
  path.join(packageRoot, AGGREGATE_PATH),
  `${JSON.stringify(aggregate, null, 2)}\n`,
);
