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
import { fileURLToPath } from 'node:url';

import { parseProjectProfile } from '../../lib/project-profile.mjs';
import {
  machineFixture,
  registeredFixture,
} from '../helpers/artifact-catalog-fixtures.mjs';
import { requirementsDocument } from '../helpers/requirements-v38.mjs';

const cli = fileURLToPath(
  new URL('../../scripts/artifact-graph.mjs', import.meta.url),
);
const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const validFixture = fileURLToPath(
  new URL('../fixtures/valid-project', import.meta.url),
);

function run(args, { cwd } = {}) {
  return spawnSync(process.execPath, [cli, ...args], {
    cwd,
    encoding: 'utf8',
  });
}

async function project(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ai-sdlc-cli-'));
  t.after(() => rm(root, { force: true, recursive: true }));
  return root;
}

function requirementsBody(artifactId) {
  return [
    '# Requirement',
    '',
    '## Machine Requirements',
    '',
    '```json',
    JSON.stringify(requirementsDocument({ requirementId: artifactId }), null, 2),
    '```',
    '',
  ].join('\n');
}

function artifactSource(artifactId, overrides = {}, body) {
  const attributes = {
    schema_version: '1.0',
    artifact_id: artifactId,
    artifact_type: 'requirements',
    project_id: 'orders',
    status: 'approval-required',
    depends_on: ['PROF-SYS-001'],
    satisfies: [],
    verified_by: [],
    implemented_by: [],
    supersedes: [],
    ...overrides,
  };
  const frontmatter = Object.entries(attributes)
    .map(([key, value]) => `${key}: ${JSON.stringify(value)}`)
    .join('\n');
  const content = body ?? (
    attributes.artifact_type === 'requirements'
      ? requirementsBody(artifactId)
      : '# Requirement\n'
  );
  return `---\n${frontmatter}\n---\n${content}`;
}

async function writeArtifact(root, artifactId, overrides = {}) {
  if ((overrides.artifact_type ?? 'requirements') === 'requirements') {
    let value;
    try {
      value = await readManifest(root);
    } catch {
      value = undefined;
    }
    if (
      value !== undefined
      && !Object.hasOwn(value.artifacts, 'PROF-SYS-001')
    ) {
      const raw = await readFile(path.join(
        packageRoot,
        'test-results/skills/raw/profiling-project-v9-green.md',
      ), 'utf8');
      const match = raw.match(
        /(?:^|\n)BEGIN_ARTIFACT\n([\s\S]*?)\nEND_ARTIFACT(?:\n|$)/,
      );
      assert.notEqual(match, null);
      const profile = match[1].replace(
        'project_id: profile-existing-repo-fixture',
        `project_id: ${value.project_id}`,
      );
      const profileFile = path.join(
        root,
        '.ai-sdlc',
        'artifacts',
        'PROF-SYS-001.md',
      );
      await mkdir(path.dirname(profileFile), { recursive: true });
      await writeFile(profileFile, profile);
      const registered = run(['register', root, profileFile]);
      assert.equal(registered.status, 0, registered.stderr);
    }
  }
  const directory = path.join(root, '.ai-sdlc', 'artifacts');
  await mkdir(directory, { recursive: true });
  const file = path.join(directory, `${artifactId}.md`);
  await writeFile(file, artifactSource(artifactId, overrides));
  return file;
}

async function readManifest(root) {
  return JSON.parse(
    await readFile(path.join(root, '.ai-sdlc', 'manifest.json'), 'utf8'),
  );
}

async function writeManifest(root, manifest) {
  await writeFile(
    path.join(root, '.ai-sdlc', 'manifest.json'),
    `${JSON.stringify(manifest, null, 2)}\n`,
  );
}

function assertNoStackTrace(stderr) {
  assert.doesNotMatch(stderr, /\n\s+at\s/);
}

test('initializes, registers, approves, validates, reports coverage, lists ready tasks, and invalidates', async (t) => {
  const root = await project(t);

  const initialized = run(['init', root, 'orders']);
  assert.equal(initialized.status, 0, initialized.stderr);
  assert.equal(JSON.parse(initialized.stdout).project_id, 'orders');

  const file = await writeArtifact(root, 'REQ-ORD-001');
  const registered = run([
    'register',
    '.',
    path.relative(root, file),
  ], { cwd: root });
  assert.equal(registered.status, 0, registered.stderr);
  assert.equal(JSON.parse(registered.stdout).artifact_id, 'REQ-ORD-001');

  const approved = run([
    'approve',
    root,
    'REQ-ORD-001',
    'user',
    'test approval',
  ]);
  assert.equal(approved.status, 0, approved.stderr);
  assert.equal(approved.stdout, 'Approved REQ-ORD-001\n');
  const manifestAfterApproval = await readManifest(root);
  const approvedNode = manifestAfterApproval.artifacts['REQ-ORD-001'];
  const approval = manifestAfterApproval.approvals.at(-1);
  assert.equal(approvedNode.status, 'approved');
  assert.equal(approval.artifact_id, 'REQ-ORD-001');
  assert.equal(approval.approved_by, 'user');
  assert.equal(approval.reason, 'test approval');
  assert.equal(approval.content_hash, approvedNode.content_hash);

  const validated = run(['validate', root]);
  assert.equal(validated.status, 0, validated.stderr);
  assert.equal(validated.stdout, 'PASS: manifest is valid\n');

  const coverage = run(['coverage', root]);
  assert.equal(coverage.status, 0, coverage.stderr);
  assert.deepEqual(JSON.parse(coverage.stdout), {
    requirements: 1,
    with_tests: 0,
    with_tasks: 0,
    verified: 0,
    implemented: 0,
  });

  const ready = run(['ready', root]);
  assert.equal(ready.status, 0, ready.stderr);
  assert.deepEqual(JSON.parse(ready.stdout), []);

  const invalidated = run([
    'invalidate',
    root,
    'REQ-ORD-001',
    'requirement',
    'changed',
  ]);
  assert.equal(invalidated.status, 0, invalidated.stderr);
  assert.deepEqual(JSON.parse(invalidated.stdout), ['REQ-ORD-001']);
  const manifestAfterInvalidation = await readManifest(root);
  assert.equal(
    manifestAfterInvalidation.artifacts['REQ-ORD-001'].status,
    'stale',
  );
  assert.deepEqual(manifestAfterInvalidation.invalidations.at(-1), {
    source: 'REQ-ORD-001',
    reason: 'requirement changed',
    affected: ['REQ-ORD-001'],
  });
});

