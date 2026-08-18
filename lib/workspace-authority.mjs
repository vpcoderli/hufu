import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import {
  lstat,
  open,
  readdir,
  realpath,
} from 'node:fs/promises';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';

const AUTHORITY_KEYS = Object.freeze([
  'authority_version', 'authorized_paths', 'authorized_sources_initial',
  'protected_tree_sha256', 'protected_entry_count',
]);
const HASH_PATTERN = /^sha256:[a-f0-9]{64}$/;

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function exactKeys(value, expected, label) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError(`${label} must be an object`);
  }
  const keys = Object.keys(value);
  if (!isDeepStrictEqual(keys, expected)) throw new Error(`${label} has an invalid closed shape`);
}

function safePath(value, label) {
  if (
    typeof value !== 'string'
    || value.length === 0
    || value.startsWith('/')
    || value.includes('\\')
    || value.split('/').some((part) => part === '' || part === '.' || part === '..')
    || path.posix.normalize(value) !== value
  ) throw new Error(`${label} must be a safe repository-relative POSIX path`);
}

function assertAuthorizedSources(observations, authorizedPaths) {
  if (!Array.isArray(observations)) {
    throw new Error('Workspace authority initial sources must be an array');
  }
  const observedPaths = [];
  for (const observation of observations) {
    exactKeys(
      observation,
      ['path', 'state', 'sha256'],
      'Workspace authority initial source',
    );
    safePath(observation.path, 'Workspace authority initial source path');
    if (
      !['present', 'absent'].includes(observation.state)
      || (observation.state === 'present' && !HASH_PATTERN.test(observation.sha256))
      || (observation.state === 'absent' && observation.sha256 !== null)
    ) throw new Error('Workspace authority initial source state is invalid');
    observedPaths.push(observation.path);
  }
  if (!isDeepStrictEqual(observedPaths, authorizedPaths)) {
    throw new Error('Workspace authority initial sources do not bind authorized_paths');
  }
}

function withinRoot(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative === '' || (
    relative !== '..'
    && !relative.startsWith(`..${path.sep}`)
    && !path.isAbsolute(relative)
  );
}

function sameStat(left, right) {
  return [
    'dev', 'ino', 'mode', 'nlink', 'uid', 'gid', 'rdev', 'size',
    'mtimeNs', 'ctimeNs',
  ].every((field) => left[field] === right[field]);
}

async function stableFileEntry(physicalRoot, absolutePath, relativePath) {
  const resolved = await realpath(absolutePath);
  if (!withinRoot(physicalRoot, resolved)) {
    throw new Error(`Workspace file resolves outside project root: ${relativePath}`);
  }
  const handle = await open(resolved, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    const before = await handle.stat({ bigint: true });
    if (!before.isFile()) throw new Error(`Workspace entry is not a regular file: ${relativePath}`);
    const bytes = await handle.readFile();
    const after = await handle.stat({ bigint: true });
    if (!sameStat(before, after) || await realpath(absolutePath) !== resolved) {
      throw new Error(`Workspace file changed during observation: ${relativePath}`);
    }
    return { path: relativePath, kind: 'file', sha256: sha256(bytes) };
  } finally {
    await handle.close();
  }
}

async function protectedEntries(physicalRoot, authorizedPaths) {
  const entries = [];
  const visit = async (absoluteDirectory, relativeDirectory = '') => {
    const names = await readdir(absoluteDirectory);
    names.sort();
    for (const name of names) {
      if (relativeDirectory === '' && name === '.ai-sdlc') continue;
      const relativePath = relativeDirectory === '' ? name : `${relativeDirectory}/${name}`;
      if (authorizedPaths.has(relativePath)) continue;
      const absolutePath = path.join(absoluteDirectory, name);
      const information = await lstat(absolutePath, { bigint: true });
      if (information.isDirectory()) {
        await visit(absolutePath, relativePath);
      } else if (information.isFile()) {
        entries.push(await stableFileEntry(physicalRoot, absolutePath, relativePath));
      } else if (information.isSymbolicLink()) {
        throw new Error(`Workspace protected symlink is forbidden: ${relativePath}`);
      } else {
        throw new Error(`Workspace contains an unsupported entry: ${relativePath}`);
      }
    }
  };
  await visit(physicalRoot);
  entries.sort((left, right) => left.path.localeCompare(right.path));
  return entries;
}

async function stableProtectedSnapshot(physicalRoot, authorizedPaths) {
  const first = await protectedEntries(physicalRoot, authorizedPaths);
  const second = await protectedEntries(physicalRoot, authorizedPaths);
  if (!isDeepStrictEqual(first, second)) {
    throw new Error('Workspace protected tree changed during observation');
  }
  return {
    protected_tree_sha256: sha256(Buffer.from(JSON.stringify(first))),
    protected_entry_count: first.length,
  };
}

