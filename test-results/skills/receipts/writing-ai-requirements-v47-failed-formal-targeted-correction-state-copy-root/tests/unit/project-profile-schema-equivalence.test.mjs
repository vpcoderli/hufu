import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import Ajv2020 from 'ajv/dist/2020.js';

import { validateProjectProfile } from '../../lib/project-profile.mjs';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const schema = JSON.parse(await readFile(path.join(
  packageRoot,
  'schemas/project-profile.schema.json',
)));
const validateSchema = new Ajv2020({
  allErrors: true,
  allowUnionTypes: true,
  strict: false,
}).compile(schema);

function triple(value, state = 'observed', source = 'fixture evidence') {
  return { value, state, source };
}

function stream(value, {
  redacted = false,
  reason = null,
  state = 'observed',
} = {}) {
  return {
    ...triple(value, state, 'executed read-only check'),
    redacted,
    redaction_reason: reason,
  };
}

function collection(value) {
  return triple([triple(value)]);
}

function validProfile() {
  return {
    mode: triple('existing'),
    root: triple('/project'),
    version_control: triple('git'),
    languages: collection('JavaScript'),
    runtimes: collection('Node.js 20'),
    package_managers: collection('npm'),
    commands: triple({
      install: triple('npm ci'),
      start: triple('npm start'),
      lint: triple('npm run lint'),
      typecheck: triple('npm run typecheck'),
      build: triple(null, 'unknown', 'package.json#scripts'),
      test: triple({ unit: triple('npm run test:unit') }),
      deploy: triple('npm run deploy'),
      rollback: triple(null, 'unknown', 'deployment scope'),
    }),
    entrypoints: collection('src/server.mjs'),
    modules: collection('src/server.mjs'),
    public_interfaces: collection('GET /health'),
    persistence: triple(null, 'unknown', 'complete inventory'),
    migrations: triple(null, 'unknown', 'complete inventory'),
    ci: collection('CI'),
    deployment_topology: collection('Kubernetes'),
    repository_instructions: collection('Read instructions'),
    source_layout: collection('src/'),
    test_layout: collection('tests/'),
    naming_conventions: collection('*.test.mjs'),
    protected_scope: collection('deploy/production.yaml'),
    prohibited_changes: collection('Do not change production'),
    testing: triple({
      frameworks: { node_test: triple('node:test') },
      configurations: { unit: triple('tests/unit/*.test.mjs') },
    }),
    baseline_checks: triple({
      unit: triple({
        command: triple('npm test'),
        working_directory: triple('/project'),
        stdout: stream('pass\n'),
        stderr: stream(''),
        exit_code: triple(0),
      }, 'observed', 'executed read-only check'),
    }),
    evidence: collection('bounded snapshot'),
  };
}

function caseWith(name, expected, mutate = () => {}) {
  const profile = validProfile();
  mutate(profile);
  return { name, expected, profile };
}

