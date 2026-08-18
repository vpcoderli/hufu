// Records portable identity receipts alongside the immutable originals they
// succeed. Recorded evidence is only ever ADDED: this script refuses to
// overwrite an existing output file, and never touches an original.
//
// Two target families share one mechanism, one immutability guard and one
// canonical output form:
//
//   --targets executables  (default)  the host launchers the thirty-nine
//     host-identity-bound v47 aggregate assertions compare against the live
//     host; each successor names the immutable v47 receipt it supersedes.
//   --targets sources                 repository sources released from a
//     recorded byte binding; each successor names the predecessor bytes and
//     every immutable record that bound them.
//
// The timestamp is an explicit CLI argument, never Date.now(): the artifact
// bytes must be a pure function of the declared targets, the recorded
// originals, and the live filesystem, exactly as the seal generators are.
//
// Usage:
//   node scripts/record-portable-receipts.mjs --recorded-at <ISO-8601-UTC>
//                                             [--targets executables|sources]
//                                             [--out <relative directory>]

import { createHash } from 'node:crypto';
import {
  lstatSync,
  readFileSync,
  readlinkSync,
  realpathSync,
} from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PACKAGE_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
);
const DEFAULT_OUTPUT_ROOT = 'test-results/skills/receipts-portable';
const SOURCE_OUTPUT_ROOT = 'test-results/skills/receipts-superseded-sources';
const RECEIPT_ROOT = 'test-results/skills/receipts';
const PROTOCOL = 'ai-sdlc-v51-portable-executable-receipt-v1';
const SOURCE_PROTOCOL = 'ai-sdlc-v51-superseded-source-receipt-v1';
const ERROR = 'portable receipt recording failed closed';
const CONTEXT_NOTE =
  'recorded for history only and never asserted: device ids reshuffle across '
  + 'mounts and inodes do not survive a volume restore, so neither carries '
  + 'durable identity';
const SOURCE_CONTEXT_NOTE =
  'recorded for history only and never asserted: device ids reshuffle across '
  + 'mounts, inodes do not survive a volume restore, and mtime is rewritten by '
  + 'any checkout or copy, so none carries durable identity';

// The distinct executables the thirty-nine host-identity-bound assertions of
// tests/contracts/writing-ai-requirements-v47-aggregate-evidence.test.mjs bind
// against the live host, deduped by lexical path. Each target names the
// immutable recorded receipt and the descriptor inside it that the portable
// successor succeeds; the pointer is the audit trail, the receipt bytes carry
// only the path and hash the spec fixes.
//
//   /usr/local/bin/npx   the launcher descriptor those assertions compare
//                        field-for-field with the live host
//                        (writeFixtureEvidence -> completedFormalRuntimeAuthority)
//   /usr/local/bin/node  the resolver node whose live descriptor every one of
//                        their fixture builds observes, and whose directory the
//                        same helper binds to the launcher it just found
const TARGETS = Object.freeze([
  Object.freeze({
    lexical_path: '/usr/local/bin/node',
    origin: Object.freeze({
      receipt: `${RECEIPT_ROOT}/writing-ai-requirements-v47-pre_aggregate_core_current.json`,
      pointer: Object.freeze(['executable_authority', 'before_payload']),
    }),
  }),
  Object.freeze({
    lexical_path: '/usr/local/bin/npx',
    origin: Object.freeze({
      receipt: `${RECEIPT_ROOT}/writing-ai-requirements-v47-runtime_node_20_0_0.json`,
      pointer: Object.freeze(['launcher_authority', 'before']),
    }),
  }),
]);