test('public coverage derives Requirement completion from Test and Task satisfies relations', async (t) => {
  const root = await project(t);
  const initialized = run(['init', root, 'orders']);
  assert.equal(initialized.status, 0, initialized.stderr);

  const requirement = await writeArtifact(root, 'REQ-ORD-020');
  const registeredRequirement = run(['register', root, requirement]);
  assert.equal(registeredRequirement.status, 0, registeredRequirement.stderr);
  const approved = run([
    'approve',
    root,
    'REQ-ORD-020',
    'integration-test',
    'approve exact Requirement revision',
  ]);
  assert.equal(approved.status, 0, approved.stderr);

  const testSpec = await writeArtifact(root, 'TEST-ORD-020', {
    artifact_type: 'test-spec',
    status: 'verified',
    depends_on: [],
    satisfies: ['REQ-ORD-020'],
  });
  const task = await writeArtifact(root, 'TASK-ORD-020', {
    artifact_type: 'task',
    status: 'completed',
    depends_on: [],
    satisfies: ['REQ-ORD-020'],
  });
  for (const file of [testSpec, task]) {
    const registered = run(['register', root, file]);
    assert.equal(registered.status, 0, registered.stderr);
  }

  const result = run(['coverage', root]);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {
    requirements: 1,
    with_tests: 1,
    with_tasks: 1,
    verified: 1,
    implemented: 1,
  });
});

test('register rejects a root-relative artifact from another cwd and accepts a root-qualified path', async (t) => {
  const root = await project(t);
  const unrelatedCwd = await project(t);
  const initialized = run(['init', root, 'orders']);
  assert.equal(initialized.status, 0, initialized.stderr);
  const file = await writeArtifact(root, 'REQ-ORD-009');

  const rootRelative = run([
    'register',
    root,
    '.ai-sdlc/artifacts/REQ-ORD-009.md',
  ], { cwd: unrelatedCwd });
  assert.equal(rootRelative.status, 1);
  assert.equal(rootRelative.stderr, 'ERROR: register failed\n');

  const rootQualified = run(['register', root, file], {
    cwd: unrelatedCwd,
  });
  assert.equal(rootQualified.status, 0, rootQualified.stderr);
  assert.equal(
    JSON.parse(rootQualified.stdout).artifact_id,
    'REQ-ORD-009',
  );
});

test('register rejects a project-profile whose Machine Profile violates the closed contract', async (t) => {
  const root = await project(t);
  const initialized = run(['init', root, 'orders']);
  assert.equal(initialized.status, 0, initialized.stderr);
  const file = await writeArtifact(root, 'PROF-ORD-001', {
    artifact_type: 'project-profile',
    status: 'ready',
  });

  const result = run(['register', root, file]);
  assert.equal(result.status, 1);
  assert.equal(result.stderr, 'ERROR: register failed\n');
  const manifest = await readManifest(root);
  assert.equal(Object.hasOwn(manifest.artifacts, 'PROF-ORD-001'), false);
});

test('register rejects a project-profile containing an unredacted short Bearer credential', async (t) => {
  const root = await project(t);
  const initialized = run(['init', root, 'orders']);
  assert.equal(initialized.status, 0, initialized.stderr);

  const historicalRaw = await readFile(path.join(
    packageRoot,
    'test-results/skills/raw/profiling-project-v8-green.md',
  ), 'utf8');
  const profile = parseProjectProfile(historicalRaw);
  profile.baseline_checks.value.unit.value.stdout = {
    value: 'Authorization: Bearer a',
    state: 'observed',
    source: 'executed read-only check',
    redacted: false,
    redaction_reason: null,
  };
  const body = `## Machine Profile\n\n\`\`\`json\n${
    JSON.stringify(profile, null, 2)
  }\n\`\`\`\n`;
  const directory = path.join(root, '.ai-sdlc', 'artifacts');
  const file = path.join(directory, 'PROF-SYS-001.md');
  await mkdir(directory, { recursive: true });
  await writeFile(file, artifactSource('PROF-SYS-001', {
    artifact_type: 'project-profile',
    project_id: 'orders',
    status: 'ready',
  }, body));

  const result = run(['register', root, file]);
  assert.equal(result.status, 1);
  assert.equal(result.stderr, 'ERROR: register failed\n');
  const manifest = await readManifest(root);
  assert.equal(Object.hasOwn(manifest.artifacts, 'PROF-SYS-001'), false);
});

