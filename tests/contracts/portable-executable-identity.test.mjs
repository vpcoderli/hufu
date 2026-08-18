import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  lstatSync,
  readFileSync,
  readlinkSync,
  realpathSync,
} from 'node:fs';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const PACKAGE_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
);
const PORTABLE_ROOT = 'test-results/skills/receipts-portable';
const PROTOCOL = 'ai-sdlc-v51-portable-executable-receipt-v1';
const ERROR = 'portable executable identity receipt is invalid';

// The distinct executables the thirty-nine host-identity-bound v47 aggregate
// assertions bind against the live host, deduped by lexical path: the npx
// launcher whose recorded descriptor those assertions compare, and the
// resolver node whose live descriptor every one of their fixture builds
// observes. Recorded successors live one file per lexical path.
const EXPECTED_RECEIPT_FILES = Object.freeze([
  'usr-local-bin-node.json',
  'usr-local-bin-npx.json',
]);
const EXPECTED_LEXICAL_PATHS = Object.freeze([
  '/usr/local/bin/node',
  '/usr/local/bin/npx',
]);

const RECEIPT_KEYS = Object.freeze([
  'protocol',
  'recorded_at',
  'asserted',
  'context',
  'supersedes',
]);
const ASSERTED_KEYS = Object.freeze([
  'lexical_path',
  'lexical_type',
  'lexical_mode',
  'lexical_byte_length',
  'readlink_target',
  'realpath_target',
  'target_sha256',
  'target_byte_length',
]);
const CONTEXT_KEYS = Object.freeze([
  'note',
  'lexical_device',
  'lexical_inode',
]);
const SUPERSEDES_KEYS = Object.freeze(['path', 'sha256']);

function fail() {
  throw new Error(ERROR);
}

// Exact-message validation: a host error that merely happens to mention the
// same words must never be mistaken for the contract failing closed.
function isPortableFailure(error) {
  return error instanceof Error && error.message === ERROR;
}

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

// Independently re-derived here: the contract never imports the recorder that
// produced the receipts it checks.
function observeLiveIdentity(lexicalPath) {
  const lexical = lstatSync(lexicalPath, { bigint: true });
  const symbolic = lexical.isSymbolicLink();
  if (!symbolic && !lexical.isFile()) fail();
  const realpathTarget = realpathSync(lexicalPath);
  const targetBytes = readFileSync(realpathTarget);
  return {
    lexical_path: lexicalPath,
    lexical_type: symbolic ? 'symbolic_link' : 'regular_file',
    lexical_mode: `0${Number(lexical.mode & 0o777n).toString(8).padStart(3, '0')}`,
    lexical_byte_length: Number(lexical.size),
    readlink_target: symbolic ? readlinkSync(lexicalPath) : null,
    realpath_target: realpathTarget,
    target_sha256: sha256(targetBytes),
    target_byte_length: targetBytes.length,
  };
}

function readPortableReceipt(fileName) {
  let text;
  try {
    text = readFileSync(path.join(PACKAGE_ROOT, PORTABLE_ROOT, fileName), 'utf8');
  } catch {
    fail();
  }
  let receipt;
  try {
    receipt = JSON.parse(text);
  } catch {
    fail();
  }
  if (text !== `${JSON.stringify(receipt, null, 2)}\n`) fail();
  return receipt;
}

function assertClosedShape(receipt) {
  if (
    receipt === null
    || typeof receipt !== 'object'
    || Array.isArray(receipt)
  ) fail();
  const keys = (value, expected) => {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) fail();
    const actual = Object.keys(value);
    if (
      actual.length !== expected.length
      || actual.some((name, index) => name !== expected[index])
    ) fail();
  };
  keys(receipt, RECEIPT_KEYS);
  keys(receipt.asserted, ASSERTED_KEYS);
  keys(receipt.context, CONTEXT_KEYS);
  keys(receipt.supersedes, SUPERSEDES_KEYS);
  if (receipt.protocol !== PROTOCOL) fail();
  if (
    typeof receipt.recorded_at !== 'string'
    || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(receipt.recorded_at)
    || new Date(receipt.recorded_at).toISOString() !== receipt.recorded_at
  ) fail();
  if (typeof receipt.context.note !== 'string' || receipt.context.note === '') fail();
  for (const name of ['lexical_device', 'lexical_inode']) {
    if (typeof receipt.context[name] !== 'string' || !/^\d+$/.test(receipt.context[name])) {
      fail();
    }
  }
}

// The whole contract, driven from data so a mutated receipt exercises the same
// path the live receipts take.
function verifyPortableReceipt(receipt, { readOriginalBytes, observe }) {
  assertClosedShape(receipt);
  let observed;
  try {
    // An executable that cannot be observed at all is a divergence, not a
    // reason to leak the host error: the contract fails closed either way.
    observed = observe(receipt.asserted.lexical_path);
  } catch {
    fail();
  }
  for (const name of ASSERTED_KEYS) {
    if (!Object.is(receipt.asserted[name], observed[name])) fail();
  }
  if (
    typeof receipt.supersedes.path !== 'string'
    || !receipt.supersedes.path.startsWith('test-results/skills/receipts/')
    || !/^sha256:[0-9a-f]{64}$/.test(receipt.supersedes.sha256)
  ) fail();
  let originalBytes;
  try {
    originalBytes = readOriginalBytes(receipt.supersedes.path);
  } catch {
    fail();
  }
  if (sha256(originalBytes) !== receipt.supersedes.sha256) fail();
  return Object.freeze({
    lexical_path: receipt.asserted.lexical_path,
    supersedes: receipt.supersedes.path,
  });
}

