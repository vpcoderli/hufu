import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  appendFileSync,
  existsSync,
  readFileSync,
} from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import {
  replayVerifiedArchivedRedWithSemanticProtocol,
} from '../../../tests/helpers/writing-ai-requirements-v43-semantic-protocol.mjs';

const packageRoot = process.cwd();
const archiveId = 'v35-production-red';
const entrypoint =
  'tests/contracts/writing-ai-requirements-v35-production-red.test.mjs';
const mutation = '\n// v44 genuine RED: changed after TAP authority\n';

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

test('v43 accepts an entrypoint changed after TAP authority', async () => {
  const calls = [];
  let copiedRoot;
  let beforeSha256;
  let afterSha256;

  const replay = await replayVerifiedArchivedRedWithSemanticProtocol(
    packageRoot,
    archiveId,
    {
      spawnImpl(executable, args, options) {
        calls.push(
          args[1] === '--test-reporter=tap' ? 'tap' : 'semantic',
        );
        const result = spawnSync(executable, args, options);
        if (args[1] === '--test-reporter=tap') {
          copiedRoot = options.cwd;
          const target = path.join(
            copiedRoot,
            ...entrypoint.split('/'),
          );
          beforeSha256 = sha256(readFileSync(target));
          appendFileSync(target, mutation, { encoding: 'utf8' });
          afterSha256 = sha256(readFileSync(target));
        }
        return result;
      },
    },
  );

  assert.deepEqual(calls, ['tap', 'semantic']);
  assert.equal(replay.tap_child_calls, 1);
  assert.equal(replay.protocol_child_calls, 1);
  assert.notEqual(beforeSha256, afterSha256);
  assert.equal(
    replay.semantic_protocol.sha256,
    'sha256:7242e2067d5274c9c547fa81ee77d3088c1317980508df4e12bca5aefcd9af22',
  );
  assert.equal(existsSync(copiedRoot), false);

  console.log(`V44_SHARED_ROOT_RED ${JSON.stringify({
    runtime_version: process.versions.node,
    archive_id: archiveId,
    calls,
    mutation,
    before_sha256: beforeSha256,
    after_sha256: afterSha256,
    accepted_protocol_sha256: replay.semantic_protocol.sha256,
    copied_root_absent_after_replay: !existsSync(copiedRoot),
  })}`);
});
