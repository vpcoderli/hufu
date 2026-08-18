import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  lstatSync,
  readSync,
  realpathSync,
  statSync,
} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { TextDecoder } from 'node:util';

import {
  MEMORY_MODULE_RECORDS,
  memoryGraphReceipt,
  verifyCanonicalMemoryGraph,
} from './writing-ai-requirements-v47-memory-module-graph.mjs';

const REQUEST_ERROR = 'controller request is invalid';
const RESPONSE_ERROR = 'controller response is invalid';
const REQUEST_PROTOCOL = 'ai-sdlc-v47-memory-controller-request-v1';
const RESPONSE_PROTOCOL = 'ai-sdlc-v47-memory-controller-response-v1';
const DATA_URL_PREFIX = 'data:text/javascript;base64,';
const ROOT_IDS = Object.freeze(['v39', 'v44_tree', 'v44_semantic']);
const REPLAY_EXECUTION_KEYS = Object.freeze([
  'archive_id',
  'temporary_root',
  'root_absent_after_return',
  'requested_mode',
  'actual_mode',
  'actual_exec_path',
  'counts',
  'passing_subtests',
  'failing_subtests',
]);
const ARCHIVE_IDS = new Set([
  'v35-production-red',
  'v36-own-key-red',
  'v37-fixed-error-red',
]);
const ARCHIVE_EXPECTATIONS = Object.freeze({
  'v35-production-red': Object.freeze({
    counts: Object.freeze({ tests: 8, pass: 5, fail: 3, skipped: 0, todo: 0 }),
    passing_subtests: Object.freeze([
      'v34 evaluator evidence and all ten frozen inputs remain byte-bound',
      'the unmodified current reviewed policy is a valid control',
      'stop with audited explicit forms generates safely',
      'run with audited explicit forms generates safely',
      'plan with audited explicit forms generates safely',
    ]),
    failing_subtests: Object.freeze([
      'stop without a complete explicit override is rejected',
      'run without a complete explicit override is rejected',
      'plan without a complete explicit override is rejected',
    ]),
  }),
  'v36-own-key-red': Object.freeze({
    counts: Object.freeze({ tests: 10, pass: 1, fail: 9, skipped: 0, todo: 0 }),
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
  }),
  'v37-fixed-error-red': Object.freeze({
    counts: Object.freeze({ tests: 20, pass: 1, fail: 19, skipped: 0, todo: 0 }),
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
  }),
});
const FAILURE_POINTS = new Set([
  null,
  'lane_a_tap',
  'lane_b_semantic',
  'lane_b_tap',
]);
const DIGEST = /^sha256:[0-9a-f]{64}$/;
const REPORTER_KEYS = Object.freeze([
  'data_url',
  'source_sha256',
  'source_byte_length',
  'data_url_sha256',
  'data_url_byte_length',
]);
const SNAPSHOT_KEYS = Object.freeze([
  'sha256',
  'byte_length',
  'protocol_base64',
]);

export const CONTROLLER_COMPONENT_BOUNDS = Object.freeze({
  package_root_utf8_bytes: 4096,
  reporter_data_url_characters: 262_144,
  snapshot_base64_characters: 262_144,
  nonce_characters: 256,
});

export const CONTROLLER_REQUEST_KEYS = Object.freeze([
  'protocol',
  'lane',
  'package_root',
  'archive_id',
  'expected_exec_path',
  'reporter',
  'snapshot',
  'failure_point',
  'nonce',
  'module_graph',
]);

export const CONTROLLER_RESPONSE_KEYS = Object.freeze([
  'protocol',
  'lane',
  'nonce',
  'archive_id',
  'runtime_version',
  'runtime_exec_path',
  'memory_graph_execution',
]);

export const MEMORY_AUTHORITY_RESPONSE_KEYS = Object.freeze([
  ...CONTROLLER_RESPONSE_KEYS,
  'replay_execution',
]);

function ensure(condition, message = REQUEST_ERROR) {
  if (!condition) throw new Error(message);
}

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function base64Length(byteLength) {
  return 4 * Math.ceil(byteLength / 3);
}

