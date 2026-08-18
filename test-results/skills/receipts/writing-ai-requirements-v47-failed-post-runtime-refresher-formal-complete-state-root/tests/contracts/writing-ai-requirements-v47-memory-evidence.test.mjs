import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';
import {
  chmodSync,
  fstatSync,
  linkSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  renameSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import {
  chmod,
  cp,
  lstat,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  realpath,
  rm,
  stat,
  symlink,
  writeFile,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { PassThrough, Writable } from 'node:stream';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { types } from 'node:util';

import {
  V47_MEMORY_MUTATION_LABELS,
  executeV47MemoryMutationMatrixForContract,
  readV47InheritedGateDataForContract,
  verifyV47InheritedGateDataForContract,
  verifyV47InheritedGates,
  verifyV47MemoryMutationLabelsForContract,
} from '../helpers/writing-ai-requirements-v47-inherited-gates.mjs';

const PACKAGE_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
);
const GRAPH_ERROR = 'memory module graph is invalid';
const CONTROLLER_REQUEST_ERROR = 'controller request is invalid';
const CONTROLLER_RESPONSE_ERROR = 'controller response is invalid';
const CONTROLLER_PATH = path.join(
  PACKAGE_ROOT,
  'tests/helpers/writing-ai-requirements-v47-lane-controller.mjs',
);
const CONTROLLER_REQUEST_KEYS = Object.freeze([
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
const CONTROLLER_RESPONSE_KEYS = Object.freeze([
  'protocol',
  'lane',
  'nonce',
  'archive_id',
  'runtime_version',
  'runtime_exec_path',
  'memory_graph_execution',
]);
const REQUEST_KEYS = Object.freeze([
  'id',
  'path',
  'dependencies',
  'original_base64',
  'original_sha256',
  'original_byte_length',
  'executed_base64',
  'executed_sha256',
  'executed_byte_length',
  'data_url',
  'data_url_sha256',
  'data_url_byte_length',
]);
const EXPECTED_DAG = Object.freeze({
  v39: Object.freeze([]),
  v40: Object.freeze(['v39']),
  v41: Object.freeze(['v39', 'v40']),
  v42: Object.freeze(['v39', 'v41']),
  v43: Object.freeze(['v39', 'v42']),
  v44_tree: Object.freeze(['v39']),
  v44_semantic: Object.freeze(['v39', 'v43', 'v44_tree']),
});

let graphModulePromise;
function loadGraphModule() {
  graphModulePromise ??= import(
    '../helpers/writing-ai-requirements-v47-memory-module-graph.mjs'
  );
  return graphModulePromise;
}

let collectorModulePromise;
function loadCollectorModule() {
  collectorModulePromise ??= import(
    '../../test-results/skills/collectors/'
      + 'writing-ai-requirements-v47-evidence-collector.mjs'
  );
  return collectorModulePromise;
}

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

async function builtGraph() {
  const graph = await loadGraphModule();
  return graph.captureAndBuildMemoryGraph(
    PACKAGE_ROOT,
    'lane_a',
    'v47-graph-builder-test-nonce',
  );
}

async function controllerRequest() {
  const moduleGraph = await builtGraph();
  const reporterBytes = Buffer.from('export default Object.freeze({});\n');
  const reporterUrl = `data:text/javascript;base64,${reporterBytes.toString('base64')}`;
  const snapshotBytes = Buffer.from('{"control":true}\n');
  return {
    protocol: 'ai-sdlc-v47-memory-controller-request-v1',
    lane: 'lane_a',
    package_root: PACKAGE_ROOT,
    archive_id: 'v35-production-red',
    expected_exec_path: process.execPath,
    reporter: {
      data_url: reporterUrl,
      source_sha256: sha256(reporterBytes),
      source_byte_length: reporterBytes.length,
      data_url_sha256: sha256(reporterUrl),
      data_url_byte_length: Buffer.byteLength(reporterUrl),
    },
    snapshot: {
      sha256: sha256(snapshotBytes),
      byte_length: snapshotBytes.length,
      protocol_base64: snapshotBytes.toString('base64'),
    },
    failure_point: null,
    nonce: 'v47-lane-controller-test-nonce',
    module_graph: moduleGraph,
  };
}

function canonicalLine(value) {
  return `${JSON.stringify(value)}\n`;
}

function assertDeepFrozen(value, seen = new Set()) {
  if (value === null || typeof value !== 'object' || seen.has(value)) return;
  seen.add(value);
  assert.equal(Object.isFrozen(value), true);
  for (const key of Reflect.ownKeys(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    assert.ok(descriptor);
    if (Object.hasOwn(descriptor, 'value')) {
      assertDeepFrozen(descriptor.value, seen);
    }
  }
}

async function assertFixedAuthorityRejection(promise, secret = null) {
  await assert.rejects(promise, (error) => {
    assert.equal(error?.message, 'memory authority replay failed');
    assert.equal(Object.hasOwn(error, 'cause'), false);
    if (secret !== null) {
      assert.equal(String(error).includes(secret), false);
      assert.equal(JSON.stringify(error).includes(secret), false);
    }
    return true;
  });
}

async function runController(input, options = {}) {
  const maxBuffer = 16 * 1024 * 1024;
  const requestBytes = Buffer.isBuffer(input)
    ? Buffer.from(input)
    : Buffer.from(input, 'utf8');
  return new Promise((resolve) => {
    let child;
    let completed = false;
    let terminating = false;
    let transportError;
    let timeoutHandle;
    let forceKillHandle;
    let hardFinishHandle;
    const stdoutChunks = [];
    const stderrChunks = [];
    let stdoutBytes = 0;
    let stderrBytes = 0;

    const clearTimers = () => {
      clearTimeout(timeoutHandle);
      clearTimeout(forceKillHandle);
      clearTimeout(hardFinishHandle);
    };
    const finish = (status, signal) => {
      if (completed) return;
      completed = true;
      clearTimers();
      resolve({
        pid: child?.pid,
        status,
        signal,
        stdout: Buffer.concat(stdoutChunks, stdoutBytes).toString('utf8'),
        stderr: Buffer.concat(stderrChunks, stderrBytes).toString('utf8'),
        error: transportError,
      });
    };
    const terminate = (error) => {
      if (completed) return;
      if (transportError === undefined) transportError = error;
      if (terminating) return;
      terminating = true;
      forceKillHandle = setTimeout(() => {
        try {
          child.kill('SIGKILL');
        } catch {
          // The bounded hard finish below remains authoritative.
        }
      }, 1_000);
      hardFinishHandle = setTimeout(() => finish(null, null), 2_000);
      try {
        child.stdin.destroy();
      } catch {
        // Preserve the first transport error in the spawn-like result.
      }
      try {
        child.kill('SIGTERM');
      } catch {
        // Escalation remains bounded by the hard finish.
      }
    };
    const collect = (chunks, kind, chunk) => {
      if (completed || terminating) return;
      const bytes = Buffer.from(chunk);
      if (kind === 'stdout') stdoutBytes += bytes.length;
      else stderrBytes += bytes.length;
      if (stdoutBytes > maxBuffer || stderrBytes > maxBuffer) {
        const error = new Error('controller output exceeded maxBuffer');
        error.code = 'ENOBUFS';
        terminate(error);
        return;
      }
      chunks.push(bytes);
    };

    try {
      child = spawn(process.execPath, [CONTROLLER_PATH, ...(options.args ?? [])], {
        cwd: PACKAGE_ROOT,
        env: {
          PATH: path.dirname(process.execPath),
          LANG: 'C',
          LC_ALL: 'C',
          TZ: 'UTC',
          PWD: PACKAGE_ROOT,
          ...(options.env ?? {}),
        },
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
      });
    } catch (error) {
      transportError = error;
      finish(null, null);
      return;
    }

    child.stdout.on('data', (chunk) => collect(stdoutChunks, 'stdout', chunk));
    child.stderr.on('data', (chunk) => collect(stderrChunks, 'stderr', chunk));
    child.stdin.once('error', terminate);
    child.stdout.once('error', terminate);
    child.stderr.once('error', terminate);
    child.once('error', terminate);
    child.once('close', finish);
    timeoutHandle = setTimeout(() => {
      const error = new Error('controller timed out');
      error.code = 'ETIMEDOUT';
      terminate(error);
    }, 30_000);

    try {
      if (child.stdin.write(requestBytes)) {
        child.stdin.end();
      } else {
        child.stdin.once('drain', () => child.stdin.end());
      }
    } catch (error) {
      terminate(error);
    }
  });
}

function assertControllerRequestFailure(result) {
  assert.equal(result.status, 1);
  assert.equal(result.stdout, '');
  assert.equal(result.stderr, `${CONTROLLER_REQUEST_ERROR}\n`);
  assert.equal(result.stdout.includes('actual_imported_entrypoints'), false);
}

async function rejectsGraph(records, lane = 'lane_a', nonce = 'nonce') {
  const graph = await loadGraphModule();
  assert.throws(
    () => graph.verifyCanonicalMemoryGraph(records, lane, nonce),
    new Error(GRAPH_ERROR),
  );
}

test('v47 graph builder exposes the public graph API', async () => {
  const graph = await loadGraphModule();

  assert.ok(Array.isArray(graph.MEMORY_MODULE_RECORDS));
  assert.equal(typeof graph.MEMORY_GRAPH_SHA256, 'string');
  assert.equal(typeof graph.canonicalBase64, 'function');
  assert.equal(typeof graph.canonicalDataUrl, 'function');
  assert.equal(typeof graph.verifyCanonicalMemoryGraph, 'function');
  assert.equal(typeof graph.captureAndBuildMemoryGraph, 'function');
  assert.equal(typeof graph.memoryGraphReceipt, 'function');
});

test('v47 graph builder fixes the seven-module DAG and source identities', async () => {
  const graph = await loadGraphModule();

  assert.deepEqual(
    graph.MEMORY_MODULE_RECORDS.map(({ id }) => id),
    Object.keys(EXPECTED_DAG),
  );
  assert.equal(new Set(graph.MEMORY_MODULE_RECORDS.map(({ path: value }) => value)).size, 7);
  assert.match(graph.MEMORY_GRAPH_SHA256, /^sha256:[0-9a-f]{64}$/);
  for (const source of graph.MEMORY_MODULE_RECORDS) {
    assert.deepEqual(source.dependencies, EXPECTED_DAG[source.id]);
    assert.equal(source.dependency_specifiers.length, source.dependencies.length);
    assert.equal(Object.hasOwn(source, 'mode'), false);
    const bytes = await readFile(path.join(PACKAGE_ROOT, source.path));
    assert.equal(sha256(bytes), source.original_sha256);
    assert.equal(bytes.length, source.original_byte_length);
  }
});

test('v47 graph builder emits canonical bottom-up in-memory module records', async () => {
  const graph = await loadGraphModule();
  const records = await builtGraph();
  const verified = graph.verifyCanonicalMemoryGraph(
    records,
    'lane_a',
    'v47-graph-builder-test-nonce',
  );

  assert.equal(records.length, 7);
  assert.notEqual(verified.modules, records);
  assert.deepEqual(verified.modules, records);
  assert.equal(verified.graph_sha256, graph.MEMORY_GRAPH_SHA256);
  assert.deepEqual(Object.keys(verified.byId), Object.keys(EXPECTED_DAG));
  for (const record of records) {
    assert.deepEqual(Object.keys(record), REQUEST_KEYS);
    assert.deepEqual(record.dependencies, EXPECTED_DAG[record.id]);
    assert.equal(record.original_base64, Buffer.from(record.original_base64, 'base64').toString('base64'));
    assert.equal(record.executed_base64, Buffer.from(record.executed_base64, 'base64').toString('base64'));
    const original = Buffer.from(record.original_base64, 'base64');
    const executed = Buffer.from(record.executed_base64, 'base64');
    assert.equal(sha256(original), record.original_sha256);
    assert.equal(original.length, record.original_byte_length);
    assert.equal(sha256(executed), record.executed_sha256);
    assert.equal(executed.length, record.executed_byte_length);
    assert.equal(record.data_url, graph.canonicalDataUrl(executed));
    assert.equal(sha256(record.data_url), record.data_url_sha256);
    assert.equal(Buffer.byteLength(record.data_url), record.data_url_byte_length);
    assert.equal(Object.hasOwn(record, 'mode'), false);
  }

  for (const source of graph.MEMORY_MODULE_RECORDS) {
    const executed = Buffer.from(verified.byId[source.id].executed_base64, 'base64').toString('utf8');
    source.dependency_specifiers.forEach((specifier, index) => {
      assert.equal(executed.includes(specifier), false);
      assert.equal(executed.includes(verified.byId[source.dependencies[index]].data_url), true);
    });
  }
});

test('v47 graph builder uses only canonical padded RFC4648 data URLs', async () => {
  const graph = await loadGraphModule();
  assert.equal(graph.canonicalBase64(Buffer.from('f')), 'Zg==');
  assert.equal(graph.canonicalBase64(Buffer.from('fo')), 'Zm8=');
  assert.equal(graph.canonicalBase64(Buffer.from('foo')), 'Zm9v');
  assert.equal(
    graph.canonicalDataUrl(Buffer.from('f')),
    'data:text/javascript;base64,Zg==',
  );
});

test('v47 graph builder receipt binds roots and contains no module modes or buffers', async () => {
  const graph = await loadGraphModule();
  const records = await builtGraph();
  const verified = graph.verifyCanonicalMemoryGraph(
    records,
    'lane_a',
    'v47-graph-builder-test-nonce',
  );
  const receipt = graph.memoryGraphReceipt(
    verified,
    ['v39', 'v44_tree', 'v44_semantic'],
  );

  assert.deepEqual(Object.keys(receipt), [
    'mode',
    'lane',
    'nonce',
    'graph_sha256',
    'module_count',
    'modules',
    'root_entry_urls',
    'actual_imported_entrypoints',
  ]);
  assert.equal(receipt.mode, 'memory_data_url_module_graph');
  assert.equal(receipt.graph_sha256, graph.MEMORY_GRAPH_SHA256);
  assert.equal(receipt.module_count, 7);
  assert.deepEqual(receipt.actual_imported_entrypoints, ['v39', 'v44_tree', 'v44_semantic']);
  assert.deepEqual(receipt.root_entry_urls.map(({ module_id }) => module_id), [
    'v39',
    'v44_tree',
    'v44_semantic',
  ]);
  assert.equal(JSON.stringify(receipt).includes('base64'), false);
  assert.equal(JSON.stringify(receipt).includes('mode_bits'), false);
});

test('v47 graph builder rejects missing duplicate reordered unknown and cyclic modules', async () => {
  const records = await builtGraph();
  await rejectsGraph(records.slice(1));
  await rejectsGraph([records[0], ...records]);
  await rejectsGraph([records[1], records[0], ...records.slice(2)]);

  const unknown = clone(records);
  unknown[0].id = 'unknown';
  await rejectsGraph(unknown);

  const wrongEdge = clone(records);
  wrongEdge[1].dependencies = [];
  await rejectsGraph(wrongEdge);

  const cycle = clone(records);
  cycle[0].dependencies = ['v44_semantic'];
  await rejectsGraph(cycle);
});

test('v47 graph builder rejects missing duplicate reordered and unknown import specifiers', async () => {
  const records = await builtGraph();
  const original = Buffer.from(records[1].original_base64, 'base64').toString('utf8');
  const expected = './writing-ai-requirements-v39-sealed-child-environment.mjs';
  for (const changed of [
    original.replace(expected, 'node:path'),
    original.replace(expected, `${expected}'; import '${expected}`),
    original.replace(expected, './unknown-relative.mjs'),
  ]) {
    const candidate = clone(records);
    candidate[1].original_base64 = Buffer.from(changed).toString('base64');
    candidate[1].original_sha256 = sha256(changed);
    candidate[1].original_byte_length = Buffer.byteLength(changed);
    await rejectsGraph(candidate);
  }

  const reordered = clone(records);
  reordered[2].dependencies = ['v40', 'v39'];
  await rejectsGraph(reordered);
});

test('v47 graph builder rejects nonliteral dynamic imports and invalid UTF8', async () => {
  const records = await builtGraph();
  const dynamic = clone(records);
  const source = Buffer.from(dynamic[0].original_base64, 'base64');
  dynamic[0].original_base64 = Buffer.concat([
    source,
    Buffer.from('\nconst forbidden = import(process.argv[0]);\n'),
  ]).toString('base64');
  dynamic[0].original_sha256 = sha256(Buffer.from(dynamic[0].original_base64, 'base64'));
  dynamic[0].original_byte_length = Buffer.from(dynamic[0].original_base64, 'base64').length;
  await rejectsGraph(dynamic);

  const invalidUtf8 = clone(records);
  invalidUtf8[0].original_base64 = Buffer.from([0xc3, 0x28]).toString('base64');
  invalidUtf8[0].original_sha256 = sha256(Buffer.from([0xc3, 0x28]));
  invalidUtf8[0].original_byte_length = 2;
  await rejectsGraph(invalidUtf8);
});

test('v47 graph builder contract scanner distinguishes grammar from string and regex contents', async () => {
  const graph = await loadGraphModule();
  const validate = graph.validateMemoryModuleSourceForContract;
  assert.equal(typeof validate, 'function');

  assert.deepEqual(
    validate(
      Buffer.from("export const marker = 'from'; export default 'from';\n"),
      [],
    ),
    [],
  );
  assert.deepEqual(
    validate(Buffer.from("loader.import('./x');\n"), []),
    [],
  );
  assert.deepEqual(
    validate(
      Buffer.from(
        "if (ok) {} /import(process.argv[0])/.test(value);\n",
      ),
      [],
    ),
    [],
  );
  assert.deepEqual(
    validate(
      Buffer.from("export default function f(){ const from='x'; }\n"),
      [],
    ),
    [],
  );
  assert.deepEqual(
    validate(
      Buffer.from('const source = `raw import(process.argv[0])`;\n'),
      [],
    ),
    [],
  );
  assert.deepEqual(
    validate(
      Buffer.from(
        'if (ok) /import(process.argv[0])/.test(value);\n'
          + 'const quotient = numerator / denominator;\n',
      ),
      [],
    ),
    [],
  );
  assert.deepEqual(
    validate(Buffer.from("import './target.mjs';\n"), ['./target.mjs']),
    ['./target.mjs'],
  );
  assert.deepEqual(
    validate(
      Buffer.from(
        "export { value } from './exported.mjs';\n"
          + "import('./dynamic.mjs', { with: { type: 'json' } });\n",
      ),
      ['./exported.mjs', './dynamic.mjs'],
    ),
    ['./exported.mjs', './dynamic.mjs'],
  );
});

test('v47 graph builder contract scanner directly rejects dependency and encoding mutations', async () => {
  const graph = await loadGraphModule();
  const validate = graph.validateMemoryModuleSourceForContract;
  const rejects = (bytes, expected = ['./target.mjs']) => {
    assert.throws(() => validate(bytes, expected), new Error(GRAPH_ERROR));
  };

  rejects(Buffer.from("import 'node:path';\n"));
  rejects(Buffer.from("import './target.mjs'; import './target.mjs';\n"));
  rejects(Buffer.from("import './unknown.mjs';\n"));
  rejects(Buffer.from('import(process.argv[0]);\n'), []);
  rejects(
    Buffer.from('const source = `raw import(ignored) ${import(process.argv[0])}`;\n'),
    [],
  );
  rejects(Buffer.from([0xc3, 0x28]), []);
});

test('v47 graph builder rejects hostile property descriptors without invoking getters', async () => {
  const graph = await loadGraphModule();
  const records = clone(await builtGraph());

  const nonEnumerable = clone(records);
  Object.defineProperty(nonEnumerable[0], 'id', {
    value: 'v39',
    writable: true,
    enumerable: false,
    configurable: true,
  });
  await rejectsGraph(nonEnumerable);

  let getterInvoked = false;
  const accessor = clone(records);
  Object.defineProperty(accessor[0], 'id', {
    get() {
      getterInvoked = true;
      return 'v39';
    },
    enumerable: true,
    configurable: true,
  });
  await rejectsGraph(accessor);
  assert.equal(getterInvoked, false);

  const symbol = clone(records);
  symbol[0][Symbol('hostile')] = true;
  await rejectsGraph(symbol);

  const nonPlain = clone(records);
  nonPlain[0] = Object.assign(Object.create(null), nonPlain[0]);
  await rejectsGraph(nonPlain);
});

test('v47 graph builder verification returns detached deeply frozen canonical data', async () => {
  const graph = await loadGraphModule();
  const records = clone(await builtGraph());
  const verified = graph.verifyCanonicalMemoryGraph(
    records,
    'lane_a',
    'detached-graph-test-nonce',
  );
  const before = JSON.stringify(verified.modules);
  const graphSha256 = verified.graph_sha256;

  records[0].id = 'mutated';
  records[1].dependencies[0] = 'mutated';
  records[2].original_base64 = '';

  assert.equal(JSON.stringify(verified.modules), before);
  assert.equal(verified.graph_sha256, graphSha256);
  assert.notEqual(verified.modules, records);
  assert.equal(verified.byId.v39, verified.modules[0]);
  assert.equal(Object.isFrozen(verified), true);
  assert.equal(Object.isFrozen(verified.modules), true);
  assert.equal(Object.isFrozen(verified.modules[0]), true);
  assert.equal(Object.isFrozen(verified.modules[1].dependencies), true);
  assert.equal(Object.isFrozen(verified.byId), true);
});

test('v47 graph builder contract DAG validator directly rejects a real cycle', async () => {
  const graph = await loadGraphModule();
  assert.equal(typeof graph.validateMemoryModuleDagForContract, 'function');
  assert.throws(
    () => graph.validateMemoryModuleDagForContract([
      { id: 'alpha', dependencies: ['beta'] },
      { id: 'beta', dependencies: ['alpha'] },
    ]),
    new Error(GRAPH_ERROR),
  );
  assert.deepEqual(
    graph.validateMemoryModuleDagForContract([
      { id: 'alpha', dependencies: [] },
      { id: 'beta', dependencies: ['alpha'] },
    ]),
    ['alpha', 'beta'],
  );
});

test('v47 graph builder rejects every base64 hash and length identity mutation', async () => {
  const records = await builtGraph();
  const mutations = [
    ['original_base64', `${records[0].original_base64.slice(0, -1)}`],
    ['original_sha256', `sha256:${'0'.repeat(64)}`],
    ['original_byte_length', records[0].original_byte_length + 1],
    ['executed_base64', `${records[0].executed_base64}\n`],
    ['executed_sha256', `sha256:${'0'.repeat(64)}`],
    ['executed_byte_length', records[0].executed_byte_length + 1],
    ['data_url', records[0].data_url.replace('base64,', 'base64url,')],
    ['data_url_sha256', `sha256:${'0'.repeat(64)}`],
    ['data_url_byte_length', records[0].data_url_byte_length + 1],
  ];
  for (const [key, value] of mutations) {
    const candidate = clone(records);
    candidate[0][key] = value;
    await rejectsGraph(candidate);
  }
});

test('v47 lane controller accepts one canonical stdin request', async () => {
  const request = await controllerRequest();
  const input = canonicalLine(request);
  const result = await runController(input);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  assert.equal(result.stdout.endsWith('\n'), true);
  assert.equal(result.stdout.slice(0, -1).includes('\n'), false);
  const response = JSON.parse(result.stdout);
  assert.deepEqual(Object.keys(request), CONTROLLER_REQUEST_KEYS);
  assert.deepEqual(Object.keys(response), CONTROLLER_RESPONSE_KEYS);
  assert.equal(result.stdout, canonicalLine(response));
  assert.equal(response.protocol, 'ai-sdlc-v47-memory-controller-response-v1');
  assert.equal(response.lane, request.lane);
  assert.equal(response.nonce, request.nonce);
  assert.equal(response.archive_id, request.archive_id);
  assert.equal(response.runtime_version, process.versions.node);
  assert.equal(response.runtime_exec_path, process.execPath);
  assert.deepEqual(
    response.memory_graph_execution.actual_imported_entrypoints,
    ['v39', 'v44_tree', 'v44_semantic'],
  );
  assert.equal(Object.hasOwn(request, 'module_root'), false);
  assert.equal(Object.hasOwn(request, 'authority_snapshot'), false);
});

test('v47 lane controller bounds canonical stdin and never transports graph bytes in argv or env', async () => {
  const controller = await import(
    '../helpers/writing-ai-requirements-v47-lane-controller.mjs'
  );
  const request = await controllerRequest();
  const input = canonicalLine(request);
  assert.deepEqual(controller.CONTROLLER_REQUEST_KEYS, CONTROLLER_REQUEST_KEYS);
  assert.deepEqual(controller.CONTROLLER_RESPONSE_KEYS, CONTROLLER_RESPONSE_KEYS);
  assert.equal(Number.isSafeInteger(controller.MAX_CANONICAL_REQUEST_BYTES), true);
  assert.equal(input.length <= controller.MAX_CANONICAL_REQUEST_BYTES, true);
  assert.equal(controller.MAX_CANONICAL_REQUEST_BYTES < 16 * 1024 * 1024, true);

  const graphNeedle = request.module_graph[0].original_base64.slice(0, 128);
  const result = await runController(input, {
    args: ['no-graph-argument'],
    env: { AI_SDLC_V47_TRANSPORT_PROBE: 'no-graph-environment' },
  });
  assertControllerRequestFailure(result);
  assert.equal([CONTROLLER_PATH, 'no-graph-argument'].some((value) => value.includes(graphNeedle)), false);
  assert.equal('no-graph-environment'.includes(graphNeedle), false);
  assertControllerRequestFailure(
    await runController(Buffer.alloc(controller.MAX_CANONICAL_REQUEST_BYTES + 1, 0x20)),
  );
  assertControllerRequestFailure(await runController(Buffer.from([0xc3, 0x28, 0x0a])));
});

test('v47 lane controller rejects noncanonical reporter data URLs and mismatched source identities', async () => {
  const request = await controllerRequest();
  const invalid = [];
  for (const dataUrl of [
    'data:text/javascript;base64,AA==\0',
    'data:text/javascript;base64,é',
    'data:text/javascript;charset=utf-8,export%20default%20%7B%7D%3B',
    'data:text/javascript;base64,AAAA=',
  ]) {
    const candidate = clone(request);
    candidate.reporter.data_url = dataUrl;
    candidate.reporter.data_url_sha256 = sha256(dataUrl);
    candidate.reporter.data_url_byte_length = Buffer.byteLength(dataUrl);
    invalid.push(candidate);
  }
  const wrongSourceHash = clone(request);
  wrongSourceHash.reporter.source_sha256 = `sha256:${'0'.repeat(64)}`;
  invalid.push(wrongSourceHash);
  const wrongSourceLength = clone(request);
  wrongSourceLength.reporter.source_byte_length += 1;
  invalid.push(wrongSourceLength);

  for (const candidate of invalid) {
    assertControllerRequestFailure(await runController(canonicalLine(candidate)));
  }
});

test('v47 lane controller derives the exact maximum canonical request byte length', async () => {
  const controller = await import(
    '../helpers/writing-ai-requirements-v47-lane-controller.mjs'
  );
  const request = await controllerRequest();
  const reporterPrefix = 'data:text/javascript;base64,';
  const reporterBase64 = 'A'.repeat(262_144 - reporterPrefix.length);
  const reporterBytes = Buffer.from(reporterBase64, 'base64');
  const reporterDataUrl = reporterPrefix + reporterBase64;
  const snapshotBytes = Buffer.alloc(196_608);
  const maximum = {
    ...request,
    lane: 'lane_a',
    package_root: `/${'\0'.repeat(4095)}`,
    archive_id: [
      'v35-production-red',
      'v36-own-key-red',
      'v37-fixed-error-red',
    ].sort((left, right) => right.length - left.length)[0],
    reporter: {
      data_url: reporterDataUrl,
      source_sha256: sha256(reporterBytes),
      source_byte_length: reporterBytes.length,
      data_url_sha256: sha256(reporterDataUrl),
      data_url_byte_length: Buffer.byteLength(reporterDataUrl),
    },
    snapshot: {
      sha256: sha256(snapshotBytes),
      byte_length: snapshotBytes.length,
      protocol_base64: snapshotBytes.toString('base64'),
    },
    failure_point: ['lane_a_tap', 'lane_b_semantic', 'lane_b_tap']
      .sort((left, right) => right.length - left.length)[0],
    nonce: 'N'.repeat(256),
  };
  const maximumLine = canonicalLine(maximum);

  assert.deepEqual(controller.CONTROLLER_COMPONENT_BOUNDS, {
    package_root_utf8_bytes: 4096,
    reporter_data_url_characters: 262_144,
    snapshot_base64_characters: 262_144,
    nonce_characters: 256,
  });
  assert.equal(
    controller.MAX_CANONICAL_REQUEST_BYTES,
    Buffer.byteLength(maximumLine),
  );
  const control = await runController(maximumLine);
  assert.equal(control.status, 0, control.stderr);
  assertControllerRequestFailure(
    await runController(Buffer.concat([Buffer.from(maximumLine), Buffer.from(' ')])),
  );
});

test('v47 lane controller rejects duplicate noncanonical missing extra and reordered request JSON', async () => {
  const request = await controllerRequest();
  const canonical = canonicalLine(request);
  const withoutArchive = { ...request };
  delete withoutArchive.archive_id;
  const extra = { ...request, authority_snapshot: {} };
  const reordered = Object.fromEntries([
    ['lane', request.lane],
    ['protocol', request.protocol],
    ...Object.entries(request).slice(2),
  ]);
  const cases = [
    canonical.replace(
      '{"protocol":',
      '{"protocol":"ai-sdlc-v47-memory-controller-request-v1","protocol":',
    ),
    canonical.replace(
      '{"protocol":',
      '{"\\u0070rotocol":"ai-sdlc-v47-memory-controller-request-v1","protocol":',
    ),
    ` ${canonical}`,
    canonicalLine(withoutArchive),
    canonicalLine(extra),
    canonicalLine(reordered),
  ];
  for (const candidate of cases) {
    assertControllerRequestFailure(await runController(candidate));
  }
});

test('v47 lane controller rejects all graph identity transformation root and topology mutations before import', async () => {
  const request = await controllerRequest();
  const record = request.module_graph[0];
  const mutations = [];
  for (const [key, value] of [
    ['original_base64', `${record.original_base64}\n`],
    ['original_sha256', `sha256:${'0'.repeat(64)}`],
    ['original_byte_length', record.original_byte_length + 1],
    ['executed_base64', `${record.executed_base64}\n`],
    ['executed_sha256', `sha256:${'0'.repeat(64)}`],
    ['executed_byte_length', record.executed_byte_length + 1],
    ['data_url', record.data_url.replace('base64,', 'base64url,')],
    ['data_url_sha256', `sha256:${'0'.repeat(64)}`],
    ['data_url_byte_length', record.data_url_byte_length + 1],
  ]) {
    const candidate = clone(request);
    candidate.module_graph[0][key] = value;
    mutations.push(candidate);
  }

  const transformed = clone(request);
  const changedExecuted = Buffer.from(
    `${Buffer.from(record.executed_base64, 'base64').toString('utf8')}\n`,
  );
  transformed.module_graph[0].executed_base64 = changedExecuted.toString('base64');
  transformed.module_graph[0].executed_sha256 = sha256(changedExecuted);
  transformed.module_graph[0].executed_byte_length = changedExecuted.length;
  transformed.module_graph[0].data_url = `data:text/javascript;base64,${changedExecuted.toString('base64')}`;
  transformed.module_graph[0].data_url_sha256 = sha256(transformed.module_graph[0].data_url);
  transformed.module_graph[0].data_url_byte_length = Buffer.byteLength(transformed.module_graph[0].data_url);
  mutations.push(transformed);

  const rootUrl = clone(request);
  rootUrl.module_graph[0].data_url = rootUrl.module_graph[0].data_url.replace(/.$/, 'A');
  rootUrl.module_graph[0].data_url_sha256 = sha256(rootUrl.module_graph[0].data_url);
  rootUrl.module_graph[0].data_url_byte_length = Buffer.byteLength(rootUrl.module_graph[0].data_url);
  mutations.push(rootUrl);

  const reordered = clone(request);
  [reordered.module_graph[0], reordered.module_graph[1]] = [
    reordered.module_graph[1],
    reordered.module_graph[0],
  ];
  mutations.push(reordered);
  const wrongEdge = clone(request);
  wrongEdge.module_graph[1].dependencies = [];
  mutations.push(wrongEdge);
  const cycle = clone(request);
  cycle.module_graph[0].dependencies = ['v44_semantic'];
  mutations.push(cycle);

  for (const candidate of mutations) {
    assertControllerRequestFailure(await runController(canonicalLine(candidate)));
  }
});

test('v47 lane controller response validator rejects root receipt and actual entrypoint mutations', async () => {
  const controller = await import(
    '../helpers/writing-ai-requirements-v47-lane-controller.mjs'
  );
  const request = await controllerRequest();
  const result = await runController(canonicalLine(request));
  assert.equal(result.status, 0, result.stderr);
  const response = JSON.parse(result.stdout);
  assert.deepEqual(
    controller.verifyControllerResponseForContract(result.stdout, request),
    response,
  );

  for (const mutate of [
    (candidate) => { candidate.memory_graph_execution.root_entry_urls[0].data_url_sha256 = `sha256:${'0'.repeat(64)}`; },
    (candidate) => { candidate.memory_graph_execution.actual_imported_entrypoints.reverse(); },
  ]) {
    const candidate = clone(response);
    mutate(candidate);
    assert.throws(
      () => controller.verifyControllerResponseForContract(canonicalLine(candidate), request),
      new Error(CONTROLLER_RESPONSE_ERROR),
    );
  }
});

test('v47 lane controller source has no filesystem module loader authority', async () => {
  const source = await readFile(CONTROLLER_PATH, 'utf8');
  for (const forbidden of [
    "from 'node:url'",
    'pathToFileURL',
    'authority_snapshot',
    'module_root',
    'O_NOFOLLOW',
  ]) {
    assert.equal(source.includes(forbidden), false, forbidden);
  }
});

test('v47 memory authority exposes the strict two-lane replay API', async () => {
  const authority = await import(
    '../helpers/writing-ai-requirements-v47-memory-authority.mjs'
  );

  assert.equal(
    typeof authority.replayVerifiedArchivedRedWithMemoryAuthority,
    'function',
  );
  assert.equal(
    typeof authority.exerciseMemoryAuthorityForContract,
    'function',
  );
});

test('v47 memory authority async controller transport is bounded closed and residue-free', async () => {
  const authority = await import(
    '../helpers/writing-ai-requirements-v47-memory-authority.mjs'
  );
  assert.equal(
    typeof authority.runMemoryControllerTransportForContract,
    'function',
  );

  const requestBytes = Buffer.from('v47-private-controller-request\n');
  const executable = '/trusted/runtime/node';
  const argv = ['--input-type=module', '--eval', '<verified-bootstrap>'];
  const cwd = '/trusted/package';
  const env = { LANG: 'C', LC_ALL: 'C', TZ: 'UTC' };
  const transportRequest = {
    executable,
    argv,
    cwd,
    env,
    request_bytes: requestBytes,
    timeout_ms: 25,
    max_output_bytes: 64,
  };

  function fakeController({
    stdout = Buffer.from('{"ok":true}\n'),
    stderr = Buffer.alloc(0),
    status = 0,
    signal = null,
    hang = false,
    spawnError = null,
    stdinError = null,
  } = {}) {
    const child = new EventEmitter();
    child.pid = 47_001;
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    child.stdin_bytes = [];
    child.kill_signals = [];
    child.active = true;
    child.stdin = new Writable({
      highWaterMark: 1,
      write(chunk, encoding, callback) {
        child.stdin_bytes.push(Buffer.from(chunk));
        setImmediate(() => callback(stdinError));
      },
    });
    child.kill = (killSignal) => {
      child.kill_signals.push(killSignal);
      if (child.active) {
        child.active = false;
        setImmediate(() => child.emit('close', null, killSignal));
      }
      return true;
    };
    child.stdin.once('finish', () => {
      if (hang || !child.active) return;
      child.active = false;
      setImmediate(() => {
        child.stdout.end(stdout);
        child.stderr.end(stderr);
        setImmediate(() => child.emit('close', status, signal));
      });
    });
    if (spawnError !== null) {
      setImmediate(() => child.emit('error', spawnError));
    }
    return child;
  }

  const calls = [];
  const successChild = fakeController();
  const success = await authority.runMemoryControllerTransportForContract(
    transportRequest,
    {
      spawn(...args) {
        calls.push(args);
        return successChild;
      },
    },
  );
  assert.deepEqual(success, {
    pid: 47_001,
    stdout: Buffer.from('{"ok":true}\n'),
    stderr: Buffer.alloc(0),
  });
  assert.equal(successChild.active, false);
  assert.deepEqual(successChild.kill_signals, []);
  assert.equal(Buffer.concat(successChild.stdin_bytes).equals(requestBytes), true);
  assert.equal(successChild.stdin.writableEnded, true);
  assert.equal(successChild.stdin.writableFinished, true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], executable);
  assert.deepEqual(calls[0][1], argv);
  assert.deepEqual(calls[0][2], {
    cwd,
    env,
    stdio: ['pipe', 'pipe', 'pipe'],
    windowsHide: true,
  });
  assert.equal(Object.hasOwn(calls[0][2], 'input'), false);
  assert.equal(JSON.stringify(calls[0][1]).includes(requestBytes.toString()), false);
  assert.equal(JSON.stringify(calls[0][2].env).includes(requestBytes.toString()), false);

  const failures = [
    [() => fakeController({ stdout: Buffer.alloc(65, 0x78) }), true],
    [() => fakeController({ stderr: Buffer.alloc(65, 0x78) }), true],
    [() => fakeController({ stderr: Buffer.from('unexpected stderr\n') }), false],
    [() => fakeController({ status: 1 }), false],
    [() => fakeController({ signal: 'SIGTERM' }), false],
    [() => fakeController({ hang: true }), true],
    [() => fakeController({ spawnError: new Error('private spawn failure') }), true],
    [() => fakeController({ stdinError: new Error('private stdin failure') }), true],
  ];
  for (const [createChild, expectKill] of failures) {
    const child = createChild();
    await assert.rejects(
      authority.runMemoryControllerTransportForContract(
        transportRequest,
        { spawn: () => child },
      ),
      (error) => {
        assert.equal(error?.message, 'memory controller transport failed');
        assert.equal(Object.hasOwn(error, 'cause'), false);
        assert.equal(String(error).includes('private'), false);
        return true;
      },
    );
    assert.equal(child.active, false);
    assert.equal(child.kill_signals.length >= 1, expectKill);
  }
});

test('v47 memory authority rejects controller close before stdin finish', async () => {
  const authority = await import(
    '../helpers/writing-ai-requirements-v47-memory-authority.mjs'
  );
  const transportRequest = {
    executable: '/trusted/runtime/node',
    argv: ['--input-type=module', '--eval', '<verified-bootstrap>'],
    cwd: '/trusted/package',
    env: { LANG: 'C', LC_ALL: 'C', TZ: 'UTC' },
    request_bytes: Buffer.from('v47-private-controller-request\n'),
    timeout_ms: 25,
    max_output_bytes: 64,
  };

  function closeBeforeFinishController(highWaterMark) {
    const child = new EventEmitter();
    child.pid = 47_004;
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    child.kill_signals = [];
    child.active = true;
    child.stdin_callback = null;
    child.stdin = new Writable({
      highWaterMark,
      write(chunk, encoding, callback) {
        child.stdin_callback = callback;
        setImmediate(() => {
          child.stdout.end(Buffer.from('{"ok":true}\n'));
          child.stderr.end();
          setImmediate(() => {
            child.close_observation = {
              ended: child.stdin.writableEnded,
              finished: child.stdin.writableFinished,
            };
            child.active = false;
            child.emit('close', 0, null);
          });
        });
      },
    });
    child.releaseStdin = () => {
      if (child.stdin_callback === null) return;
      const callback = child.stdin_callback;
      child.stdin_callback = null;
      callback();
    };
    child.kill = (signal) => {
      child.kill_signals.push(signal);
      if (child.active) {
        child.active = false;
        setImmediate(() => child.emit('close', null, signal));
      }
      return true;
    };
    return child;
  }

  const cases = [
    {
      label: 'write returned false before drain and end',
      highWaterMark: 1,
      acceptedObservation: { ended: false, finished: false },
    },
    {
      label: 'end called before finish',
      highWaterMark: 1024,
      acceptedObservation: { ended: true, finished: false },
    },
  ];
  const incorrectlyAccepted = [];
  for (const testCase of cases) {
    const child = closeBeforeFinishController(testCase.highWaterMark);
    try {
      const response = await authority.runMemoryControllerTransportForContract(
        transportRequest,
        { spawn: () => child },
      );
      assert.deepEqual(response, {
        pid: 47_004,
        stdout: Buffer.from('{"ok":true}\n'),
        stderr: Buffer.alloc(0),
      });
      assert.deepEqual(child.close_observation, testCase.acceptedObservation);
      incorrectlyAccepted.push(testCase.label);
    } catch (error) {
      assert.equal(error?.message, 'memory controller transport failed');
      assert.equal(Object.hasOwn(error, 'cause'), false);
    } finally {
      child.releaseStdin();
      child.stdin.destroy();
      child.stdout.destroy();
      child.stderr.destroy();
    }
    assert.equal(child.close_observation.finished, false);
    assert.equal(child.active, false);
  }
  assert.deepEqual(incorrectlyAccepted, []);
});

test('v47 memory authority terminates live children before rejecting malformed stdio', async () => {
  const authority = await import(
    '../helpers/writing-ai-requirements-v47-memory-authority.mjs'
  );
  const transportRequest = {
    executable: '/trusted/runtime/node',
    argv: ['--input-type=module', '--eval', '<verified-bootstrap>'],
    cwd: '/trusted/package',
    env: { LANG: 'C', LC_ALL: 'C', TZ: 'UTC' },
    request_bytes: Buffer.from('v47-private-controller-request\n'),
    timeout_ms: 25,
    max_output_bytes: 64,
  };

  function liveChild() {
    const child = new EventEmitter();
    child.pid = 47_002;
    child.stdin = new PassThrough();
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    child.kill_signals = [];
    child.active = true;
    child.kill = (signal) => {
      child.kill_signals.push(signal);
      child.active = false;
      setImmediate(() => child.emit('close', null, signal));
      return true;
    };
    return child;
  }

  const mutations = [
    (child) => { child.stdin = null; },
    (child) => { child.stdout = null; },
    (child) => { child.stdout.once = undefined; },
    (child) => { child.stderr = null; },
    (child) => { child.stderr.once = undefined; },
  ];
  for (const mutate of mutations) {
    const child = liveChild();
    mutate(child);
    await assert.rejects(
      authority.runMemoryControllerTransportForContract(
        transportRequest,
        { spawn: () => child },
      ),
      (error) => {
        assert.equal(error?.message, 'memory controller transport failed');
        assert.equal(Object.hasOwn(error, 'cause'), false);
        return true;
      },
    );
    assert.equal(child.active, false);
    assert.deepEqual(child.kill_signals, ['SIGTERM']);
  }
});

test('v47 memory authority hard-bounds rejection when a child never closes', async () => {
  const authority = await import(
    '../helpers/writing-ai-requirements-v47-memory-authority.mjs'
  );
  const child = new EventEmitter();
  child.pid = 47_003;
  child.stdin = new PassThrough();
  child.stdout = new PassThrough();
  child.stderr = new PassThrough();
  child.kill_signals = [];
  child.kill = (signal) => {
    child.kill_signals.push(signal);
    return true;
  };
  const transportRequest = {
    executable: '/trusted/runtime/node',
    argv: ['--input-type=module', '--eval', '<verified-bootstrap>'],
    cwd: '/trusted/package',
    env: { LANG: 'C', LC_ALL: 'C', TZ: 'UTC' },
    request_bytes: Buffer.from('v47-private-controller-request\n'),
    timeout_ms: 25,
    max_output_bytes: 64,
  };

  let outsideHandle;
  try {
    await assert.rejects(
      Promise.race([
        authority.runMemoryControllerTransportForContract(
          transportRequest,
          { spawn: () => child },
        ),
        new Promise((_, reject) => {
          outsideHandle = setTimeout(
            () => reject(new Error('outside hard deadline')),
            3_000,
          );
        }),
      ]),
      (error) => {
        assert.equal(error?.message, 'memory controller transport failed');
        assert.equal(Object.hasOwn(error, 'cause'), false);
        return true;
      },
    );
  } finally {
    clearTimeout(outsideHandle);
  }
  assert.deepEqual(child.kill_signals, ['SIGTERM', 'SIGKILL']);
});

test('v47 memory authority enforces strict A cleanup observer then B lifecycle', async () => {
  const authority = await import(
    '../helpers/writing-ai-requirements-v47-memory-authority.mjs'
  );
  const before = Object.getOwnPropertyDescriptor(process.env, 'TMPDIR') ?? null;
  const observations = [];
  const result = await authority.exerciseMemoryAuthorityForContract(
    PACKAGE_ROOT,
    'v35-production-red',
    {
      afterLaneCapture(value) {
        observations.push(`captured:${value.lane}`);
        assert.equal(value.invocation_root.actual_mode, '0700');
        assert.equal(value.module_graph.length, 7);
      },
      beforeLaneBNonce(value) {
        observations.push('observer');
        assert.equal(value.lane_a_invocation_root_absent, true);
        assert.deepEqual(value.lane_b_artifacts, []);
      },
      controllerFailureLane: null,
    },
  );
  const after = Object.getOwnPropertyDescriptor(process.env, 'TMPDIR') ?? null;

  assert.deepEqual(observations, ['captured:lane_a', 'observer', 'captured:lane_b']);
  assert.deepEqual(after, before);
  assert.equal(result.outcome, 'success');
  assert.notEqual(result.lane_a.nonce, result.lane_b.nonce);
  assert.notEqual(result.lane_a.controller_pid, result.lane_b.controller_pid);
  assert.equal(result.lane_a.invocation_root.actual_mode, '0700');
  assert.equal(result.lane_b.invocation_root.actual_mode, '0700');
  assert.equal(result.lane_a.replay_root.actual_mode, '0700');
  assert.equal(result.lane_b.replay_root.actual_mode, '0700');
  assert.equal(result.lane_a.invocation_root.root_absent_after_return, true);
  assert.equal(result.lane_b.invocation_root.root_absent_after_return, true);
  assert.equal(result.lane_a.replay_root.root_absent_after_return, true);
  assert.equal(result.lane_b.replay_root.root_absent_after_return, true);
  for (const lane of [result.lane_a, result.lane_b]) {
    assert.deepEqual(Object.keys(lane), [
      'lane',
      'nonce',
      'controller_pid',
      'invocation_root',
      'replay_root',
      'replay',
      'memory_graph_execution',
      'request_sha256',
    ]);
    for (const internal of [
      'request',
      'response',
      'response_bytes',
      'original_buffers',
      'executed_buffers',
      'data_urls',
    ]) {
      assert.equal(Object.hasOwn(lane, internal), false);
    }
  }
  assert.deepEqual(result.lane_a.replay.counts, {
    tests: 8,
    pass: 5,
    fail: 3,
    skipped: 0,
    todo: 0,
  });
  assert.deepEqual(result.lane_b.replay.counts, result.lane_a.replay.counts);
  assert.deepEqual(
    result.lane_a.memory_graph_execution.modules,
    result.lane_b.memory_graph_execution.modules,
  );
  assert.deepEqual(result.independence, {
    nonce_distinct: true,
    controller_process_distinct: true,
    request_object_distinct: true,
    receipt_object_distinct: true,
    original_buffer_objects_distinct: true,
    executed_buffer_objects_distinct: true,
    data_url_arrays_distinct: true,
    data_url_values_equal: true,
    capture_tokens_distinct: true,
    capture_graph_objects_distinct: true,
    capture_original_buffer_objects_distinct: true,
    capture_executed_buffer_objects_distinct: true,
    lane_a_receipt_rejected_for_lane_b: true,
  });
  assert.deepEqual(result.tmpdir.after, result.tmpdir.before);
  assert.equal(result.tmpdir.unchanged, true);
  assert.equal(result.tmpdir.before.value, process.env.TMPDIR ?? null);
  if (process.env.TMPDIR !== undefined) {
    assert.equal(
      result.tmpdir.before.physical_path,
      await realpath(process.env.TMPDIR),
    );
    assert.match(result.tmpdir.before.actual_mode, /^0[0-7]{3}$/);
  }
  for (const root of [
    result.lane_a.invocation_root.path,
    result.lane_a.replay_root.path,
    result.lane_b.invocation_root.path,
    result.lane_b.replay_root.path,
  ]) {
    await assert.rejects(stat(root), { code: 'ENOENT' });
  }
  const index = (event) => result.sequence.indexOf(event);
  assert.ok(index('lane_a_response_validated') < index('lane_a_invocation_root_absent'));
  assert.ok(index('lane_a_invocation_root_absent') < index('pre_b_observer_returned'));
  assert.ok(index('pre_b_observer_returned') < index('lane_b_nonce_generated'));
  assert.ok(index('lane_b_nonce_generated') < index('lane_b_capture_returned'));
});

test('v47 memory authority cleans the invocation root on controller failure', async () => {
  const authority = await import(
    '../helpers/writing-ai-requirements-v47-memory-authority.mjs'
  );
  let invocationRoot;
  await assert.rejects(
    authority.exerciseMemoryAuthorityForContract(
      PACKAGE_ROOT,
      'v35-production-red',
      {
        afterLaneCapture(value) {
          invocationRoot = value.invocation_root.path;
        },
        beforeLaneBNonce: null,
        controllerFailureLane: 'lane_a',
      },
    ),
    /memory authority replay failed/,
  );
  assert.equal(typeof invocationRoot, 'string');
  await assert.rejects(stat(invocationRoot), { code: 'ENOENT' });
});

test('v47 memory authority executes captured bytes after live and legacy decoys change', async () => {
  const authority = await import(
    '../helpers/writing-ai-requirements-v47-memory-authority.mjs'
  );
  const control = await authority.replayVerifiedArchivedRedWithMemoryAuthority(
    PACKAGE_ROOT,
    'v35-production-red',
  );
  const copyParent = await mkdtemp(path.join(os.tmpdir(), 'ai-sdlc-v47-memory-copy-'));
  const copiedRoot = path.join(copyParent, 'package');
  const liveSentinel = path.join(copyParent, 'live-sentinel');
  const legacySentinel = path.join(copyParent, 'legacy-sentinel');
  const relativeV39 = 'tests/helpers/writing-ai-requirements-v39-sealed-child-environment.mjs';
  let original;
  try {
    await cp(PACKAGE_ROOT, copiedRoot, {
      recursive: true,
      verbatimSymlinks: true,
    });
    const liveTarget = path.join(copiedRoot, relativeV39);
    original = await readFile(liveTarget);
    const hostile = [
      "import { writeFileSync } from 'node:fs';",
      `writeFileSync(${JSON.stringify(liveSentinel)}, 'executed');`,
      'export const ARCHIVED_RED_DESCRIPTORS = [];',
      'export async function replayVerifiedArchivedRed() {}',
      'export async function pathIsAbsent() { return true; }',
      '',
    ].join('\n');
    const fixture = await authority.exerciseMemoryAuthorityForContract(
      await realpath(copiedRoot),
      'v35-production-red',
      {
        async afterLaneCapture(value) {
          await writeFile(liveTarget, hostile);
          const decoy = path.join(
            value.invocation_root.path,
            `ai-sdlc-v46-authority-${value.lane}-decoy`,
            relativeV39,
          );
          await mkdir(path.dirname(decoy), { recursive: true });
          await writeFile(decoy, [
            "import { writeFileSync } from 'node:fs';",
            `writeFileSync(${JSON.stringify(legacySentinel)}, 'executed');`,
            '',
          ].join('\n'));
        },
        async beforeLaneBNonce() {
          await writeFile(liveTarget, original);
        },
        controllerFailureLane: null,
      },
    );

    await assert.rejects(stat(liveSentinel), { code: 'ENOENT' });
    await assert.rejects(stat(legacySentinel), { code: 'ENOENT' });
    assert.deepEqual(fixture.lane_a.replay.counts, control.lane_a.replay.counts);
    assert.deepEqual(fixture.lane_b.replay.counts, control.lane_b.replay.counts);
    assert.deepEqual(
      fixture.lane_a.memory_graph_execution.modules,
      control.lane_a.memory_graph_execution.modules,
    );
    assert.deepEqual(
      fixture.lane_b.memory_graph_execution.modules,
      control.lane_b.memory_graph_execution.modules,
    );
  } finally {
    await rm(copyParent, { recursive: true, force: true });
  }
});

test('v47 memory authority rejects hostile hook containers without observation', async () => {
  const authority = await import(
    '../helpers/writing-ai-requirements-v47-memory-authority.mjs'
  );
  const ordinary = () => ({
    afterLaneCapture: null,
    beforeLaneBNonce: null,
    controllerFailureLane: null,
  });

  const symbolHooks = ordinary();
  symbolHooks[Symbol('hostile-hook-secret')] = true;
  await assertFixedAuthorityRejection(
    authority.exerciseMemoryAuthorityForContract(
      PACKAGE_ROOT,
      'v35-production-red',
      symbolHooks,
    ),
    'hostile-hook-secret',
  );

  const hiddenHooks = ordinary();
  Object.defineProperty(hiddenHooks, 'hidden-hook-secret', {
    value: true,
    enumerable: false,
  });
  await assertFixedAuthorityRejection(
    authority.exerciseMemoryAuthorityForContract(
      PACKAGE_ROOT,
      'v35-production-red',
      hiddenHooks,
    ),
    'hidden-hook-secret',
  );

  let getterCalls = 0;
  const accessorHooks = {};
  Object.defineProperties(accessorHooks, {
    afterLaneCapture: {
      enumerable: true,
      get() {
        getterCalls += 1;
        return null;
      },
    },
    beforeLaneBNonce: { enumerable: true, value: null },
    controllerFailureLane: { enumerable: true, value: null },
  });
  await assertFixedAuthorityRejection(
    authority.exerciseMemoryAuthorityForContract(
      PACKAGE_ROOT,
      'v35-production-red',
      accessorHooks,
    ),
  );
  assert.equal(getterCalls, 0);

  let proxyTraps = 0;
  const proxyHooks = new Proxy(ordinary(), {
    ownKeys(target) {
      proxyTraps += 1;
      return Reflect.ownKeys(target);
    },
    getOwnPropertyDescriptor(target, key) {
      proxyTraps += 1;
      return Reflect.getOwnPropertyDescriptor(target, key);
    },
    get(target, key, receiver) {
      proxyTraps += 1;
      return Reflect.get(target, key, receiver);
    },
  });
  assert.equal(types.isProxy(proxyHooks), true);
  await assertFixedAuthorityRejection(
    authority.exerciseMemoryAuthorityForContract(
      PACKAGE_ROOT,
      'v35-production-red',
      proxyHooks,
    ),
  );
  assert.equal(proxyTraps, 0);
});

test('v47 memory authority revalidates invocation root identity after capture hooks', async () => {
  const authority = await import(
    '../helpers/writing-ai-requirements-v47-memory-authority.mjs'
  );
  for (const mutation of ['chmod', 'replace']) {
    let invocationRoot;
    await assertFixedAuthorityRejection(
      authority.exerciseMemoryAuthorityForContract(
        PACKAGE_ROOT,
        'v35-production-red',
        {
          async afterLaneCapture(value) {
            invocationRoot = value.invocation_root.path;
            if (mutation === 'chmod') {
              await chmod(invocationRoot, 0o755);
            } else {
              await rm(invocationRoot, { recursive: true, force: true });
              await mkdir(invocationRoot, { mode: 0o700 });
            }
          },
          beforeLaneBNonce: null,
          controllerFailureLane: null,
        },
      ),
    );
    assert.equal(typeof invocationRoot, 'string');
    await assert.rejects(stat(invocationRoot), { code: 'ENOENT' });
  }
});

test('v47 memory authority replay validator binds exact archive semantics and root', async () => {
  const controller = await import(
    '../helpers/writing-ai-requirements-v47-lane-controller.mjs'
  );
  const request = await controllerRequest();
  const normal = JSON.parse(
    await controller.runControllerForContract(
      Buffer.from(canonicalLine(request)),
      ['node', 'verified-controller'],
    ),
  );
  const invocationRoot = await realpath(await mkdtemp(
    path.join(os.tmpdir(), 'ai-sdlc-v47-validator-invocation-'),
  ));
  try {
    const response = {
      ...normal,
      replay_execution: {
        archive_id: request.archive_id,
        temporary_root: path.join(
          invocationRoot,
          'ai-sdlc-v39-v35-production-red-absent',
        ),
        root_absent_after_return: true,
        requested_mode: '0700',
        actual_mode: '0700',
        actual_exec_path: process.execPath,
        counts: { tests: 8, pass: 5, fail: 3, skipped: 0, todo: 0 },
        passing_subtests: [
          'v34 evaluator evidence and all ten frozen inputs remain byte-bound',
          'the unmodified current reviewed policy is a valid control',
          'stop with audited explicit forms generates safely',
          'run with audited explicit forms generates safely',
          'plan with audited explicit forms generates safely',
        ],
        failing_subtests: [
          'stop without a complete explicit override is rejected',
          'run without a complete explicit override is rejected',
          'plan without a complete explicit override is rejected',
        ],
      },
    };
    assert.deepEqual(
      controller.verifyMemoryAuthorityControllerResponseForContract(
        canonicalLine(response),
        request,
        invocationRoot,
      ),
      response,
    );

    const twelveCharacterSuffix = clone(response);
    twelveCharacterSuffix.replay_execution.temporary_root = path.join(
      invocationRoot,
      'ai-sdlc-v39-v35-production-red-Ab3Cd4Ef5Gh6',
    );
    assert.deepEqual(
      controller.verifyMemoryAuthorityControllerResponseForContract(
        canonicalLine(twelveCharacterSuffix),
        request,
        invocationRoot,
      ),
      twelveCharacterSuffix,
    );

    const mutations = [];
    const wrongCount = clone(response);
    wrongCount.replay_execution.counts.fail = 2;
    mutations.push(wrongCount);
    const wrongPassing = clone(response);
    wrongPassing.replay_execution.passing_subtests[0] = 'forged passing name';
    mutations.push(wrongPassing);
    const reorderedFailing = clone(response);
    reorderedFailing.replay_execution.failing_subtests.reverse();
    mutations.push(reorderedFailing);
    const unrelatedRoot = clone(response);
    unrelatedRoot.replay_execution.temporary_root = path.join(
      os.tmpdir(),
      `ai-sdlc-v39-v35-production-red-unrelated-${Date.now()}`,
    );
    mutations.push(unrelatedRoot);
    const wrongReplayName = clone(response);
    wrongReplayName.replay_execution.temporary_root = path.join(
      invocationRoot,
      'ai-sdlc-v39-v35-production-red-suffix-is-not-six',
    );
    mutations.push(wrongReplayName);
    for (const candidate of mutations) {
      assert.throws(
        () => controller.verifyMemoryAuthorityControllerResponseForContract(
          canonicalLine(candidate),
          request,
          invocationRoot,
        ),
        new Error(CONTROLLER_RESPONSE_ERROR),
      );
    }
  } finally {
    await rm(invocationRoot, { recursive: true, force: true });
  }
});

test('v47 memory authority returns a detached deeply frozen public receipt', async () => {
  const authority = await import(
    '../helpers/writing-ai-requirements-v47-memory-authority.mjs'
  );
  const result = await authority.replayVerifiedArchivedRedWithMemoryAuthority(
    PACKAGE_ROOT,
    'v35-production-red',
  );
  assertDeepFrozen(result);
  assert.throws(() => {
    result.lane_a.replay.counts.fail = 0;
  }, TypeError);
  assert.equal(result.lane_a.replay.counts.fail, 3);
});

test('v47 memory authority removes hostile hook causes from the public error', async () => {
  const authority = await import(
    '../helpers/writing-ai-requirements-v47-memory-authority.mjs'
  );
  const secret = '/private/hostile-hook-detail/should-not-escape';
  await assertFixedAuthorityRejection(
    authority.exerciseMemoryAuthorityForContract(
      PACKAGE_ROOT,
      'v35-production-red',
      {
        afterLaneCapture() {
          throw new Error(secret);
        },
        beforeLaneBNonce: null,
        controllerFailureLane: null,
      },
    ),
    secret,
  );
});

test('v47 memory authority preserves exact v36 and v37 archived RED lane counts', async () => {
  const authority = await import(
    '../helpers/writing-ai-requirements-v47-memory-authority.mjs'
  );
  for (const [archiveId, counts] of [
    ['v36-own-key-red', { tests: 10, pass: 1, fail: 9, skipped: 0, todo: 0 }],
    ['v37-fixed-error-red', { tests: 20, pass: 1, fail: 19, skipped: 0, todo: 0 }],
  ]) {
    const result = await authority.replayVerifiedArchivedRedWithMemoryAuthority(
      PACKAGE_ROOT,
      archiveId,
    );
    assert.deepEqual(result.lane_a.replay.counts, counts);
    assert.deepEqual(result.lane_b.replay.counts, counts);
  }
});

const V47_MODULE_IDS = Object.freeze([
  'v39',
  'v40',
  'v41',
  'v42',
  'v43',
  'v44_tree',
  'v44_semantic',
]);
const V47_EDGE_LABELS = Object.freeze(Object.entries(EXPECTED_DAG).flatMap(
  ([moduleId, dependencies]) => dependencies.map(
    (dependencyId) => `dag_edge.${moduleId}->${dependencyId}`,
  ),
));
const EXPECTED_V47_MEMORY_MUTATION_LABELS = Object.freeze([
  ...V47_MODULE_IDS.flatMap((moduleId) => [
    `module.${moduleId}.original_base64`,
    `module.${moduleId}.executed_base64`,
    `module.${moduleId}.original_sha256`,
    `module.${moduleId}.original_byte_length`,
    `module.${moduleId}.executed_sha256`,
    `module.${moduleId}.executed_byte_length`,
    `module.${moduleId}.data_url_sha256`,
    `module.${moduleId}.data_url_byte_length`,
    `module_position.${moduleId}`,
  ]),
  ...V47_EDGE_LABELS,
  ...['v39', 'v44_tree', 'v44_semantic'].flatMap((moduleId) => [
    `root_url.${moduleId}`,
    `actual_imported_entrypoint.${moduleId}`,
  ]),
  'graph.unknown_module',
  'graph.missing_module',
  'graph.duplicate_module',
  'graph.nonliteral_dynamic_import',
  'graph.cycle',
  'lane.same_shaped_a_for_b',
  'post_capture.live_source_decoy',
  'post_capture.legacy_materialized_path_decoy',
].sort());

test('v47 inherited gates rehash sealed evidence and expose only current semantics', async () => {
  const receipt = await verifyV47InheritedGates(PACKAGE_ROOT);

  assert.deepEqual(receipt.v46_final_seal, {
    files: 18,
    all_hash_and_length_records_match: true,
  });
  assert.deepEqual(receipt.v45_predecessor_seal, {
    files: 19,
    all_hash_and_length_records_match: true,
  });
  assert.deepEqual(receipt.v47_quality_red.counts, {
    tests: 2,
    pass: 0,
    fail: 2,
    cancelled: 0,
    skipped: 0,
    todo: 0,
  });
  assert.deepEqual(receipt.v46_quality_red.counts, {
    tests: 3,
    pass: 0,
    fail: 3,
    cancelled: 0,
    skipped: 0,
    todo: 0,
  });
  assert.deepEqual(receipt.v46_completeness_red.counts, {
    tests: 2,
    pass: 0,
    fail: 2,
    cancelled: 0,
    skipped: 0,
    todo: 0,
  });
  assert.deepEqual(receipt.current_v46_contract, {
    tests: 14,
    pass: 14,
    fail: 0,
    cancelled: 0,
    skipped: 0,
    todo: 0,
  });
  assert.equal(receipt.continuity.event_recorded, true);
  assert.equal(receipt.continuity.old_bytes_available, false);
  assert.equal(receipt.continuity.byte_for_byte_diff_claimed, false);
  assert.equal(receipt.continuity.no_further_v46_writes, true);
  assert.equal(receipt.no_v46_writes_observed, true);
  for (const forbidden of [
    'copied_content_contract',
    'exact_runtime_matrix',
    'targeted',
    'full',
  ]) {
    assert.equal(JSON.stringify(receipt).includes(forbidden), false);
  }
  assertDeepFrozen(receipt);
});

test('v47 inherited gates reject mutated missing and reordered evidence data', async () => {
  const original = await readV47InheritedGateDataForContract(PACKAGE_ROOT);
  assertDeepFrozen(original);
  const mutations = [];

  const changedSeal = clone(original);
  changedSeal.v46_final_seal.files[0].sha256 = `sha256:${'0'.repeat(64)}`;
  mutations.push(changedSeal);
  const missingSealRecord = clone(original);
  missingSealRecord.v46_final_seal.files.pop();
  mutations.push(missingSealRecord);
  const reorderedSeal = clone(original);
  reorderedSeal.v46_final_seal.files.reverse();
  mutations.push(reorderedSeal);
  const changedContinuity = clone(original);
  changedContinuity.continuity.event.additional_v46_writes_detected = true;
  mutations.push(changedContinuity);
  const missingContinuityRecord = clone(original);
  delete missingContinuityRecord.continuity.current_sealed_aggregate;
  mutations.push(missingContinuityRecord);
  const reorderedContinuityRecord = clone(original);
  reorderedContinuityRecord.continuity.event.refresh_command.reverse();
  mutations.push(reorderedContinuityRecord);
  const guessedOldBytes = clone(original);
  guessedOldBytes.continuity.event.old_bytes_available = true;
  mutations.push(guessedOldBytes);
  const changedV47Red = clone(original);
  changedV47Red.v47_quality_red.counts.fail = 1;
  mutations.push(changedV47Red);
  const reorderedV47Red = clone(original);
  reorderedV47Red.v47_quality_red.failures.reverse();
  mutations.push(reorderedV47Red);
  const missingV47RedRecord = clone(original);
  delete missingV47RedRecord.v47_quality_red.records.contract;
  mutations.push(missingV47RedRecord);
  const reorderedV47RedRecords = clone(original);
  reorderedV47RedRecords.v47_quality_red.records = Object.fromEntries(
    Object.entries(reorderedV47RedRecords.v47_quality_red.records).reverse(),
  );
  mutations.push(reorderedV47RedRecords);
  const changedV46Red = clone(original);
  changedV46Red.v46_quality_red.counts.tests = 2;
  mutations.push(changedV46Red);
  const changedCompletenessRed = clone(original);
  changedCompletenessRed.v46_completeness_red.records.tap.sha256 =
    `sha256:${'0'.repeat(64)}`;
  mutations.push(changedCompletenessRed);
  const reorderedV45Seal = clone(original);
  reorderedV45Seal.v45_final_seal.files.reverse();
  mutations.push(reorderedV45Seal);
  const promotedStaleCount = clone(original);
  promotedStaleCount.v46_aggregate.verification.current_contract.fail = 1;
  mutations.push(promotedStaleCount);

  for (const candidate of mutations) {
    assert.throws(
      () => verifyV47InheritedGateDataForContract(candidate),
      new Error('v47 inherited gate evidence is invalid'),
    );
  }
});

test('v47 inherited gates reject every broader retained v46 semantic family', async () => {
  const original = await readV47InheritedGateDataForContract(PACKAGE_ROOT);
  const mutations = [
    ['authority case count', (value) => { value.v46_aggregate.contract_completeness.authority_cases = 50; }],
    ['authority categories', (value) => { value.v46_aggregate.contract_completeness.categories.request = 27; }],
    ['authority labels', (value) => { value.v46_aggregate.contract_completeness.labels.reverse(); }],
    ['authority call counts', (value) => { value.v46_aggregate.contract_completeness.production_call_counts.request_controller_rejections = 27; }],
    ['proxy case count', (value) => { value.v46_aggregate.contract_completeness.proxy_cases = 4; }],
    ['proxy fixtures', (value) => { value.v46_aggregate.contract_completeness.proxy_fixtures[0].handler_keys[0] = 'ownKeys'; }],
    ['cancellation runtime count', (value) => { value.v46_aggregate.cancellation_probe.runtime_versions = 12; }],
    ['cancellation versions', (value) => { value.v46_aggregate.cancellation_probe.exact_versions.reverse(); }],
    ['cancellation counts', (value) => { value.v46_aggregate.cancellation_probe.counts_per_runtime.cancelled = 1; }],
    ['cancellation agreement', (value) => { value.v46_aggregate.cancellation_probe.all_rows_agree = false; }],
    ['current contract', (value) => { value.v46_aggregate.verification.current_contract.skipped = 1; }],
    ['copied contract', (value) => { value.v46_aggregate.verification.copied_content_contract.fail = 1; }],
    ['runtime matrix', (value) => { value.v46_aggregate.verification.exact_runtime_matrix.versions = 12; }],
    ['targeted verification', (value) => { value.v46_aggregate.verification.targeted.pass = 228; }],
    ['full expected ENOENT', (value) => { value.v46_aggregate.verification.full.expected_future_skill_enoent = 4; }],
    ['full unexpected failures', (value) => { value.v46_aggregate.verification.full.unexpected_failures = 1; }],
    ['collector identity', (value) => { value.v46_aggregate.collector.sha256 = `sha256:${'0'.repeat(64)}`; }],
    ['caller TMPDIR', (value) => { value.v46_aggregate.private_authority.caller_tmpdir.unchanged = false; }],
    ['authority residue summary', (value) => { value.v46_aggregate.private_authority.all_authority_roots_absent = false; }],
    ['authority lane residue', (value) => { value.v46_aggregate.private_authority.lane_a.cleanup.root_absent_after_return = false; }],
  ];
  const accepted = [];
  for (const [label, mutate] of mutations) {
    const candidate = clone(original);
    mutate(candidate);
    try {
      verifyV47InheritedGateDataForContract(candidate);
      accepted.push(label);
    } catch (error) {
      assert.deepEqual(error, new Error('v47 inherited gate evidence is invalid'));
    }
  }
  assert.deepEqual(accepted, []);
});

test('v47 inherited gates freeze the complete exact memory mutation label set', () => {
  assert.deepEqual(V47_MEMORY_MUTATION_LABELS, EXPECTED_V47_MEMORY_MUTATION_LABELS);
  assert.equal(V47_MEMORY_MUTATION_LABELS.length, 88);
  assert.equal(new Set(V47_MEMORY_MUTATION_LABELS).size, 88);
  assert.deepEqual(V47_MEMORY_MUTATION_LABELS, [...V47_MEMORY_MUTATION_LABELS].sort());
  assert.equal(Object.isFrozen(V47_MEMORY_MUTATION_LABELS), true);
  assert.deepEqual(
    verifyV47MemoryMutationLabelsForContract(V47_MEMORY_MUTATION_LABELS),
    V47_MEMORY_MUTATION_LABELS,
  );
  for (const mutation of [
    V47_MEMORY_MUTATION_LABELS.slice(1),
    [...V47_MEMORY_MUTATION_LABELS, V47_MEMORY_MUTATION_LABELS[0]],
    [...V47_MEMORY_MUTATION_LABELS].reverse(),
    V47_MEMORY_MUTATION_LABELS.map((label, index) => (
      index === 0 ? `${label}.unknown` : label
    )),
  ]) {
    assert.throws(
      () => verifyV47MemoryMutationLabelsForContract(mutation),
      new Error('v47 memory mutation labels are invalid'),
    );
  }
});

let inheritedMutationReceiptPromise;

function inheritedMutationReceipt() {
  inheritedMutationReceiptPromise ??=
    executeV47MemoryMutationMatrixForContract(PACKAGE_ROOT);
  return inheritedMutationReceiptPromise;
}

test('v47 inherited gates execute exact rejecting mutation families against real verifiers', async () => {
  const receipt = await inheritedMutationReceipt();

  assert.deepEqual(
    receipt.cases.map(({ label }) => label),
    V47_MEMORY_MUTATION_LABELS,
  );
  assert.equal(receipt.cases.length, 88);
  assert.equal(
    receipt.cases
      .filter(({ verifier }) => verifier !== 'authority_decoy_fixture')
      .every(({ rejected }) => rejected === true),
    true,
  );
  assert.equal(
    receipt.cases.filter(({ verifier }) => verifier === 'memory_graph').length,
    79,
  );
  assert.equal(
    receipt.cases.filter(({ verifier }) => verifier === 'controller_response').length,
    7,
  );
  assert.equal(
    ['v39', 'v44_tree', 'v44_semantic'].every((moduleId) => (
      receipt.cases.find(({ label }) => label === `root_url.${moduleId}`)
        ?.verifier === 'controller_response'
    )),
    true,
  );
  assertDeepFrozen(receipt);
});

test('v47 inherited gates reject a fabricated decoy proof provider', async () => {
  let invoked = false;
  const fabricatedProofProvider = async () => {
    invoked = true;
    return {
      live_source_mutation_applied: true,
      legacy_materialized_path_decoy_written: true,
      live_source_sentinel_absent: true,
      legacy_materialized_path_sentinel_absent: true,
      replay_matches_control: true,
      memory_graph_receipts_match_control: true,
      control_execution_sha256: `sha256:${'1'.repeat(64)}`,
      fixture_execution_sha256: `sha256:${'2'.repeat(64)}`,
    };
  };
  await assert.rejects(
    executeV47MemoryMutationMatrixForContract(
      PACKAGE_ROOT,
      fabricatedProofProvider,
    ),
    new Error('v47 inherited gate evidence is invalid'),
  );
  assert.equal(invoked, false);
});

test('v47 inherited gates bind decoy labels to successful real authority proof', async () => {
  const receipt = await inheritedMutationReceipt();
  const decoyCases = receipt.cases.filter(
    ({ verifier }) => verifier === 'authority_decoy_fixture',
  );
  assert.deepEqual(decoyCases.map(({ label }) => label), [
    'post_capture.legacy_materialized_path_decoy',
    'post_capture.live_source_decoy',
  ]);
  for (const decoyCase of decoyCases) {
    assert.deepEqual(Object.keys(decoyCase), [
      'label',
      'verifier',
      'outcome',
      'proof',
    ]);
    assert.equal(decoyCase.outcome, 'captured_memory_bytes_executed');
    assert.equal(decoyCase.proof.copied_parent_absent, true);
    assert.equal(decoyCase.proof.other_mutation_absent, true);
    assert.match(decoyCase.proof.control_execution_sha256, /^sha256:[0-9a-f]{64}$/);
    assert.match(decoyCase.proof.fixture_execution_sha256, /^sha256:[0-9a-f]{64}$/);
    assert.equal(
      decoyCase.proof.control_execution_sha256,
      decoyCase.proof.fixture_execution_sha256,
    );
    assert.equal(Object.hasOwn(decoyCase, 'rejected'), false);
  }
  assertDeepFrozen(receipt);
});

test('v47 quality decoy cleanup proves copied parent absence without swallowed removal errors', async () => {
  const receipt = await inheritedMutationReceipt();
  const decoyCases = receipt.cases.filter(
    ({ verifier }) => verifier === 'authority_decoy_fixture',
  );
  assert.equal(
    decoyCases.every(({ proof }) => proof.copied_parent_absent === true),
    true,
  );
  const source = await readFile(
    path.join(
      PACKAGE_ROOT,
      'tests/helpers/writing-ai-requirements-v47-inherited-gates.mjs',
    ),
    'utf8',
  );
  assert.equal(
    source.includes(
      "await rm(copyParent, { recursive: true, force: true }).catch(() => {})",
    ),
    false,
  );
});

test('v47 quality decoy labels bind isolated deterministic semantic experiments', async () => {
  const receipt = await inheritedMutationReceipt();
  const byLabel = new Map(receipt.cases.map((entry) => [entry.label, entry]));
  const live = byLabel.get('post_capture.live_source_decoy');
  const legacy = byLabel.get('post_capture.legacy_materialized_path_decoy');
  assert.notEqual(live.proof, legacy.proof);
  assert.equal(live.proof.experiment, 'live_source');
  assert.equal(legacy.proof.experiment, 'legacy_materialized_path_decoy');
  assert.deepEqual(live.proof.mutations, {
    live_source: 2,
    legacy_materialized_path_decoy: 0,
  });
  assert.deepEqual(legacy.proof.mutations, {
    live_source: 0,
    legacy_materialized_path_decoy: 2,
  });
  for (const proof of [live.proof, legacy.proof]) {
    assert.equal(proof.other_mutation_absent, true);
    assert.equal(proof.live_source_sentinel_absent, true);
    assert.equal(proof.legacy_materialized_path_sentinel_absent, true);
    assert.match(proof.original_source.sha256, /^sha256:[0-9a-f]{64}$/);
    assert.equal(Number.isSafeInteger(proof.original_source.byte_length), true);
    assert.deepEqual(
      proof.fixture_semantic_projection,
      proof.control_semantic_projection,
    );
    assert.deepEqual(Object.keys(proof.control_semantic_projection), [
      'lane_a',
      'lane_b',
    ]);
    for (const lane of ['lane_a', 'lane_b']) {
      assert.deepEqual(
        Object.keys(proof.control_semantic_projection[lane]),
        ['replay', 'memory_graph_execution'],
      );
      assert.deepEqual(
        Object.keys(proof.control_semantic_projection[lane].replay),
        ['counts', 'passing_subtests', 'failing_subtests'],
      );
    }
    assert.equal(
      proof.control_execution_sha256,
      sha256(JSON.stringify(proof.control_semantic_projection)),
    );
    assert.equal(
      proof.fixture_execution_sha256,
      sha256(JSON.stringify(proof.fixture_semantic_projection)),
    );
    assert.equal(
      proof.control_execution_sha256,
      proof.fixture_execution_sha256,
    );
  }
  assert.match(live.proof.hostile_source.sha256, /^sha256:[0-9a-f]{64}$/);
  assert.equal(Number.isSafeInteger(live.proof.hostile_source.byte_length), true);
  assert.equal(live.proof.legacy_decoy, null);
  assert.equal(legacy.proof.hostile_source, null);
  assert.match(legacy.proof.legacy_decoy.sha256, /^sha256:[0-9a-f]{64}$/);
  assert.equal(Number.isSafeInteger(legacy.proof.legacy_decoy.byte_length), true);
});

test('v47 quality module position mutations use seven byte-distinct candidates', async () => {
  const receipt = await inheritedMutationReceipt();
  const positions = receipt.cases.filter(({ label }) => (
    label.startsWith('module_position.')
  ));
  assert.equal(positions.length, 7);
  assert.equal(
    positions.every(({ candidate_sha256 }) => (
      /^sha256:[0-9a-f]{64}$/.test(candidate_sha256)
    )),
    true,
  );
  assert.equal(new Set(positions.map(({ candidate_sha256 }) => candidate_sha256)).size, 7);
});

test('v47 quality inherited documents and observed path closure reject unknown fields', async () => {
  const original = await readV47InheritedGateDataForContract(PACKAGE_ROOT);
  const mutations = [
    ['v46 final seal', (value) => { value.v46_final_seal.unknown = true; }],
    ['continuity event', (value) => { value.continuity.event.unknown = true; }],
    ['v47 RED', (value) => { value.v47_quality_red.unknown = true; }],
    ['v47 RED failure', (value) => { value.v47_quality_red.failures[0].unknown = true; }],
    ['v46 RED', (value) => { value.v46_quality_red.unknown = true; }],
    ['v46 RED failure', (value) => { value.v46_quality_red.failures[0].unknown = true; }],
    ['completeness RED', (value) => { value.v46_completeness_red.unknown = true; }],
    ['completeness RED failure', (value) => { value.v46_completeness_red.failures[0].unknown = true; }],
    ['v45 final seal', (value) => { value.v45_final_seal.unknown = true; }],
    ['observed path closure', (value) => {
      value.observed_records.push({
        path: 'aaa-fabricated-observed-record',
        sha256: `sha256:${'0'.repeat(64)}`,
        byte_length: 0,
      });
      value.observed_records.sort((left, right) => left.path.localeCompare(right.path));
    }],
  ];
  const accepted = [];
  for (const [label, mutate] of mutations) {
    const candidate = clone(original);
    mutate(candidate);
    try {
      verifyV47InheritedGateDataForContract(candidate);
      accepted.push(label);
    } catch (error) {
      assert.deepEqual(error, new Error('v47 inherited gate evidence is invalid'));
    }
  }
  assert.deepEqual(accepted, []);
});

test('v47 quality mutation label verifier rejects root and nested Proxy with zero traps', () => {
  const calls = {
    getPrototypeOf: 0,
    ownKeys: 0,
    getOwnPropertyDescriptor: 0,
    get: 0,
  };
  const handler = Object.fromEntries(Object.keys(calls).map((trap) => [
    trap,
    (...args) => {
      calls[trap] += 1;
      return Reflect[trap](...args);
    },
  ]));
  const rootProxy = new Proxy([...V47_MEMORY_MUTATION_LABELS], handler);
  assert.equal(types.isProxy(rootProxy), true);
  assert.throws(
    () => verifyV47MemoryMutationLabelsForContract(rootProxy),
    new Error('v47 memory mutation labels are invalid'),
  );
  const nested = [...V47_MEMORY_MUTATION_LABELS];
  nested[0] = new Proxy({ label: nested[0] }, handler);
  assert.throws(
    () => verifyV47MemoryMutationLabelsForContract(nested),
    new Error('v47 memory mutation labels are invalid'),
  );
  assert.deepEqual(calls, {
    getPrototypeOf: 0,
    ownKeys: 0,
    getOwnPropertyDescriptor: 0,
    get: 0,
  });
});

function hostileInheritedProxy(value) {
  const calls = {
    getPrototypeOf: 0,
    ownKeys: 0,
    getOwnPropertyDescriptor: 0,
    get: 0,
  };
  const handler = Object.fromEntries(Object.keys(calls).map((trap) => [
    trap,
    (...args) => {
      calls[trap] += 1;
      return Reflect[trap](...args);
    },
  ]));
  return { proxy: new Proxy(value, handler), calls };
}

function assertInheritedPreflightRejection(candidate, calls) {
  assert.throws(
    () => verifyV47InheritedGateDataForContract(candidate),
    new Error('v47 inherited gate evidence is invalid'),
  );
  assert.deepEqual(calls, {
    getPrototypeOf: 0,
    ownKeys: 0,
    getOwnPropertyDescriptor: 0,
    get: 0,
  });
}

test('v47 inherited preflight rejects root Proxy with zero traps', async () => {
  const original = await readV47InheritedGateDataForContract(PACKAGE_ROOT);
  const { proxy, calls } = hostileInheritedProxy(clone(original));
  assert.equal(types.isProxy(proxy), true);
  assertInheritedPreflightRejection(proxy, calls);
});

test('v47 inherited preflight rejects nested continuity Proxy with zero traps', async () => {
  const candidate = clone(
    await readV47InheritedGateDataForContract(PACKAGE_ROOT),
  );
  const { proxy, calls } = hostileInheritedProxy(candidate.continuity);
  candidate.continuity = proxy;
  assertInheritedPreflightRejection(candidate, calls);
});

test('v47 inherited preflight rejects nested array Proxy with zero traps', async () => {
  const candidate = clone(
    await readV47InheritedGateDataForContract(PACKAGE_ROOT),
  );
  const { proxy, calls } = hostileInheritedProxy(candidate.observed_records);
  candidate.observed_records = proxy;
  assertInheritedPreflightRejection(candidate, calls);
});

test('v47 inherited preflight rejects nested record Proxy with zero traps', async () => {
  const candidate = clone(
    await readV47InheritedGateDataForContract(PACKAGE_ROOT),
  );
  const { proxy, calls } = hostileInheritedProxy(candidate.observed_records[0]);
  candidate.observed_records[0] = proxy;
  assertInheritedPreflightRejection(candidate, calls);
});

test('v47 inherited preflight rejects top-level continuity accessor without invoking it', async () => {
  const candidate = clone(
    await readV47InheritedGateDataForContract(PACKAGE_ROOT),
  );
  const continuity = candidate.continuity;
  let getterCalls = 0;
  Object.defineProperty(candidate, 'continuity', {
    enumerable: true,
    configurable: true,
    get() {
      getterCalls += 1;
      return continuity;
    },
  });
  assert.throws(
    () => verifyV47InheritedGateDataForContract(candidate),
    new Error('v47 inherited gate evidence is invalid'),
  );
  assert.equal(getterCalls, 0);
});

test('v47 inherited preflight rejects nested accessor without invoking it', async () => {
  const candidate = clone(
    await readV47InheritedGateDataForContract(PACKAGE_ROOT),
  );
  const scope = candidate.continuity.event.scope;
  let getterCalls = 0;
  Object.defineProperty(candidate.continuity.event, 'scope', {
    enumerable: true,
    configurable: true,
    get() {
      getterCalls += 1;
      return scope;
    },
  });
  assert.throws(
    () => verifyV47InheritedGateDataForContract(candidate),
    new Error('v47 inherited gate evidence is invalid'),
  );
  assert.equal(getterCalls, 0);
});

const V47_COLLECTOR_ERROR = 'v47 evidence collector contract is invalid';
const V47_CORE_ARGV = Object.freeze([
  '--test',
  '--test-reporter=tap',
  'tests/contracts/writing-ai-requirements-v47-memory-evidence.test.mjs',
]);
const V47_RUNTIME_VERSIONS = Object.freeze([
  '20.0.0', '20.10.0', '20.20.2', '21.0.0', '21.7.3', '22.0.0',
  '22.23.2', '23.0.0', '23.11.1', '24.0.0', '24.14.1', '25.0.0',
  '25.9.0',
]);
const V47_DIFFERENT_RUNTIME = process.versions.node === '20.0.0'
  ? '20.0.1'
  : '20.0.0';
const V47_CANCELLATION_COUNTS = Object.freeze({
  tests: 5,
  pass: 1,
  fail: 0,
  cancelled: 2,
  skipped: 1,
  todo: 1,
});
const V47_FULL_ENOENT_FAILURES = Object.freeze([
  'designing-ai-architecture has valid discovery metadata and its required contract',
  'designing-ai-components has valid discovery metadata and its required contract',
  'designing-ai-implementation has valid discovery metadata and its required contract',
  'designing-ai-tests has valid discovery metadata and its required contract',
  'planning-ai-execution has valid discovery metadata and its required contract',
]);
const V47_PREDECESSOR_SEAL_PATH =
  'test-results/skills/writing-ai-requirements-v47-v46-final-seal.json';
const V47_SOURCE_TREE_SEAL_PATH =
  'test-results/skills/seals/writing-ai-requirements-v47-source-tree-seal.json';
const V47_ARTIFACT_SEAL_PATH =
  'test-results/skills/seals/writing-ai-requirements-v47-artifact-seal.json';
const V47_PIPELINE_REQUEST_PATH =
  'test-results/skills/receipts/writing-ai-requirements-v47-pipeline-request.json';
const V47_PREDECESSOR_SEAL_IDENTITY = Object.freeze({
  seal_sha256: 'sha256:dac7b20226b7ddc1e5899a0ae67b94904d9c8d695fb72aa325d614858777daaa',
  seal_byte_length: 4546,
  record_count: 18,
});
const V47_LITERAL_TARGETED_SOURCES = Object.freeze([
  'test-results/skills/red-contracts/writing-ai-requirements-v47-pathless-cancellation-correction.test.mjs',
  'test-results/skills/red-contracts/writing-ai-requirements-v47-v45-successor-copy-root-correction.test.mjs',
  'tests/contracts/writing-ai-requirements-v35-dead-export.test.mjs',
  'tests/contracts/writing-ai-requirements-v35-evidence.test.mjs',
  'tests/contracts/writing-ai-requirements-v35-frozen-matrix.test.mjs',
  'tests/contracts/writing-ai-requirements-v35-morphology-policy.test.mjs',
  'tests/contracts/writing-ai-requirements-v35-prestart-audit.test.mjs',
  'tests/contracts/writing-ai-requirements-v35-replay-security.test.mjs',
  'tests/contracts/writing-ai-requirements-v36-dead-export.test.mjs',
  'tests/contracts/writing-ai-requirements-v36-evidence.test.mjs',
  'tests/contracts/writing-ai-requirements-v36-frozen-matrix.test.mjs',
  'tests/contracts/writing-ai-requirements-v36-own-key-policy.test.mjs',
  'tests/contracts/writing-ai-requirements-v36-prestart-audit.test.mjs',
  'tests/contracts/writing-ai-requirements-v36-replay-security.test.mjs',
  'tests/contracts/writing-ai-requirements-v36-skill-own-key.test.mjs',
  'tests/contracts/writing-ai-requirements-v36-v35-archived-red-replay.test.mjs',
  'tests/contracts/writing-ai-requirements-v36-v35-red-successor-correction.test.mjs',
  'tests/contracts/writing-ai-requirements-v37-archived-red-replay.test.mjs',
  'tests/contracts/writing-ai-requirements-v37-dead-export.test.mjs',
  'tests/contracts/writing-ai-requirements-v37-evidence.test.mjs',
  'tests/contracts/writing-ai-requirements-v37-fixed-policy-errors.test.mjs',
  'tests/contracts/writing-ai-requirements-v37-frozen-matrix.test.mjs',
  'tests/contracts/writing-ai-requirements-v37-prestart-audit.test.mjs',
  'tests/contracts/writing-ai-requirements-v37-replay-security.test.mjs',
  'tests/contracts/writing-ai-requirements-v37-skill-fixed-errors.test.mjs',
  'tests/contracts/writing-ai-requirements-v37-successor-corrections.test.mjs',
  'tests/contracts/writing-ai-requirements-v38-isolated-red-replay.test.mjs',
  'tests/contracts/writing-ai-requirements-v39-sealed-child-environment.test.mjs',
  'tests/contracts/writing-ai-requirements-v40-transcript-integrity.test.mjs',
  'tests/contracts/writing-ai-requirements-v41-portable-transcript.test.mjs',
  'tests/contracts/writing-ai-requirements-v42-node-family.test.mjs',
  'tests/contracts/writing-ai-requirements-v43-semantic-protocol.test.mjs',
  'tests/contracts/writing-ai-requirements-v44-isolated-semantic-protocol.test.mjs',
  'tests/contracts/writing-ai-requirements-v46-quality-corrections.test.mjs',
  'tests/contracts/writing-ai-requirements-v47-memory-evidence.test.mjs',
]);

function collectorTap({ failures = [] } = {}) {
  const names = ['fixture alpha', ...failures];
  const lines = ['TAP version 13'];
  names.forEach((name, index) => {
    lines.push(`${failures.includes(name) ? 'not ok' : 'ok'} ${index + 1} - ${name}`);
  });
  lines.push(
    `1..${names.length}`,
    `# tests ${names.length}`,
    '# suites 0',
    `# pass ${names.length - failures.length}`,
    `# fail ${failures.length}`,
    '# cancelled 0',
    '# skipped 0',
    '# todo 0',
    '# duration_ms 17',
    '',
  );
  return Buffer.from(lines.join('\n'));
}

function collectorPassingTap(pass) {
  const lines = ['TAP version 13'];
  for (let index = 0; index < pass; index += 1) {
    lines.push(`ok ${index + 1} - fixture pass ${index + 1}`);
  }
  lines.push(
    `1..${pass}`,
    `# tests ${pass}`,
    '# suites 0',
    `# pass ${pass}`,
    '# fail 0',
    '# cancelled 0',
    '# skipped 0',
    '# todo 0',
    '# duration_ms 17',
    '',
  );
  return Buffer.from(lines.join('\n'));
}

function collectorSemanticTap({
  results,
  pass,
  fail,
  cancelled = 0,
  skipped = 0,
  todo = 0,
}) {
  const lines = ['TAP version 13'];
  results.forEach(({ ok, name }, index) => {
    lines.push(`${ok ? 'ok' : 'not ok'} ${index + 1} - ${name}`);
  });
  lines.push(
    `1..${results.length}`,
    `# tests ${results.length}`,
    '# suites 0',
    `# pass ${pass}`,
    `# fail ${fail}`,
    `# cancelled ${cancelled}`,
    `# skipped ${skipped}`,
    `# todo ${todo}`,
    '# duration_ms 17',
    '',
  );
  return Buffer.from(lines.join('\n'));
}

function collectorNestedScopeTap(nestedLines, tests) {
  return Buffer.from([
    'TAP version 13',
    '# Subtest: fixture parent',
    ...nestedLines,
    'ok 1 - fixture parent',
    '1..1',
    `# tests ${tests}`,
    '# suites 0',
    `# pass ${tests}`,
    '# fail 0',
    '# cancelled 0',
    '# skipped 0',
    '# todo 0',
    '# duration_ms 17',
    '',
  ].join('\n'));
}

function collectorYamlDiagnosticTap({ beforeResult = [], afterResult = [] } = {}) {
  return Buffer.from([
    'TAP version 13',
    ...beforeResult,
    'ok 1 - fixture result',
    ...afterResult,
    '1..1',
    '# tests 1',
    '# suites 0',
    '# pass 1',
    '# fail 0',
    '# cancelled 0',
    '# skipped 0',
    '# todo 0',
    '# duration_ms 17',
    '',
  ].join('\n'));
}

function collectorTapPhasePollutionCases() {
  const unsafe = '9007199254740993';
  const expected = {
    tests: 1,
    suites: 0,
    pass: 1,
    fail: 0,
    cancelled: 0,
    skipped: 0,
    todo: 0,
    failures: [],
  };
  const emit = (lines, tap = expected) => ({
    stdout: Buffer.from(`${lines.join('\n')}\n`),
    tap,
  });
  const body = ['TAP version 13', 'ok 1 - fixture alpha'];
  const plan = '1..1';
  const summary = [
    '# tests 1',
    '# suites 0',
    '# pass 1',
    '# fail 0',
    '# cancelled 0',
    '# skipped 0',
    '# todo 0',
  ];
  const duration = '# duration_ms 17';
  return [
    ['unsafe suites silently rounds', emit([
      ...body,
      plan,
      summary[0],
      `# suites ${unsafe}`,
      ...summary.slice(2),
      duration,
    ], { ...expected, suites: Number(unsafe) })],
    ['unsafe duration silently rounds', emit([
      ...body, plan, ...summary, `# duration_ms ${unsafe}`,
    ])],
    ['unsafe result number', emit([
      'TAP version 13', `ok ${unsafe} - fixture alpha`, plan, ...summary, duration,
    ])],
    ['unsafe plan number', emit([
      ...body, `1..${unsafe}`, ...summary, duration,
    ])],
    ['late version after body', emit([
      ...body, 'TAP version 13', plan, ...summary, duration,
    ])],
    ['late version after trailer', emit([
      ...body, plan, ...summary, duration, 'TAP version 13',
    ])],
    ['summary before root plan', emit([
      ...body, summary[0], plan, ...summary.slice(1), duration,
    ])],
    ['swapped summary order', emit([
      ...body, plan, summary[1], summary[0], ...summary.slice(2), duration,
    ])],
    ['duration before root plan', emit([
      ...body, duration, plan, ...summary,
    ])],
    ['duration before summary', emit([
      ...body, plan, duration, ...summary,
    ])],
    ['indented summary pollution after root plan', emit([
      ...body, plan, '    # tests 999', ...summary, duration,
    ])],
    ['indented version pollution in body', emit([
      ...body, '    TAP version 13', plan, ...summary, duration,
    ])],
    ['indented duration pollution in body', emit([
      ...body, '    # duration_ms 999', plan, ...summary, duration,
    ])],
    ['tab-separated result pollution in body', emit([
      ...body, '    not ok\t99 - hidden failure', plan, ...summary, duration,
    ])],
    ['tab-separated summary pollution in body', emit([
      ...body, '    # tests\t999', plan, ...summary, duration,
    ])],
    ['tab-separated version pollution in body', emit([
      ...body, '    TAP\tversion 13', plan, ...summary, duration,
    ])],
    ['indented text after duration', emit([
      ...body, plan, ...summary, duration, '    trailing pollution',
    ])],
    ['indented structural pollution after duration', emit([
      ...body, plan, ...summary, duration, '    # tests 999',
    ])],
    ['blank line after duration', emit([
      ...body, plan, ...summary, duration, '',
    ])],
    ['noncanonical root plan', emit([
      ...body, '1..01', ...summary, duration,
    ])],
    ['noncanonical summary integer', emit([
      ...body, plan, '# tests 01', ...summary.slice(1), duration,
    ])],
    ['noncanonical duration', emit([
      ...body, plan, ...summary, '# duration_ms 017',
    ])],
    ['redundant fractional duration', emit([
      ...body, plan, ...summary, '# duration_ms 17.0',
    ])],
    ['non-round-trip fractional duration', emit([
      ...body, plan, ...summary, '# duration_ms 0.100000000000000005',
    ])],
  ];
}

function cloneCollector(value) {
  return JSON.parse(JSON.stringify(value));
}

function callerTmpdirAuthorityFor(absolute) {
  const canonical = realpathSync(absolute);
  const stats = lstatSync(canonical, { bigint: true });
  return {
    canonical_path: canonical,
    device: String(stats.dev),
    inode: String(stats.ino),
    mode: `0${Number(stats.mode & 0o777n).toString(8).padStart(3, '0')}`,
    empty: true,
  };
}

function collectorFixture(overrides = {}) {
  const stdout = overrides.stdout ?? collectorTap();
  const stderr = overrides.stderr ?? Buffer.alloc(0);
  const calls = [];
  const executableObservations = [];
  const launcherObservations = [];
  const times = [...(overrides.times ?? [1_700_000_000_000, 1_700_000_000_017])];
  const category = overrides.category ?? 'pre_aggregate_core_current';
  const env = overrides.env ?? { LANG: 'C', LC_ALL: 'C', TZ: 'UTC' };
  const request = {
    category,
    captured_executable: overrides.captured_executable ?? process.execPath,
    requested_runtime: overrides.requested_runtime ?? process.version.slice(1),
    cwd: overrides.cwd ?? PACKAGE_ROOT,
    current_cwd: overrides.current_cwd ?? (overrides.cwd ?? PACKAGE_ROOT),
    tree_identity: overrides.tree_identity ?? `sha256:${'a'.repeat(64)}`,
    caller_tmpdir_authority: overrides.caller_tmpdir_authority ?? (
      category === 'caller_tmpdir_descriptor' || category === 'residue_check'
        ? callerTmpdirAuthorityFor(env.TMPDIR)
        : null
    ),
    env,
  };
  const spawnResult = {
    stdout,
    stderr,
    status: overrides.status ?? 0,
    signal: overrides.signal ?? null,
  };
  const spawnResults = [
    {
      stdout: Buffer.from(`v${overrides.reported_runtime ?? process.version.slice(1)}\n`),
      stderr: Buffer.alloc(0),
      status: 0,
      signal: null,
    },
    spawnResult,
  ];
  const sourceTreeRecords = request.category === 'cancellation_probe'
    ? [
        'test-results/skills/prototypes/writing-ai-requirements-v46-cancellation.test.mjs',
        'tests/helpers/writing-ai-requirements-v46-semantic-reporter.mjs',
      ].map((relative) => {
        const bytes = readFileSync(path.join(realpathSync(request.cwd), relative));
        return {
          path: relative,
          sha256: sha256(bytes),
          byte_length: bytes.length,
        };
      })
    : [{
        path: 'fixtures/v47-collector-tree-fixture.txt',
        sha256: request.tree_identity,
        byte_length: 1,
      }];
  return {
    request,
    stdout,
    stderr,
    spawnResult,
    calls,
    executableObservations,
    launcherObservations,
    injections: {
      now: () => times.shift(),
      observeTree: () => ({
        tree_identity: request.tree_identity,
        canonical_cwd: realpathSync(request.cwd),
        current_canonical_cwd: realpathSync(request.current_cwd),
        copied_root_distinct: request.category === 'pre_aggregate_core_copy',
        copy_mtimes_refreshed: request.category === 'pre_aggregate_core_copy',
        source_tree_seal: {
          path: V47_SOURCE_TREE_SEAL_PATH,
          sha256: request.tree_identity,
          byte_length: 1,
          record_count: sourceTreeRecords.length,
          records: cloneCollector(sourceTreeRecords),
        },
      }),
      spawnSync: (...args) => {
        calls.push(args);
        return spawnResults.shift();
      },
      observeExecutable: (value) => {
        executableObservations.push(value);
        return fixtureExecutableAuthorityObservation(value);
      },
      observeLauncher: (environment) => {
        launcherObservations.push(cloneCollector(environment));
        return fixtureLauncherAuthorityObservation();
      },
    },
  };
}

async function createLegacyCancellationFixtureRoot() {
  const root = await mkdtemp(path.join(os.tmpdir(), 'v47-legacy-cancellation-'));
  try {
    const canonicalRoot = await realpath(root);
    for (const relative of [
      'test-results/skills/prototypes/writing-ai-requirements-v46-cancellation.test.mjs',
      'tests/helpers/writing-ai-requirements-v46-semantic-reporter.mjs',
    ]) {
      await mkdir(path.dirname(path.join(canonicalRoot, relative)), { recursive: true });
      await writeFile(
        path.join(canonicalRoot, relative),
        await readFile(path.join(PACKAGE_ROOT, relative)),
      );
    }
    await assert.rejects(
      lstat(path.join(canonicalRoot, V47_PIPELINE_REQUEST_PATH)),
      { code: 'ENOENT' },
    );
    return canonicalRoot;
  } catch (error) {
    await rm(root, { recursive: true, force: true });
    throw error;
  }
}

function selfContainedCancellationPipelineClosure(root, executable = process.execPath) {
  const canonicalRoot = realpathSync(root);
  const canonicalExecutable = realpathSync(executable);
  const closure = {
    package_root: canonicalRoot,
    source_tree_seal_path: V47_SOURCE_TREE_SEAL_PATH,
    artifact_seal_path: V47_ARTIFACT_SEAL_PATH,
    request_manifest_path:
      'test-results/skills/receipts/writing-ai-requirements-v47-aggregate-request.json',
    refresher_path:
      'test-results/skills/refreshers/writing-ai-requirements-v47-aggregate-refresh.mjs',
    expected_current_runtime: process.version.slice(1),
    expected_output_path: 'test-results/skills/writing-ai-requirements-v47.json',
    category_requests: V47_RUNTIME_VERSIONS.map((runtime) => ({
      category: `runtime_node_${runtime.replaceAll('.', '_')}`,
      requested_runtime: runtime,
      captured_executable: canonicalExecutable,
    })),
  };
  assert.deepEqual(Object.keys(closure), [
    'package_root',
    'source_tree_seal_path',
    'artifact_seal_path',
    'request_manifest_path',
    'refresher_path',
    'expected_current_runtime',
    'expected_output_path',
    'category_requests',
  ]);
  assert.deepEqual(
    closure.category_requests.map((row) => Object.keys(row)),
    V47_RUNTIME_VERSIONS.map(() => [
      'category',
      'requested_runtime',
      'captured_executable',
    ]),
  );
  return closure;
}

async function writeCollectorFixtureSeal(root, relativeSealPath, payloadPath, payload) {
  await mkdir(path.dirname(path.join(root, payloadPath)), { recursive: true });
  await writeFile(path.join(root, payloadPath), payload);
  const seal = {
    files: [{
      path: payloadPath,
      sha256: sha256(payload),
      byte_length: payload.length,
    }],
  };
  const sealBytes = Buffer.from(`${JSON.stringify(seal, null, 2)}\n`);
  await mkdir(path.dirname(path.join(root, relativeSealPath)), { recursive: true });
  await writeFile(path.join(root, relativeSealPath), sealBytes);
  return {
    seal_path: relativeSealPath,
    seal_sha256: sha256(sealBytes),
    seal_byte_length: sealBytes.length,
    record_count: 1,
  };
}

async function structuredCollectorContext() {
  const root = await mkdtemp(path.join(os.tmpdir(), 'v47-collector-structured-'));
  const predecessorBytes = await readFile(path.join(PACKAGE_ROOT, V47_PREDECESSOR_SEAL_PATH));
  assert.equal(sha256(predecessorBytes), V47_PREDECESSOR_SEAL_IDENTITY.seal_sha256);
  assert.equal(predecessorBytes.length, V47_PREDECESSOR_SEAL_IDENTITY.seal_byte_length);
  const predecessor = JSON.parse(predecessorBytes);
  assert.equal(predecessor.files.length, V47_PREDECESSOR_SEAL_IDENTITY.record_count);
  for (const record of predecessor.files) {
    const bytes = await readFile(path.join(PACKAGE_ROOT, record.path));
    assert.equal(sha256(bytes), record.sha256);
    assert.equal(bytes.length, record.byte_length);
    await mkdir(path.dirname(path.join(root, record.path)), { recursive: true });
    await writeFile(path.join(root, record.path), bytes);
  }
  await mkdir(path.dirname(path.join(root, V47_PREDECESSOR_SEAL_PATH)), { recursive: true });
  await writeFile(path.join(root, V47_PREDECESSOR_SEAL_PATH), predecessorBytes);

  const sourceTree = await writeCollectorFixtureSeal(
    root,
    V47_SOURCE_TREE_SEAL_PATH,
    'fixtures/v47-future-source.txt',
    Buffer.from('v47 future source fixture\n'),
  );
  const artifact = await writeCollectorFixtureSeal(
    root,
    V47_ARTIFACT_SEAL_PATH,
    'fixtures/v47-future-artifact.txt',
    Buffer.from('v47 future artifact fixture\n'),
  );
  const canonicalRoot = await realpath(root);
  const mode = (await stat(canonicalRoot)).mode & 0o777;
  return {
    root,
    canonicalRoot,
    treeIdentity: sourceTree.seal_sha256,
    evidence: {
      predecessor_seal_verification: {
        seal_path: V47_PREDECESSOR_SEAL_PATH,
        ...V47_PREDECESSOR_SEAL_IDENTITY,
      },
      source_tree_seal_verification: sourceTree,
      artifact_seal_verification: artifact,
      caller_tmpdir_descriptor: {
        declared: root,
        canonical_path: canonicalRoot,
        actual_mode: `0${mode.toString(8).padStart(3, '0')}`,
      },
      residue_check: {
        canonical_root: canonicalRoot,
        matching_paths: [],
      },
    },
  };
}

function structuredCollectorFixture(context, category, kind, evidence) {
  const env = { LANG: 'C', LC_ALL: 'C', TZ: 'UTC' };
  if (category === 'caller_tmpdir_descriptor' || category === 'residue_check') {
    env.TMPDIR = context.root;
  }
  return collectorFixture({
    category,
    cwd: context.root,
    current_cwd: context.root,
    tree_identity: context.treeIdentity,
    env,
    stdout: Buffer.from(`${JSON.stringify({ kind, verified: true, evidence })}\n`),
  });
}

function expectedCollectorEnvironmentReceipt(env) {
  const bytes = Buffer.from(`${JSON.stringify(env)}\n`);
  return {
    keys: Object.keys(env),
    sha256: sha256(bytes),
    byte_length: bytes.length,
  };
}

function derivedCollectorChildEnvironment(request) {
  const executableDirectory = path.dirname(realpathSync(request.captured_executable));
  const derivedPath = [...new Set([executableDirectory, '/usr/bin', '/bin'])].join(path.delimiter);
  return { ...request.env, PATH: derivedPath };
}

function expectedNpxLauncherObservation(environment) {
  let lexicalPath = null;
  let lexicalStats = null;
  for (const directory of environment.PATH.split(path.delimiter)) {
    const candidate = path.join(directory, 'npx');
    try {
      lexicalStats = lstatSync(candidate, { bigint: true });
      lexicalPath = candidate;
      break;
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error;
    }
  }
  assert.notEqual(lexicalPath, null);
  assert.equal(lexicalStats.isFile() || lexicalStats.isSymbolicLink(), true);
  const realpathTarget = realpathSync(lexicalPath);
  const targetBytes = readFileSync(realpathTarget);
  return {
    lexical_path: lexicalPath,
    lexical_type: lexicalStats.isSymbolicLink() ? 'symbolic_link' : 'regular_file',
    lexical_mode: `0${Number(lexicalStats.mode & 0o777n).toString(8).padStart(3, '0')}`,
    lexical_device: String(lexicalStats.dev),
    lexical_inode: String(lexicalStats.ino),
    lexical_byte_length: Number(lexicalStats.size),
    readlink_target: lexicalStats.isSymbolicLink() ? readlinkSync(lexicalPath) : null,
    realpath_target: realpathTarget,
    target_sha256: sha256(targetBytes),
    target_byte_length: targetBytes.length,
  };
}

function fixtureExecutableAuthorityObservation(value) {
  const lexical = lstatSync(value, { bigint: true });
  const canonical = realpathSync(value);
  const target = lstatSync(canonical, { bigint: true });
  const bytes = readFileSync(canonical);
  return {
    lexical_path: value,
    lexical_type: lexical.isSymbolicLink() ? 'symbolic_link' : 'regular_file',
    readlink_target: lexical.isSymbolicLink() ? readlinkSync(value) : null,
    canonical_path: canonical,
    device: String(target.dev),
    inode: String(target.ino),
    mode: `0${Number(target.mode & 0o777n).toString(8).padStart(3, '0')}`,
    sha256: sha256(bytes),
    byte_length: bytes.length,
  };
}

function fixtureCancellationExecutableAuthority(executable) {
  assert.equal(realpathSync(executable), executable);
  const identity = lstatSync(executable, { bigint: true });
  const bytes = readFileSync(executable);
  return {
    observation_model: 'node_descriptor_two_snapshot_not_atomic_exec',
    canonical_path: executable,
    device: String(identity.dev),
    inode: String(identity.ino),
    mode: `0${Number(identity.mode & 0o777n).toString(8).padStart(3, '0')}`,
    size: String(identity.size),
    mtime_ns: String(identity.mtimeNs),
    ctime_ns: String(identity.ctimeNs),
    sha256: sha256(bytes),
    byte_length: bytes.length,
  };
}

function fixtureLauncherAuthorityObservation() {
  return {
    lexical_path: '/fixture/trusted/bin/npx',
    lexical_type: 'symbolic_link',
    lexical_mode: '0777',
    lexical_device: '11',
    lexical_inode: '17',
    lexical_byte_length: 23,
    readlink_target: '../lib/npx-cli.js',
    realpath_target: '/fixture/trusted/lib/npx-cli.js',
    target_sha256: `sha256:${'b'.repeat(64)}`,
    target_byte_length: 29,
  };
}

function observeTemporaryCollectorTree(request) {
  const canonicalRoot = realpathSync(request.cwd);
  const sealPath = path.join(canonicalRoot, V47_SOURCE_TREE_SEAL_PATH);
  const sealBytes = readFileSync(sealPath);
  const seal = JSON.parse(sealBytes);
  assert.equal(Array.isArray(seal.files), true);
  const records = seal.files.map((record) => {
    const absolute = path.join(canonicalRoot, record.path);
    const stats = lstatSync(absolute);
    assert.equal(stats.isFile(), true);
    assert.equal(stats.isSymbolicLink(), false);
    const bytes = readFileSync(absolute);
    assert.equal(sha256(bytes), record.sha256);
    assert.equal(bytes.length, record.byte_length);
    return cloneCollector(record);
  });
  assert.deepEqual(
    records.map(({ path: value }) => value),
    [...records.map(({ path: value }) => value)].sort(),
  );
  return {
    tree_identity: sha256(sealBytes),
    canonical_cwd: canonicalRoot,
    current_canonical_cwd: canonicalRoot,
    copied_root_distinct: false,
    copy_mtimes_refreshed: false,
    source_tree_seal: {
      path: V47_SOURCE_TREE_SEAL_PATH,
      sha256: sha256(sealBytes),
      byte_length: sealBytes.length,
      record_count: records.length,
      records,
    },
  };
}

async function temporaryCollectorTreeRaceFixture({ mutateBeforeCommand = false } = {}) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'v47-collector-tree-race-'));
  const contractPath = 'tests/contracts/writing-ai-requirements-v47-memory-evidence.test.mjs';
  const supportPath = 'fixtures/v47-tree-race-support.txt';
  const original = Buffer.from("export const observed = 'original';\n");
  const changed = Buffer.from("export const observed = 'changed!';\n");
  const support = Buffer.from('v47 tree race support\n');
  await mkdir(path.dirname(path.join(root, contractPath)), { recursive: true });
  await mkdir(path.dirname(path.join(root, supportPath)), { recursive: true });
  await writeFile(path.join(root, contractPath), original);
  await writeFile(path.join(root, supportPath), support);
  const records = [
    { path: supportPath, sha256: sha256(support), byte_length: support.length },
    { path: contractPath, sha256: sha256(original), byte_length: original.length },
  ];
  const sealBytes = Buffer.from(`${JSON.stringify({ files: records }, null, 2)}\n`);
  await mkdir(path.dirname(path.join(root, V47_SOURCE_TREE_SEAL_PATH)), { recursive: true });
  await writeFile(path.join(root, V47_SOURCE_TREE_SEAL_PATH), sealBytes);
  const fixture = collectorFixture({
    category: 'syntax_check_v47_memory_evidence_contract',
    cwd: root,
    current_cwd: root,
    tree_identity: sha256(sealBytes),
    stdout: Buffer.alloc(0),
  });
  let spawnCount = 0;
  let commandObservedChanged = false;
  fixture.injections.observeTree = () => observeTemporaryCollectorTree(fixture.request);
  fixture.injections.spawnSync = (...args) => {
    spawnCount += 1;
    if (spawnCount === 2 && mutateBeforeCommand) {
      writeFileSync(path.join(root, contractPath), changed);
    }
    const spawned = spawnSync(...args);
    if (spawnCount === 2) {
      commandObservedChanged = readFileSync(path.join(root, contractPath)).equals(changed);
    }
    return spawned;
  };
  return {
    root,
    fixture,
    contractPath,
    original,
    changed,
    sealBytes,
    commandObservedChanged: () => commandObservedChanged,
  };
}

