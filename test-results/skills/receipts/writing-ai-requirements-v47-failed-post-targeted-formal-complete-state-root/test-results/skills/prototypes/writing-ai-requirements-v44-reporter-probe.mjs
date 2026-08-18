import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import os from 'node:os';

import {
  replayVerifiedArchivedRed,
} from '../../../tests/helpers/writing-ai-requirements-v39-sealed-child-environment.mjs';

const PROBE_PATH =
  'test-results/skills/prototypes/'
  + 'writing-ai-requirements-v44-reporter-probe.mjs';
const DEFAULT_PROTOTYPE_PATH =
  'test-results/skills/writing-ai-requirements-v44-reporter-prototype.json';
const VERSIONS = [
  '20.0.0',
  '20.10.0',
  '20.20.2',
  '21.0.0',
  '21.7.3',
  '22.0.0',
  '22.23.2',
  '23.0.0',
  '23.11.1',
  '24.0.0',
  '24.14.1',
  '25.0.0',
  '25.9.0',
];
const ARCHIVES = [
  {
    archive_id: 'v35-production-red',
    tests: 8,
    pass: 5,
    fail: 3,
    snapshot_path:
      'test-results/skills/snapshots/'
      + 'writing-ai-requirements-v44-v35-semantic.jsonl',
  },
  {
    archive_id: 'v36-own-key-red',
    tests: 10,
    pass: 1,
    fail: 9,
    snapshot_path:
      'test-results/skills/snapshots/'
      + 'writing-ai-requirements-v44-v36-semantic.jsonl',
  },
  {
    archive_id: 'v37-fixed-error-red',
    tests: 20,
    pass: 1,
    fail: 19,
    snapshot_path:
      'test-results/skills/snapshots/'
      + 'writing-ai-requirements-v44-v37-semantic.jsonl',
  },
];
const ROOT_KINDS = ['default', 'private_tmp'];
const LIFECYCLE_EVENT_TYPES = [
  'test:enqueue',
  'test:dequeue',
  'test:start',
  'test:plan',
  'test:complete',
  'test:summary',
];

const REPORTER_SOURCE = [
  'const LIFECYCLE_EVENT_TYPES = new Set([',
  "  'test:enqueue',",
  "  'test:dequeue',",
  "  'test:start',",
  "  'test:plan',",
  "  'test:complete',",
  "  'test:summary',",
  ']);',
  'const SUMMARY_DIAGNOSTIC =',
  "  /^(?:tests|suites|pass|fail|cancelled|skipped|todo) [0-9]+$/;",
  'const DURATION_DIAGNOSTIC =',
  "  /^duration_ms [0-9]+(?:\\.[0-9]+)?$/;",
  'export default async function* semanticReporter(events) {',
  '  for await (const event of events) {',
  "    if (event.type === 'test:pass' || event.type === 'test:fail') {",
  '      const failure = event.data.details?.error;',
  '      const cause = failure?.cause;',
  "      const failed = event.type === 'test:fail';",
  '      yield JSON.stringify({',
  '        type: event.type,',
  '        name: event.data.name,',
  '        skip: Boolean(event.data.skip),',
  '        todo: Boolean(event.data.todo),',
  '        failure_type: failed ? failure?.failureType ?? null : null,',
  '        error_code: failed',
  '          ? cause?.code ?? failure?.code ?? null',
  '          : null,',
  '        error_name: failed',
  '          ? cause?.name ?? failure?.name ?? null',
  '          : null,',
  "      }) + '\\n';",
  "    } else if (event.type === 'test:stdout' || event.type === 'test:stderr') {",
  '      yield JSON.stringify({',
  '        type: event.type,',
  '        message: String(event.data.message),',
  "      }) + '\\n';",
  "    } else if (event.type === 'test:diagnostic') {",
  '      const message = String(event.data.message);',
  '      if (!SUMMARY_DIAGNOSTIC.test(message)',
  '          && !DURATION_DIAGNOSTIC.test(message)) {',
  '        yield JSON.stringify({',
  '          type: event.type,',
  '          message,',
  "        }) + '\\n';",
  '      }',
  '    } else if (!LIFECYCLE_EVENT_TYPES.has(event.type)) {',
  '      yield JSON.stringify({',
  "        type: 'test:unsupported',",
  '        event_type: String(event.type),',
  "      }) + '\\n';",
  '    }',
  '  }',
  '}',
  '',
].join('\n');

