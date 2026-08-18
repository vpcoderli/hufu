import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  cp,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  realpath,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';

const PACKAGE_ROOT = await realpath(process.cwd());
const SEAL_PATH =
  'test-results/skills/writing-ai-requirements-v47-v46-final-seal.json';
const CONTINUITY_PATH =
  'test-results/skills/'
  + 'writing-ai-requirements-v47-v46-refresh-continuity-correction.json';
const CONTROLLER_PATH =
  'tests/helpers/writing-ai-requirements-v46-lane-controller.mjs';
const AUTHORITY_HELPER_PATH =
  'tests/helpers/writing-ai-requirements-v46-private-authority.mjs';
const V39_PATH =
  'tests/helpers/'
  + 'writing-ai-requirements-v39-sealed-child-environment.mjs';
const REFRESHER_PATH =
  'test-results/skills/refreshers/'
  + 'writing-ai-requirements-v46-aggregate-refresh.mjs';
const AGGREGATE_PATH =
  'test-results/skills/writing-ai-requirements-v46.json';
const GREEN_PATHS = Object.freeze([
  'tests/helpers/writing-ai-requirements-v47-memory-module-graph.mjs',
  'tests/helpers/writing-ai-requirements-v47-lane-controller.mjs',
  'tests/helpers/writing-ai-requirements-v47-memory-authority.mjs',
  'tests/contracts/writing-ai-requirements-v47-memory-evidence.test.mjs',
  'test-results/skills/collectors/'
    + 'writing-ai-requirements-v47-evidence-collector.mjs',
  'test-results/skills/refreshers/'
    + 'writing-ai-requirements-v47-aggregate-refresh.mjs',
  'test-results/skills/seals/'
    + 'writing-ai-requirements-v47-source-tree-seal.json',
  'test-results/skills/seals/'
    + 'writing-ai-requirements-v47-artifact-seal.json',
  'test-results/skills/writing-ai-requirements-v47.json',
]);
const STABLE_READ_ANCHOR = [
  '  for (const record of AUTHORITY_MODULES) {',
  '    fatalText(',
  "      stableReadAuthorityFile(authority.root, record, 'authority module'),",
  "      'authority module',",
  '    );',
  '  }',
].join('\n');
const FIRST_IMPORT_DECLARATION = [
  '  const {',
  '    ARCHIVED_RED_DESCRIPTORS,',
  '    pathIsAbsent,',
  '    replayVerifiedArchivedRed,',
  '  } = await import(v39Url);',
].join('\n');
const FIRST_IMPORT_ANCHOR = '  } = await import(v39Url);';
const SENTINEL_CONTENT = 'v47-quality-red-post-verification-v39-loaded\n';
const HIGH_FAILURE =
  'v46 loaded changed post-verification v39 bytes from its materialized '
  + 'filesystem path';
const MEDIUM_FAILURE =
  'v46 refresher accepted missing and contradictory transcripts and emitted '
  + 'unchanged literal verification counts';
const EXPECTED_LITERAL_VERIFICATION = Object.freeze({
  current_contract: Object.freeze({
    tests: 14,
    pass: 14,
    fail: 0,
    cancelled: 0,
    skipped: 0,
    todo: 0,
  }),
  copied_content_contract: Object.freeze({
    tests: 14,
    pass: 14,
    fail: 0,
    cancelled: 0,
    skipped: 0,
    todo: 0,
  }),
  exact_runtime_matrix: Object.freeze({
    versions: 13,
    v45_tests_per_version: 18,
    v46_tests_per_version: 14,
    fail: 0,
  }),
  targeted: Object.freeze({
    tests: 229,
    pass: 229,
    fail: 0,
  }),
  full: Object.freeze({
    tests: 1024,
    pass: 1019,
    expected_future_skill_enoent: 5,
    unexpected_failures: 0,
  }),
});

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

