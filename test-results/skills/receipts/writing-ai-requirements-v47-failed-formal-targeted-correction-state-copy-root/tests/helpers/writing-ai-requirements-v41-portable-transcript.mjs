import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  constants as FS_CONSTANTS,
  realpathSync,
} from 'node:fs';
import {
  lstat,
  open,
  realpath,
} from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import {
  replayVerifiedArchivedRed,
} from './writing-ai-requirements-v39-sealed-child-environment.mjs';
import {
  verifyV40PredecessorSeals,
} from './writing-ai-requirements-v40-transcript-integrity.mjs';

const DIGEST_PATTERN = /^sha256:[0-9a-f]{64}$/;
const PATH_TOKEN = '<COPIED_ROOT_PATH>';
const URL_TOKEN = '<COPIED_ROOT_URL>';
const DURATION_TOKEN = '<DURATION_MS>';
const LINE_TOKEN = '<LINE>';
const COLUMN_TOKEN = '<COLUMN>';

export const V40_FINAL_SEAL_RECORD = Object.freeze({
  path: 'test-results/skills/writing-ai-requirements-v41-v40-final-seal.json',
  sha256:
    'sha256:1f9e8234809314d5c010c428205120112327b645c07309c63bafe4b2a7cf0c0d',
  byte_length: 3190,
});

