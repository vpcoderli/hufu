import assert from 'node:assert/strict';
import { access } from 'node:fs/promises';
import test from 'node:test';

import {
  replayAllVerifiedArchivedRedsWithNodeTranscriptFamily,
} from '../../../tests/helpers/writing-ai-requirements-v42-node-transcript-family.mjs';

const packageRoot = process.cwd();

function assertAllArchives(results) {
  assert.deepEqual(
    results.map((result) => result.archive_id),
    [
      'v35-production-red',
      'v36-own-key-red',
      'v37-fixed-error-red',
    ],
  );
}

test('v42 must accept the current Node patch under the default root', async () => {
  assertAllArchives(
    await replayAllVerifiedArchivedRedsWithNodeTranscriptFamily(packageRoot),
  );
});

test('v42 must accept the current Node patch under /private/tmp', async () => {
  await access('/private/tmp');
  const previous = process.env.TMPDIR;
  process.env.TMPDIR = '/private/tmp';
  try {
    assertAllArchives(
      await replayAllVerifiedArchivedRedsWithNodeTranscriptFamily(packageRoot),
    );
  } finally {
    if (previous === undefined) {
      delete process.env.TMPDIR;
    } else {
      process.env.TMPDIR = previous;
    }
  }
});
