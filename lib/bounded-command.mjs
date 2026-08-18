import { spawn } from 'node:child_process';
import path from 'node:path';

const TERMINATION_GRACE_MS = 5_000;

function positiveInteger(value, label) {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new TypeError(`${label} must be a positive safe integer`);
  }
}

function windowsTaskkillExecutable() {
  const systemRoot = process.env.SystemRoot ?? process.env.WINDIR;
  if (typeof systemRoot !== 'string' || !path.win32.isAbsolute(systemRoot)) {
    throw new Error('Windows process-tree termination requires an absolute SystemRoot');
  }
  return path.win32.join(systemRoot, 'System32', 'taskkill.exe');
}

function terminateProcessTree(child) {
  if (process.platform === 'win32') {
    return new Promise((resolve, reject) => {
      let killer;
      try {
        killer = spawn(
          windowsTaskkillExecutable(),
          ['/PID', String(child.pid), '/T', '/F'],
          {
            env: process.env,
            shell: false,
            windowsHide: true,
            stdio: 'ignore',
          },
        );
      } catch (error) {
        reject(error);
        return;
      }
      killer.once('error', reject);
      killer.once('close', (code, signal) => {
        if (signal !== null || code !== 0) {
          reject(new Error('Windows process-tree termination failed'));
          return;
        }
        resolve();
      });
    });
  }
  return new Promise((resolve, reject) => {
    try {
      process.kill(-child.pid, 'SIGKILL');
      resolve();
    } catch (error) {
      if (error?.code === 'ESRCH') {
        resolve();
        return;
      }
      reject(error);
    }
  });
}

export function runBoundedCommand({
  executable,
  arguments: commandArguments,
  cwd,
  timeoutMs,
  maxOutputBytes,
  label,
}) {
  if (typeof executable !== 'string' || executable.length === 0) {
    throw new TypeError('Bounded command executable must be a nonempty string');
  }
  if (!Array.isArray(commandArguments) || commandArguments.some(
    (argument) => typeof argument !== 'string',
  )) throw new TypeError('Bounded command arguments must be a string array');
  if (typeof cwd !== 'string' || cwd.length === 0) {
    throw new TypeError('Bounded command cwd must be a nonempty string');
  }
  if (typeof label !== 'string' || label.length === 0) {
    throw new TypeError('Bounded command label must be a nonempty string');
  }
  positiveInteger(timeoutMs, 'Bounded command timeoutMs');
  positiveInteger(maxOutputBytes, 'Bounded command maxOutputBytes');

  return new Promise((resolve, reject) => {
    let child;
    let timeoutHandle;
    let terminationHandle;
    let settled = false;
    let closed = false;
    let terminationFinished = false;
    let failure;
    const stdout = [];
    const stderr = [];
    let stdoutBytes = 0;
    let stderrBytes = 0;
    const clearTimer = () => {
      if (timeoutHandle !== undefined) clearTimeout(timeoutHandle);
      if (terminationHandle !== undefined) clearTimeout(terminationHandle);
    };
    const settleFailure = () => {
      if (
        settled
        || failure === undefined
        || !closed
        || !terminationFinished
      ) return;
      settled = true;
      clearTimer();
      reject(failure);
    };
    const fail = (error) => {
      if (settled || failure !== undefined) return;
      failure = error;
      if (timeoutHandle !== undefined) clearTimeout(timeoutHandle);
      if (child === undefined || !Number.isSafeInteger(child.pid)) {
        settled = true;
        clearTimer();
        reject(error);
        return;
      }
      terminationHandle = setTimeout(() => {
        if (settled) return;
        settled = true;
        clearTimer();
        reject(new AggregateError(
          [failure],
          `Command process tree did not terminate: ${label}`,
        ));
      }, TERMINATION_GRACE_MS);
      terminateProcessTree(child).then(
        () => {
          terminationFinished = true;
          settleFailure();
        },
        (terminationError) => {
          failure = new AggregateError(
            [failure, terminationError],
            `Command process-tree termination failed: ${label}`,
          );
          terminationFinished = true;
          settleFailure();
        },
      );
    };
    try {
      child = spawn(executable, commandArguments, {
        cwd,
        env: process.env,
        shell: false,
        windowsHide: true,
        detached: process.platform !== 'win32',
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (error) {
      fail(error);
      return;
    }
    timeoutHandle = setTimeout(() => {
      fail(new Error(`Command timed out: ${label}`));
    }, timeoutMs);
    child.stdout.on('data', (chunk) => {
      if (settled || failure !== undefined) return;
      stdoutBytes += chunk.length;
      if (stdoutBytes > maxOutputBytes) {
        fail(new Error(`Command stdout exceeds limit: ${label}`));
        return;
      }
      stdout.push(chunk);
    });
    child.stderr.on('data', (chunk) => {
      if (settled || failure !== undefined) return;
      stderrBytes += chunk.length;
      if (stderrBytes > maxOutputBytes) {
        fail(new Error(`Command stderr exceeds limit: ${label}`));
        return;
      }
      stderr.push(chunk);
    });
    child.once('error', fail);
    child.once('close', (code, signal) => {
      closed = true;
      if (failure !== undefined) {
        settleFailure();
        return;
      }
      if (settled) return;
      settled = true;
      clearTimer();
      if (signal !== null || !Number.isSafeInteger(code)) {
        reject(new Error(`Command did not exit normally: ${label}`));
        return;
      }
      resolve(Object.freeze({
        exit_code: code,
        stdout: Buffer.concat(stdout),
        stderr: Buffer.concat(stderr),
      }));
    });
  });
}
