import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const packageRoot = fileURLToPath(new URL('../../..', import.meta.url));
const V33_RECORD = Object.freeze({
  path: 'test-results/skills/writing-ai-requirements-v33-frozen-runtime.json',
  sha256: 'sha256:f822a84124fdfaccded856ed17c412fdfc3ee2d31850e91985cb90e1d960a249',
  byte_length: 4395,
});
const V33_HELPER = Object.freeze({
  path: 'tests/helpers/requirements-v33.mjs',
  sha256: 'sha256:53eddeba0900f103b0b7acbb928d64f5406120d8396dd8c1bc0d8499196f8396',
  byte_length: 8657,
});
const V33_POLICY = Object.freeze({
  path:
    'test-results/skills/snapshots/'
    + 'writing-ai-requirements-v34-preproduction-v33-policy.json',
  sha256: 'sha256:c672d37111548ef1e0516d002d7ad4e004909854ff12c6cb471153074ae82f1b',
  byte_length: 2969,
});
const V33_GENERATOR = Object.freeze({
  path:
    'test-results/skills/snapshots/'
    + 'writing-ai-requirements-v34-preproduction-v33-generator.mjs',
  sha256: 'sha256:0960ce0b6fff29dd8e78c68059b5f5d148c218acae8647bd336297d5fb7f372b',
  byte_length: 8975,
});
const QUALITY_CORRECTION = Object.freeze({
  path:
    'test-results/skills/'
    + 'writing-ai-requirements-v33-quality-semantic-correction.json',
  sha256: 'sha256:a8176f6618fd4a3d41045f4db069819d1815140de88efa2e4b1ae6c5351d224a',
  byte_length: 2907,
});

function absolute(relative) {
  return path.join(packageRoot, relative);
}

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

async function exactBytes(identity) {
  const bytes = await readFile(absolute(identity.path));
  assert.equal(sha256(bytes), identity.sha256, identity.path);
  if (identity.byte_length !== undefined) {
    assert.equal(bytes.length, identity.byte_length, identity.path);
  }
  return bytes;
}

function machineSource(raw) {
  return `## Machine Requirements
\`\`\`json
${raw}
\`\`\`
`;
}

function throwsDiagnostic(parseRequirements, raw, expected) {
  assert.throws(
    () => parseRequirements(machineSource(raw)),
    { message: expected },
  );
}

let environmentPromise;

async function environment() {
  if (environmentPromise !== undefined) return environmentPromise;
  environmentPromise = (async () => {
    const record = JSON.parse(await exactBytes(V33_RECORD));
    const verifierBytes = await exactBytes(record.replay_verifier);
    const verifier = await import(
      `data:text/javascript;base64,${verifierBytes.toString('base64')}`
    );
    const runtime = await verifier.frozenRequirementsRuntime(
      packageRoot,
      33,
      record.frozen_inputs,
    );
    const helperBytes = await exactBytes(V33_HELPER);
    const helperSource = helperBytes.toString('utf8').replace(
      /^import \{\n  assertValidRequirementsArtifactSource,\n\} from '\.\.\/\.\.\/lib\/requirements\.mjs';\n\n/,
      '',
    );
    const fixture = await import(
      `data:text/javascript;base64,${Buffer.from(helperSource).toString('base64')}`
    );
    return {
      fixture,
      helperSource,
      record,
      runtime,
      verifier,
    };
  })();
  return environmentPromise;
}

test.after(async () => {
  if (environmentPromise === undefined) return;
  const { runtime } = await environmentPromise;
  await rm(runtime.root, { recursive: true, force: true });
});

async function generatorFixture(t, policySource) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'requirements-v34-red-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await Promise.all([
    mkdir(path.join(root, 'scripts'), { recursive: true }),
    mkdir(path.join(root, 'policies'), { recursive: true }),
    mkdir(path.join(root, 'lib'), { recursive: true }),
    mkdir(path.join(root, 'schemas'), { recursive: true }),
  ]);
  await Promise.all([
    writeFile(
      path.join(root, 'scripts/generate-requirements-label-policy.mjs'),
      await exactBytes(V33_GENERATOR),
    ),
    writeFile(
      path.join(root, 'policies/requirements-label-policy-v33.json'),
      policySource,
    ),
    writeFile(
      path.join(root, 'lib/requirements.mjs'),
      await readFile(absolute(
        'test-results/skills/snapshots/writing-ai-requirements-v33-validator.mjs',
      )),
    ),
    writeFile(
      path.join(root, 'schemas/requirements.schema.json'),
      await readFile(absolute(
        'test-results/skills/snapshots/writing-ai-requirements-v33-schema.json',
      )),
    ),
  ]);
  return {
    root,
    run(...args) {
      return spawnSync(
        process.execPath,
        [
          path.join(root, 'scripts/generate-requirements-label-policy.mjs'),
          ...args,
        ],
        { cwd: root, encoding: 'utf8', timeout: 10000 },
      );
    },
  };
}