test('reports usage errors without a stack and exits 2', () => {
  const result = run([]);

  assert.equal(result.status, 2);
  assert.match(result.stderr, /^Usage:\n/);
  assertNoStackTrace(result.stderr);

  const unknown = run(['TOP_SECRET_UNKNOWN_COMMAND']);
  assert.equal(unknown.status, 2);
  assert.match(unknown.stderr, /^Usage:\n/);
  assert.doesNotMatch(unknown.stderr, /TOP_SECRET_UNKNOWN_COMMAND/);
  assertNoStackTrace(unknown.stderr);
});

test('reports validation failures without a stack and exits 1', async (t) => {
  const root = await project(t);
  const initialized = run(['init', root, 'orders']);
  assert.equal(initialized.status, 0, initialized.stderr);
  const file = await writeArtifact(root, 'ARCH-ORD-002', {
    artifact_type: 'architecture',
    depends_on: ['ARCH-ORD-999'],
  });
  const registered = run(['register', root, file]);
  assert.equal(registered.status, 0, registered.stderr);

  const result = run(['validate', root]);

  assert.equal(result.status, 1);
  assert.match(
    result.stderr,
    /ARCH-ORD-002 has missing reference ARCH-ORD-999/,
  );
  assertNoStackTrace(result.stderr);
});

test('reports schema-invalid audit records without leaking their values', async (t) => {
  const root = await project(t);
  const initialized = run(['init', root, 'orders']);
  assert.equal(initialized.status, 0, initialized.stderr);
  const manifest = await readManifest(root);
  manifest.approvals = [{
    artifact_id: 'TOP_SECRET_NOT_AN_ID',
    approved_by: 'reviewer',
      reason: 'test approval',
    content_hash: 'TOP_SECRET_NOT_A_HASH',
  }];
  manifest.invalidations = [{
    source: 'TOP_SECRET_BAD_SOURCE',
    reason: 'changed',
    affected: ['TOP_SECRET_BAD_AFFECTED'],
  }];
  await writeManifest(root, manifest);

  const result = run(['validate', root]);

  assert.equal(result.status, 1);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, /approvals\[0\].*artifact_id.*invalid/i);
  assert.match(result.stderr, /approvals\[0\].*content_hash.*invalid/i);
  assert.match(result.stderr, /invalidations\[0\].*source.*invalid/i);
  assert.match(result.stderr, /invalidations\[0\].*affected.*invalid/i);
  assert.doesNotMatch(result.stderr, /TOP_SECRET/);
  assertNoStackTrace(result.stderr);
});

test('rejects schema-shaped audit references to unregistered artifacts', async (t) => {
  const root = await project(t);
  const initialized = run(['init', root, 'orders']);
  assert.equal(initialized.status, 0, initialized.stderr);
  const file = await writeArtifact(root, 'REQ-ORD-105');
  const registered = run(['register', root, file]);
  assert.equal(registered.status, 0, registered.stderr);
  const manifest = await readManifest(root);
  manifest.approvals = [{
    artifact_id: 'REQ-GHOST-999',
    approved_by: 'reviewer',
      reason: 'test approval',
    content_hash: `sha256:${'b'.repeat(64)}`,
  }];
  manifest.invalidations = [{
    source: 'REQ-GHOST-998',
    reason: 'changed',
    affected: ['REQ-GHOST-997'],
  }];
  await writeManifest(root, manifest);

  const validated = run(['validate', root]);
  assert.equal(validated.status, 1);
  assert.equal(validated.stdout, '');
  assert.match(
    validated.stderr,
    /approvals\[0\] artifact_id is not registered/i,
  );
  assert.match(
    validated.stderr,
    /invalidations\[0\] source is not registered/i,
  );
  assert.match(
    validated.stderr,
    /invalidations\[0\] affected contains an artifact_id that is not registered/i,
  );
  assert.doesNotMatch(validated.stderr, /REQ-GHOST/);
  assertNoStackTrace(validated.stderr);

  const ready = run(['ready', root]);
  assert.equal(ready.status, 0, ready.stderr);
  assert.deepEqual(JSON.parse(ready.stdout), []);
});

test('approve and invalidate reject ghost audit ledgers without mutation', async (t) => {
  const cases = [
    ['approve', ['reviewer', 'test approval']],
    ['invalidate', ['changed']],
  ];
  const results = [];
  for (const [command, trailing] of cases) {
    const root = await project(t);
    const initialized = run(['init', root, 'orders']);
    assert.equal(initialized.status, 0, initialized.stderr);
    const file = await writeArtifact(root, 'REQ-ORD-106');
    const registered = run(['register', root, file]);
    assert.equal(registered.status, 0, registered.stderr);
    const manifest = await readManifest(root);
    manifest.approvals = [{
      artifact_id: 'REQ-GHOST-999',
      approved_by: 'reviewer',
      reason: 'test approval',
      content_hash: `sha256:${'b'.repeat(64)}`,
    }];
    manifest.invalidations = [{
      source: 'REQ-GHOST-998',
      reason: 'changed',
      affected: [],
    }];
    await writeManifest(root, manifest);
    const before = await readFile(
      path.join(root, '.ai-sdlc', 'manifest.json'),
    );
    const result = run([command, root, 'REQ-ORD-106', ...trailing]);
    const after = await readFile(
      path.join(root, '.ai-sdlc', 'manifest.json'),
    );
    results.push([command, result, before, after]);
  }

  for (const [command, result, before, after] of results) {
    assert.equal(result.status, 1, command);
    assert.equal(result.stdout, '', command);
    if (command === 'approve') {
      assert.match(result.stderr, /approval.*not registered/i, command);
    } else {
      assert.equal(result.stderr, `ERROR: ${command} failed\n`, command);
    }
    assert.deepEqual(after, before, command);
    assertNoStackTrace(result.stderr);
  }
});

