import assert from 'node:assert/strict';
import { readFile, realpath } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';

import semanticReporter from '../../../tests/helpers/writing-ai-requirements-v45-semantic-reporter.mjs';
import {
  replayVerifiedArchivedRedWithControllerIsolation,
} from '../../../tests/helpers/writing-ai-requirements-v45-controller-isolation.mjs';

const PACKAGE_ROOT = await realpath(process.cwd());

async function* events(values) {
  yield* values;
}

test('v45 controller executes no helper imported from the live package path', async () => {
  const source = await readFile(path.join(
    PACKAGE_ROOT,
    'tests/helpers/writing-ai-requirements-v45-lane-controller.mjs',
  ), 'utf8');
  const liveImports = [
    'writing-ai-requirements-v39-sealed-child-environment.mjs',
    'writing-ai-requirements-v44-copied-tree.mjs',
    'writing-ai-requirements-v44-isolated-semantic-protocol.mjs',
  ].filter((name) => {
    const position = source.indexOf(name);
    return position !== -1
      && source.slice(Math.max(0, position - 160), position)
        .includes('request.package_root');
  });
  assert.deepEqual(liveImports, []);
});

test('v45 reporter accepts cancelled count and removes the exact terminal suffix', async () => {
  const input = [{
    type: 'test:fail',
    data: {
      name: 'cancelled before start',
      details: {
        error: {
          failureType: 'cancelledByParent',
        },
      },
    },
  }, ...[
    'tests 1',
    'suites 0',
    'pass 0',
    'fail 0',
    'cancelled 1',
    'skipped 0',
    'todo 0',
    'duration_ms 1',
  ].map((message) => ({
    type: 'test:diagnostic',
    data: { message },
  }))];
  const output = [];
  for await (const record of semanticReporter(events(input))) {
    output.push(record);
  }
  assert.deepEqual(output, [
    `${JSON.stringify({
      type: 'test:fail',
      name: 'cancelled before start',
      skip: false,
      todo: false,
      failure_type: 'cancelledByParent',
      error_code: null,
      error_name: null,
    })}\n`,
  ]);
});

test('v45 public Proxy rejection invokes no reflective trap', async () => {
  const calls = {
    getPrototypeOf: 0,
    ownKeys: 0,
    getOwnPropertyDescriptor: 0,
    get: 0,
  };
  const target = { snapshotRoot: PACKAGE_ROOT };
  const proxy = new Proxy(target, {
    getPrototypeOf(value) {
      calls.getPrototypeOf += 1;
      return Reflect.getPrototypeOf(value);
    },
    ownKeys(value) {
      calls.ownKeys += 1;
      return Reflect.ownKeys(value);
    },
    getOwnPropertyDescriptor(value, key) {
      calls.getOwnPropertyDescriptor += 1;
      return Reflect.getOwnPropertyDescriptor(value, key);
    },
    get(value, key, receiver) {
      calls.get += 1;
      return Reflect.get(value, key, receiver);
    },
  });
  await assert.rejects(
    replayVerifiedArchivedRedWithControllerIsolation(
      PACKAGE_ROOT,
      'v35-production-red',
      proxy,
    ),
    /^Error: replay options are invalid$/,
  );
  assert.deepEqual(calls, {
    getPrototypeOf: 0,
    ownKeys: 0,
    getOwnPropertyDescriptor: 0,
    get: 0,
  });
});
