import { spawn as nodeSpawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { constants as FS_CONSTANTS } from 'node:fs';
import {
  lstat,
  mkdir,
  open,
  readdir,
  realpath,
  rm,
  stat,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { TextDecoder, types } from 'node:util';

import {
  canonicalDataUrl,
  captureAndBuildMemoryGraph,
} from './writing-ai-requirements-v47-memory-module-graph.mjs';
import {
  CONTROLLER_REQUEST_KEYS,
  MAX_CANONICAL_REQUEST_BYTES,
  verifyMemoryAuthorityControllerResponseForContract,
} from './writing-ai-requirements-v47-lane-controller.mjs';

const AUTHORITY_ERROR = 'memory authority replay failed';
const TRANSPORT_ERROR = 'memory controller transport failed';
const CONTROLLER_RELATIVE_PATH =
  'tests/helpers/writing-ai-requirements-v47-lane-controller.mjs';
const GRAPH_RELATIVE_PATH =
  'tests/helpers/writing-ai-requirements-v47-memory-module-graph.mjs';
const PREDECESSOR_RELATIVE_PATH =
  'test-results/skills/writing-ai-requirements-v47-v46-final-seal.json';
const GRAPH_IMPORT_SPECIFIER =
  './writing-ai-requirements-v47-memory-module-graph.mjs';
const FIXED_INPUTS = Object.freeze({
  controller: Object.freeze({
    path: CONTROLLER_RELATIVE_PATH,
    sha256:
      'sha256:51805716cd8419046f9f08bb0fd757218c4e76fa8e3bb59045458fde9258fce7',
    byte_length: 25520,
  }),
  graph: Object.freeze({
    path: GRAPH_RELATIVE_PATH,
    sha256:
      'sha256:a3a57a8b46c02d3ef2fc47e97cea1b4ce97d90b595f09da0cb1ac6afaaee4ebc',
    byte_length: 29190,
  }),
  predecessor: Object.freeze({
    path: PREDECESSOR_RELATIVE_PATH,
    sha256:
      'sha256:dac7b20226b7ddc1e5899a0ae67b94904d9c8d695fb72aa325d614858777daaa',
    byte_length: 4546,
  }),
});
const NORMAL_TEMP_ROOT = await realpath(os.tmpdir());
const CONTROLLER_TIMEOUT_MS = 30_000;
const MAX_CONTROLLER_OUTPUT_BYTES = 8 * 1024 * 1024;
const FORCE_KILL_DELAY_MS = 1_000;
const HARD_REJECT_DELAY_MS = 2 * FORCE_KILL_DELAY_MS;

function ensure(condition) {
  if (!condition) throw new Error(AUTHORITY_ERROR);
}

function transportError() {
  return new Error(TRANSPORT_ERROR);
}

function transportSpawn(injections) {
  if (injections === undefined) return nodeSpawn;
  ensure(
    injections !== null
      && typeof injections === 'object'
      && !Array.isArray(injections)
      && Object.getPrototypeOf(injections) === Object.prototype
      && JSON.stringify(Reflect.ownKeys(injections)) === '["spawn"]'
      && typeof injections.spawn === 'function',
  );
  return injections.spawn;
}

function validateTransportRequest(request) {
  ensure(
    request !== null
      && typeof request === 'object'
      && !Array.isArray(request)
      && Object.getPrototypeOf(request) === Object.prototype
      && JSON.stringify(Reflect.ownKeys(request)) === JSON.stringify([
        'executable',
        'argv',
        'cwd',
        'env',
        'request_bytes',
        'timeout_ms',
        'max_output_bytes',
      ])
      && typeof request.executable === 'string'
      && path.isAbsolute(request.executable)
      && Array.isArray(request.argv)
      && request.argv.length === 3
      && request.argv[0] === '--input-type=module'
      && request.argv[1] === '--eval'
      && typeof request.argv[2] === 'string'
      && request.argv[2].length > 0
      && typeof request.cwd === 'string'
      && path.isAbsolute(request.cwd)
      && request.env !== null
      && typeof request.env === 'object'
      && !Array.isArray(request.env)
      && Object.getPrototypeOf(request.env) === Object.prototype
      && Reflect.ownKeys(request.env).every((key) => (
        typeof key === 'string' && typeof request.env[key] === 'string'
      ))
      && Buffer.isBuffer(request.request_bytes)
      && request.request_bytes.length > 0
      && request.request_bytes.length <= MAX_CANONICAL_REQUEST_BYTES
      && Number.isSafeInteger(request.timeout_ms)
      && request.timeout_ms > 0
      && request.timeout_ms <= CONTROLLER_TIMEOUT_MS
      && Number.isSafeInteger(request.max_output_bytes)
      && request.max_output_bytes > 0
      && request.max_output_bytes <= MAX_CONTROLLER_OUTPUT_BYTES,
  );
  return request;
}

export async function runMemoryControllerTransportForContract(
  rawRequest,
  injections,
) {
  let request;
  let spawn;
  try {
    request = validateTransportRequest(rawRequest);
    spawn = transportSpawn(injections);
  } catch {
    throw transportError();
  }

  return new Promise((resolve, reject) => {
    let child;
    let completed = false;
    let failed = false;
    let timeoutHandle;
    let forceKillHandle;
    let hardRejectHandle;
    const stdoutChunks = [];
    const stderrChunks = [];
    let stdoutBytes = 0;
    let stderrBytes = 0;
    let stdinFinished = false;
    let stdoutEnded = false;
    let stderrEnded = false;

    const clearTimers = () => {
      if (timeoutHandle !== undefined) clearTimeout(timeoutHandle);
      if (forceKillHandle !== undefined) clearTimeout(forceKillHandle);
      if (hardRejectHandle !== undefined) clearTimeout(hardRejectHandle);
    };
    const rejectFixed = () => {
      if (completed) return;
      completed = true;
      clearTimers();
      reject(transportError());
    };
    const destroyStdio = () => {
      for (const stream of [child?.stdin, child?.stdout, child?.stderr]) {
        try {
          stream?.destroy?.();
        } catch {
          // The fixed transport error remains the only public failure.
        }
      }
    };
    const terminate = () => {
      if (failed || completed) return;
      failed = true;
      forceKillHandle = setTimeout(() => {
        if (completed) return;
        try {
          child.kill('SIGKILL');
        } catch {
          // The hard rejection deadline remains authoritative.
        }
      }, FORCE_KILL_DELAY_MS);
      forceKillHandle.unref?.();
      hardRejectHandle = setTimeout(rejectFixed, HARD_REJECT_DELAY_MS);
      try {
        child.stdin.destroy();
      } catch {
        // The fixed transport error remains the only public failure.
      }
      try {
        child.kill('SIGTERM');
      } catch {
        // The scheduled escalation and deadline retain the fixed failure.
      }
    };
    const collect = (chunks, kind, chunk) => {
      if (completed || failed) return;
      if (!Buffer.isBuffer(chunk)) {
        terminate();
        return;
      }
      if (kind === 'stdout') {
        stdoutBytes += chunk.length;
        if (stdoutBytes > request.max_output_bytes) {
          terminate();
          return;
        }
      } else {
        stderrBytes += chunk.length;
        if (stderrBytes > request.max_output_bytes) {
          terminate();
          return;
        }
      }
      chunks.push(Buffer.from(chunk));
    };
    const close = (status, signal) => {
      if (completed) return;
      clearTimers();
      const stdout = Buffer.concat(stdoutChunks, stdoutBytes);
      const stderr = Buffer.concat(stderrChunks, stderrBytes);
      if (
        failed
          || status !== 0
          || signal !== null
          || !stdinFinished
          || !stdoutEnded
          || !stderrEnded
          || stderr.length !== 0
          || stdout.length > request.max_output_bytes
      ) {
        destroyStdio();
        rejectFixed();
        return;
      }
      completed = true;
      resolve({ pid: child.pid, stdout, stderr });
    };

    try {
      child = spawn(request.executable, request.argv, {
        cwd: request.cwd,
        env: request.env,
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
      });
      ensure(
        child !== null
          && typeof child === 'object'
          && typeof child.once === 'function'
          && Number.isSafeInteger(child.pid)
          && child.pid > 0
          && typeof child.kill === 'function',
      );
    } catch {
      rejectFixed();
      return;
    }

    try {
      child.once('error', terminate);
      child.once('close', close);
      ensure(
        child.stdin !== null
          && typeof child.stdin === 'object'
          && typeof child.stdin.write === 'function'
          && typeof child.stdin.end === 'function'
          && typeof child.stdin.once === 'function'
          && typeof child.stdin.destroy === 'function'
          && child.stdout !== null
          && typeof child.stdout.on === 'function'
          && typeof child.stdout.once === 'function'
          && child.stderr !== null
          && typeof child.stderr.on === 'function'
          && typeof child.stderr.once === 'function',
      );
    } catch {
      terminate();
      return;
    }

    try {
      child.stdout.on('data', (chunk) => collect(stdoutChunks, 'stdout', chunk));
      child.stderr.on('data', (chunk) => collect(stderrChunks, 'stderr', chunk));
      child.stdout.once('error', terminate);
      child.stderr.once('error', terminate);
      child.stdin.once('error', terminate);
      child.stdin.once('finish', () => { stdinFinished = true; });
      child.stdout.once('end', () => { stdoutEnded = true; });
      child.stderr.once('end', () => { stderrEnded = true; });
    } catch {
      terminate();
      return;
    }
    timeoutHandle = setTimeout(terminate, request.timeout_ms);

    try {
      child.stdin.end(Buffer.from(request.request_bytes));
    } catch {
      terminate();
    }
  });
}

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function sameIdentity(left, right) {
  return left.dev === right.dev
    && left.ino === right.ino
    && left.size === right.size
    && left.mtimeNs === right.mtimeNs
    && left.ctimeNs === right.ctimeNs;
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

async function pathIsAbsent(target) {
  return stat(target).then(
    () => false,
    (error) => {
      if (error?.code === 'ENOENT') return true;
      throw error;
    },
  );
}

async function stableRead(packageRoot, record) {
  const target = path.resolve(packageRoot, ...record.path.split('/'));
  ensure(contained(packageRoot, target));
  ensure(await realpath(path.dirname(target)) === path.dirname(target));
  let handle;
  try {
    const before = await lstat(target, { bigint: true });
    ensure(before.isFile() && !before.isSymbolicLink());
    handle = await open(
      target,
      FS_CONSTANTS.O_RDONLY | FS_CONSTANTS.O_NOFOLLOW,
    );
    const opened = await handle.stat({ bigint: true });
    ensure(opened.isFile() && sameIdentity(before, opened));
    const bytes = await handle.readFile();
    const after = await handle.stat({ bigint: true });
    const finalPath = await lstat(target, { bigint: true });
    ensure(
      sameIdentity(opened, after)
        && sameIdentity(after, finalPath)
        && bytes.length === record.byte_length
        && sha256(bytes) === record.sha256,
    );
    await handle.close();
    handle = undefined;
    return bytes;
  } finally {
    await handle?.close().catch(() => {});
  }
}

function fatalText(bytes) {
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  ensure(Buffer.from(text, 'utf8').equals(bytes));
  return text;
}

async function verifyPredecessor(packageRoot) {
  const bytes = await stableRead(packageRoot, FIXED_INPUTS.predecessor);
  const seal = JSON.parse(fatalText(bytes));
  ensure(Array.isArray(seal.files) && seal.files.length === 18);
  for (const record of seal.files) {
    ensure(
      record !== null
        && typeof record === 'object'
        && typeof record.path === 'string'
        && /^sha256:[0-9a-f]{64}$/.test(record.sha256)
        && Number.isSafeInteger(record.byte_length),
    );
    await stableRead(packageRoot, record);
  }
  return {
    sha256: FIXED_INPUTS.predecessor.sha256,
    byte_length: FIXED_INPUTS.predecessor.byte_length,
    files: seal.files.length,
  };
}

async function verifiedControllerEval(packageRoot) {
  const [controllerBytes, graphBytes] = await Promise.all([
    stableRead(packageRoot, FIXED_INPUTS.controller),
    stableRead(packageRoot, FIXED_INPUTS.graph),
  ]);
  const controllerSource = fatalText(controllerBytes);
  ensure(
    controllerSource.split(GRAPH_IMPORT_SPECIFIER).length === 2,
  );
  const executedController = controllerSource.replace(
    GRAPH_IMPORT_SPECIFIER,
    canonicalDataUrl(graphBytes),
  );
  const controllerUrl = canonicalDataUrl(Buffer.from(executedController));
  const bootstrap = [
    "import { readFileSync } from 'node:fs';",
    `const controller = await import(${JSON.stringify(controllerUrl)});`,
    'try {',
    '  const output = await controller.runMemoryAuthorityControllerForContract(',
    "    readFileSync(0), ['node', 'verified-controller'],",
    '  );',
    '  process.stdout.write(output);',
    '} catch {',
    "  process.stderr.write('controller request is invalid\\n');",
    '  process.exitCode = 1;',
    '}',
  ].join('\n');
  return {
    bootstrap,
    controller_original_sha256: sha256(controllerBytes),
    controller_executed_sha256: sha256(Buffer.from(executedController)),
    graph_helper_sha256: sha256(graphBytes),
  };
}

async function tmpdirSnapshot() {
  const descriptor = Object.getOwnPropertyDescriptor(process.env, 'TMPDIR')
    ?? null;
  const value = process.env.TMPDIR ?? null;
  if (value === null) {
    return {
      descriptor,
      value,
      physical_path: null,
      actual_mode: null,
    };
  }
  const physicalPath = await realpath(value);
  const metadata = await stat(physicalPath, { bigint: true });
  ensure(metadata.isDirectory());
  return {
    descriptor,
    value,
    physical_path: physicalPath,
    actual_mode: `0${Number(metadata.mode & 0o777n).toString(8).padStart(3, '0')}`,
  };
}

async function createInvocationRoot(lane, session) {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const root = path.join(
      NORMAL_TEMP_ROOT,
      `ai-sdlc-v47-invocation-${lane}-${session}-${randomBytes(8).toString('hex')}`,
    );
    try {
      await mkdir(root, { mode: 0o700 });
      const before = await lstat(root, { bigint: true });
      const physical = await realpath(root);
      const after = await stat(root, { bigint: true });
      ensure(
        before.isDirectory()
          && !before.isSymbolicLink()
          && physical === root
          && sameIdentity(before, after)
          && Number(before.mode & 0o777n) === 0o700,
      );
      return {
        path: root,
        requested_mode: '0700',
        actual_mode: '0700',
        identity: Object.freeze({ dev: before.dev, ino: before.ino }),
      };
    } catch (error) {
      if (error?.code !== 'EEXIST') {
        await rm(root, { recursive: true, force: true });
        throw error;
      }
    }
  }
  ensure(false);
}

async function revalidateInvocationRoot(root) {
  const before = await lstat(root.path, { bigint: true });
  const physical = await realpath(root.path);
  const after = await stat(root.path, { bigint: true });
  ensure(
    before.isDirectory()
      && !before.isSymbolicLink()
      && physical === root.path
      && before.dev === root.identity.dev
      && before.ino === root.identity.ino
      && after.dev === root.identity.dev
      && after.ino === root.identity.ino
      && Number(before.mode & 0o777n) === 0o700
      && Number(after.mode & 0o777n) === 0o700,
  );
}

function invocationRootReceipt(root) {
  return {
    path: root.path,
    requested_mode: root.requested_mode,
    actual_mode: root.actual_mode,
  };
}

function buildRequest(packageRoot, archiveId, lane, nonce, moduleGraph, failure) {
  const reporterBytes = Buffer.from('export default Object.freeze({});\n');
  const reporterUrl = canonicalDataUrl(reporterBytes);
  const snapshotBytes = Buffer.from('{"control":true}\n');
  const request = {
    protocol: 'ai-sdlc-v47-memory-controller-request-v1',
    lane,
    package_root: packageRoot,
    archive_id: archiveId,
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
    failure_point: failure ? 'lane_a_tap' : null,
    nonce,
    module_graph: moduleGraph,
  };
  ensure(
    Object.keys(request).every(
      (key, index) => key === CONTROLLER_REQUEST_KEYS[index],
    ) && Object.keys(request).length === CONTROLLER_REQUEST_KEYS.length,
  );
  return request;
}

function controllerEnvironment(packageRoot, invocationRoot) {
  return {
    PATH: path.dirname(process.execPath),
    LANG: 'C',
    LC_ALL: 'C',
    TZ: 'UTC',
    PWD: packageRoot,
    TMPDIR: invocationRoot,
  };
}

function closedHooks(value) {
  if (value === undefined) {
    return {
      afterLaneCapture: null,
      beforeLaneBNonce: null,
      controllerFailureLane: null,
    };
  }
  ensure(
    !types.isProxy(value)
      && value !== null
      && typeof value === 'object'
      && Object.getPrototypeOf(value) === Object.prototype
  );
  const keys = Reflect.ownKeys(value);
  ensure(JSON.stringify(keys) === JSON.stringify([
        'afterLaneCapture',
        'beforeLaneBNonce',
        'controllerFailureLane',
      ]));
  const descriptors = Object.getOwnPropertyDescriptors(value);
  ensure(keys.every((key) => {
    const descriptor = descriptors[key];
    return descriptor.enumerable === true
      && descriptor.writable === true
      && descriptor.configurable === true
      && Object.hasOwn(descriptor, 'value')
      && !Object.hasOwn(descriptor, 'get')
      && !Object.hasOwn(descriptor, 'set');
  }));
  const afterLaneCapture = descriptors.afterLaneCapture.value;
  const beforeLaneBNonce = descriptors.beforeLaneBNonce.value;
  const controllerFailureLane = descriptors.controllerFailureLane.value;
  ensure(
    !types.isProxy(afterLaneCapture)
      && !types.isProxy(beforeLaneBNonce)
      && (afterLaneCapture === null
        || typeof afterLaneCapture === 'function')
      && (beforeLaneBNonce === null
        || typeof beforeLaneBNonce === 'function')
      && (controllerFailureLane === null
        || controllerFailureLane === 'lane_a'
        || controllerFailureLane === 'lane_b'),
  );
  return Object.freeze({
    afterLaneCapture,
    beforeLaneBNonce,
    controllerFailureLane,
  });
}

async function runLane({
  packageRoot,
  archiveId,
  lane,
  nonce,
  session,
  controller,
  hooks,
  sequence,
}) {
  const invocationRoot = await createInvocationRoot(lane, session);
  sequence.push(`${lane}_invocation_root_verified`);
  let laneResult;
  try {
    let captureEvidence;
    const moduleGraph = await captureAndBuildMemoryGraph(
      packageRoot,
      lane,
      nonce,
      (evidence) => {
        ensure(captureEvidence === undefined);
        captureEvidence = evidence;
      },
    );
    ensure(
      captureEvidence !== undefined
        && captureEvidence.graph === moduleGraph,
    );
    sequence.push(`${lane}_capture_returned`);
    const dataUrls = moduleGraph.map(({ data_url: value }) => value);
    if (hooks.afterLaneCapture !== null) {
      await hooks.afterLaneCapture({
        lane,
        invocation_root: invocationRootReceipt(invocationRoot),
        module_graph: moduleGraph,
      });
      sequence.push(`${lane}_capture_hook_returned`);
    }
    await revalidateInvocationRoot(invocationRoot);
    sequence.push(`${lane}_invocation_root_revalidated`);
    const request = buildRequest(
      packageRoot,
      archiveId,
      lane,
      nonce,
      moduleGraph,
      hooks.controllerFailureLane === lane,
    );
    const requestBytes = Buffer.from(`${JSON.stringify(request)}\n`);
    ensure(requestBytes.length <= MAX_CANONICAL_REQUEST_BYTES);
    const processResult = await runMemoryControllerTransportForContract({
      executable: process.execPath,
      argv: ['--input-type=module', '--eval', controller.bootstrap],
      cwd: packageRoot,
      env: controllerEnvironment(packageRoot, invocationRoot.path),
      request_bytes: requestBytes,
      timeout_ms: CONTROLLER_TIMEOUT_MS,
      max_output_bytes: MAX_CONTROLLER_OUTPUT_BYTES,
    });
    sequence.push(`${lane}_controller_spawned`);
    ensure(
      Buffer.isBuffer(processResult.stdout)
        && Buffer.isBuffer(processResult.stderr)
        && processResult.stderr.length === 0
        && Number.isSafeInteger(processResult.pid),
    );
    const response = verifyMemoryAuthorityControllerResponseForContract(
      processResult.stdout,
      request,
      invocationRoot.path,
    );
    sequence.push(`${lane}_response_validated`);
    ensure(
      response.replay_execution.root_absent_after_return === true
        && await pathIsAbsent(response.replay_execution.temporary_root),
    );
    sequence.push(`${lane}_replay_root_absent`);
    laneResult = {
      lane,
      nonce,
      controller_pid: processResult.pid,
      invocation_root: invocationRootReceipt(invocationRoot),
      replay_root: {
        path: response.replay_execution.temporary_root,
        requested_mode: response.replay_execution.requested_mode,
        actual_mode: response.replay_execution.actual_mode,
        root_absent_after_return: true,
      },
      replay: {
        counts: response.replay_execution.counts,
        passing_subtests: response.replay_execution.passing_subtests,
        failing_subtests: response.replay_execution.failing_subtests,
      },
      memory_graph_execution: response.memory_graph_execution,
      capture_token: captureEvidence.token,
      capture_graph: captureEvidence.graph,
      request,
      request_sha256: sha256(requestBytes),
      response,
      response_bytes: processResult.stdout,
      original_buffers: captureEvidence.original_buffers,
      executed_buffers: captureEvidence.executed_buffers,
      data_urls: dataUrls,
    };
  } finally {
    await rm(invocationRoot.path, { recursive: true, force: true });
    ensure(await pathIsAbsent(invocationRoot.path));
    sequence.push(`${lane}_invocation_root_absent`);
  }
  laneResult.invocation_root.root_absent_after_return = true;
  return laneResult;
}

function publicLaneReceipt(laneResult) {
  return {
    lane: laneResult.lane,
    nonce: laneResult.nonce,
    controller_pid: laneResult.controller_pid,
    invocation_root: laneResult.invocation_root,
    replay_root: laneResult.replay_root,
    replay: laneResult.replay,
    memory_graph_execution: laneResult.memory_graph_execution,
    request_sha256: laneResult.request_sha256,
  };
}

function detachedDeepFreeze(value) {
  if (value === null || typeof value !== 'object') return value;
  const detached = Array.isArray(value) ? [] : {};
  for (const key of Reflect.ownKeys(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    ensure(
      descriptor !== undefined
        && Object.hasOwn(descriptor, 'value')
        && typeof key === 'string',
    );
    detached[key] = detachedDeepFreeze(descriptor.value);
  }
  return Object.freeze(detached);
}

async function replayPrepared(packageRoot, archiveId, hooksValue) {
  try {
    ensure(typeof packageRoot === 'string' && path.isAbsolute(packageRoot));
    const physicalRoot = await realpath(packageRoot);
    ensure(physicalRoot === packageRoot);
    ensure([
      'v35-production-red',
      'v36-own-key-red',
      'v37-fixed-error-red',
    ].includes(archiveId));
    const hooks = closedHooks(hooksValue);
    const tmpdirBefore = await tmpdirSnapshot();
    const predecessor = await verifyPredecessor(physicalRoot);
    const controller = await verifiedControllerEval(physicalRoot);
    const sequence = [];
    const session = randomBytes(8).toString('hex');

    const nonceA = randomBytes(16).toString('hex');
    sequence.push('lane_a_nonce_generated');
    const laneA = await runLane({
      packageRoot: physicalRoot,
      archiveId,
      lane: 'lane_a',
      nonce: nonceA,
      session,
      controller,
      hooks,
      sequence,
    });
    const beforeBEntries = (await readdir(NORMAL_TEMP_ROOT)).filter(
      (entry) => entry.startsWith(`ai-sdlc-v47-invocation-lane_b-${session}-`),
    );
    const observation = {
      lane_a_invocation_root_absent: await pathIsAbsent(
        laneA.invocation_root.path,
      ),
      lane_b_artifacts: beforeBEntries,
    };
    ensure(
      observation.lane_a_invocation_root_absent
        && observation.lane_b_artifacts.length === 0,
    );
    if (hooks.beforeLaneBNonce !== null) {
      await hooks.beforeLaneBNonce(observation);
    }
    sequence.push('pre_b_observer_returned');

    const nonceB = randomBytes(16).toString('hex');
    sequence.push('lane_b_nonce_generated');
    const laneB = await runLane({
      packageRoot: physicalRoot,
      archiveId,
      lane: 'lane_b',
      nonce: nonceB,
      session,
      controller,
      hooks,
      sequence,
    });
    let collisionRejected = false;
    try {
      verifyMemoryAuthorityControllerResponseForContract(
        laneA.response_bytes,
        laneB.request,
        laneB.invocation_root.path,
      );
    } catch {
      collisionRejected = true;
    }
    ensure(collisionRejected);

    const tmpdirAfter = await tmpdirSnapshot();
    ensure(JSON.stringify(tmpdirAfter) === JSON.stringify(tmpdirBefore));
    const independence = {
      nonce_distinct: laneA.nonce !== laneB.nonce,
      controller_process_distinct:
        laneA.controller_pid !== laneB.controller_pid,
      request_object_distinct: laneA.request !== laneB.request,
      receipt_object_distinct:
        laneA.memory_graph_execution !== laneB.memory_graph_execution,
      original_buffer_objects_distinct: laneA.original_buffers.every(
        (buffer, index) => buffer !== laneB.original_buffers[index],
      ),
      executed_buffer_objects_distinct: laneA.executed_buffers.every(
        (buffer, index) => buffer !== laneB.executed_buffers[index],
      ),
      data_url_arrays_distinct: laneA.data_urls !== laneB.data_urls,
      data_url_values_equal:
        JSON.stringify(laneA.data_urls) === JSON.stringify(laneB.data_urls),
      capture_tokens_distinct:
        laneA.capture_token !== laneB.capture_token,
      capture_graph_objects_distinct:
        laneA.capture_graph !== laneB.capture_graph,
      capture_original_buffer_objects_distinct: laneA.original_buffers.every(
        (buffer, index) => buffer !== laneB.original_buffers[index],
      ),
      capture_executed_buffer_objects_distinct: laneA.executed_buffers.every(
        (buffer, index) => buffer !== laneB.executed_buffers[index],
      ),
      lane_a_receipt_rejected_for_lane_b: collisionRejected,
    };
    ensure(Object.values(independence).every(Boolean));
    return detachedDeepFreeze({
      archive_id: archiveId,
      outcome: 'success',
      runtime_version: process.versions.node,
      runtime_exec_path: process.execPath,
      sequence,
      lane_a: publicLaneReceipt(laneA),
      lane_b: publicLaneReceipt(laneB),
      pre_b_observation: observation,
      independence,
      tmpdir: {
        before: tmpdirBefore,
        after: tmpdirAfter,
        unchanged: true,
      },
      predecessor,
      controller: {
        original_sha256: controller.controller_original_sha256,
        executed_sha256: controller.controller_executed_sha256,
        graph_helper_sha256: controller.graph_helper_sha256,
      },
    });
  } catch {
    throw new Error(AUTHORITY_ERROR);
  }
}

export async function replayVerifiedArchivedRedWithMemoryAuthority(
  packageRoot,
  archiveId,
) {
  return replayPrepared(packageRoot, archiveId, undefined);
}

export async function exerciseMemoryAuthorityForContract(
  packageRoot,
  archiveId,
  hooks,
) {
  return replayPrepared(packageRoot, archiveId, hooks);
}