test('register rejects malformed or ghost ledgers without changing manifest bytes', async (t) => {
  const ledgers = [
    [{
      artifact_id: 'not-an-id',
      approved_by: 'reviewer',
      reason: 'test approval',
      content_hash: 'not-a-hash',
    }],
    [{
      artifact_id: 'REQ-GHOST-999',
      approved_by: 'reviewer',
      reason: 'test approval',
      content_hash: `sha256:${'b'.repeat(64)}`,
    }],
  ];
  const results = [];
  for (const approvals of ledgers) {
    const root = await project(t);
    const initialized = run(['init', root, 'orders']);
    assert.equal(initialized.status, 0, initialized.stderr);
    const file = await writeArtifact(root, 'REQ-ORD-107');
    const manifest = await readManifest(root);
    manifest.approvals = approvals;
    await writeManifest(root, manifest);
    const manifestFile = path.join(root, '.ai-sdlc', 'manifest.json');
    const before = await readFile(manifestFile);
    const result = run(['register', root, file]);
    const after = await readFile(manifestFile);
    results.push([result, before, after]);
  }

  for (const [result, before, after] of results) {
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.equal(result.stderr, 'ERROR: register failed\n');
    assert.deepEqual(after, before);
    assertNoStackTrace(result.stderr);
  }
});

test('validate and approve reject a registered artifact whose bytes changed', async (t) => {
  const root = await project(t);
  const initialized = run(['init', root, 'orders']);
  assert.equal(initialized.status, 0, initialized.stderr);
  const file = await writeArtifact(root, 'REQ-ORD-101');
  const registered = run(['register', root, file]);
  assert.equal(registered.status, 0, registered.stderr);

  await writeFile(file, `${artifactSource('REQ-ORD-101')}\nchanged\n`);

  const validated = run(['validate', root]);
  assert.equal(validated.status, 1);
  assert.equal(validated.stdout, '');
  assert.match(
    validated.stderr,
    /REQ-ORD-101.*content_hash mismatch/i,
  );
  assert.doesNotMatch(validated.stderr, new RegExp(
    root.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
  ));
  assertNoStackTrace(validated.stderr);

  const approved = run([
    'approve',
    root,
    'REQ-ORD-101',
    'reviewer',
    'test approval',
  ]);
  assert.equal(approved.status, 1);
  assert.equal(approved.stdout, '');
  assert.match(
    approved.stderr,
    /REQ-ORD-101.*content_hash mismatch/i,
  );
  assertNoStackTrace(approved.stderr);

  const manifest = await readManifest(root);
  assert.equal(manifest.artifacts['REQ-ORD-101'].status, 'approval-required');
  assert.deepEqual(manifest.approvals, []);
});

test('validate and approve reject a missing registered artifact', async (t) => {
  const root = await project(t);
  const initialized = run(['init', root, 'orders']);
  assert.equal(initialized.status, 0, initialized.stderr);
  const file = await writeArtifact(root, 'REQ-ORD-102');
  const registered = run(['register', root, file]);
  assert.equal(registered.status, 0, registered.stderr);

  await rm(file);

  for (const [command, result] of [
    ['validate', run(['validate', root])],
    ['approve', run([
      'approve',
      root,
      'REQ-ORD-102',
      'reviewer',
      'test approval',
    ])],
  ]) {
    assert.equal(result.status, 1, command);
    assert.equal(result.stdout, '', command);
    assert.match(result.stderr, /REQ-ORD-102.*missing/i, command);
    assert.doesNotMatch(result.stderr, new RegExp(
      root.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
    ));
    assertNoStackTrace(result.stderr);
  }

  const manifest = await readManifest(root);
  assert.equal(manifest.artifacts['REQ-ORD-102'].status, 'approval-required');
  assert.deepEqual(manifest.approvals, []);
});

test('validates the checked-in fixture and its registered artifact bytes', () => {
  const result = run(['validate', validFixture]);

  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, 'PASS: manifest is valid\n');
  assert.equal(result.stderr, '');
});

