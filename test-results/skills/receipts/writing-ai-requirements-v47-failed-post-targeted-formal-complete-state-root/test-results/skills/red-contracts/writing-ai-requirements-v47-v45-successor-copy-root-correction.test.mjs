import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  lstatSync,
  readFileSync,
  readdirSync,
  realpathSync,
} from 'node:fs';
import {
  cp,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  writeFile,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  verifyV47SourceTreeSealForContract,
} from '../collectors/writing-ai-requirements-v47-evidence-collector.mjs';

const PACKAGE_ROOT = realpathSync(path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../..',
));
const V45_CONTRACT_PATH =
  'tests/contracts/writing-ai-requirements-v45-controller-isolation.test.mjs';
const V45_AGGREGATE_PATH =
  'test-results/skills/writing-ai-requirements-v45.json';
const V45_SOURCE_IDENTITY = Object.freeze({
  sha256: 'sha256:66136d1e5a4c3c046c3c9edb906c04b8189c35e4dd9e168d479c3418345be003',
  byte_length: 54826,
});
const FAILED_ARCHIVE_ID =
  'writing-ai-requirements-v47-failed-formal-targeted-stable-read-race';
const ARCHIVED_SEAL_PATH =
  `test-results/skills/seals/${FAILED_ARCHIVE_ID}-source-tree-seal.json`;
const ARCHIVED_PIPELINE_PATH =
  `test-results/skills/receipts/${FAILED_ARCHIVE_ID}-pipeline-request.json`;
const ARCHIVED_COPY_ROOT = path.join(
  PACKAGE_ROOT,
  `test-results/skills/receipts/${FAILED_ARCHIVE_ID}-copy-root`,
);
const ARCHIVED_TMPDIR = path.join(
  PACKAGE_ROOT,
  `test-results/skills/receipts/${FAILED_ARCHIVE_ID}-caller-tmpdir`,
);
const FAILED_RECEIPT_PATH =
  `test-results/skills/${FAILED_ARCHIVE_ID}.json`;
const ARCHIVED_SOURCE_TREE_IDENTITY = Object.freeze({
  sha256: 'sha256:291dd1d71da733afc8b377346a2f3796f6501e3249d2d08c3c0cc8422a4940d8',
  byte_length: 260937,
  record_count: 1189,
});
const AGGREGATE_ROOTS = Object.freeze([
  'docs/superpowers/plans',
  'docs/superpowers/specs',
  'test-results/skills',
  'tests/contracts',
  'tests/helpers',
]);
const RECEIPT_TREE_PREFIX = 'test-results/skills/receipts/';
const CLOSED_ENVIRONMENT = Object.freeze({ LANG: 'C', LC_ALL: 'C', TZ: 'UTC' });
const POSITIVE_FIXTURES = Object.freeze([
  'test-results/skills/receipts/writing-ai-requirements-v45-direct-positive.json',
  'test-results/skills/receipts/'
    + 'writing-ai-requirements-v47-not-a-copy/tree/'
    + 'writing-ai-requirements-v45-noncopy-positive.json',
]);
const EXCLUDED_FIXTURES = Object.freeze([
  'test-results/skills/receipts/'
    + 'writing-ai-requirements-v47-copy-root/test-results/skills/'
    + 'writing-ai-requirements-v45-official-excluded.json',
  'test-results/skills/receipts/'
    + 'writing-ai-requirements-v47-failed-formal-copy-root/tests/helpers/'
    + 'writing-ai-requirements-v45-failed-excluded.mjs',
  'test-results/skills/receipts/'
    + 'writing-ai-requirements-v48-failed-formal-copy-root/tests/contracts/'
    + 'writing-ai-requirements-v45-future-excluded.test.mjs',
]);

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function fileSnapshot(absolute) {
  const before = lstatSync(absolute, { bigint: true });
  assert.equal(before.isFile(), true);
  assert.equal(before.isSymbolicLink(), false);
  const bytes = readFileSync(absolute);
  const after = lstatSync(absolute, { bigint: true });
  assert.equal(after.isFile(), true);
  assert.equal(after.isSymbolicLink(), false);
  assert.equal(after.dev, before.dev);
  assert.equal(after.ino, before.ino);
  assert.equal(after.size, BigInt(bytes.length));
  return { sha256: sha256(bytes), byte_length: bytes.length };
}