function maximumGraphRecords() {
  const derived = Object.create(null);
  return MEMORY_MODULE_RECORDS.map((definition) => {
    const replacedBytes = definition.dependency_specifiers.reduce(
      (total, specifier) => total + Buffer.byteLength(specifier),
      0,
    );
    const insertedBytes = definition.dependencies.reduce(
      (total, dependency) => total + derived[dependency].dataUrlLength,
      0,
    );
    const executedLength = definition.original_byte_length
      - replacedBytes
      + insertedBytes;
    const dataUrlLength = DATA_URL_PREFIX.length + base64Length(executedLength);
    derived[definition.id] = { executedLength, dataUrlLength };
    return {
      id: definition.id,
      path: definition.path,
      dependencies: definition.dependencies,
      original_base64: 'A'.repeat(base64Length(definition.original_byte_length)),
      original_sha256: `sha256:${'0'.repeat(64)}`,
      original_byte_length: definition.original_byte_length,
      executed_base64: 'A'.repeat(base64Length(executedLength)),
      executed_sha256: `sha256:${'0'.repeat(64)}`,
      executed_byte_length: executedLength,
      data_url: `${DATA_URL_PREFIX}${'A'.repeat(base64Length(executedLength))}`,
      data_url_sha256: `sha256:${'0'.repeat(64)}`,
      data_url_byte_length: dataUrlLength,
    };
  });
}

function deriveMaximumCanonicalRequestBytes() {
  const reporterPrefix = DATA_URL_PREFIX;
  const availableReporterBase64 =
    CONTROLLER_COMPONENT_BOUNDS.reporter_data_url_characters
      - reporterPrefix.length;
  const reporterBase64Length = availableReporterBase64
    - (availableReporterBase64 % 4);
  const reporterBase64 = 'A'.repeat(reporterBase64Length);
  const reporterDataUrl = reporterPrefix + reporterBase64;
  const maximum = {
    protocol: REQUEST_PROTOCOL,
    lane: 'lane_a',
    package_root: `/${'\0'.repeat(
      CONTROLLER_COMPONENT_BOUNDS.package_root_utf8_bytes - 1,
    )}`,
    archive_id: [...ARCHIVE_IDS]
      .sort((left, right) => right.length - left.length)[0],
    expected_exec_path: process.execPath,
    reporter: {
      data_url: reporterDataUrl,
      source_sha256: `sha256:${'0'.repeat(64)}`,
      source_byte_length: Buffer.from(reporterBase64, 'base64').length,
      data_url_sha256: `sha256:${'0'.repeat(64)}`,
      data_url_byte_length:
        CONTROLLER_COMPONENT_BOUNDS.reporter_data_url_characters,
    },
    snapshot: {
      sha256: `sha256:${'0'.repeat(64)}`,
      byte_length: 196_608,
      protocol_base64: 'A'.repeat(
        CONTROLLER_COMPONENT_BOUNDS.snapshot_base64_characters,
      ),
    },
    failure_point: [...FAILURE_POINTS]
      .filter((value) => value !== null)
      .sort((left, right) => right.length - left.length)[0],
    nonce: 'N'.repeat(CONTROLLER_COMPONENT_BOUNDS.nonce_characters),
    module_graph: maximumGraphRecords(),
  };
  return Buffer.byteLength(`${JSON.stringify(maximum)}\n`);
}

export const MAX_CANONICAL_REQUEST_BYTES =
  deriveMaximumCanonicalRequestBytes();

function exactDataKeys(value, expected, message = REQUEST_ERROR) {
  ensure(
    value !== null
      && typeof value === 'object'
      && !Array.isArray(value)
      && Object.getPrototypeOf(value) === Object.prototype,
    message,
  );
  const keys = Reflect.ownKeys(value);
  ensure(
    keys.length === expected.length
      && keys.every((key, index) => key === expected[index]),
    message,
  );
  const descriptors = Object.getOwnPropertyDescriptors(value);
  ensure(
    expected.every((key) => {
      const descriptor = descriptors[key];
      return descriptor !== undefined
        && descriptor.enumerable === true
        && descriptor.writable === true
        && descriptor.configurable === true
        && Object.hasOwn(descriptor, 'value')
        && !Object.hasOwn(descriptor, 'get')
        && !Object.hasOwn(descriptor, 'set');
    }),
    message,
  );
}