test('validate and approve reject immutable frontmatter metadata drift', async (t) => {
  const root = await project(t);
  const initialized = run(['init', root, 'orders']);
  assert.equal(initialized.status, 0, initialized.stderr);
  const file = await writeArtifact(root, 'REQ-ORD-103');
  const registered = run(['register', root, file]);
  assert.equal(registered.status, 0, registered.stderr);
  const base = await readManifest(root);

  const cases = [
    [
      'project_id',
      (manifest) => {
        manifest.project_id = 'changed-project';
      },
    ],
    [
      'artifact_type',
      (manifest) => {
        manifest.artifacts['REQ-ORD-103'].artifact_type = 'architecture';
      },
    ],
    [
      'satisfies',
      (manifest) => {
        manifest.artifacts['REQ-ORD-103'].satisfies = ['REQ-ORD-103'];
      },
    ],
  ];
  for (const [field, mutate] of cases) {
    const candidate = structuredClone(base);
    mutate(candidate);
    await writeManifest(root, candidate);

    const validated = run(['validate', root]);
    assert.equal(validated.status, 1, field);
    assert.equal(validated.stdout, '', field);
    assert.match(
      validated.stderr,
      new RegExp(`REQ-ORD-103.*frontmatter ${field}.*Manifest`, 'i'),
      field,
    );
    assertNoStackTrace(validated.stderr);
  }

  const projectMismatch = structuredClone(base);
  projectMismatch.project_id = 'changed-project';
  await writeManifest(root, projectMismatch);
  const approved = run([
    'approve',
    root,
    'REQ-ORD-103',
    'reviewer',
    'test approval',
  ]);
  assert.equal(approved.status, 1);
  assert.equal(approved.stdout, '');
  assert.match(
    approved.stderr,
    /REQ-ORD-103.*frontmatter project_id.*Manifest/i,
  );
  assertNoStackTrace(approved.stderr);

  const afterApproval = await readManifest(root);
  assert.equal(
    afterApproval.artifacts['REQ-ORD-103'].status,
    'approval-required',
  );
  assert.deepEqual(afterApproval.approvals, []);
});

test('validate and approve reject invalid or missing source status without mutation', async (t) => {
  for (const replacement of [
    'status: "invented"\n',
    '',
  ]) {
    const root = await project(t);
    const initialized = run(['init', root, 'orders']);
    assert.equal(initialized.status, 0, initialized.stderr);
    const file = await writeArtifact(root, 'REQ-ORD-104');
    const registered = run(['register', root, file]);
    assert.equal(registered.status, 0, registered.stderr);

    const source = artifactSource('REQ-ORD-104').replace(
      'status: "approval-required"\n',
      replacement,
    );
    await writeFile(file, source);
    const manifest = await readManifest(root);
    manifest.artifacts['REQ-ORD-104'].content_hash =
      `sha256:${createHash('sha256').update(source).digest('hex')}`;
    await writeManifest(root, manifest);

    for (const [command, result] of [
      ['validate', run(['validate', root])],
      ['approve', run([
        'approve',
        root,
        'REQ-ORD-104',
        'reviewer',
        'test approval',
      ])],
    ]) {
      assert.equal(result.status, 1, command);
      assert.equal(result.stdout, '', command);
      assert.match(
        result.stderr,
        /REQ-ORD-104.*frontmatter status is invalid/i,
        command,
      );
      assertNoStackTrace(result.stderr);
    }

    const afterApproval = await readManifest(root);
    assert.equal(
      afterApproval.artifacts['REQ-ORD-104'].status,
      'approval-required',
    );
    assert.deepEqual(afterApproval.approvals, []);
  }
});

test('redacts missing-root details from runtime errors', async (t) => {
  const parent = await project(t);
  const missingRoot = path.join(parent, 'TOP_SECRET_ROOT_DO_NOT_LEAK');

  const result = run(['coverage', missingRoot]);

  assert.equal(result.status, 1);
  assert.equal(result.stdout, '');
  assert.equal(result.stderr, 'ERROR: coverage failed\n');
  assert.doesNotMatch(result.stderr, /TOP_SECRET_ROOT_DO_NOT_LEAK/);
  assertNoStackTrace(result.stderr);
});

test('redacts malformed frontmatter values and artifact paths', async (t) => {
  const root = await project(t);
  const initialized = run(['init', root, 'orders']);
  assert.equal(initialized.status, 0, initialized.stderr);
  const file = path.join(
    root,
    '.ai-sdlc',
    'artifacts',
    'TOP_SECRET_FILE_PATH_DO_NOT_LEAK.md',
  );
  await writeFile(file, [
    '---',
    'TOP_SECRET_DO_NOT_LEAK',
    '---',
    '# Requirement',
    '',
  ].join('\n'));

  const result = run(['register', root, file]);

  assert.equal(result.status, 1);
  assert.equal(result.stdout, '');
  assert.equal(result.stderr, 'ERROR: register failed\n');
  assert.doesNotMatch(
    result.stderr,
    /TOP_SECRET_DO_NOT_LEAK|TOP_SECRET_FILE_PATH_DO_NOT_LEAK/,
  );
  assertNoStackTrace(result.stderr);
});