function archiveSnapshot() {
  const sealBytes = readFileSync(path.join(PACKAGE_ROOT, ARCHIVED_SEAL_PATH));
  const seal = JSON.parse(sealBytes);
  assert.equal(sha256(sealBytes), ARCHIVED_SOURCE_TREE_IDENTITY.sha256);
  assert.equal(sealBytes.length, ARCHIVED_SOURCE_TREE_IDENTITY.byte_length);
  const replay = verifyV47SourceTreeSealForContract(ARCHIVED_COPY_ROOT, seal);
  assert.equal(replay.sha256, ARCHIVED_SOURCE_TREE_IDENTITY.sha256);
  assert.equal(replay.record_count, ARCHIVED_SOURCE_TREE_IDENTITY.record_count);
  const tmpdir = lstatSync(ARCHIVED_TMPDIR, { bigint: true });
  assert.equal(tmpdir.isDirectory(), true);
  assert.equal(tmpdir.isSymbolicLink(), false);
  assert.equal(tmpdir.mode & 0o777n, 0o700n);
  assert.deepEqual(readdirSync(ARCHIVED_TMPDIR), []);
  return {
    receipt: fileSnapshot(path.join(PACKAGE_ROOT, FAILED_RECEIPT_PATH)),
    seal: fileSnapshot(path.join(PACKAGE_ROOT, ARCHIVED_SEAL_PATH)),
    pipeline: fileSnapshot(path.join(PACKAGE_ROOT, ARCHIVED_PIPELINE_PATH)),
    copy_replay: {
      sha256: replay.sha256,
      record_count: replay.record_count,
    },
    tmpdir: { mode: '0700', empty: true },
  };
}

function transformV45Source(source) {
  assert.equal(Buffer.byteLength(source), V45_SOURCE_IDENTITY.byte_length);
  assert.equal(sha256(source), V45_SOURCE_IDENTITY.sha256);
  const conditionAnchor = '        && recordPath !== AGGREGATE_PATH\n';
  const insertionAnchor = '\nasync function refreshRegularFileMtimes(root) {';
  assert.equal(source.split(conditionAnchor).length, 2);
  assert.equal(source.split(insertionAnchor).length, 2);
  const withCondition = source.replace(
    conditionAnchor,
    `${conditionAnchor}        && !insideSuccessorCopyRoot(recordPath)\n`,
  );
  const helper = `
function insideSuccessorCopyRoot(recordPath) {
  const prefix = 'test-results/skills/receipts/';
  if (!recordPath.startsWith(prefix)) return false;
  const remainder = recordPath.slice(prefix.length);
  const separator = remainder.indexOf('/');
  if (separator === -1) return false;
  const owner = remainder.slice(0, separator);
  const ownerMatch = /^writing-ai-requirements-v([1-9][0-9]*)(?:-[a-z0-9]+)*-copy-root$/.exec(owner);
  const aggregateMatch = /writing-ai-requirements-v([1-9][0-9]*)\\.json$/.exec(AGGREGATE_PATH);
  assert.notEqual(aggregateMatch, null);
  return ownerMatch !== null && Number(ownerMatch[1]) > Number(aggregateMatch[1]);
}
`;
  const transformed = withCondition.replace(insertionAnchor, `${helper}${insertionAnchor}`);
  assert.notEqual(transformed, source);
  assert.equal(transformed.includes('insideSuccessorCopyRoot(recordPath)'), true);
  return transformed;
}

async function recursivelyListRegularFiles(root, current = '') {
  const files = [];
  const directory = path.join(root, current);
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const relative = current === '' ? entry.name : `${current}/${entry.name}`;
    if (entry.isDirectory()) {
      files.push(...await recursivelyListRegularFiles(root, relative));
    } else if (entry.isFile()) {
      files.push(relative);
    }
  }
  return files.sort();
}

function insideSuccessorCopyRoot(recordPath) {
  if (!recordPath.startsWith(RECEIPT_TREE_PREFIX)) return false;
  const remainder = recordPath.slice(RECEIPT_TREE_PREFIX.length);
  const separator = remainder.indexOf('/');
  if (separator === -1) return false;
  const owner = remainder.slice(0, separator);
  const match = /^writing-ai-requirements-v([1-9][0-9]*)(?:-[a-z0-9]+)*-copy-root$/.exec(
    owner,
  );
  return match !== null && Number(match[1]) > 45;
}

async function collectSuccessorV45Files(root) {
  const files = [];
  for (const relativeRoot of AGGREGATE_ROOTS) {
    for (const relative of await recursivelyListRegularFiles(
      path.join(root, relativeRoot),
    )) {
      const recordPath = `${relativeRoot}/${relative}`;
      if (
        path.basename(recordPath).includes('writing-ai-requirements-v45')
        && recordPath !== V45_AGGREGATE_PATH
        && !insideSuccessorCopyRoot(recordPath)
      ) files.push(recordPath);
    }
  }
  return [...new Set(files)].sort();
}

