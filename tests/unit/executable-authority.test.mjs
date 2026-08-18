import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fsPromises from 'node:fs/promises';
import {
  chmod,
  mkdtemp,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import {
  assertExecutableAuthorityReceipt,
  issueExecutableAuthority,
  revalidateExecutableAuthorityReceipt,
  resolveExecutableObservation,
} from '../../lib/executable-authority.mjs';

const observedEntry = () => ({
  source_id: 'SRC-000001',
  executable: process.execPath,
});

test('issues an authentic closed receipt only after observing an executable', async () => {
  const entries = [observedEntry()];
  const receipt = await issueExecutableAuthority({ entries });

  assert.deepEqual(Object.keys(receipt), [
    'authority_version', 'status', 'reason_code', 'entries',
  ]);
  assert.deepEqual(receipt, {
    authority_version: 'ai-sdlc/executable-authority/1',
    status: 'ready',
    reason_code: null,
    entries,
  });
  assert.deepEqual(Object.keys(receipt.entries[0]), [
    'source_id', 'executable',
  ]);
  assert.equal(Object.isFrozen(receipt), true);
  assert.equal(Object.isFrozen(receipt.entries), true);
  assert.equal(Object.isFrozen(receipt.entries[0]), true);
  assert.equal(
    assertExecutableAuthorityReceipt(receipt, entries),
    receipt,
  );
  assert.deepEqual(
    resolveExecutableObservation(receipt, observedEntry()),
    observedEntry(),
  );
});

test('rejects nonexistent and non-executable absolute files without issuing authority', async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ai-sdlc-executable-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const missing = path.join(root, 'missing-runtime');
  await assert.rejects(
    issueExecutableAuthority({
      entries: [{ source_id: 'SRC-000001', executable: missing }],
    }),
    /executable|observe|stat|access|exist/i,
  );

  const nonExecutable = path.join(root, 'not-executable');
  await writeFile(nonExecutable, '#!/bin/sh\nexit 0\n');
  await chmod(nonExecutable, 0o600);
  await assert.rejects(
    issueExecutableAuthority({
      entries: [{ source_id: 'SRC-000001', executable: nonExecutable }],
    }),
    /executable|permission|access/i,
  );
});

test('rejects an executable path replaced between permission and identity observations', async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ai-sdlc-executable-swap-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const executable = path.join(root, 'runtime');
  const replacement = path.join(root, 'replacement');
  await writeFile(executable, '#!/bin/sh\nexit 0\n');
  await writeFile(replacement, '#!/bin/sh\nexit 1\n');
  await chmod(executable, 0o700);
  await chmod(replacement, 0o700);

  const originalOpen = fsPromises.open;
  t.mock.method(fsPromises, 'open', async (...args) => {
    const handle = await originalOpen(...args);
    await fsPromises.rename(replacement, executable);
    return handle;
  });
  const swapObservedAuthority = await import(
    `../../lib/executable-authority.mjs?swap-observation=${Date.now()}`
  );

  await assert.rejects(
    swapObservedAuthority.issueExecutableAuthority({
      entries: [{ source_id: 'SRC-000001', executable }],
    }),
    /executable|identity|metadata|changed|replace|authority/i,
  );
});

