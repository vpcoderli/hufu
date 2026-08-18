import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  PROJECT_PROFILE_TOP_LEVEL_KEYS,
  sanitizeStream,
  validateProjectProfile,
} from '../../lib/project-profile.mjs';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));

function triple(value, state = 'observed', source = 'fixture evidence') {
  return { value, state, source };
}

function stream(value, redacted = false, redactionReason = null) {
  return {
    ...triple(value, 'observed', 'executed read-only check'),
    redacted,
    redaction_reason: redactionReason,
  };
}

function collection(...values) {
  return triple(values.map((value) => triple(value)));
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
      test: triple({
        unit: triple('npm run test:unit'),
        contract: triple('npm run test:contract'),
      }),
      deploy: triple('npm run deploy'),
      rollback: triple(null, 'unknown', 'deploy/ and runbooks'),
    }),
    entrypoints: collection('src/server.mjs'),
    modules: collection('src/server.mjs'),
    public_interfaces: collection('GET /health'),
    persistence: triple(null, 'unknown', 'complete inventory'),
    migrations: triple(null, 'unknown', 'complete inventory'),
    ci: collection('GitHub Actions'),
    deployment_topology: collection('Kubernetes Deployment'),
    repository_instructions: collection('Read-only fixture'),
    source_layout: collection('src/'),
    test_layout: collection('tests/'),
    naming_conventions: collection('*.test.mjs'),
    protected_scope: collection('deploy/production.yaml'),
    prohibited_changes: collection('Do not change production config'),
    testing: triple({
      frameworks: {
        node_test: triple('node:test'),
        vitest: triple('Vitest 3.2.4'),
      },
      configurations: {
        unit: triple('tests/unit/*.test.mjs'),
        contract: triple('tests/contracts/**/*.contract.test.mjs'),
      },
    }),
    baseline_checks: triple({
      unit: triple({
        command: triple('node --test tests/unit/math.test.mjs'),
        working_directory: triple('/project'),
        stdout: stream('one test passed\n'),
        stderr: stream(''),
        exit_code: triple(0),
      }, 'observed', 'executed read-only check'),
    }),
    evidence: collection('bounded snapshot'),
  };
}

function assertInvalid(profile, pattern) {
  const errors = validateProjectProfile(profile);
  assert.notEqual(errors.length, 0);
  assert.match(errors.join('\n'), pattern);
}

test('project profile schema closes all 23 top-level keys and lifecycle commands', async () => {
  const schema = JSON.parse(await readFile(path.join(
    packageRoot,
    'schemas/project-profile.schema.json',
  )));
  assert.equal(schema.additionalProperties, false);
  assert.deepEqual(
    [...schema.required].sort(),
    [...PROJECT_PROFILE_TOP_LEVEL_KEYS].sort(),
  );
  const commands = schema.$defs.commandsValue;
  assert.equal(commands.additionalProperties, false);
  assert.deepEqual([...commands.required].sort(), [
    'build',
    'deploy',
    'install',
    'lint',
    'rollback',
    'start',
    'test',
    'typecheck',
  ]);
});

test('schema and validator agree that unknown container triples use null', async () => {
  const schema = JSON.parse(await readFile(path.join(
    packageRoot,
    'schemas/project-profile.schema.json',
  )));
  const nonUnknownRefs = {
    collectionTriple: '#/$defs/collectionValue',
    commandsTriple: '#/$defs/commandsValue',
    namedMapTriple: '#/$defs/namedTripleMap',
    testingTriple: '#/$defs/testingValue',
    baselineChecksTriple: '#/$defs/baselineCheckMap',
  };
  for (const [definition, nonUnknownRef] of Object.entries(nonUnknownRefs)) {
    const contract = schema.$defs[definition];
    assert.deepEqual(
      contract.allOf,
      [
        {
          if: {
            properties: { state: { const: 'unknown' } },
            required: ['state'],
          },
          then: { properties: { value: { type: 'null' } } },
          else: {
            properties: {
              value: { $ref: nonUnknownRef },
            },
          },
        },
      ],
      definition,
    );
  }

  const profile = validProfile();
  for (const key of [
    'languages',
    'commands',
    'testing',
    'baseline_checks',
  ]) {
    profile[key] = triple(null, 'unknown', 'bounded inspection unavailable');
  }
  assert.deepEqual(validateProjectProfile(profile), []);
});

test('validator accepts the closed canonical Machine Profile', () => {
  assert.deepEqual(validateProjectProfile(validProfile()), []);
});

