import { createHash } from 'node:crypto';
import {
  closeSync,
  constants as FS_CONSTANTS,
  fstatSync,
  lstatSync,
  openSync,
  readFileSync,
  readdirSync,
  realpathSync,
} from 'node:fs';
import path from 'node:path';

import {
  ARCHIVED_RED_DESCRIPTORS,
} from './writing-ai-requirements-v39-sealed-child-environment.mjs';

const DIGEST_PATTERN = /^sha256:[0-9a-f]{64}$/;
const MANIFEST_ERROR = 'archive manifest identity is invalid';
const TREE_ERROR = 'copied tree identity is invalid';

function ensure(condition, message) {
  if (!condition) throw new Error(message);
}

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function canonicalRelativePath(value) {
  ensure(typeof value === 'string' && value.length > 0, MANIFEST_ERROR);
  ensure(!value.includes('\\') && !path.posix.isAbsolute(value), MANIFEST_ERROR);
  const segments = value.split('/');
  ensure(
    segments.every(
      (segment) => segment.length > 0 && segment !== '.' && segment !== '..',
    ),
    MANIFEST_ERROR,
  );
  ensure(path.posix.normalize(value) === value, MANIFEST_ERROR);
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

function exactOwnDataKeys(value, expected) {
  ensure(
    value !== null && typeof value === 'object' && !Array.isArray(value),
    MANIFEST_ERROR,
  );
  const keys = Reflect.ownKeys(value);
  ensure(
    keys.length === expected.length
      && keys.every(
        (key) => typeof key === 'string' && expected.includes(key),
      ),
    MANIFEST_ERROR,
  );
  const descriptors = Object.getOwnPropertyDescriptors(value);
  for (const key of expected) {
    ensure(
      descriptors[key] !== undefined
        && Object.hasOwn(descriptors[key], 'value')
        && descriptors[key].enumerable === true,
      MANIFEST_ERROR,
    );
  }
}

function stableReadRecordSync(root, record, errorMessage) {
  canonicalRelativePath(record.path);
  ensure(DIGEST_PATTERN.test(record.sha256), errorMessage);
  ensure(
    Number.isSafeInteger(record.byte_length) && record.byte_length >= 0,
    errorMessage,
  );
  ensure(Number.isInteger(FS_CONSTANTS.O_NOFOLLOW), errorMessage);
  ensure(typeof root === 'string' && path.isAbsolute(root), errorMessage);

  const rootMetadata = lstatSync(root);
  ensure(rootMetadata.isDirectory(), errorMessage);
  ensure(!rootMetadata.isSymbolicLink(), errorMessage);
  const rootReal = realpathSync(root);
  const target = path.resolve(rootReal, ...record.path.split('/'));
  ensure(contained(rootReal, target), errorMessage);
  const parent = path.dirname(target);
  const parentReal = realpathSync(parent);
  ensure(parentReal === parent && contained(rootReal, parentReal), errorMessage);

  let descriptor;
  try {
    const before = lstatSync(target);
    ensure(before.isFile() && !before.isSymbolicLink(), errorMessage);
    descriptor = openSync(
      target,
      FS_CONSTANTS.O_RDONLY | FS_CONSTANTS.O_NOFOLLOW,
    );
    const opened = fstatSync(descriptor);
    ensure(sameStableMetadata(before, opened), errorMessage);
    const bytes = readFileSync(descriptor);
    const afterRead = fstatSync(descriptor);
    const finalPath = lstatSync(target);
    ensure(sameStableMetadata(opened, afterRead), errorMessage);
    ensure(sameStableMetadata(afterRead, finalPath), errorMessage);
    ensure(realpathSync(parent) === parentReal, errorMessage);
    ensure(bytes.length === record.byte_length, errorMessage);
    ensure(sha256(bytes) === record.sha256, errorMessage);
    closeSync(descriptor);
    descriptor = undefined;
    return bytes;
  } finally {
    if (descriptor !== undefined) {
      try {
        closeSync(descriptor);
      } catch {
        // The caller receives the fixed identity error from the failed read.
      }
    }
  }
}

function descriptorFor(archiveId) {
  ensure(typeof archiveId === 'string', MANIFEST_ERROR);
  const descriptor = ARCHIVED_RED_DESCRIPTORS.find(
    ({ id }) => id === archiveId,
  );
  ensure(descriptor !== undefined, MANIFEST_ERROR);
  return descriptor;
}

function expectedDirectories(records) {
  const directories = new Set();
  for (const { path: recordPath } of records) {
    const segments = recordPath.split('/');
    segments.pop();
    while (segments.length > 0) {
      directories.add(segments.join('/'));
      segments.pop();
    }
  }
  return [...directories].sort();
}

function assertNoPrefixCollisions(paths) {
  for (let index = 0; index < paths.length; index += 1) {
    for (let other = index + 1; other < paths.length; other += 1) {
      ensure(!paths[other].startsWith(`${paths[index]}/`), MANIFEST_ERROR);
    }
  }
}

function loadManifestSync(packageRoot, archiveId) {
  const descriptor = descriptorFor(archiveId);
  const bytes = stableReadRecordSync(
    packageRoot,
    descriptor.manifest,
    MANIFEST_ERROR,
  );
  const manifest = JSON.parse(bytes.toString('utf8'));
  ensure(
    manifest !== null
      && typeof manifest === 'object'
      && !Array.isArray(manifest),
    MANIFEST_ERROR,
  );
  ensure(
    manifest.evidence_version === descriptor.evidence_version,
    MANIFEST_ERROR,
  );
  ensure(manifest.status === descriptor.status, MANIFEST_ERROR);
  ensure(manifest.entrypoint === descriptor.entrypoint, MANIFEST_ERROR);
  ensure(
    Array.isArray(manifest.files)
      && manifest.files.length === descriptor.file_count,
    MANIFEST_ERROR,
  );
  const records = manifest.files.map((record) => {
    exactOwnDataKeys(record, ['path', 'sha256', 'byte_length']);
    canonicalRelativePath(record.path);
    ensure(DIGEST_PATTERN.test(record.sha256), MANIFEST_ERROR);
    ensure(
      Number.isSafeInteger(record.byte_length) && record.byte_length >= 0,
      MANIFEST_ERROR,
    );
    return {
      path: record.path,
      sha256: record.sha256,
      byte_length: record.byte_length,
    };
  });
  const paths = records.map(({ path: recordPath }) => recordPath);
  ensure(
    JSON.stringify(paths) === JSON.stringify([...paths].sort()),
    MANIFEST_ERROR,
  );
  ensure(new Set(paths).size === paths.length, MANIFEST_ERROR);
  assertNoPrefixCollisions(paths);
  ensure(paths.includes(descriptor.entrypoint), MANIFEST_ERROR);
  return {
    archive_id: archiveId,
    descriptor,
    manifest,
    records,
    manifest_sha256: sha256(bytes),
    manifest_byte_length: bytes.length,
    expected_directories: expectedDirectories(records),
  };
}

function treeBelowSync(root, current = '') {
  const files = [];
  const directories = [];
  const directory = path.join(
    root,
    ...(current === '' ? [] : current.split('/')),
  );
  const metadata = lstatSync(directory);
  ensure(metadata.isDirectory() && !metadata.isSymbolicLink(), TREE_ERROR);
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const relative = current === '' ? entry.name : `${current}/${entry.name}`;
    const target = path.join(root, ...relative.split('/'));
    const targetMetadata = lstatSync(target);
    ensure(!targetMetadata.isSymbolicLink(), TREE_ERROR);
    if (entry.isDirectory() && targetMetadata.isDirectory()) {
      directories.push(relative);
      const nested = treeBelowSync(root, relative);
      directories.push(...nested.directories);
      files.push(...nested.files);
    } else if (entry.isFile() && targetMetadata.isFile()) {
      files.push(relative);
    } else {
      throw new Error(TREE_ERROR);
    }
  }
  return {
    files: files.sort(),
    directories: directories.sort(),
  };
}