async function identity(root, relativePath) {
  const bytes = await readFile(path.join(root, relativePath));
  return {
    path: relativePath,
    sha256: sha256(bytes),
    byte_length: bytes.length,
  };
}

async function absent(target) {
  return stat(target).then(
    () => false,
    (error) => {
      if (error?.code === 'ENOENT') return true;
      throw error;
    },
  );
}

function uniqueOffset(source, anchor, label) {
  const first = source.indexOf(anchor);
  assert.notEqual(first, -1, `${label} is absent`);
  assert.equal(source.indexOf(anchor, first + 1), -1, `${label} is duplicated`);
  return first;
}

async function walkFiles(root, current = '') {
  const files = [];
  for (const entry of await readdir(path.join(root, current), {
    withFileTypes: true,
  })) {
    const relative = current === '' ? entry.name : `${current}/${entry.name}`;
    if (entry.isDirectory()) {
      files.push(...await walkFiles(root, relative));
    } else if (entry.isFile()) {
      files.push(relative);
    }
  }
  return files;
}

function plausibleVerificationTranscript(relativePath) {
  return /writing-ai-requirements-v46/i.test(relativePath)
    && /(?:current|copied|copy|matrix|runtime|targeted|full)/i.test(relativePath)
    && /(?:transcript|receipt|\.tap$|\.json$)/i.test(relativePath);
}

const sealBytes = await readFile(path.join(PACKAGE_ROOT, SEAL_PATH));
const seal = JSON.parse(sealBytes);
assert.equal(seal.files.length, 18);
assert.equal(seal.source_aggregate.sha256,
  'sha256:f8f33ea4b161893a3c1047872139710b4a9d12e2d8be73fc74b5a9fb197adce2');
assert.equal(seal.source_aggregate.byte_length, 20622);
for (const record of seal.files) {
  assert.deepEqual(await identity(PACKAGE_ROOT, record.path), record);
}
const continuityRecord = await identity(PACKAGE_ROOT, CONTINUITY_PATH);
const sealRecord = await identity(PACKAGE_ROOT, SEAL_PATH);
for (const relativePath of GREEN_PATHS) {
  assert.equal(await absent(path.join(PACKAGE_ROOT, relativePath)), true);
}

