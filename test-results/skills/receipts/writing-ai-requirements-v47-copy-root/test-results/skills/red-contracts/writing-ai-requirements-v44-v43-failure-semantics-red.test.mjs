import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  mkdtemp,
  rm,
  writeFile,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import {
  SEMANTIC_REPORTER_DATA_URL,
} from '../../../tests/helpers/writing-ai-requirements-v43-semantic-protocol.mjs';

const INSPECTION_REPORTER_SOURCE = [
  'export default async function* inspect(events) {',
  '  for await (const event of events) {',
  "    if (event.type === 'test:fail') {",
  '      const failure = event.data.details?.error;',
  '      const cause = failure?.cause;',
  '      yield JSON.stringify({',
  '        type: event.type,',
  '        name: event.data.name,',
  '        skip: Boolean(event.data.skip),',
  '        todo: Boolean(event.data.todo),',
  '        failure_type: failure?.failureType ?? null,',
  '        error_code: cause?.code ?? failure?.code ?? null,',
  '        error_name: cause?.name ?? failure?.name ?? null,',
  "      }) + '\\n';",
  "    } else if (event.type === 'test:diagnostic') {",
  '      yield JSON.stringify({',
  '        type: event.type,',
  '        message: String(event.data.message),',
  "      }) + '\\n';",
  '    }',
  '  }',
  '}',
  '',
].join('\n');

const INSPECTION_REPORTER_URL =
  `data:text/javascript;charset=utf-8,${
    encodeURIComponent(INSPECTION_REPORTER_SOURCE)
  }`;

const ASSERTION_FIXTURE = [
  "import assert from 'node:assert/strict';",
  "import test from 'node:test';",
  "test('same failure', () => assert.equal(1, 2));",
  '',
].join('\n');

const CANCELLED_FIXTURE = [
  "import test from 'node:test';",
  "test('parent', async (t) => {",
  "  t.diagnostic('V44_USER_DIAGNOSTIC');",
  "  t.test('same failure', async () => {",
  '    await new Promise((resolve) => setTimeout(resolve, 50));',
  '  });',
  "  throw new Error('parent abort');",
  '});',
  '',
].join('\n');

function sha256(value) {
  return `sha256:${createHash('sha256').update(value).digest('hex')}`;
}

function captureFixture(cwd, filename) {
  const result = spawnSync(
    process.execPath,
    [
      '--test',
      `--test-reporter=${INSPECTION_REPORTER_URL}`,
      filename,
    ],
    {
      cwd,
      encoding: 'utf8',
      env: {
        PATH: path.dirname(process.execPath),
        LANG: 'C',
        LC_ALL: 'C',
        TZ: 'UTC',
        PWD: cwd,
      },
      timeout: 10_000,
      maxBuffer: 3 * 1024 * 1024,
      windowsHide: true,
    },
  );
  assert.equal(result.error, undefined);
  assert.equal(result.signal, null);
  assert.equal(result.status, 1);
  assert.equal(result.stderr, '');
  return result.stdout.trimEnd().split('\n').map(JSON.parse);
}

async function immutableV43Bytes(records) {
  const { default: reporter } = await import(SEMANTIC_REPORTER_DATA_URL);
  async function* events() {
    for (const record of records) {
      yield {
        type: record.type,
        data: {
          name: record.name,
          skip: record.skip,
          todo: record.todo,
          message: record.message,
          details: {
            error: {
              failureType: record.failure_type,
              code: record.error_code,
              name: record.error_name,
            },
          },
        },
      };
    }
  }
  let bytes = '';
  for await (const chunk of reporter(events())) bytes += chunk;
  return bytes;
}

test('v43 accepts indistinguishable assertion and parent-cancel bytes', async () => {
  const temporaryRoot = await mkdtemp(
    path.join(os.tmpdir(), 'ai-sdlc-v44-failure-red-'),
  );
  try {
    await writeFile(
      path.join(temporaryRoot, 'assertion.test.mjs'),
      ASSERTION_FIXTURE,
      { flag: 'wx' },
    );
    await writeFile(
      path.join(temporaryRoot, 'cancelled.test.mjs'),
      CANCELLED_FIXTURE,
      { flag: 'wx' },
    );

    const assertionEvents = captureFixture(
      temporaryRoot,
      'assertion.test.mjs',
    );
    const cancelledEvents = captureFixture(
      temporaryRoot,
      'cancelled.test.mjs',
    );
    const assertion = assertionEvents.find(
      ({ type, name }) => type === 'test:fail' && name === 'same failure',
    );
    const cancelled = cancelledEvents.find(
      ({ type, name }) => type === 'test:fail' && name === 'same failure',
    );
    const diagnostic = cancelledEvents.find(
      ({ type, message }) => (
        type === 'test:diagnostic'
        && message === 'V44_USER_DIAGNOSTIC'
      ),
    );

    assert.deepEqual(
      {
        failure_type: assertion.failure_type,
        error_code: assertion.error_code,
        error_name: assertion.error_name,
      },
      {
        failure_type: 'testCodeFailure',
        error_code: 'ERR_ASSERTION',
        error_name: 'AssertionError',
      },
    );
    assert.equal(cancelled.failure_type, 'cancelledByParent');
    assert.ok(diagnostic);

    const assertionBytes = await immutableV43Bytes([assertion]);
    const cancelledBytes = await immutableV43Bytes([
      cancelled,
      diagnostic,
    ]);
    assert.equal(assertionBytes, cancelledBytes);
    assert.equal(
      assertionBytes,
      '{"type":"test:fail","name":"same failure","skip":false,'
        + '"todo":false}\n',
    );
    assert.doesNotMatch(
      assertionBytes,
      /failure_type|error_code|error_name|V44_USER_DIAGNOSTIC/,
    );

    console.log(`V44_FAILURE_SEMANTICS_RED ${JSON.stringify({
      runtime_version: process.versions.node,
      assertion,
      cancelled,
      diagnostic,
      v43_bytes: assertionBytes,
      v43_bytes_sha256: sha256(assertionBytes),
      v43_bytes_identical: assertionBytes === cancelledBytes,
    })}`);
  } finally {
    await rm(temporaryRoot, { recursive: true, force: true });
  }
});
