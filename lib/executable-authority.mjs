import { constants } from 'node:fs';
import fsPromises from 'node:fs/promises';
import nodePath from 'node:path';
import { isDeepStrictEqual, types as utilTypes } from 'node:util';

const SOURCE_ID_PATTERN = /^SRC-[0-9]{6}$/;
const RECEIPT_KEYS = Object.freeze([
  'authority_version', 'status', 'reason_code', 'entries',
]);
const ENTRY_KEYS = Object.freeze(['source_id', 'executable']);
const AUTHENTIC_RECEIPTS = new WeakSet();
const RECEIPT_OBSERVATIONS = new WeakMap();
const accessExecutable = fsPromises.access.bind(fsPromises);
const lstatExecutable = fsPromises.lstat.bind(fsPromises);
const openExecutable = fsPromises.open.bind(fsPromises);
const realpathExecutable = fsPromises.realpath.bind(fsPromises);
const statExecutable = fsPromises.stat.bind(fsPromises);

function deepFreeze(value, seen = new Set()) {
  if (value === null || typeof value !== 'object' || seen.has(value)) return value;
  seen.add(value);
  for (const key of Reflect.ownKeys(value)) deepFreeze(value[key], seen);
  return Object.freeze(value);
}

function assertExactObject(value, expectedKeys, label) {
  if (
    value === null
    || typeof value !== 'object'
    || Array.isArray(value)
    || utilTypes.isProxy(value)
    || Object.getPrototypeOf(value) !== Object.prototype
  ) throw new TypeError(`${label} must be an ordinary object`);
  const descriptors = Object.getOwnPropertyDescriptors(value);
  const keys = Reflect.ownKeys(descriptors);
  if (
    keys.length !== expectedKeys.length
    || keys.some((key) => typeof key !== 'string' || !expectedKeys.includes(key))
  ) throw new Error(`${label} has an invalid closed shape`);
  for (const key of expectedKeys) {
    const descriptor = descriptors[key];
    if (!descriptor.enumerable || !Object.hasOwn(descriptor, 'value')) {
      throw new TypeError(`${label}.${key} must be an enumerable data property`);
    }
  }
  return descriptors;
}

function assertDenseArray(value, label, { nonempty = false } = {}) {
  if (
    !Array.isArray(value)
    || utilTypes.isProxy(value)
    || Object.getPrototypeOf(value) !== Array.prototype
  ) throw new TypeError(`${label} must be an ordinary array`);
  const descriptors = Object.getOwnPropertyDescriptors(value);
  const keys = Reflect.ownKeys(descriptors);
  if (keys.length !== value.length + 1 || keys.at(-1) !== 'length') {
    throw new TypeError(`${label} must be a dense ordinary array`);
  }
  for (let index = 0; index < value.length; index += 1) {
    const key = String(index);
    const descriptor = descriptors[key];
    if (
      keys[index] !== key
      || descriptor === undefined
      || !descriptor.enumerable
      || !Object.hasOwn(descriptor, 'value')
    ) throw new TypeError(`${label} must be a dense ordinary array`);
  }
  if (nonempty && value.length === 0) {
    throw new Error(`${label} must contain at least one entry`);
  }
  return descriptors;
}

function snapshotEntries(value, label) {
  const descriptors = assertDenseArray(value, label, { nonempty: true });
  const entries = [];
  const sourceIds = new Set();
  for (let index = 0; index < value.length; index += 1) {
    const entryLabel = `${label} ${index}`;
    const entry = descriptors[String(index)].value;
    const entryDescriptors = assertExactObject(entry, ENTRY_KEYS, entryLabel);
    const sourceId = entryDescriptors.source_id.value;
    const executablePath = entryDescriptors.executable.value;
    if (typeof sourceId !== 'string' || !SOURCE_ID_PATTERN.test(sourceId)) {
      throw new Error(`${entryLabel}.source_id is not a complete Evidence identity`);
    }
    if (sourceIds.has(sourceId)) {
      throw new Error(`${label} contains a duplicate source_id`);
    }
    sourceIds.add(sourceId);
    if (
      typeof executablePath !== 'string'
      || executablePath.length === 0
      || !nodePath.isAbsolute(executablePath)
    ) throw new Error(`${entryLabel}.executable must be an absolute executable path`);
    entries.push({ source_id: sourceId, executable: executablePath });
  }
  return entries;
}