async function assertStructuredCollectorEvidenceRejects(category, kind, mutations) {
  const collector = await loadCollectorModule();
  const context = await structuredCollectorContext();
  try {
    const expected = context.evidence[category];
    const control = structuredCollectorFixture(context, category, kind, cloneCollector(expected));
    assert.doesNotThrow(() => collector.runV47EvidenceCommandForContract(
      control.request,
      control.injections,
    ));
    const accepted = [];
    for (const [label, mutate] of [
      ['empty evidence', (value) => Object.keys(value).forEach((key) => delete value[key])],
      ...mutations,
    ]) {
      const candidate = cloneCollector(expected);
      mutate(candidate);
      const fixture = structuredCollectorFixture(context, category, kind, candidate);
      try {
        collector.runV47EvidenceCommandForContract(fixture.request, fixture.injections);
        accepted.push(label);
      } catch (error) {
        assert.deepEqual(error, new Error(V47_COLLECTOR_ERROR));
      }
    }
    assert.deepEqual(accepted, []);
  } finally {
    await rm(context.root, { recursive: true, force: true });
  }
}

function assertCollectorRejects(operation) {
  assert.throws(operation, new Error(V47_COLLECTOR_ERROR));
}

test('v47 collector CHRONOLOGY makes artifact-seal verification uniquely last', async () => {
  const collector = await loadCollectorModule();
  const names = collector.V47_EVIDENCE_CATEGORIES.map(({ category }) => category);
  assert.equal(names.length, 34);
  assert.equal(names.at(-1), 'artifact_seal_verification');
  assert.equal(names.filter((name) => name === 'artifact_seal_verification').length, 1);
});