test('validator rejects top-level, command, test-map, and collection drift', () => {
  const extraTopLevel = validProfile();
  extraTopLevel.extra = triple('not allowed');
  assertInvalid(extraTopLevel, /\$\.extra.*not allowed/i);

  const commandDrift = validProfile();
  commandDrift.commands.value.test_unit = triple('npm run test:unit');
  assertInvalid(commandDrift, /commands\.value\.test_unit.*not allowed/i);

  const rawTestCommand = validProfile();
  rawTestCommand.commands.value.test.value.unit = 'npm run test:unit';
  assertInvalid(rawTestCommand, /commands\.value\.test\.value\.unit.*triple/i);

  const rawCollectionItem = validProfile();
  rawCollectionItem.languages.value[0] = 'JavaScript';
  assertInvalid(rawCollectionItem, /languages\.value\[0\].*triple/i);
});

test('validator closes testing maps and baseline payload fields', () => {
  const arrayFrameworks = validProfile();
  arrayFrameworks.testing.value.frameworks = [
    triple('node:test'),
  ];
  assertInvalid(arrayFrameworks, /testing\.value\.frameworks.*map/i);

  const rawBaselineField = validProfile();
  rawBaselineField.baseline_checks.value.unit.value.stdout = 'raw';
  assertInvalid(
    rawBaselineField,
    /baseline_checks\.value\.unit\.value\.stdout.*triple/i,
  );

  const extraBaselineField = validProfile();
  extraBaselineField.baseline_checks.value.unit.value.raw_hash =
    triple('sha256:not-allowed');
  assertInvalid(
    extraBaselineField,
    /baseline_checks\.value\.unit\.value\.raw_hash.*not allowed/i,
  );
});

test('validator recursively requires null for every unknown value', () => {
  const profile = validProfile();
  profile.commands.value.test.value.contract =
    triple('unknown', 'unknown', 'package.json#scripts');
  assertInvalid(
    profile,
    /commands\.value\.test\.value\.contract\.value.*null/i,
  );
});

test('sanitizeStream preserves ordinary output exactly', () => {
  const text = 'ordinary output: 42\n';
  assert.deepEqual(sanitizeStream(text), stream(text));
});

