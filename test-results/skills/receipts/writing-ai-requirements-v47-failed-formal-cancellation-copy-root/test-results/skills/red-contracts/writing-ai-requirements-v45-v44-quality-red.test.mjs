import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  cp,
  mkdtemp,
  readFile,
  rm,
  stat,
  utimes,
  writeFile,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import {
  CAPTURED_EXEC_PATH,
  SEMANTIC_REPORTER_DATA_URL,
  replayVerifiedArchivedRedWithIsolatedSemanticProtocol,
} from '../../../tests/helpers/writing-ai-requirements-v44-isolated-semantic-protocol.mjs';

const packageRoot = process.cwd();
const archiveId = 'v35-production-red';

function strictDescendant(parent, candidate) {
  const relative = path.relative(parent, candidate);
  return relative !== ''
    && relative !== '..'
    && !relative.startsWith(`..${path.sep}`)
    && !path.isAbsolute(relative);
}

async function collectReporter(events) {
  const { default: reporter } = await import(SEMANTIC_REPORTER_DATA_URL);
  async function* stream() {
    for (const event of events) yield event;
  }
  let output = '';
  for await (const chunk of reporter(stream())) output += chunk;
  return output;
}

async function waitForTmpdirChange(originalTmpdir) {
  for (let attempt = 0; attempt < 2_000; attempt += 1) {
    if (os.tmpdir() !== originalTmpdir) return os.tmpdir();
    await new Promise((resolve) => setImmediate(resolve));
  }
  throw new Error('v44 TMPDIR mutation was not observed');
}

test('v44 must not capture and delete unrelated temporary work', async () => {
  const originalTmpdir = os.tmpdir();
  const originalTmpdirValue = process.env.TMPDIR;
  let unrelatedRoot;
  const replayPromise =
    replayVerifiedArchivedRedWithIsolatedSemanticProtocol(
      packageRoot,
      archiveId,
    );
  try {
    const changedTmpdir = await waitForTmpdirChange(originalTmpdir);
    unrelatedRoot = await mkdtemp(path.join(
      changedTmpdir,
      'ai-sdlc-v45-unrelated-',
    ));
    const sentinelPath = path.join(unrelatedRoot, 'sentinel.txt');
    await writeFile(sentinelPath, 'unrelated temporary data\n');
    await replayPromise;
    assert.equal(
      strictDescendant(originalTmpdir, unrelatedRoot),
      true,
    );
    assert.equal(
      await readFile(sentinelPath, 'utf8'),
      'unrelated temporary data\n',
    );
    assert.equal(process.env.TMPDIR, originalTmpdirValue);
  } finally {
    await replayPromise.catch(() => {});
    if (unrelatedRoot !== undefined) {
      await rm(unrelatedRoot, { recursive: true, force: true });
    }
  }
});

test('v44 must preserve user diagnostics that resemble runner summaries', async () => {
  const output = await collectReporter([
    {
      type: 'test:diagnostic',
      data: { message: 'tests 999', nesting: 0, level: 0 },
    },
    {
      type: 'test:diagnostic',
      data: { message: 'duration_ms 1', nesting: 0, level: 0 },
    },
  ]);
  assert.equal(
    output,
    '{"type":"test:diagnostic","message":"tests 999"}\n'
      + '{"type":"test:diagnostic","message":"duration_ms 1"}\n',
  );
});

test('v44 must execute through captured identity during live execPath drift', async () => {
  const descriptor = Object.getOwnPropertyDescriptor(process, 'execPath');
  assert.notEqual(descriptor, undefined);
  try {
    Object.defineProperty(process, 'execPath', {
      ...descriptor,
      value: path.join(os.tmpdir(), 'ai-sdlc-v45-decoy-node'),
    });
    const replay =
      await replayVerifiedArchivedRedWithIsolatedSemanticProtocol(
        packageRoot,
        archiveId,
      );
    assert.equal(replay.runtime_exec_path, CAPTURED_EXEC_PATH);
    assert.equal(replay.lane_a.root_absent_after_return, true);
    assert.equal(replay.lane_b.root_absent_after_return, true);
  } finally {
    Object.defineProperty(process, 'execPath', descriptor);
  }
});

test('v44 copied content must remain valid after mtime-only refresh', async () => {
  const parent = await mkdtemp(path.join(
    os.tmpdir(),
    'ai-sdlc-v45-v44-mtime-red-',
  ));
  const copiedRoot = path.join(parent, 'package');
  try {
    await cp(packageRoot, copiedRoot, {
      recursive: true,
      force: false,
      errorOnExist: true,
    });
    const seal = JSON.parse(await readFile(
      path.join(
        copiedRoot,
        'test-results/skills/'
          + 'writing-ai-requirements-v45-v44-final-seal.json',
      ),
      'utf8',
    ));
    const refreshed = new Date('2040-01-02T03:04:05.000Z');
    for (const record of seal.files) {
      await utimes(
        path.join(copiedRoot, ...record.path.split('/')),
        refreshed,
        refreshed,
      );
    }
    const child = spawnSync(
      CAPTURED_EXEC_PATH,
      [
        '--test',
        '--test-reporter=tap',
        '--test-name-pattern=v44 aggregate binds',
        'tests/contracts/'
          + 'writing-ai-requirements-v44-isolated-semantic-protocol.test.mjs',
      ],
      {
        cwd: copiedRoot,
        encoding: 'utf8',
        env: {
          PATH: path.dirname(CAPTURED_EXEC_PATH),
          LANG: 'C',
          LC_ALL: 'C',
          TZ: 'UTC',
          PWD: copiedRoot,
        },
        timeout: 30_000,
        maxBuffer: 8 * 1024 * 1024,
        windowsHide: true,
      },
    );
    assert.equal(child.error, undefined);
    assert.equal(child.signal, null);
    assert.equal(child.stderr, '');
    assert.equal(child.status, 0, child.stdout);
    assert.match(child.stdout, /# pass 1/);
    assert.match(child.stdout, /# fail 0/);
    assert.equal(await stat(copiedRoot).then(() => true), true);
  } finally {
    await rm(parent, { recursive: true, force: true });
  }
});