function readOriginalBytes(relativePath) {
  return readFileSync(path.join(PACKAGE_ROOT, relativePath));
}

const LIVE_DEPENDENCIES = Object.freeze({ readOriginalBytes, observe: observeLiveIdentity });

test('portable receipts cover exactly the gated executables and nothing else', async () => {
  let entries;
  try {
    entries = await readdir(path.join(PACKAGE_ROOT, PORTABLE_ROOT), { withFileTypes: true });
  } catch {
    fail();
  }
  const files = entries
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name)
    .sort();
  assert.deepEqual(files, [...EXPECTED_RECEIPT_FILES]);
  assert.equal(files.length, entries.length, 'the portable receipt root holds receipts only');
  const covered = files.map((fileName) => readPortableReceipt(fileName).asserted.lexical_path);
  assert.deepEqual([...covered].sort(), [...EXPECTED_LEXICAL_PATHS]);
  assert.equal(new Set(covered).size, covered.length, 'one receipt per distinct executable');
});

test('portable receipts assert eight durable identity fields against the live host', () => {
  for (const fileName of EXPECTED_RECEIPT_FILES) {
    const receipt = readPortableReceipt(fileName);
    assert.deepEqual(Object.keys(receipt.asserted), [...ASSERTED_KEYS], fileName);
    assert.deepEqual(
      receipt.asserted,
      observeLiveIdentity(receipt.asserted.lexical_path),
      fileName,
    );
    assert.deepEqual(
      Object.keys(receipt.context),
      [...CONTEXT_KEYS],
      `${fileName}: volume-bound observations stay context-only`,
    );
    assert.equal(
      Object.hasOwn(receipt.asserted, 'lexical_device'),
      false,
      `${fileName}: device ids are never asserted`,
    );
    assert.equal(
      Object.hasOwn(receipt.asserted, 'lexical_inode'),
      false,
      `${fileName}: inodes are never asserted`,
    );
    assert.deepEqual(verifyPortableReceipt(receipt, LIVE_DEPENDENCIES), {
      lexical_path: receipt.asserted.lexical_path,
      supersedes: receipt.supersedes.path,
    }, fileName);
  }
});

test('portable receipts chain by hash to the immutable originals they supersede', () => {
  const originals = new Set();
  for (const fileName of EXPECTED_RECEIPT_FILES) {
    const receipt = readPortableReceipt(fileName);
    assert.deepEqual(Object.keys(receipt.supersedes), [...SUPERSEDES_KEYS], fileName);
    const absolute = path.join(PACKAGE_ROOT, receipt.supersedes.path);
    assert.equal(lstatSync(absolute).isFile(), true, fileName);
    assert.equal(sha256(readFileSync(absolute)), receipt.supersedes.sha256, fileName);
    const original = JSON.parse(readFileSync(absolute, 'utf8'));
    assert.equal(
      original.protocol,
      'ai-sdlc-v47-evidence-collector-receipt-v1',
      `${fileName}: supersedes a recorded v47 collector receipt`,
    );
    originals.add(receipt.supersedes.path);
  }
  assert.equal(originals.size, EXPECTED_RECEIPT_FILES.length, 'each successor names its own original');
});

test('portable identity verification fails closed on divergence, absence, and shape', () => {
  const baseline = readPortableReceipt(EXPECTED_RECEIPT_FILES[0]);
  assert.doesNotThrow(() => verifyPortableReceipt(clone(baseline), LIVE_DEPENDENCIES));

  const rejects = (mutate, label) => {
    const receipt = clone(baseline);
    mutate(receipt);
    assert.throws(
      () => verifyPortableReceipt(receipt, LIVE_DEPENDENCIES),
      isPortableFailure,
      label,
    );
  };

  for (const name of ASSERTED_KEYS) {
    rejects((receipt) => {
      const value = receipt.asserted[name];
      receipt.asserted[name] = typeof value === 'number' ? value + 1 : `${value}-drift`;
    }, `asserted ${name} divergence`);
    rejects((receipt) => {
      delete receipt.asserted[name];
    }, `asserted ${name} absence`);
  }
  for (const name of CONTEXT_KEYS) {
    rejects((receipt) => {
      delete receipt.context[name];
    }, `context ${name} absence`);
  }
  rejects((receipt) => {
    receipt.asserted.lexical_device = receipt.context.lexical_device;
  }, 'device id promoted into the asserted set');
  rejects((receipt) => {
    receipt.supersedes.sha256 = `sha256:${'0'.repeat(64)}`;
  }, 'supersedes hash mismatch');
  rejects((receipt) => {
    receipt.supersedes.path = 'test-results/skills/receipts/absent-original.json';
  }, 'missing original');
  rejects((receipt) => {
    receipt.supersedes.path = 'package.json';
  }, 'original outside the recorded receipt root');
  rejects((receipt) => {
    receipt.protocol = 'ai-sdlc-v51-portable-executable-receipt-v2';
  }, 'protocol drift');
  rejects((receipt) => {
    receipt.recorded_at = 'yesterday';
  }, 'unparseable recorded_at');
  rejects((receipt) => {
    receipt.extra = true;
  }, 'open receipt shape');

  assert.throws(
    () => readPortableReceipt('absent-receipt.json'),
    isPortableFailure,
    'missing receipt',
  );
  assert.throws(
    () => verifyPortableReceipt(
      clone(baseline),
      { ...LIVE_DEPENDENCIES, observe: () => observeLiveIdentity('/nonexistent/executable') },
    ),
    isPortableFailure,
    'an absent live executable is never silently accepted',
  );
});