function assertAuthenticReceipt(receipt) {
  if (
    receipt === null
    || typeof receipt !== 'object'
    || !AUTHENTIC_RECEIPTS.has(receipt)
  ) throw new Error('Executable authority receipt is not authentic');
  assertExactObject(receipt, RECEIPT_KEYS, 'Executable authority receipt');
  if (
    receipt.authority_version !== 'ai-sdlc/executable-authority/1'
    || receipt.status !== 'ready'
    || receipt.reason_code !== null
  ) throw new Error('Executable authority receipt is not ready');
  snapshotEntries(receipt.entries, 'Executable authority receipt entries');
}

function executableFileObservation(information) {
  return {
    dev: information.dev,
    ino: information.ino,
    mode: information.mode,
    nlink: information.nlink,
    uid: information.uid,
    gid: information.gid,
    rdev: information.rdev,
    size: information.size,
    mtimeNs: information.mtimeNs,
    ctimeNs: information.ctimeNs,
  };
}

function pathComponentObservation(information) {
  return {
    dev: information.dev,
    ino: information.ino,
    mode: information.mode,
    nlink: information.nlink,
    uid: information.uid,
    gid: information.gid,
    rdev: information.rdev,
    size: information.size,
    mtimeNs: information.mtimeNs,
    ctimeNs: information.ctimeNs,
  };
}

async function observeStableNonsymlinkPath(executablePath) {
  const resolved = nodePath.resolve(executablePath);
  const canonical = await realpathExecutable(executablePath);
  if (canonical !== resolved) {
    throw new Error(`Executable authority path is not canonical: ${executablePath}`);
  }
  const { root } = nodePath.parse(resolved);
  const relativeParts = resolved.slice(root.length).split(nodePath.sep).filter(Boolean);
  const components = [root];
  let current = root;
  for (const part of relativeParts) {
    current = nodePath.join(current, part);
    components.push(current);
  }
  const observations = [];
  for (const component of components) {
    const information = await lstatExecutable(component, { bigint: true });
    if (information.isSymbolicLink()) {
      throw new Error(`Executable authority path contains a symbolic link: ${executablePath}`);
    }
    observations.push(pathComponentObservation(information));
  }
  return { canonical, observations };
}

function hasExecutableModeAuthority(information) {
  if (process.platform === 'win32') return true;
  if (
    typeof process.geteuid !== 'function'
    || typeof process.getegid !== 'function'
    || typeof process.getgroups !== 'function'
  ) return false;
  const executableBits = information.mode & 0o111n;
  const effectiveUid = BigInt(process.geteuid());
  if (effectiveUid === 0n) return executableBits !== 0n;
  if (effectiveUid === information.uid) {
    return (information.mode & 0o100n) !== 0n;
  }
  const effectiveGroups = new Set([
    process.getegid(),
    ...process.getgroups(),
  ].map((group) => BigInt(group)));
  if (effectiveGroups.has(information.gid)) {
    return (information.mode & 0o010n) !== 0n;
  }
  return (information.mode & 0o001n) !== 0n;
}