test('rejects external artifact paths without disclosing either path', async (t) => {
  const root = await project(t);
  const outside = await project(t);
  const initialized = run(['init', root, 'orders']);
  assert.equal(initialized.status, 0, initialized.stderr);
  const externalFile = await writeArtifact(outside, 'REQ-OUT-001');

  const result = run([
    'register',
    '.',
    externalFile,
  ], { cwd: root });

  assert.equal(result.status, 1);
  assert.equal(result.stdout, '');
  assert.equal(result.stderr, 'ERROR: register failed\n');
  assert.doesNotMatch(result.stderr, new RegExp(
    [root, outside, externalFile]
      .map((value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .join('|'),
  ));
  assertNoStackTrace(result.stderr);
});

/*
 * Light-track post-gate fixtures. The Plan projects its Task RED from the
 * approved Increment Design's red_bindings (no Test Spec exists on this
 * track), so the bound shell command and the rendered
 * `executable + arguments` must agree byte for byte.
 */
const incrementPlanIds = Object.freeze({
  profile: 'PROF-SYS-001',
  intent: 'INT-INC-001',
  design: 'DSN-INC-001',
  plan: 'PLAN-INC-001',
  task: 'TASK-INC-001',
  localTask: 'TSK-000001',
  acceptance: 'ACC-000001',
});

/*
 * A light-track Task's commands are pinned to the repository root: the
 * Increment Design's red binding records one exact shell command with no
 * working-directory field, so `executable + arguments` must render that
 * command and resolve against the root.
 */
const incrementRedCommand = Object.freeze({
  executable: process.execPath,
  arguments: ['tests/fixture.test.mjs'],
  working_directory: '.',
  executable_source_id: 'SRC-000001',
});

function incrementDesignFixtureMachine() {
  const machine = machineFixture('increment-design');
  machine.red_bindings[0].command = [
    incrementRedCommand.executable,
    ...incrementRedCommand.arguments,
  ].join(' ');
  return machine;
}

async function writeIncrementProductFiles(root) {
  await mkdir(path.join(root, 'lib'), { recursive: true });
  await writeFile(
    path.join(root, 'lib', 'fixture.mjs'),
    'export const runFixture = () => "missing";\n',
  );
  await mkdir(path.join(root, 'tests'), { recursive: true });
  await writeFile(
    path.join(root, 'tests', 'fixture.test.mjs'),
    'process.exit(1);\n',
  );
}

function incrementPlanMachine(manifest, designMachine) {
  const contentHash = (artifactId) => manifest.artifacts[artifactId].content_hash;
  const qualified = (artifactId, recordId) => ({
    artifact_id: artifactId,
    record_id: recordId,
  });
  const binding = designMachine.red_bindings[0];
  const upstreams = [
    {
      artifact_id: incrementPlanIds.profile,
      artifact_type: 'project-profile',
      status: 'ready',
      content_hash: contentHash(incrementPlanIds.profile),
    },
    {
      artifact_id: incrementPlanIds.intent,
      artifact_type: 'increment-intent',
      status: 'approved',
      content_hash: contentHash(incrementPlanIds.intent),
    },
    {
      artifact_id: incrementPlanIds.design,
      artifact_type: 'increment-design',
      status: 'approved',
      content_hash: contentHash(incrementPlanIds.design),
    },
  ];
  const acceptanceRef = qualified(
    incrementPlanIds.intent,
    incrementPlanIds.acceptance,
  );
  const bindingRef = qualified(
    incrementPlanIds.design,
    incrementPlanIds.acceptance,
  );
  const evidenceSources = [
    {
      source_id: 'SRC-000001',
      kind: 'artifact',
      artifact_id: incrementPlanIds.profile,
      locator: { kind: 'executable', value: incrementRedCommand.executable },
      content_hash: contentHash(incrementPlanIds.profile),
    },
    {
      source_id: 'SRC-000002',
      kind: 'artifact',
      artifact_id: incrementPlanIds.design,
      locator: { kind: 'field', value: '/red_bindings/0/command' },
      content_hash: contentHash(incrementPlanIds.design),
    },
    {
      source_id: 'SRC-000003',
      kind: 'artifact',
      artifact_id: incrementPlanIds.intent,
      locator: { kind: 'record', value: incrementPlanIds.acceptance },
      content_hash: contentHash(incrementPlanIds.intent),
    },
  ];
  return {
    schema_version: '1.0',
    artifact_type: 'execution-plan',
    execution_plan_id: incrementPlanIds.plan,
    upstream_artifacts: upstreams,
    id_ledger: {
      high_water_marks: {
        PLAN: 1, SRC: 3, TSK: 1, UNK: 0,
      },
      retired_ids: [],
    },
    evidence_sources: evidenceSources,
    tasks: [{
      artifact_id: incrementPlanIds.task,
      task_id: incrementPlanIds.localTask,
      title: 'Implement runFixture from the approved increment binding',
      dependency_ids: [],
      upstream_bindings: upstreams.map(
        ({ artifact_id: artifactId, content_hash: hash }) => ({
          artifact_id: artifactId,
          content_hash: hash,
        }),
      ),
      preconditions: ['Every bound Projection v1 receipt remains current.'],
      authorized_writes: [{
        path: 'lib/fixture.mjs',
        symbols: ['runFixture'],
        operation: 'modify',
        file_ref: bindingRef,
        symbol_refs: [bindingRef],
      }],
      red: {
        command: structuredClone(incrementRedCommand),
        assertion_ref: bindingRef,
        assertion_id:
          `${incrementPlanIds.design}#${incrementPlanIds.acceptance}::red`,
        expected_failing_observation: {
          expected_exit_code: binding.expected_exit_code,
          ...structuredClone(binding.red_observation),
        },
      },
      green: { minimal_action: 'Implement only the bound runFixture behavior.' },
      verifications: [{
        command: structuredClone(incrementRedCommand),
        expected_observation: 'Exit 0 with the bound acceptance observed.',
      }],
      resource_claims: [{ resource: 'path:lib/fixture.mjs', lock: 'exclusive' }],
      rollback: {
        trigger: 'Verification fails.',
        actions: ['Restore the prior registered file bytes.'],
        command: structuredClone(incrementRedCommand),
        expected_observation: 'The baseline RED observation is restored.',
      },
      completion_evidence: [{
        claim: 'The bound acceptance is observed.',
        command: structuredClone(incrementRedCommand),
        expected_observation: 'Captured exit 0 and the assertion identity.',
      }],
      source_refs: evidenceSources.map(({ source_id: sourceId }) => sourceId),
      requirement_refs: [acceptanceRef],
      design_refs: [bindingRef],
      test_refs: [bindingRef],
    }],
    coverage: {
      requirements: [{
        upstream_ref: acceptanceRef,
        task_ids: [incrementPlanIds.localTask],
      }],
      designs: [{
        upstream_ref: bindingRef,
        task_ids: [incrementPlanIds.localTask],
      }],
      tests: [{
        upstream_ref: bindingRef,
        task_ids: [incrementPlanIds.localTask],
      }],
    },
    blocking_unknowns: [],
  };
}

test('drives an existing-mode Profile through both increment approval gates via the real CLI', async (t) => {
  const root = await project(t);
  const artifactsDir = path.join(root, '.ai-sdlc', 'artifacts');
  await mkdir(artifactsDir, { recursive: true });

  const initialized = run(['init', root, 'orders']);
  assert.equal(initialized.status, 0, initialized.stderr);

  /*
   * Controller-mandated coverage gap: every router unit test injects
   * profileMode literally, so there was no proof a real, registered,
   * ready existing-mode Profile actually drives the router to the light
   * track through the real CLI. This is that proof.
   */
  const profileFixture = registeredFixture('project-profile', {
    profileMode: 'existing',
    projectId: 'orders',
  });
  const profileFile = path.join(artifactsDir, 'PROF-SYS-001.md');
  await writeFile(profileFile, profileFixture.text);
  const registeredProfile = run(['register', root, profileFile]);
  assert.equal(registeredProfile.status, 0, registeredProfile.stderr);

  const routeToIncrement = JSON.parse(run(['route', root]).stdout);
  assert.equal(routeToIncrement.action, 'invoke-skill');
  assert.equal(routeToIncrement.next_skill, 'writing-ai-increment');

  // Register the Increment Intent at approval-required and confirm the
  // intent gate opens with both the router's reason code and the
  // workflow_state this task derives.
  const intentFixture = registeredFixture('increment-intent', {
    projectId: 'orders',
  });
  const intentFile = path.join(artifactsDir, 'INT-INC-001.md');
  await writeFile(intentFile, intentFixture.text);
  const registeredIntent = run(['register', root, intentFile]);
  assert.equal(registeredIntent.status, 0, registeredIntent.stderr);

  const routeAtIntentGate = JSON.parse(run(['route', root]).stdout);
  assert.equal(routeAtIntentGate.action, 'request-approval');
  assert.equal(
    routeAtIntentGate.reason_code,
    'INCREMENT_INTENT_APPROVAL_REQUIRED',
  );
  assert.equal(routeAtIntentGate.workflow_state, 'INTENT_APPROVAL_REQUIRED');

  const approvedIntent = run([
    'approve', root, 'INT-INC-001', 'reviewer', 'intent approved',
  ]);
  assert.equal(approvedIntent.status, 0, approvedIntent.stderr);

  const routeAfterIntentApproval = JSON.parse(run(['route', root]).stdout);
  assert.equal(routeAfterIntentApproval.action, 'invoke-skill');
  assert.equal(routeAfterIntentApproval.next_skill, 'designing-ai-increment');

  /*
   * Register the Increment Design with no status override at all: its
   * declared status comes straight from the catalog's own policy for the
   * type ('approval-required' for an unblocked Design, mirroring
   * architecture), so this drives the gate through the legal, validated
   * pipeline rather than around it.
   */
  const designFixture = registeredFixture('increment-design', {
    machine: incrementDesignFixtureMachine(),
    projectId: 'orders',
  });
  const designFile = path.join(artifactsDir, 'DSN-INC-001.md');
  await writeFile(designFile, designFixture.text);
  const registeredDesign = run(['register', root, designFile]);
  assert.equal(registeredDesign.status, 0, registeredDesign.stderr);

  const routeAtDesignGate = JSON.parse(run(['route', root]).stdout);
  assert.equal(routeAtDesignGate.action, 'request-approval');
  assert.equal(
    routeAtDesignGate.reason_code,
    'INCREMENT_DESIGN_APPROVAL_REQUIRED',
  );
  assert.equal(routeAtDesignGate.workflow_state, 'DESIGN_APPROVAL_REQUIRED');

  const approvedDesign = run([
    'approve', root, 'DSN-INC-001', 'reviewer', 'design approved',
  ]);
  assert.equal(approvedDesign.status, 0, approvedDesign.stderr);

  const routeAfterDesignApproval = JSON.parse(run(['route', root]).stdout);
  assert.notEqual(
    routeAfterDesignApproval.reason_code,
    'INCREMENT_DESIGN_APPROVAL_REQUIRED',
  );
  assert.notEqual(
    routeAfterDesignApproval.workflow_state,
    'DESIGN_APPROVAL_REQUIRED',
  );
  /*
   * Both gates cleared: the increment phase loop's own plan phase (the full
   * chain's entry, reused) advances the light track to planning instead of
   * falling back to a re-profile. No router branch knows which track asked.
   */
  assert.equal(routeAfterDesignApproval.action, 'invoke-skill');
  assert.equal(
    routeAfterDesignApproval.next_skill,
    'planning-ai-execution',
    JSON.stringify(routeAfterDesignApproval),
  );

  // Register the light-track Plan the increment chain earns, materialize it,
  // and prove the validated pipeline accepts the whole chain end to end.
  await writeIncrementProductFiles(root);
  const planMachine = incrementPlanMachine(
    await readManifest(root),
    designFixture.machine,
  );
  const planFixture = registeredFixture('execution-plan', {
    artifactId: incrementPlanIds.plan,
    declaredStatus: 'ready',
    machine: planMachine,
    projectId: 'orders',
    relations: {
      depends_on: planMachine.upstream_artifacts.map(
        ({ artifact_id: artifactId }) => artifactId,
      ),
      satisfies: [incrementPlanIds.intent],
    },
  });
  const planFile = path.join(artifactsDir, `${incrementPlanIds.plan}.md`);
  await writeFile(planFile, planFixture.text);
  const registeredPlan = run(['register', root, planFile]);
  assert.equal(registeredPlan.status, 0, registeredPlan.stderr);

  const materialized = run(['materialize-plan', root, incrementPlanIds.plan]);
  assert.equal(materialized.status, 0, materialized.stderr);
  const materializedSummary = JSON.parse(materialized.stdout);
  assert.deepEqual(materializedSummary.task_artifact_ids, [
    incrementPlanIds.task,
  ]);
  assert.equal(materializedSummary.workflow_state, 'PLAN_READY');

  /*
   * The release-critical proof: a materialized light-track chain passes the
   * same `validate` every full-chain project passes. Before this task the
   * Task `satisfies` type rule and the design-derivation approval gate both
   * rejected it on full-chain assumptions.
   */
  const validated = run(['validate', root]);
  assert.equal(
    validated.status,
    0,
    `${validated.stdout}\n${validated.stderr}`,
  );
  assert.equal(validated.stdout, 'PASS: manifest is valid\n');

  const coverageResult = run(['coverage', root]);
  assert.equal(coverageResult.status, 0, coverageResult.stderr);
  assert.deepEqual(JSON.parse(coverageResult.stdout), {
    requirements: 1,
    with_tests: 1,
    with_tasks: 1,
    verified: 0,
    implemented: 0,
  });

  const routeAfterMaterialization = JSON.parse(run(['route', root]).stdout);
  assert.equal(routeAfterMaterialization.blocked, false);
  assert.equal(routeAfterMaterialization.next_skill, 'executing-ai-plan');
  assert.deepEqual(routeAfterMaterialization.selected_artifact_ids, [
    incrementPlanIds.task,
  ]);
});

/*
 * Both light-track gates are approval gates, so their approve path must
 * re-verify the exact content it is about to bind, exactly as the
 * Requirements and Architecture gates do. Without the pre-approval
 * projection, an Increment Intent or Design whose Machine block was tampered
 * after registration could be approved: the approval record would then bind a
 * content hash whose Machine section no one had ever validated, and the
 * failure would surface only later, at projection time.
 */
for (const [artifactType, artifactId, gateSetup] of [
  ['increment-intent', 'INT-INC-001', []],
  ['increment-design', 'DSN-INC-001', ['increment-intent', 'INT-INC-001']],
]) {
  test(`approve re-verifies a tampered ${artifactType} Machine block without mutation`, async (t) => {
    const root = await project(t);
    const artifactsDir = path.join(root, '.ai-sdlc', 'artifacts');
    await mkdir(artifactsDir, { recursive: true });
    const initialized = run(['init', root, 'orders']);
    assert.equal(initialized.status, 0, initialized.stderr);

    const install = async (type, id, options = {}) => {
      const fixture = registeredFixture(type, { projectId: 'orders', ...options });
      const file = path.join(artifactsDir, `${id}.md`);
      await writeFile(file, fixture.text);
      const registered = run(['register', root, file]);
      assert.equal(registered.status, 0, registered.stderr);
      return { file, fixture };
    };

    await install('project-profile', 'PROF-SYS-001', {
      profileMode: 'existing',
    });
    if (gateSetup.length > 0) {
      const [upstreamType, upstreamId] = gateSetup;
      await install(upstreamType, upstreamId);
      const approvedUpstream = run([
        'approve', root, upstreamId, 'reviewer', 'gate one approved',
      ]);
      assert.equal(approvedUpstream.status, 0, approvedUpstream.stderr);
    }
    const { file } = await install(artifactType, artifactId);

    // Tamper the Machine block only, then make the Manifest agree with the
    // tampered bytes so nothing but a real re-projection can catch it.
    const tampered = machineFixture(artifactType);
    tampered.rogue_key = 'unknown root key';
    const tamperedSource = registeredFixture(artifactType, {
      machine: tampered,
      projectId: 'orders',
    }).text;
    await writeFile(file, tamperedSource);
    const manifest = await readManifest(root);
    manifest.artifacts[artifactId].content_hash =
      `sha256:${createHash('sha256').update(tamperedSource).digest('hex')}`;
    await writeManifest(root, manifest);

    const approved = run([
      'approve', root, artifactId, 'reviewer', 'approve tampered bytes',
    ]);
    assert.equal(approved.status, 1, approved.stdout);
    assert.equal(approved.stdout, '');
    assertNoStackTrace(approved.stderr);

    const afterApproval = await readManifest(root);
    assert.equal(
      afterApproval.artifacts[artifactId].status,
      'approval-required',
    );
    assert.deepEqual(
      afterApproval.approvals.filter(
        (record) => record.artifact_id === artifactId,
      ),
      [],
    );
  });
}