test('sanitizeStream redacts every nonempty RFC Bearer credential without consuming punctuation', () => {
  const cases = [
    ...Array.from({ length: 8 }, (_unused, index) => ({
      input: `Authorization: Bearer ${'a'.repeat(index + 1)}, next`,
      output: 'Authorization: Bearer [REDACTED:bearer-token], next',
    })),
    {
      input: 'authorization: bEaReR Z!',
      output: 'authorization: bEaReR [REDACTED:bearer-token]!',
    },
    {
      input: 'Authorization: Bearer\tabc)',
      output: 'Authorization: Bearer\t[REDACTED:bearer-token])',
    },
    {
      input: 'Authorization: Bearer A0-._~+/==; next',
      output: 'Authorization: Bearer [REDACTED:bearer-token]; next',
    },
  ];

  for (const { input, output } of cases) {
    const sanitized = sanitizeStream(input);
    assert.equal(sanitized.value, output, input);
    assert.equal(sanitized.redacted, true, input);
    assert.deepEqual(sanitized.redaction_reason, ['bearer-token'], input);
    assert.equal(Object.hasOwn(sanitized, 'raw'), false);
    assert.equal(Object.hasOwn(sanitized, 'raw_hash'), false);
  }

  const once = sanitizeStream('Authorization: Bearer a, next');
  assert.deepEqual(sanitizeStream(once.value), once);
  assert.doesNotMatch(JSON.stringify(once), /Authorization: Bearer a(?:,|")/);
  assert.doesNotMatch(
    JSON.stringify(once),
    new RegExp(createHash('sha256').update('a').digest('hex')),
  );
});

test('sanitizeStream deterministically removes tokens and connection credentials without raw hashes', () => {
  const bearer = 'abcDEF1234567890._-';
  const apiKey = 'sk_live_1234567890abcdef';
  const password = 'S3cret-Password';
  const raw = [
    `Authorization: Bearer ${bearer}`,
    `api_key=${apiKey}`,
    `DATABASE_URL=postgres://alice:${password}@db.example/app`,
  ].join('\n');

  const sanitized = sanitizeStream(raw);
  assert.equal(sanitized.redacted, true);
  assert.deepEqual(sanitized.redaction_reason, [
    'bearer-token',
    'credential-assignment',
    'uri-credentials',
  ]);
  assert.equal(
    sanitized.value,
    [
      'Authorization: Bearer [REDACTED:bearer-token]',
      'api_key=[REDACTED:credential-assignment]',
      'DATABASE_URL=postgres://[REDACTED:uri-credentials]@db.example/app',
    ].join('\n'),
  );
  const serialized = JSON.stringify(sanitized);
  for (const secret of [bearer, apiKey, password, 'alice']) {
    assert.doesNotMatch(serialized, new RegExp(secret));
    const digest = createHash('sha256').update(secret).digest('hex');
    assert.doesNotMatch(serialized, new RegExp(digest));
  }
  assert.equal(Object.hasOwn(sanitized, 'raw'), false);
  assert.equal(Object.hasOwn(sanitized, 'raw_hash'), false);
});

test('validator rejects unsanitized secret-bearing streams and accepts sanitized streams', () => {
  const token = 'topsecret-token-123456';
  const unsafe = validProfile();
  unsafe.baseline_checks.value.unit.value.stdout = stream(
    `Authorization: Bearer ${token}`,
  );
  assertInvalid(
    unsafe,
    /baseline_checks\.value\.unit\.value\.stdout.*secret.*redact/i,
  );

  const safe = validProfile();
  safe.baseline_checks.value.unit.value.stdout = sanitizeStream(
    `Authorization: Bearer ${token}`,
  );
  assert.deepEqual(validateProjectProfile(safe), []);
  assert.doesNotMatch(JSON.stringify(safe), new RegExp(token));
});

test('validator rejects an unredacted one-character Bearer credential', () => {
  const unsafe = validProfile();
  unsafe.baseline_checks.value.unit.value.stdout = stream(
    'Authorization: Bearer a',
  );
  assertInvalid(
    unsafe,
    /baseline_checks\.value\.unit\.value\.stdout.*secret.*redact/i,
  );

  const safe = validProfile();
  safe.baseline_checks.value.unit.value.stdout = sanitizeStream(
    'Authorization: Bearer a',
  );
  assert.deepEqual(validateProjectProfile(safe), []);
  assert.equal(
    safe.baseline_checks.value.unit.value.stdout.value,
    'Authorization: Bearer [REDACTED:bearer-token]',
  );
});

test('sanitizeStream redacts reviewed bare-token and private-key families in profile streams', () => {
  const cases = [
    ['sk-proj-abcdefghijklmnop,', 'openai-api-key'],
    ['(sk-proj-qrstuvwxyzABCDEF)', 'openai-api-key'],
    ['ghp_abcdefghijklmnopqrstuvwxyz1234567890)', 'github-token'],
    ['[ghp_ABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890]', 'github-token'],
    ['xoxb-1234567890-abcdefghijkl;', 'slack-token'],
    ['xoxb-ABCDEFGHIJ-1234567890.', 'slack-token'],
    ['AKIAABCDEFGHIJKLMNOP.', 'aws-access-key-id'],
    ['[AKIA1234567890ABCDEF]', 'aws-access-key-id'],
    ['Authorization: Basic dXNlcjpwYXNz,', 'basic-auth'],
    ['authorization:\tBASIC\tYWxpY2U6c2VjcmV0)', 'basic-auth'],
    [
      '-----BEGIN PRIVATE KEY-----\nYWJjZGVmZ2hpamts\n-----END PRIVATE KEY-----',
      'private-key',
    ],
    [
      '-----BEGIN RSA PRIVATE KEY-----\nYWJjZGVmZ2hpamts\n-----END RSA PRIVATE KEY-----',
      'private-key',
    ],
  ];
  for (const [raw, reason] of cases) {
    const sanitized = sanitizeStream(raw);
    assert.equal(sanitized.redacted, true, raw);
    assert.deepEqual(sanitized.redaction_reason, [reason], raw);
    assert.equal(
      sanitized.value.includes(`[REDACTED:${reason}]`),
      true,
      raw,
    );
    assert.notEqual(sanitized.value, raw, raw);
    assert.deepEqual(sanitizeStream(sanitized.value), sanitized, raw);

    for (const streamName of ['stdout', 'stderr']) {
      const unsafe = validProfile();
      unsafe.baseline_checks.value.unit.value[streamName] = stream(raw);
      assertInvalid(
        unsafe,
        new RegExp(`${streamName}.*secret.*redact`, 'i'),
      );

      const safe = validProfile();
      safe.baseline_checks.value.unit.value[streamName] = sanitized;
      assert.deepEqual(validateProjectProfile(safe), [], `${streamName}: ${raw}`);
    }
  }
});

test('sanitizeStream does not redact short ordinary near-misses for reviewed secret formats', () => {
  for (const text of [
    'Project code sk-proj',
    'SK-PROJ-abcdefghijklmnop is case-invalid',
    'prefixsk-proj-abcdefghijklmnop has no boundary',
    'GitHub prefix ghp_',
    'GHP_ABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890 is case-invalid',
    'Slack label xoxb-not-a-token',
    'XOXB-1234567890-abcdefghijkl is case-invalid',
    'The word AKIAs is ordinary text',
    'akiaabcdefghijklmnop is case-invalid',
    'AKIAABCDEFGHIJKLMNO is too short',
    'AKIAABCDEFGHIJKLMNOPQ is too long',
    'Basic authentication is unsupported',
    'Basic dXNlcjpwYXNz lacks an Authorization header',
    '-----BEGIN PUBLIC KEY-----',
  ]) {
    assert.deepEqual(sanitizeStream(text), stream(text), text);
  }
});