function strictDescendant(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative !== ''
    && relative !== '..'
    && !relative.startsWith(`..${path.sep}`)
    && !path.isAbsolute(relative);
}

function sameIdentity(left, right) {
  return left.dev === right.dev
    && left.ino === right.ino
    && left.size === right.size
    && left.mtimeNs === right.mtimeNs
    && left.ctimeNs === right.ctimeNs;
}

function verifyReplayRoot(root) {
  const invocationRoot = process.env.TMPDIR ?? os.tmpdir();
  ensure(
    typeof invocationRoot === 'string'
      && path.isAbsolute(invocationRoot)
      && typeof root === 'string'
      && path.isAbsolute(root)
      && strictDescendant(invocationRoot, root),
  );
  const before = lstatSync(root, { bigint: true });
  const physical = realpathSync(root);
  const physicalInvocationRoot = realpathSync(invocationRoot);
  const after = statSync(root, { bigint: true });
  ensure(
    before.isDirectory()
      && !before.isSymbolicLink()
      && strictDescendant(physicalInvocationRoot, physical)
      && sameIdentity(before, after)
      && Number(before.mode & 0o777n) === 0o700,
  );
  return {
    path: root,
    requested_mode: '0700',
    actual_mode: '0700',
  };
}

function decodeCanonicalBase64(value) {
  ensure(
    typeof value === 'string'
      && value.length % 4 === 0
      && /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value),
  );
  const bytes = Buffer.from(value, 'base64');
  ensure(bytes.toString('base64') === value);
  return bytes;
}

function scanJsonBeforeParse(source) {
  let index = 0;
  const whitespace = () => {
    while (/\s/.test(source[index] ?? '')) index += 1;
  };
  const string = () => {
    ensure(source[index] === '"');
    index += 1;
    let value = '';
    while (index < source.length) {
      const character = source[index];
      if (character === '"') {
        index += 1;
        return value;
      }
      ensure(character.charCodeAt(0) >= 0x20);
      if (character !== '\\') {
        value += character;
        index += 1;
        continue;
      }
      index += 1;
      const escape = source[index];
      ensure(escape !== undefined);
      if ('"\\/'.includes(escape)) value += escape;
      else if (escape === 'b') value += '\b';
      else if (escape === 'f') value += '\f';
      else if (escape === 'n') value += '\n';
      else if (escape === 'r') value += '\r';
      else if (escape === 't') value += '\t';
      else if (escape === 'u') {
        const hexadecimal = source.slice(index + 1, index + 5);
        ensure(/^[0-9a-fA-F]{4}$/.test(hexadecimal));
        value += String.fromCharCode(Number.parseInt(hexadecimal, 16));
        index += 4;
      } else ensure(false);
      index += 1;
    }
    ensure(false);
  };
  const value = () => {
    whitespace();
    const character = source[index];
    if (character === '{') {
      index += 1;
      whitespace();
      const keys = new Set();
      if (source[index] === '}') {
        index += 1;
        return;
      }
      while (true) {
        whitespace();
        const key = string();
        ensure(!keys.has(key));
        keys.add(key);
        whitespace();
        ensure(source[index] === ':');
        index += 1;
        value();
        whitespace();
        if (source[index] === '}') {
          index += 1;
          return;
        }
        ensure(source[index] === ',');
        index += 1;
      }
    }
    if (character === '[') {
      index += 1;
      whitespace();
      if (source[index] === ']') {
        index += 1;
        return;
      }
      while (true) {
        value();
        whitespace();
        if (source[index] === ']') {
          index += 1;
          return;
        }
        ensure(source[index] === ',');
        index += 1;
      }
    }
    if (character === '"') {
      string();
      return;
    }
    for (const literal of ['true', 'false', 'null']) {
      if (source.startsWith(literal, index)) {
        index += literal.length;
        return;
      }
    }
    const number = source.slice(index).match(/^-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?/);
    ensure(number !== null);
    index += number[0].length;
  };
  value();
  whitespace();
  ensure(index === source.length);
}

function fatalText(bytes) {
  ensure(Buffer.isBuffer(bytes));
  const source = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  ensure(Buffer.from(source, 'utf8').equals(bytes));
  return source;
}

