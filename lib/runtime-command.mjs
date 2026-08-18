import { createHash } from 'node:crypto';
import { lstat, realpath } from 'node:fs/promises';
import path from 'node:path';

import { runBoundedCommand } from './bounded-command.mjs';

import {
  issueExecutableAuthority,
  resolveExecutableObservation,
  revalidateExecutableAuthorityReceipt,
} from './executable-authority.mjs';

const MAX_COMMAND_OUTPUT_BYTES = 4 * 1024 * 1024;
const COMMAND_TIMEOUT_MS = 5 * 60 * 1000;

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function compare(left, right) {
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

function withinRoot(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative === '' || (
    relative !== '..'
    && !relative.startsWith(`..${path.sep}`)
    && !path.isAbsolute(relative)
  );
}

async function stableWorkingDirectory(physicalRoot, relativePath) {
  const candidate = path.resolve(physicalRoot, ...relativePath.split('/'));
  const resolved = await realpath(candidate);
  if (!withinRoot(physicalRoot, resolved)) {
    throw new Error(`Runtime command working directory escapes project root: ${relativePath}`);
  }
  const information = await lstat(resolved);
  if (!information.isDirectory()) {
    throw new Error(`Runtime command working directory is not a directory: ${relativePath}`);
  }
  return resolved;
}

function executableEntries(runs) {
  const bySourceId = new Map();
  for (const run of runs) {
    const entry = {
      source_id: run.command.executable_source_id,
      executable: run.command.executable,
    };
    const previous = bySourceId.get(entry.source_id);
    if (previous !== undefined && previous.executable !== entry.executable) {
      throw new Error(`Executable Evidence identity is rebound: ${entry.source_id}`);
    }
    bySourceId.set(entry.source_id, entry);
  }
  return [...bySourceId.values()].sort((left, right) => compare(
    left.source_id,
    right.source_id,
  ));
}

async function observeOne(physicalRoot, run) {
  const cwd = await stableWorkingDirectory(physicalRoot, run.command.working_directory);
  const observed = await runBoundedCommand({
    executable: run.command.executable,
    arguments: run.command.arguments,
    cwd,
    timeoutMs: COMMAND_TIMEOUT_MS,
    maxOutputBytes: MAX_COMMAND_OUTPUT_BYTES,
    label: `Runtime command ${run.run_id}`,
  });
  return Object.freeze({
    run_id: run.run_id,
    task_id: run.task_id,
    run_kind: run.run_kind,
    run_index: run.run_index,
    exit_code: observed.exit_code,
    stdout_sha256: sha256(observed.stdout),
    stderr_sha256: sha256(observed.stderr),
    stdout_utf8: observed.stdout.toString('utf8'),
    stderr_utf8: observed.stderr.toString('utf8'),
  });
}

export async function observeRuntimeCommands({ physicalRoot, runs }) {
  if (!Array.isArray(runs) || runs.length === 0) {
    throw new Error('Runtime command observation requires a nonempty run set');
  }
  const authority = await issueExecutableAuthority({
    entries: executableEntries(runs),
  });
  const observations = [];
  for (const run of runs) {
    await revalidateExecutableAuthorityReceipt(authority);
    resolveExecutableObservation(authority, {
      source_id: run.command.executable_source_id,
      executable: run.command.executable,
    });
    let observed;
    try {
      observed = await observeOne(physicalRoot, run);
    } finally {
      await revalidateExecutableAuthorityReceipt(authority);
    }
    if (observed.exit_code !== run.expected_exit_code) {
      throw new Error(`Runtime command exit disagrees with expected observation: ${run.run_id}`);
    }
    observations.push(observed);
  }
  return Object.freeze(observations);
}