async function policyObject() {
  return JSON.parse(await exactBytes(V33_POLICY));
}

test('exact v33 evidence and preproduction quality inputs are byte-bound', async () => {
  const { record, runtime, verifier } = await environment();
  assert.equal(Object.keys(record.frozen_inputs).length, 10);
  assert.equal(runtime.closure.length, 8);
  assert.equal(verifier.frozenRequirementsExecutionPolicy(33).version, 33);
  assert.equal(verifier.frozenRequirementsExecutionPolicy(34), undefined);
  await exactBytes(V33_POLICY);
  await exactBytes(V33_GENERATOR);
  await exactBytes(QUALITY_CORRECTION);
});

test('sparse attacker length returns nonfatal dense-array error under 32 MiB heap', async () => {
  const { helperSource, runtime } = await environment();
  const validatorUrl = pathToFileURL(
    path.join(runtime.root, 'lib/requirements.mjs'),
  ).href;
  const helperUrl =
    `data:text/javascript;base64,${Buffer.from(helperSource).toString('base64')}`;
  const script = `
    import { validateRequirements } from ${JSON.stringify(validatorUrl)};
    const fixture = await import(${JSON.stringify(helperUrl)});
    const document = fixture.requirementsDocument({
      includeQuality: true,
      includeUncertainty: true,
    });
    document.goals = new Array(100000000);
    const errors = validateRequirements(document);
    process.stdout.write(JSON.stringify(errors));
  `;
  const result = spawnSync(
    process.execPath,
    [
      '--max-old-space-size=32',
      '--input-type=module',
      '--eval',
      script,
    ],
    { encoding: 'utf8', timeout: 10000 },
  );
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.signal, null);
  assert.match(result.stdout, /ordinary dense array/);
  assert.doesNotMatch(result.stderr, /heap limit|out of memory|FATAL ERROR/i);
});

test('raw Machine JSON rejects more than 1,048,576 UTF-8 bytes', async () => {
  const { runtime } = await environment();
  const raw = JSON.stringify({ value: 'x'.repeat(1_048_577) });
  throwsDiagnostic(
    runtime.validator.parseRequirements,
    raw,
    'Machine Requirements JSON exceeds the maximum byte length',
  );
});

test('raw Machine JSON rejects nesting deeper than 64 containers', async () => {
  const { runtime } = await environment();
  const raw = `${'['.repeat(65)}0${']'.repeat(65)}`;
  throwsDiagnostic(
    runtime.validator.parseRequirements,
    raw,
    'Machine Requirements JSON exceeds the maximum nesting depth',
  );
});

test('raw Machine JSON rejects more than 50,000 parsed nodes', async () => {
  const { runtime } = await environment();
  const entries = Array.from(
    { length: 10_000 },
    (_, index) => `"k${index}":[0,0,0,0]`,
  );
  throwsDiagnostic(
    runtime.validator.parseRequirements,
    `{${entries.join(',')}}`,
    'Machine Requirements JSON exceeds the maximum node count',
  );
});

test('raw Machine JSON rejects arrays longer than 10,000', async () => {
  const { runtime } = await environment();
  throwsDiagnostic(
    runtime.validator.parseRequirements,
    `[${'0,'.repeat(10_000)}0]`,
    'Machine Requirements JSON exceeds the maximum container entry count',
  );
});

test('raw Machine JSON rejects objects larger than 10,000 entries', async () => {
  const { runtime } = await environment();
  const entries = Array.from(
    { length: 10_001 },
    (_, index) => `"k${index}":0`,
  );
  throwsDiagnostic(
    runtime.validator.parseRequirements,
    `{${entries.join(',')}}`,
    'Machine Requirements JSON exceeds the maximum container entry count',
  );
});

test('bounded JSON and ordinary dense arrays remain valid controls', async () => {
  const { fixture, runtime } = await environment();
  const parsed = runtime.validator.parseRequirements(machineSource(
    '{"nested":[1,{"safe":true}],"value":null}',
  ));
  assert.deepEqual(parsed, {
    nested: [1, { safe: true }],
    value: null,
  });
  assert.deepEqual(
    runtime.validator.validateRequirements(fixture.requirementsDocument({
      includeQuality: true,
      includeUncertainty: true,
    })),
    [],
  );
});

