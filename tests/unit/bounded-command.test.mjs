import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { runBoundedCommand } from '../../lib/bounded-command.mjs';

test('bounded command captures exact streams and exit status', async () => {
  const result = await runBoundedCommand({
    executable: process.execPath,
    arguments: ['-e', "process.stdout.write('out'); process.stderr.write('err')"],
    cwd: process.cwd(),
    timeoutMs: 1_000,
    maxOutputBytes: 1024,
    label: 'unit-success',
  });
  assert.equal(result.exit_code, 0);
  assert.equal(result.stdout.toString('utf8'), 'out');
  assert.equal(result.stderr.toString('utf8'), 'err');
});

test('bounded command hard-kills a SIGTERM-resistant process group', async () => {
  const source = [
    "const { spawn } = require('node:child_process');",
    "process.on('SIGTERM', () => {});",
    "spawn(process.execPath, ['-e', \"process.on('SIGTERM',()=>{});setInterval(()=>{},1000)\"], { stdio: ['ignore', 'inherit', 'inherit'] });",
    'setInterval(() => {}, 1000);',
  ].join('');
  const started = Date.now();
  await assert.rejects(
    () => runBoundedCommand({
      executable: process.execPath,
      arguments: ['-e', source],
      cwd: process.cwd(),
      timeoutMs: 50,
      maxOutputBytes: 1024,
      label: 'unit-timeout',
    }),
    /timed out.*unit-timeout/i,
  );
  assert.ok(Date.now() - started < 2_000, 'timeout must settle independently of SIGTERM');
});

test('bounded command rejects only after the killed process is reaped', {
  skip: process.platform === 'win32',
}, async () => {
  const temporaryRoot = await mkdtemp(path.join(os.tmpdir(), 'hufu-bounded-'));
  const pidPath = path.join(temporaryRoot, 'pid');
  try {
    await assert.rejects(
      () => runBoundedCommand({
        executable: process.execPath,
        arguments: [
          '-e',
          `require('fs').writeFileSync(${JSON.stringify(pidPath)}, String(process.pid)); setInterval(() => {}, 1000)`,
        ],
        cwd: temporaryRoot,
        timeoutMs: 100,
        maxOutputBytes: 1024,
        label: 'unit-reaped',
      }),
      /timed out.*unit-reaped/i,
    );
    const pid = Number(await readFile(pidPath, 'utf8'));
    assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' });
  } finally {
    await rm(temporaryRoot, { recursive: true, force: true });
  }
});

test('bounded command hard-kills output overflow', async () => {
  await assert.rejects(
    () => runBoundedCommand({
      executable: process.execPath,
      arguments: ['-e', "process.stdout.write('x'.repeat(2048)); setInterval(()=>{},1000)"],
      cwd: process.cwd(),
      timeoutMs: 1_000,
      maxOutputBytes: 128,
      label: 'unit-output',
    }),
    /stdout exceeds limit.*unit-output/i,
  );
});

test('Task and delivery command paths share the hard-bounded runner', async () => {
  for (const modulePath of [
    new URL('../../lib/runtime-command.mjs', import.meta.url),
    new URL('../../lib/delivery-transaction.mjs', import.meta.url),
  ]) {
    const source = await readFile(modulePath, 'utf8');
    assert.match(source, /runBoundedCommand/);
    assert.doesNotMatch(source, /spawn\([\s\S]*?timeout:/);
    assert.match(source, /finally\s*\{[\s\S]*?revalidateExecutableAuthorityReceipt/);
  }
});

test('Windows hard termination uses the system tree-kill operation', async () => {
  const source = await readFile(
    new URL('../../lib/bounded-command.mjs', import.meta.url),
    'utf8',
  );
  assert.match(source, /taskkill(?:\.exe)?/i);
  assert.match(source, /['"]\/T['"]/i);
  assert.match(source, /['"]\/F['"]/i);
});