function parseCanonicalLine(raw, expectedKeys, message) {
  try {
    ensure(
      Buffer.isBuffer(raw)
        && raw.length > 1
        && raw.length <= MAX_CANONICAL_REQUEST_BYTES,
      message,
    );
    const source = fatalText(raw);
    ensure(source.endsWith('\n') && !source.slice(0, -1).includes('\n'), message);
    const json = source.slice(0, -1);
    scanJsonBeforeParse(json);
    const parsed = JSON.parse(json);
    exactDataKeys(parsed, expectedKeys, message);
    ensure(`${JSON.stringify(parsed)}\n` === source, message);
    return parsed;
  } catch {
    throw new Error(message);
  }
}

function validateReporter(reporter) {
  exactDataKeys(reporter, REPORTER_KEYS);
  ensure(
    typeof reporter.data_url === 'string'
      && reporter.data_url.startsWith(DATA_URL_PREFIX)
      && reporter.data_url.length
        <= CONTROLLER_COMPONENT_BOUNDS.reporter_data_url_characters,
  );
  const sourceBytes = decodeCanonicalBase64(
    reporter.data_url.slice(DATA_URL_PREFIX.length),
  );
  ensure(
    DIGEST.test(reporter.source_sha256)
      && Number.isSafeInteger(reporter.source_byte_length)
      && reporter.source_sha256 === sha256(sourceBytes)
      && reporter.source_byte_length === sourceBytes.length
      && reporter.data_url_sha256 === sha256(reporter.data_url)
      && reporter.data_url_byte_length === Buffer.byteLength(reporter.data_url),
  );
}

function validateSnapshot(snapshot) {
  exactDataKeys(snapshot, SNAPSHOT_KEYS);
  const bytes = decodeCanonicalBase64(snapshot.protocol_base64);
  ensure(
    DIGEST.test(snapshot.sha256)
      && snapshot.sha256 === sha256(bytes)
      && Number.isSafeInteger(snapshot.byte_length)
      && snapshot.byte_length === bytes.length
      && snapshot.protocol_base64.length
        <= CONTROLLER_COMPONENT_BOUNDS.snapshot_base64_characters,
  );
}

function validateRequest(request) {
  ensure(request.protocol === REQUEST_PROTOCOL);
  ensure(request.lane === 'lane_a' || request.lane === 'lane_b');
  ensure(
    typeof request.package_root === 'string'
      && request.package_root.startsWith('/')
      && Buffer.byteLength(request.package_root)
        <= CONTROLLER_COMPONENT_BOUNDS.package_root_utf8_bytes,
  );
  ensure(ARCHIVE_IDS.has(request.archive_id));
  ensure(request.expected_exec_path === process.execPath);
  validateReporter(request.reporter);
  validateSnapshot(request.snapshot);
  ensure(FAILURE_POINTS.has(request.failure_point));
  ensure(
    typeof request.nonce === 'string'
      && request.nonce.length >= 1
      && request.nonce.length <= CONTROLLER_COMPONENT_BOUNDS.nonce_characters
      && /^[A-Za-z0-9._:-]+$/.test(request.nonce),
  );
  return verifyCanonicalMemoryGraph(
    request.module_graph,
    request.lane,
    request.nonce,
  );
}

function parseRequest(raw) {
  try {
    const request = parseCanonicalLine(
      raw,
      CONTROLLER_REQUEST_KEYS,
      REQUEST_ERROR,
    );
    return { request, verified: validateRequest(request) };
  } catch {
    throw new Error(REQUEST_ERROR);
  }
}

function readBoundedStdin() {
  const chunks = [];
  let total = 0;
  while (true) {
    const chunk = Buffer.allocUnsafe(
      Math.min(65_536, MAX_CANONICAL_REQUEST_BYTES + 1 - total),
    );
    const count = readSync(0, chunk, 0, chunk.length, null);
    if (count === 0) break;
    total += count;
    ensure(total <= MAX_CANONICAL_REQUEST_BYTES);
    chunks.push(chunk.subarray(0, count));
  }
  return Buffer.concat(chunks, total);
}

async function importRoots(verified) {
  const importedEntrypoints = [];
  const modules = Object.create(null);
  for (const id of ROOT_IDS) {
    const record = verified.byId[id];
    ensure(record !== undefined);
    modules[id] = await import(record.data_url);
    importedEntrypoints.push(id);
  }
  return { importedEntrypoints, modules };
}