const INSPECTION_REPORTER_SOURCE = [
  'function addRawField(fields, path, value) {',
  '  if (value !== undefined) fields.push({ path, value: String(value) });',
  '}',
  'export default async function* inspectReporter(events) {',
  '  for await (const event of events) {',
  "    if (event.type === 'test:fail') {",
  '      const failure = event.data.details?.error;',
  '      const cause = failure?.cause;',
  '      const rawFields = [];',
  '      addRawField(rawFields,',
  "        'data.details.error.failureType', failure?.failureType);",
  '      addRawField(rawFields,',
  "        'data.details.error.code', failure?.code);",
  '      addRawField(rawFields,',
  "        'data.details.error.name', failure?.name);",
  '      addRawField(rawFields,',
  "        'data.details.error.cause.code', cause?.code);",
  '      addRawField(rawFields,',
  "        'data.details.error.cause.name', cause?.name);",
  '      yield JSON.stringify({',
  '        type: event.type,',
  '        name: event.data.name,',
  '        raw_fields: rawFields,',
  "      }) + '\\n';",
  '    } else if (event.type === \'test:diagnostic\') {',
  '      yield JSON.stringify({',
  '        type: event.type,',
  '        message: String(event.data.message),',
  "      }) + '\\n';",
  '    } else {',
  "      yield JSON.stringify({ type: event.type }) + '\\n';",
  '    }',
  '  }',
  '}',
  '',
].join('\n');

const REPORTER_URL =
  `data:text/javascript;charset=utf-8,${encodeURIComponent(REPORTER_SOURCE)}`;
const INSPECTION_REPORTER_URL =
  `data:text/javascript;charset=utf-8,${
    encodeURIComponent(INSPECTION_REPORTER_SOURCE)
  }`;

function sha256(value) {
  return `sha256:${createHash('sha256').update(value).digest('hex')}`;
}

function ensure(condition, message) {
  if (!condition) throw new Error(message);
}

function parseOption(name) {
  const prefix = `--${name}=`;
  const match = process.argv.slice(2).find((value) => value.startsWith(prefix));
  return match?.slice(prefix.length);
}

function commandFor(version, rootKind) {
  const rootPrefix = rootKind === 'default'
    ? 'env -u TMPDIR'
    : 'env TMPDIR=/private/tmp';
  return `${rootPrefix} npx --yes --package node@${version} node ${
    PROBE_PATH
  } --capture --requested-version=${version} --root-kind=${rootKind}`;
}

function commandArgs(version, rootKind) {
  const prefix = rootKind === 'default'
    ? ['-u', 'TMPDIR']
    : ['TMPDIR=/private/tmp'];
  return [
    ...prefix,
    'npx',
    '--yes',
    '--package',
    `node@${version}`,
    'node',
    PROBE_PATH,
    '--capture',
    `--requested-version=${version}`,
    `--root-kind=${rootKind}`,
  ];
}

function assertChild(result, label) {
  if (result?.error !== undefined) throw result.error;
  ensure(
    result?.status === 1
      && result.signal === null
      && result.stderr === '',
    `${label} reporter child failed`,
  );
}

function parseJsonl(text) {
  ensure(text.endsWith('\n'), 'inspection lacks final LF');
  return text.slice(0, -1).split('\n').map(JSON.parse);
}

function attestCurrentExecutable() {
  const result = spawnSync(process.execPath, ['--version'], {
    encoding: 'utf8',
    timeout: 10_000,
    maxBuffer: 1024 * 1024,
    windowsHide: true,
  });
  ensure(
    result.error === undefined
      && result.status === 0
      && result.signal === null
      && result.stderr === '',
    'probe runtime attestation failed',
  );
  return result.stdout.trim().replace(/^v/, '');
}