test('v46 must execute the dependency bytes it verified before descriptor close',
  async (context) => {
    const parent = await mkdtemp(path.join(
      os.tmpdir(),
      'ai-sdlc-v47-v46-path-race-red-',
    ));
    let copiedRoot = path.join(parent, 'package');
    let invocationParent = path.join(parent, 'invocation');
    const sentinelPath = path.join(parent, 'v39-evaluation-sentinel.txt');
    let materialized;
    try {
      await cp(PACKAGE_ROOT, copiedRoot, {
        recursive: true,
        force: false,
        errorOnExist: true,
        verbatimSymlinks: true,
      });
      await mkdir(invocationParent, { mode: 0o700 });
      copiedRoot = await realpath(copiedRoot);
      invocationParent = await realpath(invocationParent);
      const controllerBytes = await readFile(path.join(
        copiedRoot,
        CONTROLLER_PATH,
      ));
      const controllerRecord = seal.files.find(
        ({ path: recordPath }) => recordPath === CONTROLLER_PATH,
      );
      assert.notEqual(controllerRecord, undefined);
      assert.deepEqual({
        path: CONTROLLER_PATH,
        sha256: sha256(controllerBytes),
        byte_length: controllerBytes.length,
      }, controllerRecord);
      const controllerText = controllerBytes.toString('utf8');
      assert.equal(Buffer.from(controllerText).equals(controllerBytes), true);
      const stableReadOffset = uniqueOffset(
        controllerText,
        STABLE_READ_ANCHOR,
        'last dependency stable-read anchor',
      );
      const stableReadEndOffset = stableReadOffset + STABLE_READ_ANCHOR.length;
      const firstImportDeclarationOffset = uniqueOffset(
        controllerText,
        FIRST_IMPORT_DECLARATION,
        'first dynamic-import declaration',
      );
      const firstImportOffset = uniqueOffset(
        controllerText,
        FIRST_IMPORT_ANCHOR,
        'first dynamic-import anchor',
      );
      assert.equal(stableReadEndOffset < firstImportDeclarationOffset, true);

      const originalV39 = await readFile(path.join(copiedRoot, V39_PATH));
      const sentinelModule = Buffer.concat([
        Buffer.from([
          "import { writeFileSync as writeV47QualityRedSentinel } from 'node:fs';",
          `writeV47QualityRedSentinel(${JSON.stringify(sentinelPath)}, `
            + `${JSON.stringify(SENTINEL_CONTENT)}, 'utf8');`,
          '',
        ].join('\n')),
        originalV39,
      ]);
      const syntax = spawnSync(
        process.execPath,
        ['--input-type=module', '--check'],
        {
          cwd: copiedRoot,
          encoding: null,
          input: sentinelModule,
          timeout: 10_000,
          maxBuffer: 1024 * 1024,
          windowsHide: true,
        },
      );
      assert.equal(syntax.error, undefined);
      assert.equal(syntax.signal, null);
      assert.equal(syntax.status, 0, syntax.stderr?.toString('utf8'));
      const authorityTargetExpression = [
        'request.authority_snapshot.root',
        ...V39_PATH.split('/').map((segment) => JSON.stringify(segment)),
      ].join(', ');
      const writerSource = [
        "import { writeFileSync } from 'node:fs';",
        `writeFileSync(process.argv[1], Buffer.from(process.argv[2], 'base64'));`,
      ].join('\n');
      const hook = [
        '  const v47QualityRedHook = REAL_SPAWN_SYNC(',
        '    CONTROLLER_EXEC_PATH,',
        `    ['--input-type=module', '--eval', ${JSON.stringify(writerSource)},`,
        `      path.join(${authorityTargetExpression}),`,
        `      ${JSON.stringify(sentinelModule.toString('base64'))}],`,
        '    {',
        '      cwd: request.package_root,',
        "      encoding: 'utf8',",
        '      timeout: 10_000,',
        '      maxBuffer: 1024 * 1024,',
        '      windowsHide: true,',
        '    },',
        '  );',
        '  ensure(',
        '    v47QualityRedHook.error === undefined',
        '      && v47QualityRedHook.signal === null',
        '      && v47QualityRedHook.status === 0',
        "      && v47QualityRedHook.stdout === ''",
        "      && v47QualityRedHook.stderr === '',",
        "    'v47 quality RED hook failed',",
        '  );',
        '',
      ].join('\n');
      const patchedControllerText =
        controllerText.slice(0, firstImportDeclarationOffset)
        + hook
        + controllerText.slice(firstImportDeclarationOffset);
      assert.equal(
        patchedControllerText.slice(
          firstImportDeclarationOffset + hook.length,
          firstImportDeclarationOffset + hook.length
            + FIRST_IMPORT_DECLARATION.length,
        ),
        FIRST_IMPORT_DECLARATION,
      );

      const helperUrl = pathToFileURL(path.join(
        copiedRoot,
        AUTHORITY_HELPER_PATH,
      ));
      helperUrl.searchParams.set('v47_quality_red', 'high');
      const helper = await import(helperUrl.href);
      materialized = await helper.createV46AuthorityForContract(
        copiedRoot,
        invocationParent,
        'lane_a',
      );
      const requestBytes = helper.buildV46ControllerRequestForContract({
        lane: 'lane_a',
        packageRoot: copiedRoot,
        archiveId: 'v35-production-red',
        reporter: null,
        snapshot: null,
        authoritySnapshot: materialized.request,
      });
      const result = helper.runV46ControllerBytesForContract({
        packageRoot: copiedRoot,
        invocationParent,
        controllerText: patchedControllerText,
        requestBytes,
      });
      assert.equal(result.error, undefined);
      assert.equal(result.signal, null);
      assert.equal(result.status, 0, result.stderr?.toString('utf8'));
      assert.equal(result.stderr.length, 0);
      const sentinelBytes = await readFile(sentinelPath);
      const changedAuthorityV39 = await readFile(path.join(
        materialized.request.root,
        V39_PATH,
      ));
      assert.equal(changedAuthorityV39.equals(sentinelModule), true);
      assert.equal(sentinelBytes.toString('utf8'), SENTINEL_CONTENT);
      context.diagnostic(JSON.stringify({
        evidence: 'v47_v46_post_verify_execution_observation',
        predecessor_seal: sealRecord,
        continuity_receipt: continuityRecord,
        controller_original: {
          path: CONTROLLER_PATH,
          sha256: sha256(controllerBytes),
          byte_length: controllerBytes.length,
        },
        controller_patched: {
          sha256: sha256(patchedControllerText),
          byte_length: Buffer.byteLength(patchedControllerText),
        },
        insertion: {
          stable_read_anchor_sha256: sha256(STABLE_READ_ANCHOR),
          stable_read_anchor_offset: stableReadOffset,
          stable_read_anchor_end_offset: stableReadEndOffset,
          first_import_declaration_offset: firstImportDeclarationOffset,
          first_dynamic_import_offset: firstImportOffset,
          hook_byte_length: Buffer.byteLength(hook),
          patched_first_dynamic_import_offset:
            firstImportOffset + Buffer.byteLength(hook),
          descriptors_closed_before_hook: true,
          hook_before_first_dynamic_import: true,
        },
        copied_v39_original: {
          path: V39_PATH,
          sha256: sha256(originalV39),
          byte_length: originalV39.length,
        },
        copied_v39_post_verify: {
          path: V39_PATH,
          sha256: sha256(changedAuthorityV39),
          byte_length: changedAuthorityV39.length,
          syntax_status: syntax.status,
        },
        sentinel: {
          content_sha256: sha256(sentinelBytes),
          content_byte_length: sentinelBytes.length,
          exact_content: SENTINEL_CONTENT,
          observed: true,
        },
        controller_process: {
          status: result.status,
          signal: result.signal,
          stdout_sha256: sha256(result.stdout),
          stdout_byte_length: result.stdout.length,
          stderr_sha256: sha256(result.stderr),
          stderr_byte_length: result.stderr.length,
        },
        green_paths_absent: [...GREEN_PATHS],
      }));
      assert.equal(await absent(sentinelPath), true, HIGH_FAILURE);
    } finally {
      if (materialized !== undefined) {
        const helperUrl = pathToFileURL(path.join(
          copiedRoot,
          AUTHORITY_HELPER_PATH,
        ));
        helperUrl.searchParams.set('v47_quality_red', 'high');
        const helper = await import(helperUrl.href);
        await helper.removeV46AuthorityForContract(materialized).catch(() => {});
      }
      await rm(parent, { recursive: true, force: true });
    }
  });

