import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { constants as FS_CONSTANTS } from 'node:fs';
import {
  lstat,
  mkdir,
  mkdtemp,
  open,
  readFile,
  realpath,
  rm,
  writeFile,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ENTRY_RUNTIME_PATHS = [
  'scripts/artifact-graph.mjs',
  'lib/requirements.mjs',
];

const RECORD_KEYS = new Map([
  ['scripts/artifact-graph.mjs', 'cli'],
  ['lib/approval-transaction.mjs', 'approval_transaction'],
  ['lib/frontmatter.mjs', 'frontmatter'],
  ['lib/graph.mjs', 'graph'],
  ['lib/manifest.mjs', 'manifest'],
  ['lib/project-profile.mjs', 'project_profile'],
  ['lib/requirements.mjs', 'validator'],
  ['lib/router.mjs', 'router'],
]);

const SNAPSHOT_SUFFIXES = new Map([
  ['approval_transaction', 'approval-transaction.mjs'],
  ['cli', 'artifact-graph.mjs'],
  ['frontmatter', 'frontmatter.mjs'],
  ['graph', 'graph.mjs'],
  ['manifest', 'manifest.mjs'],
  ['project_profile', 'project-profile.mjs'],
  ['router', 'router.mjs'],
  ['validator', 'validator.mjs'],
]);

function trustedIdentity(snapshotName, sha256Value, byteLength) {
  return Object.freeze({
    path: path.posix.join(
      'test-results',
      'skills',
      'snapshots',
      `writing-ai-requirements-v14-${snapshotName}`,
    ),
    sha256: `sha256:${sha256Value}`,
    byte_length: byteLength,
  });
}

function trustedV15Identity(snapshotName, sha256Value, byteLength) {
  return Object.freeze({
    path: path.posix.join(
      'test-results',
      'skills',
      'snapshots',
      `writing-ai-requirements-v15-${snapshotName}`,
    ),
    sha256: `sha256:${sha256Value}`,
    byte_length: byteLength,
  });
}

// Static parsing is defense in depth, not proof that arbitrary JavaScript is
// safe. Execution authority comes only from this independently reviewed,
// versioned, exact-byte bundle.
const TRUSTED_V14_INPUTS = Object.freeze({
  skill: trustedIdentity(
    'SKILL.md',
    'b04d8b8725781408d7dfe75353557dc668cf3d43ebff8d7d682528c0591ff41b',
    6280,
  ),
  schema: trustedIdentity(
    'schema.json',
    'a7ddf5395a8b19911d71a649af2bc7255a90368112070a0692dfef7b2c6f8abe',
    7815,
  ),
  validator: trustedIdentity(
    'validator.mjs',
    'd95cd60268eb46fdadcd3dd04ffb6309dfd4ded33594ac8d492bed26e5c17cae',
    31050,
  ),
  manifest: trustedIdentity(
    'manifest.mjs',
    '9b6a48b0f3f80b32ec3577ade6ada1a1d69ed26d37f2722aa3f7719fd35392f3',
    60497,
  ),
  approval_transaction: trustedIdentity(
    'approval-transaction.mjs',
    '0efe24062fe0430fecc4863b406442678901be29bb4fa6485a03db5c78f37f22',
    1150,
  ),
  graph: trustedIdentity(
    'graph.mjs',
    '0ccafcba54c161fd7991a3a61c2f8a5ac88dfe789a74da04664e51a7e9716995',
    34152,
  ),
  router: trustedIdentity(
    'router.mjs',
    'd91b5f43cec02c4fb7d56b3f6005196d2bf2cb3320b48af43272938415e0b732',
    20716,
  ),
  frontmatter: trustedIdentity(
    'frontmatter.mjs',
    'd719d2b081d17c05166bb573ada67dc225636f91e12b644111ba4464592cb2c0',
    7159,
  ),
  project_profile: trustedIdentity(
    'project-profile.mjs',
    '5f3bd95bafbd81a3ad23d6334e06528d24d51497b32e7d1f722556dfa70517f0',
    13043,
  ),
  cli: trustedIdentity(
    'artifact-graph.mjs',
    'aabccf5d95c3495b82b98497c7d2f099b446b1b2d3b02ac0c0549081aefe5c4e',
    3701,
  ),
});

const TRUSTED_V15_INPUTS = Object.freeze({
  skill: trustedV15Identity(
    'SKILL.md',
    '6762eb031b29031b7c964e36e2b57911fd3ce87282fef1cf547a7a665041ae90',
    6292,
  ),
  schema: trustedV15Identity(
    'schema.json',
    'a7ddf5395a8b19911d71a649af2bc7255a90368112070a0692dfef7b2c6f8abe',
    7815,
  ),
  validator: trustedV15Identity(
    'validator.mjs',
    '268d61e0e32009d18bd719b5eb8b8e00b8b6d34f4598e90b260007d896c39e5a',
    32736,
  ),
  manifest: trustedV15Identity(
    'manifest.mjs',
    '9b6a48b0f3f80b32ec3577ade6ada1a1d69ed26d37f2722aa3f7719fd35392f3',
    60497,
  ),
  approval_transaction: trustedV15Identity(
    'approval-transaction.mjs',
    '0efe24062fe0430fecc4863b406442678901be29bb4fa6485a03db5c78f37f22',
    1150,
  ),
  graph: trustedV15Identity(
    'graph.mjs',
    '0ccafcba54c161fd7991a3a61c2f8a5ac88dfe789a74da04664e51a7e9716995',
    34152,
  ),
  router: trustedV15Identity(
    'router.mjs',
    'd91b5f43cec02c4fb7d56b3f6005196d2bf2cb3320b48af43272938415e0b732',
    20716,
  ),
  frontmatter: trustedV15Identity(
    'frontmatter.mjs',
    'd719d2b081d17c05166bb573ada67dc225636f91e12b644111ba4464592cb2c0',
    7159,
  ),
  project_profile: trustedV15Identity(
    'project-profile.mjs',
    '5f3bd95bafbd81a3ad23d6334e06528d24d51497b32e7d1f722556dfa70517f0',
    13043,
  ),
  cli: trustedV15Identity(
    'artifact-graph.mjs',
    'aabccf5d95c3495b82b98497c7d2f099b446b1b2d3b02ac0c0549081aefe5c4e',
    3701,
  ),
});

function trustedRuntimeIdentity(runtimePath, recordKey) {
  return Object.freeze({
    record_key: recordKey,
    ...TRUSTED_V14_INPUTS[recordKey],
  });
}

const TRUSTED_V14_RUNTIME_BUNDLE = Object.freeze({
  'lib/approval-transaction.mjs': trustedRuntimeIdentity(
    'lib/approval-transaction.mjs',
    'approval_transaction',
  ),
  'lib/frontmatter.mjs': trustedRuntimeIdentity(
    'lib/frontmatter.mjs',
    'frontmatter',
  ),
  'lib/graph.mjs': trustedRuntimeIdentity(
    'lib/graph.mjs',
    'graph',
  ),
  'lib/manifest.mjs': trustedRuntimeIdentity(
    'lib/manifest.mjs',
    'manifest',
  ),
  'lib/project-profile.mjs': trustedRuntimeIdentity(
    'lib/project-profile.mjs',
    'project_profile',
  ),
  'lib/requirements.mjs': trustedRuntimeIdentity(
    'lib/requirements.mjs',
    'validator',
  ),
  'lib/router.mjs': trustedRuntimeIdentity(
    'lib/router.mjs',
    'router',
  ),
  'scripts/artifact-graph.mjs': trustedRuntimeIdentity(
    'scripts/artifact-graph.mjs',
    'cli',
  ),
});

function trustedV15RuntimeIdentity(recordKey) {
  return Object.freeze({
    record_key: recordKey,
    ...TRUSTED_V15_INPUTS[recordKey],
  });
}

const TRUSTED_V15_RUNTIME_BUNDLE = Object.freeze({
  'lib/approval-transaction.mjs':
    trustedV15RuntimeIdentity('approval_transaction'),
  'lib/frontmatter.mjs': trustedV15RuntimeIdentity('frontmatter'),
  'lib/graph.mjs': trustedV15RuntimeIdentity('graph'),
  'lib/manifest.mjs': trustedV15RuntimeIdentity('manifest'),
  'lib/project-profile.mjs':
    trustedV15RuntimeIdentity('project_profile'),
  'lib/requirements.mjs': trustedV15RuntimeIdentity('validator'),
  'lib/router.mjs': trustedV15RuntimeIdentity('router'),
  'scripts/artifact-graph.mjs': trustedV15RuntimeIdentity('cli'),
});

const TRUSTED_EXECUTION_POLICIES = new Map([
  [14, Object.freeze({
    version: 14,
    inputs: TRUSTED_V14_INPUTS,
    runtime_bundle: TRUSTED_V14_RUNTIME_BUNDLE,
  })],
  [15, Object.freeze({
    version: 15,
    inputs: TRUSTED_V15_INPUTS,
    runtime_bundle: TRUSTED_V15_RUNTIME_BUNDLE,
  })],
]);

const AUDITED_NODE_BUILTINS = new Set([
  'crypto',
  'fs',
  'fs/promises',
  'os',
  'path',
]);

const UNSUPPORTED_STATIC_REQUEST_MESSAGE =
  'Frozen runtime dependency closure rejected an unsupported static module '
  + 'request; runtime dependency closure must fail closed';
const UNSUPPORTED_MODULE_CAPABILITY_MESSAGE =
  'Frozen runtime dependency closure rejected an unsupported module '
  + 'capability; runtime dependency closure must fail closed';
const INVALID_FROZEN_MODULE_MESSAGE =
  'Frozen runtime dependency closure rejected an invalid frozen module; '
  + 'runtime dependency closure must fail closed';
const INVALID_FROZEN_SNAPSHOT_MESSAGE =
  'Frozen runtime dependency closure rejected an invalid frozen snapshot; '
  + 'runtime dependency closure must fail closed';
const FROZEN_RUNTIME_EXECUTION_MESSAGE =
  'Frozen runtime execution failed closed';
const SAFE_RELATIVE_SEGMENT = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

const ESM_DEPENDENCY_PARSER = String.raw`
import acorn from 'internal/deps/acorn/acorn/dist/acorn';

const ALLOWED_PROCESS_MEMBERS = new Set([
  'argv',
  'exitCode',
  'getuid',
  'kill',
  'pid',
  'platform',
]);
const FORBIDDEN_IDENTIFIERS = new Set([
  'Function',
  'createRequire',
  'eval',
  'module',
  'require',
]);
const FORBIDDEN_MEMBER_NAMES = new Set([
  'Function',
  'binding',
  'createRequire',
  'dlopen',
  'eval',
  'getBuiltinModule',
  'mainModule',
  'require',
]);

function memberName(node) {
  if (node.computed) {
    return node.property?.type === 'Literal'
      && typeof node.property.value === 'string'
      ? node.property.value
      : null;
  }
  return node.property?.type === 'Identifier'
    ? node.property.name
    : null;
}

let source = '';
process.stdin.setEncoding('utf8');
for await (const chunk of process.stdin) source += chunk;
const ast = acorn.parse(source, {
  ecmaVersion: 'latest',
  sourceType: 'module',
});
const requests = [];
let unsupportedCapability = false;
const pending = [{ node: ast, parent: null }];
while (pending.length > 0) {
  const { node, parent } = pending.pop();
  if (node === null || typeof node !== 'object') continue;
  if (node.type === 'ImportExpression' || node.type === 'MetaProperty') {
    unsupportedCapability = true;
  }
  if (
    node.type === 'Identifier'
    && FORBIDDEN_IDENTIFIERS.has(node.name)
  ) {
    unsupportedCapability = true;
  }
  if (node.type === 'Identifier' && node.name === 'process') {
    if (
      parent?.type !== 'MemberExpression'
      || parent.object !== node
      || parent.computed
      || !ALLOWED_PROCESS_MEMBERS.has(memberName(parent))
    ) {
      unsupportedCapability = true;
    }
  }
  if (
    node.type === 'MemberExpression'
    && FORBIDDEN_MEMBER_NAMES.has(memberName(node))
  ) {
    unsupportedCapability = true;
  }
  if (
    (
      node.type === 'ImportDeclaration'
      || node.type === 'ExportNamedDeclaration'
      || node.type === 'ExportAllDeclaration'
    )
    && typeof node.source?.value === 'string'
  ) {
    requests.push(node.source.value);
  }
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) {
      pending.push(...value.map((child) => ({ node: child, parent: node })));
    } else if (value !== null && typeof value === 'object') {
      pending.push({ node: value, parent: node });
    }
  }
}
process.stdout.write(JSON.stringify({ requests, unsupportedCapability }));
`;

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function unsupportedStaticRequest() {
  return new Error(UNSUPPORTED_STATIC_REQUEST_MESSAGE);
}

function hasUnambiguousRelativeShape(specifier) {
  if (!/^[\x21-\x7e]+$/.test(specifier)) return false;
  const segments = specifier.split('/');
  if (segments.some((segment) => segment === '')) return false;
  let index = 0;
  if (segments[0] === '.') {
    index = 1;
  } else {
    while (segments[index] === '..') index += 1;
  }
  return index < segments.length
    && segments.slice(index).every(
      (segment) => (
        segment !== '.'
        && segment !== '..'
        && SAFE_RELATIVE_SEGMENT.test(segment)
      ),
    );
}

function knownRelativeRuntimePath(importerRuntimePath, specifier) {
  const resolved = path.posix.normalize(path.posix.join(
    path.posix.dirname(importerRuntimePath),
    specifier,
  ));
  if (
    resolved.startsWith('../')
    || path.posix.isAbsolute(resolved)
    || !resolved.endsWith('.mjs')
    || !RECORD_KEYS.has(resolved)
  ) {
    throw unsupportedStaticRequest();
  }
  const relative = path.posix.relative(
    path.posix.dirname(importerRuntimePath),
    resolved,
  );
  const canonicalSpecifier = relative.startsWith('../')
    ? relative
    : `./${relative}`;
  if (specifier !== canonicalSpecifier) {
    throw unsupportedStaticRequest();
  }
  return resolved;
}

function classifyStaticRequest(specifier, importerRuntimePath) {
  if (specifier.startsWith('./') || specifier.startsWith('../')) {
    if (
      specifier.includes('?')
      || specifier.includes('#')
      || specifier.includes('%')
      || specifier.includes('\\')
      || specifier.includes('\0')
      || !hasUnambiguousRelativeShape(specifier)
    ) {
      throw unsupportedStaticRequest();
    }
    return {
      kind: 'relative',
      runtimePath: knownRelativeRuntimePath(
        importerRuntimePath,
        specifier,
      ),
    };
  }
  if (specifier.startsWith('node:')) {
    const builtinName = specifier.slice('node:'.length);
    if (
      builtinName !== ''
      && AUDITED_NODE_BUILTINS.has(builtinName)
    ) {
      return { kind: 'builtin' };
    }
  }
  throw unsupportedStaticRequest();
}

function localStaticImports(source, runtimePath) {
  const parsed = spawnSync(
    process.execPath,
    [
      '--no-warnings',
      '--expose-internals',
      '--input-type=module',
      '--eval',
      ESM_DEPENDENCY_PARSER,
    ],
    {
      encoding: 'utf8',
      input: source,
      maxBuffer: 1024 * 1024,
    },
  );
  if (parsed.error !== undefined || parsed.status !== 0) {
    throw new Error(INVALID_FROZEN_MODULE_MESSAGE);
  }
  let dependencies;
  try {
    dependencies = JSON.parse(parsed.stdout);
  } catch {
    throw new Error(INVALID_FROZEN_MODULE_MESSAGE);
  }
  if (
    dependencies === null
    || typeof dependencies !== 'object'
    || typeof dependencies.unsupportedCapability !== 'boolean'
    || !Array.isArray(dependencies.requests)
    || dependencies.requests.some(
      (specifier) => typeof specifier !== 'string',
    )
  ) {
    throw new Error(INVALID_FROZEN_MODULE_MESSAGE);
  }
  if (dependencies.unsupportedCapability) {
    throw new Error(UNSUPPORTED_MODULE_CAPABILITY_MESSAGE);
  }
  const classified = dependencies.requests.map(
    (specifier) => classifyStaticRequest(specifier, runtimePath),
  );
  return [...new Set(classified
    .filter(({ kind }) => kind === 'relative')
    .map(({ runtimePath: dependencyRuntimePath }) => dependencyRuntimePath))];
}

function expectedSnapshotPath(version, recordKey) {
  const suffix = SNAPSHOT_SUFFIXES.get(recordKey);
  if (suffix === undefined) {
    throw new Error(
      `Frozen runtime dependency closure has no snapshot mapping for ${recordKey}`,
    );
  }
  return path.posix.join(
    'test-results',
    'skills',
    'snapshots',
    `writing-ai-requirements-v${version}-${suffix}`,
  );
}

function incomplete(runtimePath, detail = '') {
  const suffix = detail === '' ? '' : `: ${detail}`;
  return new Error(
    `Frozen runtime dependency closure is incomplete for ${runtimePath}; `
    + `a pre-frozen snapshot record with path, hash, and byte length is required${suffix}`,
  );
}

function hasValidRecordedMtime(record) {
  if (
    !Object.hasOwn(record, 'mtime_ms')
    || !Object.hasOwn(record, 'mtime')
    || typeof record.mtime_ms !== 'number'
    || !Number.isFinite(record.mtime_ms)
    || typeof record.mtime !== 'string'
  ) {
    return false;
  }
  const isoMilliseconds = Date.parse(record.mtime);
  return Number.isFinite(isoMilliseconds)
    && new Date(isoMilliseconds).toISOString() === record.mtime
    && Math.abs(isoMilliseconds - record.mtime_ms) < 1;
}

function sameFileIdentity(left, right) {
  return (
    left.dev === right.dev
    && left.ino === right.ino
  );
}

function sameStableMetadata(left, right) {
  return (
    sameFileIdentity(left, right)
    && left.size === right.size
    && Math.abs(left.mtimeMs - right.mtimeMs) <= 0.001
  );
}

function pathIsContained(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative === ''
    || (
      relative !== '..'
      && !relative.startsWith(`..${path.sep}`)
      && !path.isAbsolute(relative)
    );
}

async function readStableSnapshot(
  packageRoot,
  runtimePath,
  record,
  hooks,
) {
  const snapshotPath = path.join(packageRoot, record.path);
  let handle;
  try {
    if (!Number.isInteger(FS_CONSTANTS.O_NOFOLLOW)) {
      throw new Error(INVALID_FROZEN_SNAPSHOT_MESSAGE);
    }
    const rootRealPath = await realpath(packageRoot);
    const parentRealPath = await realpath(path.dirname(snapshotPath));
    if (!pathIsContained(rootRealPath, parentRealPath)) {
      throw new Error(INVALID_FROZEN_SNAPSHOT_MESSAGE);
    }
    const before = await lstat(snapshotPath);
    if (!before.isFile() || before.isSymbolicLink()) {
      throw new Error(INVALID_FROZEN_SNAPSHOT_MESSAGE);
    }
    handle = await open(
      snapshotPath,
      FS_CONSTANTS.O_RDONLY | FS_CONSTANTS.O_NOFOLLOW,
    );
    const opened = await handle.stat();
    if (!opened.isFile() || !sameStableMetadata(before, opened)) {
      throw new Error(INVALID_FROZEN_SNAPSHOT_MESSAGE);
    }
    await hooks?.afterSnapshotOpen?.({ runtimePath, snapshotPath });
    const bytes = await handle.readFile();
    const afterRead = await handle.stat();
    const finalPath = await lstat(snapshotPath);
    const finalParentRealPath = await realpath(path.dirname(snapshotPath));
    if (
      !afterRead.isFile()
      || !finalPath.isFile()
      || finalPath.isSymbolicLink()
      || !sameStableMetadata(opened, afterRead)
      || !sameStableMetadata(afterRead, finalPath)
      || parentRealPath !== finalParentRealPath
      || !pathIsContained(rootRealPath, finalParentRealPath)
    ) {
      throw new Error(INVALID_FROZEN_SNAPSHOT_MESSAGE);
    }
    await handle.close();
    handle = undefined;
    return { bytes, metadata: afterRead };
  } catch {
    throw new Error(INVALID_FROZEN_SNAPSHOT_MESSAGE);
  } finally {
    if (handle !== undefined) {
      await handle.close().catch(() => {});
    }
  }
}

async function verifiedSnapshot(
  packageRoot,
  version,
  runtimePath,
  frozenInputs,
  hooks,
) {
  const recordKey = RECORD_KEYS.get(runtimePath);
  if (recordKey === undefined) {
    throw incomplete(runtimePath, 'unrecognized local module');
  }
  const record = frozenInputs?.[recordKey];
  const expectedPath = expectedSnapshotPath(version, recordKey);
  if (
    record === null
    || typeof record !== 'object'
    || record.path !== expectedPath
    || typeof record.sha256 !== 'string'
    || !/^sha256:[0-9a-f]{64}$/.test(record.sha256)
    || !Number.isSafeInteger(record.byte_length)
    || record.byte_length < 0
  ) {
    throw incomplete(runtimePath);
  }
  if (!hasValidRecordedMtime(record)) {
    throw incomplete(
      runtimePath,
      'snapshot mtime metadata is required and must match',
    );
  }
  const { bytes, metadata } = await readStableSnapshot(
    packageRoot,
    runtimePath,
    record,
    hooks,
  );
  if (record.sha256 !== sha256(bytes) || record.byte_length !== bytes.length) {
    throw incomplete(runtimePath, 'snapshot hash or byte length mismatch');
  }
  if (
    record.mtime !== metadata.mtime.toISOString()
    || Math.abs(record.mtime_ms - metadata.mtimeMs) > 0.001
  ) {
    throw incomplete(
      runtimePath,
      'snapshot mtime metadata is required and must match',
    );
  }
  return { bytes, recordKey };
}

async function authorizeFrozenExecution(
  packageRoot,
  version,
  frozenInputs,
  closure,
) {
  const policy = TRUSTED_EXECUTION_POLICIES.get(version);
  if (
    policy === undefined
    || closure.size !== Object.keys(policy.runtime_bundle).length
  ) {
    throw new Error(FROZEN_RUNTIME_EXECUTION_MESSAGE);
  }
  const runtimeByRecordKey = new Map();
  for (const [runtimePath, trusted] of Object.entries(
    policy.runtime_bundle,
  )) {
    const snapshot = closure.get(runtimePath);
    if (
      snapshot === undefined
      || snapshot.recordKey !== trusted.record_key
      || snapshot.bytes.length !== trusted.byte_length
      || sha256(snapshot.bytes) !== trusted.sha256
    ) {
      throw new Error(FROZEN_RUNTIME_EXECUTION_MESSAGE);
    }
    runtimeByRecordKey.set(trusted.record_key, snapshot.bytes);
  }
  for (const [recordKey, trusted] of Object.entries(policy.inputs)) {
    const record = frozenInputs?.[recordKey];
    if (
      record === null
      || typeof record !== 'object'
      || record.path !== trusted.path
      || record.sha256 !== trusted.sha256
      || record.byte_length !== trusted.byte_length
      || !hasValidRecordedMtime(record)
    ) {
      throw new Error(FROZEN_RUNTIME_EXECUTION_MESSAGE);
    }
    let bytes = runtimeByRecordKey.get(recordKey);
    if (bytes === undefined) {
      const stable = await readStableSnapshot(
        packageRoot,
        `trusted-input:${recordKey}`,
        record,
      );
      if (
        record.mtime !== stable.metadata.mtime.toISOString()
        || Math.abs(record.mtime_ms - stable.metadata.mtimeMs) > 0.001
      ) {
        throw new Error(FROZEN_RUNTIME_EXECUTION_MESSAGE);
      }
      bytes = stable.bytes;
    }
    if (
      bytes.length !== trusted.byte_length
      || sha256(bytes) !== trusted.sha256
    ) {
      throw new Error(FROZEN_RUNTIME_EXECUTION_MESSAGE);
    }
  }
}

export function frozenRequirementsExecutionPolicy(version) {
  const policy = TRUSTED_EXECUTION_POLICIES.get(version);
  return policy === undefined ? undefined : structuredClone(policy);
}

export async function frozenRuntimeDependencyClosure(
  packageRoot,
  version,
  frozenInputs,
  hooks,
) {
  const pending = [...ENTRY_RUNTIME_PATHS];
  const closure = new Map();
  while (pending.length > 0) {
    const runtimePath = pending.shift();
    if (closure.has(runtimePath)) continue;
    const snapshot = await verifiedSnapshot(
      packageRoot,
      version,
      runtimePath,
      frozenInputs,
      hooks,
    );
    closure.set(runtimePath, snapshot);
    const source = snapshot.bytes.toString('utf8');
    for (const dependencyRuntimePath of localStaticImports(
      source,
      runtimePath,
    )) {
      pending.push(dependencyRuntimePath);
    }
  }
  return closure;
}

export async function frozenRequirementsRuntime(
  packageRoot,
  version,
  frozenInputs,
) {
  let closure;
  try {
    closure = await frozenRuntimeDependencyClosure(
      packageRoot,
      version,
      frozenInputs,
    );
    await authorizeFrozenExecution(
      packageRoot,
      version,
      frozenInputs,
      closure,
    );
  } catch {
    throw new Error(FROZEN_RUNTIME_EXECUTION_MESSAGE);
  }
  const runtimeRoot = await mkdtemp(path.join(
    os.tmpdir(),
    `ai-sdlc-requirements-v${version}-runtime-`,
  ));
  try {
    for (const [runtimePath, { bytes }] of closure) {
      const destination = path.join(runtimeRoot, runtimePath);
      await mkdir(path.dirname(destination), { recursive: true });
      await writeFile(destination, bytes);
    }
    await writeFile(
      path.join(runtimeRoot, 'package.json'),
      `${JSON.stringify({ type: 'module' }, null, 2)}\n`,
    );
    const validator = await import(pathToFileURL(
      path.join(runtimeRoot, 'lib', 'requirements.mjs'),
    ));
    const cli = path.join(runtimeRoot, 'scripts', 'artifact-graph.mjs');
    return {
      closure: [...closure.keys()].sort(),
      root: runtimeRoot,
      validator,
      run(args) {
        return spawnSync(
          process.execPath,
          [cli, ...args],
          { encoding: 'utf8' },
        );
      },
    };
  } catch {
    await rm(runtimeRoot, { recursive: true, force: true });
    throw new Error(FROZEN_RUNTIME_EXECUTION_MESSAGE);
  }
}

export async function frozenSchema(packageRoot, version) {
  return JSON.parse(await readFile(path.join(
    packageRoot,
    'test-results',
    'skills',
    'snapshots',
    `writing-ai-requirements-v${version}-schema.json`,
  ), 'utf8'));
}