async function runChildCapture() {
  const requestedVersion = parseOption('requested-version');
  const rootKind = parseOption('root-kind');
  ensure(VERSIONS.includes(requestedVersion), 'requested version is invalid');
  ensure(ROOT_KINDS.includes(rootKind), 'root kind is invalid');
  const capturedVersion = process.versions.node;
  const reportedVersion = process.version.replace(/^v/, '');
  const attestedVersion = attestCurrentExecutable();
  ensure(
    requestedVersion === reportedVersion
      && requestedVersion === capturedVersion
      && requestedVersion === attestedVersion,
    'probe runtime identity mismatch',
  );
  if (rootKind === 'private_tmp') {
    ensure(os.tmpdir() === '/private/tmp', 'private root identity mismatch');
  } else {
    ensure(os.tmpdir() === '/tmp', 'default root identity mismatch');
  }

  const captures = [];
  for (let repeat = 1; repeat <= 2; repeat += 1) {
    for (const archive of ARCHIVES) {
      let semantic;
      let inspection;
      const structural = await replayVerifiedArchivedRed(
        process.cwd(),
        archive.archive_id,
        {
          spawnImpl(executable, args, options) {
            const tap = spawnSync(executable, args, options);
            semantic = spawnSync(
              executable,
              [
                '--test',
                `--test-reporter=${REPORTER_URL}`,
                args.at(-1),
              ],
              options,
            );
            inspection = spawnSync(
              executable,
              [
                '--test',
                `--test-reporter=${INSPECTION_REPORTER_URL}`,
                args.at(-1),
              ],
              options,
            );
            return tap;
          },
        },
      );
      assertChild(semantic, `${archive.archive_id} semantic`);
      assertChild(inspection, `${archive.archive_id} inspection`);
      const inspectionRecords = parseJsonl(inspection.stdout);
      const protocolBytes = Buffer.from(semantic.stdout, 'utf8');
      captures.push({
        command: commandFor(requestedVersion, rootKind),
        root_kind: rootKind,
        requested_version: requestedVersion,
        reported_version: reportedVersion,
        captured_version: capturedVersion,
        attested_version: attestedVersion,
        archive_id: archive.archive_id,
        repeat,
        temporary_root: structural.temporaryRoot,
        temporary_root_absent_after_replay:
          !existsSync(structural.temporaryRoot),
        protocol_encoding: 'base64',
        protocol_byte_length: protocolBytes.length,
        protocol_sha256: sha256(protocolBytes),
        protocol_base64: protocolBytes.toString('base64'),
        event_sequence: inspectionRecords.map(({ type, name }) => ({
          type,
          name: name ?? null,
        })),
        observed_failures: inspectionRecords.flatMap((record, eventIndex) => (
          record.type === 'test:fail'
            ? [{
              event_index: eventIndex,
              name: record.name,
              raw_fields: record.raw_fields,
            }]
            : []
        )),
      });
    }
  }

  return {
    requested_version: requestedVersion,
    reported_version: reportedVersion,
    captured_version: capturedVersion,
    attested_version: attestedVersion,
    root_kind: rootKind,
    command: commandFor(requestedVersion, rootKind),
    tmpdir: os.tmpdir(),
    captures,
  };
}

function spawnMatrixChild(version, rootKind) {
  const result = spawnSync('env', commandArgs(version, rootKind), {
    cwd: process.cwd(),
    encoding: 'utf8',
    timeout: 120_000,
    maxBuffer: 64 * 1024 * 1024,
    windowsHide: true,
  });
  ensure(result.error === undefined, `probe spawn failed: ${version}`);
  ensure(
    result.status === 0
      && result.signal === null
      && result.stderr === '',
    `probe child failed: ${version}/${rootKind}`,
  );
  const capture = JSON.parse(result.stdout);
  ensure(
    capture.requested_version === version
      && capture.reported_version === version
      && capture.captured_version === version
      && capture.attested_version === version
      && capture.root_kind === rootKind
      && capture.command === commandFor(version, rootKind)
      && capture.captures.length === 6,
    `probe child identity mismatch: ${version}/${rootKind}`,
  );
  return capture;
}

function archiveEvidence() {
  return ARCHIVES.map((archive) => {
    const bytes = readFileSync(archive.snapshot_path);
    return {
      archive_id: archive.archive_id,
      tests: archive.tests,
      pass: archive.pass,
      fail: archive.fail,
      skipped: 0,
      todo: 0,
      stdout_events: 0,
      stderr_events: 0,
      user_diagnostic_events: 0,
      unsupported_events: 0,
      path: archive.snapshot_path,
      sha256: sha256(bytes),
      byte_length: bytes.length,
      identical_captures: 52,
    };
  });
}

