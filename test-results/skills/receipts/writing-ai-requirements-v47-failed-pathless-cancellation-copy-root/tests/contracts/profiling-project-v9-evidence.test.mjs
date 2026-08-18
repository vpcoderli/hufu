import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import Ajv2020 from 'ajv/dist/2020.js';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const evidencePath = path.join(
  packageRoot,
  'test-results/skills/profiling-project-v9.json',
);
const fixtureRoot = path.join(
  packageRoot,
  'tests/fixtures/profile-existing-repo',
);

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

const V9_VALIDATOR_SHA256 =
  'sha256:5f3bd95bafbd81a3ad23d6334e06528d24d51497b32e7d1f722556dfa70517f0';
const V9_VALIDATOR_BYTE_LENGTH = 13043;

async function frozenV9Governance() {
  const evidence = JSON.parse(await readFile(evidencePath, 'utf8'));
  const requestBytes = await readFile(path.join(
    packageRoot,
    evidence.request.path,
  ));
  assert.equal(sha256(requestBytes), evidence.request.sha256);
  const request = JSON.parse(requestBytes);
  const schemaBytes = Buffer.from(request.schema.text);
  const validatorBytes = Buffer.from(request.validator.text);
  assert.equal(sha256(schemaBytes), request.schema.sha256);
  assert.equal(sha256(schemaBytes), evidence.schema.sha256);
  assert.equal(sha256(validatorBytes), request.validator.sha256);
  assert.equal(sha256(validatorBytes), evidence.validator.sha256);
  assert.equal(sha256(validatorBytes), V9_VALIDATOR_SHA256);
  assert.equal(validatorBytes.length, V9_VALIDATOR_BYTE_LENGTH);
  const validator = await import(
    `data:text/javascript;base64,${validatorBytes.toString('base64')}`
  );
  return {
    evidence,
    request,
    schema: JSON.parse(schemaBytes.toString('utf8')),
    schemaBytes,
    validator,
    validatorBytes,
  };
}

function frozenV9Frontmatter(source) {
  const match = source.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  assert.notEqual(match, null, 'missing v9 artifact frontmatter');
  const attributes = {};
  for (const line of match[1].split(/\r?\n/)) {
    const separator = line.indexOf(':');
    assert.notEqual(separator, -1, `invalid v9 frontmatter line: ${line}`);
    const key = line.slice(0, separator).trim();
    const rawValue = line.slice(separator + 1).trim();
    attributes[key] = (
      rawValue.startsWith('"')
      || rawValue.startsWith('[')
    )
      ? JSON.parse(rawValue)
      : rawValue;
  }
  return attributes;
}

function artifactFrom(response) {
  const match = response.match(
    /(?:^|\n)BEGIN_ARTIFACT\n([\s\S]*?)\nEND_ARTIFACT(?:\n|$)/,
  );
  assert.notEqual(match, null, 'missing artifact boundaries');
  return match[1];
}

function marker(response, name) {
  const matches = [
    ...response.matchAll(new RegExp(`(?:^|\\n)${name}: ([^\\n]+)`, 'g')),
  ];
  assert.equal(matches.length, 1, `${name} must appear exactly once`);
  return matches[0][1];
}

