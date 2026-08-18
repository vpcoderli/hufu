import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { constants as FS_CONSTANTS } from 'node:fs';
import {
  lstat,
  open,
  realpath,
} from 'node:fs/promises';
import path from 'node:path';

import {
  replayVerifiedArchivedRed,
  verifyV39PredecessorSeals,
} from './writing-ai-requirements-v39-sealed-child-environment.mjs';

const DIGEST_PATTERN = /^sha256:[0-9a-f]{64}$/;
const COPIED_ROOT_TOKEN = '<COPIED_TEMP_ROOT>';
const DURATION_TOKEN = '<DURATION_MS>';

export const V39_FINAL_SEAL_RECORD = Object.freeze({
  path: 'test-results/skills/writing-ai-requirements-v40-v39-final-seal.json',
  sha256:
    'sha256:2ff7e4f9077bcf494d298f7dd5f3c3c95d0fd1fdfefc8a4cae4df9b88f111aac',
  byte_length: 2496,
});

export const TRANSCRIPT_SNAPSHOT_RECORDS = Object.freeze([
  Object.freeze({
    archive_id: 'v35-production-red',
    path:
      'test-results/skills/snapshots/'
      + 'writing-ai-requirements-v40-v35-normalized.tap',
    sha256:
      'sha256:bac672998781142671ee4599a58b012e2171d79021f21ae8031102c645cc4fec',
    byte_length: 3264,
    copied_root_occurrences: 6,
    duration_lines: 9,
  }),
  Object.freeze({
    archive_id: 'v36-own-key-red',
    path:
      'test-results/skills/snapshots/'
      + 'writing-ai-requirements-v40-v36-normalized.tap',
    sha256:
      'sha256:b4bc25318349505369b5278100ccd256e1fd87cd72cee8e67273444fee27209a',
    byte_length: 6930,
    copied_root_occurrences: 18,
    duration_lines: 11,
  }),
  Object.freeze({
    archive_id: 'v37-fixed-error-red',
    path:
      'test-results/skills/snapshots/'
      + 'writing-ai-requirements-v40-v37-normalized.tap',
    sha256:
      'sha256:8228be03368175c6e8a552f3510751603bb9c584c1f46ff7f83532a1cef0465d',
    byte_length: 23660,
    copied_root_occurrences: 57,
    duration_lines: 21,
  }),
]);

function ensure(condition, message) {
  if (!condition) throw new Error(message);
}

function canonicalRelativePath(value, label = 'path') {
  ensure(typeof value === 'string' && value.length > 0, `${label} is empty`);
  ensure(!value.includes('\\'), `${label} contains a backslash`);
  ensure(!path.posix.isAbsolute(value), `${label} is absolute`);
  const segments = value.split('/');
  ensure(
    segments.every(
      (segment) => segment.length > 0 && segment !== '.' && segment !== '..',
    ),
    `${label} contains an unsafe segment`,
  );
  ensure(path.posix.normalize(value) === value, `${label} is not canonical`);
  return value;
}

function contained(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative === ''
    || (
      relative !== '..'
      && !relative.startsWith(`..${path.sep}`)
      && !path.isAbsolute(relative)
    );
}

function sameStableMetadata(left, right) {
  return left.dev === right.dev
    && left.ino === right.ino
    && left.size === right.size
    && Math.abs(left.mtimeMs - right.mtimeMs) <= 0.001;
}

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

async function stableReadBelow(root, record, label = record.path) {
  canonicalRelativePath(record.path, label);
  ensure(DIGEST_PATTERN.test(record.sha256), `${label} digest is invalid`);
  ensure(
    Number.isSafeInteger(record.byte_length) && record.byte_length >= 0,
    `${label} byte length is invalid`,
  );
  ensure(Number.isInteger(FS_CONSTANTS.O_NOFOLLOW), 'O_NOFOLLOW unavailable');

  const rootMetadata = await lstat(root);
  ensure(rootMetadata.isDirectory(), `${label} root is not a directory`);
  ensure(!rootMetadata.isSymbolicLink(), `${label} root is a symlink`);
  const rootReal = await realpath(root);
  const target = path.resolve(rootReal, ...record.path.split('/'));
  ensure(contained(rootReal, target), `${label} escapes its root`);
  const parent = path.dirname(target);
  const parentReal = await realpath(parent);
  ensure(parentReal === parent, `${label} has a symlinked parent`);
  ensure(contained(rootReal, parentReal), `${label} parent escapes its root`);

  let handle;
  try {
    const before = await lstat(target);
    ensure(before.isFile(), `${label} is not a regular file`);
    ensure(!before.isSymbolicLink(), `${label} is a symlink`);
    handle = await open(
      target,
      FS_CONSTANTS.O_RDONLY | FS_CONSTANTS.O_NOFOLLOW,
    );
    const opened = await handle.stat();
    ensure(sameStableMetadata(before, opened), `${label} changed while opening`);
    const bytes = await handle.readFile();
    const afterRead = await handle.stat();
    const finalPath = await lstat(target);
    ensure(
      sameStableMetadata(opened, afterRead),
      `${label} changed while reading`,
    );
    ensure(
      sameStableMetadata(afterRead, finalPath),
      `${label} path changed after reading`,
    );
    ensure(await realpath(parent) === parentReal, `${label} parent changed`);
    ensure(sha256(bytes) === record.sha256, `${label} digest mismatch`);
    ensure(bytes.length === record.byte_length, `${label} length mismatch`);
    await handle.close();
    handle = undefined;
    return bytes;
  } finally {
    await handle?.close().catch(() => {});
  }
}