export function assertWorkspaceAuthority(authority, expectedAuthorizedPaths) {
  exactKeys(authority, AUTHORITY_KEYS, 'Workspace authority');
  if (authority.authority_version !== 'ai-sdlc/workspace-authority/1') {
    throw new Error('Workspace authority version is invalid');
  }
  if (
    !Array.isArray(authority.authorized_paths)
    || authority.authorized_paths.some((value) => typeof value !== 'string')
    || new Set(authority.authorized_paths).size !== authority.authorized_paths.length
  ) throw new Error('Workspace authority authorized_paths is invalid');
  authority.authorized_paths.forEach((value) => safePath(value, 'Workspace authorized path'));
  if (!isDeepStrictEqual(
    authority.authorized_paths,
    [...authority.authorized_paths].sort(),
  )) throw new Error('Workspace authority authorized_paths is not stable');
  assertAuthorizedSources(
    authority.authorized_sources_initial,
    authority.authorized_paths,
  );
  if (!HASH_PATTERN.test(authority.protected_tree_sha256)) {
    throw new Error('Workspace authority protected tree hash is invalid');
  }
  if (!Number.isSafeInteger(authority.protected_entry_count) || authority.protected_entry_count < 0) {
    throw new Error('Workspace authority protected entry count is invalid');
  }
  if (expectedAuthorizedPaths !== undefined && !isDeepStrictEqual(
    authority.authorized_paths,
    [...expectedAuthorizedPaths].sort(),
  )) throw new Error('Workspace authority does not equal exact Plan authorized writes');
  return authority;
}

export async function createWorkspaceAuthority({ root, authorizedPaths }) {
  if (!Array.isArray(authorizedPaths) || authorizedPaths.length === 0) {
    throw new Error('Workspace authority requires authorized write paths');
  }
  const stablePaths = [...new Set(authorizedPaths)].sort();
  stablePaths.forEach((value) => safePath(value, 'Workspace authorized path'));
  const physicalRoot = await realpath(path.resolve(root));
  const authorizedSourcesFirst = await observeAuthorizedWorkspacePaths(
    physicalRoot,
    stablePaths,
  );
  const protectedSnapshot = await stableProtectedSnapshot(
    physicalRoot,
    new Set(stablePaths),
  );
  const authorizedSourcesInitial = await observeAuthorizedWorkspacePaths(
    physicalRoot,
    stablePaths,
  );
  if (!isDeepStrictEqual(authorizedSourcesFirst, authorizedSourcesInitial)) {
    throw new Error('Workspace authorized sources changed during observation');
  }
  return Object.freeze({
    authority_version: 'ai-sdlc/workspace-authority/1',
    authorized_paths: Object.freeze(stablePaths),
    authorized_sources_initial: Object.freeze(
      authorizedSourcesInitial.map((entry) => Object.freeze({ ...entry })),
    ),
    ...protectedSnapshot,
  });
}

export async function assertWorkspaceAuthorityCurrent(root, authority) {
  assertWorkspaceAuthority(authority);
  const physicalRoot = await realpath(path.resolve(root));
  const current = await stableProtectedSnapshot(
    physicalRoot,
    new Set(authority.authorized_paths),
  );
  if (
    current.protected_tree_sha256 !== authority.protected_tree_sha256
    || current.protected_entry_count !== authority.protected_entry_count
  ) throw new Error('Workspace contains an out-of-scope file change');
  return authority;
}

export async function observeAuthorizedWorkspacePaths(root, authorizedPaths) {
  if (!Array.isArray(authorizedPaths) || authorizedPaths.length === 0) {
    throw new Error('Authorized workspace observation requires paths');
  }
  const stablePaths = [...authorizedPaths].sort();
  stablePaths.forEach((value) => safePath(value, 'Authorized workspace path'));
  const physicalRoot = await realpath(path.resolve(root));
  const observations = [];
  for (const relativePath of stablePaths) {
    const absolutePath = path.resolve(physicalRoot, ...relativePath.split('/'));
    if (!withinRoot(physicalRoot, absolutePath)) {
      throw new Error(`Authorized workspace path escapes project root: ${relativePath}`);
    }
    try {
      const information = await lstat(absolutePath);
      if (information.isSymbolicLink() || !information.isFile()) {
        throw new Error(`Authorized workspace path is not a regular file: ${relativePath}`);
      }
      const entry = await stableFileEntry(physicalRoot, absolutePath, relativePath);
      observations.push({ path: relativePath, state: 'present', sha256: entry.sha256 });
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error;
      observations.push({ path: relativePath, state: 'absent', sha256: null });
    }
  }
  return Object.freeze(observations.map((entry) => Object.freeze(entry)));
}
