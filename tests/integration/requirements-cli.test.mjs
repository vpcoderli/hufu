import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  mkdir,
  mkdtemp,
  readFile,
  rename,
  rm,
  symlink,
  unlink,
  writeFile,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { approveRegisteredArtifact } from '../../lib/approval-transaction.mjs';
import { registerArtifact } from '../../lib/manifest.mjs';
import { requirementsDocument } from '../helpers/requirements-v38.mjs';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const cli = path.join(packageRoot, 'scripts/artifact-graph.mjs');

function run(args) {
  return spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' });
}

function document(requirementId = 'REQ-ORD-001') {
  return requirementsDocument({ requirementId });
}

function artifact(
  requirementId = 'REQ-ORD-001',
  machine = document(requirementId),
  overrides = {},
) {
  const attributes = {
    schema_version: '1.0',
    artifact_id: requirementId,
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
  return [
    '---',
    ...Object.entries(attributes).map(
      ([key, value]) => `${key}: ${JSON.stringify(value)}`,
    ),
    '---',
    `# ${requirementId}`,
    '',
    '## Machine Requirements',
    '',
    '```json',
    JSON.stringify(machine, null, 2),
    '```',
    '',
  ].join('\n');
}

async function project(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ai-sdlc-requirements-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  assert.equal(run(['init', root, 'orders']).status, 0);
  return root;
}

async function writeArtifact(root, requirementId, source) {
  const directory = path.join(root, '.ai-sdlc', 'artifacts');
  await mkdir(directory, { recursive: true });
  const file = path.join(directory, `${requirementId}.md`);
  await writeFile(file, source);
  return file;
}

async function manifestText(root) {
  return readFile(path.join(root, '.ai-sdlc', 'manifest.json'), 'utf8');
}

async function manifest(root) {
  return JSON.parse(await manifestText(root));
}

async function installProjectProfile(root) {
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
    'project_id: orders',
  );
  const file = path.join(
    root,
    '.ai-sdlc',
    'artifacts',
    'PROF-SYS-001.md',
  );
  await writeFile(file, profile);
  const registered = run(['register', root, file]);
  assert.equal(registered.status, 0, registered.stderr);
  return file;
}

test('register validates the closed Machine Requirements before mutation', async (t) => {
  const root = await project(t);
  await installProjectProfile(root);
  const invalid = document();
  invalid.requirements[0].acceptance = [];
  const file = await writeArtifact(root, 'REQ-ORD-001', artifact(
    'REQ-ORD-001',
    invalid,
  ));
  const before = await manifestText(root);
  const result = run(['register', root, file]);
  assert.equal(result.status, 1);
  assert.equal(result.stderr, 'ERROR: register failed\n');
  assert.equal(await manifestText(root), before);
});

test('requirements frontmatter and current profile dependency are enforced atomically', async (t) => {
  const cases = [
    ['extra key', { extra: true }],
    ['wrong type', { artifact_type: 'architecture' }],
    ['wrong status', { status: 'draft' }],
    ['empty dependency', { depends_on: [] }],
    ['multiple dependencies', {
      depends_on: ['PROF-SYS-001', 'PROF-SYS-002'],
    }],
    ['nonempty verified_by', { verified_by: ['TEST-ORD-001'] }],
    ['unregistered dependency', { depends_on: ['PROF-SYS-999'] }],
  ];
  for (const [name, overrides] of cases) {
    await t.test(name, async (nested) => {
      const root = await project(nested);
      await installProjectProfile(root);
      const file = await writeArtifact(
        root,
        'REQ-ORD-001',
        artifact('REQ-ORD-001', document(), overrides),
      );
      const before = await manifestText(root);
      assert.equal(run(['register', root, file]).status, 1);
      assert.equal(await manifestText(root), before);
    });
  }

  await t.test('stale profile', async (nested) => {
    const root = await project(nested);
    await installProjectProfile(root);
    const value = await manifest(root);
    value.artifacts['PROF-SYS-001'].status = 'stale';
    await writeFile(
      path.join(root, '.ai-sdlc', 'manifest.json'),
      `${JSON.stringify(value, null, 2)}\n`,
    );
    const file = await writeArtifact(
      root,
      'REQ-ORD-001',
      artifact(),
    );
    const before = await manifestText(root);
    assert.equal(run(['register', root, file]).status, 1);
    assert.equal(await manifestText(root), before);
  });

  await t.test('registered dependency has wrong artifact type', async (nested) => {
    const root = await project(nested);
    await installProjectProfile(root);
    const value = await manifest(root);
    value.artifacts['PROF-SYS-001'].artifact_type = 'architecture';
    await writeFile(
      path.join(root, '.ai-sdlc', 'manifest.json'),
      `${JSON.stringify(value, null, 2)}\n`,
    );
    const file = await writeArtifact(
      root,
      'REQ-ORD-001',
      artifact(),
    );
    const before = await manifestText(root);
    assert.equal(run(['register', root, file]).status, 1);
    assert.equal(await manifestText(root), before);
  });

  await t.test('profile integrity mismatch', async (nested) => {
    const root = await project(nested);
    const profile = await installProjectProfile(root);
    await writeFile(profile, `${await readFile(profile, 'utf8')}\nchanged\n`);
    const file = await writeArtifact(
      root,
      'REQ-ORD-001',
      artifact(),
    );
    const before = await manifestText(root);
    assert.equal(run(['register', root, file]).status, 1);
    assert.equal(await manifestText(root), before);
  });
});

