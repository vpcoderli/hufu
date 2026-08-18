import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { constants as FS_CONSTANTS } from 'node:fs';
import {
  lstat,
  mkdir,
  mkdtemp,
  open,
  readdir,
  realpath,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const DIGEST_PATTERN = /^sha256:[0-9a-f]{64}$/;
const SPAWN_TIMEOUT_MS = 10_000;
const SPAWN_MAX_BUFFER = 3 * 1024 * 1024;

export const V38_FINAL_SEAL_RECORD = Object.freeze({
  path: 'test-results/skills/writing-ai-requirements-v39-v38-final-seal.json',
  sha256:
    'sha256:8f9a7008ff4af50886f9bfe9d48cec7e354e5bb531534a3b5c030f8f2f17741b',
  byte_length: 2250,
});

const V37_FINAL_SEAL_RECORD = Object.freeze({
  path: 'test-results/skills/writing-ai-requirements-v38-v37-final-seal.json',
  sha256:
    'sha256:096c81ee1f2bdb10ce5fb542d28c6b86142b89ea322fc65abb5a0294375ee383',
  byte_length: 13313,
});

const V35_PASSING = Object.freeze([
  'v34 evaluator evidence and all ten frozen inputs remain byte-bound',
  'the unmodified current reviewed policy is a valid control',
  'stop with audited explicit forms generates safely',
  'run with audited explicit forms generates safely',
  'plan with audited explicit forms generates safely',
]);

export const ARCHIVED_RED_DESCRIPTORS = Object.freeze([
  Object.freeze({
    id: 'v35-production-red',
    manifest: Object.freeze({
      path:
        'test-results/skills/'
        + 'writing-ai-requirements-v36-v35-red-replay-manifest.json',
      sha256:
        'sha256:6cef9d0e1698d9cde9d7f655c6d7fd9f393dfb59334933f8bbb18b1eb8ab6b70',
      byte_length: 5501,
    }),
    archive_root:
      'test-results/skills/snapshots/'
      + 'writing-ai-requirements-v36-v35-red-closure',
    evidence_version: 36,
    subject_version: 35,
    status: 'independently_replayable_archived_red_closure',
    entrypoint:
      'tests/contracts/'
      + 'writing-ai-requirements-v35-production-red.test.mjs',
    file_count: 21,
    counts: Object.freeze({
      tests: 8,
      pass: 5,
      fail: 3,
      skipped: 0,
      todo: 0,
    }),
    passing_subtests: V35_PASSING,
    failing_subtests: Object.freeze([
      'stop without a complete explicit override is rejected',
      'run without a complete explicit override is rejected',
      'plan without a complete explicit override is rejected',
    ]),
    declared_import_closure: false,
  }),
  Object.freeze({
    id: 'v36-own-key-red',
    manifest: Object.freeze({
      path:
        'test-results/skills/'
        + 'writing-ai-requirements-v36-production-red-replay-manifest.json',
      sha256:
        'sha256:25a8f66ce22ce45af1afcc24d30b1b2ebb81ac8aff0e664b0fbb357f6f6a6fb1',
      byte_length: 2578,
    }),
    archive_root:
      'test-results/skills/snapshots/'
      + 'writing-ai-requirements-v36-production-red-closure',
    evidence_version: 36,
    status: 'immutable_preproduction_own_key_red_closure',
    entrypoint:
      'tests/contracts/'
      + 'writing-ai-requirements-v36-own-key-policy.test.mjs',
    file_count: 6,
    counts: Object.freeze({
      tests: 10,
      pass: 1,
      fail: 9,
      skipped: 0,
      todo: 0,
    }),
    passing_subtests: Object.freeze([
      'the ordinary current policy remains a valid control',
    ]),
    failing_subtests: Object.freeze([
      'a non-enumerable unknown policy-root key is rejected',
      'a symbol policy-root key is rejected',
      'an accessor policy-root field is rejected without invocation',
      'a non-enumerable unknown override-map key is rejected',
      'a symbol override-map key is rejected',
      'an accessor reviewed-base override is rejected without invocation',
      'a non-enumerable unknown single-override key is rejected',
      'a symbol single-override key is rejected',
      'an accessor override field is rejected without invocation',
    ]),
    declared_import_closure: false,
  }),
  Object.freeze({
    id: 'v37-fixed-error-red',
    manifest: Object.freeze({
      path:
        'test-results/skills/'
        + 'writing-ai-requirements-v37-production-red-replay-manifest.json',
      sha256:
        'sha256:117da9463ced35228cac2b2449a875725f31885f4b5a359af934444e452dd5af',
      byte_length: 4257,
    }),
    archive_root:
      'test-results/skills/snapshots/'
      + 'writing-ai-requirements-v37-production-red-closure',
    evidence_version: 37,
    status: 'immutable_preproduction_fixed_error_red_closure',
    entrypoint:
      'tests/contracts/'
      + 'writing-ai-requirements-v37-fixed-policy-errors.test.mjs',
    file_count: 7,
    counts: Object.freeze({
      tests: 20,
      pass: 1,
      fail: 19,
      skipped: 0,
      todo: 0,
    }),
    passing_subtests: Object.freeze([
      'the ordinary current policy remains a valid control',
    ]),
    failing_subtests: Object.freeze([
      'unknown non-enumerable map key is fixed and non-disclosing',
      'map symbol description is fixed and non-disclosing',
      'override map null uses the fixed ordinary-object error',
      'override map array uses the fixed ordinary-object error',
      'override map string primitive uses the fixed ordinary-object error',
      'override map number primitive uses the fixed ordinary-object error',
      'missing map key uses the fixed structural error',
      'extra hostile map key uses the fixed structural error',
      'override-map accessor fails without getter invocation',
      'single override null uses a fixed base-free error',
      'single override array uses a fixed base-free error',
      'single override missing key uses the fixed structural error',
      'single override extra hostile key uses the fixed structural error',
      'single-override accessor fails without getter invocation',
      'root extra hostile key uses the fixed structural error',
      'root missing key uses the fixed structural error',
      'root symbol description is fixed and non-disclosing',
      'root accessor fails without getter invocation',
      'null root uses the fixed ordinary-object error',
    ]),
    declared_import_closure: true,
  }),
]);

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

async function treeBelow(root, current = '') {
  const files = [];
  const directories = [];
  const directory = path.join(root, ...(
    current === '' ? [] : current.split('/')
  ));
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const relative = current === '' ? entry.name : `${current}/${entry.name}`;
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
  canonicalRelativePath(resolved, `resolved import from ${importer}`);
  return resolved;
}

function actualRelativeImports(importer, source, recordedSet) {
  const relative = [];
  for (const specifier of importSpecifiers(source)) {
    if (specifier.startsWith('node:')) continue;
    ensure(
      !path.posix.isAbsolute(specifier)
        && !specifier.startsWith('file:')
        && !specifier.includes('\\'),
      `unsafe import specifier in ${importer}`,
    );
    const resolved = resolveImport(importer, specifier);
    ensure(recordedSet.has(resolved), `unrecorded import target from ${importer}`);
    relative.push(resolved);
  }
  ensure(
    new Set(relative).size === relative.length,
    `duplicate source import edge: ${importer}`,
  );
  return relative.sort();
}

function validateReachableImports(descriptor, manifest, buffers, recordedSet) {
  const visited = new Set();
  const pending = [descriptor.entrypoint];
  while (pending.length > 0) {
    const importer = pending.shift();
    if (visited.has(importer)) continue;
    visited.add(importer);
    ensure(importer.endsWith('.mjs'), `reachable import is not mjs: ${importer}`);
    const targets = actualRelativeImports(
      importer,
      buffers.get(importer).toString('utf8'),
      recordedSet,
    );
    pending.push(...targets);
  }

  if (descriptor.declared_import_closure) {
    ensure(
      isPlainObject(manifest.relative_import_closure),
      'relative_import_closure must be an object',
    );
    const modulePaths = [...recordedSet]
      .filter((recordedPath) => recordedPath.endsWith('.mjs'))
      .sort();
    ensure(
      JSON.stringify(Object.keys(manifest.relative_import_closure).sort())
        === JSON.stringify(modulePaths),
      'relative_import_closure keys do not equal recorded modules',
    );
    for (const importer of modulePaths) {
      const declared = manifest.relative_import_closure[importer];
      ensure(Array.isArray(declared), `import edges must be an array: ${importer}`);
      ensure(
        declared.every((target) => typeof target === 'string')
          && new Set(declared).size === declared.length,
        `invalid declared import edges: ${importer}`,
      );
      for (const target of declared) {
        canonicalRelativePath(target, `declared target from ${importer}`);
        ensure(recordedSet.has(target), `unrecorded declared target: ${importer}`);
      }
      const actual = actualRelativeImports(
        importer,
        buffers.get(importer).toString('utf8'),
        recordedSet,
      );
      ensure(
        JSON.stringify(actual) === JSON.stringify([...declared].sort()),
        `relative import closure mismatch: ${importer}`,
      );
    }
  }
  return [...visited].sort();
}

function validateExpected(descriptor, manifest) {
  ensure(isPlainObject(manifest.expected), 'manifest expected is invalid');
  for (const [field, value] of Object.entries(descriptor.counts)) {
    ensure(manifest.expected[field] === value, `unexpected ${field} count`);
  }
  if (manifest.expected.passing_subtests !== undefined) {
    ensure(
      JSON.stringify(manifest.expected.passing_subtests)
        === JSON.stringify(descriptor.passing_subtests),
      'manifest passing subtests are invalid',
    );
  } else {
    ensure(
      descriptor.id === 'v35-production-red',
      'manifest omits passing subtests',
    );
  }
  ensure(
    JSON.stringify(manifest.expected.failing_subtests)
      === JSON.stringify(descriptor.failing_subtests),
    'manifest failing subtests are invalid',
  );
}

function validateManifestShape(descriptor, manifest) {
  ensure(isPlainObject(manifest), 'manifest must be a plain object');
  ensure(
    manifest.evidence_version === descriptor.evidence_version,
    'manifest evidence version is invalid',
  );
  if (descriptor.subject_version !== undefined) {
    ensure(
      manifest.subject_version === descriptor.subject_version,
      'manifest subject version is invalid',
    );
  }
  ensure(manifest.status === descriptor.status, 'manifest status is invalid');
  ensure(manifest.entrypoint === descriptor.entrypoint, 'entrypoint is invalid');
  if (descriptor.declared_import_closure) {
    ensure(
      manifest.archive_root === descriptor.archive_root,
      'manifest archive root is invalid',
    );
  }
  validateExpected(descriptor, manifest);
  ensure(
    Array.isArray(manifest.files)
      && manifest.files.length === descriptor.file_count,
    'manifest file count is invalid',
  );
}

async function validateArchive(packageRoot, descriptor) {
  const manifestBytes = await stableReadBelow(
    packageRoot,
    descriptor.manifest,
    `${descriptor.id} manifest`,
  );
  const manifest = JSON.parse(manifestBytes.toString('utf8'));
  validateManifestShape(descriptor, manifest);
  const archiveRoot = path.join(
    packageRoot,
    ...descriptor.archive_root.split('/'),
  );
  const rootMetadata = await lstat(archiveRoot);
  ensure(rootMetadata.isDirectory(), `${descriptor.id} root is not a directory`);
  ensure(!rootMetadata.isSymbolicLink(), `${descriptor.id} root is a symlink`);

  const records = [];
  for (const record of manifest.files) {
    exactOwnKeys(record, ['path', 'sha256', 'byte_length'], 'file record');
    canonicalRelativePath(record.path, 'manifest file path');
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
  ensure(recordedPaths.includes(descriptor.entrypoint), 'entrypoint is unrecorded');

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
  const reachableModules = validateReachableImports(
    descriptor,
    manifest,
    buffers,
    new Set(recordedPaths),
  );
  return {
    descriptor,
    manifest,
    buffers,
    recordedPaths,
    directories: tree.directories,
    reachableModules,
  };
}

async function verifySeal(packageRoot, record, {
  evidenceVersion,
  status,
  fileCount,
}) {
  const bytes = await stableReadBelow(packageRoot, record, status);
  const seal = JSON.parse(bytes.toString('utf8'));
  ensure(seal.evidence_version === evidenceVersion, 'seal version is invalid');
  ensure(seal.status === status, 'seal status is invalid');
  ensure(seal.selection?.unique_files === fileCount, 'seal count is invalid');
  ensure(Array.isArray(seal.files), 'seal files are invalid');
  ensure(seal.files.length === fileCount, 'seal file count does not match');
  const paths = seal.files.map((file) => file.path);
  ensure(new Set(paths).size === paths.length, 'seal has duplicate paths');
  ensure(
    JSON.stringify(paths) === JSON.stringify([...paths].sort()),
    'seal paths are not sorted',
  );
  await Promise.all(
    seal.files.map((file) => stableReadBelow(packageRoot, file, file.path)),
  );
  return { bytes, seal, paths };
}

export async function verifyV39PredecessorSeals(packageRoot) {
  const v38 = await verifySeal(packageRoot, V38_FINAL_SEAL_RECORD, {
    evidenceVersion: 39,
    status: 'v38_final_seal_before_append_only_v39',
    fileCount: 8,
  });
  ensure(
    v38.seal.predecessor_chain?.v37_final_seal_sha256
      === V37_FINAL_SEAL_RECORD.sha256,
    'v38 seal predecessor digest is invalid',
  );
  ensure(
    v38.seal.predecessor_chain?.v37_sealed_files === 62,
    'v38 seal predecessor count is invalid',
  );
  const v37 = await verifySeal(packageRoot, V37_FINAL_SEAL_RECORD, {
    evidenceVersion: 38,
    status: 'v37_final_seal_before_append_only_v38',
    fileCount: 62,
  });
  return {
    v38: {
      files: v38.paths.length,
      sha256: sha256(v38.bytes),
    },
    v37: {
      files: v37.paths.length,
      sha256: sha256(v37.bytes),
    },
  };
}

export function buildSealedNodeEnvironment(cwd) {
  ensure(path.isAbsolute(cwd), 'spawn cwd must be absolute');
  return Object.freeze({
    PATH: path.dirname(process.execPath),
    LANG: 'C',
    LC_ALL: 'C',
    TZ: 'UTC',
    PWD: cwd,
  });
}

function tapNames(output, marker) {
  return [
    ...output.matchAll(new RegExp(`^${marker} \\d+ - (.+)$`, 'gm')),
  ].map((match) => match[1]);
}

function assertExactTap(output, expected) {
  ensure(typeof output === 'string', 'nested RED stdout is not text');
  ensure(output.startsWith('TAP version 13\n'), 'nested RED lacks TAP header');
  ensure(!output.includes('\0'), 'nested RED contains a null byte');
  ensure(
    (output.match(/^TAP version 13$/gm) ?? []).length === 1,
    'nested RED has multiple TAP headers',
  );
  const allowedTopLevel = [
    /^TAP version 13$/,
    /^# Subtest: .+$/,
    /^(?:ok|not ok) \d+ - .+$/,
    /^1\.\.\d+$/,
    /^# (?:tests|suites|pass|fail|cancelled|skipped|todo) \d+$/,
    /^# duration_ms [0-9]+(?:\.[0-9]+)?$/,
  ];
  for (const line of output.split('\n')) {
    if (line === '' || line.startsWith(' ')) continue;
    ensure(
      allowedTopLevel.some((pattern) => pattern.test(line)),
      `nested RED TAP contains top-level pollution: ${line}`,
    );
  }
  const trailer = [
    `1\\.\\.${expected.counts.tests}`,
    `# tests ${expected.counts.tests}`,
    '# suites 0',
    `# pass ${expected.counts.pass}`,
    `# fail ${expected.counts.fail}`,
    '# cancelled 0',
    `# skipped ${expected.counts.skipped}`,
    `# todo ${expected.counts.todo}`,
    '# duration_ms [0-9]+(?:\\.[0-9]+)?',
    '',
  ].join('\\n');
  ensure(
    new RegExp(`${trailer}$`).test(output),
    'nested RED TAP trailer is incomplete or polluted',
  );
  for (const [field, value] of Object.entries(expected.counts)) {
    ensure(
      new RegExp(`^# ${field} ${value}$`, 'm').test(output),
      `nested RED ${field} count mismatch`,
    );
  }
  const passing = tapNames(output, 'ok');
  const failing = tapNames(output, 'not ok');
  const declaredSubtests = [
    ...output.matchAll(/^# Subtest: (.+)$/gm),
  ].map((match) => match[1]);
  ensure(
    passing.length + failing.length === expected.counts.tests,
    'nested RED top-level result count mismatch',
  );
  ensure(
    declaredSubtests.length === expected.counts.tests
      && JSON.stringify([...declaredSubtests].sort())
        === JSON.stringify([
          ...expected.passing_subtests,
          ...expected.failing_subtests,
        ].sort()),
    'nested RED declared subtests mismatch',
  );
  ensure(
    JSON.stringify(passing) === JSON.stringify(expected.passing_subtests),
    'nested RED passing subtests mismatch',
  );
  ensure(
    JSON.stringify(failing) === JSON.stringify(expected.failing_subtests),
    'nested RED failing subtests mismatch',
  );
}

export function spawnVerifiedNodeTest({
  cwd,
  entrypoint,
  expected,
  spawnImpl = spawnSync,
}) {
  ensure(path.isAbsolute(cwd), 'spawn cwd must be absolute');
  canonicalRelativePath(entrypoint, 'spawn entrypoint');
  ensure(isPlainObject(expected), 'spawn expected result is invalid');
  const executable = process.execPath;
  const args = ['--test', '--test-reporter=tap', entrypoint];
  const options = {
    cwd,
    encoding: 'utf8',
    env: buildSealedNodeEnvironment(cwd),
    timeout: SPAWN_TIMEOUT_MS,
    maxBuffer: SPAWN_MAX_BUFFER,
    windowsHide: true,
  };
  const replay = spawnImpl(executable, args, options);
  ensure(isPlainObject(replay), 'nested RED spawn returned no result');
  if (replay.error !== undefined) {
    const code = replay.error?.code ?? replay.error?.name ?? 'unknown';
    throw new Error(`nested RED spawn failed: ${code}`);
  }
  ensure(replay.signal === null, `nested RED terminated by signal: ${replay.signal}`);
  ensure(replay.status === 1, `nested RED exit was ${replay.status}`);
  ensure(replay.stderr === '', 'nested RED wrote stderr');
  assertExactTap(replay.stdout, expected);
  return {
    executable,
    args,
    cwd,
    environment_keys: Object.keys(options.env),
    timeout_ms: options.timeout,
    max_buffer: options.maxBuffer,
    counts: { ...expected.counts },
    passing_subtests: tapNames(replay.stdout, 'ok'),
    failing_subtests: tapNames(replay.stdout, 'not ok'),
  };
}

export async function replayVerifiedArchivedRed(
  packageRoot,
  archiveId,
  { spawnImpl = spawnSync } = {},
) {
  const descriptor = ARCHIVED_RED_DESCRIPTORS.find(
    (candidate) => candidate.id === archiveId,
  );
  ensure(descriptor !== undefined, `unknown archive id: ${archiveId}`);
  const validated = await validateArchive(packageRoot, descriptor);
  const temporaryRoot = await mkdtemp(path.join(
    os.tmpdir(),
    `ai-sdlc-v39-${archiveId}-`,
  ));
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
    const replay = spawnVerifiedNodeTest({
      cwd: temporaryRoot,
      entrypoint: descriptor.entrypoint,
      expected: {
        counts: descriptor.counts,
        passing_subtests: descriptor.passing_subtests,
        failing_subtests: descriptor.failing_subtests,
      },
      spawnImpl,
    });
    return {
      archive_id: archiveId,
      temporaryRoot,
      copied_paths: copiedTree.files,
      copied_directories: copiedTree.directories,
      reachable_modules: validated.reachableModules,
      workspace_archive_cwd: false,
      ...replay,
    };
  } finally {
    await rm(temporaryRoot, { recursive: true, force: true });
  }
}

export async function replayAllVerifiedArchivedReds(
  packageRoot,
  { spawnImpl = spawnSync } = {},
) {
  const results = [];
  for (const descriptor of ARCHIVED_RED_DESCRIPTORS) {
    results.push(await replayVerifiedArchivedRed(
      packageRoot,
      descriptor.id,
      { spawnImpl },
    ));
  }
  return results;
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
