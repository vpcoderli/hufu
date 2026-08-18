import { createHash, randomBytes } from 'node:crypto';
import {
  closeSync,
  constants as fsConstants,
  fchmodSync,
  fstatSync,
  fsyncSync,
  linkSync,
  lstatSync,
  openSync,
  readFileSync,
  readlinkSync,
  readdirSync,
  realpathSync,
  renameSync,
  unlinkSync,
  writeSync,
} from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { types } from 'node:util';

import {
  V47_EVIDENCE_CATEGORIES,
  V47_PIPELINE_REQUEST_PATH,
} from '../collectors/writing-ai-requirements-v47-evidence-collector.mjs';

const ERROR = 'v47 aggregate evidence fixture is invalid';
const RECEIPT_PROTOCOL = 'ai-sdlc-v47-evidence-collector-receipt-v1';
const AGGREGATE_PROTOCOL = 'ai-sdlc-v47-derived-aggregate-v1';
const WRITE_RECEIPT_PROTOCOL = 'ai-sdlc-v47-aggregate-write-receipt-v1';
const SCOPE = 'snapshot_scoped_pre_aggregate_historical_results';
const AGGREGATE_SCOPE = 'snapshot_scoped_historical_evidence';
const SOURCE_TREE_SEAL_PATH =
  'test-results/skills/seals/writing-ai-requirements-v47-source-tree-seal.json';
const ARTIFACT_SEAL_PATH =
  'test-results/skills/seals/writing-ai-requirements-v47-artifact-seal.json';
const AGGREGATE_REQUEST_PATH =
  'test-results/skills/receipts/writing-ai-requirements-v47-aggregate-request.json';
const REFRESHER_PATH =
  'test-results/skills/refreshers/writing-ai-requirements-v47-aggregate-refresh.mjs';
const AGGREGATE_OUTPUT_PATH =
  'test-results/skills/writing-ai-requirements-v47.json';
const CANCELLATION_REPORTER_PATH =
  'tests/helpers/writing-ai-requirements-v46-semantic-reporter.mjs';
const CANCELLATION_FIXTURE_PATH =
  'test-results/skills/prototypes/writing-ai-requirements-v46-cancellation.test.mjs';
const CANCELLATION_FAILURE_TYPES = Object.freeze([
  'cancelledByParent',
  'testTimeoutFailure',
]);
const BASE_ENVIRONMENT = Object.freeze({ LANG: 'C', LC_ALL: 'C', TZ: 'UTC' });
const PREDECESSOR_IDENTITY = Object.freeze({
  seal_path: 'test-results/skills/writing-ai-requirements-v47-v46-final-seal.json',
  seal_sha256: 'sha256:dac7b20226b7ddc1e5899a0ae67b94904d9c8d695fb72aa325d614858777daaa',
  seal_byte_length: 4546,
  record_count: 18,
});
const SUMMARY_KEYS = Object.freeze([
  'tests',
  'suites',
  'pass',
  'fail',
  'cancelled',
  'skipped',
  'todo',
]);
const CANCELLATION_COUNT_KEYS = Object.freeze(
  SUMMARY_KEYS.filter((key) => key !== 'suites'),
);
const FULL_FAILURES = Object.freeze([
  'designing-ai-architecture has valid discovery metadata and its required contract',
  'designing-ai-components has valid discovery metadata and its required contract',
  'designing-ai-implementation has valid discovery metadata and its required contract',
  'designing-ai-tests has valid discovery metadata and its required contract',
  'planning-ai-execution has valid discovery metadata and its required contract',
]);

function fail() {
  throw new Error(ERROR);
}

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function ordinaryContainer(value) {
  if (value === null || typeof value !== 'object' || types.isProxy(value)) fail();
  const array = Array.isArray(value);
  if (Reflect.getPrototypeOf(value) !== (array ? Array.prototype : Object.prototype)) fail();
  return array;
}

function structuralJson(value, seen = new Set()) {
  if (
    value === null
    || typeof value === 'string'
    || typeof value === 'boolean'
    || (typeof value === 'number' && Number.isFinite(value))
  ) return;
  const array = ordinaryContainer(value);
  if (seen.has(value)) fail();
  seen.add(value);
  const keys = Reflect.ownKeys(value);
  if (keys.some((key) => typeof key !== 'string')) fail();
  const descriptors = new Map();
  for (const key of keys) {
    const descriptor = Reflect.getOwnPropertyDescriptor(value, key);
    if (
      !descriptor
      || !Object.hasOwn(descriptor, 'value')
      || Object.hasOwn(descriptor, 'get')
      || Object.hasOwn(descriptor, 'set')
      || (key !== 'length' && descriptor.enumerable !== true)
    ) fail();
    descriptors.set(key, descriptor);
  }
  if (array) {
    const length = descriptors.get('length');
    if (
      !length
      || length.enumerable !== false
      || length.configurable !== false
      || !Number.isSafeInteger(length.value)
      || length.value < 0
      || keys.length !== length.value + 1
    ) fail();
    for (let index = 0; index < length.value; index += 1) {
      if (keys[index] !== String(index)) fail();
    }
    if (keys.at(-1) !== 'length') fail();
  }
  for (const [key, descriptor] of descriptors) {
    if (key !== 'length') structuralJson(descriptor.value, seen);
  }
}

function cloneJson(value) {
  if (value === null || typeof value !== 'object') return value;
  const output = Array.isArray(value) ? [] : {};
  for (const key of Reflect.ownKeys(value)) {
    if (key !== 'length') {
      output[key] = cloneJson(Reflect.getOwnPropertyDescriptor(value, key).value);
    }
  }
  return output;
}

function deepFreeze(value, seen = new Set()) {
  if (value === null || typeof value !== 'object' || seen.has(value)) return value;
  seen.add(value);
  for (const key of Reflect.ownKeys(value)) {
    const descriptor = Reflect.getOwnPropertyDescriptor(value, key);
    if (descriptor && Object.hasOwn(descriptor, 'value')) {
      deepFreeze(descriptor.value, seen);
    }
  }
  return Object.freeze(value);
}

function exactKeys(value, keys) {
  const actual = Reflect.ownKeys(value);
  if (
    actual.length !== keys.length
    || keys.some((key, index) => actual[index] !== key)
  ) fail();
}

function exactJson(left, right) {
  if (JSON.stringify(left) !== JSON.stringify(right)) fail();
}

function relativePath(value) {
  if (
    typeof value !== 'string'
    || value.length === 0
    || path.isAbsolute(value)
    || path.normalize(value) !== value
  ) fail();
  const components = value.split(path.sep);
  if (components.some((component) => component === '' || component === '.' || component === '..')) {
    fail();
  }
  return components;
}

function physicallyWithinRoot(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative !== '' && relative !== '..' && !relative.startsWith(`..${path.sep}`);
}

function sameStableFile(left, right) {
  return (
    left.dev === right.dev
    && left.ino === right.ino
    && left.mode === right.mode
    && left.size === right.size
    && left.mtimeNs === right.mtimeNs
    && left.ctimeNs === right.ctimeNs
  );
}

function readStableCanonicalFile(absolute) {
  if (
    typeof absolute !== 'string'
    || !path.isAbsolute(absolute)
    || path.normalize(absolute) !== absolute
    || realpathSync(absolute) !== absolute
  ) fail();
  const pathBefore = lstatSync(absolute, { bigint: true });
  if (!pathBefore.isFile() || pathBefore.isSymbolicLink()) fail();
  let descriptor;
  try {
    descriptor = openSync(absolute, fsConstants.O_RDONLY | fsConstants.O_NOFOLLOW);
    const descriptorBefore = fstatSync(descriptor, { bigint: true });
    if (!descriptorBefore.isFile() || !sameStableFile(pathBefore, descriptorBefore)) fail();
    const bytes = readFileSync(descriptor);
    const descriptorAfter = fstatSync(descriptor, { bigint: true });
    const pathAfter = lstatSync(absolute, { bigint: true });
    if (
      !sameStableFile(descriptorBefore, descriptorAfter)
      || !sameStableFile(descriptorAfter, pathAfter)
      || descriptorAfter.size !== BigInt(bytes.length)
      || realpathSync(absolute) !== absolute
    ) fail();
    return { bytes, stats: descriptorAfter };
  } finally {
    if (descriptor !== undefined) closeSync(descriptor);
  }
}

function readStableRootFile(root, relative) {
  const components = relativePath(relative);
  const lexical = path.join(root, ...components);
  if (!physicallyWithinRoot(root, lexical)) fail();
  const rootStats = lstatSync(root, { bigint: true });
  if (!rootStats.isDirectory() || rootStats.isSymbolicLink()) fail();
  let ancestor = root;
  for (const component of components.slice(0, -1)) {
    ancestor = path.join(ancestor, component);
    const stats = lstatSync(ancestor, { bigint: true });
    if (
      !stats.isDirectory()
      || stats.isSymbolicLink()
      || realpathSync(ancestor) !== ancestor
      || !physicallyWithinRoot(root, ancestor)
    ) fail();
  }
  const absolute = path.join(root, ...components);
  const opened = readStableCanonicalFile(absolute);
  if (!physicallyWithinRoot(root, absolute)) fail();
  return opened;
}

