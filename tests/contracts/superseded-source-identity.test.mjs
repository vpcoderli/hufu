import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const PACKAGE_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
);
const RECEIPT_ROOT = 'test-results/skills/receipts-superseded-sources';
const PROTOCOL = 'ai-sdlc-v51-superseded-source-receipt-v1';
const ERROR = 'superseded source identity receipt is invalid';

// The repository sources released from a recorded byte binding by the v51
// label-policy release, one CHAIN per released source in chain order. A
// recorded receipt is never rewritten, so a successor that is itself superseded
// grows the chain by one link: link 1 keeps the base name and is bound by the
// immutable records that pinned the original bytes, every later link is bound
// by the receipt it supersedes, and only the head asserts against the live tree.
const RECEIPT_CHAIN = Object.freeze([
  'scripts-generate-requirements-label-policy.mjs.json',
  'scripts-generate-requirements-label-policy.mjs.2.json',
]);
const EXPECTED_RECEIPT_FILES = Object.freeze([...RECEIPT_CHAIN].sort());
const ORIGIN_RECEIPT_FILE = RECEIPT_CHAIN[0];
const HEAD_RECEIPT_FILE = RECEIPT_CHAIN[RECEIPT_CHAIN.length - 1];
const EXPECTED_REPO_PATHS = Object.freeze([
  'scripts/generate-requirements-label-policy.mjs',
]);

// Every immutable recorded document that binds the predecessor bytes and was
// read live by an assertion this release retires or gates: the v37 prestart
// invocation record (read by the v37 prestart audit), the four v37 successor
// corrections (read by the v33-v36 prestart audits through their advanced-key
// path), and the v37 frozen-runtime record (read by the v37 frozen matrix).
const EXPECTED_BINDING_RECORDS = Object.freeze([
  'test-results/skills/invocations/writing-ai-requirements-v37-attempt-1-invocation.json',
  'test-results/skills/writing-ai-requirements-v37-frozen-runtime.json',
  'test-results/skills/writing-ai-requirements-v37-v33-prestart-successor-correction.json',
  'test-results/skills/writing-ai-requirements-v37-v34-prestart-successor-correction.json',
  'test-results/skills/writing-ai-requirements-v37-v35-prestart-successor-correction.json',
  'test-results/skills/writing-ai-requirements-v37-v36-prestart-successor-correction.json',
]);

const RECEIPT_KEYS = Object.freeze([
  'protocol',
  'recorded_at',
  'asserted',
  'context',
  'supersedes',
]);
const ASSERTED_KEYS = Object.freeze([
  'repo_path',
  'lexical_type',
  'lexical_mode',
  'byte_length',
  'sha256',
]);
const CONTEXT_KEYS = Object.freeze([
  'note',
  'lexical_device',
  'lexical_inode',
  'mtime',
]);
const SUPERSEDES_KEYS = Object.freeze([
  'repo_path',
  'sha256',
  'byte_length',
  'bound_by',
]);
const BINDING_KEYS = Object.freeze([
  'record',
  'pointer',
  'sha256',
  'byte_length',
]);

function fail() {
  throw new Error(ERROR);
}

// Exact-message validation: a host error that merely happens to mention the
// same words must never be mistaken for the contract failing closed.
function isSupersessionFailure(error) {
  return error instanceof Error && error.message === ERROR;
}

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function safeRepoPath(value) {
  return typeof value === 'string'
    && value !== ''
    && !path.isAbsolute(value)
    && path.normalize(value) === value
    && !value.split('/').includes('..');
}

// Independently re-derived here: the contract never imports the recorder that
// produced the receipts it checks.
function observeLiveSource(repoPath) {
  if (!safeRepoPath(repoPath)) fail();
  const absolute = path.join(PACKAGE_ROOT, repoPath);
  const lexical = lstatSync(absolute, { bigint: true });
  if (!lexical.isFile()) fail();
  const bytes = readFileSync(absolute);
  return {
    repo_path: repoPath,
    lexical_type: 'regular_file',
    lexical_mode: `0${Number(lexical.mode & 0o777n).toString(8).padStart(3, '0')}`,
    byte_length: bytes.length,
    sha256: sha256(bytes),
  };
}