// The repository sources this release frees from a recorded byte binding.
// Each binding names an immutable record and the descriptor inside it that
// pins the predecessor bytes; the recorder proves every one of them agrees on
// a single predecessor before it will record a successor, so the receipt can
// never claim a supersession the recorded history does not support.
//
//   scripts/generate-requirements-label-policy.mjs  byte-bound by the v37
//     prestart invocation record (read live by the v37 prestart audit), by the
//     four v37 successor corrections (read live by the v33-v36 prestart audits
//     through their advanced-key path), and by the v37 frozen-runtime record
//     (read by the v37 frozen matrix).
const SOURCE_TARGETS = Object.freeze([
  Object.freeze({
    repo_path: 'scripts/generate-requirements-label-policy.mjs',
    bindings: Object.freeze([
      Object.freeze({
        record: 'test-results/skills/invocations/'
          + 'writing-ai-requirements-v37-attempt-1-invocation.json',
        pointer: Object.freeze(['prestart_inputs', 'generator']),
      }),
      Object.freeze({
        record: 'test-results/skills/'
          + 'writing-ai-requirements-v37-frozen-runtime.json',
        pointer: Object.freeze(['generation_sources', 'generator']),
      }),
      Object.freeze({
        record: 'test-results/skills/'
          + 'writing-ai-requirements-v37-v33-prestart-successor-correction.json',
        pointer: Object.freeze(['successor_advanced_contracts', 'generator']),
      }),
      Object.freeze({
        record: 'test-results/skills/'
          + 'writing-ai-requirements-v37-v34-prestart-successor-correction.json',
        pointer: Object.freeze(['successor_advanced_contracts', 'generator']),
      }),
      Object.freeze({
        record: 'test-results/skills/'
          + 'writing-ai-requirements-v37-v35-prestart-successor-correction.json',
        pointer: Object.freeze(['successor_advanced_contracts', 'generator']),
      }),
      Object.freeze({
        record: 'test-results/skills/'
          + 'writing-ai-requirements-v37-v36-prestart-successor-correction.json',
        pointer: Object.freeze(['successor_advanced_contracts', 'generator']),
      }),
    ]),
  }),
]);

const TARGET_FAMILIES = Object.freeze({
  executables: Object.freeze({
    defaultOutputRoot: DEFAULT_OUTPUT_ROOT,
    key: 'lexical_path',
  }),
  sources: Object.freeze({
    defaultOutputRoot: SOURCE_OUTPUT_ROOT,
    key: 'repo_path',
  }),
});

function fail() {
  throw new Error(ERROR);
}

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function parseArguments(argv) {
  const options = new Map();
  for (let index = 0; index < argv.length; index += 2) {
    const name = argv[index];
    const value = argv[index + 1];
    if (
      typeof name !== 'string'
      || !name.startsWith('--')
      || typeof value !== 'string'
      || value.startsWith('--')
      || options.has(name)
    ) fail();
    options.set(name, value);
  }
  for (const name of options.keys()) {
    if (name !== '--recorded-at' && name !== '--out' && name !== '--targets') fail();
  }
  const recordedAt = options.get('--recorded-at');
  if (
    typeof recordedAt !== 'string'
    || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(recordedAt)
    || new Date(recordedAt).toISOString() !== recordedAt
  ) fail();
  const family = options.get('--targets') ?? 'executables';
  if (!Object.hasOwn(TARGET_FAMILIES, family)) fail();
  const outputRoot = options.get('--out') ?? TARGET_FAMILIES[family].defaultOutputRoot;
  if (
    path.isAbsolute(outputRoot)
    || path.normalize(outputRoot) !== outputRoot
    || outputRoot.split('/').includes('..')
    || !outputRoot.startsWith('test-results/')
  ) fail();
  return { family, recordedAt, outputRoot };
}

function safeRepoPath(value) {
  return typeof value === 'string'
    && value !== ''
    && !path.isAbsolute(value)
    && path.normalize(value) === value
    && !value.split('/').includes('..');
}

// Canonical JSON on the way in, so the hash this recorder writes is the hash of
// exactly the bytes it read.
function readCanonicalRecord(relativePath) {
  if (!safeRepoPath(relativePath)) fail();
  const bytes = readFileSync(path.join(PACKAGE_ROOT, relativePath));
  const text = bytes.toString('utf8');
  let document;
  try {
    document = JSON.parse(text);
  } catch {
    fail();
  }
  if (text !== `${JSON.stringify(document, null, 2)}\n`) fail();
  return { bytes, document };
}

function resolvePointer(document, pointer) {
  let descriptor = document;
  for (const key of pointer) {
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
  return descriptor;
}

// One deterministic file name per target path, so a rerun addresses the same
// artifact and the write-without-overwrite guard is meaningful. A source whose
// successor is itself superseded later grows a CHAIN rather than being
// rewritten: link 1 keeps the base name, link n takes the `.n` infix.
function receiptSlug(targetPath) {
  const absolute = path.isAbsolute(targetPath);
  if (path.normalize(targetPath) !== targetPath) fail();
  if (!absolute && !safeRepoPath(targetPath)) fail();
  const slug = (absolute ? targetPath.slice(1) : targetPath).split('/').join('-');
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(slug) || slug.includes('..')) fail();
  return slug;
}

function receiptFileName(targetPath, link = 1) {
  if (!Number.isSafeInteger(link) || link < 1) fail();
  const slug = receiptSlug(targetPath);
  return link === 1 ? `${slug}.json` : `${slug}.${link}.json`;
}

