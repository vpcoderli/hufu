import assert from 'node:assert/strict';
import { readFile, realpath } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';

const PACKAGE_ROOT = await realpath(process.cwd());
const CONTRACT_PATH =
  'tests/contracts/'
  + 'writing-ai-requirements-v46-quality-corrections.test.mjs';
const source = await readFile(path.join(PACKAGE_ROOT, CONTRACT_PATH), 'utf8');

const REQUIRED_AUTHORITY_LABELS = Object.freeze([
  'request.top.missing_protocol',
  'request.top.extra_key',
  'request.top.reordered_keys',
  'request.authority.wrong_lane',
  'request.authority.wrong_nonce',
  'request.authority.live_package_root',
  'request.authority.wrong_graph_sha256',
  'request.authority.wrong_manifest_byte_length',
  'request.authority.duplicate_module',
  'request.authority.missing_root',
  'request.authority.extra_key',
  'request.authority.reordered_keys',
  'request.raw.duplicate_authority_snapshot',
  'request.authority.wrong_manifest_sha256',
  ...Array.from(
    { length: 7 },
    (_, index) => `request.authority.module[${index}].wrong_sha256`,
  ),
  ...Array.from(
    { length: 7 },
    (_, index) => `request.authority.module[${index}].wrong_byte_length`,
  ),
  'response.authority.wrong_root',
  'response.authority.wrong_nonce',
  'response.authority.missing_first_module',
  'response.top.reordered_keys',
  'response.top.missing_protocol',
  'response.top.extra_key',
  'response.authority.missing_mode',
  'response.authority.extra_key',
  'response.authority.reordered_keys',
  'response.raw.duplicate_authority_execution',
  'response.authority.wrong_lane',
  'response.authority.wrong_graph_sha256',
  'response.authority.wrong_manifest_sha256',
  'response.authority.wrong_manifest_byte_length',
  'response.authority.module[0].wrong_sha256',
  'response.authority.module[0].wrong_byte_length',
  'response.authority.wrong_imported_entrypoint',
  'response.runtime.wrong_exec_path',
  'response.tap.wrong_exec_path',
  'response.authority.same_shaped_collision',
  'filesystem.authority.post_write_replacement',
  'filesystem.authority.symlink',
  'filesystem.authority.nonregular',
]);

const REQUIRED_PROXY_CASES = Object.freeze([
  Object.freeze({
    label: 'proxy.single.getPrototypeOf',
    handler_keys: Object.freeze(['getPrototypeOf']),
  }),
  Object.freeze({
    label: 'proxy.single.ownKeys',
    handler_keys: Object.freeze(['ownKeys']),
  }),
  Object.freeze({
    label: 'proxy.single.getOwnPropertyDescriptor',
    handler_keys: Object.freeze(['getOwnPropertyDescriptor']),
  }),
  Object.freeze({
    label: 'proxy.single.get',
    handler_keys: Object.freeze(['get']),
  }),
  Object.freeze({
    label: 'proxy.combined.all',
    handler_keys: Object.freeze([
      'getPrototypeOf',
      'ownKeys',
      'getOwnPropertyDescriptor',
      'get',
    ]),
  }),
]);

test('v46 contract declares the complete fixed authority mutation vector', () => {
  assert.equal(
    source.includes('const AUTHORITY_MUTATION_LABELS = Object.freeze('),
    true,
    'fixed authority mutation label vector is absent',
  );
  const missing = REQUIRED_AUTHORITY_LABELS.filter(
    (label) => !source.includes(`'${label}'`),
  );
  assert.deepEqual(missing, []);
  assert.equal(REQUIRED_AUTHORITY_LABELS.length, 51);
});

test('v46 contract declares four single-trap and one combined Proxy fixture', () => {
  assert.equal(
    source.includes('const PROXY_CASES = Object.freeze('),
    true,
    'fixed five-case Proxy fixture vector is absent',
  );
  for (const fixture of REQUIRED_PROXY_CASES) {
    assert.ok(source.includes(`label: '${fixture.label}'`), fixture.label);
    const keyText = fixture.handler_keys
      .map((key) => `'${key}'`)
      .join(', ');
    assert.ok(
      source.includes(`handler_keys: Object.freeze([${keyText}])`),
      fixture.label,
    );
  }
  assert.equal(REQUIRED_PROXY_CASES.length, 5);
});