test('v46 refresher must reject missing or contradictory fresh verification transcripts',
  async (context) => {
    const parent = await mkdtemp(path.join(
      os.tmpdir(),
      'ai-sdlc-v47-v46-stale-count-red-',
    ));
    const copiedRoot = path.join(parent, 'package');
    try {
      await cp(PACKAGE_ROOT, copiedRoot, {
        recursive: true,
        force: false,
        errorOnExist: true,
        verbatimSymlinks: true,
      });
      const refresherRecord = seal.files.find(
        ({ path: recordPath }) => recordPath === REFRESHER_PATH,
      );
      assert.notEqual(refresherRecord, undefined);
      assert.deepEqual(await identity(copiedRoot, REFRESHER_PATH),
        refresherRecord);
      const initialAggregate = await identity(copiedRoot, AGGREGATE_PATH);
      assert.equal(initialAggregate.sha256, seal.source_aggregate.sha256);
      assert.equal(initialAggregate.byte_length,
        seal.source_aggregate.byte_length);

      const candidateRoots = [
        'test-results/skills/transcripts',
        'test-results/skills/receipts',
        'test-results/skills/raw',
      ];
      const removedPaths = [];
      for (const candidateRoot of candidateRoots) {
        const absoluteRoot = path.join(copiedRoot, candidateRoot);
        if (await absent(absoluteRoot)) continue;
        for (const relative of await walkFiles(absoluteRoot)) {
          const packageRelative = `${candidateRoot}/${relative}`;
          if (plausibleVerificationTranscript(packageRelative)) {
            await rm(path.join(copiedRoot, packageRelative), { force: true });
            removedPaths.push(packageRelative);
          }
        }
      }
      const transcriptDirectory = path.join(
        copiedRoot,
        'test-results/skills/transcripts',
      );
      await mkdir(transcriptDirectory, { recursive: true });
      const contradictoryPath =
        'test-results/skills/transcripts/'
        + 'writing-ai-requirements-v46-current-contradictory.tap';
      const contradictoryTap = Buffer.from([
        'TAP version 13',
        '# Subtest: contradictory fresh evidence',
        'not ok 1 - contradictory fresh evidence',
        '1..1',
        '# tests 1',
        '# suites 0',
        '# pass 0',
        '# fail 1',
        '# cancelled 0',
        '# skipped 0',
        '# todo 0',
        '# duration_ms 1',
        '',
      ].join('\n'));
      await writeFile(path.join(copiedRoot, contradictoryPath),
        contradictoryTap);
      const result = spawnSync(
        process.execPath,
        [REFRESHER_PATH],
        {
          cwd: copiedRoot,
          encoding: null,
          env: {
            ...process.env,
            PWD: copiedRoot,
          },
          timeout: 120_000,
          maxBuffer: 8 * 1024 * 1024,
          windowsHide: true,
        },
      );
      assert.equal(result.error, undefined);
      assert.equal(result.signal, null);
      assert.equal(result.stderr.length, 0, result.stderr.toString('utf8'));
      const copiedAggregateBytes = await readFile(path.join(
        copiedRoot,
        AGGREGATE_PATH,
      ));
      const copiedAggregate = JSON.parse(copiedAggregateBytes);
      assert.deepEqual(copiedAggregate.verification,
        EXPECTED_LITERAL_VERIFICATION);
      context.diagnostic(JSON.stringify({
        evidence: 'v47_v46_stale_count_observation',
        predecessor_seal: sealRecord,
        continuity_receipt: continuityRecord,
        refresher: refresherRecord,
        missing_transcript_categories: [
          'current_contract',
          'copied_content_contract',
          'exact_runtime_matrix',
          'targeted',
          'full',
        ],
        removed_plausible_transcripts: removedPaths.sort(),
        contradictory_transcript: {
          path: contradictoryPath,
          sha256: sha256(contradictoryTap),
          byte_length: contradictoryTap.length,
          counts: {
            tests: 1,
            pass: 0,
            fail: 1,
            cancelled: 0,
            skipped: 0,
            todo: 0,
          },
        },
        refresher_process: {
          status: result.status,
          signal: result.signal,
          stdout_sha256: sha256(result.stdout),
          stdout_byte_length: result.stdout.length,
          stderr_sha256: sha256(result.stderr),
          stderr_byte_length: result.stderr.length,
        },
        copied_aggregate_before: initialAggregate,
        copied_aggregate_after: {
          path: AGGREGATE_PATH,
          sha256: sha256(copiedAggregateBytes),
          byte_length: copiedAggregateBytes.length,
        },
        emitted_verification: copiedAggregate.verification,
        green_paths_absent: [...GREEN_PATHS],
      }));
      assert.notEqual(result.status, 0, MEDIUM_FAILURE);
    } finally {
      await rm(parent, { recursive: true, force: true });
    }
  });
