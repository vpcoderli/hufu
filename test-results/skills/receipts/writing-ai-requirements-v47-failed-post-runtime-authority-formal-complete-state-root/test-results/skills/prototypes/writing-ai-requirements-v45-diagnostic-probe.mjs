import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';

import {
  ARCHIVED_RED_DESCRIPTORS,
  replayVerifiedArchivedRed,
} from '../../../tests/helpers/writing-ai-requirements-v39-sealed-child-environment.mjs';

const PROBE_PATH =
  'test-results/skills/prototypes/'
  + 'writing-ai-requirements-v45-diagnostic-probe.mjs';
const COLLISION_PATH =
  'test-results/skills/prototypes/'
  + 'writing-ai-requirements-v45-diagnostic-collision.test.mjs';
const DEFAULT_PROTOTYPE_PATH =
  'test-results/skills/writing-ai-requirements-v45-diagnostic-prototype.json';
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
const SUFFIX_LABELS = [
  'tests',
  'suites',
  'pass',
  'fail',
  'cancelled',
  'skipped',
  'todo',
  'duration_ms',
];
const LIFECYCLE_EVENT_TYPES = new Set([
  'test:enqueue',
  'test:dequeue',
  'test:start',
  'test:plan',
  'test:complete',
  'test:summary',
]);
const INSPECTION_REPORTER_SOURCE = [
  'function primitive(value) {',
  "  return value === null || ['string', 'number', 'boolean']",
  '    .includes(typeof value) ? value : null;',
  '}',
  'export default async function* inspectionReporter(events) {',
  '  let eventIndex = 0;',
  '  for await (const event of events) {',
  '    const diagnostic = event.type === \'test:diagnostic\';',
  '    yield JSON.stringify({',
  '      event_index: eventIndex,',
  '      type: String(event.type),',
  '      name: primitive(event.data?.name),',
  '      data_keys: Object.keys(event.data ?? {}),',
  '      diagnostic_message: diagnostic',
  '        ? String(event.data.message) : null,',
  '      diagnostic_nesting: diagnostic',
  '        ? primitive(event.data.nesting) : null,',
  '      diagnostic_level: diagnostic',
  '        ? primitive(event.data.level) : null,',
  "    }) + '\\n';",
  '    eventIndex += 1;',
  '  }',
  '}',
  '',
].join('\n');
const INSPECTION_REPORTER_URL =
  `data:text/javascript;charset=utf-8,${
    encodeURIComponent(INSPECTION_REPORTER_SOURCE)
  }`;

function ensure(condition, message) {
  if (!condition) throw new Error(message);
}

function sha256(value) {
  return `sha256:${createHash('sha256').update(value).digest('hex')}`;
}

function parseOption(name) {
  const prefix = `--${name}=`;
  const option = process.argv.slice(2).find((value) => (
    value.startsWith(prefix)
  ));
  return option?.slice(prefix.length);
}

function commandFor(version) {
  return `env -u TMPDIR npx --yes --package node@${version} node ${
    PROBE_PATH
  } --capture --requested-version=${version}`;
}

function parseJsonl(text) {
  ensure(
    typeof text === 'string'
      && text.endsWith('\n')
      && !text.includes('\r')
      && !text.includes('\0'),
    'inspection output is invalid',
  );
  return text.slice(0, -1).split('\n').map(JSON.parse);
}

function inspectTerminalSuffix(events, expected) {
  const presentationEvents = events.filter(({ type }) => (
    !LIFECYCLE_EVENT_TYPES.has(type)
  ));
  ensure(presentationEvents.length >= 8, 'diagnostic trace is too short');
  const suffix = presentationEvents.slice(-8);
  ensure(
    suffix.every(({ type }) => type === 'test:diagnostic'),
    'terminal suffix contains a non-diagnostic event',
  );
  const messages = suffix.map(({ diagnostic_message: message }) => message);
  for (let index = 0; index < SUFFIX_LABELS.length; index += 1) {
    const label = SUFFIX_LABELS[index];
    const pattern = label === 'duration_ms'
      ? /^duration_ms [0-9]+(?:\.[0-9]+)?$/
      : new RegExp(`^${label} [0-9]+$`);
    ensure(pattern.test(messages[index]), 'terminal suffix order is invalid');
  }
  const numeric = Object.fromEntries(messages.slice(0, 7).map((message) => {
    const [label, value] = message.split(' ');
    return [label, Number(value)];
  }));
  ensure(
    numeric.tests === expected.tests
      && numeric.suites === 0
      && numeric.pass === expected.pass
      && numeric.fail === expected.fail
      && numeric.cancelled === 0
      && numeric.skipped === 0
      && numeric.todo === 0,
    'terminal suffix counts are invalid',
  );
  return {
    start_event_index: suffix[0].event_index,
    end_event_index: suffix.at(-1).event_index,
    messages,
    metadata: suffix.map((record) => ({
      data_keys: record.data_keys,
      nesting: record.diagnostic_nesting,
      level: record.diagnostic_level,
    })),
    trailing_lifecycle_events: events
      .slice(suffix.at(-1).event_index + 1)
      .map(({ type }) => type),
  };
}