export async function issueExecutableAuthority(request) {
  const requestDescriptors = assertExactObject(
    request,
    ['entries'],
    'Executable authority request',
  );
  const entries = snapshotEntries(
    requestDescriptors.entries.value,
    'Executable authority request entries',
  );
  const observations = [];
  for (const entry of entries) {
    let pathBefore;
    try {
      pathBefore = await observeStableNonsymlinkPath(entry.executable);
    } catch {
      throw new Error(`Executable authority cannot establish a canonical nonsymlink path: ${entry.executable}`);
    }
    let handle;
    try {
      handle = await openExecutable(
        entry.executable,
        constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0),
      );
    } catch {
      throw new Error(`Executable authority cannot access executable path: ${entry.executable}`);
    }
    try {
      const before = await handle.stat({ bigint: true });
      if (!before.isFile()) {
        throw new Error(`Executable authority path is not a regular executable file: ${entry.executable}`);
      }
      if (!hasExecutableModeAuthority(before)) {
        throw new Error(`Executable authority cannot execute opened file identity: ${entry.executable}`);
      }
      try {
        await accessExecutable(entry.executable, constants.X_OK);
      } catch {
        throw new Error(`Executable authority cannot execute path under operating-system policy: ${entry.executable}`);
      }
      const after = await handle.stat({ bigint: true });
      let currentPath;
      let pathAfter;
      try {
        currentPath = await statExecutable(entry.executable, { bigint: true });
        pathAfter = await observeStableNonsymlinkPath(entry.executable);
      } catch {
        throw new Error(`Executable authority path changed during observation: ${entry.executable}`);
      }
      if (
        !after.isFile()
        || !currentPath.isFile()
        || !isDeepStrictEqual(
          executableFileObservation(before),
          executableFileObservation(after),
        )
        || !isDeepStrictEqual(
          executableFileObservation(after),
          executableFileObservation(currentPath),
        )
        || !isDeepStrictEqual(pathBefore, pathAfter)
      ) {
        throw new Error(`Executable authority path identity or metadata changed during observation: ${entry.executable}`);
      }
      observations.push({
        entry: structuredClone(entry),
        file: executableFileObservation(after),
        path: pathAfter,
      });
    } finally {
      await handle.close();
    }
  }
  const receipt = deepFreeze({
    authority_version: 'ai-sdlc/executable-authority/1',
    status: 'ready',
    reason_code: null,
    entries,
  });
  AUTHENTIC_RECEIPTS.add(receipt);
  RECEIPT_OBSERVATIONS.set(receipt, deepFreeze(observations));
  return receipt;
}

export async function revalidateExecutableAuthorityReceipt(receipt) {
  assertAuthenticReceipt(receipt);
  const expected = RECEIPT_OBSERVATIONS.get(receipt);
  if (expected === undefined) {
    throw new Error('Executable authority receipt lacks a bound observation');
  }
  const current = await issueExecutableAuthority({ entries: receipt.entries });
  const observed = RECEIPT_OBSERVATIONS.get(current);
  if (!isDeepStrictEqual(observed, expected)) {
    throw new Error('Executable authority identity or metadata changed after issuance');
  }
  return receipt;
}

export function assertExecutableAuthorityReceipt(receipt, expectedEntries) {
  assertAuthenticReceipt(receipt);
  const expected = snapshotEntries(
    expectedEntries,
    'Expected executable authority entries',
  );
  if (!isDeepStrictEqual(receipt.entries, expected)) {
    throw new Error('Executable authority entries do not equal the exact expected set');
  }
  return receipt;
}

export function resolveExecutableObservation(receipt, observation) {
  assertAuthenticReceipt(receipt);
  const descriptors = assertExactObject(
    observation,
    ENTRY_KEYS,
    'Executable authority observation',
  );
  const expected = snapshotEntries([{
    source_id: descriptors.source_id.value,
    executable: descriptors.executable.value,
  }], 'Executable authority observation entries')[0];
  const matches = receipt.entries.filter((entry) => (
    entry.source_id === expected.source_id
    && entry.executable === expected.executable
  ));
  if (matches.length !== 1) {
    throw new Error('Executable authority observation does not resolve exactly once');
  }
  return matches[0];
}
