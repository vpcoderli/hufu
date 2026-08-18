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
} from './writing-ai-requirements-v39-sealed-child-environment.mjs';
import {
  TRANSCRIPT_SNAPSHOT_RECORDS as MODERN_SNAPSHOT_RECORDS,
  loadSealedTranscriptSnapshot as loadModernSnapshot,
  normalizeTranscript,
  verifyV41PredecessorSeals,
} from './writing-ai-requirements-v41-portable-transcript.mjs';

const DIGEST_PATTERN = /^sha256:[0-9a-f]{64}$/;
const EXACT_TYPE_LINE = "  type: 'test'";
const PATH_LOCATION_PREFIX = "  location: '<COPIED_ROOT_PATH>";
const URL_LOCATION_PREFIX = "  location: '<COPIED_ROOT_URL>";

export const NODE_20_FAMILY = 'node-20';
export const NODE_21_FAMILY = 'node-21';
export const MODERN_FAMILY = 'modern-node-22-plus';

export const V41_FINAL_SEAL_RECORD = Object.freeze({
  path: 'test-results/skills/writing-ai-requirements-v42-v41-final-seal.json',
  sha256:
    'sha256:22d5f772b7d0f911172ff4e615151707d2276418c67bc86a7bfe4323ee41ee0a',
  byte_length: 3320,
});

export const NODE_20_SNAPSHOT_RECORDS = Object.freeze([
  Object.freeze({
    archive_id: 'v35-production-red',
    family: NODE_20_FAMILY,
    path:
      'test-results/skills/snapshots/'
      + 'writing-ai-requirements-v42-node20-v35-normalized.tap',
    sha256:
      'sha256:ec7f8737261b449f84adb528ccbcda71fe83d88f6ca912dfab94713c320de507',
    byte_length: 3129,
    path_occurrences: 3,
    url_occurrences: 3,
    duration_lines: 9,
    node_internal_positions: 6,
    subtests: 8,
    location_token_differences: 3,
  }),
  Object.freeze({
    archive_id: 'v36-own-key-red',
    family: NODE_20_FAMILY,
    path:
      'test-results/skills/snapshots/'
      + 'writing-ai-requirements-v42-node20-v36-normalized.tap',
    sha256:
      'sha256:8a245827027a2fb11cc82b2c1314a88609d2134a9ee9d8be0788a9c4a1369e71',
    byte_length: 6735,
    path_occurrences: 9,
    url_occurrences: 9,
    duration_lines: 11,
    node_internal_positions: 18,
    subtests: 10,
    location_token_differences: 9,
  }),
  Object.freeze({
    archive_id: 'v37-fixed-error-red',
    family: NODE_20_FAMILY,
    path:
      'test-results/skills/snapshots/'
      + 'writing-ai-requirements-v42-node20-v37-normalized.tap',
    sha256:
      'sha256:1b2a36f7d7a9327b3ac03a277547058478dce1d7e6d29b48f169d091991edf25',
    byte_length: 22899,
    path_occurrences: 19,
    url_occurrences: 38,
    duration_lines: 21,
    node_internal_positions: 42,
    subtests: 20,
    location_token_differences: 19,
  }),
]);

export const NODE_21_SNAPSHOT_RECORDS = Object.freeze([
  Object.freeze({
    archive_id: 'v35-production-red',
    family: NODE_21_FAMILY,
    path:
      'test-results/skills/snapshots/'
      + 'writing-ai-requirements-v42-node21-v35-normalized.tap',
    sha256:
      'sha256:eabe05ef9e94fcc4060db2a54cf8269475080ba204063e9ce5d21199e5a70e50',
    byte_length: 3126,
    path_occurrences: 0,
    url_occurrences: 6,
    duration_lines: 9,
    node_internal_positions: 6,
    subtests: 8,
    location_token_differences: 3,
  }),
  Object.freeze({
    archive_id: 'v36-own-key-red',
    family: NODE_21_FAMILY,
    path:
      'test-results/skills/snapshots/'
      + 'writing-ai-requirements-v42-node21-v36-normalized.tap',
    sha256:
      'sha256:7d54536d1295c7b171bbb1dadab076b47b2690facb284f9e119a4d937efdaa1c',
    byte_length: 6726,
    path_occurrences: 0,
    url_occurrences: 18,
    duration_lines: 11,
    node_internal_positions: 18,
    subtests: 10,
    location_token_differences: 9,
  }),
  Object.freeze({
    archive_id: 'v37-fixed-error-red',
    family: NODE_21_FAMILY,
    path:
      'test-results/skills/snapshots/'
      + 'writing-ai-requirements-v42-node21-v37-normalized.tap',
    sha256:
      'sha256:13a80033332adadfbba7db375f18584c64c60e5cf04495a5456183d553ef7a56',
    byte_length: 22880,
    path_occurrences: 0,
    url_occurrences: 57,
    duration_lines: 21,
    node_internal_positions: 42,
    subtests: 20,
    location_token_differences: 19,
  }),
]);