test('Draft 2020-12 schema and executable validator accept the same baseline matrices', () => {
  const marker = '[REDACTED:bearer-token]';
  const cases = [
    caseWith('canonical observed baseline', true),
    ...Array.from({ length: 8 }, (_unused, index) => caseWith(
      `stream rejects a residual ${index + 1}-character Bearer credential`,
      false,
      (profile) => {
        profile.baseline_checks.value.unit.value.stdout = stream(
          `Authorization: Bearer ${'a'.repeat(index + 1)}`,
        );
      },
    )),
    caseWith('stream rejects case-insensitive Bearer syntax', false, (profile) => {
      profile.baseline_checks.value.unit.value.stdout =
        stream('Authorization: bEaReR a');
    }),
    caseWith('stream rejects tab-separated Bearer syntax', false, (profile) => {
      profile.baseline_checks.value.unit.value.stdout =
        stream('Authorization: Bearer\ta');
    }),
    caseWith('stream rejects RFC b64token characters and padding', false, (profile) => {
      profile.baseline_checks.value.unit.value.stdout =
        stream('Authorization: Bearer A0-._~+/==; next');
    }),
    caseWith('unknown stream uses null and no redaction', true, (profile) => {
      profile.baseline_checks.value.unit.value.stdout =
        stream(null, { state: 'unknown' });
    }),
    caseWith('unknown integer uses null', true, (profile) => {
      profile.baseline_checks.value.unit.value.exit_code =
        triple(null, 'unknown', 'tool unavailable');
    }),
    caseWith('unknown baseline check uses null', true, (profile) => {
      profile.baseline_checks.value.unit =
        triple(null, 'unknown', 'tool unavailable');
    }),
    caseWith('observed stream rejects null', false, (profile) => {
      profile.baseline_checks.value.unit.value.stdout = stream(null);
    }),
    caseWith('unknown stream rejects string', false, (profile) => {
      profile.baseline_checks.value.unit.value.stdout =
        stream('output', { state: 'unknown' });
    }),
    caseWith('unknown stream rejects redaction metadata', false, (profile) => {
      profile.baseline_checks.value.unit.value.stdout = stream(null, {
        state: 'unknown',
        redacted: true,
        reason: ['bearer-token'],
      });
    }),
    caseWith('unredacted stream rejects a reason', false, (profile) => {
      profile.baseline_checks.value.unit.value.stdout = stream('output', {
        reason: ['bearer-token'],
      });
    }),
    caseWith('redacted stream requires a reason', false, (profile) => {
      profile.baseline_checks.value.unit.value.stdout = stream(marker, {
        redacted: true,
      });
    }),
    caseWith('redacted stream accepts marker and unique reason', true, (profile) => {
      profile.baseline_checks.value.unit.value.stdout = stream(marker, {
        redacted: true,
        reason: ['bearer-token'],
      });
    }),
    caseWith('redacted stream rejects duplicate reasons', false, (profile) => {
      profile.baseline_checks.value.unit.value.stdout = stream(marker, {
        redacted: true,
        reason: ['bearer-token', 'bearer-token'],
      });
    }),
    caseWith('redacted stream requires a marker', false, (profile) => {
      profile.baseline_checks.value.unit.value.stdout = stream('output', {
        redacted: true,
        reason: ['bearer-token'],
      });
    }),
    caseWith('unredacted stream rejects a residual secret', false, (profile) => {
      profile.baseline_checks.value.unit.value.stdout =
        stream('Authorization: Bearer topsecret-token-123456');
    }),
    caseWith('stream rejects a residual credential assignment', false, (profile) => {
      profile.baseline_checks.value.unit.value.stdout =
        stream('api_key=sk_live_1234567890abcdef');
    }),
    caseWith('stream rejects residual URI credentials', false, (profile) => {
      profile.baseline_checks.value.unit.value.stdout =
        stream('postgres://alice:S3cret-Password@db.example/app');
    }),
    caseWith('stream rejects a residual JWT', false, (profile) => {
      profile.baseline_checks.value.unit.value.stdout =
        stream('eyJabcdefgh.ijklmnop.qrstuvwx');
    }),
    caseWith('redacted stream rejects a residual secret', false, (profile) => {
      profile.baseline_checks.value.unit.value.stdout = stream(
        `Authorization: Bearer topsecret-token-123456 ${marker}`,
        { redacted: true, reason: ['bearer-token'] },
      );
    }),
    caseWith('observed integer rejects null', false, (profile) => {
      profile.baseline_checks.value.unit.value.exit_code = triple(null);
    }),
    caseWith('unknown integer rejects a number', false, (profile) => {
      profile.baseline_checks.value.unit.value.exit_code =
        triple(127, 'unknown', 'tool unavailable');
    }),
    caseWith('observed baseline check rejects null', false, (profile) => {
      profile.baseline_checks.value.unit = triple(null);
    }),
    caseWith('unknown baseline check rejects a payload', false, (profile) => {
      profile.baseline_checks.value.unit.state = 'unknown';
      profile.baseline_checks.value.unit.source = 'tool unavailable';
    }),
  ];

  const failures = [];
  for (const item of cases) {
    const schemaAccepted = validateSchema(item.profile);
    const validatorErrors = validateProjectProfile(item.profile);
    const validatorAccepted = validatorErrors.length === 0;
    if (
      schemaAccepted !== item.expected
      || validatorAccepted !== item.expected
      || schemaAccepted !== validatorAccepted
    ) {
      failures.push({
        case: item.name,
        expected: item.expected,
        schemaAccepted,
        schemaErrors: validateSchema.errors,
        validatorAccepted,
        validatorErrors,
      });
    }
  }
  assert.deepEqual(failures, []);
});

test('schema and executable validator share every reviewed redaction reason and residual-secret boundary', () => {
  const cases = [
    ['sk-proj-abcdefghijklmnop', 'openai-api-key'],
    ['ghp_abcdefghijklmnopqrstuvwxyz1234567890', 'github-token'],
    ['xoxb-1234567890-abcdefghijkl', 'slack-token'],
    ['AKIAABCDEFGHIJKLMNOP', 'aws-access-key-id'],
    ['Authorization: Basic dXNlcjpwYXNz', 'basic-auth'],
    [
      '-----BEGIN PRIVATE KEY-----\nYWJjZGVmZ2hpamts\n-----END PRIVATE KEY-----',
      'private-key',
    ],
  ];
  for (const [raw, reason] of cases) {
    const unsafe = validProfile();
    unsafe.baseline_checks.value.unit.value.stdout = stream(raw);
    assert.equal(validateSchema(unsafe), false, `schema residual: ${reason}`);
    assert.notDeepEqual(
      validateProjectProfile(unsafe),
      [],
      `validator residual: ${reason}`,
    );

    const safe = validProfile();
    safe.baseline_checks.value.unit.value.stdout = stream(
      `[REDACTED:${reason}]`,
      { redacted: true, reason: [reason] },
    );
    assert.equal(validateSchema(safe), true, `schema marker: ${reason}`);
    assert.deepEqual(
      validateProjectProfile(safe),
      [],
      `validator marker: ${reason}`,
    );
  }
});