test('rejects ABA permission substitution even when path identity is restored', async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ai-sdlc-executable-aba-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const deniedRoot = path.join(root, 'denied');
  const allowedRoot = path.join(root, 'allowed');
  const selectedRoot = path.join(root, 'selected');
  await fsPromises.mkdir(deniedRoot);
  await fsPromises.mkdir(allowedRoot);
  const executable = path.join(selectedRoot, 'runtime');
  const deniedExecutable = path.join(deniedRoot, 'runtime');
  const allowedExecutable = path.join(allowedRoot, 'runtime');
  await writeFile(deniedExecutable, '#!/bin/sh\nexit 0\n');
  await writeFile(allowedExecutable, '#!/bin/sh\nexit 1\n');
  await chmod(deniedExecutable, 0o600);
  await chmod(allowedExecutable, 0o700);
  await symlink(deniedRoot, selectedRoot, 'dir');

  const originalAccess = fsPromises.access;
  t.mock.method(fsPromises, 'access', async (...args) => {
    await fsPromises.unlink(selectedRoot);
    await symlink(allowedRoot, selectedRoot, 'dir');
    try {
      await originalAccess(...args);
    } finally {
      await fsPromises.unlink(selectedRoot);
      await symlink(deniedRoot, selectedRoot, 'dir');
    }
  });
  const abaObservedAuthority = await import(
    `../../lib/executable-authority.mjs?aba-observation=${Date.now()}`
  );

  await assert.rejects(
    abaObservedAuthority.issueExecutableAuthority({
      entries: [{ source_id: 'SRC-000001', executable }],
    }),
    /executable|permission|access|authority/i,
  );
});

test('rejects an executable identity denied by the operating-system ACL', {
  skip: process.platform !== 'darwin',
}, async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ai-sdlc-executable-acl-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const executable = path.join(root, 'runtime');
  await writeFile(executable, '#!/bin/sh\nexit 0\n');
  await chmod(executable, 0o700);
  const user = spawnSync('/usr/bin/id', ['-un'], { encoding: 'utf8' });
  assert.equal(user.status, 0, user.stderr);
  const denied = spawnSync('/bin/chmod', [
    '+a',
    `user:${user.stdout.trim()} deny execute`,
    executable,
  ], { encoding: 'utf8' });
  assert.equal(denied.status, 0, denied.stderr);
  await assert.rejects(
    issueExecutableAuthority({
      entries: [{ source_id: 'SRC-000001', executable }],
    }),
    /executable|permission|access|authority/i,
  );
});

test('rejects forged receipts even when every public field is identical', async () => {
  const entries = [observedEntry()];
  const authentic = await issueExecutableAuthority({ entries });
  const forged = structuredClone(authentic);

  assert.throws(
    () => assertExecutableAuthorityReceipt(forged, entries),
    /authentic|authority|receipt/i,
  );
  assert.throws(
    () => resolveExecutableObservation(forged, observedEntry()),
    /authentic|authority|receipt/i,
  );
});

test('revalidation rejects executable permission or identity drift after issuance', async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ai-sdlc-executable-revalidate-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const executable = path.join(await fsPromises.realpath(root), 'runtime');
  await writeFile(executable, '#!/bin/sh\nexit 0\n');
  await chmod(executable, 0o700);
  const receipt = await issueExecutableAuthority({
    entries: [{ source_id: 'SRC-000001', executable }],
  });
  await chmod(executable, 0o600);
  await assert.rejects(
    revalidateExecutableAuthorityReceipt(receipt),
    /executable|identity|metadata|permission|access|authority/i,
  );
});

test('fails closed on request, entry, identity, path, and exact-set confusion', async () => {
  await assert.rejects(
    issueExecutableAuthority({ entries: [observedEntry()], extra: true }),
    /closed shape|request/i,
  );
  await assert.rejects(
    issueExecutableAuthority({
      entries: [{ ...observedEntry(), extra: true }],
    }),
    /closed shape|entry/i,
  );
  await assert.rejects(
    issueExecutableAuthority({
      entries: [{ source_id: 'SRC-000001', path: process.execPath }],
    }),
    /closed shape|entry/i,
  );
  await assert.rejects(
    issueExecutableAuthority({
      entries: [{ source_id: 'SRC-1', executable: process.execPath }],
    }),
    /source_id|identity/i,
  );
  await assert.rejects(
    issueExecutableAuthority({
      entries: [{ source_id: 'SRC-000001', executable: 'node' }],
    }),
    /absolute|path/i,
  );

  const receipt = await issueExecutableAuthority({
    entries: [observedEntry()],
  });
  assert.throws(
    () => assertExecutableAuthorityReceipt(receipt, [{
      source_id: 'SRC-000002',
      executable: process.execPath,
    }]),
    /exact|entries|authority/i,
  );
});
