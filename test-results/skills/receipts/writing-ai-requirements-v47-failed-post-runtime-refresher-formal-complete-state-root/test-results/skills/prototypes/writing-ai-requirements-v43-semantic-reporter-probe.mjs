import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  replayVerifiedArchivedRed,
} from '../../../tests/helpers/writing-ai-requirements-v39-sealed-child-environment.mjs';

const ARCHIVE_IDS = [
  'v35-production-red',
  'v36-own-key-red',
  'v37-fixed-error-red',
];

const REPORTER_SOURCE = [
  'export default async function* semanticReporter(events) {',
  '  for await (const event of events) {',
  "    if (event.type === 'test:pass' || event.type === 'test:fail') {",
  '      yield JSON.stringify({',
  '        type: event.type,',
  '        name: event.data.name,',
  '        skip: Boolean(event.data.skip),',
  '        todo: Boolean(event.data.todo),',
  "      }) + '\\n';",
  "    } else if (event.type === 'test:stdout' || event.type === 'test:stderr') {",
  '      yield JSON.stringify({',
  '        type: event.type,',
  '        message: String(event.data.message),',
  "      }) + '\\n';",
  '    }',
  '  }',
  '}',
  '',
].join('\n');

const REPORTER_URL =
  `data:text/javascript;charset=utf-8,${encodeURIComponent(REPORTER_SOURCE)}`;

function sha256(value) {
  return `sha256:${createHash('sha256').update(value).digest('hex')}`;
}

const captures = [];
for (let repeat = 1; repeat <= 2; repeat += 1) {
  for (const archiveId of ARCHIVE_IDS) {
    let semantic;
    const structural = await replayVerifiedArchivedRed(
      process.cwd(),
      archiveId,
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
          return tap;
        },
      },
    );
    if (semantic?.error !== undefined) {
      throw semantic.error;
    }
    if (
      semantic?.status !== 1
      || semantic.signal !== null
      || semantic.stderr !== ''
    ) {
      throw new Error(`semantic reporter child failed for ${archiveId}`);
    }
    captures.push({
      repeat,
      archive_id: archiveId,
      temporary_root: structural.temporaryRoot,
      temporary_root_absent_after_replay:
        !(await import('node:fs')).existsSync(structural.temporaryRoot),
      protocol_sha256: sha256(semantic.stdout),
      protocol_byte_length: Buffer.byteLength(semantic.stdout),
      protocol: semantic.stdout,
    });
  }
}

console.log(JSON.stringify({
  runtime_version: process.versions.node,
  exec_path: process.execPath,
  tmpdir: (await import('node:os')).tmpdir(),
  reporter_source_sha256: sha256(REPORTER_SOURCE),
  reporter_source_byte_length: Buffer.byteLength(REPORTER_SOURCE),
  reporter_url_sha256: sha256(REPORTER_URL),
  reporter_url_byte_length: Buffer.byteLength(REPORTER_URL),
  captures,
}, null, 2));