test('v47 collector CHRONOLOGY owns the real-time first33 seal last pipeline', async () => {
  const collector = await loadCollectorModule();
  assert.equal(typeof collector.runV47EvidencePipelineForContract, 'function');
  assert.equal(typeof collector.verifyV47EvidencePipelineForContract, 'function');
  assert.equal(typeof collector.buildV47ArtifactSealForContract, 'function');
  const root = await mkdtemp(path.join(os.tmpdir(), 'v47-collector-chronology-'));
  try {
    const payloadPath = 'fixture/sealed-source.txt';
    const payload = Buffer.from('sealed source\n');
    await mkdir(path.dirname(path.join(root, payloadPath)), { recursive: true });
    await writeFile(path.join(root, payloadPath), payload);
    const sourceSeal = {
      files: [{ path: payloadPath, sha256: sha256(payload), byte_length: payload.length }],
    };
    const sourceSealBytes = Buffer.from(`${JSON.stringify(sourceSeal, null, 2)}\n`);
    await mkdir(path.dirname(path.join(root, V47_SOURCE_TREE_SEAL_PATH)), { recursive: true });
    await writeFile(
      path.join(root, V47_SOURCE_TREE_SEAL_PATH),
      sourceSealBytes,
    );
    const canonicalRoot = await realpath(root);
    const categoryRequests = collector.V47_EVIDENCE_CATEGORIES.map((category) => ({
      category: category.category,
      captured_executable: realpathSync(process.execPath),
      requested_runtime: category.requested_runtime ?? process.version.slice(1),
      cwd: canonicalRoot,
      current_cwd: canonicalRoot,
      tree_identity: sha256(sourceSealBytes),
      caller_tmpdir_authority: (
        category.category === 'caller_tmpdir_descriptor'
        || category.category === 'residue_check'
      ) ? callerTmpdirAuthorityFor(canonicalRoot) : null,
      env: {
        LANG: 'C',
        LC_ALL: 'C',
        TZ: 'UTC',
        ...(
          category.category === 'caller_tmpdir_descriptor'
          || category.category === 'residue_check'
            ? { TMPDIR: canonicalRoot }
            : {}
        ),
      },
    }));
    const pipelineRequest = {
      package_root: canonicalRoot,
      source_tree_seal_path: V47_SOURCE_TREE_SEAL_PATH,
      artifact_seal_path: V47_ARTIFACT_SEAL_PATH,
      request_manifest_path:
        'test-results/skills/receipts/writing-ai-requirements-v47-aggregate-request.json',
      refresher_path:
        'test-results/skills/refreshers/writing-ai-requirements-v47-aggregate-refresh.mjs',
      expected_current_runtime: process.version.slice(1),
      expected_output_path: 'test-results/skills/writing-ai-requirements-v47.json',
      category_requests: categoryRequests,
    };
    await mkdir(path.dirname(path.join(canonicalRoot, V47_PIPELINE_REQUEST_PATH)), {
      recursive: true,
    });
    await writeFile(
      path.join(canonicalRoot, V47_PIPELINE_REQUEST_PATH),
      `${JSON.stringify(pipelineRequest, null, 2)}\n`,
    );
    let previousEnd = 0;
    const pipeline = await collector.runV47EvidencePipelineForContract(
      pipelineRequest,
      {
        async collectCategory(category, context, categoryRequest) {
          while (Date.now() <= previousEnd || Date.now() <= (context.after_mtime_ms ?? 0)) {
            await new Promise((resolve) => setTimeout(resolve, 1));
          }
          const start = Date.now();
          while (Date.now() <= start + 2) await new Promise((resolve) => setTimeout(resolve, 1));
          const end = Date.now();
          previousEnd = end;
          if (category.category === 'artifact_seal_verification') {
            const stdout = Buffer.from(`${JSON.stringify({
              kind: 'artifact_seal',
              verified: true,
              evidence: {
                seal_path: context.artifact_seal.path,
                seal_sha256: context.artifact_seal.sha256,
                seal_byte_length: context.artifact_seal.byte_length,
                record_count: context.artifact_seal.record_count,
              },
            })}\n`);
            const spawnResults = [
              {
                stdout: Buffer.from(`v${categoryRequest.requested_runtime}\n`),
                stderr: Buffer.alloc(0),
                status: 0,
                signal: null,
              },
              { stdout, stderr: Buffer.alloc(0), status: 0, signal: null },
            ];
            const times = [start, end];
            return collector.runV47EvidenceCommandForContract(categoryRequest, {
              now: () => times.shift(),
              observeTree: () => ({
                tree_identity: sha256(sourceSealBytes),
                canonical_cwd: canonicalRoot,
                current_canonical_cwd: canonicalRoot,
                copied_root_distinct: false,
                copy_mtimes_refreshed: false,
                source_tree_seal: {
                  path: V47_SOURCE_TREE_SEAL_PATH,
                  sha256: sha256(sourceSealBytes),
                  byte_length: sourceSealBytes.length,
                  record_count: sourceSeal.files.length,
                  records: cloneCollector(sourceSeal.files),
                },
              }),
              spawnSync: () => spawnResults.shift(),
              observeExecutable: fixtureExecutableAuthorityObservation,
              observeLauncher: fixtureLauncherAuthorityObservation,
            });
          }
          const stdout = Buffer.alloc(0);
          const stderr = Buffer.alloc(0);
          return {
            raw_stdout_base64: stdout.toString('base64'),
            raw_stderr_base64: stderr.toString('base64'),
            receipt: {
              category: category.category,
              started_at: new Date(start).toISOString(),
              ended_at: new Date(end).toISOString(),
              stdout: {
                sha256: sha256(stdout),
                byte_length: stdout.length,
                truncated: false,
              },
              stderr: {
                sha256: sha256(stderr),
                byte_length: stderr.length,
                truncated: false,
              },
            },
          };
        },
      },
    );
    assert.equal(pipeline.category_order.at(-1), 'artifact_seal_verification');
    assert.equal(pipeline.entries.length, 34);
    for (let index = 1; index < pipeline.entries.length; index += 1) {
      assert.ok(
        Date.parse(pipeline.entries[index].started_at)
          > Date.parse(pipeline.entries[index - 1].ended_at),
      );
    }
    assert.ok(
      pipeline.artifact_seal.mtime_ms
        > Date.parse(pipeline.entries.at(-2).ended_at),
    );
    assert.ok(
      Date.parse(pipeline.entries.at(-1).started_at)
        > pipeline.artifact_seal.mtime_ms,
    );
    const manifest = JSON.parse(await readFile(path.join(
      canonicalRoot,
      pipeline.request_manifest.path,
    )));
    assert.equal(manifest.artifact_seal_path, V47_ARTIFACT_SEAL_PATH);
    assert.equal(manifest.pipeline_request_path, V47_PIPELINE_REQUEST_PATH);
    assert.equal(Object.hasOwn(manifest, 'artifact_seal_sha256'), false);
    assert.deepEqual(
      manifest.entries,
      collector.V47_EVIDENCE_PATHS,
    );
    for (const entry of collector.V47_EVIDENCE_PATHS) {
      for (const key of ['stdout_path', 'stderr_path', 'receipt_path']) {
        const stats = await stat(path.join(canonicalRoot, entry[key]));
        assert.equal(stats.isFile(), true);
        assert.equal(stats.mode & 0o777, 0o600);
      }
    }
    const expectedClosure = [...new Set([
      pipeline.request_manifest.path,
      V47_PIPELINE_REQUEST_PATH,
      V47_SOURCE_TREE_SEAL_PATH,
      ...sourceSeal.files.map(({ path: value }) => value),
      ...collector.V47_EVIDENCE_PATHS.slice(0, -1).flatMap((entry) => [
        entry.stdout_path,
        entry.stderr_path,
        entry.receipt_path,
      ]),
    ])].sort();
    assert.deepEqual(
      pipeline.artifact_seal.records.map(({ path: value }) => value),
      expectedClosure,
    );
    for (const excluded of [
      V47_ARTIFACT_SEAL_PATH,
      'test-results/skills/writing-ai-requirements-v47.json',
      ...Object.values(collector.V47_EVIDENCE_PATHS.at(-1)).filter(
        (value) => value !== 'artifact_seal_verification',
      ),
    ]) {
      assert.equal(expectedClosure.includes(excluded), false);
    }
    assert.deepEqual(
      collector.verifyV47EvidencePipelineForContract(cloneCollector(pipeline)),
      pipeline,
    );
    const mutations = [
      (value) => {
        const last = value.category_order.pop();
        value.category_order.splice(-3, 0, last);
      },
      (value) => {
        value.entries.at(-1).started_at = value.entries.at(-2).ended_at;
      },
      (value) => value.artifact_seal.records.pop(),
    ];
    for (const mutate of mutations) {
      const hostile = cloneCollector(pipeline);
      mutate(hostile);
      assertCollectorRejects(() => collector.verifyV47EvidencePipelineForContract(hostile));
    }
    // v47 collector SPEC binds every category-34 file and every entry time to canonical receipts.
    {
        const artifactEntry = collector.V47_EVIDENCE_PATHS.at(-1);
        const diskCases = [
          ['missing_category34_receipt', artifactEntry.receipt_path, async (absolute) => {
            await rm(absolute);
          }],
          ['missing_category34_stdout', artifactEntry.stdout_path, async (absolute) => {
            await rm(absolute);
          }],
          ['missing_category34_stderr', artifactEntry.stderr_path, async (absolute) => {
            await rm(absolute);
          }],
          ['mutated_category34_stdout', artifactEntry.stdout_path, async (absolute) => {
            await writeFile(absolute, 'mutated stdout\n');
          }],
          ['mutated_category34_stderr', artifactEntry.stderr_path, async (absolute) => {
            await writeFile(absolute, 'mutated stderr\n');
          }],
        ];
        const accepted = [];
        for (const [label, relative, attack] of diskCases) {
          const absolute = path.join(canonicalRoot, relative);
          const original = await readFile(absolute);
          await attack(absolute);
          try {
            collector.verifyV47EvidencePipelineForContract(cloneCollector(pipeline));
            accepted.push(label);
          } catch (error) {
            assert.deepEqual(error, new Error(V47_COLLECTOR_ERROR));
          }
          await writeFile(absolute, original);
          await chmod(absolute, 0o600);
        }
        const candidateCases = [
          ['candidate_interior_end_differs_from_receipt', (value) => {
            const entry = value.entries[10];
            entry.ended_at = new Date(Date.parse(entry.ended_at) - 1).toISOString();
          }],
          ['candidate_category34_times_differ_from_receipt', (value) => {
            const entry = value.entries.at(-1);
            entry.started_at = new Date(Date.parse(entry.started_at) + 1).toISOString();
            entry.ended_at = new Date(Date.parse(entry.ended_at) + 1).toISOString();
          }],
        ];
        for (const [label, mutate] of candidateCases) {
          const hostile = cloneCollector(pipeline);
          mutate(hostile);
          try {
            collector.verifyV47EvidencePipelineForContract(hostile);
            accepted.push(label);
          } catch (error) {
            assert.deepEqual(error, new Error(V47_COLLECTOR_ERROR));
          }
        }
        const receiptAbsolute = path.join(canonicalRoot, artifactEntry.receipt_path);
        const receiptOriginal = await readFile(receiptAbsolute);
        const receiptCases = [
          ['mutated_category34_receipt_category', (value) => {
            value.category = 'residue_check';
          }],
          ['mutated_category34_receipt_time', (value) => {
            value.started_at = new Date(Date.parse(value.started_at) + 1).toISOString();
          }],
          ['mutated_category34_receipt_content', (value) => {
            value.stdout.sha256 = `sha256:${'0'.repeat(64)}`;
          }],
        ];
        for (const [label, mutate] of receiptCases) {
          const receipt = JSON.parse(receiptOriginal);
          mutate(receipt);
          await writeFile(receiptAbsolute, `${JSON.stringify(receipt, null, 2)}\n`);
          try {
            collector.verifyV47EvidencePipelineForContract(cloneCollector(pipeline));
            accepted.push(label);
          } catch (error) {
            assert.deepEqual(error, new Error(V47_COLLECTOR_ERROR));
          }
          await writeFile(receiptAbsolute, receiptOriginal);
          await chmod(receiptAbsolute, 0o600);
        }
      assert.deepEqual(accepted, []);
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('v47 collector CHRONOLOGY exposes a closed guarded default pipeline dispatch', async () => {
  const collector = await loadCollectorModule();
  assert.equal(typeof collector.runV47EvidencePipelineCliForContract, 'function');
  const source = await readFile(path.join(
    PACKAGE_ROOT,
    'test-results/skills/collectors/writing-ai-requirements-v47-evidence-collector.mjs',
  ), 'utf8');
  assert.match(source, /--pipeline-request/);
  assert.match(source, /runV47EvidenceCommandForContract/);
  const cliStart = source.indexOf(
    'export async function runV47EvidencePipelineCliForContract',
  );
  const cliEnd = source.indexOf('\nfunction probeRecord', cliStart);
  assert.notEqual(cliStart, -1);
  assert.notEqual(cliEnd, -1);
  assert.doesNotMatch(source.slice(cliStart, cliEnd), /collectCategory\s*:/);
});

test('v47 collector ORIGIN rejects coherent evidence replacement before artifact sealing', async () => {
  const collector = await loadCollectorModule();
  const root = await mkdtemp(path.join(os.tmpdir(), 'v47-collector-origin-'));
  try {
    const payloadPath = 'fixture/sealed-source.txt';
    const payload = Buffer.from('sealed source\n');
    await mkdir(path.dirname(path.join(root, payloadPath)), { recursive: true });
    await writeFile(path.join(root, payloadPath), payload);
    const sourceSeal = {
      files: [{ path: payloadPath, sha256: sha256(payload), byte_length: payload.length }],
    };
    const sourceSealBytes = Buffer.from(`${JSON.stringify(sourceSeal, null, 2)}\n`);
    await mkdir(path.dirname(path.join(root, V47_SOURCE_TREE_SEAL_PATH)), { recursive: true });
    await writeFile(path.join(root, V47_SOURCE_TREE_SEAL_PATH), sourceSealBytes);
    const canonicalRoot = await realpath(root);
    const treeIdentity = sha256(sourceSealBytes);
    const categoryRequests = collector.V47_EVIDENCE_CATEGORIES.map((category) => ({
      category: category.category,
      captured_executable: realpathSync(process.execPath),
      requested_runtime: category.requested_runtime ?? process.version.slice(1),
      cwd: canonicalRoot,
      current_cwd: canonicalRoot,
      tree_identity: treeIdentity,
      caller_tmpdir_authority: (
        category.category === 'caller_tmpdir_descriptor'
        || category.category === 'residue_check'
      ) ? callerTmpdirAuthorityFor(canonicalRoot) : null,
      env: {
        LANG: 'C',
        LC_ALL: 'C',
        TZ: 'UTC',
        ...(
          category.category === 'caller_tmpdir_descriptor'
          || category.category === 'residue_check'
            ? { TMPDIR: canonicalRoot }
            : {}
        ),
      },
    }));
    const request = {
      package_root: canonicalRoot,
      source_tree_seal_path: V47_SOURCE_TREE_SEAL_PATH,
      artifact_seal_path: V47_ARTIFACT_SEAL_PATH,
      request_manifest_path:
        'test-results/skills/receipts/writing-ai-requirements-v47-aggregate-request.json',
      refresher_path:
        'test-results/skills/refreshers/writing-ai-requirements-v47-aggregate-refresh.mjs',
      expected_current_runtime: process.version.slice(1),
      expected_output_path: 'test-results/skills/writing-ai-requirements-v47.json',
      category_requests: categoryRequests,
    };
    await mkdir(path.dirname(path.join(canonicalRoot, V47_PIPELINE_REQUEST_PATH)), {
      recursive: true,
    });
    await writeFile(
      path.join(canonicalRoot, V47_PIPELINE_REQUEST_PATH),
      `${JSON.stringify(request, null, 2)}\n`,
    );
    const treeObservation = () => ({
      tree_identity: treeIdentity,
      canonical_cwd: canonicalRoot,
      current_canonical_cwd: canonicalRoot,
      copied_root_distinct: false,
      copy_mtimes_refreshed: false,
      source_tree_seal: {
        path: V47_SOURCE_TREE_SEAL_PATH,
        sha256: treeIdentity,
        byte_length: sourceSealBytes.length,
        record_count: sourceSeal.files.length,
        records: cloneCollector(sourceSeal.files),
      },
    });
    function validResult(categoryRequest, stdout, start, end) {
      const times = [start, end];
      const spawnResults = [
        {
          stdout: Buffer.from(`v${categoryRequest.requested_runtime}\n`),
          stderr: Buffer.alloc(0),
          status: 0,
          signal: null,
        },
        { stdout, stderr: Buffer.alloc(0), status: 0, signal: null },
      ];
      return collector.runV47EvidenceCommandForContract(categoryRequest, {
        now: () => times.shift(),
        observeTree: treeObservation,
        spawnSync: () => spawnResults.shift(),
        observeExecutable: fixtureExecutableAuthorityObservation,
        observeLauncher: fixtureLauncherAuthorityObservation,
      });
    }
    const ownedPaths = [
      request.request_manifest_path,
      request.artifact_seal_path,
      ...collector.V47_EVIDENCE_PATHS.flatMap((entry) => [
        entry.stdout_path,
        entry.stderr_path,
        entry.receipt_path,
      ]),
    ];
    async function runAttack(mode) {
      let previousEnd = 0;
      let replacement;
      let replaced = false;
      let collectionIndex = 0;
      let accepted = false;
      const foreignPaths = new Set();
      try {
        await collector.runV47EvidencePipelineForContract(request, {
          async collectCategory(category, context, categoryRequest) {
            if (collectionIndex === 1) {
              const firstPaths = collector.V47_EVIDENCE_PATHS[0];
              const replacements = [
                [
                  firstPaths.stdout_path,
                  Buffer.from(replacement.raw_stdout_base64, 'base64'),
                ],
                [
                  firstPaths.receipt_path,
                  Buffer.from(`${JSON.stringify(replacement.receipt, null, 2)}\n`),
                ],
              ];
              for (const [relative, bytes] of replacements) {
                const absolute = path.join(canonicalRoot, relative);
                if (mode === 'in_place') {
                  await writeFile(absolute, bytes);
                } else {
                  const staged = `${absolute}.foreign-replacement`;
                  await writeFile(staged, bytes);
                  renameSync(staged, absolute);
                  foreignPaths.add(relative);
                }
              }
              replaced = true;
            }
            while (Date.now() <= previousEnd || Date.now() <= (context.after_mtime_ms ?? 0)) {
              await new Promise((resolve) => setTimeout(resolve, 1));
            }
            const start = Date.now();
            while (Date.now() <= start + 2) await new Promise((resolve) => setTimeout(resolve, 1));
            const end = Date.now();
            previousEnd = end;
            const index = collectionIndex;
            collectionIndex += 1;
            if (index === 0) {
              replacement = validResult(
                categoryRequest,
                collectorPassingTap(2),
                start,
                end,
              );
              return validResult(
                categoryRequest,
                collectorPassingTap(1),
                start,
                end,
              );
            }
            if (category.category === 'artifact_seal_verification') {
              return validResult(
                categoryRequest,
                Buffer.from(`${JSON.stringify({
                  kind: 'artifact_seal',
                  verified: true,
                  evidence: {
                    seal_path: context.artifact_seal.path,
                    seal_sha256: context.artifact_seal.sha256,
                    seal_byte_length: context.artifact_seal.byte_length,
                    record_count: context.artifact_seal.record_count,
                  },
                })}\n`),
                start,
                end,
              );
            }
            const stdout = Buffer.alloc(0);
            const stderr = Buffer.alloc(0);
            return {
              raw_stdout_base64: '',
              raw_stderr_base64: '',
              receipt: {
                category: category.category,
                started_at: new Date(start).toISOString(),
                ended_at: new Date(end).toISOString(),
                stdout: { sha256: sha256(stdout), byte_length: 0, truncated: false },
                stderr: { sha256: sha256(stderr), byte_length: 0, truncated: false },
              },
            };
          },
        });
        accepted = true;
      } catch (error) {
        assert.deepEqual(error, new Error(V47_COLLECTOR_ERROR));
      }
      const ownedResidue = [];
      const preservedForeign = [];
      for (const relative of ownedPaths) {
        try {
          await stat(path.join(canonicalRoot, relative));
          if (foreignPaths.has(relative)) preservedForeign.push(relative);
          else ownedResidue.push(relative);
        } catch (error) {
          if (error?.code !== 'ENOENT') throw error;
        }
      }
      for (const relative of preservedForeign) {
        await rm(path.join(canonicalRoot, relative));
      }
      return { mode, replaced, accepted, ownedResidue, preservedForeign };
    }
    assert.deepEqual(
      [await runAttack('in_place'), await runAttack('new_inode')],
      [
        {
          mode: 'in_place',
          replaced: true,
          accepted: false,
          ownedResidue: [],
          preservedForeign: [],
        },
        {
          mode: 'new_inode',
          replaced: true,
          accepted: false,
          ownedResidue: [],
          preservedForeign: [
            collector.V47_EVIDENCE_PATHS[0].stdout_path,
            collector.V47_EVIDENCE_PATHS[0].receipt_path,
          ],
        },
      ],
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('v47 collector EXECUTABLE rejects fake current runtime and lexical target swap pre-payload', async () => {
  const collector = await loadCollectorModule();
  const root = await mkdtemp(path.join(os.tmpdir(), 'v47-collector-executable-'));
  try {
    const canonicalRoot = await realpath(root);
    const treeIdentity = `sha256:${'a'.repeat(64)}`;
    const accepted = [];
    const executed = [];
    const cases = [
      {
        label: 'direct_fake_runtime',
        captured: path.join(canonicalRoot, 'direct-fake-node'),
        marker: path.join(canonicalRoot, 'direct-payload-ran'),
      },
      {
        label: 'symlink_target_swap',
        captured: path.join(canonicalRoot, 'swappable-node'),
        marker: path.join(canonicalRoot, 'swapped-payload-ran'),
        initial: path.join(canonicalRoot, 'fake-node-a'),
        replacement: path.join(canonicalRoot, 'fake-node-b'),
      },
    ];
    for (const fixture of cases) {
      const script = (marker) => Buffer.from(
        `#!/bin/sh\nif [ "$1" = "--version" ]; then printf 'v${process.version.slice(1)}\\n'; exit 0; fi\nprintf 'ran\\n' > '${marker}'\nexit 0\n`,
      );
      if (fixture.initial === undefined) {
        await writeFile(fixture.captured, script(fixture.marker));
        await chmod(fixture.captured, 0o700);
      } else {
        await writeFile(fixture.initial, script(path.join(canonicalRoot, 'initial-payload-ran')));
        await writeFile(fixture.replacement, script(fixture.marker));
        await chmod(fixture.initial, 0o700);
        await chmod(fixture.replacement, 0o700);
        await symlink(fixture.initial, fixture.captured);
      }
      const request = {
        category: 'requirements_label_generator',
        captured_executable: fixture.captured,
        requested_runtime: process.version.slice(1),
        cwd: PACKAGE_ROOT,
        current_cwd: PACKAGE_ROOT,
        tree_identity: treeIdentity,
        env: { LANG: 'C', LC_ALL: 'C', TZ: 'UTC' },
      };
      const times = [1_700_000_000_000, 1_700_000_000_017];
      let spawnCount = 0;
      try {
        collector.runV47EvidenceCommandForContract(request, {
          now: () => times.shift(),
          observeTree: () => ({
            tree_identity: treeIdentity,
            canonical_cwd: PACKAGE_ROOT,
            current_canonical_cwd: PACKAGE_ROOT,
            copied_root_distinct: false,
            copy_mtimes_refreshed: false,
            source_tree_seal: {
              path: V47_SOURCE_TREE_SEAL_PATH,
              sha256: treeIdentity,
              byte_length: 1,
              record_count: 1,
              records: [{
                path: 'fixtures/v47-executable-authority.txt',
                sha256: treeIdentity,
                byte_length: 1,
              }],
            },
          }),
          spawnSync: (...args) => {
            const result = spawnSync(...args);
            spawnCount += 1;
            if (fixture.replacement !== undefined && spawnCount === 1) {
              unlinkSync(fixture.captured);
              symlinkSync(fixture.replacement, fixture.captured);
            }
            return result;
          },
          observeExecutable: fixtureExecutableAuthorityObservation,
          observeLauncher: fixtureLauncherAuthorityObservation,
        });
        accepted.push(fixture.label);
      } catch (error) {
        assert.deepEqual(error, new Error(V47_COLLECTOR_ERROR));
      }
      try {
        await stat(fixture.marker);
        executed.push(fixture.label);
      } catch (error) {
        if (error?.code !== 'ENOENT') throw error;
      }
    }
    assert.deepEqual({ accepted, executed }, { accepted: [], executed: [] });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('v47 collector EXECUTABLE resolves matrix runtime through trusted current Node and npx-cli', async () => {
  const collector = await loadCollectorModule();
  const fixture = collectorFixture({
    category: 'runtime_node_20_0_0',
    captured_executable: realpathSync(process.execPath),
    requested_runtime: '20.0.0',
  });
  const calls = [];
  const results = [
    {
      stdout: Buffer.from(`${realpathSync(process.execPath)}\n`),
      stderr: Buffer.alloc(0),
      status: 0,
      signal: null,
    },
    {
      stdout: Buffer.from('v20.0.0\n'),
      stderr: Buffer.alloc(0),
      status: 0,
      signal: null,
    },
    fixture.spawnResult,
  ];
  const result = collector.runV47EvidenceCommandForContract(fixture.request, {
    ...fixture.injections,
    spawnSync: (...args) => {
      calls.push(args);
      return results.shift();
    },
  });
  assert.equal(calls.length, 3);
  assert.equal(calls[0][0], realpathSync(process.execPath));
  assert.match(calls[0][1][0], /npx-cli\.js$/);
  assert.deepEqual(calls[0][1].slice(1), [
    '--yes',
    '--package',
    'node@20.0.0',
    '--',
    'node',
    '-p',
    'process.execPath',
  ]);
  assert.deepEqual(calls[1].slice(0, 2), [realpathSync(process.execPath), ['--version']]);
  assert.deepEqual(calls[2].slice(0, 2), [realpathSync(process.execPath), [
    '--test',
    '--test-reporter=tap',
    'tests/contracts/writing-ai-requirements-v47-memory-evidence.test.mjs',
  ]]);
  assert.equal(result.receipt.executable_authority.mode, 'npx_resolved_runtime');
  assert.equal(result.receipt.executable_authority.resolved_path, realpathSync(process.execPath));
  assert.equal(result.receipt.launcher_authority.package, 'node@20.0.0');

  const wrongCurrent = collectorFixture({
    category: 'requirements_label_generator',
    requested_runtime: V47_DIFFERENT_RUNTIME,
    reported_runtime: V47_DIFFERENT_RUNTIME,
  });
  assertCollectorRejects(() => collector.runV47EvidenceCommandForContract(
    wrongCurrent.request,
    wrongCurrent.injections,
  ));
  assert.equal(wrongCurrent.calls.length, 0);
});

test('v47 collector EXECUTABLE rejects matrix target drift before and after payload', async () => {
  const collector = await loadCollectorModule();
  const root = await mkdtemp(path.join(os.tmpdir(), 'v47-runtime-target-drift-'));
  try {
    const cases = [
      { label: 'before payload', replaceAfterCall: 2, expectedPayloadCalls: 0 },
      { label: 'after payload', replaceAfterCall: 3, expectedPayloadCalls: 1 },
    ];
    const accepted = [];
    const payloadCalls = {};
    for (const fixtureCase of cases) {
      const caseRoot = path.join(root, fixtureCase.label.replaceAll(' ', '-'));
      await mkdir(caseRoot, { recursive: true });
      const target = path.join(caseRoot, 'node');
      const replacement = path.join(caseRoot, 'replacement-node');
      await writeFile(target, '#!/bin/sh\n# original runtime target\n');
      await writeFile(replacement, '#!/bin/sh\n# replacement runtime target\n');
      await chmod(target, 0o700);
      await chmod(replacement, 0o700);
      const fixture = collectorFixture({
        category: 'runtime_node_20_0_0',
        captured_executable: realpathSync(target),
        requested_runtime: '20.0.0',
      });
      const results = [
        {
          stdout: Buffer.from(`${realpathSync(target)}\n`),
          stderr: Buffer.alloc(0),
          status: 0,
          signal: null,
        },
        {
          stdout: Buffer.from('v20.0.0\n'),
          stderr: Buffer.alloc(0),
          status: 0,
          signal: null,
        },
        fixture.spawnResult,
      ];
      let callCount = 0;
      let payloadCount = 0;
      try {
        collector.runV47EvidenceCommandForContract(fixture.request, {
          ...fixture.injections,
          spawnSync: (...args) => {
            callCount += 1;
            if (callCount === 3) payloadCount += 1;
            const result = results.shift();
            if (callCount === fixtureCase.replaceAfterCall) renameSync(replacement, target);
            return result;
          },
        });
        accepted.push(fixtureCase.label);
      } catch (error) {
        assert.deepEqual(error, new Error(V47_COLLECTOR_ERROR));
      }
      payloadCalls[fixtureCase.label] = payloadCount;
    }
    assert.deepEqual(accepted, []);
    assert.deepEqual(payloadCalls, {
      'before payload': 0,
      'after payload': 1,
    });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('v47 collector TOCTOU never unlinks a foreign replacement or opens through a swapped ancestor', async () => {
  const source = await readFile(path.join(
    PACKAGE_ROOT,
    'test-results/skills/collectors/writing-ai-requirements-v47-evidence-collector.mjs',
  ), 'utf8');
  const quarantineNeedle = `  try {\n    renameSync(absolute, quarantine);`;
  const quarantinedNeedle = `    renameSync(absolute, quarantine);\n  } catch (error) {`;
  const pinNeedle = `    revalidateRootParent(authority);\n    linkSync(lexicalPath, pinnedPath);`;
  const pinnedOpenNeedle = `    descriptor = openSync(\n      pinnedPath,\n      fsConstants.O_RDONLY | fsConstants.O_NOFOLLOW,\n    );\n    const descriptorBefore = fstatSync(descriptor, { bigint: true });`;
  assert.equal(source.split(quarantineNeedle).length, 2);
  assert.equal(source.split(quarantinedNeedle).length, 2);
  assert.equal(source.split(pinNeedle).length, 2);
  assert.equal(source.split(pinnedOpenNeedle).length, 2);
  const transformed = source
    .replace(
      quarantineNeedle,
      `  globalThis.__v47BeforeOwnedUnlink?.(absolute, identity);\n  try {\n    renameSync(absolute, quarantine);`,
    )
    .replace(
      quarantinedNeedle,
      `    renameSync(absolute, quarantine);\n    globalThis.__v47AfterOwnedQuarantine?.(absolute, quarantine, identity);\n  } catch (error) {`,
    )
    .replace(
      pinNeedle,
      `    globalThis.__v47BeforeRootOpen?.({ canonicalRoot, relative, lexicalPath });\n    revalidateRootParent(authority);\n    linkSync(lexicalPath, pinnedPath);`,
    )
    .replace(
      pinnedOpenNeedle,
      `    descriptor = openSync(\n      pinnedPath,\n      fsConstants.O_RDONLY | fsConstants.O_NOFOLLOW,\n    );\n    globalThis.__v47AfterRootOpen?.({ descriptor, canonicalRoot, relative, lexicalPath });\n    const descriptorBefore = fstatSync(descriptor, { bigint: true });`,
    );
  const moduleRoot = await mkdtemp(path.join(os.tmpdir(), 'v47-collector-toctou-module-'));
  const modulePath = path.join(moduleRoot, 'collector-race-fixture.mjs');
  await writeFile(modulePath, transformed);
  const collector = await import(`${new URL(`file://${modulePath}`).href}?race=${Date.now()}`);

  async function fixtureRequest(root) {
    const payloadPath = 'fixture/sealed-source.txt';
    const payload = Buffer.from('sealed source\n');
    await mkdir(path.dirname(path.join(root, payloadPath)), { recursive: true });
    await writeFile(path.join(root, payloadPath), payload);
    const sourceSeal = {
      files: [{ path: payloadPath, sha256: sha256(payload), byte_length: payload.length }],
    };
    const sourceSealBytes = Buffer.from(`${JSON.stringify(sourceSeal, null, 2)}\n`);
    await mkdir(path.dirname(path.join(root, V47_SOURCE_TREE_SEAL_PATH)), { recursive: true });
    await writeFile(path.join(root, V47_SOURCE_TREE_SEAL_PATH), sourceSealBytes);
    const canonicalRoot = await realpath(root);
    const request = {
      package_root: canonicalRoot,
      source_tree_seal_path: V47_SOURCE_TREE_SEAL_PATH,
      artifact_seal_path: V47_ARTIFACT_SEAL_PATH,
      request_manifest_path:
        'test-results/skills/receipts/writing-ai-requirements-v47-aggregate-request.json',
      refresher_path:
        'test-results/skills/refreshers/writing-ai-requirements-v47-aggregate-refresh.mjs',
      expected_current_runtime: process.version.slice(1),
      expected_output_path: 'test-results/skills/writing-ai-requirements-v47.json',
      category_requests: collector.V47_EVIDENCE_CATEGORIES.map((category) => ({
        category: category.category,
        captured_executable: realpathSync(process.execPath),
        requested_runtime: category.requested_runtime ?? process.version.slice(1),
        cwd: canonicalRoot,
        current_cwd: canonicalRoot,
        tree_identity: sha256(sourceSealBytes),
        caller_tmpdir_authority: (
          category.category === 'caller_tmpdir_descriptor'
          || category.category === 'residue_check'
        ) ? callerTmpdirAuthorityFor(canonicalRoot) : null,
        env: {
          LANG: 'C',
          LC_ALL: 'C',
          TZ: 'UTC',
          ...(
            category.category === 'caller_tmpdir_descriptor'
            || category.category === 'residue_check'
              ? { TMPDIR: canonicalRoot }
              : {}
          ),
        },
      })),
    };
    await mkdir(path.dirname(path.join(canonicalRoot, V47_PIPELINE_REQUEST_PATH)), {
      recursive: true,
    });
    await writeFile(
      path.join(canonicalRoot, V47_PIPELINE_REQUEST_PATH),
      `${JSON.stringify(request, null, 2)}\n`,
    );
    return { canonicalRoot, payload, request, sourceSealBytes };
  }

  const unlinkRoot = await mkdtemp(path.join(os.tmpdir(), 'v47-collector-unlink-race-'));
  const conflictRoot = await mkdtemp(path.join(os.tmpdir(), 'v47-collector-unlink-conflict-'));
  const ancestorRoot = await mkdtemp(path.join(os.tmpdir(), 'v47-collector-open-race-'));
  const outsideRoot = await mkdtemp(path.join(os.tmpdir(), 'v47-collector-open-outside-'));
  let foreignPreserved = false;
  let foreignQuarantinePreserved = false;
  let outsideOpened = false;
  let recoveryPaths = [];
  try {
    const unlinkFixture = await fixtureRequest(unlinkRoot);
    const manifestAbsolute = path.join(
      unlinkFixture.canonicalRoot,
      unlinkFixture.request.request_manifest_path,
    );
    const foreign = path.join(unlinkFixture.canonicalRoot, 'fixture/foreign-output.json');
    await writeFile(foreign, 'foreign\n');
    const foreignIdentity = await stat(foreign, { bigint: true });
    let replaced = false;
    globalThis.__v47BeforeOwnedUnlink = (absolute) => {
      if (absolute !== manifestAbsolute || replaced) return;
      replaced = true;
      unlinkSync(absolute);
      linkSync(foreign, absolute);
    };
    await assert.rejects(
      collector.runV47EvidencePipelineForContract(unlinkFixture.request, {
        async collectCategory() {
          throw new Error('must not collect');
        },
        afterPipelineLink(relative) {
          if (relative === unlinkFixture.request.request_manifest_path) {
            throw new Error('force rollback after publish');
          }
        },
      }),
      (error) => {
        assert.equal(error.message, V47_COLLECTOR_ERROR);
        recoveryPaths = [...(error.recovery_paths ?? [])];
        return true;
      },
    );
    try {
      const preserved = await stat(manifestAbsolute, { bigint: true });
      foreignPreserved = (
        preserved.dev === foreignIdentity.dev
        && preserved.ino === foreignIdentity.ino
      );
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error;
    }
    assert.equal(recoveryPaths.length, 1);
    const recovery = await stat(recoveryPaths[0], { bigint: true });
    const restored = await stat(manifestAbsolute, { bigint: true });
    foreignQuarantinePreserved = (
      recovery.dev === foreignIdentity.dev
      && recovery.ino === foreignIdentity.ino
      && restored.dev === foreignIdentity.dev
      && restored.ino === foreignIdentity.ino
      && (await readFile(recoveryPaths[0], 'utf8')) === 'foreign\n'
      && (await readFile(manifestAbsolute, 'utf8')) === 'foreign\n'
    );
    unlinkSync(recoveryPaths[0]);

    const conflictFixture = await fixtureRequest(conflictRoot);
    const conflictManifest = path.join(
      conflictFixture.canonicalRoot,
      conflictFixture.request.request_manifest_path,
    );
    const conflictForeign = path.join(conflictFixture.canonicalRoot, 'fixture/foreign.json');
    const conflictReplacement = path.join(
      conflictFixture.canonicalRoot,
      'fixture/conflicting-replacement.json',
    );
    await writeFile(conflictForeign, 'foreign conflict recovery\n');
    await writeFile(conflictReplacement, 'occupied original path\n');
    const conflictForeignIdentity = await stat(conflictForeign, { bigint: true });
    const conflictReplacementIdentity = await stat(conflictReplacement, { bigint: true });
    let conflictReplaced = false;
    globalThis.__v47BeforeOwnedUnlink = (absolute) => {
      if (absolute !== conflictManifest || conflictReplaced) return;
      conflictReplaced = true;
      unlinkSync(absolute);
      linkSync(conflictForeign, absolute);
    };
    globalThis.__v47AfterOwnedQuarantine = (absolute) => {
      if (absolute === conflictManifest) linkSync(conflictReplacement, absolute);
    };
    let conflictRecoveryPaths = [];
    await assert.rejects(
      collector.runV47EvidencePipelineForContract(conflictFixture.request, {
        async collectCategory() {
          throw new Error('must not collect');
        },
        afterPipelineLink(relative) {
          if (relative === conflictFixture.request.request_manifest_path) {
            throw new Error('force rollback with occupied restore path');
          }
        },
      }),
      (error) => {
        assert.equal(error.message, V47_COLLECTOR_ERROR);
        conflictRecoveryPaths = [...(error.recovery_paths ?? [])];
        return true;
      },
    );
    assert.equal(conflictRecoveryPaths.length, 1);
    const conflictRecovery = await stat(conflictRecoveryPaths[0], { bigint: true });
    const occupiedOriginal = await stat(conflictManifest, { bigint: true });
    assert.deepEqual(
      {
        recovery_dev: conflictRecovery.dev,
        recovery_ino: conflictRecovery.ino,
        recovery_bytes: await readFile(conflictRecoveryPaths[0], 'utf8'),
        original_dev: occupiedOriginal.dev,
        original_ino: occupiedOriginal.ino,
        original_bytes: await readFile(conflictManifest, 'utf8'),
      },
      {
        recovery_dev: conflictForeignIdentity.dev,
        recovery_ino: conflictForeignIdentity.ino,
        recovery_bytes: 'foreign conflict recovery\n',
        original_dev: conflictReplacementIdentity.dev,
        original_ino: conflictReplacementIdentity.ino,
        original_bytes: 'occupied original path\n',
      },
    );
    unlinkSync(conflictRecoveryPaths[0]);

    const ancestorFixture = await fixtureRequest(ancestorRoot);
    const originalAncestor = path.join(ancestorFixture.canonicalRoot, 'test-results');
    const savedAncestor = path.join(ancestorFixture.canonicalRoot, 'test-results-owned');
    const outsideAncestor = path.join(outsideRoot, 'test-results');
    const outsideSeal = path.join(outsideAncestor, 'skills/seals', path.basename(
      V47_SOURCE_TREE_SEAL_PATH,
    ));
    await mkdir(path.dirname(outsideSeal), { recursive: true });
    await writeFile(outsideSeal, ancestorFixture.sourceSealBytes);
    const outsideIdentity = await stat(outsideSeal, { bigint: true });
    let swapped = false;
    globalThis.__v47BeforeRootOpen = ({ relative }) => {
      if (relative !== V47_SOURCE_TREE_SEAL_PATH || swapped) return;
      swapped = true;
      renameSync(originalAncestor, savedAncestor);
      symlinkSync(outsideAncestor, originalAncestor);
    };
    globalThis.__v47AfterRootOpen = ({ descriptor, relative }) => {
      if (relative !== V47_SOURCE_TREE_SEAL_PATH) return;
      const opened = fstatSync(descriptor, { bigint: true });
      outsideOpened = opened.dev === outsideIdentity.dev && opened.ino === outsideIdentity.ino;
    };
    await assert.rejects(
      collector.runV47EvidencePipelineForContract(ancestorFixture.request, {
        async collectCategory() {
          throw new Error('must not collect');
        },
      }),
      new Error(V47_COLLECTOR_ERROR),
    );
    assert.deepEqual(
      { foreignPreserved, foreignQuarantinePreserved, outsideOpened },
      { foreignPreserved: true, foreignQuarantinePreserved: true, outsideOpened: false },
    );
  } finally {
    delete globalThis.__v47BeforeOwnedUnlink;
    delete globalThis.__v47AfterOwnedQuarantine;
    delete globalThis.__v47BeforeRootOpen;
    delete globalThis.__v47AfterRootOpen;
    await rm(unlinkRoot, { recursive: true, force: true });
    await rm(conflictRoot, { recursive: true, force: true });
    await rm(ancestorRoot, { recursive: true, force: true });
    await rm(outsideRoot, { recursive: true, force: true });
    await rm(moduleRoot, { recursive: true, force: true });
  }
});

test('v47 collector CHRONOLOGY rolls back a linked output without deleting a foreign replacement', async () => {
  const collector = await loadCollectorModule();
  const manifestRelative =
    'test-results/skills/receipts/writing-ai-requirements-v47-aggregate-request.json';

  async function fixtureRequest(root) {
    const payloadPath = 'fixture/sealed-source.txt';
    const payload = Buffer.from('sealed source\n');
    await mkdir(path.dirname(path.join(root, payloadPath)), { recursive: true });
    await writeFile(path.join(root, payloadPath), payload);
    const sourceSeal = {
      files: [{ path: payloadPath, sha256: sha256(payload), byte_length: payload.length }],
    };
    const sourceSealBytes = Buffer.from(`${JSON.stringify(sourceSeal, null, 2)}\n`);
    await mkdir(path.dirname(path.join(root, V47_SOURCE_TREE_SEAL_PATH)), { recursive: true });
    await writeFile(path.join(root, V47_SOURCE_TREE_SEAL_PATH), sourceSealBytes);
    const canonicalRoot = await realpath(root);
    const request = {
      package_root: canonicalRoot,
      source_tree_seal_path: V47_SOURCE_TREE_SEAL_PATH,
      artifact_seal_path: V47_ARTIFACT_SEAL_PATH,
      request_manifest_path: manifestRelative,
      refresher_path:
        'test-results/skills/refreshers/writing-ai-requirements-v47-aggregate-refresh.mjs',
      expected_current_runtime: process.version.slice(1),
      expected_output_path: 'test-results/skills/writing-ai-requirements-v47.json',
      category_requests: collector.V47_EVIDENCE_CATEGORIES.map((category) => ({
        category: category.category,
        captured_executable: realpathSync(process.execPath),
        requested_runtime: category.requested_runtime ?? process.version.slice(1),
        cwd: canonicalRoot,
        current_cwd: canonicalRoot,
        tree_identity: sha256(sourceSealBytes),
        caller_tmpdir_authority: (
          category.category === 'caller_tmpdir_descriptor'
          || category.category === 'residue_check'
        ) ? callerTmpdirAuthorityFor(canonicalRoot) : null,
        env: {
          LANG: 'C',
          LC_ALL: 'C',
          TZ: 'UTC',
          ...(
            category.category === 'caller_tmpdir_descriptor'
            || category.category === 'residue_check'
              ? { TMPDIR: canonicalRoot }
              : {}
          ),
        },
      })),
    };
    await mkdir(path.dirname(path.join(canonicalRoot, V47_PIPELINE_REQUEST_PATH)), {
      recursive: true,
    });
    await writeFile(
      path.join(canonicalRoot, V47_PIPELINE_REQUEST_PATH),
      `${JSON.stringify(request, null, 2)}\n`,
    );
    return request;
  }

  for (const mode of ['throw_after_link', 'replace_with_foreign_inode']) {
    const root = await mkdtemp(path.join(os.tmpdir(), `v47-collector-link-${mode}-`));
    try {
      const request = await fixtureRequest(root);
      const manifestAbsolute = path.join(request.package_root, manifestRelative);
      const foreignAbsolute = path.join(request.package_root, 'fixture/foreign-output.json');
      const foreignBytes = Buffer.from('foreign inode\n');
      await writeFile(foreignAbsolute, foreignBytes);
      const foreignIdentity = await stat(foreignAbsolute, { bigint: true });
      let observed = false;
      await assert.rejects(
        collector.runV47EvidencePipelineForContract(request, {
          async collectCategory() {
            throw new Error('must not reach collection');
          },
          afterPipelineLink(relative, absolute) {
            if (relative !== manifestRelative) return;
            observed = true;
            if (mode === 'replace_with_foreign_inode') {
              unlinkSync(absolute);
              linkSync(foreignAbsolute, absolute);
              return;
            }
            throw new Error('injected post-link failure');
          },
        }),
        new Error(V47_COLLECTOR_ERROR),
      );
      assert.equal(observed, true);
      if (mode === 'throw_after_link') {
        await assert.rejects(stat(manifestAbsolute), { code: 'ENOENT' });
      } else {
        const preserved = await stat(manifestAbsolute, { bigint: true });
        assert.equal(preserved.dev, foreignIdentity.dev);
        assert.equal(preserved.ino, foreignIdentity.ino);
        assert.deepEqual(await readFile(manifestAbsolute), foreignBytes);
      }
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  }
});

test('v47 collector CHRONOLOGY documents the canonical guarded pipeline request', async () => {
  const collector = await loadCollectorModule();
  const pipelineRequestPath =
    'test-results/skills/receipts/writing-ai-requirements-v47-pipeline-request.json';
  assert.equal(collector.V47_PIPELINE_REQUEST_PATH, pipelineRequestPath);
  const [source, design, plan] = await Promise.all([
    readFile(path.join(
      PACKAGE_ROOT,
      'test-results/skills/collectors/writing-ai-requirements-v47-evidence-collector.mjs',
    ), 'utf8'),
    readFile(path.join(
      PACKAGE_ROOT,
      'docs/superpowers/specs/2026-08-03-writing-ai-requirements-v47-memory-module-graph-evidence-design.md',
    ), 'utf8'),
    readFile(path.join(
      PACKAGE_ROOT,
      'docs/superpowers/plans/2026-08-03-writing-ai-requirements-v47.md',
    ), 'utf8'),
  ]);
  for (const value of [source, design, plan]) {
    assert.match(value, new RegExp(pipelineRequestPath.replaceAll('.', '\\.')));
    assert.match(value, /--pipeline-request/);
  }
  assert.doesNotMatch(plan, /--write-evidence/);
  assert.match(
    source,
    /absolute !== path\.join\(verified\.root, V47_PIPELINE_REQUEST_PATH\)/,
  );
  assert.match(
    plan,
    /package_root[\s\S]*source_tree_seal_path[\s\S]*artifact_seal_path[\s\S]*request_manifest_path[\s\S]*refresher_path[\s\S]*expected_current_runtime[\s\S]*expected_output_path[\s\S]*category_requests/,
  );
});

test('v47 collector fixture exposes the exact immutable production category table', async () => {
  const collector = await loadCollectorModule();
  const table = collector.V47_EVIDENCE_CATEGORIES;
  const categoryNames = [
    'pre_aggregate_core_current',
    'pre_aggregate_core_copy',
    ...V47_RUNTIME_VERSIONS.map((version) => `runtime_node_${version.replaceAll('.', '_')}`),
    'cancellation_probe',
    'pre_aggregate_core_targeted',
    'pre_aggregate_core_full',
    'requirements_label_generator',
    'syntax_check_v47_quality_red',
    'syntax_check_v47_memory_module_graph',
    'syntax_check_v47_lane_controller',
    'syntax_check_v47_memory_authority',
    'syntax_check_v47_inherited_gates',
    'syntax_check_v47_memory_evidence_contract',
    'syntax_check_v47_aggregate_evidence_contract',
    'syntax_check_v47_evidence_collector',
    'syntax_check_v47_aggregate_refresher',
    'syntax_check_v47_aggregate_validator',
    'predecessor_seal_verification',
    'source_tree_seal_verification',
    'caller_tmpdir_descriptor',
    'residue_check',
    'artifact_seal_verification',
  ];

  assert.deepEqual(table.map(({ category }) => category), categoryNames);
  assert.deepEqual(table[0].argv, V47_CORE_ARGV);
  assert.deepEqual(table[1].argv, V47_CORE_ARGV);
  assert.deepEqual(
    table.slice(2, 15).map(({ requested_runtime }) => requested_runtime),
    V47_RUNTIME_VERSIONS,
  );
  assert.equal(table.every(({ argv }) => Array.isArray(argv)), true);
  assert.equal(table.every(({ argv }) => argv.every((part) => typeof part === 'string')), true);
  assertDeepFrozen(table);
  assert.deepEqual(
    collector.verifyV47EvidenceCategoryTableForContract(cloneCollector(table)),
    table,
  );
});

test('v47 multi-file descriptors serialize shared legacy copy and stable-read ownership', async () => {
  const collector = await loadCollectorModule();
  const pre = new Map(collector.V47_EVIDENCE_CATEGORIES.map((entry) => [
    entry.category,
    entry,
  ]));
  const post = new Map(collector.V47_POST_AGGREGATE_COMPLETE_DESCRIPTORS.map(
    (entry) => [entry.category, entry],
  ));
  const serialized = [
    pre.get('pre_aggregate_core_targeted'),
    pre.get('pre_aggregate_core_full'),
    post.get('post_aggregate_complete_targeted'),
    post.get('post_aggregate_complete_full'),
  ];
  for (const descriptor of serialized) {
    assert.deepEqual(descriptor.argv.slice(0, 3), [
      '--test',
      '--test-reporter=tap',
      '--test-concurrency=1',
    ]);
  }
  for (const descriptor of [
    pre.get('pre_aggregate_core_current'),
    pre.get('cancellation_probe'),
    pre.get('syntax_check_v47_evidence_collector'),
    post.get('post_aggregate_complete_current'),
  ]) {
    assert.equal(descriptor.argv.includes('--test-concurrency=1'), false);
  }
});

test('v47 collector fixture closes exact pre-aggregate and syntax source lists', async () => {
  const collector = await loadCollectorModule();
  const byCategory = new Map(
    collector.V47_EVIDENCE_CATEGORIES.map((entry) => [entry.category, entry]),
  );
  const aggregateContract =
    'tests/contracts/writing-ai-requirements-v47-aggregate-evidence.test.mjs';
  const pathlessCorrection =
    'test-results/skills/red-contracts/'
    + 'writing-ai-requirements-v47-pathless-cancellation-correction.test.mjs';
  const successorV45Correction =
    'test-results/skills/red-contracts/'
    + 'writing-ai-requirements-v47-v45-successor-copy-root-correction.test.mjs';
  const liveV45Contract =
    'tests/contracts/writing-ai-requirements-v45-controller-isolation.test.mjs';
  const nodeTestArgv = (sources, serialized = false) => [
    '--test',
    '--test-reporter=tap',
    ...(serialized ? ['--test-concurrency=1'] : []),
    ...sources,
  ];

  assert.deepEqual(
    byCategory.get('pre_aggregate_core_targeted').argv,
    nodeTestArgv(V47_LITERAL_TARGETED_SOURCES, true),
  );
  for (const category of ['pre_aggregate_core_targeted', 'pre_aggregate_core_full']) {
    const sources = byCategory.get(category).argv.slice(3);
    assert.equal(sources.filter((value) => value === pathlessCorrection).length, 1);
    assert.equal(
      sources.filter((value) => value === successorV45Correction).length,
      1,
    );
    assert.equal(sources.includes(liveV45Contract), false);
    assert.deepEqual(sources, [...new Set(sources)].sort());
  }
  for (const category of [
    'pre_aggregate_core_current',
    'pre_aggregate_core_copy',
    ...V47_RUNTIME_VERSIONS.map(
      (version) => `runtime_node_${version.replaceAll('.', '_')}`,
    ),
  ]) {
    assert.equal(byCategory.get(category).argv.includes(pathlessCorrection), false);
  }
  for (const category of [
    'pre_aggregate_core_current',
    'pre_aggregate_core_copy',
    'pre_aggregate_core_targeted',
    'pre_aggregate_core_full',
  ]) {
    const argv = byCategory.get(category).argv;
    assert.equal(argv.includes(V47_CORE_ARGV[2]), true);
    assert.equal(argv.includes(aggregateContract), false);
    assert.equal(argv.some((part) => /[*?]|--test-skip-pattern/.test(part)), false);
    assert.equal(argv.includes('scripts/run-tests.mjs'), false);
  }

  const syntaxSources = [
    'test-results/skills/red-contracts/writing-ai-requirements-v47-v46-quality-red.test.mjs',
    'tests/helpers/writing-ai-requirements-v47-memory-module-graph.mjs',
    'tests/helpers/writing-ai-requirements-v47-lane-controller.mjs',
    'tests/helpers/writing-ai-requirements-v47-memory-authority.mjs',
    'tests/helpers/writing-ai-requirements-v47-inherited-gates.mjs',
    'tests/contracts/writing-ai-requirements-v47-memory-evidence.test.mjs',
    aggregateContract,
    'test-results/skills/collectors/writing-ai-requirements-v47-evidence-collector.mjs',
    'test-results/skills/refreshers/writing-ai-requirements-v47-aggregate-refresh.mjs',
    'test-results/skills/validators/writing-ai-requirements-v47-aggregate-validator.mjs',
  ];
  assert.deepEqual(
    collector.V47_EVIDENCE_CATEGORIES
      .filter(({ category }) => category.startsWith('syntax_check_v47_'))
      .map(({ argv }) => argv),
    syntaxSources.map((source) => ['--check', source]),
  );
});

test('v47 collector fixture exports exact immutable post-aggregate command descriptors', async () => {
  const collector = await loadCollectorModule();
  const aggregateContract =
    'tests/contracts/writing-ai-requirements-v47-aggregate-evidence.test.mjs';
  const launcherLayoutCorrection =
    'test-results/skills/red-contracts/'
    + 'writing-ai-requirements-v47-aggregate-launcher-layout-correction.test.mjs';
  const memoryContract = V47_CORE_ARGV[2];
  const nodeTestArgv = (sources, serialized = false) => [
    '--test',
    '--test-reporter=tap',
    ...(serialized ? ['--test-concurrency=1'] : []),
    ...sources,
  ];
  const preByCategory = new Map(
    collector.V47_EVIDENCE_CATEGORIES.map((entry) => [entry.category, entry]),
  );
  const postSources = (category) => [...new Set([
    ...preByCategory.get(category).argv.slice(3),
    aggregateContract,
    launcherLayoutCorrection,
  ])].sort();
  const descriptor = (
    category,
    argv,
    {
      requestedRuntime = null,
      expectedStatus = 0,
      evidenceKind = 'tap',
    } = {},
  ) => ({
    category,
    argv,
    requested_runtime: requestedRuntime,
    tap: true,
    expected_status: expectedStatus,
    expected_signal: null,
    output_limit_bytes: 8 * 1024 * 1024,
    evidence_kind: evidenceKind,
  });
  const coreArgv = nodeTestArgv([memoryContract, aggregateContract]);
  const expectedComplete = [
    descriptor('post_aggregate_complete_current', coreArgv),
    descriptor('post_aggregate_complete_copy', coreArgv),
    descriptor(
      'post_aggregate_complete_targeted',
      nodeTestArgv(postSources('pre_aggregate_core_targeted'), true),
    ),
    descriptor(
      'post_aggregate_complete_full',
      nodeTestArgv(postSources('pre_aggregate_core_full'), true),
      { expectedStatus: 1, evidenceKind: 'full_enoent_tap' },
    ),
  ];
  const expectedRuntime = V47_RUNTIME_VERSIONS.map((version) => descriptor(
    `post_aggregate_runtime_node_${version.replaceAll('.', '_')}`,
    coreArgv,
    { requestedRuntime: version },
  ));

  assert.deepEqual(
    collector.V47_POST_AGGREGATE_COMPLETE_DESCRIPTORS,
    expectedComplete,
  );
  assert.deepEqual(
    collector.V47_POST_AGGREGATE_RUNTIME_DESCRIPTORS,
    expectedRuntime,
  );
  assertDeepFrozen(collector.V47_POST_AGGREGATE_COMPLETE_DESCRIPTORS);
  assertDeepFrozen(collector.V47_POST_AGGREGATE_RUNTIME_DESCRIPTORS);
  assert.equal(collector.V47_EVIDENCE_CATEGORIES.length, 34);

  const deletedAggregate = cloneCollector(expectedComplete);
  deletedAggregate[0].argv.pop();
  assert.throws(
    () => assert.deepEqual(deletedAggregate, expectedComplete),
    assert.AssertionError,
  );
  const extraSource = cloneCollector(expectedComplete);
  extraSource[2].argv.push('tests/contracts/extra.test.mjs');
  assert.throws(
    () => assert.deepEqual(extraSource, expectedComplete),
    assert.AssertionError,
  );
  const wrongRuntime = cloneCollector(expectedRuntime);
  wrongRuntime[0].requested_runtime = '20.0.1';
  assert.throws(
    () => assert.deepEqual(wrongRuntime, expectedRuntime),
    assert.AssertionError,
  );
});

test('v47 collector binds the aggregate launcher correction only into post targeted closures', async () => {
  const collector = await loadCollectorModule();
  const correction =
    'test-results/skills/red-contracts/'
    + 'writing-ai-requirements-v47-aggregate-launcher-layout-correction.test.mjs';
  assert.equal(
    collector.V47_EVIDENCE_CATEGORIES.every(({ argv }) => !argv.includes(correction)),
    true,
  );
  for (const descriptor of collector.V47_POST_AGGREGATE_COMPLETE_DESCRIPTORS) {
    assert.equal(
      descriptor.argv.includes(correction),
      descriptor.category.endsWith('_targeted') || descriptor.category.endsWith('_full'),
    );
  }
  assert.equal(
    collector.V47_POST_AGGREGATE_RUNTIME_DESCRIPTORS.every(
      ({ argv }) => !argv.includes(correction),
    ),
    true,
  );
});

test('v47 collector fixture binds the pathless cancellation correction only into exact targeted closures', async () => {
  const collector = await loadCollectorModule();
  const correction =
    'test-results/skills/red-contracts/'
    + 'writing-ai-requirements-v47-pathless-cancellation-correction.test.mjs';
  const probe =
    'test-results/skills/prototypes/'
    + 'writing-ai-requirements-v47-pathless-cancellation-probe.mjs';
  const categories = new Map(
    collector.V47_EVIDENCE_CATEGORIES.map((entry) => [entry.category, entry]),
  );
  assert.deepEqual(categories.get('cancellation_probe').argv, [
    probe,
    '--pipeline-request',
    V47_PIPELINE_REQUEST_PATH,
  ]);
  for (const category of ['pre_aggregate_core_targeted', 'pre_aggregate_core_full']) {
    assert.equal(categories.get(category).argv.filter((value) => value === correction).length, 1);
  }
  for (const category of [
    'pre_aggregate_core_current',
    'pre_aggregate_core_copy',
    ...V47_RUNTIME_VERSIONS.map(
      (version) => `runtime_node_${version.replaceAll('.', '_')}`,
    ),
  ]) {
    assert.equal(categories.get(category).argv.includes(correction), false);
  }
  for (const descriptor of collector.V47_POST_AGGREGATE_COMPLETE_DESCRIPTORS) {
    assert.equal(
      descriptor.argv.includes(correction),
      descriptor.category.endsWith('_targeted') || descriptor.category.endsWith('_full'),
    );
  }
  assert.equal(
    collector.V47_POST_AGGREGATE_RUNTIME_DESCRIPTORS.every(
      ({ argv }) => !argv.includes(correction),
    ),
    true,
  );

  const source = await readFile(path.join(PACKAGE_ROOT, probe), 'utf8');
  assert.match(source, /canonicalPipelineRequest\(packageRoot\)/);
  assert.match(source, /spawnSync\(environment\.executable, args/);
  assert.doesNotMatch(source, /\.\.\.process\.env|spawnSync\(['"]npx['"]/);
});

test('v47 collector fixture uses exact spawnSync argv and binary options', async () => {
  const collector = await loadCollectorModule();
  const fixture = collectorFixture();
  const result = collector.runV47EvidenceCommandForContract(
    fixture.request,
    fixture.injections,
  );
  const canonicalRoot = await realpath(PACKAGE_ROOT);

  assert.equal(fixture.calls.length, 2);
  assert.equal(fixture.calls[0][0], process.execPath);
  assert.deepEqual(fixture.calls[0][1], ['--version']);
  assert.equal(fixture.calls[1][0], process.execPath);
  assert.deepEqual(fixture.calls[1][1], V47_CORE_ARGV);
  assert.deepEqual(fixture.calls[0][2], {
    cwd: canonicalRoot,
    env: derivedCollectorChildEnvironment(fixture.request),
    encoding: null,
    maxBuffer: result.receipt.output_limit_bytes,
  });
  assert.deepEqual(fixture.calls[1][2], fixture.calls[0][2]);
  assert.equal(Object.hasOwn(fixture.calls[0][2], 'shell'), false);
  assert.deepEqual(result.receipt.tap, {
    tests: 1,
    suites: 0,
    pass: 1,
    fail: 0,
    cancelled: 0,
    skipped: 0,
    todo: 0,
    failures: [],
  });
  assert.equal(result.receipt.canonical_cwd, canonicalRoot);
  assert.equal(result.receipt.started_at, '2023-11-14T22:13:20.000Z');
  assert.equal(result.receipt.ended_at, '2023-11-14T22:13:20.017Z');
  assert.equal(result.receipt.duration_ms, 17);
  assert.equal(result.receipt.status, 0);
  assert.equal(result.receipt.signal, null);
  assert.equal(result.receipt.requested_runtime, process.version.slice(1));
  assert.equal(result.receipt.reported_runtime, process.version.slice(1));
  assert.equal(result.receipt.tree_identity, fixture.request.tree_identity);
  assert.equal(result.receipt.stdout.sha256, sha256(fixture.stdout));
  assert.equal(result.receipt.stdout.byte_length, fixture.stdout.length);
  assert.equal(result.receipt.stderr.sha256, sha256(fixture.stderr));
  assert.equal(result.receipt.stderr.byte_length, 0);
  assert.equal(result.receipt.stdout.truncated, false);
  assert.equal(result.receipt.stderr.truncated, false);
  assert.deepEqual(
    collector.verifyV47EvidenceResultForContract(result, fixture.request, fixture.injections),
    result,
  );
});

test('v47 collector fixture derives reported runtime from the captured executable', async () => {
  const collector = await loadCollectorModule();
  const observed = collectorFixture();
  assert.equal(Object.hasOwn(observed.request, 'reported_runtime'), false);
  const observedResult = collector.runV47EvidenceCommandForContract(
    observed.request,
    observed.injections,
  );
  assert.equal(observedResult.receipt.reported_runtime, process.version.slice(1));

  const mismatch = collectorFixture({ reported_runtime: V47_DIFFERENT_RUNTIME });
  assert.equal(Object.hasOwn(mismatch.request, 'reported_runtime'), false);
  assertCollectorRejects(() => collector.runV47EvidenceCommandForContract(
    mismatch.request,
    mismatch.injections,
  ));

  const ambiguous = collectorFixture();
  ambiguous.injections.spawnSync = (...args) => {
    ambiguous.calls.push(args);
    return ambiguous.calls.length === 1
      ? { stdout: Buffer.from(`${process.version}\nextra\n`), stderr: Buffer.alloc(0), status: 0, signal: null }
      : ambiguous.spawnResult;
  };
  assertCollectorRejects(() => collector.runV47EvidenceCommandForContract(
    ambiguous.request,
    ambiguous.injections,
  ));
});

test('v47 collector fixture rejects raw output at or above its bound', async () => {
  const collector = await loadCollectorModule();
  const limit = collector.V47_EVIDENCE_CATEGORIES[0].output_limit_bytes;
  for (const length of [limit, limit + 1]) {
    const fixture = collectorFixture({ stdout: Buffer.alloc(length, 0x61) });
    assertCollectorRejects(() => collector.runV47EvidenceCommandForContract(
      fixture.request,
      fixture.injections,
    ));
  }
  const below = collectorFixture();
  assert.equal(below.stdout.length < limit, true);
  assert.doesNotThrow(() => collector.runV47EvidenceCommandForContract(
    below.request,
    below.injections,
  ));
});

test('v47 collector fixture independently parses unambiguous TAP and exact ordered failures', async () => {
  const collector = await loadCollectorModule();
  const fixture = collectorFixture({
    category: 'pre_aggregate_core_full',
    stdout: collectorTap({ failures: V47_FULL_ENOENT_FAILURES }),
    status: 1,
  });
  const result = collector.runV47EvidenceCommandForContract(
    fixture.request,
    fixture.injections,
  );
  assert.deepEqual(result.receipt.tap, {
    tests: 6,
    suites: 0,
    pass: 1,
    fail: 5,
    cancelled: 0,
    skipped: 0,
    todo: 0,
    failures: V47_FULL_ENOENT_FAILURES,
  });

  const ambiguous = collectorFixture({
    stdout: Buffer.from(`${collectorTap()}# tests 1\n`),
  });
  assertCollectorRejects(() => collector.runV47EvidenceCommandForContract(
    ambiguous.request,
    ambiguous.injections,
  ));
});

test('v47 collector TAP parser counts nested node:test results outside the top-level plan', async () => {
  const collector = await loadCollectorModule();
  const nestedTap = Buffer.from([
    'TAP version 13',
    '# Subtest: fixture parent',
    '    # Subtest: fixture child',
    '    ok 1 - fixture child',
    '    1..1',
    'ok 1 - fixture parent',
    '1..1',
    '# tests 2',
    '# suites 0',
    '# pass 2',
    '# fail 0',
    '# cancelled 0',
    '# skipped 0',
    '# todo 0',
    '# duration_ms 17',
    '',
  ].join('\n'));
  const fixture = collectorFixture({ stdout: nestedTap });
  const result = collector.runV47EvidenceCommandForContract(
    fixture.request,
    fixture.injections,
  );
  assert.deepEqual(result.receipt.tap, {
    tests: 2,
    suites: 0,
    pass: 2,
    fail: 0,
    cancelled: 0,
    skipped: 0,
    todo: 0,
    failures: [],
  });
});

test('v47 collector TAP parser rejects ambiguous nested scope structures', async () => {
  const collector = await loadCollectorModule();
  const candidates = [
    ['duplicate number', collectorNestedScopeTap([
      '    # Subtest: fixture child one',
      '    ok 1 - fixture child one',
      '    # Subtest: fixture child duplicate',
      '    ok 1 - fixture child duplicate',
      '    1..2',
    ], 3)],
    ['numbering gap', collectorNestedScopeTap([
      '    # Subtest: fixture child one',
      '    ok 1 - fixture child one',
      '    # Subtest: fixture child three',
      '    ok 3 - fixture child three',
      '    1..2',
    ], 3)],
    ['missing nested plan', collectorNestedScopeTap([
      '    # Subtest: fixture child',
      '    ok 1 - fixture child',
    ], 2)],
    ['mismatched nested plan', collectorNestedScopeTap([
      '    # Subtest: fixture child',
      '    ok 1 - fixture child',
      '    1..2',
    ], 2)],
    ['duplicate nested plan', collectorNestedScopeTap([
      '    # Subtest: fixture child',
      '    ok 1 - fixture child',
      '    1..1',
      '    1..1',
    ], 2)],
    ['orphan depth jump', collectorNestedScopeTap([
      '        # Subtest: fixture orphan',
      '        ok 1 - fixture orphan',
      '        1..1',
    ], 2)],
    ['non-four-space structural indent', collectorNestedScopeTap([
      '  # Subtest: fixture invalid indent',
      '  ok 1 - fixture invalid indent',
      '  1..1',
    ], 1)],
  ];
  const accepted = [];
  for (const [label, stdout] of candidates) {
    const fixture = collectorFixture({ stdout });
    try {
      const result = collector.runV47EvidenceCommandForContract(
        fixture.request,
        fixture.injections,
      );
      assert.equal(result.receipt.stdout.sha256, sha256(stdout));
      assert.equal(result.receipt.stdout.byte_length, stdout.length);
      accepted.push(label);
    } catch (error) {
      assert.deepEqual(error, new Error(V47_COLLECTOR_ERROR));
    }
  }
  assert.deepEqual(accepted, []);
});

test('v47 collector TAP parser accepts fenced YAML diagnostics as opaque content', async () => {
  const collector = await loadCollectorModule();
  const stdout = collectorYamlDiagnosticTap({
    afterResult: [
      '  ---',
      '  duration_ms: 1',
      '  type: test',
      '  error: |-',
      '    not ok 99 - text',
      '    # Subtest: text',
      '    1..1',
      '    TAP version 13',
      '    # tests 9007199254740993',
      '    # duration_ms 9007199254740993',
      '  stack: |-',
      '    not ok 99 - stack text',
      '    # Subtest: stack text',
      '    1..1',
      '  ...',
    ],
  });
  const fixture = collectorFixture({ stdout });
  const result = collector.runV47EvidenceCommandForContract(
    fixture.request,
    fixture.injections,
  );
  assert.deepEqual(result.receipt.tap, {
    tests: 1,
    suites: 0,
    pass: 1,
    fail: 0,
    cancelled: 0,
    skipped: 0,
    todo: 0,
    failures: [],
  });
  assert.equal(result.receipt.stdout.sha256, sha256(stdout));
  assert.equal(result.receipt.stdout.byte_length, stdout.length);
});

test('v47 collector TAP parser rejects unsafe numeric and phase pollution', async () => {
  const collector = await loadCollectorModule();
  const unsafe = '9007199254740993';
  assert.equal(Number(unsafe), 9007199254740992);
  assert.notEqual(String(Number(unsafe)), unsafe);
  const accepted = [];
  for (const [label, candidate] of collectorTapPhasePollutionCases()) {
    const fixture = collectorFixture({ stdout: candidate.stdout });
    try {
      const result = collector.runV47EvidenceCommandForContract(
        fixture.request,
        fixture.injections,
      );
      assert.deepEqual(result.receipt.tap, candidate.tap);
      accepted.push(label);
    } catch (error) {
      assert.deepEqual(error, new Error(V47_COLLECTOR_ERROR));
    }
  }
  assert.deepEqual(accepted, []);
});

test('v47 collector TAP parser rejects invalid YAML diagnostic fences', async () => {
  const collector = await loadCollectorModule();
  const candidates = [
    ['unclosed fence', collectorYamlDiagnosticTap({
      afterResult: ['  ---', '  message: unclosed'],
    })],
    ['wrong fence indent', collectorYamlDiagnosticTap({
      afterResult: ['   ---', '   message: wrong indent', '   ...'],
    })],
    ['fence without preceding result', collectorYamlDiagnosticTap({
      beforeResult: ['  ---', '  message: orphan', '  ...'],
    })],
  ];
  const accepted = [];
  for (const [label, stdout] of candidates) {
    const fixture = collectorFixture({ stdout });
    try {
      const result = collector.runV47EvidenceCommandForContract(
        fixture.request,
        fixture.injections,
      );
      assert.equal(result.receipt.stdout.sha256, sha256(stdout));
      assert.equal(result.receipt.stdout.byte_length, stdout.length);
      accepted.push(label);
    } catch (error) {
      assert.deepEqual(error, new Error(V47_COLLECTOR_ERROR));
    }
  }
  assert.deepEqual(accepted, []);
});

test('v47 collector positive TAP categories fail closed on non-passing semantic summaries', async () => {
  const collector = await loadCollectorModule();
  const ordinary = [
    {
      label: 'coherent not-ok',
      results: [{ ok: false, name: 'coherent ordinary failure' }],
      counts: { pass: 0, fail: 1 },
      failures: ['coherent ordinary failure'],
    },
    {
      label: 'all cancelled',
      results: [{ ok: true, name: 'ordinary cancelled' }],
      counts: { pass: 0, fail: 0, cancelled: 1 },
      failures: [],
    },
    {
      label: 'all skipped',
      results: [{ ok: true, name: 'ordinary skipped' }],
      counts: { pass: 0, fail: 0, skipped: 1 },
      failures: [],
    },
    {
      label: 'all todo',
      results: [{ ok: true, name: 'ordinary todo' }],
      counts: { pass: 0, fail: 0, todo: 1 },
      failures: [],
    },
    {
      label: 'zero tests',
      results: [],
      counts: { pass: 0, fail: 0 },
      failures: [],
    },
  ];
  const fullResults = [
    ...V47_FULL_ENOENT_FAILURES.map((name) => ({ ok: false, name })),
    { ok: true, name: 'full cancelled' },
    { ok: true, name: 'full skipped' },
    { ok: true, name: 'full todo' },
  ];
  const candidates = [
    ...ordinary.map((candidate) => ({
      ...candidate,
      category: 'pre_aggregate_core_current',
      status: 0,
    })),
    {
      label: 'full dispositions',
      category: 'pre_aggregate_core_full',
      status: 1,
      results: fullResults,
      counts: { pass: 0, fail: 5, cancelled: 1, skipped: 1, todo: 1 },
      failures: [...V47_FULL_ENOENT_FAILURES],
    },
  ];
  const accepted = [];
  for (const candidate of candidates) {
    const counts = {
      cancelled: 0,
      skipped: 0,
      todo: 0,
      ...candidate.counts,
    };
    const stdout = collectorSemanticTap({ results: candidate.results, ...counts });
    const fixture = collectorFixture({
      category: candidate.category,
      stdout,
      status: candidate.status,
    });
    try {
      const result = collector.runV47EvidenceCommandForContract(
        fixture.request,
        fixture.injections,
      );
      assert.deepEqual(result.receipt.stdout, {
        sha256: sha256(stdout),
        byte_length: stdout.length,
        truncated: false,
      });
      assert.deepEqual(result.receipt.tap, {
        tests: candidate.results.length,
        suites: 0,
        ...counts,
        failures: candidate.failures,
      });
      accepted.push(candidate.label);
    } catch (error) {
      assert.deepEqual(error, new Error(V47_COLLECTOR_ERROR));
    }
  }
  assert.deepEqual(accepted, []);
});

test('v47 collector fixture rejects receipt and execution metadata mutations', async () => {
  const collector = await loadCollectorModule();
  const fixture = collectorFixture();
  const original = collector.runV47EvidenceCommandForContract(
    fixture.request,
    fixture.injections,
  );
  const mutations = [
    ['argv', (value) => value.receipt.argv.reverse()],
    ['executable', (value) => { value.receipt.captured_executable = '/wrong/node'; }],
    ['requested runtime', (value) => {
      value.receipt.requested_runtime = V47_DIFFERENT_RUNTIME;
    }],
    ['reported runtime', (value) => {
      value.receipt.reported_runtime = V47_DIFFERENT_RUNTIME;
    }],
    ['cwd', (value) => { value.receipt.canonical_cwd = '/wrong'; }],
    ['tree', (value) => { value.receipt.tree_identity = `sha256:${'b'.repeat(64)}`; }],
    ['start timestamp', (value) => { value.receipt.started_at = value.receipt.ended_at; }],
    ['end timestamp', (value) => { value.receipt.ended_at = value.receipt.started_at; }],
    ['duration', (value) => { value.receipt.duration_ms += 1; }],
    ['status', (value) => { value.receipt.status = 1; }],
    ['signal', (value) => { value.receipt.signal = 'SIGTERM'; }],
    ['stdout hash', (value) => { value.receipt.stdout.sha256 = `sha256:${'0'.repeat(64)}`; }],
    ['stdout length', (value) => { value.receipt.stdout.byte_length += 1; }],
    ['stderr hash', (value) => { value.receipt.stderr.sha256 = `sha256:${'0'.repeat(64)}`; }],
    ['count', (value) => { value.receipt.tap.pass = 0; }],
    ['failure list', (value) => value.receipt.tap.failures.push('fabricated')],
    ['bound', (value) => { value.receipt.output_limit_bytes += 1; }],
    ['missing', (value) => { delete value.receipt.status; }],
    ['extra', (value) => { value.receipt.extra = true; }],
  ];
  const accepted = [];
  for (const [label, mutate] of mutations) {
    const candidate = cloneCollector(original);
    mutate(candidate);
    try {
      collector.verifyV47EvidenceResultForContract(candidate, fixture.request, fixture.injections);
      accepted.push(label);
    } catch (error) {
      assert.deepEqual(error, new Error(V47_COLLECTOR_ERROR));
    }
  }
  assert.deepEqual(accepted, []);
});

test('v47 collector fixture rejects category table missing extra duplicate and reorder', async () => {
  const collector = await loadCollectorModule();
  const table = cloneCollector(collector.V47_EVIDENCE_CATEGORIES);
  const candidates = [
    table.slice(1),
    [...table, { ...table[0], category: 'extra' }],
    [table[0], ...table],
    [table[1], table[0], ...table.slice(2)],
  ];
  for (const candidate of candidates) {
    assertCollectorRejects(() => (
      collector.verifyV47EvidenceCategoryTableForContract(candidate)
    ));
  }
});

test('v47 collector fixture rejects hostile Proxy and accessor graphs without observation', async () => {
  const collector = await loadCollectorModule();
  const fixture = collectorFixture();
  const original = collector.runV47EvidenceCommandForContract(
    fixture.request,
    fixture.injections,
  );
  const calls = { getPrototypeOf: 0, ownKeys: 0, getOwnPropertyDescriptor: 0, get: 0 };
  const handler = Object.fromEntries(Object.keys(calls).map((trap) => [trap, (...args) => {
    calls[trap] += 1;
    return Reflect[trap](...args);
  }]));
  assertCollectorRejects(() => collector.verifyV47EvidenceResultForContract(
    new Proxy(cloneCollector(original), handler),
    fixture.request,
    fixture.injections,
  ));
  const nested = cloneCollector(original);
  nested.receipt = new Proxy(nested.receipt, handler);
  assertCollectorRejects(() => collector.verifyV47EvidenceResultForContract(
    nested,
    fixture.request,
    fixture.injections,
  ));
  let getterCalls = 0;
  const accessor = cloneCollector(original);
  Object.defineProperty(accessor.receipt, 'status', {
    enumerable: true,
    configurable: true,
    get() {
      getterCalls += 1;
      return 0;
    },
  });
  assertCollectorRejects(() => collector.verifyV47EvidenceResultForContract(
    accessor,
    fixture.request,
    fixture.injections,
  ));
  assert.deepEqual(calls, {
    getPrototypeOf: 0,
    ownKeys: 0,
    getOwnPropertyDescriptor: 0,
    get: 0,
  });
  assert.equal(getterCalls, 0);
});

test('v47 collector fixture returns detached deeply frozen data and writes no formal artifacts', async () => {
  const collector = await loadCollectorModule();
  const root = await mkdtemp(path.join(os.tmpdir(), 'v47-collector-fixture-'));
  try {
    const fixture = collectorFixture({ cwd: root });
    const before = Buffer.from(fixture.stdout);
    const result = collector.runV47EvidenceCommandForContract(
      fixture.request,
      fixture.injections,
    );
    fixture.stdout.fill(0x78);
    fixture.stderr.fill(0x79);
    fixture.request.env.LANG = 'hostile';
    assert.equal(result.raw_stdout_base64, before.toString('base64'));
    assertDeepFrozen(result);
    for (const relative of [
      'test-results/skills/transcripts',
      'test-results/skills/receipts',
      'test-results/skills/seals/writing-ai-requirements-v47-artifact-seal.json',
      'test-results/skills/writing-ai-requirements-v47.json',
    ]) {
      await assert.rejects(stat(path.join(root, relative)), { code: 'ENOENT' });
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('v47 collector SPEC binds the exact thirteen-runtime cancellation matrix', async () => {
  const collector = await loadCollectorModule();
  const category = collector.V47_EVIDENCE_CATEGORIES.find(
    ({ category: name }) => name === 'cancellation_probe',
  );
  assert.deepEqual(category.argv, [
    'test-results/skills/prototypes/writing-ai-requirements-v47-pathless-cancellation-probe.mjs',
    '--pipeline-request',
    V47_PIPELINE_REQUEST_PATH,
  ]);
  assert.equal(category.tap, false);
  assert.equal(category.expected_status, 0);

  const stdout = await readFile(path.join(
    PACKAGE_ROOT,
    'test-results/skills/writing-ai-requirements-v46-cancellation-prototype.json',
  ));
  const legacyRoot = await createLegacyCancellationFixtureRoot();
  try {
    const fixture = collectorFixture({
      category: 'cancellation_probe',
      cwd: legacyRoot,
      current_cwd: legacyRoot,
      stdout,
      status: 0,
    });
    const result = collector.runV47EvidenceCommandForContract(
      fixture.request,
      fixture.injections,
    );
    assert.deepEqual(result.receipt.category_evidence.exact_versions, V47_RUNTIME_VERSIONS);
    assert.deepEqual(
      result.receipt.category_evidence.rows.map((row) => row.requested_runtime),
      V47_RUNTIME_VERSIONS,
    );
    for (const row of result.receipt.category_evidence.rows) {
      assert.equal(row.reported_runtime, row.requested_runtime);
      assert.equal(row.test_process_attested_runtime, row.requested_runtime);
      assert.deepEqual(row.counts, V47_CANCELLATION_COUNTS);
    }

    const pipeline = selfContainedCancellationPipelineClosure(legacyRoot);
    const runtimeRequests = pipeline.category_requests;
    const pipelineBound = JSON.parse(stdout);
    for (let index = 0; index < pipelineBound.rows.length; index += 1) {
      const runtime = V47_RUNTIME_VERSIONS[index];
      const legacy = `npx --yes --package node@${runtime} node`;
      const executable = runtimeRequests[index].captured_executable;
      for (const key of ['version_command', 'tap_command', 'semantic_command']) {
        assert.equal(pipelineBound.rows[index][key].startsWith(legacy), true);
        pipelineBound.rows[index][key] = pipelineBound.rows[index][key].replace(
          legacy,
          executable,
        );
      }
    }
    const pipelineFixture = collectorFixture({
      category: 'cancellation_probe',
      cwd: legacyRoot,
      current_cwd: legacyRoot,
      stdout: Buffer.from(`${JSON.stringify(pipelineBound, null, 2)}\n`),
      status: 0,
    });
    assertCollectorRejects(() => collector.runV47EvidenceCommandForContract(
      pipelineFixture.request,
      pipelineFixture.injections,
    ));

    const formalRoot = await mkdtemp(path.join(os.tmpdir(), 'v47-collector-cancellation-'));
    try {
      const ownedExecutable = path.join(realpathSync(formalRoot), 'runtime-node');
      await cp(realpathSync(process.execPath), ownedExecutable);
      await chmod(ownedExecutable, 0o755);
      for (const relative of [
        'test-results/skills/prototypes/writing-ai-requirements-v46-cancellation.test.mjs',
        'tests/helpers/writing-ai-requirements-v46-semantic-reporter.mjs',
      ]) {
        await mkdir(path.dirname(path.join(formalRoot, relative)), { recursive: true });
        await writeFile(
          path.join(formalRoot, relative),
          await readFile(path.join(PACKAGE_ROOT, relative)),
        );
      }
      const formalPipeline = cloneCollector(pipeline);
      formalPipeline.package_root = realpathSync(formalRoot);
      for (const row of formalPipeline.category_requests) {
        if (row.category.startsWith('runtime_node_')) {
          row.captured_executable = ownedExecutable;
        }
      }
      await mkdir(path.dirname(path.join(formalRoot, V47_PIPELINE_REQUEST_PATH)), {
        recursive: true,
      });
      await writeFile(
        path.join(formalRoot, V47_PIPELINE_REQUEST_PATH),
        `${JSON.stringify(formalPipeline, null, 2)}\n`,
      );
      const formalBound = cloneCollector(pipelineBound);
      for (let index = 0; index < formalBound.rows.length; index += 1) {
        const archivedExecutable = runtimeRequests[index].captured_executable;
        for (const key of ['version_command', 'tap_command', 'semantic_command']) {
          formalBound.rows[index][key] = formalBound.rows[index][key].replace(
            archivedExecutable,
            ownedExecutable,
          );
        }
        formalBound.rows[index] = Object.fromEntries(
          Object.entries(formalBound.rows[index]).flatMap(([key, value]) => (
            key === 'version_command'
              ? [
                  ['executable_authority', fixtureCancellationExecutableAuthority(ownedExecutable)],
                  [key, value],
                ]
              : [[key, value]]
          )),
        );
      }
      const formalFixture = collectorFixture({
        category: 'cancellation_probe',
        cwd: realpathSync(formalRoot),
        current_cwd: realpathSync(formalRoot),
        stdout: Buffer.from(`${JSON.stringify(formalBound, null, 2)}\n`),
        status: 0,
      });
      assert.deepEqual(
        collector.runV47EvidenceCommandForContract(
          formalFixture.request,
          formalFixture.injections,
        ).receipt.category_evidence.rows,
        result.receipt.category_evidence.rows,
      );
      const legacyFormal = cloneCollector(formalBound);
      for (let index = 0; index < legacyFormal.rows.length; index += 1) {
        const runtime = V47_RUNTIME_VERSIONS[index];
        const legacy = `npx --yes --package node@${runtime} node`;
        for (const key of ['version_command', 'tap_command', 'semantic_command']) {
          legacyFormal.rows[index][key] = legacyFormal.rows[index][key].replace(
            ownedExecutable,
            legacy,
          );
        }
      }
      const legacyFormalFixture = collectorFixture({
        category: 'cancellation_probe',
        cwd: realpathSync(formalRoot),
        current_cwd: realpathSync(formalRoot),
        stdout: Buffer.from(`${JSON.stringify(legacyFormal, null, 2)}\n`),
        status: 0,
      });
      assertCollectorRejects(() => collector.runV47EvidenceCommandForContract(
        legacyFormalFixture.request,
        legacyFormalFixture.injections,
      ));
      const originalBytes = readFileSync(ownedExecutable);
      const preservedExecutable = `${ownedExecutable}.original`;
      const foreignBytes = Buffer.from('#!/bin/sh\nexit 57\n');
      renameSync(ownedExecutable, preservedExecutable);
      writeFileSync(ownedExecutable, foreignBytes, { mode: 0o755 });
      chmodSync(ownedExecutable, 0o755);
      assertCollectorRejects(() => collector.runV47EvidenceCommandForContract(
        formalFixture.request,
        formalFixture.injections,
      ));
      assert.deepEqual(readFileSync(ownedExecutable), foreignBytes);
      assert.deepEqual(readFileSync(preservedExecutable), originalBytes);
    } finally {
      await rm(formalRoot, { recursive: true, force: true });
    }

    for (const mutate of [
      (value) => value.rows.reverse(),
      (value) => { value.rows[0].reported_version = '20.10.0'; },
      (value) => { value.rows[0].semantic_summary.cancelled = 1; },
    ]) {
      const candidate = JSON.parse(stdout);
      mutate(candidate);
      const hostile = collectorFixture({
        category: 'cancellation_probe',
        cwd: legacyRoot,
        current_cwd: legacyRoot,
        stdout: Buffer.from(`${JSON.stringify(candidate, null, 2)}\n`),
        status: 0,
      });
      assertCollectorRejects(() => collector.runV47EvidenceCommandForContract(
        hostile.request,
        hostile.injections,
      ));
    }
  } finally {
    await rm(legacyRoot, { recursive: true, force: true });
  }
});

test('v47 collector cancellation authority rejects every structural and semantic mutation', async () => {
  const collector = await loadCollectorModule();
  const stdout = await readFile(path.join(
    PACKAGE_ROOT,
    'test-results/skills/writing-ai-requirements-v46-cancellation-prototype.json',
  ));
  const legacyRoot = await createLegacyCancellationFixtureRoot();
  try {
    const reorder = (value) => {
      const entries = Object.entries(value);
      [entries[0], entries[1]] = [entries[1], entries[0]];
      return Object.fromEntries(entries);
    };
    const mutations = [
      ['unexpected root key', (value) => { value.unexpected = true; }],
      ['missing root key', (value) => { delete value.reporter; }],
      ['reordered root keys', (value) => reorder(value)],
      ['unexpected reporter key', (value) => { value.reporter.unexpected = true; }],
      ['missing reporter key', (value) => { delete value.reporter.sha256; }],
      ['reordered reporter keys', (value) => { value.reporter = reorder(value.reporter); }],
      ['reporter path', (value) => { value.reporter.path = value.fixture.path; }],
      ['reporter sha256', (value) => { value.reporter.sha256 = `sha256:${'0'.repeat(64)}`; }],
      ['reporter byte length', (value) => { value.reporter.byte_length += 1; }],
      ['reporter data URL sha256', (value) => {
        value.reporter.data_url_sha256 = `sha256:${'0'.repeat(64)}`;
      }],
      ['reporter data URL byte length', (value) => { value.reporter.data_url_byte_length += 1; }],
      ['unexpected fixture key', (value) => { value.fixture.unexpected = true; }],
      ['missing fixture key', (value) => { delete value.fixture.sha256; }],
      ['reordered fixture keys', (value) => { value.fixture = reorder(value.fixture); }],
      ['fixture path', (value) => { value.fixture.path = value.reporter.path; }],
      ['fixture sha256', (value) => { value.fixture.sha256 = `sha256:${'0'.repeat(64)}`; }],
      ['fixture byte length', (value) => { value.fixture.byte_length += 1; }],
      ['missing exact version', (value) => { value.exact_versions.pop(); }],
      ['reordered exact versions', (value) => { value.exact_versions.reverse(); }],
      ['unexpected row key', (value) => { value.rows[0].unexpected = true; }],
      ['missing row key', (value) => { delete value.rows[0].tap_command; }],
      ['reordered row keys', (value) => { value.rows[0] = reorder(value.rows[0]); }],
      ['requested version', (value) => { value.rows[0].requested_version = '20.10.0'; }],
      ['reported version', (value) => { value.rows[0].reported_version = '20.10.0'; }],
      ['attested version', (value) => { value.rows[0].test_process_attested_version = '20.10.0'; }],
      ['version command', (value) => { value.rows[0].version_command += ' --hostile'; }],
      ['TAP command', (value) => { value.rows[0].tap_command += ' --hostile'; }],
      ['semantic command', (value) => { value.rows[0].semantic_command += ' --hostile'; }],
      ['TAP status', (value) => { value.rows[0].tap_status = 0; }],
      ['semantic status', (value) => { value.rows[0].semantic_status = 0; }],
      ['cancelled body', (value) => { value.rows[0].cancelled_body_executed = true; }],
      ['reordered global failure types', (value) => {
        value.cancellation_failure_types.reverse();
      }],
      ['missing global failure type', (value) => { value.cancellation_failure_types.pop(); }],
      ['extra global failure type', (value) => {
        value.cancellation_failure_types.push('forgedCancellation');
      }],
      ['reordered row failure types', (value) => {
        value.rows.at(-1).cancellation_failure_types.reverse();
      }],
      ['missing row failure type', (value) => {
        value.rows.at(-1).cancellation_failure_types.pop();
      }],
      ['extra row failure type', (value) => {
        value.rows[0].cancellation_failure_types.push('forgedCancellation');
      }],
      ['coherent forged failure type', (value) => {
        value.cancellation_failure_types[1] = 'forgedCancellation';
        for (const row of value.rows) {
          row.cancellation_failure_types = row.cancellation_failure_types.map(
            (type) => type === 'testTimeoutFailure' ? 'forgedCancellation' : type,
          );
          row.semantic_records.forEach((record) => {
            if (record.failure_type === 'testTimeoutFailure') {
              record.failure_type = 'forgedCancellation';
            }
          });
        }
      }],
      ['extra semantic record', (value) => {
        value.rows[0].semantic_records.push(cloneCollector(value.rows[0].semantic_records[0]));
      }],
      ['missing semantic record', (value) => { value.rows[0].semantic_records.pop(); }],
      ['reordered semantic records', (value) => { value.rows[0].semantic_records.reverse(); }],
      ['unexpected semantic record key', (value) => {
        value.rows[0].semantic_records[0].unexpected = true;
      }],
      ['missing semantic record key', (value) => {
        delete value.rows[0].semantic_records[0].error_name;
      }],
      ['reordered semantic record keys', (value) => {
        value.rows[0].semantic_records[0] = reorder(value.rows[0].semantic_records[0]);
      }],
      ['semantic record schema', (value) => {
        value.rows[0].semantic_records[0].skip = 'false';
      }],
      ['semantic record outcome', (value) => {
        value.rows[0].semantic_records[1].type = 'test:pass';
      }],
      ['unexpected semantic summary key', (value) => {
        value.rows[0].semantic_summary.unexpected = 0;
      }],
      ['missing semantic summary key', (value) => {
        delete value.rows[0].semantic_summary.todo;
      }],
      ['reordered semantic summary keys', (value) => {
        value.rows[0].semantic_summary = reorder(value.rows[0].semantic_summary);
      }],
      ['unexpected runner summary key', (value) => {
        value.rows[0].runner_summary.unexpected = 0;
      }],
      ['missing runner summary key', (value) => {
        delete value.rows[0].runner_summary.duration_ms;
      }],
      ['reordered runner summary keys', (value) => {
        value.rows[0].runner_summary = reorder(value.rows[0].runner_summary);
      }],
      ['runner duration schema', (value) => {
        value.rows[0].runner_summary.duration_ms = '17';
      }],
      ['semantic summary contradiction', (value) => {
        value.rows[0].semantic_summary.cancelled = 1;
      }],
      ['runner summary contradiction', (value) => {
        value.rows[0].runner_summary.cancelled = 1;
      }],
      ['semantic records contradict both summaries', (value) => {
        value.rows[0].semantic_records[0] = {
          type: 'test:fail',
          name: 'passing runtime control',
          skip: false,
          todo: false,
          failure_type: 'cancelledByParent',
          error_code: 'ERR_TEST_FAILURE',
          error_name: 'Error',
        };
      }],
      ['all thirteen derived counts disagree', (value) => {
        for (const row of value.rows) {
          row.semantic_records[0] = {
            type: 'test:fail',
            name: 'passing runtime control',
            skip: false,
            todo: false,
            failure_type: 'cancelledByParent',
            error_code: 'ERR_TEST_FAILURE',
            error_name: 'Error',
          };
        }
      }],
    ];
    const baseline = collectorFixture({
      category: 'cancellation_probe',
      cwd: legacyRoot,
      current_cwd: legacyRoot,
      stdout,
      status: 0,
    });
    assert.doesNotThrow(() => collector.runV47EvidenceCommandForContract(
      baseline.request,
      baseline.injections,
    ));
    const incorrectlyAccepted = [];
    for (const [label, mutate] of mutations) {
      let candidate = JSON.parse(stdout);
      candidate = mutate(candidate) ?? candidate;
      const fixture = collectorFixture({
        category: 'cancellation_probe',
        cwd: legacyRoot,
        current_cwd: legacyRoot,
        stdout: Buffer.from(`${JSON.stringify(candidate, null, 2)}\n`),
        status: 0,
      });
      try {
        collector.runV47EvidenceCommandForContract(fixture.request, fixture.injections);
        incorrectlyAccepted.push(label);
      } catch (error) {
        assert.equal(error?.message, V47_COLLECTOR_ERROR);
        assert.equal(Object.hasOwn(error, 'cause'), false);
      }
    }
    assert.deepEqual(incorrectlyAccepted, []);
  } finally {
    await rm(legacyRoot, { recursive: true, force: true });
  }
});

test('v47 collector SPEC accepts only the exact five ordered future-Skill ENOENT failures', async () => {
  const collector = await loadCollectorModule();
  const exact = collectorFixture({
    category: 'pre_aggregate_core_full',
    stdout: collectorTap({ failures: V47_FULL_ENOENT_FAILURES }),
    status: 1,
  });
  const result = collector.runV47EvidenceCommandForContract(
    exact.request,
    exact.injections,
  );
  assert.deepEqual(result.receipt.tap.failures, V47_FULL_ENOENT_FAILURES);

  for (const failures of [
    V47_FULL_ENOENT_FAILURES.slice(1),
    [...V47_FULL_ENOENT_FAILURES].reverse(),
    [...V47_FULL_ENOENT_FAILURES, 'fabricated future Skill ENOENT'],
    ['failure one', 'failure two'],
  ]) {
    const hostile = collectorFixture({
      category: 'pre_aggregate_core_full',
      stdout: collectorTap({ failures }),
      status: 1,
    });
    assertCollectorRejects(() => collector.runV47EvidenceCommandForContract(
      hostile.request,
      hostile.injections,
    ));
  }
});

test('v47 collector SPEC CLI dispatches real structured seal TMPDIR and residue probes', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'v47-collector-probes-'));
  try {
    const payload = Buffer.from('sealed fixture\n');
    await writeFile(path.join(root, 'payload.txt'), payload);
    const seal = {
      files: [{
        path: 'payload.txt',
        sha256: sha256(payload),
        byte_length: payload.length,
      }],
    };
    await writeFile(path.join(root, 'seal.json'), `${JSON.stringify(seal, null, 2)}\n`);
    const collectorPath = path.join(
      PACKAGE_ROOT,
      'test-results/skills/collectors/writing-ai-requirements-v47-evidence-collector.mjs',
    );
    const probes = [
      ['predecessor_seal', ['--verify-predecessor-seal', 'seal.json']],
      ['source_tree_seal', ['--verify-source-tree-seal', 'seal.json']],
      ['artifact_seal', ['--verify-artifact-seal', 'seal.json']],
      ['caller_tmpdir', ['--verify-caller-tmpdir']],
      ['residue', ['--verify-residue', root]],
    ];
    for (const [kind, argv] of probes) {
      const spawned = spawnSync(process.execPath, [collectorPath, ...argv], {
        cwd: root,
        env: { ...process.env, TMPDIR: root },
        encoding: 'utf8',
      });
      assert.equal(spawned.status, 0, `${kind}: ${spawned.stderr}`);
      assert.equal(spawned.stderr, '');
      const record = JSON.parse(spawned.stdout);
      assert.deepEqual(Object.keys(record), ['kind', 'verified', 'evidence']);
      assert.equal(record.kind, kind);
      assert.equal(record.verified, true);
      assert.equal(typeof record.evidence, 'object');
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('v47 collector SPEC validates exact predecessor-seal structured evidence', async () => {
  await assertStructuredCollectorEvidenceRejects(
    'predecessor_seal_verification',
    'predecessor_seal',
    [
      ['seal path', (value) => { value.seal_path = V47_SOURCE_TREE_SEAL_PATH; }],
      ['seal hash', (value) => { value.seal_sha256 = `sha256:${'0'.repeat(64)}`; }],
      ['seal length', (value) => { value.seal_byte_length += 1; }],
      ['record count', (value) => { value.record_count -= 1; }],
      ['extra field', (value) => { value.extra = true; }],
    ],
  );
});

test('v47 collector SPEC validates exact source-tree-seal structured evidence', async () => {
  await assertStructuredCollectorEvidenceRejects(
    'source_tree_seal_verification',
    'source_tree_seal',
    [
      ['seal path', (value) => { value.seal_path = V47_ARTIFACT_SEAL_PATH; }],
      ['tree identity', (value) => { value.seal_sha256 = `sha256:${'1'.repeat(64)}`; }],
      ['seal length', (value) => { value.seal_byte_length += 1; }],
      ['record count', (value) => { value.record_count += 1; }],
      ['extra field', (value) => { value.extra = true; }],
    ],
  );
});

test('v47 collector SPEC validates exact artifact-seal structured evidence', async () => {
  await assertStructuredCollectorEvidenceRejects(
    'artifact_seal_verification',
    'artifact_seal',
    [
      ['seal path', (value) => { value.seal_path = V47_SOURCE_TREE_SEAL_PATH; }],
      ['seal hash', (value) => { value.seal_sha256 = `sha256:${'2'.repeat(64)}`; }],
      ['seal length', (value) => { value.seal_byte_length += 1; }],
      ['record count', (value) => { value.record_count += 1; }],
      ['extra field', (value) => { value.extra = true; }],
    ],
  );
});

test('v47 collector SPEC validates exact caller-TMPDIR structured evidence', async () => {
  await assertStructuredCollectorEvidenceRejects(
    'caller_tmpdir_descriptor',
    'caller_tmpdir',
    [
      ['declared path', (value) => { value.declared = '/fabricated/declared-tmp'; }],
      ['canonical path', (value) => { value.canonical_path = '/fabricated/tmp'; }],
      ['actual mode', (value) => { value.actual_mode = '0777'; }],
      ['extra field', (value) => { value.extra = true; }],
    ],
  );
});

test('v47 collector SPEC validates exact zero-residue structured evidence', async () => {
  await assertStructuredCollectorEvidenceRejects(
    'residue_check',
    'residue',
    [
      ['canonical root', (value) => { value.canonical_root = '/fabricated/tmp'; }],
      ['matching path', (value) => value.matching_paths.push('ai-sdlc-v47-replay-decoy')],
      ['extra field', (value) => { value.extra = true; }],
    ],
  );
});

test('v47 collector QUALITY rejects an intermediate sealed-record symlink escape', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'v47-collector-symlink-root-'));
  const outside = await mkdtemp(path.join(os.tmpdir(), 'v47-collector-symlink-outside-'));
  try {
    const payload = Buffer.from('outside sealed payload\n');
    await writeFile(path.join(outside, 'payload.txt'), payload);
    await symlink(outside, path.join(root, 'escape'), 'dir');
    const seal = {
      files: [{
        path: 'escape/payload.txt',
        sha256: sha256(payload),
        byte_length: payload.length,
      }],
    };
    await writeFile(path.join(root, 'seal.json'), `${JSON.stringify(seal, null, 2)}\n`);
    const spawned = spawnSync(process.execPath, [
      path.join(PACKAGE_ROOT, 'test-results/skills/collectors/writing-ai-requirements-v47-evidence-collector.mjs'),
      '--verify-source-tree-seal',
      'seal.json',
    ], { cwd: root, encoding: 'utf8' });
    assert.equal(spawned.status, 1);
    assert.equal(spawned.stdout, '');
    assert.equal(spawned.stderr, `${V47_COLLECTOR_ERROR}\n`);
  } finally {
    await rm(root, { recursive: true, force: true });
    await rm(outside, { recursive: true, force: true });
  }
});

test('v47 collector QUALITY rejects a chained intermediate symlink around the seal file', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'v47-collector-seal-chain-root-'));
  const outside = await mkdtemp(path.join(os.tmpdir(), 'v47-collector-seal-chain-outside-'));
  try {
    const payload = Buffer.from('root payload for outside seal\n');
    await writeFile(path.join(root, 'payload.txt'), payload);
    const seal = {
      files: [{
        path: 'payload.txt',
        sha256: sha256(payload),
        byte_length: payload.length,
      }],
    };
    await writeFile(path.join(outside, 'seal.json'), `${JSON.stringify(seal, null, 2)}\n`);
    await symlink('second-link', path.join(root, 'first-link'), 'dir');
    await symlink(outside, path.join(root, 'second-link'), 'dir');
    const spawned = spawnSync(process.execPath, [
      path.join(PACKAGE_ROOT, 'test-results/skills/collectors/writing-ai-requirements-v47-evidence-collector.mjs'),
      '--verify-artifact-seal',
      'first-link/seal.json',
    ], { cwd: root, encoding: 'utf8' });
    assert.equal(spawned.status, 1);
    assert.equal(spawned.stdout, '');
    assert.equal(spawned.stderr, `${V47_COLLECTOR_ERROR}\n`);
  } finally {
    await rm(root, { recursive: true, force: true });
    await rm(outside, { recursive: true, force: true });
  }
});

test('v47 collector QUALITY rejects a sealed-record ancestor replaced by a symlink', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'v47-collector-replaced-root-'));
  const outside = await mkdtemp(path.join(os.tmpdir(), 'v47-collector-replaced-outside-'));
  try {
    const payload = Buffer.from('replacement payload\n');
    await mkdir(path.join(root, 'stable', 'nested'), { recursive: true });
    await writeFile(path.join(root, 'stable', 'nested', 'payload.txt'), payload);
    const seal = {
      files: [{
        path: 'stable/nested/payload.txt',
        sha256: sha256(payload),
        byte_length: payload.length,
      }],
    };
    await writeFile(path.join(root, 'seal.json'), `${JSON.stringify(seal, null, 2)}\n`);
    await mkdir(path.join(outside, 'nested'), { recursive: true });
    await writeFile(path.join(outside, 'nested', 'payload.txt'), payload);
    await rm(path.join(root, 'stable'), { recursive: true });
    await symlink(outside, path.join(root, 'stable'), 'dir');
    const spawned = spawnSync(process.execPath, [
      path.join(PACKAGE_ROOT, 'test-results/skills/collectors/writing-ai-requirements-v47-evidence-collector.mjs'),
      '--verify-predecessor-seal',
      'seal.json',
    ], { cwd: root, encoding: 'utf8' });
    assert.equal(spawned.status, 1);
    assert.equal(spawned.stdout, '');
    assert.equal(spawned.stderr, `${V47_COLLECTOR_ERROR}\n`);
  } finally {
    await rm(root, { recursive: true, force: true });
    await rm(outside, { recursive: true, force: true });
  }
});

test('v47 collector QUALITY enforces a closed child environment without observing hostile graphs', async () => {
  const collector = await loadCollectorModule();
  const accepted = [];
  for (const [key, value] of [
    ['PATH', '/fabricated/bin'],
    ['NODE_OPTIONS', '--import=data:text/javascript,throw%200'],
    ['NODE_PATH', '/fabricated/modules'],
    ['AI_SDLC_UNKNOWN_ENV', 'unexpected'],
  ]) {
    const fixture = collectorFixture({
      env: { LANG: 'C', LC_ALL: 'C', TZ: 'UTC', [key]: value },
    });
    try {
      collector.runV47EvidenceCommandForContract(fixture.request, fixture.injections);
      accepted.push(key);
    } catch (error) {
      assert.deepEqual(error, new Error(V47_COLLECTOR_ERROR));
    }
  }

  const proxyCalls = { getPrototypeOf: 0, ownKeys: 0, getOwnPropertyDescriptor: 0, get: 0 };
  const proxyHandler = Object.fromEntries(Object.keys(proxyCalls).map((trap) => [trap, (...args) => {
    proxyCalls[trap] += 1;
    return Reflect[trap](...args);
  }]));
  const proxyFixture = collectorFixture();
  proxyFixture.request.env = new Proxy(proxyFixture.request.env, proxyHandler);
  assertCollectorRejects(() => collector.runV47EvidenceCommandForContract(
    proxyFixture.request,
    proxyFixture.injections,
  ));
  assert.deepEqual(proxyCalls, {
    getPrototypeOf: 0,
    ownKeys: 0,
    getOwnPropertyDescriptor: 0,
    get: 0,
  });

  let getterCalls = 0;
  const accessorFixture = collectorFixture();
  Object.defineProperty(accessorFixture.request.env, 'LANG', {
    enumerable: true,
    configurable: true,
    get() {
      getterCalls += 1;
      return 'C';
    },
  });
  assertCollectorRejects(() => collector.runV47EvidenceCommandForContract(
    accessorFixture.request,
    accessorFixture.injections,
  ));
  assert.equal(getterCalls, 0);
  assert.deepEqual(accepted, []);
});

test('v47 collector QUALITY binds the exact closed environment without exposing values', async () => {
  const collector = await loadCollectorModule();
  for (const fixture of [
    collectorFixture(),
    structuredCollectorFixture(
      await structuredCollectorContext(),
      'caller_tmpdir_descriptor',
      'caller_tmpdir',
      null,
    ),
  ]) {
    const contextRoot = fixture.request.env.TMPDIR ?? null;
    try {
      if (fixture.request.category === 'caller_tmpdir_descriptor') {
        const canonical = await realpath(contextRoot);
        const mode = (await stat(canonical)).mode & 0o777;
        fixture.stdout = Buffer.from(`${JSON.stringify({
          kind: 'caller_tmpdir',
          verified: true,
          evidence: {
            declared: contextRoot,
            canonical_path: canonical,
            actual_mode: `0${mode.toString(8).padStart(3, '0')}`,
          },
        })}\n`);
        fixture.spawnResult.stdout = fixture.stdout;
      }
      const result = collector.runV47EvidenceCommandForContract(
        fixture.request,
        fixture.injections,
      );
      const childEnvironment = derivedCollectorChildEnvironment(fixture.request);
      const expected = expectedCollectorEnvironmentReceipt(childEnvironment);
      assert.deepEqual(result.receipt.environment, expected);
      assert.deepEqual(Object.keys(result.receipt.environment), ['keys', 'sha256', 'byte_length']);
      assert.deepEqual(fixture.calls[0][2].env, childEnvironment);
      assert.deepEqual(fixture.calls[1][2].env, childEnvironment);
      assert.equal(Object.hasOwn(result.receipt.environment, 'values'), false);

      const mutations = [
        (value) => value.keys.reverse(),
        (value) => { value.sha256 = `sha256:${'0'.repeat(64)}`; },
        (value) => { value.byte_length += 1; },
        (value) => { value.extra = true; },
      ];
      for (const mutate of mutations) {
        const candidate = cloneCollector(result);
        mutate(candidate.receipt.environment);
        assertCollectorRejects(() => collector.verifyV47EvidenceResultForContract(
          candidate,
          fixture.request,
          fixture.injections,
        ));
      }
    } finally {
      if (contextRoot !== null) {
        await rm(contextRoot, { recursive: true, force: true });
      }
    }
  }
});

test('v47 collector FIXTURE injects deterministic executable and launcher authority', async () => {
  const collector = await loadCollectorModule();
  const fixture = collectorFixture({
    category: 'runtime_node_20_0_0',
    captured_executable: realpathSync(process.execPath),
    requested_runtime: '20.0.0',
  });
  const calls = [];
  const results = [
    {
      stdout: Buffer.from(`${realpathSync(process.execPath)}\n`),
      stderr: Buffer.alloc(0),
      status: 0,
      signal: null,
    },
    {
      stdout: Buffer.from('v20.0.0\n'),
      stderr: Buffer.alloc(0),
      status: 0,
      signal: null,
    },
    fixture.spawnResult,
  ];
  const launcherObservations = [];
  const result = collector.runV47EvidenceCommandForContract(fixture.request, {
    now: fixture.injections.now,
    observeTree: fixture.injections.observeTree,
    spawnSync: (...args) => {
      calls.push(args);
      return results.shift();
    },
    observeExecutable: fixtureExecutableAuthorityObservation,
    observeLauncher: (environment) => {
      launcherObservations.push(cloneCollector(environment));
      return fixtureLauncherAuthorityObservation();
    },
  });
  assert.equal(calls.length, 3);
  assert.equal(launcherObservations.length >= 2, true);
  assert.deepEqual(result.receipt.launcher_authority, {
    command: 'npx',
    package: 'node@20.0.0',
    before: fixtureLauncherAuthorityObservation(),
    after: fixtureLauncherAuthorityObservation(),
  });
  assert.equal(
    result.receipt.executable_authority.resolver_argv[0],
    fixtureLauncherAuthorityObservation().realpath_target,
  );
});

test('v47 collector cancellation payload keeps the closed child environment without launcher authority', async () => {
  const collector = await loadCollectorModule();
  const cancellation = await readFile(path.join(
    PACKAGE_ROOT,
    'test-results/skills/writing-ai-requirements-v46-cancellation-prototype.json',
  ));
  const legacyRoot = await createLegacyCancellationFixtureRoot();
  try {
    const fixture = collectorFixture({
      category: 'cancellation_probe',
      cwd: legacyRoot,
      current_cwd: legacyRoot,
      stdout: cancellation,
    });
    let launcherCalls = 0;
    const result = collector.runV47EvidenceCommandForContract(fixture.request, {
      ...fixture.injections,
      observeLauncher: () => {
        launcherCalls += 1;
        throw new Error('cancellation must not observe npx');
      },
    });
    const expectedEnvironment = derivedCollectorChildEnvironment(fixture.request);
    assert.equal(launcherCalls, 0);
    assert.deepEqual(fixture.launcherObservations, []);
    assert.equal(fixture.calls.length, 2);
    assert.deepEqual(fixture.calls.map((call) => call[2].env), [
      expectedEnvironment,
      expectedEnvironment,
    ]);
    assert.equal(result.receipt.launcher_authority, null);
  } finally {
    await rm(legacyRoot, { recursive: true, force: true });
  }
});

test('v47 collector PATH authority derives and receipt-binds the exact child PATH', async () => {
  const collector = await loadCollectorModule();
  const fixture = collectorFixture();
  const result = collector.runV47EvidenceCommandForContract(
    fixture.request,
    fixture.injections,
  );
  const childEnvironment = derivedCollectorChildEnvironment(fixture.request);
  assert.deepEqual(fixture.calls[0][2].env, childEnvironment);
  assert.deepEqual(fixture.calls[1][2].env, childEnvironment);
  assert.deepEqual(result.receipt.environment, expectedCollectorEnvironmentReceipt(childEnvironment));
  assert.equal(JSON.stringify(result.receipt.environment).includes(childEnvironment.PATH), false);

  for (const mutate of [
    (value) => value.keys.reverse(),
    (value) => { value.sha256 = `sha256:${'0'.repeat(64)}`; },
    (value) => { value.byte_length += 1; },
  ]) {
    const candidate = cloneCollector(result);
    mutate(candidate.receipt.environment);
    assertCollectorRejects(() => collector.verifyV47EvidenceResultForContract(
      candidate,
      fixture.request,
      fixture.injections,
    ));
  }
});

test('v47 collector cancellation receipt rejects fabricated launcher authority', async () => {
  const collector = await loadCollectorModule();
  const cancellation = await readFile(path.join(
    PACKAGE_ROOT,
    'test-results/skills/writing-ai-requirements-v46-cancellation-prototype.json',
  ));
  const legacyRoot = await createLegacyCancellationFixtureRoot();
  try {
    const fixture = collectorFixture({
      category: 'cancellation_probe',
      cwd: legacyRoot,
      current_cwd: legacyRoot,
      stdout: cancellation,
    });
    const result = collector.runV47EvidenceCommandForContract(
      fixture.request,
      fixture.injections,
    );
    assert.equal(result.receipt.launcher_authority, null);
    const candidate = cloneCollector(result);
    candidate.receipt.launcher_authority = {
      command: 'npx',
      package: null,
      before: fixtureLauncherAuthorityObservation(),
      after: fixtureLauncherAuthorityObservation(),
    };
    assertCollectorRejects(() => collector.verifyV47EvidenceResultForContract(
      candidate,
      fixture.request,
      fixture.injections,
    ));
  } finally {
    await rm(legacyRoot, { recursive: true, force: true });
  }
});

test('v47 collector EXECUTABLE authority rejects a lexical alias of the current executable', async () => {
  const collector = await loadCollectorModule();
  const root = await mkdtemp(path.join(os.tmpdir(), 'v47-captured-executable-'));
  try {
    const lexicalExecutable = path.join(root, 'captured-node');
    await symlink(process.execPath, lexicalExecutable, 'file');
    const fixture = collectorFixture({ captured_executable: lexicalExecutable });
    assertCollectorRejects(() => collector.runV47EvidenceCommandForContract(
      fixture.request,
      fixture.injections,
    ));
    assert.equal(fixture.calls.length, 0);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('v47 collector TREE authority rejects a sealed contract changed immediately before the real command', async () => {
  const collector = await loadCollectorModule();
  const context = await temporaryCollectorTreeRaceFixture({ mutateBeforeCommand: true });
  try {
    let accepted = false;
    try {
      collector.runV47EvidenceCommandForContract(
        context.fixture.request,
        context.fixture.injections,
      );
      accepted = true;
    } catch (error) {
      assert.deepEqual(error, new Error(V47_COLLECTOR_ERROR));
    }
    assert.equal(context.commandObservedChanged(), true);
    assert.equal(accepted, false);
  } finally {
    await writeFile(path.join(context.root, context.contractPath), context.original);
    await rm(context.root, { recursive: true, force: true });
  }
});

test('v47 collector TREE authority binds pre and post snapshots and rebuilds current disk', async () => {
  const collector = await loadCollectorModule();
  const context = await temporaryCollectorTreeRaceFixture();
  try {
    const result = collector.runV47EvidenceCommandForContract(
      context.fixture.request,
      context.fixture.injections,
    );
    assert.deepEqual(Object.keys(result.receipt.tree_authority), [
      'pre_tree',
      'post_tree',
      'agreement',
    ]);
    assert.deepEqual(
      result.receipt.tree_authority.pre_tree,
      result.receipt.tree_authority.post_tree,
    );
    assert.equal(result.receipt.tree_authority.agreement, true);
    assert.deepEqual(
      result.receipt.tree_authority.post_tree.source_tree_seal.records.map(({ path: value }) => value),
      [
        'fixtures/v47-tree-race-support.txt',
        'tests/contracts/writing-ai-requirements-v47-memory-evidence.test.mjs',
      ],
    );

    for (const mutate of [
      (value) => { delete value.post_tree; },
      (value) => { value.post_tree.source_tree_seal.records[0].sha256 = `sha256:${'0'.repeat(64)}`; },
      (value) => { value.post_tree.source_tree_seal.records.reverse(); },
      (value) => { value.agreement = false; },
    ]) {
      const candidate = cloneCollector(result);
      mutate(candidate.receipt.tree_authority);
      assertCollectorRejects(() => collector.verifyV47EvidenceResultForContract(
        candidate,
        context.fixture.request,
      ));
    }

    const proxyCalls = { getPrototypeOf: 0, ownKeys: 0, getOwnPropertyDescriptor: 0, get: 0 };
    const proxyHandler = Object.fromEntries(Object.keys(proxyCalls).map((trap) => [trap, (...args) => {
      proxyCalls[trap] += 1;
      return Reflect[trap](...args);
    }]));
    const proxied = cloneCollector(result);
    proxied.receipt.tree_authority.post_tree = new Proxy(
      proxied.receipt.tree_authority.post_tree,
      proxyHandler,
    );
    assertCollectorRejects(() => collector.verifyV47EvidenceResultForContract(
      proxied,
      context.fixture.request,
    ));
    assert.deepEqual(proxyCalls, {
      getPrototypeOf: 0,
      ownKeys: 0,
      getOwnPropertyDescriptor: 0,
      get: 0,
    });
    let getterCalls = 0;
    const accessor = cloneCollector(result);
    Object.defineProperty(accessor.receipt.tree_authority.post_tree, 'tree_identity', {
      enumerable: true,
      configurable: true,
      get() {
        getterCalls += 1;
        return context.fixture.request.tree_identity;
      },
    });
    assertCollectorRejects(() => collector.verifyV47EvidenceResultForContract(
      accessor,
      context.fixture.request,
    ));
    assert.equal(getterCalls, 0);

    const contractAbsolute = path.join(context.root, context.contractPath);
    await rm(contractAbsolute);
    assertCollectorRejects(() => collector.verifyV47EvidenceResultForContract(
      result,
      context.fixture.request,
    ));
    await writeFile(contractAbsolute, context.original);
    await rm(contractAbsolute);
    await symlink(path.join(context.root, 'fixtures/v47-tree-race-support.txt'), contractAbsolute, 'file');
    assertCollectorRejects(() => collector.verifyV47EvidenceResultForContract(
      result,
      context.fixture.request,
    ));
    await rm(contractAbsolute);
    await writeFile(contractAbsolute, context.changed);
    assertCollectorRejects(() => collector.verifyV47EvidenceResultForContract(
      result,
      context.fixture.request,
    ));
    await writeFile(contractAbsolute, context.original);
    const sealPath = path.join(context.root, V47_SOURCE_TREE_SEAL_PATH);
    const reordered = JSON.parse(context.sealBytes);
    reordered.files.reverse();
    await writeFile(sealPath, `${JSON.stringify(reordered, null, 2)}\n`);
    assertCollectorRejects(() => collector.verifyV47EvidenceResultForContract(
      result,
      context.fixture.request,
    ));
    await writeFile(sealPath, context.sealBytes);
  } finally {
    await writeFile(path.join(context.root, context.contractPath), context.original);
    await writeFile(path.join(context.root, V47_SOURCE_TREE_SEAL_PATH), context.sealBytes);
    await rm(context.root, { recursive: true, force: true });
  }
});

test('v47 collector SPEC observes source-tree and copied-root authority independently', async () => {
  const collector = await loadCollectorModule();
  const copyRoot = await mkdtemp(path.join(os.tmpdir(), 'v47-collector-copy-'));
  try {
    const observedTree = `sha256:${'c'.repeat(64)}`;
    const canonicalCopyRoot = await realpath(copyRoot);
    const canonicalCurrentRoot = await realpath(PACKAGE_ROOT);
    const fixture = collectorFixture({
      category: 'pre_aggregate_core_copy',
      cwd: copyRoot,
      tree_identity: observedTree,
    });
    fixture.request.current_cwd = PACKAGE_ROOT;
    const observedSnapshot = {
      tree_identity: observedTree,
      canonical_cwd: canonicalCopyRoot,
      current_canonical_cwd: canonicalCurrentRoot,
      copied_root_distinct: true,
      copy_mtimes_refreshed: true,
      source_tree_seal: {
        path: V47_SOURCE_TREE_SEAL_PATH,
        sha256: observedTree,
        byte_length: 1,
        record_count: 1,
        records: [{
          path: 'fixtures/v47-copy-tree.txt',
          sha256: observedTree,
          byte_length: 1,
        }],
      },
    };
    fixture.injections.observeTree = () => cloneCollector(observedSnapshot);
    const result = collector.runV47EvidenceCommandForContract(
      fixture.request,
      fixture.injections,
    );
    assert.deepEqual(result.receipt.tree_authority, {
      pre_tree: observedSnapshot,
      post_tree: observedSnapshot,
      agreement: true,
    });

    const fake = collectorFixture({
      category: 'pre_aggregate_core_copy',
      cwd: copyRoot,
      tree_identity: `sha256:${'d'.repeat(64)}`,
    });
    fake.request.current_cwd = PACKAGE_ROOT;
    fake.injections.observeTree = fixture.injections.observeTree;
    assertCollectorRejects(() => collector.runV47EvidenceCommandForContract(
      fake.request,
      fake.injections,
    ));
  } finally {
    await rm(copyRoot, { recursive: true, force: true });
  }
});

test('v47 collector SPEC exposes an independent literal targeted source vector', async () => {
  const collector = await loadCollectorModule();
  assert.deepEqual(
    collector.V47_PRE_AGGREGATE_TARGETED_TEST_SOURCES,
    V47_LITERAL_TARGETED_SOURCES,
  );
  assertDeepFrozen(collector.V47_PRE_AGGREGATE_TARGETED_TEST_SOURCES);
  const source = await readFile(path.join(
    PACKAGE_ROOT,
    'test-results/skills/collectors/writing-ai-requirements-v47-evidence-collector.mjs',
  ), 'utf8');
  const declaration = source.slice(
    source.indexOf('const PRE_AGGREGATE_TARGETED_TEST_SOURCES'),
    source.indexOf('const COLLECTOR_PATH'),
  );
  assert.match(declaration, /Object\.freeze\(\[/);
  assert.doesNotMatch(declaration, /\.filter\(|RegExp|writing-ai-requirements-v\(/);
  assert.deepEqual(
    collector.V47_EVIDENCE_CATEGORIES.find(
      ({ category }) => category === 'pre_aggregate_core_targeted',
    ).argv,
    [
      '--test',
      '--test-reporter=tap',
      '--test-concurrency=1',
      ...V47_LITERAL_TARGETED_SOURCES,
    ],
  );
});

const V47_SOURCE_COPY_ROOT_PATH =
  'test-results/skills/receipts/writing-ai-requirements-v47-copy-root';
const V47_CALLER_TMPDIR_PATH =
  'test-results/skills/receipts/writing-ai-requirements-v47-caller-tmpdir';
const V47_AGGREGATE_REQUEST_PATH =
  'test-results/skills/receipts/writing-ai-requirements-v47-aggregate-request.json';
const V47_FORMAL_AGGREGATE_PATH =
  'test-results/skills/writing-ai-requirements-v47.json';
const V47_SOURCE_EXACT_EXCLUSIONS = new Set([
  V47_FORMAL_AGGREGATE_PATH,
  V47_SOURCE_TREE_SEAL_PATH,
  V47_ARTIFACT_SEAL_PATH,
]);
const V47_SOURCE_PREFIX_EXCLUSIONS = Object.freeze([
  'node_modules/',
  'test-results/skills/transcripts/',
  'test-results/skills/receipts/',
]);

function sourceExcluded(relative, directory = false) {
  const candidate = directory ? `${relative}/` : relative;
  return V47_SOURCE_EXACT_EXCLUSIONS.has(relative)
    || V47_SOURCE_PREFIX_EXCLUSIONS.some((prefix) => candidate.startsWith(prefix));
}

async function independentlyEnumerateSourceFixture(root) {
  const canonicalRoot = await realpath(root);
  const records = [];
  async function walk(relativeDirectory) {
    const absoluteDirectory = relativeDirectory === ''
      ? canonicalRoot
      : path.join(canonicalRoot, relativeDirectory);
    const names = await readdir(absoluteDirectory);
    names.sort();
    for (const name of names) {
      const relative = relativeDirectory === '' ? name : `${relativeDirectory}/${name}`;
      const absolute = path.join(canonicalRoot, ...relative.split('/'));
      const stats = await lstat(absolute);
      if (stats.isDirectory()) {
        if (!sourceExcluded(relative, true)) await walk(relative);
        continue;
      }
      if (sourceExcluded(relative)) continue;
      assert.equal(stats.isFile(), true, `fixture input must be regular: ${relative}`);
      assert.equal(stats.isSymbolicLink(), false, `fixture input must not be symlink: ${relative}`);
      const bytes = await readFile(absolute);
      records.push({ path: relative, sha256: sha256(bytes), byte_length: bytes.length });
    }
  }
  await walk('');
  records.sort((left, right) => left.path < right.path ? -1 : left.path > right.path ? 1 : 0);
  return records;
}

async function createV47SourceFixture(prefix = 'v47-source-builder-') {
  const root = await mkdtemp(path.join(os.tmpdir(), prefix));
  const files = new Map([
    ['package.json', '{"name":"source-fixture"}\n'],
    ['package-lock.json', '{"lockfileVersion":3}\n'],
    ['docs/design.md', '# design\n'],
    ['skills/example/SKILL.md', '---\nname: example\ndescription: Use when testing.\n---\n'],
    ['scripts/check.mjs', 'export default true;\n'],
    ['schemas/input.schema.json', '{"type":"object"}\n'],
    ['tests/contracts/core.test.mjs', 'export const core = true;\n'],
    ['test-results/skills/writing-ai-requirements-v47-red.json', '{"red":true}\n'],
    ['test-results/skills/writing-ai-requirements-v47-v46-continuity.json', '{"continuity":true}\n'],
    ['test-results/skills/writing-ai-requirements-v47-v46-final-seal.json', '{"files":[]}\n'],
    ['test-results/skills/writing-ai-requirements-v46.json', '{"historical":true}\n'],
  ]);
  for (const [relative, source] of files) {
    const absolute = path.join(root, ...relative.split('/'));
    await mkdir(path.dirname(absolute), { recursive: true });
    await writeFile(absolute, source);
  }
  const generated = new Map([
    [V47_FORMAL_AGGREGATE_PATH, '{"generated":true}\n'],
    ['test-results/skills/transcripts/writing-ai-requirements-v47-a.stdout', 'generated\n'],
    ['test-results/skills/receipts/writing-ai-requirements-v47-a.json', '{"generated":true}\n'],
    [V47_SOURCE_TREE_SEAL_PATH, '{"self":"excluded"}\n'],
    [V47_ARTIFACT_SEAL_PATH, '{"artifact":"excluded"}\n'],
    ['node_modules/pkg/index.js', 'module.exports = true;\n'],
  ]);
  for (const [relative, source] of generated) {
    const absolute = path.join(root, ...relative.split('/'));
    await mkdir(path.dirname(absolute), { recursive: true });
    await writeFile(absolute, source);
  }
  return { root, files, generated };
}

function assertV47SourceRejects(operation) {
  assert.throws(operation, new Error(V47_COLLECTOR_ERROR));
}

test('v47 source-tree seal builder exports the guarded pure contract surface', async () => {
  const collector = await loadCollectorModule();
  for (const name of [
    'buildV47SourceTreeSealForContract',
    'verifyV47SourceTreeSealForContract',
    'writeV47SourceTreeSealForContract',
    'prepareV47EvidencePipelineForContract',
    'verifyV47PreparedPipelineForContract',
  ]) {
    assert.equal(typeof collector[name], 'function', `${name} must be exported`);
  }
});

test('v47 source-tree seal independently closes the complete existing file universe', async () => {
  const collector = await loadCollectorModule();
  const context = await createV47SourceFixture();
  try {
    const expected = await independentlyEnumerateSourceFixture(context.root);
    const built = collector.buildV47SourceTreeSealForContract(context.root);
    assert.deepEqual(Object.keys(built), [
      'path',
      'canonical_json',
      'sha256',
      'byte_length',
      'record_count',
      'records',
    ]);
    assert.equal(built.path, V47_SOURCE_TREE_SEAL_PATH);
    assert.deepEqual(built.records, expected);
    assert.equal(built.record_count, expected.length);
    assert.equal(built.canonical_json, `${JSON.stringify({ files: expected }, null, 2)}\n`);
    assert.equal(built.sha256, sha256(Buffer.from(built.canonical_json)));
    assert.equal(built.byte_length, Buffer.byteLength(built.canonical_json));
    assertDeepFrozen(built);
    assert.deepEqual(
      collector.verifyV47SourceTreeSealForContract(
        context.root,
        { files: cloneCollector(expected) },
      ),
      built,
    );
    for (const required of [
      'package.json',
      'package-lock.json',
      'docs/design.md',
      'skills/example/SKILL.md',
      'scripts/check.mjs',
      'schemas/input.schema.json',
      'tests/contracts/core.test.mjs',
      'test-results/skills/writing-ai-requirements-v47-red.json',
      'test-results/skills/writing-ai-requirements-v47-v46-continuity.json',
      'test-results/skills/writing-ai-requirements-v47-v46-final-seal.json',
      'test-results/skills/writing-ai-requirements-v46.json',
    ]) assert.equal(built.records.some(({ path: value }) => value === required), true);
    for (const excluded of context.generated.keys()) {
      assert.equal(built.records.some(({ path: value }) => value === excluded), false);
    }

    const mutationCases = [
      ['missing', (value) => value.files.pop()],
      ['extra', (value) => value.files.push({
        path: 'z-fabricated.txt', sha256: `sha256:${'0'.repeat(64)}`, byte_length: 0,
      })],
      ['generated output', (value) => value.files.push({
        path: V47_FORMAL_AGGREGATE_PATH,
        sha256: `sha256:${'0'.repeat(64)}`,
        byte_length: 0,
      })],
      ['hash', (value) => { value.files[0].sha256 = `sha256:${'0'.repeat(64)}`; }],
      ['length', (value) => { value.files[0].byte_length += 1; }],
      ['reorder', (value) => value.files.reverse()],
      ['duplicate', (value) => value.files.push(cloneCollector(value.files.at(-1)))],
    ];
    for (const [, mutate] of mutationCases) {
      const candidate = { files: cloneCollector(expected) };
      mutate(candidate);
      assertV47SourceRejects(() => (
        collector.verifyV47SourceTreeSealForContract(context.root, candidate)
      ));
    }

    const calls = { getPrototypeOf: 0, ownKeys: 0, getOwnPropertyDescriptor: 0, get: 0 };
    const handler = Object.fromEntries(Object.keys(calls).map((trap) => [trap, (...args) => {
      calls[trap] += 1;
      return Reflect[trap](...args);
    }]));
    assertV47SourceRejects(() => collector.verifyV47SourceTreeSealForContract(
      context.root,
      new Proxy({ files: cloneCollector(expected) }, handler),
    ));
    let getterCalls = 0;
    const accessor = { files: cloneCollector(expected) };
    Object.defineProperty(accessor.files[0], 'path', {
      enumerable: true,
      get() {
        getterCalls += 1;
        return expected[0].path;
      },
    });
    assertV47SourceRejects(() => (
      collector.verifyV47SourceTreeSealForContract(context.root, accessor)
    ));
    assert.deepEqual(calls, {
      getPrototypeOf: 0, ownKeys: 0, getOwnPropertyDescriptor: 0, get: 0,
    });
    assert.equal(getterCalls, 0);
  } finally {
    await rm(context.root, { recursive: true, force: true });
  }
});

test('v47 source-tree seal rejects included symlinks and enumeration root or ancestor swaps', async () => {
  const collector = await loadCollectorModule();
  const symlinkFixture = await createV47SourceFixture('v47-source-symlink-');
  const outside = await mkdtemp(path.join(os.tmpdir(), 'v47-source-outside-'));
  try {
    await writeFile(path.join(outside, 'outside.txt'), 'outside\n');
    await symlink(path.join(outside, 'outside.txt'), path.join(symlinkFixture.root, 'linked.txt'));
    assertV47SourceRejects(() => collector.buildV47SourceTreeSealForContract(symlinkFixture.root));
    await rm(path.join(symlinkFixture.root, 'linked.txt'));

    const ancestorSaved = path.join(symlinkFixture.root, 'docs-owned');
    assertV47SourceRejects(() => collector.buildV47SourceTreeSealForContract(
      symlinkFixture.root,
      {
        afterEnumeration() {
          renameSync(path.join(symlinkFixture.root, 'docs'), ancestorSaved);
          symlinkSync(outside, path.join(symlinkFixture.root, 'docs'));
        },
      },
    ));
    unlinkSync(path.join(symlinkFixture.root, 'docs'));
    renameSync(ancestorSaved, path.join(symlinkFixture.root, 'docs'));

    const rootSaved = `${symlinkFixture.root}-owned`;
    assertV47SourceRejects(() => collector.buildV47SourceTreeSealForContract(
      symlinkFixture.root,
      {
        afterEnumeration() {
          renameSync(symlinkFixture.root, rootSaved);
          symlinkSync(outside, symlinkFixture.root);
        },
      },
    ));
    unlinkSync(symlinkFixture.root);
    renameSync(rootSaved, symlinkFixture.root);
  } finally {
    await rm(symlinkFixture.root, { recursive: true, force: true });
    await rm(outside, { recursive: true, force: true });
  }
});

function trustedMkfifoCandidates() {
  const pathDirectories = (process.env.PATH ?? '').split(path.delimiter).filter((value) => (
    path.isAbsolute(value) && path.normalize(value) === value
  ));
  const directories = [
    path.dirname(realpathSync(process.execPath)),
    '/usr/bin',
    '/bin',
    '/run/current-system/sw/bin',
    '/nix/var/nix/profiles/default/bin',
    '/run/current-system/profile/bin',
    '/var/guix/profiles/system/profile/bin',
    ...pathDirectories,
  ];
  return [...new Set(directories)].map((directory) => path.join(directory, 'mkfifo'));
}

test('v47 source-tree seal rejects an included FIFO without opening or hanging on it', async () => {
  const context = await createV47SourceFixture('v47-source-fifo-');
  try {
    const trustedCandidates = trustedMkfifoCandidates();
    assert.equal(new Set(trustedCandidates).size, trustedCandidates.length);
    for (const directory of [
      path.dirname(realpathSync(process.execPath)),
      '/usr/bin',
      '/bin',
      '/run/current-system/sw/bin',
      '/nix/var/nix/profiles/default/bin',
      '/run/current-system/profile/bin',
      '/var/guix/profiles/system/profile/bin',
    ]) {
      assert.equal(trustedCandidates.includes(path.join(directory, 'mkfifo')), true);
    }
    let mkfifoPath;
    for (const candidate of [...new Set(trustedCandidates)]) {
      if (!path.isAbsolute(candidate) || path.normalize(candidate) !== candidate) continue;
      try {
        const lexical = lstatSync(candidate, { bigint: true });
        if (!lexical.isFile() && !lexical.isSymbolicLink()) continue;
        const canonical = realpathSync(candidate);
        const target = lstatSync(canonical, { bigint: true });
        if (target.isFile() && !target.isSymbolicLink() && (target.mode & 0o111n) !== 0n) {
          mkfifoPath = canonical;
          break;
        }
      } catch (error) {
        if (error?.code !== 'ENOENT') throw error;
      }
    }
    assert.equal(typeof mkfifoPath, 'string', 'mkfifo must be safely PATH-resolvable');
    const fifoPath = path.join(context.root, 'fixtures/included-input.fifo');
    await mkdir(path.dirname(fifoPath), { recursive: true });
    const created = spawnSync(mkfifoPath, [fifoPath], {
      encoding: 'utf8',
      timeout: 3_000,
    });
    assert.deepEqual(
      {
        status: created.status,
        signal: created.signal,
        stdout: created.stdout,
        stderr: created.stderr,
        error: created.error,
      },
      { status: 0, signal: null, stdout: '', stderr: '', error: undefined },
    );
    assert.equal(lstatSync(fifoPath).isFIFO(), true);
    const collectorPath = path.join(
      PACKAGE_ROOT,
      'test-results/skills/collectors/writing-ai-requirements-v47-evidence-collector.mjs',
    );
    const canonicalRoot = await realpath(context.root);
    const probeSource = [
      `const collector = await import(${JSON.stringify(collectorPath)});`,
      'try {',
      `  collector.buildV47SourceTreeSealForContract(${JSON.stringify(canonicalRoot)});`,
      '  process.exitCode = 2;',
      '} catch (error) {',
      `  if (error?.message !== ${JSON.stringify(V47_COLLECTOR_ERROR)}) process.exitCode = 3;`,
      '}',
    ].join('\n');
    const probed = spawnSync(process.execPath, ['--input-type=module', '-e', probeSource], {
      cwd: canonicalRoot,
      encoding: 'utf8',
      timeout: 3_000,
    });
    assert.equal(probed.error, undefined, `FIFO probe must not hang: ${probed.error}`);
    assert.deepEqual(
      {
        status: probed.status,
        signal: probed.signal,
        stdout: probed.stdout,
        stderr: probed.stderr,
      },
      { status: 0, signal: null, stdout: '', stderr: '' },
    );
  } finally {
    await rm(context.root, { recursive: true, force: true });
  }
});

test('v47 source-tree seal rejects a file inserted after the last enumerated snapshot', async () => {
  const collector = await loadCollectorModule();
  const context = await createV47SourceFixture('v47-source-late-file-');
  try {
    const latePath = path.join(context.root, 'late-input-after-final-enumeration.txt');
    let callbackObserved = false;
    assertV47SourceRejects(() => collector.buildV47SourceTreeSealForContract(
      context.root,
      {
        afterFinalEnumeration() {
          callbackObserved = true;
          writeFileSync(latePath, 'late unsealed input\n');
        },
      },
    ));
    assert.equal(callbackObserved, true);
    assert.equal(await readFile(latePath, 'utf8'), 'late unsealed input\n');
  } finally {
    await rm(context.root, { recursive: true, force: true });
  }
});

test('v47 source-tree seal writer revalidates every input after linking its output', async () => {
  const collector = await loadCollectorModule();
  const context = await createV47SourceFixture('v47-source-writer-post-link-');
  try {
    await rm(path.join(context.root, V47_SOURCE_TREE_SEAL_PATH));
    const sealedInput = path.join(context.root, 'package.json');
    assertV47SourceRejects(() => collector.writeV47SourceTreeSealForContract(
      context.root,
      {
        afterLink() {
          writeFileSync(sealedInput, '{"mutated":"after-link"}\n');
        },
      },
    ));
    assert.equal(await readFile(sealedInput, 'utf8'), '{"mutated":"after-link"}\n');
    await assert.rejects(
      stat(path.join(context.root, V47_SOURCE_TREE_SEAL_PATH)),
      { code: 'ENOENT' },
    );
  } finally {
    await rm(context.root, { recursive: true, force: true });
  }
});

test('v47 source-tree seal guarded writer is atomic no-overwrite and preserves foreign output', async () => {
  const collector = await loadCollectorModule();
  const success = await createV47SourceFixture('v47-source-write-');
  const foreign = await createV47SourceFixture('v47-source-foreign-');
  try {
    await rm(path.join(success.root, V47_SOURCE_TREE_SEAL_PATH));
    const receipt = collector.writeV47SourceTreeSealForContract(success.root);
    assert.deepEqual(Object.keys(receipt), [
      'protocol', 'source_tree_seal_path', 'sha256', 'byte_length', 'record_count',
    ]);
    const sealBytes = await readFile(path.join(success.root, V47_SOURCE_TREE_SEAL_PATH));
    assert.equal(receipt.sha256, sha256(sealBytes));
    assert.equal(receipt.byte_length, sealBytes.length);
    assert.equal((await stat(path.join(success.root, V47_SOURCE_TREE_SEAL_PATH))).mode & 0o777, 0o600);
    assertV47SourceRejects(() => collector.writeV47SourceTreeSealForContract(success.root));
    assert.deepEqual(await readFile(path.join(success.root, V47_SOURCE_TREE_SEAL_PATH)), sealBytes);
    const residue = (await readdir(path.join(success.root, 'test-results/skills/seals')))
      .filter((name) => /tmp|quarantine|stable-read/.test(name));
    assert.deepEqual(residue, []);

    await rm(path.join(foreign.root, V47_SOURCE_TREE_SEAL_PATH));
    const foreignPayload = path.join(foreign.root, 'foreign-output.json');
    await writeFile(foreignPayload, 'foreign replacement\n');
    let recoveryPaths = [];
    assert.throws(
      () => collector.writeV47SourceTreeSealForContract(foreign.root, {
        afterLink(_relative, absolute) {
          unlinkSync(absolute);
          linkSync(foreignPayload, absolute);
          throw new Error('injected post-link failure');
        },
      }),
      (error) => {
        assert.equal(error.message, V47_COLLECTOR_ERROR);
        recoveryPaths = [...(error.recovery_paths ?? [])];
        return true;
      },
    );
    assert.equal(
      await readFile(path.join(foreign.root, V47_SOURCE_TREE_SEAL_PATH), 'utf8'),
      'foreign replacement\n',
    );
    for (const recoveryPath of recoveryPaths) await rm(recoveryPath, { force: true });
  } finally {
    await rm(success.root, { recursive: true, force: true });
    await rm(foreign.root, { recursive: true, force: true });
  }
});

test('v47 source-tree seal CLI emits one compact receipt and remains guarded', async () => {
  const context = await createV47SourceFixture('v47-source-cli-');
  try {
    await rm(path.join(context.root, V47_SOURCE_TREE_SEAL_PATH));
    const collectorPath = path.join(
      PACKAGE_ROOT,
      'test-results/skills/collectors/writing-ai-requirements-v47-evidence-collector.mjs',
    );
    const canonicalRoot = await realpath(context.root);
    const first = spawnSync(process.execPath, [
      collectorPath,
      '--build-source-tree-seal',
      canonicalRoot,
    ], { cwd: canonicalRoot, encoding: 'utf8' });
    assert.deepEqual({ status: first.status, stderr: first.stderr }, { status: 0, stderr: '' });
    const receipt = JSON.parse(first.stdout);
    assert.equal(receipt.protocol, 'ai-sdlc-v47-source-tree-seal-write-v1');
    assert.equal(receipt.source_tree_seal_path, V47_SOURCE_TREE_SEAL_PATH);
    assert.equal(first.stdout, `${JSON.stringify(receipt)}\n`);
    const second = spawnSync(process.execPath, [
      collectorPath,
      '--build-source-tree-seal',
      canonicalRoot,
    ], { cwd: canonicalRoot, encoding: 'utf8' });
    assert.deepEqual(
      { status: second.status, stdout: second.stdout, stderr: second.stderr },
      { status: 1, stdout: '', stderr: `${V47_COLLECTOR_ERROR}\n` },
    );
  } finally {
    await rm(context.root, { recursive: true, force: true });
  }
});

test('v47 pipeline preparation CLI dispatch is canonical cwd-bound and passes no injections', async () => {
  const collectorPath = path.join(
    PACKAGE_ROOT,
    'test-results/skills/collectors/writing-ai-requirements-v47-evidence-collector.mjs',
  );
  const source = await readFile(collectorPath, 'utf8');
  const root = await mkdtemp(path.join(os.tmpdir(), 'v47-prepare-cli-guard-'));
  const mutationRoot = await mkdtemp(path.join(os.tmpdir(), 'v47-dispatch-mutations-'));
  try {
    const canonicalRoot = await realpath(root);
    const childSource = String.raw`
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const [, modulePath, root] = process.argv.slice(1);
const collector = await import(pathToFileURL(modulePath).href);
const calls = [];
const preparePipeline = (...args) => {
  calls.push(args);
  if (args.length !== 1 || args[0] !== root) throw new Error('invalid prepare callback invocation');
  return { prepared_root: args[0], argument_count: args.length };
};
const injections = { preparePipeline };
const result = collector.dispatchV47CollectorCliForContract(
  ['--prepare-pipeline', root],
  injections,
);
if (result.prepared_root !== root || result.argument_count !== 1 || calls.length !== 1) {
  throw new Error('success branch mismatch');
}
for (const argv of [
  ['--prepare-pipeline'],
  ['--prepare-pipeline', root + path.sep + '.'],
]) {
  try {
    collector.dispatchV47CollectorCliForContract(argv, injections);
    throw new Error('invalid input reached callback');
  } catch (error) {
    if (error.message !== 'v47 evidence collector contract is invalid') throw error;
  }
}
const originalCwd = process.cwd();
process.chdir(path.dirname(root));
try {
  collector.dispatchV47CollectorCliForContract(['--prepare-pipeline', root], injections);
  throw new Error('wrong cwd reached callback');
} catch (error) {
  if (error.message !== 'v47 evidence collector contract is invalid') throw error;
} finally {
  process.chdir(originalCwd);
}
if (calls.length !== 1) throw new Error('callback observed a rejected request');
process.stdout.write(JSON.stringify({ calls: calls.length, root, argument_count: calls[0].length }));
`;
    const runDispatcher = (modulePath) => spawnSync(process.execPath, [
      '--input-type=module',
      '-e',
      childSource,
      'dispatch-harness',
      modulePath,
      canonicalRoot,
    ], {
      cwd: canonicalRoot,
      encoding: 'utf8',
      timeout: 3_000,
    });
    const control = runDispatcher(collectorPath);
    assert.deepEqual(
      { status: control.status, signal: control.signal, stderr: control.stderr },
      { status: 0, signal: null, stderr: '' },
    );
    assert.deepEqual(JSON.parse(control.stdout), {
      calls: 1,
      root: canonicalRoot,
      argument_count: 1,
    });

    const productionSpySource = source.replace(
      'return { preparePipeline: prepareV47EvidencePipelineForContract };',
      `return { preparePipeline: (...args) => {
        if (args.length !== 1) fail();
        return { prepared_root: args[0], argument_count: args.length };
      } };`,
    );
    assert.notEqual(productionSpySource, source);
    const productionSpyPath = path.join(mutationRoot, 'collector-production-spy.mjs');
    await writeFile(productionSpyPath, productionSpySource);
    const runProductionCli = (modulePath) => spawnSync(process.execPath, [
      realpathSync(modulePath),
      '--prepare-pipeline',
      canonicalRoot,
    ], {
      cwd: canonicalRoot,
      encoding: 'utf8',
      timeout: 3_000,
    });
    const production = runProductionCli(productionSpyPath);
    assert.deepEqual(
      { status: production.status, signal: production.signal, stderr: production.stderr },
      { status: 0, signal: null, stderr: '' },
    );
    assert.deepEqual(JSON.parse(production.stdout), {
      prepared_root: canonicalRoot,
      argument_count: 1,
    });
    const explicitUndefinedSource = productionSpySource.replace(
      ': dispatchV47CollectorCliForContract(argv);',
      ': dispatchV47CollectorCliForContract(argv, undefined);',
    );
    assert.notEqual(explicitUndefinedSource, productionSpySource);
    const explicitUndefinedPath = path.join(
      mutationRoot,
      'collector-production-explicit-undefined.mjs',
    );
    await writeFile(explicitUndefinedPath, explicitUndefinedSource);
    assert.notEqual(runProductionCli(explicitUndefinedPath).status, 0);

    const prepareStart = source.indexOf("  if (flag === '--prepare-pipeline'");
    const prepareEnd = source.indexOf("  if (flag === '--verify-predecessor-seal'", prepareStart);
    assert.ok(prepareStart >= 0 && prepareEnd > prepareStart);
    const prepareBranch = source.slice(prepareStart, prepareEnd);
    const mutations = [
      ['deleted branch', `${source.slice(0, prepareStart)}${source.slice(prepareEnd)}`],
      ['injected second argument', source.replace(
        'return callbacks.preparePipeline(root);',
        'return callbacks.preparePipeline(root, undefined);',
      )],
      ['wrong cwd predicate', source.replace(
        prepareBranch,
        prepareBranch.replace(
          'realpathSync(process.cwd()) !== root',
          'realpathSync(process.cwd()) === root',
        ),
      )],
    ];
    for (let index = 0; index < mutations.length; index += 1) {
      const [label, mutated] = mutations[index];
      assert.notEqual(mutated, source, label);
      const modulePath = path.join(mutationRoot, `collector-dispatch-${index}.mjs`);
      await writeFile(modulePath, mutated);
      const result = runDispatcher(modulePath);
      assert.notEqual(result.status, 0, label);
    }
  } finally {
    await rm(root, { recursive: true, force: true });
    await rm(mutationRoot, { recursive: true, force: true });
  }
});

async function createV47PreparationFixture(prefix = 'v47-prepare-') {
  const context = await createV47SourceFixture(prefix);
  for (const relative of context.generated.keys()) {
    if (!relative.startsWith('node_modules/')) {
      await rm(path.join(context.root, relative), { force: true });
    }
  }
  const runtimeExecutables = new Map();
  for (const version of V47_RUNTIME_VERSIONS) {
    const absolute = path.join(context.root, 'runtime-bin', `node-${version}`);
    await mkdir(path.dirname(absolute), { recursive: true });
    await writeFile(absolute, '#!/bin/sh\nexit 0\n');
    await chmod(absolute, 0o700);
    runtimeExecutables.set(version, await realpath(absolute));
  }
  const collector = await loadCollectorModule();
  collector.writeV47SourceTreeSealForContract(context.root);
  const resolverCalls = [];
  const injections = {
    resolveRuntime(version, request) {
      resolverCalls.push({ version, request: cloneCollector(request) });
      return runtimeExecutables.get(version);
    },
  };
  return { ...context, collector, runtimeExecutables, resolverCalls, injections };
}

const V47_RESTRICTIVE_UMASK_CHILD = String.raw`
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { syncBuiltinESMExports } from 'node:module';

const [root, collectorPath, scenario] = process.argv.slice(1);
const copyRoot = path.join(root, 'test-results/skills/receipts/writing-ai-requirements-v47-copy-root');
const callerTmpdir = path.join(root, 'test-results/skills/receipts/writing-ai-requirements-v47-caller-tmpdir');
const pipelineRequest = path.join(root, 'test-results/skills/receipts/writing-ai-requirements-v47-pipeline-request.json');
const originalOpenSync = fs.openSync;
const originalFchmodSync = fs.fchmodSync;
let callerDescriptor;
let injected = false;
if (scenario !== 'success') {
  fs.openSync = function guardedOpen(target, flags, ...rest) {
    const descriptor = originalOpenSync(target, flags, ...rest);
    if (target === callerTmpdir) callerDescriptor = descriptor;
    return descriptor;
  };
  fs.fchmodSync = function guardedFchmod(descriptor, mode) {
    if (descriptor === callerDescriptor && !injected) {
      injected = true;
      if (scenario === 'foreign') {
        const foreign = path.join(callerTmpdir, 'foreign-entry.txt');
        const foreignDescriptor = originalOpenSync(
          foreign,
          fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL,
          0o600,
        );
        originalFchmodSync(foreignDescriptor, 0o600);
        fs.writeSync(foreignDescriptor, Buffer.from('foreign entry must survive\n'));
        fs.closeSync(foreignDescriptor);
      }
      const error = new Error('injected private-directory chmod failure');
      error.code = 'EACCES';
      throw error;
    }
    return originalFchmodSync(descriptor, mode);
  };
  syncBuiltinESMExports();
}
const collector = await import(pathToFileURL(collectorPath).href);
const originalUmask = process.umask(0o777);
try {
  const resolveRuntime = (version) => path.join(root, 'runtime-bin', 'node-' + version);
  if (scenario === 'success') {
    const built = collector.buildV47SourceTreeSealForContract(root);
    const stableResidue = fs.readdirSync(root).filter((name) => name.includes('v47-stable-read'));
    if (stableResidue.length !== 0) throw new Error('stable read residue');
    const prepared = collector.prepareV47EvidencePipelineForContract(root, { resolveRuntime });
    const copyMode = Number(fs.lstatSync(copyRoot, { bigint: true }).mode & 0o777n);
    const tmpMode = Number(fs.lstatSync(callerTmpdir, { bigint: true }).mode & 0o777n);
    if (copyMode !== 0o700 || tmpMode !== 0o700 || process.umask() !== 0o777) {
      throw new Error('restrictive umask authority mismatch');
    }
    process.stdout.write(JSON.stringify({ records: built.record_count, copyMode, tmpMode, prepared: prepared.protocol }));
  } else {
    let recoveryPaths = [];
    try {
      collector.prepareV47EvidencePipelineForContract(root, { resolveRuntime });
      throw new Error('missing injected failure');
    } catch (error) {
      if (error.message !== 'v47 evidence collector contract is invalid') throw error;
      recoveryPaths = [...(error.recovery_paths ?? [])];
    }
    if (fs.existsSync(copyRoot) || fs.existsSync(pipelineRequest)) {
      throw new Error('owned preparation state was not rolled back');
    }
    if (scenario === 'failure' && fs.existsSync(callerTmpdir)) {
      throw new Error('newly owned caller TMPDIR was not rolled back');
    }
    if (scenario === 'foreign') {
      const foreign = path.join(callerTmpdir, 'foreign-entry.txt');
      if (fs.readFileSync(foreign, 'utf8') !== 'foreign entry must survive\n') {
        throw new Error('foreign entry was not preserved');
      }
      if (!recoveryPaths.includes(callerTmpdir)) throw new Error('missing recovery path');
    }
    if (process.umask() !== 0o777) throw new Error('umask leaked');
    process.stdout.write(JSON.stringify({ injected, scenario, recoveryPaths }));
  }
} finally {
  process.umask(originalUmask);
  fs.openSync = originalOpenSync;
  fs.fchmodSync = originalFchmodSync;
  syncBuiltinESMExports();
}
`;

function runV47RestrictiveUmaskChild(context, scenario) {
  const collectorPath = path.join(
    PACKAGE_ROOT,
    'test-results/skills/collectors/writing-ai-requirements-v47-evidence-collector.mjs',
  );
  return spawnSync(process.execPath, [
    '--input-type=module',
    '-e',
    V47_RESTRICTIVE_UMASK_CHILD,
    realpathSync(context.root),
    collectorPath,
    scenario,
  ], {
    cwd: realpathSync(context.root),
    encoding: 'utf8',
    timeout: 10_000,
  });
}

test('v47 pipeline preparation binds copy cwd TMPDIR tree and exact runtime executables', async () => {
  const context = await createV47PreparationFixture();
  const restrictive = await createV47PreparationFixture('v47-prepare-umask-success-');
  const cleanupFailure = await createV47PreparationFixture('v47-prepare-umask-cleanup-');
  const foreignFailure = await createV47PreparationFixture('v47-prepare-umask-foreign-');
  try {
    const prepared = context.collector.prepareV47EvidencePipelineForContract(
      context.root,
      context.injections,
    );
    assertDeepFrozen(prepared);
    const root = await realpath(context.root);
    const copyRoot = path.join(root, V47_SOURCE_COPY_ROOT_PATH);
    const callerTmpdir = path.join(root, V47_CALLER_TMPDIR_PATH);
    assert.equal(prepared.protocol, 'ai-sdlc-v47-pipeline-preparation-v1');
    assert.equal(prepared.package_root, root);
    assert.equal(prepared.copy_root, copyRoot);
    assert.equal(prepared.caller_tmpdir, callerTmpdir);
    const callerTmpdirStats = lstatSync(callerTmpdir, { bigint: true });
    const callerTmpdirAuthority = {
      canonical_path: callerTmpdir,
      device: String(callerTmpdirStats.dev),
      inode: String(callerTmpdirStats.ino),
      mode: '0700',
      empty: true,
    };
    assert.deepEqual(prepared.caller_tmpdir_authority, callerTmpdirAuthority);
    const requestBytes = await readFile(path.join(root, V47_PIPELINE_REQUEST_PATH));
    const request = JSON.parse(requestBytes);
    assert.equal(requestBytes.toString(), `${JSON.stringify(request, null, 2)}\n`);
    assert.deepEqual(Object.keys(request), [
      'package_root',
      'source_tree_seal_path',
      'artifact_seal_path',
      'request_manifest_path',
      'refresher_path',
      'expected_current_runtime',
      'expected_output_path',
      'category_requests',
    ]);
    assert.equal(request.package_root, root);
    assert.equal(request.source_tree_seal_path, V47_SOURCE_TREE_SEAL_PATH);
    assert.equal(request.artifact_seal_path, V47_ARTIFACT_SEAL_PATH);
    assert.equal(request.request_manifest_path, V47_AGGREGATE_REQUEST_PATH);
    assert.equal(request.expected_output_path, V47_FORMAL_AGGREGATE_PATH);
    assert.equal(request.expected_current_runtime, process.versions.node);
    assert.deepEqual(
      request.category_requests.map(({ category }) => category),
      context.collector.V47_EVIDENCE_CATEGORIES.map(({ category }) => category),
    );
    assert.equal(request.category_requests.length, 34);
    const currentExecutable = await realpath(process.execPath);
    for (let index = 0; index < request.category_requests.length; index += 1) {
      const category = context.collector.V47_EVIDENCE_CATEGORIES[index];
      const categoryRequest = request.category_requests[index];
      assert.deepEqual(Object.keys(categoryRequest), [
        'category',
        'captured_executable',
        'requested_runtime',
        'cwd',
        'current_cwd',
        'tree_identity',
        'caller_tmpdir_authority',
        'env',
      ]);
      assert.equal(categoryRequest.current_cwd, root);
      assert.equal(categoryRequest.tree_identity, prepared.source_tree_seal.sha256);
      assert.equal(
        categoryRequest.cwd,
        category.category === 'pre_aggregate_core_copy' ? copyRoot : root,
      );
      assert.equal(
        categoryRequest.requested_runtime,
        category.requested_runtime ?? process.versions.node,
      );
      assert.equal(
        categoryRequest.captured_executable,
        category.requested_runtime === null
          ? currentExecutable
          : context.runtimeExecutables.get(category.requested_runtime),
      );
      assert.deepEqual(
        categoryRequest.caller_tmpdir_authority,
        category.category === 'caller_tmpdir_descriptor'
          || category.category === 'residue_check'
          ? callerTmpdirAuthority
          : null,
      );
      assert.deepEqual(categoryRequest.env, {
        LANG: 'C',
        LC_ALL: 'C',
        TZ: 'UTC',
        ...(
          category.category === 'caller_tmpdir_descriptor'
          || category.category === 'residue_check'
            ? { TMPDIR: callerTmpdir }
            : {}
        ),
      });
    }
    assert.deepEqual(
      context.resolverCalls.map(({ version }) => version),
      V47_RUNTIME_VERSIONS,
    );
    for (const { version, request: resolverRequest } of context.resolverCalls) {
      assert.deepEqual(resolverRequest, {
        package_root: root,
        requested_runtime: version,
        package: `node@${version}`,
        resolver_argv: ['--yes', '--package', `node@${version}`, '--', 'node', '-p', 'process.execPath'],
      });
    }

    const sourceSealBytes = await readFile(path.join(root, V47_SOURCE_TREE_SEAL_PATH));
    assert.deepEqual(
      await readFile(path.join(copyRoot, V47_SOURCE_TREE_SEAL_PATH)),
      sourceSealBytes,
    );
    const sourceSeal = JSON.parse(sourceSealBytes);
    assert.equal(prepared.copied_records.length, sourceSeal.files.length + 1);
    for (const record of prepared.copied_records) {
      const currentStats = await stat(path.join(root, record.path), { bigint: true });
      const copyStats = await stat(path.join(copyRoot, record.path), { bigint: true });
      assert.ok(copyStats.mtimeNs > currentStats.mtimeNs, record.path);
      assert.deepEqual(
        await readFile(path.join(copyRoot, record.path)),
        await readFile(path.join(root, record.path)),
      );
    }
    assert.deepEqual(
      context.collector.verifyV47PreparedPipelineForContract(
        cloneCollector(prepared),
        context.injections,
      ),
      prepared,
    );
    const receiptNames = await readdir(path.join(root, 'test-results/skills/receipts'));
    assert.deepEqual(
      receiptNames.filter((name) => /tmp-|quarantine|stable-read/.test(name)),
      [],
    );
    for (const [scenario, fixture] of [
      ['success', restrictive],
      ['failure', cleanupFailure],
      ['foreign', foreignFailure],
    ]) {
      const child = runV47RestrictiveUmaskChild(fixture, scenario);
      assert.equal(child.error, undefined, scenario);
      assert.deepEqual(
        { status: child.status, signal: child.signal, stderr: child.stderr },
        { status: 0, signal: null, stderr: '' },
        `${scenario}: ${child.stderr}`,
      );
      const receipt = JSON.parse(child.stdout);
      if (scenario === 'success') {
        assert.deepEqual(
          { copyMode: receipt.copyMode, tmpMode: receipt.tmpMode },
          { copyMode: 0o700, tmpMode: 0o700 },
        );
      } else assert.equal(receipt.injected, scenario !== 'success');
    }
  } finally {
    await rm(context.root, { recursive: true, force: true });
    await rm(restrictive.root, { recursive: true, force: true });
    await rm(cleanupFailure.root, { recursive: true, force: true });
    await rm(foreignFailure.root, { recursive: true, force: true });
  }
});

test('v47 pipeline preparation fails closed on output source copy and request mutations', async () => {
  const occupied = await createV47PreparationFixture('v47-prepare-occupied-');
  const rollback = await createV47PreparationFixture('v47-prepare-rollback-');
  const mutation = await createV47PreparationFixture('v47-prepare-mutation-');
  try {
    const occupiedPath = path.join(occupied.root, V47_AGGREGATE_REQUEST_PATH);
    await mkdir(path.dirname(occupiedPath), { recursive: true });
    await writeFile(occupiedPath, 'foreign occupied output\n');
    assertV47SourceRejects(() => occupied.collector.prepareV47EvidencePipelineForContract(
      occupied.root,
      occupied.injections,
    ));
    assert.equal(await readFile(occupiedPath, 'utf8'), 'foreign occupied output\n');
    assert.equal((await readdir(path.dirname(occupiedPath))).includes(
      path.basename(V47_SOURCE_COPY_ROOT_PATH),
    ), false);

    assertV47SourceRejects(() => rollback.collector.prepareV47EvidencePipelineForContract(
      rollback.root,
      {
        ...rollback.injections,
        afterCopy() {
          throw new Error('injected copy failure');
        },
      },
    ));
    for (const relative of [
      V47_SOURCE_COPY_ROOT_PATH,
      V47_CALLER_TMPDIR_PATH,
      V47_PIPELINE_REQUEST_PATH,
    ]) await assert.rejects(stat(path.join(rollback.root, relative)), { code: 'ENOENT' });

    const prepared = mutation.collector.prepareV47EvidencePipelineForContract(
      mutation.root,
      mutation.injections,
    );
    for (const mutate of [
      (value) => { value.copy_root = value.package_root; },
      (value) => { value.caller_tmpdir = value.package_root; },
      (value) => { value.caller_tmpdir_authority.inode = '0'; },
      (value) => { value.source_tree_seal.sha256 = `sha256:${'0'.repeat(64)}`; },
      (value) => { value.pipeline_request.sha256 = `sha256:${'1'.repeat(64)}`; },
      (value) => { value.copied_records.pop(); },
    ]) {
      const candidate = cloneCollector(prepared);
      mutate(candidate);
      assertV47SourceRejects(() => mutation.collector.verifyV47PreparedPipelineForContract(
        candidate,
        mutation.injections,
      ));
    }
    const requestAbsolute = path.join(mutation.root, V47_PIPELINE_REQUEST_PATH);
    const requestOriginal = await readFile(requestAbsolute);
    const request = JSON.parse(requestOriginal);
    request.category_requests[0].tree_identity = `sha256:${'2'.repeat(64)}`;
    await writeFile(requestAbsolute, `${JSON.stringify(request, null, 2)}\n`);
    assertV47SourceRejects(() => mutation.collector.verifyV47PreparedPipelineForContract(
      prepared,
      mutation.injections,
    ));
    const authorityMutation = JSON.parse(requestOriginal);
    const tmpdirRequest = authorityMutation.category_requests.find(
      ({ category }) => category === 'caller_tmpdir_descriptor',
    );
    tmpdirRequest.caller_tmpdir_authority.inode = '0';
    await writeFile(
      requestAbsolute,
      `${JSON.stringify(authorityMutation, null, 2)}\n`,
    );
    assertV47SourceRejects(() => mutation.collector.verifyV47PreparedPipelineForContract(
      prepared,
      mutation.injections,
    ));
    await writeFile(requestAbsolute, requestOriginal);
    const copiedPath = path.join(
      mutation.root,
      V47_SOURCE_COPY_ROOT_PATH,
      prepared.copied_records[0].path,
    );
    const copiedOriginal = await readFile(copiedPath);
    await rm(copiedPath);
    await symlink(process.execPath, copiedPath);
    assertV47SourceRejects(() => mutation.collector.verifyV47PreparedPipelineForContract(
      prepared,
      mutation.injections,
    ));
    await rm(copiedPath);
    await writeFile(copiedPath, copiedOriginal);

    const proxyCalls = { getPrototypeOf: 0, ownKeys: 0, getOwnPropertyDescriptor: 0, get: 0 };
    const proxyHandler = Object.fromEntries(Object.keys(proxyCalls).map((trap) => [trap, (...args) => {
      proxyCalls[trap] += 1;
      return Reflect[trap](...args);
    }]));
    assertV47SourceRejects(() => mutation.collector.verifyV47PreparedPipelineForContract(
      new Proxy(cloneCollector(prepared), proxyHandler),
      mutation.injections,
    ));
    assert.deepEqual(proxyCalls, {
      getPrototypeOf: 0, ownKeys: 0, getOwnPropertyDescriptor: 0, get: 0,
    });
  } finally {
    await rm(occupied.root, { recursive: true, force: true });
    await rm(rollback.root, { recursive: true, force: true });
    await rm(mutation.root, { recursive: true, force: true });
  }
});

test('v47 pipeline preparation revalidates sealed source and copied bytes after callbacks', async () => {
  const sourceRace = await createV47PreparationFixture('v47-prepare-source-race-');
  const copyRace = await createV47PreparationFixture('v47-prepare-copy-race-');
  const outputRace = await createV47PreparationFixture('v47-prepare-output-race-');
  try {
    const sourceSeal = JSON.parse(await readFile(path.join(
      sourceRace.root,
      V47_SOURCE_TREE_SEAL_PATH,
    )));
    assertV47SourceRejects(() => sourceRace.collector.prepareV47EvidencePipelineForContract(
      sourceRace.root,
      {
        ...sourceRace.injections,
        afterCopy() {
          writeFileSync(
            path.join(sourceRace.root, sourceSeal.files[0].path),
            'mutated sealed source after copy\n',
          );
        },
      },
    ));
    for (const relative of [
      V47_SOURCE_COPY_ROOT_PATH,
      V47_CALLER_TMPDIR_PATH,
      V47_PIPELINE_REQUEST_PATH,
    ]) await assert.rejects(stat(path.join(sourceRace.root, relative)), { code: 'ENOENT' });

    let copiedMutationObserved = false;
    assertV47SourceRejects(() => copyRace.collector.prepareV47EvidencePipelineForContract(
      copyRace.root,
      {
        ...copyRace.injections,
        afterCopy(details) {
          copiedMutationObserved = true;
          writeFileSync(
            path.join(details.copy_root, details.copied_records[0].path),
            'mutated copied source after copy\n',
          );
        },
      },
    ));
    assert.equal(copiedMutationObserved, true);
    for (const relative of [
      V47_SOURCE_COPY_ROOT_PATH,
      V47_CALLER_TMPDIR_PATH,
      V47_PIPELINE_REQUEST_PATH,
    ]) await assert.rejects(stat(path.join(copyRace.root, relative)), { code: 'ENOENT' });

    const foreignOutput = path.join(outputRace.root, V47_AGGREGATE_REQUEST_PATH);
    assertV47SourceRejects(() => outputRace.collector.prepareV47EvidencePipelineForContract(
      outputRace.root,
      {
        ...outputRace.injections,
        afterPipelineLink() {
          writeFileSync(foreignOutput, 'foreign aggregate request\n');
        },
      },
    ));
    assert.equal(await readFile(foreignOutput, 'utf8'), 'foreign aggregate request\n');
    for (const relative of [
      V47_SOURCE_COPY_ROOT_PATH,
      V47_CALLER_TMPDIR_PATH,
      V47_PIPELINE_REQUEST_PATH,
    ]) await assert.rejects(stat(path.join(outputRace.root, relative)), { code: 'ENOENT' });
  } finally {
    await rm(sourceRace.root, { recursive: true, force: true });
    await rm(copyRace.root, { recursive: true, force: true });
    await rm(outputRace.root, { recursive: true, force: true });
  }
});

test('v47 pipeline preparation preserves and rejects hostile caller TMPDIR mutations', async () => {
  const foreignEntry = await createV47PreparationFixture('v47-prepare-tmp-entry-');
  const wrongMode = await createV47PreparationFixture('v47-prepare-tmp-mode-');
  const replacedInode = await createV47PreparationFixture('v47-prepare-tmp-inode-');
  const replacedType = await createV47PreparationFixture('v47-prepare-tmp-type-');
  const expectRecoveredRejection = (operation, expectedPath) => {
    assert.throws(operation, (error) => {
      assert.equal(error?.message, V47_COLLECTOR_ERROR);
      assert.equal(error?.recovery_paths?.includes(expectedPath), true);
      return true;
    });
  };
  try {
    let entryTmpdir;
    expectRecoveredRejection(() => foreignEntry.collector.prepareV47EvidencePipelineForContract(
      foreignEntry.root,
      {
        ...foreignEntry.injections,
        afterCopy(details) {
          entryTmpdir = details.caller_tmpdir;
          writeFileSync(path.join(entryTmpdir, 'foreign-entry.txt'), 'foreign entry\n');
        },
      },
    ), path.join(await realpath(foreignEntry.root), V47_CALLER_TMPDIR_PATH));
    assert.equal(await readFile(path.join(entryTmpdir, 'foreign-entry.txt'), 'utf8'), 'foreign entry\n');

    let modeTmpdir;
    expectRecoveredRejection(() => wrongMode.collector.prepareV47EvidencePipelineForContract(
      wrongMode.root,
      {
        ...wrongMode.injections,
        afterCopy(details) {
          modeTmpdir = details.caller_tmpdir;
          chmodSync(modeTmpdir, 0o755);
        },
      },
    ), path.join(await realpath(wrongMode.root), V47_CALLER_TMPDIR_PATH));
    assert.equal(Number(lstatSync(modeTmpdir, { bigint: true }).mode & 0o777n), 0o755);

    let inodeTmpdir;
    let inodeSaved;
    let originalInode;
    expectRecoveredRejection(() => replacedInode.collector.prepareV47EvidencePipelineForContract(
      replacedInode.root,
      {
        ...replacedInode.injections,
        afterCopy(details) {
          inodeTmpdir = details.caller_tmpdir;
          inodeSaved = `${inodeTmpdir}-owned-original`;
          originalInode = lstatSync(inodeTmpdir, { bigint: true }).ino;
          renameSync(inodeTmpdir, inodeSaved);
          mkdirSync(inodeTmpdir, { mode: 0o700 });
        },
      },
    ), path.join(await realpath(replacedInode.root), V47_CALLER_TMPDIR_PATH));
    assert.notEqual(lstatSync(inodeTmpdir, { bigint: true }).ino, originalInode);
    assert.equal(lstatSync(inodeSaved).isDirectory(), true);

    let typeTmpdir;
    let typeSaved;
    expectRecoveredRejection(() => replacedType.collector.prepareV47EvidencePipelineForContract(
      replacedType.root,
      {
        ...replacedType.injections,
        afterPipelineLink() {
          typeTmpdir = path.join(
            realpathSync(replacedType.root),
            V47_CALLER_TMPDIR_PATH,
          );
          typeSaved = `${typeTmpdir}-owned-original`;
          renameSync(typeTmpdir, typeSaved);
          writeFileSync(typeTmpdir, 'foreign replacement type\n');
        },
      },
    ), path.join(await realpath(replacedType.root), V47_CALLER_TMPDIR_PATH));
    assert.equal(lstatSync(typeTmpdir).isFile(), true);
    assert.equal(await readFile(typeTmpdir, 'utf8'), 'foreign replacement type\n');
    assert.equal(lstatSync(typeSaved).isDirectory(), true);
  } finally {
    await rm(foreignEntry.root, { recursive: true, force: true });
    await rm(wrongMode.root, { recursive: true, force: true });
    await rm(replacedInode.root, { recursive: true, force: true });
    await rm(replacedType.root, { recursive: true, force: true });
  }
});

test('v47 production pipeline execution binds the live caller TMPDIR to preparation identity', async () => {
  const context = await createV47PreparationFixture('v47-production-tmp-inode-');
  try {
    const prepared = context.collector.prepareV47EvidencePipelineForContract(
      context.root,
      context.injections,
    );
    const root = await realpath(context.root);
    const callerTmpdir = path.join(root, V47_CALLER_TMPDIR_PATH);
    const originalTmpdir = `${callerTmpdir}-prepared-original`;
    const originalIdentity = lstatSync(callerTmpdir, { bigint: true });
    renameSync(callerTmpdir, originalTmpdir);
    mkdirSync(callerTmpdir, { mode: 0o700 });
    const replacementIdentity = lstatSync(callerTmpdir, { bigint: true });
    assert.notEqual(replacementIdentity.ino, originalIdentity.ino);

    const request = JSON.parse(await readFile(path.join(root, V47_PIPELINE_REQUEST_PATH)));
    const running = context.collector.runV47EvidencePipelineForContract(request);
    const manifestWasCreated = (() => {
      try {
        lstatSync(path.join(root, V47_AGGREGATE_REQUEST_PATH));
        return true;
      } catch (error) {
        assert.equal(error.code, 'ENOENT');
        return false;
      }
    })();
    // Bound a deliberately broken implementation after its first async yield. The authority
    // decision and any manifest publication have already happened synchronously by this point.
    request.category_requests[0].captured_executable = path.join(root, 'fail-fast-decoy');
    await assert.rejects(running, { message: V47_COLLECTOR_ERROR });

    assert.equal(manifestWasCreated, false);
    assert.deepEqual(
      lstatSync(originalTmpdir, { bigint: true }).ino,
      originalIdentity.ino,
    );
    assert.deepEqual(
      lstatSync(callerTmpdir, { bigint: true }).ino,
      replacementIdentity.ino,
    );
    assert.deepEqual(await readdir(originalTmpdir), []);
    assert.deepEqual(await readdir(callerTmpdir), []);
    for (const relative of [
      V47_AGGREGATE_REQUEST_PATH,
      V47_ARTIFACT_SEAL_PATH,
      V47_FORMAL_AGGREGATE_PATH,
      ...context.collector.V47_EVIDENCE_PATHS.flatMap((entry) => [
        entry.stdout_path,
        entry.stderr_path,
        entry.receipt_path,
      ]),
    ]) await assert.rejects(lstat(path.join(root, relative)), { code: 'ENOENT' });
    assert.equal(prepared.caller_tmpdir, callerTmpdir);
  } finally {
    await rm(context.root, { recursive: true, force: true });
  }
});