export const SNAPSHOT_FAMILY_RECORDS = Object.freeze({
  [NODE_20_FAMILY]: NODE_20_SNAPSHOT_RECORDS,
  [NODE_21_FAMILY]: NODE_21_SNAPSHOT_RECORDS,
  [MODERN_FAMILY]: MODERN_SNAPSHOT_RECORDS,
});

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
    ensure(bytes.length === record.byte_length, `${label} length mismatch`);
    ensure(sha256(bytes) === record.sha256, `${label} digest mismatch`);
    await handle.close();
    handle = undefined;
    return bytes;
  } finally {
    await handle?.close().catch(() => {});
  }
}

export function runtimeFamilyForVersion(version) {
  ensure(typeof version === 'string', 'Node version must be a string');
  const match = version.match(
    /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(?:[-+][0-9A-Za-z.-]+)?$/,
  );
  ensure(match !== null, 'Node version is invalid');
  const major = Number(match[1]);
  ensure(Number.isSafeInteger(major), 'Node major is invalid');
  ensure(major >= 20, 'Node major is below the supported engine');
  if (major === 20) return NODE_20_FAMILY;
  if (major === 21) return NODE_21_FAMILY;
  return MODERN_FAMILY;
}

export function currentRuntimeFamily() {
  return runtimeFamilyForVersion(process.versions.node);
}

function recordFor(family, archiveId) {
  const records = SNAPSHOT_FAMILY_RECORDS[family];
  ensure(Array.isArray(records), `unknown transcript family: ${family}`);
  const record = records.find(
    (candidate) => candidate.archive_id === archiveId,
  );
  ensure(record !== undefined, `unknown transcript archive: ${archiveId}`);
  return record;
}

export async function loadSealedFamilySnapshot(
  snapshotRoot,
  family,
  archiveId,
) {
  if (family === MODERN_FAMILY) {
    const sealed = await loadModernSnapshot(snapshotRoot, archiveId);
    return { family, ...sealed };
  }
  const record = recordFor(family, archiveId);
  const bytes = await stableReadBelow(
    snapshotRoot,
    record,
    `${family} ${archiveId} transcript`,
  );
  return { family, record, bytes };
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
      `node-family transcript ${field.replaceAll('_', '-')} mismatch`,
    );
  }
  ensure(
    actual.length === sealed.record.byte_length,
    'node-family transcript byte length mismatch',
  );
  ensure(
    sha256(actual) === sealed.record.sha256,
    'node-family transcript digest mismatch',
  );
  ensure(actual.equals(sealed.bytes), 'node-family transcript byte mismatch');
  return {
    family: sealed.family,
    sha256: sha256(actual),
    byte_length: actual.length,
    path_occurrences: result.path_occurrences,
    url_occurrences: result.url_occurrences,
    duration_lines: result.duration_lines,
    node_internal_positions: result.node_internal_positions,
  };
}

function compareLocationOnly(node20Lines, node21Lines, expected) {
  ensure(
    node20Lines.length === node21Lines.length,
    'Node20/21 transcript line counts differ',
  );
  let differences = 0;
  for (let index = 0; index < node20Lines.length; index += 1) {
    if (node20Lines[index] === node21Lines[index]) continue;
    differences += 1;
    const node20 = node20Lines[index];
    const node21 = node21Lines[index];
    ensure(
      node20.startsWith(PATH_LOCATION_PREFIX) && node20.endsWith("'"),
      'Node20/21 difference is not a Node20 PATH location',
    );
    ensure(
      node21
        === `${URL_LOCATION_PREFIX}${node20.slice(PATH_LOCATION_PREFIX.length)}`,
      'Node20/21 location suffix differs',
    );
  }
  ensure(
    differences === expected,
    'Node20/21 location difference count mismatch',
  );
  return differences;
}