function snapshotRecord(archiveId) {
  const record = TRANSCRIPT_SNAPSHOT_RECORDS.find(
    (candidate) => candidate.archive_id === archiveId,
  );
  ensure(record !== undefined, `unknown transcript archive: ${archiveId}`);
  return record;
}

export function normalizeTranscript(stdout, copiedRoot) {
  ensure(typeof stdout === 'string', 'transcript stdout is not text');
  ensure(
    typeof copiedRoot === 'string' && path.isAbsolute(copiedRoot),
    'copied root must be absolute',
  );
  let copiedRootOccurrences = 0;
  let durationLines = 0;
  const normalized = stdout.split('\n').map((line) => {
    copiedRootOccurrences += line.split(copiedRoot).length - 1;
    const rootNormalized = line.split(copiedRoot).join(COPIED_ROOT_TOKEN);
    const duration = rootNormalized.match(
      /^(\s*duration_ms: )[0-9]+(?:\.[0-9]+)?$/,
    ) ?? rootNormalized.match(
      /^(# duration_ms )[0-9]+(?:\.[0-9]+)?$/,
    );
    if (duration === null) return rootNormalized;
    durationLines += 1;
    return `${duration[1]}${DURATION_TOKEN}`;
  }).join('\n');
  return {
    normalized,
    copied_root_occurrences: copiedRootOccurrences,
    duration_lines: durationLines,
  };
}

export async function loadSealedTranscriptSnapshot(
  snapshotRoot,
  archiveId,
) {
  const record = snapshotRecord(archiveId);
  const bytes = await stableReadBelow(
    snapshotRoot,
    record,
    `${archiveId} normalized transcript`,
  );
  return { record, bytes };
}

function assertCompleteTranscript(stdout, copiedRoot, sealed) {
  const result = normalizeTranscript(stdout, copiedRoot);
  const actual = Buffer.from(result.normalized, 'utf8');
  ensure(
    result.copied_root_occurrences
      === sealed.record.copied_root_occurrences,
    'normalized transcript copied-root occurrence mismatch',
  );
  ensure(
    result.duration_lines === sealed.record.duration_lines,
    'normalized transcript duration-line count mismatch',
  );
  ensure(
    actual.length === sealed.record.byte_length,
    'normalized transcript byte length mismatch',
  );
  ensure(
    sha256(actual) === sealed.record.sha256,
    'normalized transcript digest mismatch',
  );
  ensure(
    actual.equals(sealed.bytes),
    'normalized transcript byte mismatch',
  );
  return {
    sha256: sha256(actual),
    byte_length: actual.length,
    copied_root_occurrences: result.copied_root_occurrences,
    duration_lines: result.duration_lines,
  };
}

export async function verifyV40PredecessorSeals(packageRoot) {
  const sealBytes = await stableReadBelow(
    packageRoot,
    V39_FINAL_SEAL_RECORD,
    'v39 final seal',
  );
  const seal = JSON.parse(sealBytes.toString('utf8'));
  ensure(seal.evidence_version === 40, 'v39 seal version is invalid');
  ensure(
    seal.status === 'v39_final_seal_before_append_only_v40',
    'v39 seal status is invalid',
  );
  ensure(seal.selection?.unique_files === 8, 'v39 seal count is invalid');
  ensure(
    Array.isArray(seal.files) && seal.files.length === 8,
    'v39 seal files are invalid',
  );
  const paths = seal.files.map((record) => record.path);
  ensure(new Set(paths).size === paths.length, 'v39 seal has duplicate paths');
  ensure(
    JSON.stringify(paths) === JSON.stringify([...paths].sort()),
    'v39 seal paths are not sorted',
  );
  await Promise.all(
    seal.files.map((record) => stableReadBelow(
      packageRoot,
      record,
      record.path,
    )),
  );
  const predecessors = await verifyV39PredecessorSeals(packageRoot);
  ensure(
    seal.predecessor_chain?.v38_final_seal_sha256
      === predecessors.v38.sha256,
    'v39 seal v38 link is invalid',
  );
  ensure(
    seal.predecessor_chain?.v37_final_seal_sha256
      === predecessors.v37.sha256,
    'v39 seal v37 link is invalid',
  );
  return {
    v39: {
      files: seal.files.length,
      sha256: sha256(sealBytes),
    },
    ...predecessors,
  };
}

export async function replayVerifiedArchivedRedWithTranscript(
  packageRoot,
  archiveId,
  {
    spawnImpl = spawnSync,
    snapshotRoot = packageRoot,
  } = {},
) {
  const sealed = await loadSealedTranscriptSnapshot(snapshotRoot, archiveId);
  let transcript;
  const replay = await replayVerifiedArchivedRed(
    packageRoot,
    archiveId,
    {
      spawnImpl(executable, args, options) {
        const result = spawnImpl(executable, args, options);
        if (typeof result?.stdout === 'string') {
          transcript = assertCompleteTranscript(
            result.stdout,
            options.cwd,
            sealed,
          );
        }
        return result;
      },
    },
  );
  ensure(transcript !== undefined, 'transcript comparison did not run');
  return {
    ...replay,
    transcript,
    transcript_snapshot_path: sealed.record.path,
  };
}

export async function replayAllVerifiedArchivedRedsWithTranscripts(
  packageRoot,
  options = {},
) {
  const results = [];
  for (const record of TRANSCRIPT_SNAPSHOT_RECORDS) {
    results.push(await replayVerifiedArchivedRedWithTranscript(
      packageRoot,
      record.archive_id,
      options,
    ));
  }
  return results;
}