async function writeFixtures(root) {
  for (const relative of [...POSITIVE_FIXTURES, ...EXCLUDED_FIXTURES]) {
    const absolute = path.join(root, relative);
    await mkdir(path.dirname(absolute), { recursive: true });
    await writeFile(absolute, `${relative}\n`);
  }
}

function runV45(root, args) {
  return spawnSync(realpathSync(process.execPath), args, {
    cwd: root,
    env: CLOSED_ENVIRONMENT,
    encoding: 'utf8',
    timeout: 180_000,
    maxBuffer: 32 * 1024 * 1024,
  });
}

async function rewriteIsolatedAggregate(root) {
  const selected = await collectSuccessorV45Files(root);
  for (const relative of POSITIVE_FIXTURES) assert.equal(selected.includes(relative), true);
  for (const relative of EXCLUDED_FIXTURES) assert.equal(selected.includes(relative), false);
  const aggregatePath = path.join(root, V45_AGGREGATE_PATH);
  const aggregate = JSON.parse(await readFile(aggregatePath, 'utf8'));
  aggregate.files = await Promise.all(selected.map(async (relative) => {
    const bytes = await readFile(path.join(root, relative));
    return { path: relative, sha256: sha256(bytes), byte_length: bytes.length };
  }));
  await writeFile(aggregatePath, `${JSON.stringify(aggregate, null, 2)}\n`);
  return selected;
}

function relevantTempResidue() {
  return readdirSync(os.tmpdir()).filter((name) => (
    name.startsWith('ai-sdlc-v45-')
    || name.startsWith('v45-successor-copy-correction-')
  )).sort();
}

test('v47 successor correction excludes only later-version copy roots without mutating v45 authority', async () => {
  const liveSource = readFileSync(path.join(PACKAGE_ROOT, V45_CONTRACT_PATH));
  const liveAggregate = readFileSync(path.join(PACKAGE_ROOT, V45_AGGREGATE_PATH));
  assert.deepEqual(
    { sha256: sha256(liveSource), byte_length: liveSource.length },
    V45_SOURCE_IDENTITY,
  );
  const archiveBefore = archiveSnapshot();
  const residueBefore = relevantTempResidue();
  const parent = await mkdtemp(path.join(os.tmpdir(), 'v45-successor-copy-correction-'));
  try {
    const root = path.join(parent, 'package');
    await cp(ARCHIVED_COPY_ROOT, root, { recursive: true, verbatimSymlinks: true });
    const isolatedSourcePath = path.join(root, V45_CONTRACT_PATH);
    const isolatedSource = await readFile(isolatedSourcePath, 'utf8');
    assert.deepEqual(
      { sha256: sha256(isolatedSource), byte_length: Buffer.byteLength(isolatedSource) },
      V45_SOURCE_IDENTITY,
    );
    await writeFixtures(root);

    const baseline = runV45(root, [
      '--test',
      '--test-reporter=tap',
      '--test-name-pattern=v45 aggregate binds final evidence without live mtime authority',
      V45_CONTRACT_PATH,
    ]);
    assert.equal(baseline.error, undefined, baseline.error?.message);
    assert.equal(baseline.status, 1, baseline.stdout);
    for (const relative of EXCLUDED_FIXTURES) {
      assert.match(baseline.stdout, new RegExp(relative.replaceAll('/', '\\/')));
    }

    const transformed = transformV45Source(isolatedSource);
    assert.equal(transformV45Source(isolatedSource), transformed);
    assert.notEqual(sha256(transformed), V45_SOURCE_IDENTITY.sha256);
    await writeFile(isolatedSourcePath, transformed);
    const selected = await rewriteIsolatedAggregate(root);
    assert.equal(selected.includes(V45_CONTRACT_PATH), true);

    const corrected = runV45(root, [
      '--test',
      '--test-reporter=tap',
      '--test-concurrency=1',
      V45_CONTRACT_PATH,
    ]);
    assert.equal(corrected.error, undefined, corrected.error?.message);
    assert.equal(corrected.status, 0, `${corrected.stdout}\n${corrected.stderr}`);
    assert.equal(corrected.stderr, '');
    for (const [field, expected] of Object.entries({
      tests: 18,
      pass: 18,
      fail: 0,
      skipped: 0,
      todo: 0,
    })) assert.match(corrected.stdout, new RegExp(`^# ${field} ${expected}$`, 'm'));
  } finally {
    await rm(parent, { recursive: true, force: true });
  }
  assert.deepEqual(readFileSync(path.join(PACKAGE_ROOT, V45_CONTRACT_PATH)), liveSource);
  assert.deepEqual(readFileSync(path.join(PACKAGE_ROOT, V45_AGGREGATE_PATH)), liveAggregate);
  assert.deepEqual(archiveSnapshot(), archiveBefore);
  assert.deepEqual(relevantTempResidue(), residueBefore);
});