function proofOnlyModernBase(modernLines, record) {
  const starts = [];
  for (let index = 0; index < modernLines.length; index += 1) {
    if (modernLines[index].startsWith('# Subtest: ')) starts.push(index);
  }
  ensure(
    starts.length === record.subtests,
    'modern subtest count mismatch',
  );
  const remove = new Set();
  let typeLines = 0;
  let assertionSeparatorLines = 0;
  let failedSubtests = 0;
  for (let blockIndex = 0; blockIndex < starts.length; blockIndex += 1) {
    const start = starts[blockIndex];
    const end = starts[blockIndex + 1] ?? modernLines.length;
    const resultLine = modernLines[start + 1] ?? '';
    const failed = resultLine.startsWith('not ok ');
    if (failed) failedSubtests += 1;
    const blockTypeLines = [];
    const blockAssertionSeparators = [];
    for (let index = start; index < end; index += 1) {
      if (modernLines[index] === EXACT_TYPE_LINE) {
        blockTypeLines.push(index);
      }
      if (
        modernLines[index] === '    '
        && modernLines[index - 1]?.startsWith('    - ')
        && modernLines[index + 1] === "  code: 'ERR_ASSERTION'"
      ) {
        blockAssertionSeparators.push(index);
      }
    }
    ensure(
      blockTypeLines.length === 1,
      'modern subtest does not have exactly one type line',
    );
    const typeIndex = blockTypeLines[0];
    ensure(
      modernLines[typeIndex - 1] === '  duration_ms: <DURATION_MS>',
      'modern type line is not in its unique YAML position',
    );
    remove.add(typeIndex);
    typeLines += 1;

    const expectedSeparators = record.archive_id === 'v37-fixed-error-red'
      && failed
      ? 1
      : 0;
    ensure(
      blockAssertionSeparators.length === expectedSeparators,
      'modern assertion-separator count is invalid for a subtest',
    );
    for (const index of blockAssertionSeparators) remove.add(index);
    assertionSeparatorLines += blockAssertionSeparators.length;
  }
  const expectedFailed = record.archive_id === 'v37-fixed-error-red' ? 19 : (
    record.archive_id === 'v36-own-key-red' ? 9 : 3
  );
  ensure(failedSubtests === expectedFailed, 'modern failed-subtest count mismatch');
  const expectedSeparators = record.archive_id === 'v37-fixed-error-red'
    ? 19
    : 0;
  ensure(
    assertionSeparatorLines === expectedSeparators,
    'modern assertion-separator total mismatch',
  );
  return {
    comparison_lines: modernLines.filter(
      (_line, index) => !remove.has(index),
    ),
    type_lines: typeLines,
    assertion_separator_lines: assertionSeparatorLines,
    failed_subtests: failedSubtests,
  };
}

export async function verifySealedFamilyRelationships(
  snapshotRoot,
  archiveId,
) {
  const [node20, node21, modern] = await Promise.all([
    loadSealedFamilySnapshot(snapshotRoot, NODE_20_FAMILY, archiveId),
    loadSealedFamilySnapshot(snapshotRoot, NODE_21_FAMILY, archiveId),
    loadSealedFamilySnapshot(snapshotRoot, MODERN_FAMILY, archiveId),
  ]);
  const node20Lines = node20.bytes.toString('utf8').split('\n');
  const node21Lines = node21.bytes.toString('utf8').split('\n');
  const modernLines = modern.bytes.toString('utf8').split('\n');
  ensure(
    node20Lines.filter((line) => line === EXACT_TYPE_LINE).length === 0,
    'Node20 transcript unexpectedly contains a type line',
  );
  ensure(
    node21Lines.filter((line) => line === EXACT_TYPE_LINE).length === 0,
    'Node21 transcript unexpectedly contains a type line',
  );
  const modernBase = proofOnlyModernBase(
    modernLines,
    node20.record,
  );
  ensure(
    modernBase.comparison_lines.join('\n') === node20Lines.join('\n'),
    'Node20/modern difference exceeds exact proof-only additions',
  );
  const locationDifferences = compareLocationOnly(
    node20Lines,
    node21Lines,
    node20.record.location_token_differences,
  );
  compareLocationOnly(
    modernBase.comparison_lines,
    node21Lines,
    node20.record.location_token_differences,
  );
  return {
    archive_id: archiveId,
    subtests: node20.record.subtests,
    modern_type_lines: modernBase.type_lines,
    modern_assertion_separator_lines:
      modernBase.assertion_separator_lines,
    failed_subtests: modernBase.failed_subtests,
    location_token_differences: locationDifferences,
    node20_sha256: node20.record.sha256,
    node21_sha256: node21.record.sha256,
    modern_sha256: modern.record.sha256,
  };
}