test('resolves accepts current Requirement and existing assumption controls', async () => {
  const { fixture, runtime } = await environment();
  const current = fixture.requirementsDocument({ includeUncertainty: true });
  assert.deepEqual(runtime.validator.validateRequirements(current), []);
  const assumption = fixture.requirementsDocument({ includeUncertainty: true });
  assumption.blocking_questions['BQ-ORD-001'].resolves = ['ASM-ORD-001'];
  assert.deepEqual(runtime.validator.validateRequirements(assumption), []);
});

test('resolves rejects a syntactically valid dangling target', async () => {
  const { fixture, runtime } = await environment();
  const document = fixture.requirementsDocument({ includeUncertainty: true });
  document.blocking_questions['BQ-ORD-001'].resolves = ['REQ-ORD-999'];
  assert.match(
    runtime.validator.validateRequirements(document).join('\n'),
    /resolves.*registered Requirement or assumption/i,
  );
});

test('resolves rejects duplicate targets', async () => {
  const { fixture, runtime } = await environment();
  const document = fixture.requirementsDocument({ includeUncertainty: true });
  document.blocking_questions['BQ-ORD-001'].resolves = [
    'REQ-ORD-001',
    'REQ-ORD-001',
  ];
  assert.match(
    runtime.validator.validateRequirements(document).join('\n'),
    /resolves.*duplicate/i,
  );
});

test('policy parser rejects decoded duplicate keys', async (t) => {
  const source = (await exactBytes(V33_POLICY)).toString('utf8').replace(
    '"policy_version": 33,',
    '"policy_version": 33,\n  "policy_\\u0076ersion": 33,',
  );
  const fixture = await generatorFixture(t, source);
  const result = fixture.run('--write');
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /duplicate object key/i);
});

test('policy rejects an unknown root key', async (t) => {
  const policy = await policyObject();
  policy.reviewed_verb_aliases = ['allow'];
  const fixture = await generatorFixture(
    t,
    `${JSON.stringify(policy, null, 2)}\n`,
  );
  const result = fixture.run('--write');
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /exactly the required.*root keys/i);
});

test('policy rejects empty core alias arrays', async (t) => {
  const policy = await policyObject();
  policy.technology_label_aliases = [];
  const fixture = await generatorFixture(
    t,
    `${JSON.stringify(policy, null, 2)}\n`,
  );
  const result = fixture.run('--write');
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /technology_label_aliases.*not be empty/i);
});

test('policy rejects typo keys inside a verb override', async (t) => {
  const policy = await policyObject();
  policy.verb_form_overrides.permit.past_tense = ['permitted'];
  const fixture = await generatorFixture(
    t,
    `${JSON.stringify(policy, null, 2)}\n`,
  );
  const result = fixture.run('--write');
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /verb override.*exactly the required/i);
});

test('policy rejects admit without its audited doubling override', async (t) => {
  const policy = await policyObject();
  policy.reviewed_verb_bases.push('admit');
  const fixture = await generatorFixture(
    t,
    `${JSON.stringify(policy, null, 2)}\n`,
  );
  const result = fixture.run('--write');
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /admit.*override/i);
});

test('policy accepts audited future verb, technology, and secret additions', async (t) => {
  const policy = await policyObject();
  policy.reviewed_verb_bases.push('admit');
  policy.verb_form_overrides.admit = {
    third_person_singular: ['admits'],
    past: ['admitted'],
    gerund: ['admitting'],
    additional: [],
  };
  policy.technology_label_aliases.push('quarkbase');
  policy.secret_family_label_aliases.push('gzz');
  const fixture = await generatorFixture(
    t,
    `${JSON.stringify(policy, null, 2)}\n`,
  );
  const result = fixture.run('--write');
  assert.equal(result.status, 0, result.stderr);
  const runtime = await readFile(
    path.join(fixture.root, 'lib/requirements.mjs'),
    'utf8',
  );
  for (const expected of [
    '"admits"',
    '"admitted"',
    '"admitting"',
    '"quarkbase"',
    '"gzz"',
  ]) {
    assert.equal(runtime.includes(expected), true, expected);
  }
});

test('policy rejects overrides for unknown verb bases', async (t) => {
  const policy = await policyObject();
  policy.verb_form_overrides.unknownverb = {
    third_person_singular: ['unknownverbs'],
    past: ['unknownverbed'],
    gerund: ['unknownverbing'],
    additional: [],
  };
  const fixture = await generatorFixture(
    t,
    `${JSON.stringify(policy, null, 2)}\n`,
  );
  const result = fixture.run('--write');
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /no reviewed base/i);
});