test('three requirement artifacts are routed, approved, and counted independently', async (t) => {
  const root = await project(t);
  await installProjectProfile(root);
  const ids = ['REQ-ORD-001', 'REQ-ORD-002', 'REQ-ORD-003'];
  for (const id of ids) {
    const file = await writeArtifact(root, id, artifact(id));
    assert.equal(run(['register', root, file]).status, 0);
  }
  assert.equal(
    Object.values((await manifest(root)).artifacts)
      .filter((node) => node.artifact_type === 'requirements').length,
    3,
  );
  const firstRoute = JSON.parse(run(['route', root]).stdout);
  assert.equal(firstRoute.action, 'request-approval');
  assert.deepEqual(firstRoute.selected_artifact_ids, ids);
  assert.deepEqual(JSON.parse(run(['coverage', root]).stdout), {
    requirements: 3,
    with_tests: 0,
    with_tasks: 0,
    verified: 0,
    implemented: 0,
  });

  for (let index = 0; index < ids.length; index += 1) {
    const id = ids[index];
    const approved = run([
      'approve',
      root,
      id,
      'product-owner',
      `approve ${id}`,
    ]);
    assert.equal(approved.status, 0, approved.stderr);
    const routed = JSON.parse(run(['route', root]).stdout);
    if (index < ids.length - 1) {
      assert.equal(routed.action, 'request-approval');
      assert.deepEqual(routed.selected_artifact_ids, ids.slice(index + 1));
    } else {
      assert.equal(routed.action, 'invoke-skill');
      assert.equal(routed.next_skill, 'designing-ai-architecture');
    }
  }
});

test('approve requires a nonempty explicit reason without Manifest mutation', async (t) => {
  const root = await project(t);
  await installProjectProfile(root);
  const file = await writeArtifact(root, 'REQ-ORD-001', artifact());
  assert.equal(run(['register', root, file]).status, 0);
  const before = await manifestText(root);

  const missing = run([
    'approve',
    root,
    'REQ-ORD-001',
    'product-owner',
  ]);
  assert.equal(missing.status, 2);
  assert.match(missing.stderr, /Usage:/);
  assert.equal(await manifestText(root), before);

  const blank = run([
    'approve',
    root,
    'REQ-ORD-001',
    'product-owner',
    '   ',
  ]);
  assert.equal(blank.status, 1);
  assert.equal(await manifestText(root), before);
});

test('approve rejects unresolved requirements blockers without Manifest mutation', async (t) => {
  const root = await project(t);
  await installProjectProfile(root);
  const blocked = requirementsDocument({
    blocking: true,
    includeUncertainty: true,
  });
  const file = await writeArtifact(
    root,
    'REQ-ORD-001',
    artifact('REQ-ORD-001', blocked),
  );
  assert.equal(run(['register', root, file]).status, 0);
  const before = await manifestText(root);
  const approval = run([
    'approve',
    root,
    'REQ-ORD-001',
    'product-owner',
    'accept cancellation scope',
  ]);
  assert.equal(approval.status, 1);
  assert.equal(approval.stdout, '');
  assert.match(approval.stderr, /unresolved nodes/i);
  assert.equal(await manifestText(root), before);
});