function readRecordedDescriptor({ lexical_path: lexicalPath, origin }) {
  const bytes = readFileSync(path.join(PACKAGE_ROOT, origin.receipt));
  const text = bytes.toString('utf8');
  const receipt = JSON.parse(text);
  // The originals are canonical JSON; reading them any other way would mean
  // the hash recorded below is not the hash of what was actually read.
  if (text !== `${JSON.stringify(receipt, null, 2)}\n`) fail();
  let descriptor = receipt;
  for (const key of origin.pointer) {
    if (descriptor === null || typeof descriptor !== 'object' || Array.isArray(descriptor)) {
      fail();
    }
    if (!Object.hasOwn(descriptor, key)) fail();
    descriptor = descriptor[key];
  }
  if (descriptor === null || typeof descriptor !== 'object' || Array.isArray(descriptor)) {
    fail();
  }
  if (descriptor.lexical_path !== lexicalPath) fail();
  return { bytes, descriptor };
}

function fileMode(lexical) {
  return `0${Number(lexical.mode & 0o777n).toString(8).padStart(3, '0')}`;
}

// The eight host-stable facts, re-observed from the live filesystem. Volume
// bound fields come from the SAME lstat, below, and never enter this object:
// one lstat per target keeps the asserted and context halves describing one
// observation rather than two.
function observeLiveIdentity(lexicalPath, lexical) {
  const symbolic = lexical.isSymbolicLink();
  if (!symbolic && !lexical.isFile()) fail();
  const realpathTarget = realpathSync(lexicalPath);
  const targetBytes = readFileSync(realpathTarget);
  return {
    lexical_path: lexicalPath,
    lexical_type: symbolic ? 'symbolic_link' : 'regular_file',
    lexical_mode: fileMode(lexical),
    lexical_byte_length: Number(lexical.size),
    readlink_target: symbolic ? readlinkSync(lexicalPath) : null,
    realpath_target: realpathTarget,
    target_sha256: sha256(targetBytes),
    target_byte_length: targetBytes.length,
  };
}

function observeVolumeContext(lexical) {
  return {
    note: CONTEXT_NOTE,
    lexical_device: String(lexical.dev),
    lexical_inode: String(lexical.ino),
  };
}

function portableReceiptFor(target, recordedAt) {
  const { bytes } = readRecordedDescriptor(target);
  const lexical = lstatSync(target.lexical_path, { bigint: true });
  return {
    protocol: PROTOCOL,
    recorded_at: recordedAt,
    asserted: observeLiveIdentity(target.lexical_path, lexical),
    context: observeVolumeContext(lexical),
    supersedes: {
      path: target.origin.receipt,
      sha256: sha256(bytes),
    },
  };
}

// The content facts of a repository source: what survives a checkout, a copy
// or a volume restore. Device, inode and mtime are recorded as context only.
function observeLiveSource(repoPath, lexical, bytes) {
  if (!lexical.isFile()) fail();
  return {
    repo_path: repoPath,
    lexical_type: 'regular_file',
    lexical_mode: fileMode(lexical),
    byte_length: bytes.length,
    sha256: sha256(bytes),
  };
}

// Every declared binding must name the SAME predecessor bytes, and those bytes
// must differ from what is on disk now: otherwise there is no supersession to
// record and the recorder stops rather than minting a receipt that says
// nothing.
function supersededPredecessor(target) {
  const bindings = [];
  let predecessor;
  for (const binding of target.bindings) {
    const { bytes, document } = readCanonicalRecord(binding.record);
    const descriptor = resolvePointer(document, binding.pointer);
    if (
      descriptor.path !== target.repo_path
      || typeof descriptor.sha256 !== 'string'
      || !/^sha256:[0-9a-f]{64}$/.test(descriptor.sha256)
      || !Number.isSafeInteger(descriptor.byte_length)
      || descriptor.byte_length < 0
    ) fail();
    if (predecessor === undefined) {
      predecessor = {
        sha256: descriptor.sha256,
        byte_length: descriptor.byte_length,
      };
    } else if (
      predecessor.sha256 !== descriptor.sha256
      || predecessor.byte_length !== descriptor.byte_length
    ) fail();
    bindings.push({
      record: binding.record,
      pointer: [...binding.pointer],
      sha256: sha256(bytes),
      byte_length: bytes.length,
    });
  }
  if (predecessor === undefined) fail();
  const records = bindings.map(({ record }) => record);
  if (new Set(records).size !== records.length) fail();
  return { ...predecessor, bindings };
}

