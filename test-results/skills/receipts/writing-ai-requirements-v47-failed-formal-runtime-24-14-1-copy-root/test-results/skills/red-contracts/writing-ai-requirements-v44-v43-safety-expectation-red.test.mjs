import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import {
  replayVerifiedArchivedRedWithSemanticProtocol,
} from '../../../tests/helpers/writing-ai-requirements-v43-semantic-protocol.mjs';

const entrypoint =
  'tests/contracts/writing-ai-requirements-v35-production-red.test.mjs';

test('current authority must reject a tree changed after TAP authority', async () => {
  let rejected = false;
  try {
    await replayVerifiedArchivedRedWithSemanticProtocol(
      process.cwd(),
      'v35-production-red',
      {
        spawnImpl(executable, args, options) {
          const result = spawnSync(executable, args, options);
          if (args[1] === '--test-reporter=tap') {
            appendFileSync(
              path.join(options.cwd, ...entrypoint.split('/')),
              '\n// v44 safety expectation RED\n',
              { encoding: 'utf8' },
            );
          }
          return result;
        },
      },
    );
  } catch {
    rejected = true;
  }
  assert.equal(
    rejected,
    true,
    'immutable v43 accepted a copied tree changed between authorities',
  );
});