function parseJsonBytes(bytes, formatting) {
  let source;
  try {
    source = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    fail();
  }
  if (!source.endsWith('\n')) fail();
  let value;
  try {
    value = JSON.parse(source);
  } catch {
    fail();
  }
  structuralJson(value);
  const canonical = formatting === 'compact'
    ? `${JSON.stringify(value)}\n`
    : `${JSON.stringify(value, null, 2)}\n`;
  if (source !== canonical) fail();
  return value;
}

function verifySourceSeal(root, sealPath) {
  const opened = readStableRootFile(root, sealPath);
  const seal = parseJsonBytes(opened.bytes, 'pretty');
  exactKeys(seal, ['files']);
  if (!Array.isArray(seal.files) || seal.files.length === 0) fail();
  const records = [];
  const recordMtimes = [];
  for (const record of seal.files) {
    ordinaryContainer(record);
    exactKeys(record, ['path', 'sha256', 'byte_length']);
    if (
      typeof record.path !== 'string'
      || !/^sha256:[0-9a-f]{64}$/.test(record.sha256)
      || !Number.isSafeInteger(record.byte_length)
      || record.byte_length < 0
    ) fail();
    relativePath(record.path);
    const input = readStableRootFile(root, record.path);
    if (sha256(input.bytes) !== record.sha256 || input.bytes.length !== record.byte_length) fail();
    records.push(cloneJson(record));
    recordMtimes.push(input.stats.mtimeNs);
  }
  const paths = records.map(({ path: value }) => value);
  if (
    new Set(paths).size !== paths.length
    || paths.some((value, index) => index > 0 && paths[index - 1] >= value)
  ) fail();
  return {
    path: sealPath,
    sha256: sha256(opened.bytes),
    byte_length: opened.bytes.length,
    record_count: records.length,
    records,
    record_mtimes: recordMtimes,
    mtime_ns: opened.stats.mtimeNs,
    mtime_ms: Number(opened.stats.mtimeNs) / 1_000_000,
  };
}