function readRecordBytes(repoPath) {
  if (!safeRepoPath(repoPath)) fail();
  return readFileSync(path.join(PACKAGE_ROOT, repoPath));
}

function readSupersededSourceReceipt(fileName) {
  let text;
  try {
    text = readFileSync(path.join(PACKAGE_ROOT, RECEIPT_ROOT, fileName), 'utf8');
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
  if (
    typeof receipt.context.mtime !== 'string'
    || new Date(receipt.context.mtime).toISOString() !== receipt.context.mtime
  ) fail();
  if (!Array.isArray(receipt.supersedes.bound_by) || receipt.supersedes.bound_by.length === 0) {
    fail();
  }
  for (const binding of receipt.supersedes.bound_by) {
    keys(binding, BINDING_KEYS);
    if (
      !safeRepoPath(binding.record)
      || !binding.record.startsWith('test-results/')
      || !Array.isArray(binding.pointer)
      || binding.pointer.length === 0
      || binding.pointer.some((key) => typeof key !== 'string' || key === '')
      || !/^sha256:[0-9a-f]{64}$/.test(binding.sha256)
      || !Number.isSafeInteger(binding.byte_length)
      || binding.byte_length < 0
    ) fail();
  }
}

// Chain-link verification: shape, a real supersession, and a binding set that
// genuinely pins the superseded bytes. Applies to every link, head or not.
function verifyChainLink(receipt, { readRecord }) {
  assertClosedShape(receipt);
  if (
    receipt.supersedes.repo_path !== receipt.asserted.repo_path
    || !/^sha256:[0-9a-f]{64}$/.test(receipt.supersedes.sha256)
    || !Number.isSafeInteger(receipt.supersedes.byte_length)
    || receipt.supersedes.byte_length < 0
  ) fail();
  // A receipt that supersedes the bytes now on disk would record no
  // supersession at all.
  if (receipt.supersedes.sha256 === receipt.asserted.sha256) fail();

  const records = [];
  for (const binding of receipt.supersedes.bound_by) {
    let bytes;
    try {
      bytes = readRecord(binding.record);
    } catch {
      fail();
    }
    if (sha256(bytes) !== binding.sha256 || bytes.length !== binding.byte_length) fail();
    let document;
    try {
      document = JSON.parse(bytes.toString('utf8'));
    } catch {
      fail();
    }
    let descriptor = document;
    for (const key of binding.pointer) {
      if (
        descriptor === null
        || typeof descriptor !== 'object'
        || Array.isArray(descriptor)
        || !Object.hasOwn(descriptor, key)
      ) fail();
      descriptor = descriptor[key];
    }
    if (descriptor === null || typeof descriptor !== 'object' || Array.isArray(descriptor)) {
      fail();
    }
    // The record must really bind the predecessor: same path, same bytes. A
    // prestart or frozen-runtime descriptor names the file under `path`; an
    // earlier link of this chain names it under `repo_path`.
    const descriptorPath = Object.hasOwn(descriptor, 'path')
      ? descriptor.path
      : descriptor.repo_path;
    if (
      descriptorPath !== receipt.supersedes.repo_path
      || descriptor.sha256 !== receipt.supersedes.sha256
      || descriptor.byte_length !== receipt.supersedes.byte_length
    ) fail();
    records.push(binding.record);
  }
  if (new Set(records).size !== records.length) fail();
  return Object.freeze({
    repo_path: receipt.asserted.repo_path,
    asserted: receipt.asserted.sha256,
    supersedes: receipt.supersedes.sha256,
    bound_by: Object.freeze([...records]),
  });
}

// The head of a chain is the only link that asserts against the live tree.
function verifySupersededSourceReceipt(receipt, dependencies) {
  const link = verifyChainLink(receipt, dependencies);
  let observed;
  try {
    // A source that cannot be observed at all is a divergence, not a reason to
    // leak the host error: the contract fails closed either way.
    observed = dependencies.observe(receipt.asserted.repo_path);
  } catch {
    fail();
  }
  for (const name of ASSERTED_KEYS) {
    if (!Object.is(receipt.asserted[name], observed[name])) fail();
  }
  return link;
}

const LIVE_DEPENDENCIES = Object.freeze({
  observe: observeLiveSource,
  readRecord: readRecordBytes,
});

test('superseded-source receipts cover exactly the released sources and nothing else', async () => {
  let entries;
  try {
    entries = await readdir(path.join(PACKAGE_ROOT, RECEIPT_ROOT), { withFileTypes: true });
  } catch {
    fail();
  }
  const files = entries
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name)
    .sort();
  assert.deepEqual(files, [...EXPECTED_RECEIPT_FILES]);
  assert.equal(files.length, entries.length, 'the receipt root holds receipts only');
  const covered = files.map(
    (fileName) => readSupersededSourceReceipt(fileName).asserted.repo_path,
  );
  assert.deepEqual([...new Set(covered)].sort(), [...EXPECTED_REPO_PATHS]);
  // One CHAIN per released source, and the declared chain accounts for every
  // recorded receipt: no orphan link, no receipt for an undeclared source.
  assert.deepEqual([...RECEIPT_CHAIN].sort(), [...EXPECTED_RECEIPT_FILES]);
  assert.equal(
    covered.length,
    RECEIPT_CHAIN.length,
    'every recorded receipt belongs to a declared chain',
  );
});

