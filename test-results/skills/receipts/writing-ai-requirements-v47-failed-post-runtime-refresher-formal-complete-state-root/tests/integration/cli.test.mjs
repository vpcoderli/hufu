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
import { requirementsDocument } from '../helpers/requirements-v37.mjs';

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
