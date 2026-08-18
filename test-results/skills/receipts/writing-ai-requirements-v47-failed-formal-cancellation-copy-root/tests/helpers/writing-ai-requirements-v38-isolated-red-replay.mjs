import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { constants as FS_CONSTANTS } from 'node:fs';
import {
  lstat,
  mkdir,
  mkdtemp,
  open,
  readFile,
  readdir,
  realpath,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

export const V37_ARCHIVE_ROOT =
  'test-results/skills/snapshots/'
  + 'writing-ai-requirements-v37-production-red-closure';
export const V37_MANIFEST_RECORD = Object.freeze({
  path:
    'test-results/skills/'
    + 'writing-ai-requirements-v37-production-red-replay-manifest.json',
  sha256:
    'sha256:117da9463ced35228cac2b2449a875725f31885f4b5a359af934444e452dd5af',
  byte_length: 4257,
});
export const V37_FINAL_SEAL_RECORD = Object.freeze({
  path:
    'test-results/skills/'
    + 'writing-ai-requirements-v38-v37-final-seal.json',
  sha256:
    'sha256:096c81ee1f2bdb10ce5fb542d28c6b86142b89ea322fc65abb5a0294375ee383',
  byte_length: 13313,
});

const EXPECTED_ENTRYPOINT =
  'tests/contracts/'
  + 'writing-ai-requirements-v37-fixed-policy-errors.test.mjs';
const EXPECTED_COUNTS = Object.freeze({
  tests: 20,
  pass: 1,
  fail: 19,
  skipped: 0,
  todo: 0,
});
const EXPECTED_PASSING = Object.freeze([
  'the ordinary current policy remains a valid control',
]);
const DIGEST_PATTERN = /^sha256:[0-9a-f]{64}$/;

function ensure(condition, message) {
  if (!condition) throw new Error(message);
}

function isPlainObject(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function exactOwnKeys(value, expected, label) {
  ensure(isPlainObject(value), `${label} must be a plain object`);
  const actual = Reflect.ownKeys(value);
  ensure(
    actual.every((key) => typeof key === 'string'),
    `${label} cannot contain symbol keys`,
  );
  ensure(
    actual.length === expected.length
      && [...actual].sort().every(
        (key, index) => key === [...expected].sort()[index],
      ),
    `${label} keys do not match`,
  );
}

export function assertCanonicalRelativePath(value, label = 'path') {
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
  assertCanonicalRelativePath(record.path, label);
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

async function treeBelow(root, current = '') {
  const files = [];
  const directories = [];
  const directory = path.join(root, ...(
    current === '' ? [] : current.split('/')
  ));
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const relative = current === ''
      ? entry.name
      : `${current}/${entry.name}`;
    if (entry.isSymbolicLink()) {
      throw new Error(`archive tree contains a symlink: ${relative}`);
    }
    if (entry.isDirectory()) {
      directories.push(relative);
      const nested = await treeBelow(root, relative);
      directories.push(...nested.directories);
      files.push(...nested.files);
    } else if (entry.isFile()) {
      files.push(relative);
    } else {
      throw new Error(`archive tree contains a non-regular entry: ${relative}`);
    }
  }
  return {
    files: files.sort(),
    directories: directories.sort(),
  };
}

function expectedDirectories(recordedPaths) {
  const directories = new Set();
  for (const recordedPath of recordedPaths) {
    const segments = recordedPath.split('/');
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
      ensure(
        !paths[other].startsWith(`${paths[index]}/`),
        'manifest file paths contain a prefix collision',
      );
    }
  }
}

function importSpecifiers(source) {
  const found = [];
  const patterns = [
    /\bfrom\s*(['"])([^'"\r\n]+)\1/g,
    /^\s*import\s*(['"])([^'"\r\n]+)\1/gm,
    /\bimport\s*\(\s*(['"])([^'"\r\n]+)\1\s*\)/g,
  ];
  for (const pattern of patterns) {
    for (const match of source.matchAll(pattern)) found.push(match[2]);
  }
  return found;
}

function resolveImport(importer, specifier) {
  ensure(
    specifier.startsWith('./') || specifier.startsWith('../'),
    `non-node import is not relative in ${importer}`,
  );
  const resolved = path.posix.normalize(path.posix.join(
    path.posix.dirname(importer),
    specifier,
  ));
  assertCanonicalRelativePath(resolved, `resolved import from ${importer}`);
  return resolved;
}

function validateImportClosure(manifest, buffers, recordedSet) {
  const closure = manifest.relative_import_closure;
  ensure(isPlainObject(closure), 'relative_import_closure must be an object');
  const modulePaths = [...recordedSet]
    .filter((recordedPath) => recordedPath.endsWith('.mjs'))
    .sort();
  const importerPaths = Object.keys(closure).sort();
  ensure(
    JSON.stringify(importerPaths) === JSON.stringify(modulePaths),
    'relative_import_closure keys do not equal recorded modules',
  );

  for (const importer of modulePaths) {
    const declared = closure[importer];
    ensure(Array.isArray(declared), `import edges must be an array: ${importer}`);
    ensure(
      declared.every((target) => typeof target === 'string'),
      `import edge is not a string: ${importer}`,
    );
    ensure(
      new Set(declared).size === declared.length,
      `duplicate import edge: ${importer}`,
    );
    const declaredSorted = [...declared].sort();
    for (const target of declaredSorted) {
      assertCanonicalRelativePath(target, `import target from ${importer}`);
      ensure(recordedSet.has(target), `unrecorded import target from ${importer}`);
      ensure(target.endsWith('.mjs'), `non-module import target from ${importer}`);
    }

    const source = buffers.get(importer).toString('utf8');
    const actual = [];
    for (const specifier of importSpecifiers(source)) {
      if (specifier.startsWith('node:')) continue;
      ensure(
        !path.posix.isAbsolute(specifier)
          && !specifier.startsWith('file:')
          && !specifier.includes('\\'),
        `unsafe import specifier in ${importer}`,
      );
      actual.push(resolveImport(importer, specifier));
    }
    ensure(
      new Set(actual).size === actual.length,
      `duplicate source import edge: ${importer}`,
    );
    ensure(
      JSON.stringify(actual.sort()) === JSON.stringify(declaredSorted),
      `relative import closure mismatch: ${importer}`,
    );
  }
}

function validateManifestShape(manifest) {
  ensure(isPlainObject(manifest), 'manifest must be a plain object');
  ensure(manifest.evidence_version === 37, 'manifest version is not v37');
  ensure(
    manifest.status === 'immutable_preproduction_fixed_error_red_closure',
    'manifest status is invalid',
  );
  ensure(manifest.archive_root === V37_ARCHIVE_ROOT, 'archive root is invalid');
  ensure(manifest.entrypoint === EXPECTED_ENTRYPOINT, 'entrypoint is invalid');
  ensure(isPlainObject(manifest.expected), 'expected counts are invalid');
  for (const [field, value] of Object.entries(EXPECTED_COUNTS)) {
    ensure(manifest.expected[field] === value, `unexpected ${field} count`);
  }
  ensure(
    JSON.stringify(manifest.expected.passing_subtests)
      === JSON.stringify(EXPECTED_PASSING),
    'passing subtests are invalid',
  );
  ensure(
    Array.isArray(manifest.expected.failing_subtests)
      && manifest.expected.failing_subtests.length === 19
      && new Set(manifest.expected.failing_subtests).size === 19
      && manifest.expected.failing_subtests.every(
        (name) => typeof name === 'string' && name.length > 0,
      ),
    'failing subtests are invalid',
  );
  ensure(Array.isArray(manifest.files), 'manifest files are invalid');
  ensure(manifest.files.length === 7, 'manifest must bind seven files');
}

export async function loadSealedV37Manifest(packageRoot) {
  const bytes = await stableReadBelow(
    packageRoot,
    V37_MANIFEST_RECORD,
    'sealed v37 archive manifest',
  );
  return {
    bytes,
    manifest: JSON.parse(bytes.toString('utf8')),
  };
}

export async function verifyV37FinalSeal(packageRoot) {
  const sealBytes = await stableReadBelow(
    packageRoot,
    V37_FINAL_SEAL_RECORD,
    'v37 final seal',
  );
  const seal = JSON.parse(sealBytes.toString('utf8'));
  ensure(seal.evidence_version === 38, 'seal evidence version is invalid');
  ensure(
    seal.status === 'v37_final_seal_before_append_only_v38',
    'seal status is invalid',
  );
  ensure(seal.selection?.unique_files === 62, 'seal file count is invalid');
  ensure(Array.isArray(seal.files), 'seal files are invalid');
  ensure(seal.files.length === 62, 'seal must bind 62 files');
  const paths = seal.files.map((record) => record.path);
  ensure(new Set(paths).size === paths.length, 'seal contains duplicate paths');
  ensure(
    JSON.stringify(paths) === JSON.stringify([...paths].sort()),
    'seal paths are not sorted',
  );
  await Promise.all(
    seal.files.map((record) => stableReadBelow(packageRoot, record, record.path)),
  );
  return {
    files: seal.files.length,
    seal_sha256: sha256(sealBytes),
    paths,
  };
}

export async function validateArchivedRedClosure({
  archiveRoot,
  manifest,
}) {
  validateManifestShape(manifest);
  const archiveRootMetadata = await lstat(archiveRoot);
  ensure(archiveRootMetadata.isDirectory(), 'archive root is not a directory');
  ensure(!archiveRootMetadata.isSymbolicLink(), 'archive root is a symlink');

  const records = [];
  for (const record of manifest.files) {
    exactOwnKeys(record, ['path', 'sha256', 'byte_length'], 'file record');
    assertCanonicalRelativePath(record.path, 'manifest file path');
    ensure(DIGEST_PATTERN.test(record.sha256), 'manifest digest is invalid');
    ensure(
      Number.isSafeInteger(record.byte_length) && record.byte_length >= 0,
      'manifest byte length is invalid',
    );
    records.push(record);
  }
  const recordedPaths = records.map((record) => record.path);
  ensure(
    JSON.stringify(recordedPaths)
      === JSON.stringify([...recordedPaths].sort()),
    'manifest file paths are not sorted',
  );
  ensure(
    new Set(recordedPaths).size === recordedPaths.length,
    'manifest contains duplicate file paths',
  );
  assertNoPrefixCollisions(recordedPaths);
  ensure(recordedPaths.includes(manifest.entrypoint), 'entrypoint is unrecorded');

  const tree = await treeBelow(archiveRoot);
  ensure(
    JSON.stringify(tree.files) === JSON.stringify(recordedPaths),
    'archive regular-file tree does not equal manifest files',
  );
  ensure(
    JSON.stringify(tree.directories)
      === JSON.stringify(expectedDirectories(recordedPaths)),
    'archive directory tree does not equal manifest parents',
  );

  const buffers = new Map();
  for (const record of records) {
    buffers.set(
      record.path,
      await stableReadBelow(archiveRoot, record, record.path),
    );
  }
  const recordedSet = new Set(recordedPaths);
  validateImportClosure(manifest, buffers, recordedSet);
  return {
    manifest,
    buffers,
    recordedPaths,
    directories: tree.directories,
  };
}

function tapNames(output, marker) {
  return [
    ...output.matchAll(new RegExp(`^${marker} \\d+ - (.+)$`, 'gm')),
  ].map((match) => match[1]);
}

function assertExactReplay(replay, expected) {
  ensure(replay.status === 1, `nested RED exit was ${replay.status}`);
  ensure(replay.signal === null, 'nested RED terminated by signal');
  ensure(replay.stderr === '', 'nested RED wrote stderr');
  ensure(!/ERR_MODULE_NOT_FOUND/.test(replay.stdout), 'nested RED lost a module');
  for (const [field, value] of Object.entries(EXPECTED_COUNTS)) {
    ensure(
      new RegExp(`^# ${field} ${value}$`, 'm').test(replay.stdout),
      `nested RED ${field} count mismatch`,
    );
  }
  ensure(
    JSON.stringify(tapNames(replay.stdout, 'ok'))
      === JSON.stringify(expected.passing_subtests),
    'nested RED passing subtests mismatch',
  );
  ensure(
    JSON.stringify(tapNames(replay.stdout, 'not ok'))
      === JSON.stringify(expected.failing_subtests),
    'nested RED failing subtests mismatch',
  );
}

export async function replayArchivedRedInIsolation(packageRoot) {
  const { manifest } = await loadSealedV37Manifest(packageRoot);
  const archiveRoot = path.join(
    packageRoot,
    ...V37_ARCHIVE_ROOT.split('/'),
  );
  const validated = await validateArchivedRedClosure({
    archiveRoot,
    manifest,
  });
  const temporaryRoot = await mkdtemp(path.join(
    os.tmpdir(),
    'ai-sdlc-v38-v37-red-',
  ));
  let replay;
  let copiedTree;
  try {
    ensure(
      !contained(packageRoot, temporaryRoot),
      'temporary replay root is inside the workspace',
    );
    for (const recordedPath of validated.recordedPaths) {
      const target = path.join(
        temporaryRoot,
        ...recordedPath.split('/'),
      );
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(target, validated.buffers.get(recordedPath), {
        flag: 'wx',
      });
    }
    copiedTree = await treeBelow(temporaryRoot);
    ensure(
      JSON.stringify(copiedTree.files)
        === JSON.stringify(validated.recordedPaths),
      'temporary replay copied unexpected files',
    );
    ensure(
      JSON.stringify(copiedTree.directories)
        === JSON.stringify(expectedDirectories(validated.recordedPaths)),
      'temporary replay copied unexpected directories',
    );

    const {
      NODE_TEST_CONTEXT: _nodeTestContext,
      NODE_PATH: _nodePath,
      INIT_CWD: _initCwd,
      ...safeEnv
    } = process.env;
    replay = spawnSync(
      process.execPath,
      ['--test', '--test-reporter=tap', manifest.entrypoint],
      {
        cwd: temporaryRoot,
        encoding: 'utf8',
        env: {
          ...safeEnv,
          PWD: temporaryRoot,
        },
        maxBuffer: 3 * 1024 * 1024,
      },
    );
    assertExactReplay(replay, manifest.expected);
    return {
      temporaryRoot,
      copied_paths: copiedTree.files,
      copied_directories: copiedTree.directories,
      spawn_cwd: temporaryRoot,
      workspace_archive_cwd: false,
      current_v37_policy_copied: copiedTree.files.includes(
        'policies/requirements-label-policy-v37.json',
      ),
      counts: { ...EXPECTED_COUNTS },
      passing_subtests: tapNames(replay.stdout, 'ok'),
      failing_subtests: tapNames(replay.stdout, 'not ok'),
    };
  } finally {
    await rm(temporaryRoot, { recursive: true, force: true });
  }
}

export async function pathIsAbsent(target) {
  return stat(target).then(
    () => false,
    (error) => {
      if (error?.code === 'ENOENT') return true;
      throw error;
    },
  );
}

export async function readManifestForMutation(packageRoot) {
  const { manifest } = await loadSealedV37Manifest(packageRoot);
  return structuredClone(manifest);
}

export async function materializeValidatedArchive({
  archiveRoot,
  manifest,
  destination,
}) {
  const validated = await validateArchivedRedClosure({
    archiveRoot,
    manifest,
  });
  await mkdir(destination, { recursive: true });
  for (const recordedPath of validated.recordedPaths) {
    const target = path.join(destination, ...recordedPath.split('/'));
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, validated.buffers.get(recordedPath), {
      flag: 'wx',
    });
  }
  return validated.recordedPaths;
}

export async function readUtf8(relative, packageRoot) {
  return readFile(path.join(packageRoot, relative), 'utf8');
}