test('superseded-source receipts assert the successor bytes against the live repo file', () => {
  for (const fileName of EXPECTED_RECEIPT_FILES) {
    const receipt = readSupersededSourceReceipt(fileName);
    assert.deepEqual(Object.keys(receipt.asserted), [...ASSERTED_KEYS], fileName);
    assert.deepEqual(
      Object.keys(receipt.context),
      [...CONTEXT_KEYS],
      `${fileName}: volume-bound and mtime observations stay context-only`,
    );
    for (const name of ['lexical_device', 'lexical_inode', 'mtime']) {
      assert.equal(
        Object.hasOwn(receipt.asserted, name),
        false,
        `${fileName}: ${name} is never asserted`,
      );
    }
    assert.notEqual(
      receipt.asserted.sha256,
      receipt.supersedes.sha256,
      `${fileName}: the successor differs from the bytes it supersedes`,
    );
  }
  // Exactly one link per source asserts the live tree: the head.
  const head = readSupersededSourceReceipt(HEAD_RECEIPT_FILE);
  assert.deepEqual(head.asserted, observeLiveSource(head.asserted.repo_path));
  const live = new Set();
  for (const fileName of EXPECTED_RECEIPT_FILES) {
    const receipt = readSupersededSourceReceipt(fileName);
    const observed = observeLiveSource(receipt.asserted.repo_path);
    if (receipt.asserted.sha256 === observed.sha256) live.add(fileName);
  }
  assert.deepEqual([...live], [HEAD_RECEIPT_FILE], 'only the chain head matches the live tree');
});

test('superseded-source receipts chain by hash to every immutable record that bound the predecessor', () => {
  const chain = RECEIPT_CHAIN.map((fileName) => ({
    fileName,
    receipt: readSupersededSourceReceipt(fileName),
  }));

  // Link 1 is bound by the closed set of immutable records that pinned the
  // original bytes.
  const origin = verifyChainLink(chain[0].receipt, LIVE_DEPENDENCIES);
  assert.equal(chain[0].fileName, ORIGIN_RECEIPT_FILE);
  assert.deepEqual(
    [...origin.bound_by].sort(),
    [...EXPECTED_BINDING_RECORDS],
    'the closed set of records that bound the original predecessor',
  );

  // Every later link supersedes the link before it, and is bound by it.
  for (let index = 1; index < chain.length; index += 1) {
    const { fileName, receipt } = chain[index];
    const previous = chain[index - 1];
    const link = verifyChainLink(receipt, LIVE_DEPENDENCIES);
    assert.equal(link.supersedes, previous.receipt.asserted.sha256, fileName);
    assert.equal(
      receipt.supersedes.byte_length,
      previous.receipt.asserted.byte_length,
      fileName,
    );
    assert.deepEqual(
      [...link.bound_by],
      [`${RECEIPT_ROOT}/${previous.fileName}`],
      `${fileName}: bound by the receipt it supersedes`,
    );
    assert.ok(
      Date.parse(receipt.recorded_at) >= Date.parse(previous.receipt.recorded_at),
      `${fileName}: recorded no earlier than the link it supersedes`,
    );
  }

  // The head verifies against the live tree, and every named record still
  // hashes to what the chain recorded.
  const head = verifySupersededSourceReceipt(
    chain[chain.length - 1].receipt,
    LIVE_DEPENDENCIES,
  );
  assert.equal(head.repo_path, EXPECTED_REPO_PATHS[0]);
  for (const { receipt } of chain) {
    for (const binding of receipt.supersedes.bound_by) {
      const absolute = path.join(PACKAGE_ROOT, binding.record);
      assert.equal(lstatSync(absolute).isFile(), true, binding.record);
      assert.equal(sha256(readFileSync(absolute)), binding.sha256, binding.record);
    }
  }
});