test('approval cannot commit bytes mutated after its checked snapshot', async (t) => {
  const root = await project(t);
  await installProjectProfile(root);
  const file = await writeArtifact(root, 'REQ-ORD-001', artifact());
  assert.equal(run(['register', root, file]).status, 0);
  const before = await manifestText(root);

  await assert.rejects(
    approveRegisteredArtifact(
      root,
      'REQ-ORD-001',
      'product-owner',
      'approve checked bytes',
      {
        afterRead: async () => {
          await writeFile(file, `${await readFile(file, 'utf8')}\nmutated\n`);
        },
      },
    ),
    /changed|integrity|hash/i,
  );
  assert.equal(await manifestText(root), before);
});

test('approval rejects a Requirement whose registered Profile is no longer current', async (t) => {
  const root = await project(t);
  const profile = await installProjectProfile(root);
  const file = await writeArtifact(root, 'REQ-ORD-001', artifact());
  assert.equal(run(['register', root, file]).status, 0);
  const before = await manifestText(root);
  await writeFile(profile, `${await readFile(profile, 'utf8')}\nmutated\n`);

  await assert.rejects(
    approveRegisteredArtifact(
      root,
      'REQ-ORD-001',
      'product-owner',
      'approve only with current profile',
    ),
    /profile|dependency|integrity|hash|changed/i,
  );
  assert.equal(await manifestText(root), before);
  assert.deepEqual((await manifest(root)).approvals, []);
});

test('approval cannot commit when its Profile changes after validation', async (t) => {
  const root = await project(t);
  const profile = await installProjectProfile(root);
  const file = await writeArtifact(root, 'REQ-ORD-001', artifact());
  assert.equal(run(['register', root, file]).status, 0);
  const before = await manifestText(root);

  await assert.rejects(
    approveRegisteredArtifact(
      root,
      'REQ-ORD-001',
      'product-owner',
      'approve stable requirement and profile bytes',
      {
        afterRead: async () => {
          await writeFile(
            profile,
            `${await readFile(profile, 'utf8')}\nmutated after validation\n`,
          );
        },
      },
    ),
    /profile|dependency|integrity|hash|changed/i,
  );
  assert.equal(await manifestText(root), before);
  assert.deepEqual((await manifest(root)).approvals, []);
});

test('Requirement registration cannot commit changed input or Profile snapshots', async (t) => {
  const cases = [
    ['Requirement bytes', async ({ requirement }) => {
      await writeFile(
        requirement,
        `${await readFile(requirement, 'utf8')}\nmutated after validation\n`,
      );
    }],
    ['Profile bytes', async ({ profile }) => {
      await writeFile(
        profile,
        `${await readFile(profile, 'utf8')}\nmutated after validation\n`,
      );
    }],
    ['Requirement inode', async ({ requirement }) => {
      const replacement = `${requirement}.replacement`;
      await writeFile(replacement, await readFile(requirement));
      await rename(replacement, requirement);
    }],
    ['Profile symlink', async ({ profile }) => {
      const target = `${profile}.target`;
      await writeFile(target, await readFile(profile));
      await unlink(profile);
      await symlink(target, profile);
    }],
  ];

  for (const [name, mutate] of cases) {
    await t.test(name, async (nested) => {
      const root = await project(nested);
      const profile = await installProjectProfile(root);
      const requirement = await writeArtifact(
        root,
        'REQ-ORD-001',
        artifact(),
      );
      const before = await manifestText(root);
      await assert.rejects(
        registerArtifact(root, requirement, {
          afterRead: async () => mutate({ profile, requirement }),
        }),
        /profile|dependency|integrity|hash|identity|changed|symbolic link/i,
      );
      assert.equal(await manifestText(root), before);
      assert.equal(
        Object.hasOwn((await manifest(root)).artifacts, 'REQ-ORD-001'),
        false,
      );
    });
  }
});