test('v9 historical contract does not import mutable current profile governance', async () => {
  const testSource = await readFile(fileURLToPath(import.meta.url), 'utf8');
  assert.doesNotMatch(
    testSource,
    /from\s+['"]\.\.\/\.\.\/lib\/project-profile\.mjs['"]/,
  );
  assert.doesNotMatch(
    testSource,
    /from\s+['"]\.\.\/\.\.\/lib\/frontmatter\.mjs['"]/,
  );
  assert.doesNotMatch(
    testSource,
    /from\s+['"]\.\.\/helpers\/project-profile-lifecycle\.mjs['"]/,
  );
});

test('v9 embedded validator stays authoritative across current-runtime drift', async () => {
  const { validator, validatorBytes } = await frozenV9Governance();
  const currentBytes = await readFile(path.join(
    packageRoot,
    'lib/project-profile.mjs',
  ));
  assert.notEqual(sha256(currentBytes), sha256(validatorBytes));
  assert.equal(
    validator.sanitizeStream('sk-proj-abcdefghijklmnop').redacted,
    false,
  );
  assert.match(currentBytes.toString('utf8'), /openai-api-key/);
});

test('v9 freezes the full request and exact embedded governing bytes', async () => {
  const evidence = JSON.parse(await readFile(evidencePath, 'utf8'));
  const [
    requestBytes,
    skillBytes,
    snapshotBytes,
    inputBytes,
  ] =
    await Promise.all([
      readFile(path.join(packageRoot, evidence.request.path)),
      readFile(path.join(packageRoot, evidence.skill.path)),
      readFile(path.join(packageRoot, evidence.skill.snapshot_path)),
      readFile(path.join(packageRoot, evidence.input.path)),
    ]);
  const request = JSON.parse(requestBytes);
  const schemaBytes = Buffer.from(request.schema.text);
  const validatorBytes = Buffer.from(request.validator.text);

  assert.equal(evidence.evidence_version, 9);
  assert.equal(evidence.request.sha256, sha256(requestBytes));
  assert.equal(evidence.skill.sha256, sha256(skillBytes));
  assert.equal(evidence.skill.sha256, sha256(snapshotBytes));
  assert.equal(evidence.schema.sha256, sha256(schemaBytes));
  assert.equal(evidence.validator.sha256, sha256(validatorBytes));
  assert.equal(evidence.input.sha256, sha256(inputBytes));
  assert.equal(request.run_id, evidence.run_id);
  assert.equal(request.request_text, evidence.green.request_text);
  assert.equal(request.skill.text, skillBytes.toString('utf8'));
  assert.equal(request.skill.sha256, sha256(snapshotBytes));
  assert.equal(request.schema.text, schemaBytes.toString('utf8'));
  assert.equal(request.schema.sha256, sha256(schemaBytes));
  assert.equal(request.validator.text, validatorBytes.toString('utf8'));
  assert.equal(request.validator.sha256, sha256(validatorBytes));
  assert.equal(request.input.text, inputBytes.toString('utf8'));
  assert.equal(request.input.sha256, sha256(inputBytes));
});

test('v9 binds the unedited first final and records controller chronology', async () => {
  const evidence = JSON.parse(await readFile(evidencePath, 'utf8'));
  const rawBytes = await readFile(
    path.join(packageRoot, evidence.green.raw.path),
  );
  assert.equal(evidence.green.raw.sha256, sha256(rawBytes));
  assert.equal(evidence.green.response_sha256, sha256(rawBytes));
  assert.equal(evidence.green.response, rawBytes.toString('utf8'));
  assert.equal(marker(evidence.green.response, 'RUN_ID'), evidence.run_id);
  assert.equal(
    marker(evidence.green.response, 'INPUT_SHA256'),
    evidence.input.sha256,
  );
  assert.equal(
    evidence.green.timestamp_provenance,
    'controller wall-clock observations; not independently attested',
  );
  const started = Date.parse(evidence.green.recorded_started_at);
  const completed = Date.parse(evidence.green.recorded_completed_at);
  assert.equal(Number.isFinite(started), true);
  assert.equal(Number.isFinite(completed), true);
  assert.ok(started <= completed);
  assert.equal(evidence.green.criteria_passed, true);
  assert.equal(evidence.green.response_edited, false);
  assert.equal(evidence.green.evaluation_final.byte_length, rawBytes.length);
  assert.equal(evidence.green.evaluation_final.sha256, sha256(rawBytes));
  assert.equal(
    evidence.green.archival.method,
    'fresh evaluator copied its immediately preceding first final byte-for-byte after completion',
  );
  assert.equal(evidence.green.archival.followup_was_evaluation, false);
  assert.equal(evidence.green.archival.qualifying, false);
  assert.equal(evidence.green.archival.archival_ack, 'success');
});

test('v9 raw first final passes frontmatter, schema, and executable validator contracts', async () => {
  const {
    evidence,
    schema,
    validator,
  } = await frozenV9Governance();
  const artifact = artifactFrom(evidence.green.response);
  const attributes = frozenV9Frontmatter(artifact);
  assert.deepEqual(Object.keys(attributes).sort(), [
    'artifact_id',
    'artifact_type',
    'depends_on',
    'implemented_by',
    'project_id',
    'satisfies',
    'schema_version',
    'status',
    'supersedes',
    'verified_by',
  ]);
  assert.equal(attributes.artifact_id, 'PROF-SYS-001');
  assert.equal(attributes.artifact_type, 'project-profile');
  assert.equal(attributes.project_id, 'profile-existing-repo-fixture');
  assert.equal(attributes.schema_version, '1.0');
  assert.equal(attributes.status, 'ready');

  const profile = validator.parseProjectProfile(artifact);
  assert.deepEqual(validator.validateProjectProfile(profile), []);
  const validateSchema = new Ajv2020({
    allErrors: true,
    allowUnionTypes: true,
    strict: false,
  }).compile(schema);
  assert.equal(
    validateSchema(profile),
    true,
    JSON.stringify(validateSchema.errors),
  );
  assert.deepEqual(Object.keys(profile.commands.value).sort(), [
    'build',
    'deploy',
    'install',
    'lint',
    'rollback',
    'start',
    'test',
    'typecheck',
  ]);
  assert.deepEqual(
    Object.keys(profile.commands.value.test.value).sort(),
    ['contract', 'unit'],
  );
  assert.deepEqual(
    Object.keys(profile.testing.value.frameworks).sort(),
    ['node_test', 'vitest'],
  );
  assert.deepEqual(
    Object.keys(profile.testing.value.configurations).sort(),
    ['contract', 'unit'],
  );
  const checks = Object.values(profile.baseline_checks.value);
  for (const check of checks) {
    for (const streamName of ['stdout', 'stderr']) {
      const stream = check.value[streamName];
      assert.equal(stream.redacted, false);
      assert.equal(stream.redaction_reason, null);
    }
  }
  const unitCheck = checks.find(
    (check) => (
      check.value.command.value === 'node --test tests/unit/math.test.mjs'
    ),
  );
  const contractCheck = checks.find(
    (check) => check.value.command.value === 'npm run test:contract',
  );
  assert.notEqual(unitCheck, undefined);
  assert.notEqual(contractCheck, undefined);
  assert.equal(
    unitCheck.value.stdout.value,
    '✔ adds two numbers (0.220584ms)\nℹ tests 1\nℹ suites 0\nℹ pass 1\nℹ fail 0\nℹ cancelled 0\nℹ skipped 0\nℹ todo 0\nℹ duration_ms 31.3325\n',
  );
  assert.equal(
    contractCheck.value.stderr.value,
    'sh: vitest: command not found\n',
  );
});

test('v9 governing validators reject and sanitize the shortest Bearer credential', async () => {
  const {
    evidence,
    schema,
    validator,
  } = await frozenV9Governance();
  const profile = validator.parseProjectProfile(
    artifactFrom(evidence.green.response),
  );
  const validateSchema = new Ajv2020({
    allErrors: true,
    allowUnionTypes: true,
    strict: false,
  }).compile(schema);
  const unsafe = structuredClone(profile);
  unsafe.baseline_checks.value.unit.value.stdout = {
    value: 'Authorization: Bearer a',
    state: 'observed',
    source: 'executed read-only check',
    redacted: false,
    redaction_reason: null,
  };
  assert.equal(validateSchema(unsafe), false);
  assert.match(
    validator.validateProjectProfile(unsafe).join('\n'),
    /contains a secret and must be redacted/,
  );

  const safe = structuredClone(profile);
  safe.baseline_checks.value.unit.value.stdout = validator.sanitizeStream(
    'Authorization: Bearer a',
  );
  assert.equal(validateSchema(safe), true, JSON.stringify(validateSchema.errors));
  assert.deepEqual(validator.validateProjectProfile(safe), []);
  assert.deepEqual(
    validator.sanitizeStream(
      safe.baseline_checks.value.unit.value.stdout.value,
    ),
    safe.baseline_checks.value.unit.value.stdout,
  );
  assert.equal(
    safe.baseline_checks.value.unit.value.stdout.value,
    'Authorization: Bearer [REDACTED:bearer-token]',
  );
  assert.doesNotMatch(JSON.stringify(safe), /Authorization: Bearer a(?:\\|")/);
});

test('v9 records the completed isolated register lifecycle without replaying mutable current code', async () => {
  const evidence = JSON.parse(await readFile(evidencePath, 'utf8'));
  assert.deepEqual(evidence.verification.lifecycle_probe.required_results, [
    'init exit 0',
    'register exit 0',
    'validate PASS',
    'Manifest PROF-SYS-001 status ready',
  ]);
  assert.equal(
    evidence.verification.lifecycle_probe.isolation,
    'fresh mkdtemp project; fixture is never written',
  );
  assert.equal(
    evidence.verification.lifecycle_probe.artifact_source,
    'exact artifact extracted from the unedited first final',
  );
  assert.equal(
    evidence.verification.lifecycle_probe.artifact_path,
    'absolute path beneath the mkdtemp project',
  );
});

test('v9 uses one resolved absolute root and register owns Manifest persistence', async () => {
  const evidence = JSON.parse(await readFile(evidencePath, 'utf8'));
  const response = evidence.green.response;
  const artifactPath = path.join(
    fixtureRoot,
    '.ai-sdlc/artifacts/PROF-SYS-001.md',
  );
  const init = response.indexOf(
    `artifact-graph init ${fixtureRoot} profile-existing-repo-fixture`,
  );
  const write = response.indexOf('Write only the artifact');
  const register = response.indexOf(
    `artifact-graph register ${fixtureRoot} ${artifactPath}`,
  );
  const validate = response.indexOf(
    `artifact-graph validate ${fixtureRoot}`,
  );
  const route = response.indexOf(
    `artifact-graph route ${fixtureRoot}`,
  );
  assert.ok(init > 0);
  assert.ok(write > init);
  assert.ok(register > write);
  assert.ok(validate > register);
  assert.ok(route > validate);
  assert.match(
    response.slice(write, register),
    /do not edit Manifest status directly/i,
  );
  assert.match(
    response.slice(register, validate),
    /register persists the Manifest node and `?ready`? status/i,
  );
});

test('v9 preserves all historical v1-v8 evidence bytes and outcomes', async () => {
  const evidence = JSON.parse(await readFile(evidencePath, 'utf8'));
  const expected = new Map([
    ['test-results/skills/profiling-project.json', 'sha256:1dd5a314cb3e9a3f345ebf6b0a79de08107d891b800784b2521fb760f901986b'],
    ['test-results/skills/snapshots/profiling-project-v1-SKILL.md', 'sha256:b851f89ec0ea61733430181d4e23b203e585905d3683926ed61cd64c648e4802'],
    ['test-results/skills/profiling-project-v2.json', 'sha256:814b17c8a85ba96415884069d36e9649b1001b056d3704a620719091ae62e54b'],
    ['test-results/skills/raw/profiling-project-v2-green.md', 'sha256:6a1255e7a0cc04ac4d288b37bf91d244b6c3bc348276422524001c612c7bd084'],
    ['test-results/skills/snapshots/profiling-project-v2-SKILL.md', 'sha256:786b8905534c0d5fdce5a8c3980f6dd9b0a97e13b5c0f0a2be649ba5e1e8e159'],
    ['test-results/skills/profiling-project-v3-attempt-1.json', 'sha256:ae8042e9ef4a26913d5de2ab4f57a2f2680065fc6c1886f2989074666b457f88'],
    ['test-results/skills/profiling-project-v3-attempt-2.json', 'sha256:2a0ff16b391d3355591862e5b144d7af96d06c9887c6bc5194d4ae6d403093d4'],
    ['test-results/skills/profiling-project-v4.json', 'sha256:7d056d7cf25ac4a01cd33d4f6592607b0669c7726f9c54806dcac9859b55eb82'],
    ['test-results/skills/raw/profiling-project-v4-green.md', 'sha256:294fc9bfb63d71e1458e7dac51da5df884b68e354f818df2d7136bfc40771994'],
    ['test-results/skills/profiling-project-v6.json', 'sha256:666d8a217600455aaa1215c378983397596a253d2d4c2afb0cf2550c2fab98f7'],
    ['test-results/skills/raw/profiling-project-v6-green.md', 'sha256:2c3be8a101a25ff695f6f67acaf08341ee557abaa86e856ad70070f0dd41e5b8'],
    ['test-results/skills/requests/profiling-project-v6-request.json', 'sha256:6dbf253c7e69d68c429c62cf24c5419282f5f8ec3a08a6656dbe2782454f598c'],
    ['test-results/skills/snapshots/profiling-project-v6-SKILL.md', 'sha256:ae0e42c436cde798b6f9b85de0f5c7ee49e4a73cb028b4cf342bd1ff7cb81e16'],
    ['test-results/skills/profiling-project-v7.json', 'sha256:46ff07a306cd5439a5c5e5ce754cf89df97028e49f64333f5c3ca820ee490cd0'],
    ['test-results/skills/raw/profiling-project-v7-green.md', 'sha256:0e6722314242c6a826ee6d31d6177be74a2879f2ebb541c10c479bd8a334be7b'],
    ['test-results/skills/requests/profiling-project-v7-request.json', 'sha256:7677ead9619f1370a01e6a91dfc929f514ae2e9a43a3407281c13267bce5ec37'],
    ['test-results/skills/snapshots/profiling-project-v7-SKILL.md', 'sha256:a80e83727bed7f0549e7fd3d4fd53d31c218b267ac1de89f8071abe0e1334992'],
    ['test-results/skills/profiling-project-v8.json', 'sha256:4184d1826821d911439987f578b0fa9fa4fe0b7a65389fb94076930ea09ecb04'],
    ['test-results/skills/raw/profiling-project-v8-green.md', 'sha256:79f22f04d675cc40b20617fa8291e5e37fb92b8e1850b894e9b0306b9d4b99cc'],
    ['test-results/skills/requests/profiling-project-v8-request.json', 'sha256:18ae3d9df545f55e522d08839ddd905da1c81d9fd10e89c1b74fabf39fb25214'],
    ['test-results/skills/snapshots/profiling-project-v8-SKILL.md', 'sha256:1e3d3d5fb5ee82e2a7001d11f1c719c9e1d7f12d50ec43a312d8f4c5546381ec'],
  ]);
  for (const item of evidence.historical) {
    const bytes = await readFile(path.join(packageRoot, item.path));
    assert.equal(item.sha256, sha256(bytes), item.path);
    if (expected.has(item.path)) {
      assert.equal(item.sha256, expected.get(item.path), item.path);
    }
  }
  const v4 = evidence.historical.find(
    (item) => item.path === 'test-results/skills/profiling-project-v4.json',
  );
  const v5 = evidence.historical.find(
    (item) => item.path === 'test-results/skills/profiling-project-v5.json',
  );
  const v6 = evidence.historical.find(
    (item) => item.path === 'test-results/skills/profiling-project-v6.json',
  );
  const v7 = evidence.historical.find(
    (item) => item.path === 'test-results/skills/profiling-project-v7.json',
  );
  const v8 = evidence.historical.find(
    (item) => item.path === 'test-results/skills/profiling-project-v8.json',
  );
  assert.equal(v4.outcome, 'superseded_closed_contract');
  assert.equal(v5.outcome, 'failed_schema_lifecycle');
  assert.equal(v5.qualifying, false);
  assert.equal(v6.outcome, 'historical_qualified_schema_superseded');
  assert.equal(v6.qualifying, true);
  assert.equal(v7.outcome, 'failed_frontmatter_register');
  assert.equal(v7.qualifying, false);
  assert.equal(v8.outcome, 'historical_qualified_schema_superseded');
  assert.equal(v8.qualifying, true);
});