export function loadV44ArchiveManifestSync(packageRoot, archiveId) {
  try {
    return loadManifestSync(packageRoot, archiveId);
  } catch {
    throw new Error(MANIFEST_ERROR);
  }
}

export async function loadV44ArchiveManifest(packageRoot, archiveId) {
  return loadV44ArchiveManifestSync(packageRoot, archiveId);
}

export function verifyV44CopiedTreeSync(
  packageRoot,
  archiveId,
  copiedRoot,
) {
  try {
    ensure(
      typeof packageRoot === 'string' && path.isAbsolute(packageRoot),
      TREE_ERROR,
    );
    ensure(
      typeof copiedRoot === 'string' && path.isAbsolute(copiedRoot),
      TREE_ERROR,
    );
    const loaded = loadManifestSync(packageRoot, archiveId);
    const packageMetadata = lstatSync(packageRoot);
    const copiedMetadata = lstatSync(copiedRoot);
    ensure(
      packageMetadata.isDirectory()
        && !packageMetadata.isSymbolicLink()
        && copiedMetadata.isDirectory()
        && !copiedMetadata.isSymbolicLink(),
      TREE_ERROR,
    );
    const packageReal = realpathSync(packageRoot);
    const copiedReal = realpathSync(copiedRoot);
    ensure(!contained(packageReal, copiedReal), TREE_ERROR);
    const tree = treeBelowSync(copiedReal);
    const paths = loaded.records.map(({ path: recordPath }) => recordPath);
    ensure(JSON.stringify(tree.files) === JSON.stringify(paths), TREE_ERROR);
    ensure(
      JSON.stringify(tree.directories)
        === JSON.stringify(loaded.expected_directories),
      TREE_ERROR,
    );
    for (const record of loaded.records) {
      stableReadRecordSync(copiedReal, record, TREE_ERROR);
    }
    const finalRoot = lstatSync(copiedRoot);
    ensure(sameStableMetadata(copiedMetadata, finalRoot), TREE_ERROR);
    ensure(realpathSync(copiedRoot) === copiedReal, TREE_ERROR);
    return {
      archive_id: archiveId,
      manifest_sha256: loaded.manifest_sha256,
      manifest_byte_length: loaded.manifest_byte_length,
      file_count: tree.files.length,
      files: tree.files,
      directories: tree.directories,
      root_realpath: copiedReal,
    };
  } catch {
    throw new Error(TREE_ERROR);
  }
}

export async function verifyV44CopiedTree(
  packageRoot,
  archiveId,
  copiedRoot,
) {
  return verifyV44CopiedTreeSync(packageRoot, archiveId, copiedRoot);
}