function parseTap(bytes) {
  let source;
  try {
    source = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    fail();
  }
  const lines = source.split('\n');
  if (lines.at(-1) !== '') fail();
  const content = lines.slice(0, -1);
  if (content.length === 0 || content[0] !== 'TAP version 13') fail();
  const results = [];
  const summaries = new Map();
  const scopes = [{ resultCount: 0, pendingName: null, childOpened: false, closed: false }];
  let phase = 'body';
  let summaryIndex = 0;
  let fenceEligibleResult = null;
  let activeFence = null;
  const canonicalInteger = (raw, minimum) => {
    if (!/^(?:0|[1-9][0-9]*)$/.test(raw)) fail();
    const value = Number(raw);
    if (!Number.isSafeInteger(value) || value < minimum) fail();
    return value;
  };
  const canonicalDuration = (raw) => {
    const match = raw.match(/^(0|[1-9][0-9]*)(?:\.([0-9]+))?$/);
    if (match === null) fail();
    const integer = Number(match[1]);
    const value = Number(raw);
    if (
      !Number.isSafeInteger(integer)
      || !Number.isFinite(value)
      || String(value) !== raw
      || value < 0
      || value > Number.MAX_SAFE_INTEGER
      || (
        integer === Number.MAX_SAFE_INTEGER
        && match[2] !== undefined
        && /[1-9]/.test(match[2])
      )
    ) fail();
    return value;
  };
  const scopeAtDepth = (depth) => {
    const currentDepth = scopes.length - 1;
    if (depth === currentDepth) return scopes[currentDepth];
    if (depth === currentDepth + 1) {
      const parent = scopes[currentDepth];
      if (
        parent.closed
        || parent.pendingName === null
        || parent.childOpened
      ) fail();
      parent.childOpened = true;
      const child = {
        resultCount: 0,
        pendingName: null,
        childOpened: false,
        closed: false,
      };
      scopes.push(child);
      return child;
    }
    fail();
  };
  const structuralDepth = (spaces) => {
    if (spaces.length % 4 !== 0) fail();
    return spaces.length / 4;
  };
  for (const line of content.slice(1)) {
    if (activeFence !== null) {
      if (line === `${' '.repeat(activeFence.indent)}...`) {
        activeFence = null;
        continue;
      }
      const leadingSpaces = line.match(/^ */)[0].length;
      if (leadingSpaces < activeFence.indent) fail();
      continue;
    }
    if (phase === 'summary') {
      if (summaryIndex < SUMMARY_KEYS.length) {
        const key = SUMMARY_KEYS[summaryIndex];
        const match = line.match(new RegExp(`^# ${key} ([0-9]+)$`));
        if (match === null) fail();
        summaries.set(key, canonicalInteger(match[1], 0));
        summaryIndex += 1;
        continue;
      }
      const match = line.match(/^# duration_ms (.+)$/);
      if (match === null) fail();
      canonicalDuration(match[1]);
      phase = 'done';
      continue;
    }
    if (phase === 'done') fail();
    let match = line.match(/^( *)---$/);
    if (match) {
      const indent = match[1].length;
      if (
        indent < 2
        || (indent - 2) % 4 !== 0
        || fenceEligibleResult === null
        || fenceEligibleResult.depth * 4 + 2 !== indent
        || fenceEligibleResult.fenceSeen
      ) fail();
      fenceEligibleResult.fenceSeen = true;
      activeFence = { indent };
      fenceEligibleResult = null;
      continue;
    }
    if (/^( *)\.\.\.$/.test(line)) fail();
    fenceEligibleResult = null;
    if (line === 'TAP version 13') fail();
    match = line.match(/^( *)(ok|not ok) ([0-9]+) - (.+)$/);
    if (match) {
      const depth = structuralDepth(match[1]);
      const scope = scopeAtDepth(depth);
      const result = {
        ok: match[2] === 'ok',
        number: canonicalInteger(match[3], 1),
        name: match[4],
      };
      if (
        scope.closed
        || result.number !== scope.resultCount + 1
        || (scope.pendingName === null && depth > 0)
        || (scope.pendingName !== null && scope.pendingName !== result.name)
      ) fail();
      if (scope.pendingName !== null) {
        scope.pendingName = null;
        scope.childOpened = false;
      }
      scope.resultCount += 1;
      results.push(result);
      fenceEligibleResult = { depth, fenceSeen: false };
      continue;
    }
    match = line.match(/^( *)# Subtest: (.+)$/);
    if (match) {
      const scope = scopeAtDepth(structuralDepth(match[1]));
      if (scope.closed || scope.pendingName !== null) fail();
      scope.pendingName = match[2];
      scope.childOpened = false;
      continue;
    }
    match = line.match(/^( *)1\.\.([0-9]+)$/);
    if (match) {
      const depth = structuralDepth(match[1]);
      const scope = scopeAtDepth(depth);
      const planned = canonicalInteger(match[2], 0);
      if (
        scope.closed
        || scope.pendingName !== null
        || planned !== scope.resultCount
      ) fail();
      scope.closed = true;
      if (depth > 0) {
        scopes.pop();
      } else {
        phase = 'summary';
      }
      continue;
    }
    if (
      /^(?:TAP(?=[ \t]|$)|ok(?=[ \t]|$)|not[ \t]+ok(?=[ \t]|$)|1\.\.|#[ \t]+Subtest(?=[: \t]|$)|#[ \t]+(?:tests|suites|pass|fail|cancelled|skipped|todo)(?=[ \t]|$)|#[ \t]+duration_ms(?=[ \t]|$))/.test(
        line.trimStart(),
      )
    ) fail();
    if (line === '' || line.startsWith(' ')) continue;
    fail();
  }
  if (
    phase !== 'done'
    || summaryIndex !== SUMMARY_KEYS.length
    || activeFence !== null
    || scopes.length !== 1
    || !scopes[0].closed
    || summaries.size !== SUMMARY_KEYS.length
  ) fail();
  const failures = results.filter(({ ok }) => !ok).map(({ name }) => name);
  if (
    summaries.get('tests') !== results.length
    || summaries.get('pass') !== (
      results.length
      - failures.length
      - summaries.get('cancelled')
      - summaries.get('skipped')
      - summaries.get('todo')
    )
    || summaries.get('fail') !== failures.length
  ) fail();
  const parsed = {};
  for (const key of SUMMARY_KEYS) parsed[key] = summaries.get(key);
  parsed.failures = failures;
  return parsed;
}

function sealedCancellationSource(root, sourceSeal, relative) {
  const records = sourceSeal.records.filter(({ path: value }) => value === relative);
  if (records.length !== 1) fail();
  const opened = readStableRootFile(root, relative);
  if (
    records[0].sha256 !== sha256(opened.bytes)
    || records[0].byte_length !== opened.bytes.length
  ) fail();
  return opened.bytes;
}

function cancellationOutcome(record, cancellationTypes) {
  ordinaryContainer(record);
  exactKeys(record, [
    'type',
    'name',
    'skip',
    'todo',
    'failure_type',
    'error_code',
    'error_name',
  ]);
  if (
    (record.type !== 'test:pass' && record.type !== 'test:fail')
    || typeof record.name !== 'string'
    || record.name.length === 0
    || typeof record.skip !== 'boolean'
    || typeof record.todo !== 'boolean'
    || (record.skip && record.todo)
  ) fail();
  if (record.type === 'test:pass') {
    if (
      record.failure_type !== null
      || record.error_code !== null
      || record.error_name !== null
    ) fail();
  } else {
    for (const value of [record.failure_type, record.error_code, record.error_name]) {
      if (value !== null && (typeof value !== 'string' || value.length === 0)) fail();
    }
  }
  if (record.skip) return 'skipped';
  if (record.todo) return 'todo';
  if (record.type === 'test:pass') return 'pass';
  return cancellationTypes.has(record.failure_type) ? 'cancelled' : 'fail';
}

function cancellationExecutableAuthority(executable) {
  const canonical = canonicalExecutable(executable);
  if (canonical !== executable) fail();
  let descriptor;
  try {
    const pathBefore = lstatSync(canonical, { bigint: true });
    if (
      !pathBefore.isFile()
      || pathBefore.isSymbolicLink()
      || (pathBefore.mode & 0o111n) === 0n
    ) fail();
    descriptor = openSync(canonical, fsConstants.O_RDONLY | fsConstants.O_NOFOLLOW);
    const descriptorBefore = fstatSync(descriptor, { bigint: true });
    const same = (left, right) => (
      left.isFile()
      && right.isFile()
      && !left.isSymbolicLink()
      && !right.isSymbolicLink()
      && left.dev === right.dev
      && left.ino === right.ino
      && left.mode === right.mode
      && left.size === right.size
      && left.mtimeNs === right.mtimeNs
      && left.ctimeNs === right.ctimeNs
    );
    if (!same(pathBefore, descriptorBefore)) fail();
    const bytes = readFileSync(descriptor);
    const descriptorAfter = fstatSync(descriptor, { bigint: true });
    const pathAfter = lstatSync(canonical, { bigint: true });
    if (
      !same(descriptorBefore, descriptorAfter)
      || !same(descriptorAfter, pathAfter)
      || descriptorAfter.size !== BigInt(bytes.length)
      || realpathSync(canonical) !== canonical
    ) fail();
    return {
      observation_model: 'node_descriptor_two_snapshot_not_atomic_exec',
      canonical_path: canonical,
      device: String(descriptorAfter.dev),
      inode: String(descriptorAfter.ino),
      mode: `0${Number(descriptorAfter.mode & 0o777n).toString(8).padStart(3, '0')}`,
      size: String(descriptorAfter.size),
      mtime_ns: String(descriptorAfter.mtimeNs),
      ctime_ns: String(descriptorAfter.ctimeNs),
      sha256: sha256(bytes),
      byte_length: bytes.length,
    };
  } finally {
    if (descriptor !== undefined) closeSync(descriptor);
  }
}

function cancellationEvidence(bytes, categories, root, sourceSeal, runtimeExecutables) {
  const value = parseJsonBytes(bytes, 'pretty');
  const exactVersions = categories
    .filter(({ requested_runtime: runtime }) => runtime !== null)
    .map(({ requested_runtime: runtime }) => runtime);
  exactKeys(value, [
    'evidence_version',
    'status',
    'exact_versions',
    'reporter',
    'fixture',
    'cancellation_failure_types',
    'rows',
  ]);
  if (
    value.evidence_version !== 46
    || value.status !== 'thirteen_runtime_cancellation_probe_green'
    || !Array.isArray(value.exact_versions)
    || !Array.isArray(value.rows)
    || value.rows.length !== exactVersions.length
  ) fail();
  exactJson(value.exact_versions, exactVersions);
  ordinaryContainer(value.reporter);
  ordinaryContainer(value.fixture);
  exactKeys(value.reporter, [
    'path',
    'sha256',
    'byte_length',
    'data_url_sha256',
    'data_url_byte_length',
  ]);
  exactKeys(value.fixture, ['path', 'sha256', 'byte_length']);
  if (
    value.reporter.path !== CANCELLATION_REPORTER_PATH
    || value.fixture.path !== CANCELLATION_FIXTURE_PATH
  ) fail();
  const reporterBytes = sealedCancellationSource(root, sourceSeal, CANCELLATION_REPORTER_PATH);
  const fixtureBytes = sealedCancellationSource(root, sourceSeal, CANCELLATION_FIXTURE_PATH);
  let reporterSource;
  try {
    reporterSource = new TextDecoder('utf-8', { fatal: true }).decode(reporterBytes);
  } catch {
    fail();
  }
  const reporterDataUrl =
    `data:text/javascript;charset=utf-8,${encodeURIComponent(reporterSource)}`;
  exactJson(value.reporter, {
    path: CANCELLATION_REPORTER_PATH,
    sha256: sha256(reporterBytes),
    byte_length: reporterBytes.length,
    data_url_sha256: sha256(reporterDataUrl),
    data_url_byte_length: Buffer.byteLength(reporterDataUrl),
  });
  exactJson(value.fixture, {
    path: CANCELLATION_FIXTURE_PATH,
    sha256: sha256(fixtureBytes),
    byte_length: fixtureBytes.length,
  });
  if (
    !Array.isArray(value.cancellation_failure_types)
    || value.cancellation_failure_types.length === 0
    || value.cancellation_failure_types.some((entry) => (
      typeof entry !== 'string' || entry.length === 0
    ))
    || new Set(value.cancellation_failure_types).size
      !== value.cancellation_failure_types.length
    || value.cancellation_failure_types.some((entry, index) => (
      index > 0 && value.cancellation_failure_types[index - 1] >= entry
    ))
  ) fail();
  exactJson(value.cancellation_failure_types, CANCELLATION_FAILURE_TYPES);
  const cancellationTypes = new Set(value.cancellation_failure_types);
  const executableAuthorityCache = new Map();
  const runtimeAuthorities = Array.isArray(runtimeExecutables)
    ? runtimeExecutables.map((executable) => {
        if (!executableAuthorityCache.has(executable)) {
          executableAuthorityCache.set(
            executable,
            cancellationExecutableAuthority(executable),
          );
        }
        return executableAuthorityCache.get(executable);
      })
    : null;
  const rowFailureTypes = [];
  let sharedCounts = null;
  const rows = value.rows.map((row, index) => {
    ordinaryContainer(row);
    exactKeys(row, [
      'requested_version',
      'reported_version',
      'test_process_attested_version',
      ...(runtimeAuthorities === null ? [] : ['executable_authority']),
      'version_command',
      'tap_command',
      'semantic_command',
      'tap_status',
      'semantic_status',
      'runner_summary',
      'cancellation_failure_types',
      'semantic_records',
      'semantic_summary',
      'cancelled_body_executed',
    ]);
    const runtime = exactVersions[index];
    const legacyCommand = `npx --yes --package node@${runtime} node`;
    const versionSuffix = ' --version';
    const commandPrefix = Array.isArray(runtimeExecutables)
      ? runtimeExecutables[index]
      : legacyCommand;
    if (
      Array.isArray(runtimeExecutables)
      && canonicalExecutable(commandPrefix) !== commandPrefix
    ) fail();
    if (runtimeAuthorities !== null) {
      exactJson(row.executable_authority, runtimeAuthorities[index]);
    }
    if (
      row.requested_version !== runtime
      || row.reported_version !== runtime
      || row.test_process_attested_version !== runtime
      || row.version_command !== `${commandPrefix}${versionSuffix}`
      || row.tap_command !== (
        `${commandPrefix} --test --test-reporter=tap ${CANCELLATION_FIXTURE_PATH}`
      )
      || row.semantic_command !== (
        `${commandPrefix} --test --test-reporter=${reporterDataUrl} `
          + CANCELLATION_FIXTURE_PATH
      )
      || row.tap_status !== 1
      || row.semantic_status !== 1
      || row.cancelled_body_executed !== false
    ) fail();
    ordinaryContainer(row.semantic_summary);
    ordinaryContainer(row.runner_summary);
    exactKeys(row.semantic_summary, SUMMARY_KEYS);
    exactKeys(row.runner_summary, [...SUMMARY_KEYS, 'duration_ms']);
    if (!Array.isArray(row.semantic_records)) fail();
    const counts = {};
    for (const key of SUMMARY_KEYS) counts[key] = 0;
    const derivedFailureTypes = [];
    for (const record of row.semantic_records) {
      const outcome = cancellationOutcome(record, cancellationTypes);
      counts.tests += 1;
      counts[outcome] += 1;
      if (outcome === 'cancelled') derivedFailureTypes.push(record.failure_type);
    }
    if (derivedFailureTypes.length === 0) fail();
    if (!Array.isArray(row.cancellation_failure_types)) fail();
    exactJson(row.cancellation_failure_types, derivedFailureTypes);
    exactJson(row.semantic_summary, counts);
    for (const key of SUMMARY_KEYS) {
      if (row.runner_summary[key] !== counts[key]) fail();
    }
    if (
      counts.tests
        !== counts.pass + counts.fail + counts.cancelled + counts.skipped + counts.todo
      || !Number.isFinite(row.runner_summary.duration_ms)
      || row.runner_summary.duration_ms < 0
    ) fail();
    if (sharedCounts === null) sharedCounts = cloneJson(counts);
    else exactJson(counts, sharedCounts);
    rowFailureTypes.push(...derivedFailureTypes);
    const aggregateCounts = {};
    for (const key of CANCELLATION_COUNT_KEYS) aggregateCounts[key] = counts[key];
    return {
      requested_runtime: runtime,
      reported_runtime: row.reported_version,
      test_process_attested_runtime: row.test_process_attested_version,
      counts: aggregateCounts,
    };
  });
  exactJson(
    value.cancellation_failure_types,
    [...new Set(rowFailureTypes)].sort(),
  );
  return { kind: 'cancellation_matrix', exact_versions: exactVersions, rows };
}

function sealIdentity(seal) {
  return {
    seal_path: seal.path,
    seal_sha256: seal.sha256,
    seal_byte_length: seal.byte_length,
    record_count: seal.record_count,
  };
}

function canonicalDirectory(value) {
  if (
    typeof value !== 'string'
    || !path.isAbsolute(value)
    || path.normalize(value) !== value
  ) fail();
  const canonical = realpathSync(value);
  const stats = lstatSync(canonical, { bigint: true });
  if (!stats.isDirectory() || stats.isSymbolicLink()) fail();
  return { canonical, stats };
}

function verifiedCallerTmpdirAuthority(value, expectedPath) {
  ordinaryContainer(value);
  exactKeys(value, ['canonical_path', 'device', 'inode', 'mode', 'empty']);
  const observed = canonicalDirectory(expectedPath);
  const liveMode = `0${Number(observed.stats.mode & 0o777n).toString(8).padStart(3, '0')}`;
  const liveEmpty = readdirSync(observed.canonical).length === 0;
  if (
    expectedPath !== observed.canonical
    || liveMode !== '0700'
    || liveEmpty !== true
    || value.mode !== '0700'
    || value.empty !== true
  ) fail();
  const expected = {
    canonical_path: observed.canonical,
    device: String(observed.stats.dev),
    inode: String(observed.stats.ino),
    mode: '0700',
    empty: true,
  };
  if (
    !/^(?:0|[1-9][0-9]*)$/.test(value.device)
    || !/^(?:0|[1-9][0-9]*)$/.test(value.inode)
  ) fail();
  exactJson(value, expected);
  return expected;
}

function structuredEvidence(category, stdout, root, sourceSeal) {
  const value = parseJsonBytes(stdout, 'compact');
  exactKeys(value, ['kind', 'verified', 'evidence']);
  if (value.kind !== category.evidence_kind || value.verified !== true) fail();
  const evidence = value.evidence;
  ordinaryContainer(evidence);
  let environmentTmpdir = null;
  if (
    category.evidence_kind === 'predecessor_seal'
    || category.evidence_kind === 'source_tree_seal'
    || category.evidence_kind === 'artifact_seal'
  ) {
    exactKeys(evidence, ['seal_path', 'seal_sha256', 'seal_byte_length', 'record_count']);
    if (
      typeof evidence.seal_path !== 'string'
      || !/^sha256:[0-9a-f]{64}$/.test(evidence.seal_sha256)
      || !Number.isSafeInteger(evidence.seal_byte_length)
      || evidence.seal_byte_length < 1
      || !Number.isSafeInteger(evidence.record_count)
      || evidence.record_count < 1
    ) fail();
    relativePath(evidence.seal_path);
    if (category.evidence_kind === 'predecessor_seal') {
      exactJson(evidence, PREDECESSOR_IDENTITY);
    } else if (category.evidence_kind === 'source_tree_seal') {
      exactJson(evidence, sealIdentity(sourceSeal));
      if (evidence.seal_sha256 !== sourceSeal.sha256) fail();
    } else {
      if (evidence.seal_path !== category.argv[2]) fail();
      const artifactSeal = verifySourceSeal(root, evidence.seal_path);
      exactJson(evidence, sealIdentity(artifactSeal));
    }
  } else if (category.evidence_kind === 'caller_tmpdir') {
    exactKeys(evidence, ['declared', 'canonical_path', 'actual_mode']);
    const observed = canonicalDirectory(evidence.declared);
    if (
      evidence.canonical_path !== observed.canonical
      || !/^0[0-7]{3}$/.test(evidence.actual_mode)
      || evidence.actual_mode
        !== `0${Number(observed.stats.mode & 0o777n).toString(8).padStart(3, '0')}`
    ) fail();
    environmentTmpdir = evidence.declared;
  } else if (category.evidence_kind === 'residue') {
    exactKeys(evidence, ['canonical_root', 'matching_paths']);
    const observed = canonicalDirectory(evidence.canonical_root);
    if (
      observed.canonical !== evidence.canonical_root
      || !Array.isArray(evidence.matching_paths)
      || evidence.matching_paths.length !== 0
    ) fail();
    const matching = readdirSync(observed.canonical).filter((name) => (
      name.startsWith('ai-sdlc-v46-authority-')
      || name.startsWith('ai-sdlc-v46-invocation-')
      || name.startsWith('ai-sdlc-v47-invocation-')
      || name.startsWith('ai-sdlc-v47-replay-')
    )).sort();
    exactJson(evidence.matching_paths, matching);
    environmentTmpdir = evidence.canonical_root;
  } else {
    fail();
  }
  return { value: cloneJson(value), environmentTmpdir };
}

function parsedCategoryEvidence(
  category,
  stdout,
  stderr,
  categories,
  root,
  sourceSeal,
  runtimeExecutables,
) {
  if (category.tap) {
    const tap = parseTap(stdout);
    if (category.evidence_kind === 'full_enoent_tap') {
      exactJson(tap.failures, FULL_FAILURES);
      if (
        tap.fail !== FULL_FAILURES.length
        || tap.tests < FULL_FAILURES.length
        || tap.cancelled !== 0
        || tap.skipped !== 0
        || tap.todo !== 0
      ) fail();
    } else if (
      tap.tests <= 0
      || tap.pass !== tap.tests
      || tap.fail !== 0
      || tap.cancelled !== 0
      || tap.skipped !== 0
      || tap.todo !== 0
      || tap.failures.length !== 0
    ) {
      fail();
    }
    return { tap, category_evidence: null, environment_tmpdir: null };
  }
  if (stderr.length !== 0) fail();
  if (category.evidence_kind === 'cancellation_matrix') {
    return {
      tap: null,
      category_evidence: cancellationEvidence(
        stdout,
        categories,
        root,
        sourceSeal,
        runtimeExecutables,
      ),
      environment_tmpdir: null,
    };
  }
  if (category.evidence_kind === 'silent_success') {
    if (stdout.length !== 0) fail();
    return {
      tap: null,
      category_evidence: { kind: 'silent_success' },
      environment_tmpdir: null,
    };
  }
  const structured = structuredEvidence(category, stdout, root, sourceSeal);
  return {
    tap: null,
    category_evidence: structured.value,
    environment_tmpdir: structured.environmentTmpdir,
  };
}

function streamReceipt(bytes) {
  return { sha256: sha256(bytes), byte_length: bytes.length, truncated: false };
}

function canonicalExecutable(value) {
  if (
    typeof value !== 'string'
    || !path.isAbsolute(value)
    || path.normalize(value) !== value
  ) fail();
  const lexicalBefore = lstatSync(value, { bigint: true });
  if (!lexicalBefore.isFile() && !lexicalBefore.isSymbolicLink()) fail();
  const linkBefore = lexicalBefore.isSymbolicLink() ? readlinkSync(value) : null;
  const canonical = realpathSync(value);
  const opened = readStableCanonicalFile(canonical);
  if ((opened.stats.mode & 0o111n) === 0n) fail();
  const lexicalAfter = lstatSync(value, { bigint: true });
  const linkAfter = lexicalAfter.isSymbolicLink() ? readlinkSync(value) : null;
  if (
    !sameStableFile(lexicalBefore, lexicalAfter)
    || linkBefore !== linkAfter
    || realpathSync(value) !== canonical
  ) fail();
  return canonical;
}

function executableObservation(value) {
  if (
    typeof value !== 'string'
    || !path.isAbsolute(value)
    || path.normalize(value) !== value
  ) fail();
  const lexicalBefore = lstatSync(value, { bigint: true });
  if (!lexicalBefore.isFile() && !lexicalBefore.isSymbolicLink()) fail();
  const linkBefore = lexicalBefore.isSymbolicLink() ? readlinkSync(value) : null;
  const canonical = realpathSync(value);
  const opened = readStableCanonicalFile(canonical);
  if ((opened.stats.mode & 0o111n) === 0n) fail();
  const lexicalAfter = lstatSync(value, { bigint: true });
  const linkAfter = lexicalAfter.isSymbolicLink() ? readlinkSync(value) : null;
  if (
    !sameStableFile(lexicalBefore, lexicalAfter)
    || linkBefore !== linkAfter
    || realpathSync(value) !== canonical
  ) fail();
  return {
    lexical_path: value,
    lexical_type: lexicalBefore.isSymbolicLink() ? 'symbolic_link' : 'regular_file',
    readlink_target: linkBefore,
    canonical_path: canonical,
    device: String(opened.stats.dev),
    inode: String(opened.stats.ino),
    mode: `0${Number(opened.stats.mode & 0o777n).toString(8).padStart(3, '0')}`,
    sha256: sha256(opened.bytes),
    byte_length: opened.bytes.length,
  };
}

function cachedExecutableObservation(cache, value) {
  if (!cache.has(value)) cache.set(value, executableObservation(value));
  return cache.get(value);
}

function reverifyExecutableObservations(cache) {
  for (const [value, observation] of cache) {
    exactJson(executableObservation(value), observation);
  }
}

function resolverArgv(launcherTarget, version) {
  return [
    launcherTarget,
    '--yes',
    '--package',
    `node@${version}`,
    '--',
    'node',
    '-p',
    'process.execPath',
  ];
}

function verifyReceiptExecutableAuthority(
  receipt,
  category,
  targetObservation,
  currentObservation,
  launcher,
) {
  ordinaryContainer(receipt.executable_authority);
  exactKeys(receipt.executable_authority, [
    'mode',
    'resolver_argv',
    'resolved_path',
    'resolver_node',
    'before_version',
    'before_payload',
    'after_payload',
  ]);
  const runtime = category.requested_runtime !== null;
  exactJson(receipt.executable_authority, {
    mode: runtime ? 'npx_resolved_runtime' : 'current_process',
    resolver_argv: runtime
      ? resolverArgv(launcher.realpath_target, category.requested_runtime)
      : null,
    resolved_path: targetObservation.canonical_path,
    resolver_node: runtime
      ? { before: currentObservation, after: currentObservation }
      : null,
    before_version: targetObservation,
    before_payload: targetObservation,
    after_payload: targetObservation,
  });
}

function categoryUsesTmpdir(category) {
  return category.category === 'caller_tmpdir_descriptor' || category.category === 'residue_check';
}

function expectedEnvironment(executable, category, evidenceTmpdir) {
  if (categoryUsesTmpdir(category) !== (typeof evidenceTmpdir === 'string')) fail();
  const environment = {
    ...BASE_ENVIRONMENT,
    ...(categoryUsesTmpdir(category) ? { TMPDIR: evidenceTmpdir } : {}),
    PATH: [...new Set([path.dirname(executable), '/usr/bin', '/bin'])].join(path.delimiter),
  };
  const bytes = Buffer.from(`${JSON.stringify(environment)}\n`);
  return { values: environment, receipt: {
    keys: Object.keys(environment),
    sha256: sha256(bytes),
    byte_length: bytes.length,
  } };
}

function observeNpx(environment) {
  let lexical;
  let before;
  for (const directory of environment.PATH.split(path.delimiter)) {
    const candidate = path.join(directory, 'npx');
    try {
      before = lstatSync(candidate, { bigint: true });
      lexical = candidate;
      break;
    } catch (error) {
      if (error?.code !== 'ENOENT') fail();
    }
  }
  if (lexical === undefined || (!before.isFile() && !before.isSymbolicLink())) fail();
  const linkBefore = before.isSymbolicLink() ? readlinkSync(lexical) : null;
  const target = realpathSync(lexical);
  const opened = readStableCanonicalFile(target);
  const after = lstatSync(lexical, { bigint: true });
  const linkAfter = after.isSymbolicLink() ? readlinkSync(lexical) : null;
  if (!sameStableFile(before, after) || linkBefore !== linkAfter || realpathSync(lexical) !== target) {
    fail();
  }
  return {
    lexical_path: lexical,
    lexical_type: before.isSymbolicLink() ? 'symbolic_link' : 'regular_file',
    lexical_mode: `0${Number(before.mode & 0o777n).toString(8).padStart(3, '0')}`,
    lexical_device: String(before.dev),
    lexical_inode: String(before.ino),
    lexical_byte_length: Number(before.size),
    readlink_target: linkBefore,
    realpath_target: target,
    target_sha256: sha256(opened.bytes),
    target_byte_length: opened.bytes.length,
  };
}

function expectedTree(root, sourceSeal, canonicalCwd, copied) {
  return {
    tree_identity: sourceSeal.sha256,
    canonical_cwd: canonicalCwd,
    current_canonical_cwd: root,
    copied_root_distinct: copied,
    copy_mtimes_refreshed: copied,
    source_tree_seal: {
      path: sourceSeal.path,
      sha256: sourceSeal.sha256,
      byte_length: sourceSeal.byte_length,
      record_count: sourceSeal.record_count,
      records: cloneJson(sourceSeal.records),
    },
  };
}

function rebuildTree(root, sourceSeal, category, declaredCwd) {
  const copied = category.category === 'pre_aggregate_core_copy';
  const canonicalCwd = canonicalDirectory(declaredCwd).canonical;
  if (copied !== (canonicalCwd !== root)) fail();
  if (copied) {
    const copySeal = verifySourceSeal(canonicalCwd, sourceSeal.path);
    if (
      copySeal.sha256 !== sourceSeal.sha256
      || copySeal.byte_length !== sourceSeal.byte_length
      || copySeal.record_count !== sourceSeal.record_count
    ) fail();
    exactJson(copySeal.records, sourceSeal.records);
    if (
      copySeal.record_mtimes.length !== sourceSeal.record_mtimes.length
      || copySeal.record_mtimes.some(
        (mtime, index) => !(mtime > sourceSeal.record_mtimes[index]),
      )
    ) fail();
  }
  return expectedTree(root, sourceSeal, canonicalCwd, copied);
}

function verifyReceipt(
  root,
  sourceSeal,
  expectedCurrentRuntime,
  categories,
  category,
  entry,
  evidenceCurrentExecutable,
  runtimeExecutables,
  executableObservations,
) {
  const stdoutOpened = readStableRootFile(root, entry.stdout_path);
  const stderrOpened = readStableRootFile(root, entry.stderr_path);
  const receiptOpened = readStableRootFile(root, entry.receipt_path);
  const receipt = parseJsonBytes(receiptOpened.bytes, 'pretty');
  exactKeys(receipt, [
    'protocol',
    'scope',
    'category',
    'argv',
    'captured_executable',
    'requested_runtime',
    'reported_runtime',
    'canonical_cwd',
    'tree_identity',
    'tree_authority',
    'environment',
    'executable_authority',
    'launcher_authority',
    'started_at',
    'ended_at',
    'duration_ms',
    'status',
    'signal',
    'output_limit_bytes',
    'stdout',
    'stderr',
    'tap',
    'category_evidence',
  ]);
  const parsed = parsedCategoryEvidence(
    category,
    stdoutOpened.bytes,
    stderrOpened.bytes,
    categories,
    root,
    sourceSeal,
    runtimeExecutables,
  );
  const executable = canonicalExecutable(receipt.captured_executable);
  const currentExecutable = evidenceCurrentExecutable;
  const rebuiltTree = rebuildTree(root, sourceSeal, category, receipt.canonical_cwd);
  const requestedRuntime = category.requested_runtime ?? expectedCurrentRuntime;
  const start = Date.parse(receipt.started_at);
  const end = Date.parse(receipt.ended_at);
  if (
    receipt.protocol !== RECEIPT_PROTOCOL
    || receipt.scope !== SCOPE
    || receipt.category !== category.category
    || (category.requested_runtime === null
      && (
        receipt.captured_executable !== currentExecutable
        || requestedRuntime !== expectedCurrentRuntime
      ))
    || (category.requested_runtime !== null
      && receipt.captured_executable !== executable)
    || receipt.requested_runtime !== requestedRuntime
    || receipt.reported_runtime !== requestedRuntime
    || receipt.canonical_cwd !== rebuiltTree.canonical_cwd
    || receipt.tree_identity !== sourceSeal.sha256
    || !Number.isFinite(start)
    || !Number.isFinite(end)
    || new Date(start).toISOString() !== receipt.started_at
    || new Date(end).toISOString() !== receipt.ended_at
    || start <= sourceSeal.mtime_ms
    || end <= start
    || receipt.duration_ms !== end - start
    || receipt.status !== category.expected_status
    || receipt.signal !== category.expected_signal
    || receipt.output_limit_bytes !== category.output_limit_bytes
    || stdoutOpened.bytes.length >= category.output_limit_bytes
    || stderrOpened.bytes.length >= category.output_limit_bytes
  ) fail();
  exactJson(receipt.argv, category.argv);
  exactKeys(receipt.stdout, ['sha256', 'byte_length', 'truncated']);
  exactKeys(receipt.stderr, ['sha256', 'byte_length', 'truncated']);
  exactJson(receipt.stdout, streamReceipt(stdoutOpened.bytes));
  exactJson(receipt.stderr, streamReceipt(stderrOpened.bytes));
  exactKeys(receipt.tree_authority, ['pre_tree', 'post_tree', 'agreement']);
  if (receipt.tree_authority.agreement !== true) fail();
  exactJson(receipt.tree_authority.pre_tree, receipt.tree_authority.post_tree);
  exactJson(receipt.tree_authority.post_tree, rebuiltTree);
  const environment = expectedEnvironment(
    category.requested_runtime === null ? executable : currentExecutable,
    category,
    parsed.environment_tmpdir,
  );
  exactJson(receipt.environment, environment.receipt);
  let launcher = null;
  if (category.requested_runtime !== null) {
    const observation = observeNpx(environment.values);
    launcher = observation;
    exactJson(receipt.launcher_authority, {
      command: 'npx',
      package: category.requested_runtime === null
        ? null
        : `node@${category.requested_runtime}`,
      before: observation,
      after: observation,
    });
  } else if (receipt.launcher_authority !== null) {
    fail();
  }
  const targetObservation = cachedExecutableObservation(
    executableObservations,
    receipt.captured_executable,
  );
  const currentObservation = cachedExecutableObservation(
    executableObservations,
    currentExecutable,
  );
  verifyReceiptExecutableAuthority(
    receipt,
    category,
    targetObservation,
    currentObservation,
    launcher,
  );
  exactJson(receipt.tap, parsed.tap);
  exactJson(receipt.category_evidence, parsed.category_evidence);
  return {
    evidence: {
      category: category.category,
      stdout: {
        path: entry.stdout_path,
        sha256: sha256(stdoutOpened.bytes),
        byte_length: stdoutOpened.bytes.length,
      },
      stderr: {
        path: entry.stderr_path,
        sha256: sha256(stderrOpened.bytes),
        byte_length: stderrOpened.bytes.length,
      },
      receipt: {
        path: entry.receipt_path,
        sha256: sha256(receiptOpened.bytes),
        byte_length: receiptOpened.bytes.length,
      },
      started_at: receipt.started_at,
      ended_at: receipt.ended_at,
    },
    verification: {
      tap: cloneJson(parsed.tap),
      category_evidence: cloneJson(parsed.category_evidence),
    },
    temporal: { start, end },
  };
}

function verifyRequest(request) {
  structuralJson(request);
  exactKeys(request, [
    'package_root',
    'source_tree_seal_path',
    'expected_current_runtime',
    'entries',
  ]);
  if (
    typeof request.package_root !== 'string'
    || request.package_root.length === 0
    || typeof request.source_tree_seal_path !== 'string'
    || typeof request.expected_current_runtime !== 'string'
    || !/^[0-9]+\.[0-9]+\.[0-9]+$/.test(request.expected_current_runtime)
    || !Array.isArray(request.entries)
    || request.entries.length !== V47_EVIDENCE_CATEGORIES.length
  ) fail();
  const root = realpathSync(request.package_root);
  const rootStats = lstatSync(root, { bigint: true });
  if (!rootStats.isDirectory() || rootStats.isSymbolicLink()) fail();
  relativePath(request.source_tree_seal_path);
  const usedPaths = new Set([request.source_tree_seal_path]);
  for (let index = 0; index < request.entries.length; index += 1) {
    const entry = request.entries[index];
    const category = V47_EVIDENCE_CATEGORIES[index];
    ordinaryContainer(entry);
    exactKeys(entry, ['category', 'stdout_path', 'stderr_path', 'receipt_path']);
    if (entry.category !== category.category) fail();
    for (const key of ['stdout_path', 'stderr_path', 'receipt_path']) {
      relativePath(entry[key]);
      if (usedPaths.has(entry[key])) fail();
      usedPaths.add(entry[key]);
    }
  }
  const sourceSeal = verifySourceSeal(root, request.source_tree_seal_path);
  return { root, sourceSeal };
}

function independentSyntheticCurrentExecutable(root, request) {
  let evidenceCurrentExecutable = null;
  for (let index = 0; index < V47_EVIDENCE_CATEGORIES.length; index += 1) {
    const category = V47_EVIDENCE_CATEGORIES[index];
    if (category.requested_runtime !== null) continue;
    const receiptOpened = readStableRootFile(root, request.entries[index].receipt_path);
    const receipt = parseJsonBytes(receiptOpened.bytes, 'pretty');
    const executable = canonicalExecutable(receipt.captured_executable);
    if (receipt.captured_executable !== executable) fail();
    if (evidenceCurrentExecutable === null) {
      evidenceCurrentExecutable = executable;
    } else if (executable !== evidenceCurrentExecutable) {
      fail();
    }
  }
  if (evidenceCurrentExecutable === null) fail();
  return evidenceCurrentExecutable;
}

function deriveAggregate(request) {
  const { root, sourceSeal } = verifyRequest(request);
  const artifactSeal = verifySourceSeal(root, ARTIFACT_SEAL_PATH);
  const artifactPaths = artifactSeal.records.map(({ path: value }) => value);
  const hasManifest = artifactPaths.includes(AGGREGATE_REQUEST_PATH);
  const hasPipeline = artifactPaths.includes(V47_PIPELINE_REQUEST_PATH);
  if (hasManifest !== hasPipeline) fail();
  let runtimeExecutables = null;
  let evidenceCurrentExecutable;
  if (hasManifest) {
    const closure = manifestArtifactClosure(
      path.join(root, AGGREGATE_REQUEST_PATH),
      path.join(root, AGGREGATE_OUTPUT_PATH),
    );
    exactJson(closure.library_request, request);
    evidenceCurrentExecutable = closure.evidence_current_executable;
    runtimeExecutables = closure.pipeline_request.category_requests
      .filter((_, index) => V47_EVIDENCE_CATEGORIES[index].requested_runtime !== null)
      .map(({ captured_executable: value }) => value);
  } else {
    evidenceCurrentExecutable = independentSyntheticCurrentExecutable(root, request);
  }
  const evidence = [];
  const verification = {};
  const executableObservations = new Map();
  let previousEnd = sourceSeal.mtime_ms;
  for (let index = 0; index < V47_EVIDENCE_CATEGORIES.length; index += 1) {
    const category = V47_EVIDENCE_CATEGORIES[index];
    const artifactCategory = index === V47_EVIDENCE_CATEGORIES.length - 1;
    if (artifactCategory && !(artifactSeal.mtime_ms > previousEnd)) fail();
    const verified = verifyReceipt(
      root,
      sourceSeal,
      request.expected_current_runtime,
      V47_EVIDENCE_CATEGORIES,
      category,
      request.entries[index],
      evidenceCurrentExecutable,
      runtimeExecutables,
      executableObservations,
    );
    if (
      verified.temporal.start <= previousEnd
      || (artifactCategory && verified.temporal.start <= artifactSeal.mtime_ms)
    ) fail();
    previousEnd = verified.temporal.end;
    evidence.push(verified.evidence);
    verification[category.category] = verified.verification;
  }
  const finalSourceSeal = verifySourceSeal(root, request.source_tree_seal_path);
  const finalArtifactSeal = verifySourceSeal(root, ARTIFACT_SEAL_PATH);
  reverifyExecutableObservations(executableObservations);
  exactJson(sealIdentity(finalSourceSeal), sealIdentity(sourceSeal));
  exactJson(finalSourceSeal.records, sourceSeal.records);
  if (
    finalSourceSeal.mtime_ns !== sourceSeal.mtime_ns
    || finalSourceSeal.record_mtimes.length !== sourceSeal.record_mtimes.length
    || finalSourceSeal.record_mtimes.some(
      (mtime, index) => mtime !== sourceSeal.record_mtimes[index],
    )
  ) fail();
  exactJson(sealIdentity(finalArtifactSeal), sealIdentity(artifactSeal));
  exactJson(finalArtifactSeal.records, artifactSeal.records);
  if (
    finalArtifactSeal.mtime_ns !== artifactSeal.mtime_ns
    || finalArtifactSeal.record_mtimes.length !== artifactSeal.record_mtimes.length
    || finalArtifactSeal.record_mtimes.some(
      (mtime, index) => mtime !== artifactSeal.record_mtimes[index],
    )
  ) fail();
  return deepFreeze({
    protocol: AGGREGATE_PROTOCOL,
    scope: AGGREGATE_SCOPE,
    self_excluded: true,
    future_append_only_paths_not_claimed: true,
    source_tree_seal: {
      path: sourceSeal.path,
      sha256: sourceSeal.sha256,
      byte_length: sourceSeal.byte_length,
      record_count: sourceSeal.record_count,
      records: cloneJson(sourceSeal.records),
    },
    category_order: V47_EVIDENCE_CATEGORIES.map(({ category }) => category),
    evidence,
    verification: {
      scope: SCOPE,
      categories: verification,
    },
  });
}

function requireAbsent(absolute) {
  try {
    lstatSync(absolute);
    fail();
  } catch (error) {
    if (error?.message === ERROR) throw error;
    if (error?.code !== 'ENOENT') fail();
  }
}

function independentPipelineRequest(
  root,
  relative,
  manifestRelative,
  manifest,
  libraryRequest,
  sourceSeal,
) {
  if (relative !== V47_PIPELINE_REQUEST_PATH) fail();
  const opened = readStableRootFile(root, relative);
  const request = parseJsonBytes(opened.bytes, 'pretty');
  exactKeys(request, [
    'package_root',
    'source_tree_seal_path',
    'artifact_seal_path',
    'request_manifest_path',
    'refresher_path',
    'expected_current_runtime',
    'expected_output_path',
    'category_requests',
  ]);
  if (
    request.package_root !== root
    || request.source_tree_seal_path !== SOURCE_TREE_SEAL_PATH
    || request.artifact_seal_path !== ARTIFACT_SEAL_PATH
    || request.request_manifest_path !== manifestRelative
    || request.refresher_path !== REFRESHER_PATH
    || request.expected_current_runtime !== libraryRequest.expected_current_runtime
    || request.expected_current_runtime !== manifest.expected_current_runtime
    || request.expected_output_path !== AGGREGATE_OUTPUT_PATH
    || !Array.isArray(request.category_requests)
    || request.category_requests.length !== V47_EVIDENCE_CATEGORIES.length
  ) fail();
  let observedTmpdirAuthority = null;
  let evidenceCurrentExecutable = null;
  for (let index = 0; index < request.category_requests.length; index += 1) {
    const category = V47_EVIDENCE_CATEGORIES[index];
    const categoryRequest = request.category_requests[index];
    ordinaryContainer(categoryRequest);
    exactKeys(categoryRequest, [
      'category',
      'captured_executable',
      'requested_runtime',
      'cwd',
      'current_cwd',
      'tree_identity',
      'caller_tmpdir_authority',
      'env',
    ]);
    const executable = canonicalExecutable(categoryRequest.captured_executable);
    const cwd = canonicalDirectory(categoryRequest.cwd).canonical;
    const copyCategory = category.category === 'pre_aggregate_core_copy';
    const tmpdirCategory = (
      category.category === 'caller_tmpdir_descriptor'
      || category.category === 'residue_check'
    );
    const expectedRuntime = category.requested_runtime ?? request.expected_current_runtime;
    if (
      categoryRequest.category !== category.category
      || categoryRequest.captured_executable !== executable
      || categoryRequest.requested_runtime !== expectedRuntime
      || (category.requested_runtime === null
        && (
          categoryRequest.requested_runtime !== request.expected_current_runtime
        ))
      || (category.requested_runtime !== null
        && categoryRequest.captured_executable !== executable)
      || categoryRequest.current_cwd !== root
      || categoryRequest.tree_identity !== sourceSeal.sha256
      || (copyCategory ? cwd === root : cwd !== root)
    ) fail();
    if (category.requested_runtime === null) {
      if (evidenceCurrentExecutable === null) {
        evidenceCurrentExecutable = executable;
      } else if (executable !== evidenceCurrentExecutable) {
        fail();
      }
    }
    exactKeys(
      categoryRequest.env,
      tmpdirCategory ? ['LANG', 'LC_ALL', 'TZ', 'TMPDIR'] : ['LANG', 'LC_ALL', 'TZ'],
    );
    exactJson(
      {
        LANG: categoryRequest.env.LANG,
        LC_ALL: categoryRequest.env.LC_ALL,
        TZ: categoryRequest.env.TZ,
      },
      BASE_ENVIRONMENT,
    );
    if (tmpdirCategory) {
      const authority = verifiedCallerTmpdirAuthority(
        categoryRequest.caller_tmpdir_authority,
        categoryRequest.env.TMPDIR,
      );
      if (observedTmpdirAuthority === null) observedTmpdirAuthority = authority;
      else exactJson(authority, observedTmpdirAuthority);
    } else if (categoryRequest.caller_tmpdir_authority !== null) fail();
    const environment = {
      ...cloneJson(categoryRequest.env),
      PATH: [...new Set([
        path.dirname(
          category.requested_runtime === null ? executable : evidenceCurrentExecutable,
        ),
        '/usr/bin',
        '/bin',
      ])].join(path.delimiter),
    };
    const environmentBytes = Buffer.from(`${JSON.stringify(environment)}\n`);
    const receiptOpened = readStableRootFile(
      root,
      libraryRequest.entries[index].receipt_path,
    );
    const receipt = parseJsonBytes(receiptOpened.bytes, 'pretty');
    if (
      receipt.category !== category.category
      || receipt.captured_executable !== categoryRequest.captured_executable
      || receipt.requested_runtime !== categoryRequest.requested_runtime
      || receipt.canonical_cwd !== cwd
      || receipt.tree_identity !== categoryRequest.tree_identity
    ) fail();
    exactJson(receipt.environment, {
      keys: Object.keys(environment),
      sha256: sha256(environmentBytes),
      byte_length: environmentBytes.length,
    });
  }
  if (observedTmpdirAuthority === null || evidenceCurrentExecutable === null) fail();
  return {
    request,
    evidenceCurrentExecutable,
    bytes: Buffer.from(opened.bytes),
    stats: opened.stats,
  };
}

function manifestArtifactClosure(manifestPath, outputArgument) {
  const manifestOpened = readStableCanonicalFile(manifestPath);
  const manifest = parseJsonBytes(manifestOpened.bytes, 'pretty');
  exactKeys(manifest, [
    'package_root',
    'pipeline_request_path',
    'source_tree_seal_path',
    'artifact_seal_path',
    'refresher_path',
    'artifact_seal_exclusions',
    'expected_current_runtime',
    'expected_output_path',
    'entries',
  ]);
  const rootObservation = canonicalDirectory(manifest.package_root);
  const root = rootObservation.canonical;
  if (
    manifest.package_root !== root
    || manifest.pipeline_request_path !== V47_PIPELINE_REQUEST_PATH
    || manifest.source_tree_seal_path !== SOURCE_TREE_SEAL_PATH
    || manifest.artifact_seal_path !== ARTIFACT_SEAL_PATH
    || manifest.refresher_path !== REFRESHER_PATH
    || manifest.expected_output_path !== AGGREGATE_OUTPUT_PATH
  ) fail();
  const manifestRelative = path.relative(root, manifestPath);
  relativePath(manifestRelative);
  if (!physicallyWithinRoot(root, manifestPath)) fail();
  const libraryRequest = {
    package_root: root,
    source_tree_seal_path: manifest.source_tree_seal_path,
    expected_current_runtime: manifest.expected_current_runtime,
    entries: cloneJson(manifest.entries),
  };
  const verifiedRequest = verifyRequest(libraryRequest);
  const pipelineRequest = independentPipelineRequest(
    root,
    manifest.pipeline_request_path,
    manifestRelative,
    manifest,
    libraryRequest,
    verifiedRequest.sourceSeal,
  );
  const artifactEntry = libraryRequest.entries.find(
    ({ category }) => category === 'artifact_seal_verification',
  );
  if (artifactEntry === undefined) fail();
  ordinaryContainer(manifest.artifact_seal_exclusions);
  exactKeys(manifest.artifact_seal_exclusions, [
    'artifact_seal_path',
    'aggregate_output_path',
    'chronological_category',
    'chronological_paths',
  ]);
  exactJson(manifest.artifact_seal_exclusions, {
    artifact_seal_path: ARTIFACT_SEAL_PATH,
    aggregate_output_path: AGGREGATE_OUTPUT_PATH,
    chronological_category: artifactEntry.category,
    chronological_paths: [
      artifactEntry.stdout_path,
      artifactEntry.stderr_path,
      artifactEntry.receipt_path,
    ],
  });
  if (
    !verifiedRequest.sourceSeal.records.some(
      ({ path: value }) => value === manifest.refresher_path,
    )
  ) fail();
  const closurePaths = [...new Set([
    manifestRelative,
    V47_PIPELINE_REQUEST_PATH,
    SOURCE_TREE_SEAL_PATH,
    ...verifiedRequest.sourceSeal.records.map(({ path: value }) => value),
    ...libraryRequest.entries.flatMap((entry) => (
      entry.category === artifactEntry.category
        ? []
        : [entry.stdout_path, entry.stderr_path, entry.receipt_path]
    )),
  ])].sort();
  const artifactSeal = verifySourceSeal(root, ARTIFACT_SEAL_PATH);
  exactJson(
    artifactSeal.records.map(({ path: value }) => value),
    closurePaths,
  );
  const fixtureRefresher = readStableRootFile(root, REFRESHER_PATH);
  const runningRefresher = readStableCanonicalFile(
    realpathSync(fileURLToPath(import.meta.url)),
  );
  if (!fixtureRefresher.bytes.equals(runningRefresher.bytes)) fail();
  if (
    typeof outputArgument !== 'string'
    || !path.isAbsolute(outputArgument)
    || path.normalize(outputArgument) !== outputArgument
  ) fail();
  const expectedOutput = path.join(root, AGGREGATE_OUTPUT_PATH);
  if (outputArgument !== expectedOutput || !physicallyWithinRoot(root, expectedOutput)) fail();
  const outputParent = path.dirname(expectedOutput);
  if (canonicalDirectory(outputParent).canonical !== outputParent) fail();
  requireAbsent(expectedOutput);
  return {
    artifact_identity: sealIdentity(artifactSeal),
    closure_paths: closurePaths,
    library_request: libraryRequest,
    pipeline_request: pipelineRequest.request,
    evidence_current_executable: pipelineRequest.evidenceCurrentExecutable,
    pipeline_request_bytes: pipelineRequest.bytes,
    pipeline_request_stats: pipelineRequest.stats,
    manifest_bytes: Buffer.from(manifestOpened.bytes),
    manifest_stats: manifestOpened.stats,
    output_path: expectedOutput,
    root,
  };
}

function readCliInjections(injections) {
  if (injections === undefined) {
    return {
      publish: linkSync,
      stdout: (bytes) => process.stdout.write(bytes),
      stderr: (bytes) => process.stderr.write(bytes),
    };
  }
  ordinaryContainer(injections);
  exactKeys(injections, ['publish', 'stdout', 'stderr']);
  const values = {};
  for (const key of ['publish', 'stdout', 'stderr']) {
    const descriptor = Reflect.getOwnPropertyDescriptor(injections, key);
    if (!descriptor || !Object.hasOwn(descriptor, 'value') || typeof descriptor.value !== 'function') {
      fail();
    }
    values[key] = descriptor.value;
  }
  return values;
}

function removePathWithIdentity(absolute, identity) {
  const quarantine = path.join(
    path.dirname(absolute),
    `.${path.basename(absolute)}.v47-quarantine-${process.pid}-${randomBytes(16).toString('hex')}`,
  );
  try {
    renameSync(absolute, quarantine);
  } catch (error) {
    if (error?.code === 'ENOENT') return null;
    fail();
  }
  const quarantined = lstatSync(quarantine, { bigint: true });
  if (
    !quarantined.isSymbolicLink()
    && quarantined.isFile()
    && quarantined.dev === identity.dev
    && quarantined.ino === identity.ino
  ) {
    unlinkSync(quarantine);
    return null;
  }
  try {
    linkSync(quarantine, absolute);
  } catch (error) {
    if (error?.code !== 'EEXIST') return quarantine;
  }
  return quarantine;
}

function publishAggregate(outputPath, bytes, publish) {
  const parent = path.dirname(outputPath);
  const tempPath = path.join(
    parent,
    `.${path.basename(outputPath)}.tmp-${process.pid}-${randomBytes(16).toString('hex')}`,
  );
  let descriptor;
  let directoryDescriptor;
  let tempCreated = false;
  let tempIdentity;
  try {
    requireAbsent(outputPath);
    descriptor = openSync(
      tempPath,
      fsConstants.O_WRONLY
        | fsConstants.O_CREAT
        | fsConstants.O_EXCL
        | fsConstants.O_NOFOLLOW,
      0o600,
    );
    tempCreated = true;
    tempIdentity = fstatSync(descriptor, { bigint: true });
    fchmodSync(descriptor, 0o600);
    let offset = 0;
    while (offset < bytes.length) {
      const written = writeSync(descriptor, bytes, offset, bytes.length - offset);
      if (!Number.isSafeInteger(written) || written <= 0) fail();
      offset += written;
    }
    fsyncSync(descriptor);
    const completedIdentity = fstatSync(descriptor, { bigint: true });
    if (
      !completedIdentity.isFile()
      || completedIdentity.dev !== tempIdentity.dev
      || completedIdentity.ino !== tempIdentity.ino
      || completedIdentity.size !== BigInt(bytes.length)
      || Number(completedIdentity.mode & 0o777n) !== 0o600
    ) fail();
    tempIdentity = completedIdentity;
    closeSync(descriptor);
    descriptor = undefined;
    publish(tempPath, outputPath);
    const outputIdentity = lstatSync(outputPath, { bigint: true });
    if (
      !outputIdentity.isFile()
      || outputIdentity.isSymbolicLink()
      || outputIdentity.dev !== tempIdentity.dev
      || outputIdentity.ino !== tempIdentity.ino
      || outputIdentity.size !== tempIdentity.size
      || Number(outputIdentity.mode & 0o777n) !== 0o600
    ) fail();
    directoryDescriptor = openSync(
      parent,
      fsConstants.O_RDONLY | (fsConstants.O_DIRECTORY ?? 0),
    );
    fsyncSync(directoryDescriptor);
    closeSync(directoryDescriptor);
    directoryDescriptor = undefined;
  } catch (error) {
    if (tempIdentity !== undefined) removePathWithIdentity(outputPath, tempIdentity);
    throw error;
  } finally {
    if (descriptor !== undefined) closeSync(descriptor);
    if (directoryDescriptor !== undefined) closeSync(directoryDescriptor);
    if (tempCreated && tempIdentity !== undefined) {
      removePathWithIdentity(tempPath, tempIdentity);
    }
  }
}

export function verifyV47AggregateRefreshRequestForContract(request) {
  try {
    verifyRequest(request);
    return deepFreeze(cloneJson(request));
  } catch {
    fail();
  }
}

export function refreshV47AggregateFromEvidenceForContract(request) {
  try {
    return deriveAggregate(request);
  } catch {
    fail();
  }
}

export function runV47AggregateRefreshCliForContract(argv, injections) {
  let io = readCliInjections();
  try {
    io = readCliInjections(injections);
    structuralJson(argv);
    if (
      argv.length !== 4
      || argv[0] !== '--request'
      || argv[2] !== '--output'
    ) fail();
    const before = manifestArtifactClosure(argv[1], argv[3]);
    const aggregate = deriveAggregate(before.library_request);
    const after = manifestArtifactClosure(argv[1], argv[3]);
    if (
      !sameStableFile(before.manifest_stats, after.manifest_stats)
      || !before.manifest_bytes.equals(after.manifest_bytes)
    ) fail();
    exactJson(before.artifact_identity, after.artifact_identity);
    exactJson(before.closure_paths, after.closure_paths);
    exactJson(before.library_request, after.library_request);
    if (
      !sameStableFile(before.pipeline_request_stats, after.pipeline_request_stats)
      || !before.pipeline_request_bytes.equals(after.pipeline_request_bytes)
    ) fail();
    const outputBytes = Buffer.from(`${JSON.stringify(aggregate, null, 2)}\n`);
    publishAggregate(before.output_path, outputBytes, io.publish);
    const writeReceipt = {
      protocol: WRITE_RECEIPT_PROTOCOL,
      output_path: AGGREGATE_OUTPUT_PATH,
      sha256: sha256(outputBytes),
      byte_length: outputBytes.length,
    };
    io.stdout(Buffer.from(`${JSON.stringify(writeReceipt)}\n`));
    return 0;
  } catch {
    io.stderr(Buffer.from(`${ERROR}\n`));
    return 1;
  }
}

if (
  process.argv[1] !== undefined
  && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  process.exitCode = runV47AggregateRefreshCliForContract(process.argv.slice(2));
}
