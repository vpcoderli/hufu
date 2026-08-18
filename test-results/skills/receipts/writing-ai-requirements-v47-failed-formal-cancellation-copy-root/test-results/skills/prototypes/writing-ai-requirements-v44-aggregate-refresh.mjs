import { createHash } from 'node:crypto';
import {
  readFile,
  stat,
  writeFile,
} from 'node:fs/promises';
import path from 'node:path';

import {
  exerciseV44FixedLaneFailureForContract,
  replayVerifiedArchivedRedWithIsolatedSemanticProtocol,
} from '../../../tests/helpers/writing-ai-requirements-v44-isolated-semantic-protocol.mjs';

const AGGREGATE_PATH =
  'test-results/skills/writing-ai-requirements-v44.json';
const COLLECTOR_PATH =
  'test-results/skills/prototypes/'
  + 'writing-ai-requirements-v44-aggregate-refresh.mjs';
const PROTOTYPE_PATH =
  'test-results/skills/writing-ai-requirements-v44-reporter-prototype.json';
const FAILURE_POINTS = [
  'lane_a_tap',
  'lane_b_semantic',
  'lane_b_tap',
];
const ARCHIVE_ID = 'v35-production-red';

function ensure(condition, message) {
  if (!condition) throw new Error(message);
}

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function strictDescendant(parent, candidate) {
  const relative = path.relative(parent, candidate);
  return relative !== ''
    && relative !== '..'
    && !relative.startsWith(`..${path.sep}`)
    && !path.isAbsolute(relative);
}

async function pathIsAbsent(candidate) {
  return stat(candidate).then(
    () => false,
    (error) => error.code === 'ENOENT',
  );
}

function validateCleanupReceipt(receipt, failurePoint) {
  ensure(
    receipt.failure_point === failurePoint
      && receipt.real_child_returned === true
      && path.isAbsolute(receipt.invocation_parent.temporary_root)
      && receipt.invocation_parent.root_absent_after_return === true
      && receipt.lane_roots.length > 0
      && receipt.tmpdir.restored === true
      && receipt.tmpdir.before === receipt.tmpdir.after,
    'current authority cleanup receipt is invalid',
  );
  for (const lane of receipt.lane_roots) {
    ensure(
      path.isAbsolute(lane.temporary_root)
        && strictDescendant(
          receipt.invocation_parent.temporary_root,
          lane.temporary_root,
        )
        && lane.root_absent_after_return === true,
      'current authority lane receipt is invalid',
    );
  }
}

export async function collectCleanupReceipts(packageRoot) {
  const receipts = [];
  for (const failurePoint of FAILURE_POINTS) {
    const receipt = await exerciseV44FixedLaneFailureForContract(
      packageRoot,
      ARCHIVE_ID,
      failurePoint,
    );
    validateCleanupReceipt(receipt, failurePoint);
    ensure(
      await pathIsAbsent(receipt.invocation_parent.temporary_root),
      'current authority invocation parent still exists',
    );
    for (const lane of receipt.lane_roots) {
      ensure(
        await pathIsAbsent(lane.temporary_root),
        'current authority lane root still exists',
      );
    }

    const queuedSuccess =
      await replayVerifiedArchivedRedWithIsolatedSemanticProtocol(
        packageRoot,
        ARCHIVE_ID,
      );
    ensure(
      queuedSuccess.invocation_parent.root_absent_after_return === true
        && await pathIsAbsent(
          queuedSuccess.invocation_parent.temporary_root,
        ),
      'ordinary replay did not continue after fixed failure',
    );
    receipts.push({
      ...receipt,
      queued_success: true,
      queued_invocation_parent: queuedSuccess.invocation_parent,
    });
  }
  return receipts;
}

async function refreshAggregate(packageRoot) {
  const aggregate = JSON.parse(await readFile(AGGREGATE_PATH, 'utf8'));
  ensure(
    !aggregate.artifacts.some(({ path: artifactPath }) => (
      artifactPath === AGGREGATE_PATH
    )),
    'v44 aggregate must remain self-excluded',
  );
  if (!aggregate.artifacts.some(({ path: artifactPath }) => (
    artifactPath === COLLECTOR_PATH
  ))) {
    aggregate.artifacts.push({
      path: COLLECTOR_PATH,
      sha256: '',
      byte_length: 0,
    });
  }
  aggregate.artifacts.sort((left, right) => (
    left.path.localeCompare(right.path)
  ));

  const receipts = await collectCleanupReceipts(packageRoot);
  const collectedAt = new Date().toISOString();
  aggregate.lane_failure_cleanup = {
    collector: {
      path: COLLECTOR_PATH,
      mode: 'current_authority_dynamic_recollection',
    },
    collected_at: collectedAt,
    failure_points: [...FAILURE_POINTS],
    receipts,
  };

  let latestBoundMtimeMs = 0;
  for (const record of aggregate.artifacts) {
    const bytes = await readFile(record.path);
    const metadata = await stat(record.path);
    record.sha256 = sha256(bytes);
    record.byte_length = bytes.length;
    latestBoundMtimeMs = Math.max(latestBoundMtimeMs, metadata.mtimeMs);
  }
  const prototypeRecord = aggregate.artifacts.find(
    ({ path: artifactPath }) => artifactPath === PROTOTYPE_PATH,
  );
  ensure(prototypeRecord !== undefined, 'prototype artifact is missing');
  aggregate.reporter_probe.sha256 = prototypeRecord.sha256;
  aggregate.reporter_probe.byte_length = prototypeRecord.byte_length;
  aggregate.recorded_at = new Date(Math.max(
    Date.now(),
    Math.ceil(latestBoundMtimeMs) + 1,
  )).toISOString();
  ensure(
    Date.parse(aggregate.recorded_at) > latestBoundMtimeMs,
    'aggregate recorded_at does not follow bound artifacts',
  );
  await writeFile(
    AGGREGATE_PATH,
    `${JSON.stringify(aggregate, null, 2)}\n`,
  );
}

await refreshAggregate(process.cwd());