// Walks the already recorded chain for this source, verifying every link, and
// returns the head. Recorded receipts are never rewritten: when the successor
// they assert is itself superseded, the answer is one more link, not new bytes
// in an old file.
function recordedChain(target, outputRoot) {
  const links = [];
  for (let link = 1; ; link += 1) {
    const relative = `${outputRoot}/${receiptFileName(target.repo_path, link)}`;
    let text;
    try {
      text = readFileSync(path.join(PACKAGE_ROOT, relative), 'utf8');
    } catch {
      break;
    }
    let receipt;
    try {
      receipt = JSON.parse(text);
    } catch {
      fail();
    }
    if (text !== `${JSON.stringify(receipt, null, 2)}\n`) fail();
    if (
      receipt.protocol !== SOURCE_PROTOCOL
      || receipt.asserted?.repo_path !== target.repo_path
      || receipt.supersedes?.repo_path !== target.repo_path
      || typeof receipt.asserted.sha256 !== 'string'
    ) fail();
    const previous = links.at(-1);
    if (previous !== undefined && receipt.supersedes.sha256 !== previous.asserted.sha256) {
      fail();
    }
    links.push({ relative, bytes: Buffer.from(text, 'utf8'), asserted: receipt.asserted });
  }
  return links;
}

function sourceReceiptFor(target, recordedAt, chain) {
  if (!safeRepoPath(target.repo_path)) fail();
  const absolute = path.join(PACKAGE_ROOT, target.repo_path);
  const lexical = lstatSync(absolute, { bigint: true });
  const bytes = readFileSync(absolute);
  const asserted = observeLiveSource(target.repo_path, lexical, bytes);
  // Link 1 is bound by the immutable records that pinned the original bytes;
  // every later link is bound by the receipt it supersedes.
  const head = chain.at(-1);
  const predecessor = head === undefined
    ? supersededPredecessor(target)
    : {
      sha256: head.asserted.sha256,
      byte_length: head.asserted.byte_length,
      bindings: [{
        record: head.relative,
        pointer: ['asserted'],
        sha256: sha256(head.bytes),
        byte_length: head.bytes.length,
      }],
    };
  if (predecessor.sha256 === asserted.sha256) fail();
  return {
    protocol: SOURCE_PROTOCOL,
    recorded_at: recordedAt,
    asserted,
    context: {
      note: SOURCE_CONTEXT_NOTE,
      lexical_device: String(lexical.dev),
      lexical_inode: String(lexical.ino),
      mtime: new Date(Number(lexical.mtimeMs)).toISOString(),
    },
    supersedes: {
      repo_path: target.repo_path,
      sha256: predecessor.sha256,
      byte_length: predecessor.byte_length,
      bound_by: [...predecessor.bindings].sort(
        (left, right) => (left.record < right.record ? -1 : 1),
      ),
    },
  };
}

async function main() {
  const { family, recordedAt, outputRoot } = parseArguments(process.argv.slice(2));
  const { key } = TARGET_FAMILIES[family];
  const declared = family === 'sources' ? SOURCE_TARGETS : TARGETS;
  const build = family === 'sources' ? sourceReceiptFor : portableReceiptFor;
  const targets = [...declared].sort(
    (left, right) => (left[key] < right[key] ? -1 : 1),
  );
  const chains = targets.map(
    (target) => (family === 'sources' ? recordedChain(target, outputRoot) : []),
  );
  const fileNames = targets.map(
    (target, index) => receiptFileName(target[key], chains[index].length + 1),
  );
  if (new Set(fileNames).size !== fileNames.length) fail();
  await mkdir(path.join(PACKAGE_ROOT, outputRoot), { recursive: true });
  const written = [];
  for (let index = 0; index < targets.length; index += 1) {
    const receipt = build(targets[index], recordedAt, chains[index]);
    const relative = `${outputRoot}/${fileNames[index]}`;
    const payload = `${JSON.stringify(receipt, null, 2)}\n`;
    // 'wx' is the whole immutability guarantee: recorded evidence is added,
    // never rewritten. A second run over an already recorded target stops here
    // rather than replacing bytes that are now evidence.
    try {
      await writeFile(path.join(PACKAGE_ROOT, relative), payload, { flag: 'wx' });
    } catch {
      fail();
    }
    written.push({
      path: relative,
      sha256: sha256(Buffer.from(payload)),
      byte_length: Buffer.byteLength(payload),
      target: receipt.asserted[key],
      supersedes: family === 'sources'
        ? receipt.supersedes.sha256
        : receipt.supersedes.path,
    });
  }
  process.stdout.write(`${JSON.stringify({
    protocol: family === 'sources' ? SOURCE_PROTOCOL : PROTOCOL,
    recorded_at: recordedAt,
    targets: family,
    output_root: outputRoot,
    written,
  }, null, 2)}\n`);
}

await main();
