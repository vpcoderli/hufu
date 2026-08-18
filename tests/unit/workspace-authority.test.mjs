import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import {
  assertWorkspaceAuthority,
  createWorkspaceAuthority,
} from '../../lib/workspace-authority.mjs';

test('workspace authority binds every Plan-authorized path at materialization', async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'workspace-authority-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, 'src'), { recursive: true });
  await writeFile(path.join(root, 'src', 'existing.mjs'), 'initial bytes\n');

  const authority = await createWorkspaceAuthority({
    root,
    authorizedPaths: ['src/new.mjs', 'src/existing.mjs'],
  });

  assert.deepEqual(Object.keys(authority), [
    'authority_version',
    'authorized_paths',
    'authorized_sources_initial',
    'protected_tree_sha256',
    'protected_entry_count',
  ]);
  assert.deepEqual(authority.authorized_sources_initial, [
    {
      path: 'src/existing.mjs',
      state: 'present',
      sha256: authority.authorized_sources_initial[0].sha256,
    },
    { path: 'src/new.mjs', state: 'absent', sha256: null },
  ]);
  assert.match(
    authority.authorized_sources_initial[0].sha256,
    /^sha256:[a-f0-9]{64}$/,
  );
  assert.doesNotThrow(() => assertWorkspaceAuthority(
    authority,
    ['src/existing.mjs', 'src/new.mjs'],
  ));
});

test('workspace authority rejects protected symlinks instead of hashing link text', async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'workspace-authority-'));
  const outside = await mkdtemp(path.join(os.tmpdir(), 'workspace-outside-'));
  t.after(() => Promise.all([
    rm(root, { recursive: true, force: true }),
    rm(outside, { recursive: true, force: true }),
  ]));
  await mkdir(path.join(root, 'src'), { recursive: true });
  await writeFile(path.join(root, 'src', 'authorized.mjs'), 'export const ok = false;\n');
  await writeFile(path.join(outside, 'target.txt'), 'outside secret\n');
  await symlink(path.join(outside, 'target.txt'), path.join(root, 'vendor-link'));

  await assert.rejects(
    createWorkspaceAuthority({
      root,
      authorizedPaths: ['src/authorized.mjs'],
    }),
    /symlink.*forbidden|symbolic link.*forbidden/i,
  );
});