async function executeReplay(request, modules) {
  const v39 = modules.v39;
  ensure(
    typeof v39.replayVerifiedArchivedRed === 'function'
      && Array.isArray(v39.ARCHIVED_RED_DESCRIPTORS)
      && typeof v39.pathIsAbsent === 'function',
  );
  const descriptor = v39.ARCHIVED_RED_DESCRIPTORS.find(
    ({ id }) => id === request.archive_id,
  );
  const expected = ARCHIVE_EXPECTATIONS[request.archive_id];
  ensure(
    descriptor !== undefined
      && expected !== undefined
      && JSON.stringify(descriptor.counts) === JSON.stringify(expected.counts)
      && JSON.stringify(descriptor.passing_subtests)
        === JSON.stringify(expected.passing_subtests)
      && JSON.stringify(descriptor.failing_subtests)
        === JSON.stringify(expected.failing_subtests),
  );
  let replayRoot;
  let rootIdentity;
  const replay = await v39.replayVerifiedArchivedRed(
    request.package_root,
    request.archive_id,
    {
      spawnImpl(executable, args, options) {
        rootIdentity = verifyReplayRoot(options.cwd);
        replayRoot = options.cwd;
        const result = spawnSync(executable, args, options);
        if (request.failure_point !== null) {
          throw new Error('selected controller failure');
        }
        return result;
      },
    },
  );
  ensure(
    rootIdentity !== undefined
      && replayRoot === replay.temporaryRoot
      && await v39.pathIsAbsent(replayRoot),
  );
  const receipt = {
    archive_id: replay.archive_id,
    temporary_root: replayRoot,
    root_absent_after_return: true,
    requested_mode: rootIdentity.requested_mode,
    actual_mode: rootIdentity.actual_mode,
    actual_exec_path: replay.executable,
    counts: replay.counts,
    passing_subtests: replay.passing_subtests,
    failing_subtests: replay.failing_subtests,
  };
  validateReplayExecution(
    receipt,
    request,
    REQUEST_ERROR,
    process.env.TMPDIR ?? os.tmpdir(),
    descriptor,
  );
  return receipt;
}

function validateReplayExecution(
  replay,
  request,
  message,
  invocationRoot,
  expected,
) {
  exactDataKeys(replay, REPLAY_EXECUTION_KEYS, message);
  ensure(
    typeof invocationRoot === 'string'
      && path.isAbsolute(invocationRoot)
      && expected !== undefined,
    message,
  );
  const invocationBefore = lstatSync(invocationRoot, { bigint: true });
  const physicalInvocationRoot = realpathSync(invocationRoot);
  const invocationAfter = statSync(invocationRoot, { bigint: true });
  const replayName = path.basename(replay.temporary_root);
  const replayPrefix = `ai-sdlc-v39-${request.archive_id}-`;
  const replaySuffix = replayName.slice(replayPrefix.length);
  ensure(
    replay.archive_id === request.archive_id
      && typeof replay.temporary_root === 'string'
      && path.isAbsolute(replay.temporary_root)
      && invocationBefore.isDirectory()
      && !invocationBefore.isSymbolicLink()
      && sameIdentity(invocationBefore, invocationAfter)
      && Number(invocationBefore.mode & 0o777n) === 0o700
      && path.dirname(replay.temporary_root) === physicalInvocationRoot
      && replayName.startsWith(replayPrefix)
      && /^(?:[A-Za-z0-9]{6}|[A-Za-z0-9]{12})$/.test(replaySuffix)
      && replay.root_absent_after_return === true
      && replay.requested_mode === '0700'
      && replay.actual_mode === '0700'
      && replay.actual_exec_path === process.execPath
      && JSON.stringify(replay.counts) === JSON.stringify(expected.counts)
      && JSON.stringify(replay.passing_subtests)
        === JSON.stringify(expected.passing_subtests)
      && JSON.stringify(replay.failing_subtests)
        === JSON.stringify(expected.failing_subtests)
      && !existsSync(replay.temporary_root),
    message,
  );
}