test('superseded-source verification fails closed on divergence, absence, and shape', () => {
  const baseline = readSupersededSourceReceipt(HEAD_RECEIPT_FILE);
  assert.doesNotThrow(
    () => verifySupersededSourceReceipt(clone(baseline), LIVE_DEPENDENCIES),
  );

  const rejects = (mutate, label) => {
    const receipt = clone(baseline);
    mutate(receipt);
    assert.throws(
      () => verifySupersededSourceReceipt(receipt, LIVE_DEPENDENCIES),
      isSupersessionFailure,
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
  for (const name of ['lexical_device', 'lexical_inode', 'mtime']) {
    rejects((receipt) => {
      receipt.asserted[name] = receipt.context[name];
    }, `${name} promoted into the asserted set`);
  }
  rejects((receipt) => {
    receipt.supersedes.sha256 = receipt.asserted.sha256;
  }, 'a receipt that supersedes the current bytes records no supersession');
  rejects((receipt) => {
    receipt.supersedes.sha256 = `sha256:${'0'.repeat(64)}`;
  }, 'predecessor hash no record binds');
  rejects((receipt) => {
    receipt.supersedes.byte_length += 1;
  }, 'predecessor byte length drift');
  rejects((receipt) => {
    receipt.supersedes.repo_path = 'scripts/run-tests.mjs';
  }, 'predecessor path that is not the asserted source');
  rejects((receipt) => {
    receipt.supersedes.bound_by[0].sha256 = `sha256:${'0'.repeat(64)}`;
  }, 'binding record hash mismatch');
  rejects((receipt) => {
    receipt.supersedes.bound_by[0].record = 'test-results/skills/absent-record.json';
  }, 'missing binding record');
  rejects((receipt) => {
    receipt.supersedes.bound_by[0].record = '../escape.json';
  }, 'binding record outside the package');
  rejects((receipt) => {
    receipt.supersedes.bound_by[0].pointer = ['prestart_inputs', 'absent_key'];
  }, 'binding pointer that resolves to nothing');
  rejects((receipt) => {
    receipt.supersedes.bound_by = [];
  }, 'a supersession bound by no record at all');
  rejects((receipt) => {
    receipt.supersedes.bound_by.push(clone(receipt.supersedes.bound_by[0]));
  }, 'a record counted twice');
  rejects((receipt) => {
    receipt.protocol = 'ai-sdlc-v51-superseded-source-receipt-v2';
  }, 'protocol drift');
  rejects((receipt) => {
    receipt.recorded_at = 'yesterday';
  }, 'unparseable recorded_at');
  rejects((receipt) => {
    receipt.extra = true;
  }, 'open receipt shape');

  assert.throws(
    () => readSupersededSourceReceipt('absent-receipt.json'),
    isSupersessionFailure,
    'missing receipt',
  );
  assert.throws(
    () => verifySupersededSourceReceipt(
      clone(baseline),
      { ...LIVE_DEPENDENCIES, observe: () => observeLiveSource('scripts/absent-source.mjs') },
    ),
    isSupersessionFailure,
    'an absent live source is never silently accepted',
  );
});