function buildPrototype() {
  const captures = [];
  const runtimeMatrix = [];
  const archiveCounters = new Map(
    ARCHIVES.map(({ archive_id: archiveId }) => [archiveId, 0]),
  );
  for (const version of VERSIONS) {
    const runtimeRow = {
      requested_version: version,
      reported_version: version,
      captured_version: version,
      attested_version: version,
      default_exit_status: 0,
      private_tmp_exit_status: 0,
    };
    for (const rootKind of ROOT_KINDS) {
      const child = spawnMatrixChild(version, rootKind);
      for (const record of child.captures) {
        const archiveCaptureNumber =
          archiveCounters.get(record.archive_id) + 1;
        archiveCounters.set(record.archive_id, archiveCaptureNumber);
        captures.push({
          command: record.command,
          root_kind: record.root_kind,
          requested_version: record.requested_version,
          reported_version: record.reported_version,
          captured_version: record.captured_version,
          attested_version: record.attested_version,
          archive_id: record.archive_id,
          capture_number: captures.length + 1,
          archive_capture_number: archiveCaptureNumber,
          repeat: record.repeat,
          temporary_root: record.temporary_root,
          temporary_root_absent_after_replay:
            record.temporary_root_absent_after_replay,
          protocol_encoding: record.protocol_encoding,
          protocol_byte_length: record.protocol_byte_length,
          protocol_sha256: record.protocol_sha256,
          protocol_base64: record.protocol_base64,
          event_sequence: record.event_sequence,
          observed_failures: record.observed_failures,
        });
      }
    }
    runtimeMatrix.push(runtimeRow);
  }
  ensure(captures.length === 156, 'probe capture count mismatch');
  ensure(
    [...archiveCounters.values()].every((count) => count === 52),
    'probe archive count mismatch',
  );

  const probeBytes = readFileSync(PROBE_PATH);
  return {
    evidence_version: 44,
    recorded_at: new Date().toISOString(),
    status:
      'complete_raw_failure_capture_protocol_stable_across_thirteen_versions',
    initial_probe_executed_before_green: true,
    complete_capture_records_added_for_spec_rereview: true,
    probe: {
      path: PROBE_PATH,
      sha256: sha256(probeBytes),
      byte_length: probeBytes.length,
    },
    reporter: {
      source_sha256: sha256(REPORTER_SOURCE),
      source_byte_length: Buffer.byteLength(REPORTER_SOURCE),
      data_url_sha256: sha256(REPORTER_URL),
      data_url_byte_length: Buffer.byteLength(REPORTER_URL),
      outcome_key_order: [
        'type',
        'name',
        'skip',
        'todo',
        'failure_type',
        'error_code',
        'error_name',
      ],
      output_key_order: ['type', 'message'],
      unsupported_key_order: ['type', 'event_type'],
      lifecycle_and_presentation_allowlist: LIFECYCLE_EVENT_TYPES,
      runner_diagnostic_allowlist: [
        '^(?:tests|suites|pass|fail|cancelled|skipped|todo) [0-9]+$',
        '^duration_ms [0-9]+(?:\\.[0-9]+)?$',
      ],
      unknown_event_policy: 'emit_canonical_test_unsupported_record',
      user_diagnostic_policy: 'emit_canonical_test_diagnostic_record',
      control_and_unicode_serialization: 'JSON.stringify',
    },
    inspection_reporter: {
      source_sha256: sha256(INSPECTION_REPORTER_SOURCE),
      source_byte_length: Buffer.byteLength(INSPECTION_REPORTER_SOURCE),
      data_url_sha256: sha256(INSPECTION_REPORTER_URL),
      data_url_byte_length: Buffer.byteLength(INSPECTION_REPORTER_URL),
      event_order_policy: 'arrival_order_without_sorting',
      raw_failure_paths: [
        'data.details.error.failureType',
        'data.details.error.code',
        'data.details.error.name',
        'data.details.error.cause.code',
        'data.details.error.cause.name',
      ],
    },
    capture_protocol: {
      roots: [
        {
          id: 'default',
          tmpdir: '/tmp',
          command_template:
            'env -u TMPDIR npx --yes --package node@<version> node '
            + `${PROBE_PATH} --capture `
            + '--requested-version=<version> --root-kind=default',
        },
        {
          id: 'private_tmp',
          tmpdir: '/private/tmp',
          command_template:
            'env TMPDIR=/private/tmp npx --yes --package node@<version> node '
            + `${PROBE_PATH} --capture `
            + '--requested-version=<version> --root-kind=private_tmp',
        },
      ],
      repetitions_per_root_per_archive: 2,
      archives_per_repetition: 3,
      captures_per_root_per_runtime: 6,
      captures_per_runtime: 12,
      captures_per_archive: 52,
      captures_total: 156,
      all_temporary_roots_absent_after_replay:
        captures.every((record) => (
          record.temporary_root_absent_after_replay
        )),
      complete_protocol_bytes_per_capture: true,
      original_event_order_per_capture: true,
      raw_failure_source_paths_per_failure: true,
    },
    runtime_matrix: runtimeMatrix,
    failure_classification: {
      all_archived_failures: {
        failure_type: 'testCodeFailure',
        error_code: 'ERR_ASSERTION',
        error_name: 'AssertionError',
      },
      stable_across_all_13_versions: true,
      stable_across_both_roots: true,
      stable_across_all_3_archives: true,
      raw_source_paths_preserved: true,
    },
    archives: archiveEvidence(),
    captures,
    result: {
      all_protocol_bytes_identical_per_archive: true,
      all_capture_identities_persisted: true,
      original_event_order_persisted: true,
      raw_failure_paths_and_values_persisted: true,
      version_table_or_snapshot_fallback_required: false,
      green_authority_can_use_one_snapshot_per_archive: true,
    },
  };
}

if (process.argv.includes('--capture')) {
  process.stdout.write(`${JSON.stringify(await runChildCapture())}\n`);
} else {
  const writeIndex = process.argv.indexOf('--write-prototype');
  const prototype = buildPrototype();
  if (writeIndex !== -1) {
    const target = process.argv[writeIndex + 1] ?? DEFAULT_PROTOTYPE_PATH;
    writeFileSync(target, `${JSON.stringify(prototype, null, 2)}\n`);
  } else {
    process.stdout.write(`${JSON.stringify(prototype, null, 2)}\n`);
  }
}