function attestExecutable() {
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

function inspectChild(executable, entrypoint, options, expectedStatus) {
  const result = spawnSync(
    executable,
    [
      '--test',
      `--test-reporter=${INSPECTION_REPORTER_URL}`,
      entrypoint,
    ],
    options,
  );
  ensure(
    result.error === undefined
      && result.status === expectedStatus
      && result.signal === null
      && result.stderr === '',
    'inspection child failed',
  );
  return parseJsonl(result.stdout);
}

function inspectInlineChild(executable, source, options) {
  const result = spawnSync(
    executable,
    [
      `--test-reporter=${INSPECTION_REPORTER_URL}`,
      '--input-type=module',
      '--eval',
      source,
    ],
    options,
  );
  ensure(
    result.error === undefined
      && result.status === 0
      && result.signal === null
      && result.stderr === '',
    'inline inspection child failed',
  );
  return parseJsonl(result.stdout);
}

async function runCapture() {
  const requestedVersion = parseOption('requested-version');
  ensure(VERSIONS.includes(requestedVersion), 'requested version is invalid');
  const reportedVersion = process.version.replace(/^v/, '');
  const capturedVersion = process.versions.node;
  const attestedVersion = attestExecutable();
  ensure(
    requestedVersion === reportedVersion
      && requestedVersion === capturedVersion
      && requestedVersion === attestedVersion,
    'probe runtime identity is invalid',
  );

  const archiveTraces = [];
  for (const descriptor of ARCHIVED_RED_DESCRIPTORS) {
    let events;
    const replay = await replayVerifiedArchivedRed(
      process.cwd(),
      descriptor.id,
      {
        spawnImpl(executable, args, options) {
          events = inspectChild(executable, args.at(-1), options, 1);
          return spawnSync(executable, args, options);
        },
      },
    );
    ensure(
      !existsSync(replay.temporaryRoot),
      'archive probe root was not removed',
    );
    archiveTraces.push({
      archive_id: descriptor.id,
      command: commandFor(requestedVersion),
      temporary_root: replay.temporaryRoot,
      temporary_root_absent_after_replay: true,
      event_count: events.length,
      events,
      terminal_suffix: inspectTerminalSuffix(
        events,
        descriptor.counts,
      ),
    });
  }

  const collisionOptions = {
    cwd: process.cwd(),
    encoding: 'utf8',
    env: {
      PATH: process.env.PATH ?? '',
      LANG: 'C',
      LC_ALL: 'C',
      TZ: 'UTC',
      PWD: process.cwd(),
    },
    timeout: 10_000,
    maxBuffer: 8 * 1024 * 1024,
    windowsHide: true,
  };
  const collisionEvents = inspectInlineChild(
    process.execPath,
    readFileSync(COLLISION_PATH, 'utf8'),
    collisionOptions,
  );
  const collisionSuffix = inspectTerminalSuffix(
    collisionEvents,
    { tests: 1, pass: 1, fail: 0 },
  );
  const collisionMessages = collisionEvents
    .filter(({ type }) => type === 'test:diagnostic')
    .map(({ diagnostic_message: message }) => message);
  ensure(
    JSON.stringify(collisionMessages.slice(0, -8))
      === JSON.stringify(['tests 999', 'duration_ms 1']),
    'user diagnostic collision order is invalid',
  );
  return {
    requested_version: requestedVersion,
    reported_version: reportedVersion,
    captured_version: capturedVersion,
    attested_version: attestedVersion,
    command: commandFor(requestedVersion),
    archive_traces: archiveTraces,
    collision_trace: {
      command:
        `${process.execPath} --test-reporter=<inspection-data-url> `
        + `--input-type=module --eval <${COLLISION_PATH}>`,
      event_count: collisionEvents.length,
      events: collisionEvents,
      user_diagnostic_messages: collisionMessages.slice(0, -8),
      terminal_suffix: collisionSuffix,
    },
  };
}

function spawnVersion(version) {
  const result = spawnSync(
    'env',
    [
      '-u',
      'TMPDIR',
      'npx',
      '--yes',
      '--package',
      `node@${version}`,
      'node',
      PROBE_PATH,
      '--capture',
      `--requested-version=${version}`,
    ],
    {
      cwd: process.cwd(),
      encoding: 'utf8',
      timeout: 120_000,
      maxBuffer: 64 * 1024 * 1024,
      windowsHide: true,
    },
  );
  ensure(result.error === undefined, `probe spawn failed: ${version}`);
  ensure(
    result.status === 0
      && result.signal === null
      && result.stderr === '',
    `probe version failed: ${version}`,
  );
  return JSON.parse(result.stdout);
}

function buildPrototype() {
  const runtimes = VERSIONS.map(spawnVersion);
  const archiveTraces = runtimes.flatMap(({ requested_version: version, archive_traces: traces }) => (
    traces.map((trace) => ({ requested_version: version, ...trace }))
  ));
  const collisionTraces = runtimes.map((runtime) => ({
    requested_version: runtime.requested_version,
    ...runtime.collision_trace,
  }));
  const uniqueRoots = new Set(
    archiveTraces.map(({ temporary_root: root }) => root),
  );
  ensure(archiveTraces.length === 39, 'archive trace count is invalid');
  ensure(collisionTraces.length === 13, 'collision trace count is invalid');
  ensure(uniqueRoots.size === 39, 'archive roots are not unique');
  const rawTrailingEventVector = Object.fromEntries(runtimes.map((runtime) => {
    const observations = [
      ...runtime.archive_traces.map(
        ({ terminal_suffix: suffix }) => suffix.trailing_lifecycle_events,
      ),
      runtime.collision_trace.terminal_suffix.trailing_lifecycle_events,
    ];
    ensure(
      observations.every((events) => (
        JSON.stringify(events) === JSON.stringify(observations[0])
      )),
      `raw trailing event vector is inconsistent: ${
        runtime.requested_version
      }`,
    );
    return [runtime.requested_version, observations[0]];
  }));
  const probeBytes = readFileSync(PROBE_PATH);
  const collisionBytes = readFileSync(COLLISION_PATH);
  return {
    evidence_version: 45,
    recorded_at: new Date().toISOString(),
    status: 'raw_diagnostic_suffix_stable_across_thirteen_versions',
    probe: {
      path: PROBE_PATH,
      sha256: sha256(probeBytes),
      byte_length: probeBytes.length,
    },
    collision_fixture: {
      path: COLLISION_PATH,
      sha256: sha256(collisionBytes),
      byte_length: collisionBytes.length,
    },
    inspection_reporter: {
      source_sha256: sha256(INSPECTION_REPORTER_SOURCE),
      source_byte_length: Buffer.byteLength(INSPECTION_REPORTER_SOURCE),
      data_url_sha256: sha256(INSPECTION_REPORTER_URL),
      data_url_byte_length: Buffer.byteLength(INSPECTION_REPORTER_URL),
      event_order_policy: 'arrival_order_without_sorting',
      diagnostic_metadata_fields: [
        'Object.keys(event.data)',
        'event.data.nesting',
        'event.data.level',
      ],
    },
    terminal_suffix_rule: {
      position:
        'last_eight_presentation_events_at_eof_after_fixed_lifecycle_elision',
      lifecycle_event_allowlist: [...LIFECYCLE_EVENT_TYPES],
      raw_trailing_event_vector: rawTrailingEventVector,
      exact_labels: SUFFIX_LABELS,
      complete: true,
      contiguous: true,
      stable_across_all_versions: true,
      stable_across_all_archives: true,
      user_collision_precedes_suffix: true,
    },
    runtime_matrix: runtimes.map((runtime) => ({
      command: runtime.command,
      requested_version: runtime.requested_version,
      reported_version: runtime.reported_version,
      captured_version: runtime.captured_version,
      attested_version: runtime.attested_version,
      archive_traces: runtime.archive_traces.length,
      collision_traces: 1,
    })),
    archive_traces: archiveTraces,
    collision_traces: collisionTraces,
    result: {
      runtime_versions: 13,
      archive_traces: 39,
      collision_traces: 13,
      unique_archive_roots: uniqueRoots.size,
      all_archive_roots_absent: archiveTraces.every(
        ({ temporary_root_absent_after_replay: absent }) => absent,
      ),
      user_diagnostic_messages_visible_before_runner_suffix: true,
    },
  };
}

if (process.argv.includes('--capture')) {
  process.stdout.write(`${JSON.stringify(await runCapture())}\n`);
} else {
  const prototype = buildPrototype();
  const writeIndex = process.argv.indexOf('--write-prototype');
  if (writeIndex === -1) {
    process.stdout.write(`${JSON.stringify(prototype, null, 2)}\n`);
  } else {
    const target = process.argv[writeIndex + 1] ?? DEFAULT_PROTOTYPE_PATH;
    writeFileSync(target, `${JSON.stringify(prototype, null, 2)}\n`);
  }
}
