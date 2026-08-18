import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { constants as FS_CONSTANTS } from 'node:fs';
import {
  lstat,
  mkdir,
  mkdtemp,
  open,
  readFile,
  realpath,
  rename,
  rm,
  stat,
  symlink,
  writeFile,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const runtimeRecord = JSON.parse(await readFile(path.join(
  packageRoot,
  'test-results/skills/writing-ai-requirements-v29-frozen-runtime.json',
)));

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function sameStableMetadata(left, right) {
  return (
    left.dev === right.dev
    && left.ino === right.ino
    && left.size === right.size
    && Math.abs(left.mtimeMs - right.mtimeMs) <= 0.001
  );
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

async function recordedFile(root, relative) {
  const absolute = path.join(root, relative);
  const [bytes, metadata] = await Promise.all([
    readFile(absolute),
    stat(absolute),
  ]);
  return {
    path: relative,
    sha256: sha256(bytes),
    byte_length: bytes.length,
    mtime_ms: metadata.mtimeMs,
    mtime: metadata.mtime.toISOString(),
  };
}

async function stableReadVerifierBytes(root, record, hooks = {}) {
  const target = path.join(root, record.path);
  let handle;
  try {
    if (!Number.isInteger(FS_CONSTANTS.O_NOFOLLOW)) {
      throw new Error('Frozen verifier stable read failed closed');
    }
    const rootRealPath = await realpath(root);
    const parentRealPath = await realpath(path.dirname(target));
    if (!contained(rootRealPath, parentRealPath)) {
      throw new Error('Frozen verifier stable read failed closed');
    }
    const before = await lstat(target);
    if (!before.isFile() || before.isSymbolicLink()) {
      throw new Error('Frozen verifier stable read failed closed');
    }
    handle = await open(
      target,
      FS_CONSTANTS.O_RDONLY | FS_CONSTANTS.O_NOFOLLOW,
    );
    const opened = await handle.stat();
    if (!opened.isFile() || !sameStableMetadata(before, opened)) {
      throw new Error('Frozen verifier stable read failed closed');
    }
    await hooks.afterOpen?.({ handle, target });
    const bytes = await handle.readFile();
    await hooks.afterRead?.({ handle, target });
    const afterRead = await handle.stat();
    const finalPath = await lstat(target);
    const finalParentRealPath = await realpath(path.dirname(target));
    if (
      !afterRead.isFile()
      || !finalPath.isFile()
      || finalPath.isSymbolicLink()
      || !sameStableMetadata(opened, afterRead)
      || !sameStableMetadata(afterRead, finalPath)
      || parentRealPath !== finalParentRealPath
      || !contained(rootRealPath, finalParentRealPath)
      || sha256(bytes) !== record.sha256
      || bytes.length !== record.byte_length
      || afterRead.mtime.toISOString() !== record.mtime
      || Math.abs(afterRead.mtimeMs - record.mtime_ms) > 0.001
    ) {
      throw new Error('Frozen verifier stable read failed closed');
    }
    await handle.close();
    handle = undefined;
    return bytes;
  } catch {
    throw new Error('Frozen verifier stable read failed closed');
  } finally {
    await handle?.close().catch(() => {});
  }
}

async function loadVerifier(root, record, hooks = {}) {
  const bytes = await stableReadVerifierBytes(root, record, hooks);
  await hooks.afterVerification?.({ bytes });
  return import(`data:text/javascript;base64,${bytes.toString('base64')}`);
}

async function exactVerifierFixture(t) {
  const root = await mkdtemp(path.join(
    os.tmpdir(),
    'ai-sdlc-v29-exact-verifier-',
  ));
  t.after(() => rm(root, { recursive: true, force: true }));
  const relative = runtimeRecord.replay_verifier.path;
  const target = path.join(root, relative);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(
    target,
    await readFile(path.join(packageRoot, relative)),
  );
  return {
    record: await recordedFile(root, relative),
    root,
    target,
  };
}

async function isolatedReplayFixture(t) {
  const root = await mkdtemp(path.join(
    os.tmpdir(),
    'ai-sdlc-v29-hostile-decoy-',
  ));
  t.after(() => rm(root, { recursive: true, force: true }));
  const frozenInputs = {};
  for (const [key, sourceRecord] of Object.entries(
    runtimeRecord.frozen_inputs,
  )) {
    const target = path.join(root, sourceRecord.path);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(
      target,
      await readFile(path.join(packageRoot, sourceRecord.path)),
    );
    frozenInputs[key] = await recordedFile(root, sourceRecord.path);
  }
  const verifierTarget = path.join(
    root,
    runtimeRecord.replay_verifier.path,
  );
  await writeFile(
    verifierTarget,
    await readFile(path.join(
      packageRoot,
      runtimeRecord.replay_verifier.path,
    )),
  );
  const replayVerifier = await recordedFile(
    root,
    runtimeRecord.replay_verifier.path,
  );
  const decoy = path.join(
    root,
    'tests/helpers/frozen-requirements-runtime.mjs',
  );
  await mkdir(path.dirname(decoy), { recursive: true });
  await writeFile(decoy, [
    'globalThis.__V29_HOSTILE_DECOY_LOADED__ = true;',
    'throw new Error("hostile mutable helper decoy must not load");',
    '',
  ].join('\n'));
  return { frozenInputs, replayVerifier, root };
}

test('v29 exact verifier is O_NOFOLLOW stable-read and data-URL imported', async () => {
  const bytes = await stableReadVerifierBytes(
    packageRoot,
    runtimeRecord.replay_verifier,
  );
  assert.equal(sha256(bytes), runtimeRecord.replay_verifier.sha256);
  assert.equal(bytes.length, runtimeRecord.replay_verifier.byte_length);
  assert.equal(
    /(?:from\s*|import\s*)['"](?:\.{1,2}\/)/u.test(bytes.toString('utf8')),
    false,
  );
  const verifier = await import(
    `data:text/javascript;base64,${bytes.toString('base64')}`
  );
  assert.equal(verifier.frozenRequirementsExecutionPolicy(29).version, 29);
});

test('v29 imports verified exact Buffer after verifier path replacement', async (t) => {
  const fixture = await exactVerifierFixture(t);
  const verifier = await loadVerifier(fixture.root, fixture.record, {
    async afterVerification() {
      const replacement = `${fixture.target}.replacement`;
      await writeFile(
        replacement,
        'throw new Error("replacement verifier loaded");\n',
      );
      await rename(replacement, fixture.target);
    },
  });
  assert.equal(verifier.frozenRequirementsExecutionPolicy(29).version, 29);
});

test('v29 rejects verifier path replacement between open and descriptor read', async (t) => {
  const fixture = await exactVerifierFixture(t);
  await assert.rejects(
    () => loadVerifier(fixture.root, fixture.record, {
      async afterOpen() {
        const replacement = `${fixture.target}.replacement`;
        await writeFile(
          replacement,
          'throw new Error("TOCTOU replacement verifier loaded");\n',
        );
        await rename(replacement, fixture.target);
      },
    }),
    /stable read failed closed/,
  );
});

test('v29 rejects descriptor-time verifier mutation after read', async (t) => {
  const fixture = await exactVerifierFixture(t);
  await assert.rejects(
    () => loadVerifier(fixture.root, fixture.record, {
      async afterRead({ handle }) {
        await handle.truncate(fixture.record.byte_length - 1);
      },
    }),
    /stable read failed closed/,
  );
});

test('v29 O_NOFOLLOW loader rejects a final verifier symlink', async (t) => {
  const fixture = await exactVerifierFixture(t);
  const real = `${fixture.target}.real`;
  await rename(fixture.target, real);
  await symlink(real, fixture.target);
  await assert.rejects(
    () => loadVerifier(fixture.root, fixture.record),
    /stable read failed closed/,
  );
});

test('v29 exact verifier ignores a hostile mutable-helper decoy', async (t) => {
  const fixture = await isolatedReplayFixture(t);
  delete globalThis.__V29_HOSTILE_DECOY_LOADED__;
  t.after(() => {
    delete globalThis.__V29_HOSTILE_DECOY_LOADED__;
  });
  const verifier = await loadVerifier(
    fixture.root,
    fixture.replayVerifier,
  );
  const runtime = await verifier.frozenRequirementsRuntime(
    fixture.root,
    29,
    fixture.frozenInputs,
  );
  t.after(() => rm(runtime.root, { recursive: true, force: true }));
  assert.equal(globalThis.__V29_HOSTILE_DECOY_LOADED__, undefined);
  assert.equal(runtime.closure.length, 8);
  assert.equal(
    verifier.frozenRequirementsExecutionPolicy(28),
    undefined,
  );
});