function buildResponse(request, verified, importedEntrypoints) {
  return {
    protocol: RESPONSE_PROTOCOL,
    lane: request.lane,
    nonce: request.nonce,
    archive_id: request.archive_id,
    runtime_version: process.versions.node,
    runtime_exec_path: process.execPath,
    memory_graph_execution: memoryGraphReceipt(
      verified,
      importedEntrypoints,
    ),
  };
}

function buildMemoryAuthorityResponse(
  request,
  verified,
  importedEntrypoints,
  replayExecution,
) {
  return {
    ...buildResponse(request, verified, importedEntrypoints),
    replay_execution: replayExecution,
  };
}

function canonicalResponseLine(response) {
  return `${JSON.stringify(response)}\n`;
}

export function verifyControllerResponseForContract(raw, request) {
  try {
    const bytes = Buffer.isBuffer(raw) ? raw : Buffer.from(raw, 'utf8');
    const response = parseCanonicalLine(
      bytes,
      CONTROLLER_RESPONSE_KEYS,
      RESPONSE_ERROR,
    );
    exactDataKeys(request, CONTROLLER_REQUEST_KEYS, RESPONSE_ERROR);
    const verified = verifyCanonicalMemoryGraph(
      request.module_graph,
      request.lane,
      request.nonce,
    );
    const expected = buildResponse(request, verified, ROOT_IDS);
    ensure(
      JSON.stringify(response) === JSON.stringify(expected),
      RESPONSE_ERROR,
    );
    return response;
  } catch {
    throw new Error(RESPONSE_ERROR);
  }
}


export function verifyMemoryAuthorityControllerResponseForContract(
  raw,
  request,
  invocationRoot,
) {
  try {
    const bytes = Buffer.isBuffer(raw) ? raw : Buffer.from(raw, 'utf8');
    const response = parseCanonicalLine(
      bytes,
      MEMORY_AUTHORITY_RESPONSE_KEYS,
      RESPONSE_ERROR,
    );
    exactDataKeys(request, CONTROLLER_REQUEST_KEYS, RESPONSE_ERROR);
    const verified = verifyCanonicalMemoryGraph(
      request.module_graph,
      request.lane,
      request.nonce,
    );
    validateReplayExecution(
      response.replay_execution,
      request,
      RESPONSE_ERROR,
      invocationRoot,
      ARCHIVE_EXPECTATIONS[request.archive_id],
    );
    const expected = buildMemoryAuthorityResponse(
      request,
      verified,
      ROOT_IDS,
      response.replay_execution,
    );
    ensure(
      JSON.stringify(response) === JSON.stringify(expected),
      RESPONSE_ERROR,
    );
    return response;
  } catch {
    throw new Error(RESPONSE_ERROR);
  }
}

export async function runControllerForContract(raw, argv = process.argv) {
  try {
    ensure(Array.isArray(argv) && argv.length === 2);
    const { request, verified } = parseRequest(raw);
    const imported = await importRoots(verified);
    const response = buildResponse(
      request,
      verified,
      imported.importedEntrypoints,
    );
    const line = canonicalResponseLine(response);
    verifyControllerResponseForContract(line, request);
    return line;
  } catch {
    throw new Error(REQUEST_ERROR);
  }
}


export async function runMemoryAuthorityControllerForContract(
  raw,
  argv = process.argv,
) {
  try {
    ensure(Array.isArray(argv) && argv.length === 2);
    const { request, verified } = parseRequest(raw);
    const imported = await importRoots(verified);
    const replayExecution = await executeReplay(request, imported.modules);
    const response = buildMemoryAuthorityResponse(
      request,
      verified,
      imported.importedEntrypoints,
      replayExecution,
    );
    const line = canonicalResponseLine(response);
    verifyMemoryAuthorityControllerResponseForContract(
      line,
      request,
      process.env.TMPDIR ?? os.tmpdir(),
    );
    return line;
  } catch {
    throw new Error(REQUEST_ERROR);
  }
}

const modulePath = decodeURIComponent(new URL(import.meta.url).pathname);
if (process.argv[1] === modulePath) {
  try {
    const output = await runControllerForContract(readBoundedStdin());
    process.stdout.write(output);
  } catch {
    process.stderr.write(`${REQUEST_ERROR}\n`);
    process.exitCode = 1;
  }
}
