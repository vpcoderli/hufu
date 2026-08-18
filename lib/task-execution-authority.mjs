import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

import { canonicalizeJcsBytes } from './artifact-catalog.mjs';

const HASH_PATTERN = /^sha256:[a-f0-9]{64}$/;

export function taskExecutionAuthorityHash(authority) {
  return `sha256:${createHash('sha256').update(canonicalizeJcsBytes(authority)).digest('hex')}`;
}

export function assertReportBindsCurrentExecution(reportMachine, manifestSnapshot) {
  if (!HASH_PATTERN.test(reportMachine.execution_authority_sha256)) {
    throw new Error('Delivery Report execution authority hash is invalid');
  }
  if (!Array.isArray(reportMachine.reviewed_task_ids) || reportMachine.reviewed_task_ids.length !== 1) {
    throw new Error('Delivery Report must bind exactly one Task execution authority');
  }
  const taskId = reportMachine.reviewed_task_ids[0];
  const authority = manifestSnapshot.artifacts?.[taskId]?.execution_authority;
  if (
    authority === undefined
    || reportMachine.execution_authority_sha256 !== taskExecutionAuthorityHash(authority)
  ) throw new Error(`Delivery Report is stale for Task execution authority: ${taskId}`);
  return authority;
}

export function assertReportBindsReviewedSources(
  reportMachine,
  taskMachine,
  currentSources,
) {
  const expectedPaths = taskMachine.task.authorized_writes
    .map(({ path }) => path)
    .sort();
  if (!isDeepStrictEqual(
    reportMachine.reviewed_sources.map(({ path }) => path),
    expectedPaths,
  )) throw new Error('Delivery Report reviewed_sources do not equal exact Task writes');
  if (!isDeepStrictEqual(reportMachine.reviewed_sources, currentSources)) {
    throw new Error('Delivery Report reviewed source state is stale');
  }
  return currentSources;
}