export const TRANSCRIPT_SNAPSHOT_RECORDS = Object.freeze([
  Object.freeze({
    archive_id: 'v35-production-red',
    path:
      'test-results/skills/snapshots/'
      + 'writing-ai-requirements-v41-v35-normalized.tap',
    sha256:
      'sha256:da9bb285c1534e77cf0c62f3ad4497af510ac84593e344fa0e05cfc6cb645bdc',
    byte_length: 3249,
    path_occurrences: 3,
    url_occurrences: 3,
    duration_lines: 9,
    node_internal_positions: 6,
  }),
  Object.freeze({
    archive_id: 'v36-own-key-red',
    path:
      'test-results/skills/snapshots/'
      + 'writing-ai-requirements-v41-v36-normalized.tap',
    sha256:
      'sha256:b30675b4cc871728a9c02357da8d333e445ad35ea42365c9e3eb63d976eb9ae6',
    byte_length: 6885,
    path_occurrences: 9,
    url_occurrences: 9,
    duration_lines: 11,
    node_internal_positions: 18,
  }),
  Object.freeze({
    archive_id: 'v37-fixed-error-red',
    path:
      'test-results/skills/snapshots/'
      + 'writing-ai-requirements-v41-v37-normalized.tap',
    sha256:
      'sha256:0d4fbedfc5f4c058ac531c6397af21df35f45c6786c91f69ce27ba2a43f318e6',
    byte_length: 23294,
    path_occurrences: 19,
    url_occurrences: 38,
    duration_lines: 21,
    node_internal_positions: 42,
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

function exactCandidates(copiedRoot) {
  ensure(
    typeof copiedRoot === 'string' && path.isAbsolute(copiedRoot),
    'copied root must be absolute',
  );
  const physicalRoot = realpathSync(copiedRoot);
  const candidates = [
    { value: pathToFileURL(copiedRoot).href, token: URL_TOKEN, kind: 'url' },
    { value: pathToFileURL(physicalRoot).href, token: URL_TOKEN, kind: 'url' },
    { value: copiedRoot, token: PATH_TOKEN, kind: 'path' },
    { value: physicalRoot, token: PATH_TOKEN, kind: 'path' },
  ];
  const unique = new Map();
  for (const candidate of candidates) {
    const existing = unique.get(candidate.value);
    ensure(
      existing === undefined || existing.token === candidate.token,
      'normalization candidate has conflicting token classes',
    );
    unique.set(candidate.value, candidate);
  }
  return {
    logical_root: copiedRoot,
    physical_root: physicalRoot,
    candidates: [...unique.values()].sort(
      (left, right) => (
        right.value.length - left.value.length
        || left.value.localeCompare(right.value)
      ),
    ),
  };
}

function replaceExact(value, candidate) {
  const occurrences = value.split(candidate.value).length - 1;
  return {
    value: occurrences === 0
      ? value
      : value.split(candidate.value).join(candidate.token),
    occurrences,
  };
}

export function normalizeTranscript(stdout, copiedRoot) {
  ensure(typeof stdout === 'string', 'transcript stdout is not text');
  const roots = exactCandidates(copiedRoot);
  let pathOccurrences = 0;
  let urlOccurrences = 0;
  let durationLines = 0;
  let nodeInternalPositions = 0;
  const normalized = stdout.split('\n').map((line) => {
    let changed = line;
    for (const candidate of roots.candidates) {
      const replacement = replaceExact(changed, candidate);
      changed = replacement.value;
      if (candidate.kind === 'url') {
        urlOccurrences += replacement.occurrences;
      } else {
        pathOccurrences += replacement.occurrences;
      }
    }

    const duration = changed.match(
      /^(\s*duration_ms: )[0-9]+(?:\.[0-9]+)?$/,
    ) ?? changed.match(
      /^(# duration_ms )[0-9]+(?:\.[0-9]+)?$/,
    );
    if (duration !== null) {
      durationLines += 1;
      changed = `${duration[1]}${DURATION_TOKEN}`;
    }

    changed = changed.replace(
      /(node:[A-Za-z0-9_./-]+):([0-9]+):([0-9]+)(?=\)?$)/g,
      (_location, frame) => {
        nodeInternalPositions += 1;
        return `${frame}:${LINE_TOKEN}:${COLUMN_TOKEN}`;
      },
    );
    return changed;
  }).join('\n');
  return {
    normalized,
    logical_root: roots.logical_root,
    physical_root: roots.physical_root,
    path_occurrences: pathOccurrences,
    url_occurrences: urlOccurrences,
    duration_lines: durationLines,
    node_internal_positions: nodeInternalPositions,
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
    `${archiveId} portable transcript`,
  );
  return { record, bytes };
}

function assertCompleteTranscript(stdout, copiedRoot, sealed) {
  const result = normalizeTranscript(stdout, copiedRoot);
  const actual = Buffer.from(result.normalized, 'utf8');
  for (const field of [
    'path_occurrences',
    'url_occurrences',
    'duration_lines',
    'node_internal_positions',
  ]) {
    ensure(
      result[field] === sealed.record[field],
      `portable transcript ${field.replaceAll('_', '-')} mismatch`,
    );
  }
  ensure(
    actual.length === sealed.record.byte_length,
    'portable transcript byte length mismatch',
  );
  ensure(
    sha256(actual) === sealed.record.sha256,
    'portable transcript digest mismatch',
  );
  ensure(actual.equals(sealed.bytes), 'portable transcript byte mismatch');
  return {
    sha256: sha256(actual),
    byte_length: actual.length,
    path_occurrences: result.path_occurrences,
    url_occurrences: result.url_occurrences,
    duration_lines: result.duration_lines,
    node_internal_positions: result.node_internal_positions,
  };
}

export async function verifyV41PredecessorSeals(packageRoot) {
  const sealBytes = await stableReadBelow(
    packageRoot,
    V40_FINAL_SEAL_RECORD,
    'v40 final seal',
  );
  const seal = JSON.parse(sealBytes.toString('utf8'));
  ensure(seal.evidence_version === 41, 'v40 seal version is invalid');
  ensure(
    seal.status === 'v40_final_seal_before_append_only_v41',
    'v40 seal status is invalid',
  );
  ensure(seal.selection?.unique_files === 11, 'v40 seal count is invalid');
  ensure(
    Array.isArray(seal.files) && seal.files.length === 11,
    'v40 seal files are invalid',
  );
  const paths = seal.files.map((record) => record.path);
  ensure(new Set(paths).size === paths.length, 'v40 seal has duplicate paths');
  ensure(
    JSON.stringify(paths) === JSON.stringify([...paths].sort()),
    'v40 seal paths are not sorted',
  );
  await Promise.all(
    seal.files.map((record) => stableReadBelow(
      packageRoot,
      record,
      record.path,
    )),
  );
  const predecessors = await verifyV40PredecessorSeals(packageRoot);
  ensure(
    seal.predecessor_chain?.v39_final_seal_sha256
      === predecessors.v39.sha256,
    'v40 seal v39 link is invalid',
  );
  ensure(
    seal.predecessor_chain?.v38_final_seal_sha256
      === predecessors.v38.sha256,
    'v40 seal v38 link is invalid',
  );
  ensure(
    seal.predecessor_chain?.v37_final_seal_sha256
      === predecessors.v37.sha256,
    'v40 seal v37 link is invalid',
  );
  return {
    v40: {
      files: seal.files.length,
      sha256: sha256(sealBytes),
    },
    ...predecessors,
  };
}

export async function replayVerifiedArchivedRedWithPortableTranscript(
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
  ensure(transcript !== undefined, 'portable transcript comparison did not run');
  return {
    ...replay,
    transcript,
    transcript_snapshot_path: sealed.record.path,
  };
}

export async function replayAllVerifiedArchivedRedsWithPortableTranscripts(
  packageRoot,
  options = {},
) {
  const results = [];
  for (const record of TRANSCRIPT_SNAPSHOT_RECORDS) {
    results.push(await replayVerifiedArchivedRedWithPortableTranscript(
      packageRoot,
      record.archive_id,
      options,
    ));
  }
  return results;
}
