import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';

import {
  replayVerifiedArchivedRedWithNodeTranscriptFamily,
  runtimeFamilyForVersion,
} from '../../../tests/helpers/writing-ai-requirements-v42-node-transcript-family.mjs';

const packageRoot = process.cwd();
const archiveId = 'v35-production-red';

test('v42 returned runtime metadata must resist a plain callback spoof', async () => {
  const original = Object.getOwnPropertyDescriptor(process.versions, 'node');
  let replay;
  try {
    replay = await replayVerifiedArchivedRedWithNodeTranscriptFamily(
      packageRoot,
      archiveId,
      {
        spawnImpl(executable, args, options) {
          const result = spawnSync(executable, args, options);
          Object.defineProperty(process.versions, 'node', {
            ...original,
            value: '99.1.2',
          });
          return result;
        },
      },
    );
  } finally {
    Object.defineProperty(process.versions, 'node', original);
  }
  assert.equal(replay.runtime_version, original.value);
});

test('v42 must reject an options Proxy without traps or disclosure', async () => {
  const secret = 'V43_OPTIONS_PROXY_SECRET';
  let traps = 0;
  const options = new Proxy({}, {
    getPrototypeOf() {
      traps += 1;
      throw new Error(secret);
    },
  });
  let error;
  try {
    await replayVerifiedArchivedRedWithNodeTranscriptFamily(
      packageRoot,
      archiveId,
      options,
    );
  } catch (caught) {
    error = caught;
  }
  assert.deepEqual(
    {
      traps,
      rejected: error instanceof Error,
      disclosed: error?.message.includes(secret) ?? false,
    },
    {
      traps: 0,
      rejected: true,
      disclosed: false,
    },
  );
});

test('v42 must reject a function Proxy without applying its trap', async () => {
  let traps = 0;
  const spawnImpl = new Proxy(spawnSync, {
    apply(target, thisArgument, argumentsList) {
      traps += 1;
      return Reflect.apply(target, thisArgument, argumentsList);
    },
  });
  await replayVerifiedArchivedRedWithNodeTranscriptFamily(
    packageRoot,
    archiveId,
    { spawnImpl },
  );
  assert.equal(traps, 0);
});

test('v42 must reject empty SemVer prerelease identifiers', () => {
  assert.throws(
    () => runtimeFamilyForVersion('20.0.0-..'),
    /Node version is invalid/,
  );
});