export async function verifyV42PredecessorSeals(packageRoot) {
  const sealBytes = await stableReadBelow(
    packageRoot,
    V41_FINAL_SEAL_RECORD,
    'v41 final seal',
  );
  const seal = JSON.parse(sealBytes.toString('utf8'));
  ensure(seal.evidence_version === 42, 'v41 seal version is invalid');
  ensure(
    seal.status === 'v41_final_seal_before_append_only_v42',
    'v41 seal status is invalid',
  );
  ensure(seal.selection?.unique_files === 11, 'v41 seal count is invalid');
  ensure(
    Array.isArray(seal.files) && seal.files.length === 11,
    'v41 seal files are invalid',
  );
  const paths = seal.files.map((record) => record.path);
  ensure(new Set(paths).size === paths.length, 'v41 seal has duplicate paths');
  ensure(
    JSON.stringify(paths) === JSON.stringify([...paths].sort()),
    'v41 seal paths are not sorted',
  );
  await Promise.all(
    seal.files.map((record) => stableReadBelow(
      packageRoot,
      record,
      record.path,
    )),
  );
  const predecessors = await verifyV41PredecessorSeals(packageRoot);
  for (const version of ['v40', 'v39', 'v38', 'v37']) {
    ensure(
      seal.predecessor_chain?.[`${version}_final_seal_sha256`]
        === predecessors[version].sha256,
      `v41 seal ${version} link is invalid`,
    );
  }
  return {
    v41: {
      files: seal.files.length,
      sha256: sha256(sealBytes),
    },
    ...predecessors,
  };
}

function closedReplayOptions(value, packageRoot) {
  ensure(
    value !== null
      && typeof value === 'object'
      && !Array.isArray(value)
      && Object.getPrototypeOf(value) === Object.prototype,
    'replay options must be an ordinary object',
  );
  const allowed = new Set(['spawnImpl', 'snapshotRoot']);
  const keys = Reflect.ownKeys(value);
  ensure(
    keys.every((key) => typeof key === 'string' && allowed.has(key)),
    'replay options contain an unsupported key',
  );
  const descriptors = Object.getOwnPropertyDescriptors(value);
  ensure(
    keys.every((key) => (
      Object.hasOwn(descriptors[key], 'value')
      && descriptors[key].enumerable === true
    )),
    'replay options must be enumerable data properties',
  );
  const spawnImpl = descriptors.spawnImpl?.value ?? spawnSync;
  const snapshotRoot = descriptors.snapshotRoot?.value ?? packageRoot;
  ensure(typeof spawnImpl === 'function', 'spawnImpl must be a function');
  ensure(
    typeof snapshotRoot === 'string' && path.isAbsolute(snapshotRoot),
    'snapshotRoot must be an absolute path',
  );
  return { spawnImpl, snapshotRoot };
}

export async function replayVerifiedArchivedRedWithNodeTranscriptFamily(
  packageRoot,
  archiveId,
  options = {},
) {
  const family = currentRuntimeFamily();
  const { spawnImpl, snapshotRoot } = closedReplayOptions(
    options,
    packageRoot,
  );
  const sealed = await loadSealedFamilySnapshot(
    snapshotRoot,
    family,
    archiveId,
  );
  let transcript;
  const replay = await replayVerifiedArchivedRed(
    packageRoot,
    archiveId,
    {
      spawnImpl(executable, args, spawnOptions) {
        const result = spawnImpl(executable, args, spawnOptions);
        if (typeof result?.stdout === 'string') {
          transcript = assertCompleteTranscript(
            result.stdout,
            spawnOptions.cwd,
            sealed,
          );
        }
        return result;
      },
    },
  );
  ensure(
    transcript !== undefined,
    'node-family transcript comparison did not run',
  );
  return {
    ...replay,
    runtime_version: process.versions.node,
    runtime_family: family,
    transcript,
    transcript_snapshot_path: sealed.record.path,
  };
}

export async function replayAllVerifiedArchivedRedsWithNodeTranscriptFamily(
  packageRoot,
  options = {},
) {
  const results = [];
  for (const record of NODE_20_SNAPSHOT_RECORDS) {
    results.push(await replayVerifiedArchivedRedWithNodeTranscriptFamily(
      packageRoot,
      record.archive_id,
      options,
    ));
  }
  return results;
}
