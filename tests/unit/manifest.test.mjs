import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import {
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  symlink,
  unlink,
  writeFile,
} from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import {
  ARTIFACT_STATUSES,
  ARTIFACT_TYPES,
  WORKFLOW_STATES,
  assertValidManifestSnapshot,
  controlDir,
  initProject,
  isArtifactId,
  isContentHash,
  loadManifest,
  manifestPath,
  newManifest,
  registerArtifact,
  saveManifest,
  validateArtifactFiles,
} from '../../lib/manifest.mjs';

const OMIT = Symbol('omit');
const ARTIFACT_RELATIONS = [
  'depends_on',
  'satisfies',
  'verified_by',
  'implemented_by',
  'supersedes',
];

test('validates a complete in-memory Manifest snapshot including its audit ledger', () => {
  const manifest = newManifest('orders');
  assert.equal(assertValidManifestSnapshot(manifest), manifest);

  const malformedBase = { ...manifest, workflow_state: 'UNKNOWN' };
  assert.throws(
    () => assertValidManifestSnapshot(malformedBase),
    /workflow_state/i,
  );

  const malformedLedger = {
    ...manifest,
    approvals: [{
      artifact_id: 'REQ-SYS-001',
      approved_by: 'owner',
      reason: 'approve',
      content_hash: `sha256:${'a'.repeat(64)}`,
    }],
  };
  assert.throws(
    () => assertValidManifestSnapshot(malformedLedger),
    /approvals\[0\].*not registered/i,
  );
});

test('Manifest snapshot validation rejects accessors and non-dense ordinary arrays without invoking getters', () => {
  const accessorManifest = newManifest('orders');
  const node = artifactNode(
    'ARCH-SYS-001',
    '.ai-sdlc/artifacts/ARCH-SYS-001.md',
  );
  let reads = 0;
  Object.defineProperty(node, 'status', {
    enumerable: true,
    get() {
      reads += 1;
      return 'draft';
    },
  });
  accessorManifest.artifacts[node.artifact_id] = node;
  assert.throws(
    () => assertValidManifestSnapshot(accessorManifest),
    /accessor|data propert|snapshot|Manifest/i,
  );
  assert.equal(reads, 0);

  const sparseManifest = newManifest('orders');
  sparseManifest.edges = new Array(1);
  assert.throws(
    () => assertValidManifestSnapshot(sparseManifest),
    /dense|ordinary array|snapshot|Manifest/i,
  );

  const subclassManifest = newManifest('orders');
  class TaskIds extends Array {}
  subclassManifest.execution_state.active_tasks = new TaskIds();
  assert.throws(
    () => assertValidManifestSnapshot(subclassManifest),
    /dense|ordinary array|snapshot|Manifest/i,
  );
});

async function project(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ai-sdlc-'));
  t.after(() => rm(root, { force: true, recursive: true }));
  return root;
}

function artifactSource(artifactId, body, overrides = {}) {
  const attributes = {
    schema_version: '1.0',
    artifact_id: artifactId,
    artifact_type: 'architecture',
    project_id: 'orders',
    status: 'draft',
    depends_on: [],
    satisfies: [],
    verified_by: [],
    implemented_by: [],
    supersedes: [],
    ...overrides,
  };

  for (const [key, value] of Object.entries(attributes)) {
    if (value === OMIT) {
      delete attributes[key];
    }
  }

  const lines = Object.entries(attributes)
    .map(([key, value]) => `${key}: ${JSON.stringify(value)}`)
    .join('\n');

  const content = attributes.artifact_type === 'requirements'
    ? [
      `# ${body}`,
      '',
      '## Machine Requirements',
      '',
      '```json',
      JSON.stringify({
        schema_version: '1.0',
        artifact_type: 'requirements',
        goals: [{
          text: `Exercise ${artifactId}`,
          source_state: 'approved',
          source_refs: ['test fixture'],
        }],
        non_goals: [{
          text: 'Selecting implementation mechanisms',
          source_state: 'approved',
          source_refs: ['test fixture'],
        }],
        global_constraints: [{
          text: 'Preserve test isolation',
          source_state: 'observed',
          source_refs: ['test fixture'],
        }],
        terminology: [],
        assumptions: [],
        blocking_questions: [],
        requirements: [{
          requirement_id: artifactId,
          statement: 'The fixture exposes one observable result',
          actor: 'Test actor',
          preconditions: ['Fixture exists'],
          trigger: 'The test invokes the fixture',
          outcomes: ['One result is observable'],
          failure_behavior: ['Failure remains observable'],
          constraints: ['Test isolation is preserved'],
          acceptance: [{
            given: 'An initialized fixture',
            when: 'The artifact is registered',
            then: 'Registration has one observable result',
          }],
          source_state: 'approved',
          source_refs: ['test fixture'],
          blocking: false,
        }],
      }, null, 2),
      '```',
      '',
    ].join('\n')
    : `# ${body}\n`;
  return `---\n${lines}\n---\n${content}`;
}

function artifactNode(artifactId, artifactPath) {
  return {
    artifact_id: artifactId,
    artifact_type: 'architecture',
    status: 'draft',
    path: artifactPath,
    content_hash: `sha256:${'a'.repeat(64)}`,
    depends_on: [],
    satisfies: [],
    verified_by: [],
    implemented_by: [],
    supersedes: [],
  };
}

async function writeRawManifest(root, value) {
  await writeFile(
    manifestPath(root),
    typeof value === 'string' ? value : `${JSON.stringify(value)}\n`,
  );
}

async function writeArtifact(root, name, artifactId, overrides = {}) {
  const file = path.join(controlDir(root), 'artifacts', name);
  await writeFile(file, artifactSource(artifactId, name, overrides));
  return file;
}

function wait(milliseconds) {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}

async function withTimeout(promise, milliseconds, message) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), milliseconds);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

test('exports stable allowlists and initializes idempotently without clearing state', async (t) => {
  assert.equal(ARTIFACT_TYPES instanceof Set, true);
  assert.equal(ARTIFACT_STATUSES instanceof Set, true);
  assert.equal(ARTIFACT_TYPES.has('increment-intent'), true);
  assert.equal(ARTIFACT_TYPES.has('increment-design'), true);
  assert.equal(isArtifactId('REQ-SYS-001'), true);
  assert.equal(isArtifactId('not-an-id'), false);
  assert.equal(isContentHash(`sha256:${'a'.repeat(64)}`), true);
  assert.equal(isContentHash('not-a-hash'), false);
  assert.deepEqual(WORKFLOW_STATES, [
    'DISCOVERY',
    'REQUIREMENTS_DRAFT',
    'REQUIREMENTS_APPROVAL_REQUIRED',
    'ARCHITECTURE_DRAFT',
    'ARCHITECTURE_APPROVAL_REQUIRED',
    'INTENT_APPROVAL_REQUIRED',
    'DESIGN_APPROVAL_REQUIRED',
    'DESIGN_DERIVATION',
    'PLAN_READY',
    'IMPLEMENTING',
    'REVIEWING',
    'VERIFYING',
    'DELIVERED',
  ]);
  assert.equal(Object.isFrozen(WORKFLOW_STATES), true);

  const parent = await project(t);
  const root = path.join(parent, 'not-created-yet');
  await initProject(root, 'orders');
  const changed = await loadManifest(root);
  changed.workflow_state = 'IMPLEMENTING';
  changed.execution_state.active_tasks.push('TASK-ORD-001');
  changed.files = [{ path: 'future-field.txt' }];
  await saveManifest(root, changed);

  const initializedAgain = await initProject(root, 'orders');
  assert.deepEqual(initializedAgain, changed);
  assert.deepEqual(await loadManifest(root), changed);
  await assert.rejects(
    () => initProject(root, 'billing'),
    /different project_id|already initialized/i,
  );
});

test('binds increment-intent and increment-design artifact_id to their required prefix', async (t) => {
  const root = await project(t);
  await initProject(root, 'orders');

  const cases = [
    ['increment-intent', 'INT-ORD-001', 'DSN-ORD-001'],
    ['increment-design', 'DSN-ORD-001', 'INT-ORD-001'],
  ];

  for (const [artifactType, validId, mismatchedId] of cases) {
    const accepted = newManifest('orders');
    accepted.artifacts[validId] = {
      ...artifactNode(validId, `.ai-sdlc/artifacts/${validId}.md`),
      artifact_type: artifactType,
    };
    await writeRawManifest(root, accepted);
    assert.deepEqual(await loadManifest(root), accepted, artifactType);

    const rejected = newManifest('orders');
    rejected.artifacts[mismatchedId] = {
      ...artifactNode(mismatchedId, `.ai-sdlc/artifacts/${mismatchedId}.md`),
      artifact_type: artifactType,
    };
    await writeRawManifest(root, rejected);
    await assert.rejects(
      () => loadManifest(root),
      /artifact_id does not match the .+ ID prefix/i,
      `${artifactType} with mismatched prefix`,
    );
  }

  // A type outside this task's scope keeps accepting the generic ID shape:
  // only increment-intent/increment-design are prefix-bound by this task.
  const untouchedType = newManifest('orders');
  untouchedType.artifacts['INT-ORD-002'] = artifactNode(
    'INT-ORD-002',
    '.ai-sdlc/artifacts/INT-ORD-002.md',
  );
  await writeRawManifest(root, untouchedType);
  assert.deepEqual(await loadManifest(root), untouchedType);
});

test('registers increment-intent and increment-design artifacts and rejects a mismatched prefix', async (t) => {
  const root = await project(t);
  await initProject(root, 'orders');

  for (const [artifactType, validId, mismatchedId] of [
    ['increment-intent', 'INT-ORD-001', 'DSN-ORD-101'],
    ['increment-design', 'DSN-ORD-002', 'INT-ORD-102'],
  ]) {
    const file = await writeArtifact(
      root,
      `${artifactType}-valid.md`,
      validId,
      { artifact_type: artifactType },
    );
    const registered = await registerArtifact(root, file);
    assert.equal(registered.artifact_type, artifactType);
    assert.equal(
      (await loadManifest(root)).artifacts[validId].artifact_type,
      artifactType,
    );

    const beforeBytes = await readFile(manifestPath(root), 'utf8');
    const badFile = await writeArtifact(
      root,
      `${artifactType}-bad.md`,
      mismatchedId,
      { artifact_type: artifactType },
    );
    await assert.rejects(
      () => registerArtifact(root, badFile),
      /artifact_id does not match the .+ ID prefix/i,
      `${artifactType} mismatched prefix via registerArtifact`,
    );
    assert.equal(await readFile(manifestPath(root), 'utf8'), beforeBytes);
  }
});

test('load reports malformed JSON with its path and validates manifest base shape', async (t) => {
  const root = await project(t);
  await initProject(root, 'orders');

  await writeRawManifest(root, '{ nope');
  await assert.rejects(
    () => loadManifest(root),
    (error) => {
      assert.match(error.message, /manifest\.json/);
      assert.match(error.message, /JSON/i);
      return true;
    },
  );

  const cases = [
    ['plain object', null, /plain object/i],
    ['schema', { ...newManifest('orders'), schema_version: '2.0' }, /schema_version/i],
    ['project id', newManifest('Orders!'), /project_id/i],
    ['workflow', { ...newManifest('orders'), workflow_state: 'UNKNOWN' }, /workflow_state/i],
    ['artifacts', { ...newManifest('orders'), artifacts: [] }, /artifacts.*plain object/i],
    ['edges', { ...newManifest('orders'), edges: {} }, /edges.*array/i],
    ['approvals', { ...newManifest('orders'), approvals: null }, /approvals.*array/i],
    ['invalidations', { ...newManifest('orders'), invalidations: 'none' }, /invalidations.*array/i],
    ['execution state', { ...newManifest('orders'), execution_state: [] }, /execution_state.*plain object/i],
    [
      'active tasks',
      {
        ...newManifest('orders'),
        execution_state: { active_tasks: [1], completed_tasks: [] },
      },
      /active_tasks.*string array/i,
    ],
    [
      'completed tasks',
      {
        ...newManifest('orders'),
        execution_state: { active_tasks: [], completed_tasks: [null] },
      },
      /completed_tasks.*string array/i,
    ],
  ];

  for (const [label, value, expected] of cases) {
    await writeRawManifest(root, value);
    await assert.rejects(() => loadManifest(root), expected, label);
  }
});

test('load rejects duplicate decoded JSON object keys before validation', async (t) => {
  const root = await project(t);
  await initProject(root, 'orders');
  const source = JSON.stringify(newManifest('orders'));
  const duplicateStatus = source.replace(
    '"workflow_state":"DISCOVERY"',
    '"workflow_state":"DISCOVERY","workflow_state":"DELIVERED"',
  );
  assert.notEqual(duplicateStatus, source);
  await writeRawManifest(root, duplicateStatus);

  await assert.rejects(
    () => loadManifest(root),
    /manifest\.json.*duplicate object key|duplicate object key.*manifest\.json/i,
  );
});

test('rejects oversized Manifest and artifact files before unbounded reads', async (t) => {
  const root = await project(t);
  await initProject(root, 'orders');
  const validManifestBytes = await readFile(manifestPath(root));
  await writeRawManifest(root, ' '.repeat((16 * 1024 * 1024) + 1));
  await assert.rejects(
    () => loadManifest(root),
    /manifest\.json.*maximum byte length/i,
  );

  await writeFile(manifestPath(root), validManifestBytes);
  const oversizedArtifact = path.join(root, 'oversized.md');
  await writeFile(oversizedArtifact, Buffer.alloc((4 * 1024 * 1024) + 1));
  await assert.rejects(
    () => registerArtifact(root, oversizedArtifact),
    /artifact.*maximum byte length/i,
  );
});

test('load validates artifact nodes and permits future evidence/files fields', async (t) => {
  const root = await project(t);
  await initProject(root, 'orders');
  const valid = newManifest('orders');
  valid.artifacts['ARCH-ORD-001'] = {
    ...artifactNode('ARCH-ORD-001', '.ai-sdlc/artifacts/one.md'),
    evidence: [{ kind: 'future' }],
    files: ['future.txt'],
  };
  await writeRawManifest(root, valid);
  assert.deepEqual(await loadManifest(root), valid);

  const invalidCases = [];
  const addCase = (label, mutate, expected) => {
    const candidate = structuredClone(valid);
    mutate(candidate);
    invalidCases.push([label, candidate, expected]);
  };

  addCase('key mismatch', (manifest) => {
    manifest.artifacts['ARCH-ORD-001'].artifact_id = 'ARCH-ORD-002';
  }, /key.*artifact_id|artifact_id.*key/i);
  addCase('unknown type', (manifest) => {
    manifest.artifacts['ARCH-ORD-001'].artifact_type = 'invented';
  }, /artifact_type/i);
  addCase('unknown status', (manifest) => {
    manifest.artifacts['ARCH-ORD-001'].status = 'invented';
  }, /status/i);
  addCase('invalid hash', (manifest) => {
    manifest.artifacts['ARCH-ORD-001'].content_hash = 'sha256:nope';
  }, /content_hash/i);
  addCase('unsafe path', (manifest) => {
    manifest.artifacts['ARCH-ORD-001'].path = '.';
  }, /path/i);
  addCase('missing relation', (manifest) => {
    delete manifest.artifacts['ARCH-ORD-001'].supersedes;
  }, /supersedes.*string array/i);
  addCase('invalid relation id', (manifest) => {
    manifest.artifacts['ARCH-ORD-001'].depends_on = ['bad-id'];
  }, /depends_on.*artifact ID/i);
  addCase('duplicate path', (manifest) => {
    manifest.artifacts['ARCH-ORD-002'] = artifactNode(
      'ARCH-ORD-002',
      '.ai-sdlc/artifacts/one.md',
    );
  }, /path.*already|duplicate.*path/i);

  for (const [label, value, expected] of invalidCases) {
    await writeRawManifest(root, value);
    await assert.rejects(() => loadManifest(root), expected, label);
  }

  const inheritedRelation = structuredClone(valid);
  delete inheritedRelation.artifacts['ARCH-ORD-001'].supersedes;
  Object.defineProperty(Object.prototype, 'supersedes', {
    configurable: true,
    value: [],
  });
  try {
    await writeRawManifest(root, inheritedRelation);
    await assert.rejects(
      () => loadManifest(root),
      /supersedes.*string array/i,
      'relations must be explicit own properties',
    );
  } finally {
    delete Object.prototype.supersedes;
  }
});

test('rejects malformed or ghost audit ledgers before persistence without changing disk', async (t) => {
  for (const approvals of [
    [{
      artifact_id: 'REQ-GHOST-999',
      approved_by: 'reviewer',
      reason: 'test approval',
      content_hash: `sha256:${'b'.repeat(64)}`,
    }],
    [{
      artifact_id: 'not-an-id',
      approved_by: 'reviewer',
      reason: 'test approval',
      content_hash: 'not-a-hash',
    }],
  ]) {
    const root = await project(t);
    await initProject(root, 'orders');
    const manifest = await loadManifest(root);
    const before = await readFile(manifestPath(root));
    manifest.approvals = approvals;

    await assert.rejects(
      () => saveManifest(root, manifest),
      /Manifest approvals\[0\].*(?:invalid|not registered)/i,
    );
    assert.deepEqual(await readFile(manifestPath(root)), before);
  }

  const historicalRoot = await project(t);
  await initProject(historicalRoot, 'orders');
  const artifact = await writeArtifact(
    historicalRoot,
    'ARCH-ORD-207.md',
    'ARCH-ORD-207',
  );
  await registerArtifact(historicalRoot, artifact);
  const historical = await loadManifest(historicalRoot);
  historical.approvals.push({
    artifact_id: 'ARCH-ORD-207',
    approved_by: 'reviewer',
      reason: 'test approval',
    content_hash: `sha256:${'b'.repeat(64)}`,
  });
  await saveManifest(historicalRoot, historical);
  assert.equal((await loadManifest(historicalRoot)).approvals.length, 1);
});

test('rejects symlinked or non-directory control paths for init/load/save', async (t) => {
  const outside = await project(t);
  const externalManifest = path.join(outside, 'manifest.json');
  const sentinel = `${JSON.stringify(newManifest('orders'))}\n`;
  await writeFile(externalManifest, sentinel);

  const symlinkRoot = await project(t);
  await symlink(outside, controlDir(symlinkRoot), 'dir');
  for (const operation of [
    () => initProject(symlinkRoot, 'orders'),
    () => loadManifest(symlinkRoot),
    () => saveManifest(symlinkRoot, newManifest('orders')),
  ]) {
    await assert.rejects(operation, /\.ai-sdlc.*(?:symbolic link|real directory)/i);
  }
  assert.equal(await readFile(externalManifest, 'utf8'), sentinel);

  const fileRoot = await project(t);
  await writeFile(controlDir(fileRoot), 'not a directory');
  for (const operation of [
    () => initProject(fileRoot, 'orders'),
    () => loadManifest(fileRoot),
    () => saveManifest(fileRoot, newManifest('orders')),
  ]) {
    await assert.rejects(operation, /\.ai-sdlc.*directory/i);
  }
});

test('rejects unsafe manifest and artifact/evidence filesystem entries without touching targets', async (t) => {
  const root = await project(t);
  await initProject(root, 'orders');
  const outside = await project(t);
  const externalManifest = path.join(outside, 'external.json');
  const sentinel = `${JSON.stringify(newManifest('orders'))}\n`;
  await writeFile(externalManifest, sentinel);

  await unlink(manifestPath(root));
  await symlink(externalManifest, manifestPath(root), 'file');
  await assert.rejects(
    () => loadManifest(root),
    /manifest\.json.*(?:symbolic link|regular file)/i,
  );
  await assert.rejects(
    () => saveManifest(root, newManifest('orders')),
    /manifest\.json.*(?:symbolic link|regular file)/i,
  );
  assert.equal(await readFile(externalManifest, 'utf8'), sentinel);
  assert.deepEqual(
    (await readdir(controlDir(root))).filter((name) => name.includes('.tmp')),
    [],
  );

  await unlink(manifestPath(root));
  await mkdir(manifestPath(root));
  await assert.rejects(() => loadManifest(root), /manifest\.json.*regular file/i);
  await assert.rejects(
    () => saveManifest(root, newManifest('orders')),
    /manifest\.json.*regular file/i,
  );

  await rm(manifestPath(root), { recursive: true });
  const originalRename = fs.promises.rename;
  fs.promises.rename = async () => {
    const error = new Error('forced rename failure');
    error.code = 'EIO';
    throw error;
  };
  syncBuiltinESMExports();
  try {
    await assert.rejects(
      () => saveManifest(root, newManifest('orders')),
      /forced rename failure/i,
    );
  } finally {
    fs.promises.rename = originalRename;
    syncBuiltinESMExports();
  }
  assert.deepEqual(
    (await readdir(controlDir(root))).filter((name) => name.includes('.tmp')),
    [],
  );

  for (const entry of ['artifacts', 'evidence']) {
    for (const kind of ['symlink', 'file']) {
      const entryRoot = await project(t);
      await initProject(entryRoot, 'orders');
      const entryPath = path.join(controlDir(entryRoot), entry);
      await rm(entryPath, { recursive: true });
      if (kind === 'symlink') {
        await symlink(outside, entryPath, 'dir');
      } else {
        await writeFile(entryPath, 'not a directory');
      }
      await assert.rejects(
        () => initProject(entryRoot, 'orders'),
        new RegExp(`${entry}.*(?:symbolic link|directory)`, 'i'),
      );
    }
  }
});

test('uses physical root boundaries, raw bytes for hashes, and fatal UTF-8 decoding', async (t) => {
  const root = await project(t);
  await initProject(root, 'orders');
  const outside = await project(t);
  const externalArtifact = path.join(outside, 'ARCH-OUT-001.md');
  await writeFile(
    externalArtifact,
    artifactSource('ARCH-OUT-001', 'Outside through symlink'),
  );
  const linkedArtifact = path.join(
    controlDir(root),
    'artifacts',
    'ARCH-OUT-001.md',
  );
  await symlink(externalArtifact, linkedArtifact, 'file');
  await assert.rejects(
    () => registerArtifact(root, linkedArtifact),
    /inside project root/i,
  );

  const invalidUtf8 = path.join(controlDir(root), 'artifacts', 'ARCH-ORD-002.md');
  await writeFile(
    invalidUtf8,
    Buffer.concat([
      Buffer.from(artifactSource('ARCH-ORD-002', 'Invalid bytes')),
      Buffer.from([0xff]),
    ]),
  );
  await assert.rejects(
    () => registerArtifact(root, invalidUtf8),
    /UTF-8/i,
  );

  const validPath = path.join(controlDir(root), 'artifacts', 'ARCH-ORD-003.md');
  const validBytes = Buffer.from(
    artifactSource('ARCH-ORD-003', 'Café\r\nRaw bytes').replaceAll('\n', '\r\n'),
  );
  await writeFile(validPath, validBytes);
  const registered = await registerArtifact(root, validPath);
  assert.equal(
    registered.content_hash,
    `sha256:${createHash('sha256').update(validBytes).digest('hex')}`,
  );
});

test('validates registered artifact bytes in stable artifact ID order', async (t) => {
  const root = await project(t);
  await initProject(root, 'orders');
  const second = await writeArtifact(
    root,
    'ARCH-ORD-202.md',
    'ARCH-ORD-202',
  );
  const first = await writeArtifact(
    root,
    'ARCH-ORD-201.md',
    'ARCH-ORD-201',
  );
  await registerArtifact(root, second);
  await registerArtifact(root, first);

  await unlink(first);
  await writeFile(second, `${artifactSource(
    'ARCH-ORD-202',
    'ARCH-ORD-202.md',
  )}\nchanged\n`);

  const manifest = await loadManifest(root);
  const errors = await validateArtifactFiles(root, manifest);

  assert.deepEqual(errors, [
    'ARCH-ORD-201 artifact file is missing',
    'ARCH-ORD-202 content_hash mismatch',
  ]);
  assert.doesNotMatch(errors.join('\n'), new RegExp(
    root.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
  ));
});

test('rejects final symlinks and parent-symlink escapes during integrity checks', async (t) => {
  const root = await project(t);
  await initProject(root, 'orders');
  const outside = await project(t);
  const artifact = await writeArtifact(
    root,
    'ARCH-ORD-203.md',
    'ARCH-ORD-203',
  );
  await registerArtifact(root, artifact);
  const manifest = await loadManifest(root);

  const externalFile = path.join(outside, 'ARCH-ORD-203.md');
  await writeFile(
    externalFile,
    artifactSource('ARCH-ORD-203', 'external'),
  );
  await unlink(artifact);
  await symlink(externalFile, artifact, 'file');
  assert.deepEqual(
    await validateArtifactFiles(root, manifest, ['ARCH-ORD-203']),
    ['ARCH-ORD-203 artifact path must not be a symbolic link'],
  );

  await unlink(artifact);
  const linkedDirectory = path.join(root, 'linked-artifacts');
  await symlink(outside, linkedDirectory, 'dir');
  manifest.artifacts['ARCH-ORD-203'].path =
    'linked-artifacts/ARCH-ORD-203.md';
  assert.deepEqual(
    await validateArtifactFiles(root, manifest, ['ARCH-ORD-203']),
    ['ARCH-ORD-203 artifact path resolves outside project root'],
  );
});

test('binds immutable frontmatter metadata to the Manifest but not status', async (t) => {
  const root = await project(t);
  await initProject(root, 'orders');
  const artifact = await writeArtifact(
    root,
    'ARCH-ORD-204.md',
    'ARCH-ORD-204',
  );
  await registerArtifact(root, artifact);
  const manifest = await loadManifest(root);

  const cases = [
    [
      'project_id',
      (candidate) => {
        candidate.project_id = 'changed-project';
      },
    ],
    [
      'artifact_type',
      (candidate) => {
        candidate.artifacts['ARCH-ORD-204'].artifact_type = 'requirements';
      },
    ],
    [
      'satisfies',
      (candidate) => {
        candidate.artifacts['ARCH-ORD-204'].satisfies = ['ARCH-ORD-204'];
      },
    ],
  ];
  for (const [field, mutate] of cases) {
    const candidate = structuredClone(manifest);
    mutate(candidate);
    assert.deepEqual(
      await validateArtifactFiles(root, candidate, ['ARCH-ORD-204']),
      [`ARCH-ORD-204 frontmatter ${field} does not match Manifest`],
      field,
    );
  }

  const workflowAdvanced = structuredClone(manifest);
  workflowAdvanced.artifacts['ARCH-ORD-204'].status = 'approved';
  assert.deepEqual(
    await validateArtifactFiles(root, workflowAdvanced, ['ARCH-ORD-204']),
    [],
    'Manifest status is authoritative workflow state',
  );
});

test('requires artifact source frontmatter to declare a supported status', async (t) => {
  const root = await project(t);
  await initProject(root, 'orders');
  const artifact = await writeArtifact(
    root,
    'ARCH-ORD-206.md',
    'ARCH-ORD-206',
  );
  await registerArtifact(root, artifact);
  const manifest = await loadManifest(root);

  for (const status of ['invented', OMIT]) {
    const source = artifactSource(
      'ARCH-ORD-206',
      'invalid source status',
      { status },
    );
    await writeFile(artifact, source);
    manifest.artifacts['ARCH-ORD-206'].content_hash =
      `sha256:${createHash('sha256').update(source).digest('hex')}`;

    assert.deepEqual(
      await validateArtifactFiles(root, manifest, ['ARCH-ORD-206']),
      ['ARCH-ORD-206 frontmatter status is invalid'],
    );
  }
});

test('reports invalid UTF-8 and malformed frontmatter without leaking bytes or paths', async (t) => {
  const root = await project(t);
  await initProject(root, 'orders');
  const artifact = await writeArtifact(
    root,
    'ARCH-ORD-205.md',
    'ARCH-ORD-205',
  );
  await registerArtifact(root, artifact);
  const manifest = await loadManifest(root);

  for (const [source, expected] of [
    [
      Buffer.from([0xff]),
      'ARCH-ORD-205 artifact file is not valid UTF-8',
    ],
    [
      Buffer.from('TOP_SECRET_INVALID_FRONTMATTER'),
      'ARCH-ORD-205 artifact frontmatter is invalid',
    ],
  ]) {
    await writeFile(artifact, source);
    manifest.artifacts['ARCH-ORD-205'].content_hash =
      `sha256:${createHash('sha256').update(source).digest('hex')}`;
    const errors = await validateArtifactFiles(
      root,
      manifest,
      ['ARCH-ORD-205'],
    );
    assert.deepEqual(errors, [expected]);
    assert.doesNotMatch(
      errors.join('\n'),
      /TOP_SECRET_INVALID_FRONTMATTER|ai-sdlc-/,
    );
  }
});

test('enforces artifact frontmatter schema, IDs, explicit relations, and path uniqueness', async (t) => {
  const root = await project(t);
  await initProject(root, 'orders');
  const invalids = [
    ['schema.md', 'ARCH-ORD-001', { schema_version: '2.0' }, /schema_version/i],
    ['id.md', 'req-ord-001', {}, /artifact_id/i],
    ['missing.md', 'ARCH-ORD-002', { supersedes: OMIT }, /supersedes.*string array/i],
    ['relation.md', 'ARCH-ORD-003', { depends_on: ['not-an-id'] }, /depends_on.*artifact ID/i],
  ];

  for (const [name, artifactId, overrides, expected] of invalids) {
    const file = await writeArtifact(root, name, artifactId, overrides);
    await assert.rejects(() => registerArtifact(root, file), expected, name);
  }

  const first = await writeArtifact(root, 'first.md', 'ARCH-ORD-010');
  const second = await writeArtifact(root, 'second.md', 'ARCH-ORD-010');
  await registerArtifact(root, first);
  await assert.rejects(
    () => registerArtifact(root, second),
    /already registered at/i,
  );

  await writeFile(first, artifactSource('ARCH-ORD-011', 'Changed ID'));
  await assert.rejects(
    () => registerArtifact(root, first),
    /path.*already|already registered.*path/i,
  );

  ARTIFACT_TYPES.add('mutated-export');
  try {
    const file = await writeArtifact(
      root,
      'mutated.md',
      'ARCH-ORD-012',
      { artifact_type: 'mutated-export' },
    );
    await assert.rejects(
      () => registerArtifact(root, file),
      /Unknown artifact_type/i,
    );
  } finally {
    ARTIFACT_TYPES.delete('mutated-export');
  }

  for (const relation of ARTIFACT_RELATIONS) {
    const file = await writeArtifact(
      root,
      `${relation}.md`,
      `ARCH-${relation.toUpperCase().replaceAll('_', '')}-001`,
      { [relation]: [42] },
    );
    await assert.rejects(
      () => registerArtifact(root, file),
      new RegExp(`${relation}.*string array`, 'i'),
    );
  }
});

test('serializes concurrent registrations without losing either artifact', async (t) => {
  const root = await project(t);
  await initProject(root, 'orders');
  const first = await writeArtifact(root, 'one.md', 'ARCH-ORD-101');
  const second = await writeArtifact(root, 'two.md', 'ARCH-ORD-102');

  await Promise.all([
    registerArtifact(root, first),
    registerArtifact(root, second),
  ]);

  const manifest = await loadManifest(root);
  assert.deepEqual(
    Object.keys(manifest.artifacts).sort(),
    ['ARCH-ORD-101', 'ARCH-ORD-102'],
  );
  assert.equal(
    (await readdir(controlDir(root))).some((name) => name.includes('.tmp')),
    false,
  );
  assert.equal(
    (await readdir(controlDir(root))).some((name) => name.endsWith('.lock')),
    false,
  );
});

test('recovers stale locks cautiously and never steals a live local lock', async (t) => {
  const deadRoot = await project(t);
  const corruptRoot = await project(t);
  await Promise.all([
    initProject(deadRoot, 'orders'),
    initProject(corruptRoot, 'orders'),
  ]);
  const deadArtifact = await writeArtifact(
    deadRoot,
    'dead-owner.md',
    'ARCH-ORD-201',
  );
  const corruptArtifact = await writeArtifact(
    corruptRoot,
    'corrupt-owner.md',
    'ARCH-ORD-202',
  );
  await writeFile(
    path.join(controlDir(deadRoot), 'manifest.lock'),
    `${JSON.stringify({
      version: 1,
      token: randomUUID(),
      pid: 2_147_483_647,
      hostname: os.hostname(),
      created_at: new Date().toISOString(),
    })}\n`,
  );
  await writeFile(path.join(controlDir(corruptRoot), 'manifest.lock'), '');
  const staleTime = new Date(Date.now() - 2_000);
  await Promise.all([
    fs.promises.utimes(
      path.join(controlDir(deadRoot), 'manifest.lock'),
      staleTime,
      staleTime,
    ),
    fs.promises.utimes(
      path.join(controlDir(corruptRoot), 'manifest.lock'),
      staleTime,
      staleTime,
    ),
  ]);

  const staleResults = await Promise.allSettled([
    registerArtifact(deadRoot, deadArtifact),
    registerArtifact(corruptRoot, corruptArtifact),
  ]);
  for (const result of staleResults) {
    assert.equal(
      result.status,
      'fulfilled',
      result.status === 'rejected' ? result.reason?.message : undefined,
    );
  }
  for (const root of [deadRoot, corruptRoot]) {
    assert.equal(
      (await readdir(controlDir(root))).includes('manifest.lock'),
      false,
    );
  }

  const liveRoot = await project(t);
  await initProject(liveRoot, 'orders');
  const liveArtifact = await writeArtifact(
    liveRoot,
    'live-owner.md',
    'ARCH-ORD-203',
  );
  const liveLockPath = path.join(controlDir(liveRoot), 'manifest.lock');
  const liveLock = `${JSON.stringify({
    version: 1,
    token: randomUUID(),
    pid: process.pid,
    hostname: os.hostname(),
    created_at: new Date().toISOString(),
  })}\n`;
  await writeFile(liveLockPath, liveLock);

  const registration = registerArtifact(liveRoot, liveArtifact);
  await wait(75);
  assert.equal(await readFile(liveLockPath, 'utf8'), liveLock);
  await unlink(liveLockPath);
  await registration;
  assert.equal((await readdir(controlDir(liveRoot))).includes('manifest.lock'), false);
});

test('serializes competing first initialization with different project IDs', async (t) => {
  const outcomes = [];

  for (let round = 0; round < 6; round += 1) {
    const parent = await project(t);
    const root = path.join(parent, 'new-project');
    const results = await Promise.allSettled([
      initProject(root, 'orders'),
      initProject(root, 'billing'),
    ]);
    outcomes.push({ root, results });
  }

  for (const { root, results } of outcomes) {
    const fulfilled = results.filter((result) => result.status === 'fulfilled');
    const rejected = results.filter((result) => result.status === 'rejected');
    assert.equal(fulfilled.length, 1);
    assert.equal(rejected.length, 1);
    assert.match(
      rejected[0].reason?.message ?? '',
      /different project_id|already initialized/i,
    );
    assert.deepEqual(await loadManifest(root), fulfilled[0].value);
  }
});

test('rejects a control-directory identity swap during atomic save', async (t) => {
  const root = await project(t);
  const outside = await project(t);
  await initProject(root, 'orders');
  const currentManifest = await loadManifest(root);
  const externalManifest = path.join(outside, 'manifest.json');
  const sentinel = 'external sentinel\n';
  await writeFile(externalManifest, sentinel);

  const directory = controlDir(root);
  const displacedDirectory = path.join(root, '.ai-sdlc-displaced');
  const originalOpen = fs.promises.open;
  let swapped = false;
  fs.promises.open = async (target, flags, ...rest) => {
    if (
      !swapped
      && flags === 'wx'
      && path.basename(String(target)).startsWith('.manifest.json.')
    ) {
      swapped = true;
      await fs.promises.rename(directory, displacedDirectory);
      await fs.promises.symlink(outside, directory, 'dir');
    }
    return originalOpen(target, flags, ...rest);
  };
  syncBuiltinESMExports();

  try {
    await assert.rejects(
      () => saveManifest(root, currentManifest),
      /control directory.*(?:changed|identity)|\.ai-sdlc.*symbolic link/i,
    );
    assert.equal(swapped, true);
    assert.equal(await readFile(externalManifest, 'utf8'), sentinel);
  } finally {
    fs.promises.open = originalOpen;
    syncBuiltinESMExports();
    const current = await fs.promises.lstat(directory).catch(() => undefined);
    if (current?.isSymbolicLink()) {
      await fs.promises.unlink(directory);
    }
    if (await fs.promises.lstat(displacedDirectory).catch(() => undefined)) {
      await fs.promises.rename(displacedDirectory, directory);
    }
  }
});

test('preserves both writers when two stale-lock recoverers race', async (t) => {
  const root = await project(t);
  await initProject(root, 'orders');
  const first = await writeArtifact(root, 'race-one.md', 'ARCH-ORD-301');
  const second = await writeArtifact(root, 'race-two.md', 'ARCH-ORD-302');
  const lockPath = path.join(controlDir(root), 'manifest.lock');
  const staleToken = randomUUID();
  await writeFile(
    lockPath,
    `${JSON.stringify({
      version: 1,
      token: staleToken,
      pid: 2_147_483_647,
      hostname: os.hostname(),
      created_at: new Date(Date.now() - 5_000).toISOString(),
    })}\n`,
  );
  const staleTime = new Date(Date.now() - 5_000);
  await fs.promises.utimes(lockPath, staleTime, staleTime);

  const originalRename = fs.promises.rename;
  let recoveryCalls = 0;
  let releaseFirstRecovery;
  const bothRecoverersReady = new Promise((resolve) => {
    releaseFirstRecovery = resolve;
  });
  let secondMovedHealthyLock = false;
  fs.promises.rename = async (source, destination, ...rest) => {
    if (
      path.basename(String(source)) === 'manifest.lock'
      && path.basename(String(destination)).startsWith(
        '.manifest.lock.quarantine.',
      )
    ) {
      recoveryCalls += 1;
      if (recoveryCalls === 1) {
        await bothRecoverersReady;
      } else if (recoveryCalls === 2) {
        releaseFirstRecovery();
        const deadline = Date.now() + 2_000;
        while (Date.now() < deadline) {
          try {
            const metadata = JSON.parse(await readFile(lockPath, 'utf8'));
            if (metadata.token !== staleToken) {
              secondMovedHealthyLock = true;
              break;
            }
          } catch {
            // The first recoverer is between quarantine and lock creation.
          }
          await wait(5);
        }
        assert.equal(secondMovedHealthyLock, true);
      }
    }
    return originalRename(source, destination, ...rest);
  };
  syncBuiltinESMExports();

  let results;
  try {
    results = await Promise.allSettled([
      registerArtifact(root, first),
      registerArtifact(root, second),
    ]);
  } finally {
    releaseFirstRecovery();
    fs.promises.rename = originalRename;
    syncBuiltinESMExports();
  }

  assert.equal(recoveryCalls >= 2, true);
  assert.equal(secondMovedHealthyLock, true);
  assert.deepEqual(
    results.map((result) => result.status),
    ['fulfilled', 'fulfilled'],
  );
  assert.deepEqual(
    Object.keys((await loadManifest(root)).artifacts).sort(),
    ['ARCH-ORD-301', 'ARCH-ORD-302'],
  );
  assert.deepEqual(
    (await readdir(controlDir(root))).filter((name) => (
      name === 'manifest.lock'
      || name.includes('.manifest.lock.quarantine.')
      || name.includes('.tmp')
    )),
    [],
  );
});

test('does not orphan a healthy lock moved after its owner commits', async (t) => {
  const root = await project(t);
  await initProject(root, 'orders');
  const firstArtifact = await writeArtifact(
    root,
    'orphan-first.md',
    'ARCH-ORD-331',
  );
  const secondArtifact = await writeArtifact(
    root,
    'orphan-second.md',
    'ARCH-ORD-332',
  );
  const lockPath = path.join(controlDir(root), 'manifest.lock');
  const staleToken = randomUUID();
  await writeFile(
    lockPath,
    `${JSON.stringify({
      version: 1,
      token: staleToken,
      pid: 2_147_483_647,
      hostname: os.hostname(),
      created_at: new Date(Date.now() - 5_000).toISOString(),
    })}\n`,
  );
  const staleTime = new Date(Date.now() - 5_000);
  await fs.promises.utimes(lockPath, staleTime, staleTime);

  const originalRename = fs.promises.rename;
  let recoveryCalls = 0;
  let signalFirstRecovererWaiting;
  const firstRecovererWaiting = new Promise((resolve) => {
    signalFirstRecovererWaiting = resolve;
  });
  let releaseFirstRecovery;
  const bothRecoverersReady = new Promise((resolve) => {
    releaseFirstRecovery = resolve;
  });
  let signalFirstCommit;
  const firstCommit = new Promise((resolve) => {
    signalFirstCommit = resolve;
  });
  let signalHealthyLockMoved;
  const healthyLockMoved = new Promise((resolve) => {
    signalHealthyLockMoved = resolve;
  });
  let signalRecoveryDelayDone;
  const recoveryDelayDone = new Promise((resolve) => {
    signalRecoveryDelayDone = resolve;
  });
  let interceptedFirstCommit = false;
  let firstSettledDuringDelay = false;

  fs.promises.rename = async (source, destination, ...rest) => {
    const sourceName = path.basename(String(source));
    const destinationName = path.basename(String(destination));
    if (
      sourceName === 'manifest.lock'
      && destinationName.startsWith('.manifest.lock.quarantine.')
    ) {
      recoveryCalls += 1;
      if (recoveryCalls === 1) {
        signalFirstRecovererWaiting();
        await bothRecoverersReady;
        return originalRename(source, destination, ...rest);
      }
      if (recoveryCalls === 2) {
        releaseFirstRecovery();
        const deadline = Date.now() + 2_000;
        while (Date.now() < deadline) {
          try {
            const metadata = JSON.parse(await readFile(lockPath, 'utf8'));
            if (metadata.token !== staleToken) {
              break;
            }
          } catch {
            // The first recoverer is creating its healthy canonical lock.
          }
          await wait(5);
        }
        await firstCommit;
        await originalRename(source, destination, ...rest);
        signalHealthyLockMoved();
        await wait(150);
        assert.equal(firstSettledDuringDelay, true);
        signalRecoveryDelayDone();
        return;
      }
    }

    if (
      !interceptedFirstCommit
      && sourceName.startsWith('.manifest.json.')
      && destinationName === 'manifest.json'
    ) {
      interceptedFirstCommit = true;
      await originalRename(source, destination, ...rest);
      signalFirstCommit();
      await healthyLockMoved;
      return;
    }
    return originalRename(source, destination, ...rest);
  };
  syncBuiltinESMExports();

  let firstRegistration;
  let secondRegistration;
  let secondSettled = false;
  let secondWasStalled;
  try {
    firstRegistration = registerArtifact(root, firstArtifact);
    firstRegistration.then(
      () => {
        firstSettledDuringDelay = true;
      },
      () => {
        firstSettledDuringDelay = true;
      },
    );
    await withTimeout(
      firstRecovererWaiting,
      2_000,
      'first recoverer did not reach the stale-lock barrier',
    );
    secondRegistration = registerArtifact(root, secondArtifact);
    secondRegistration.then(
      () => {
        secondSettled = true;
      },
      () => {
        secondSettled = true;
      },
    );
    await withTimeout(
      recoveryDelayDone,
      2_000,
      'second recoverer did not finish its delayed quarantine rename',
    );
    await wait(250);
    secondWasStalled = !secondSettled;
    if (secondWasStalled) {
      await unlink(lockPath).catch((error) => {
        if (error?.code !== 'ENOENT') {
          throw error;
        }
      });
    }
  } finally {
    releaseFirstRecovery();
    signalFirstCommit();
    signalHealthyLockMoved();
    signalRecoveryDelayDone();
    fs.promises.rename = originalRename;
    syncBuiltinESMExports();
  }

  const results = await Promise.allSettled([
    firstRegistration,
    secondRegistration,
  ]);
  assert.equal(recoveryCalls >= 2, true);
  assert.equal(interceptedFirstCommit, true);
  assert.equal(firstSettledDuringDelay, true);
  assert.equal(secondWasStalled, false);
  assert.deepEqual(
    results.map((result) => result.status),
    ['fulfilled', 'fulfilled'],
  );
  assert.deepEqual(
    Object.keys((await loadManifest(root)).artifacts).sort(),
    ['ARCH-ORD-331', 'ARCH-ORD-332'],
  );
  assert.deepEqual(
    (await readdir(controlDir(root))).filter((name) => (
      name === 'manifest.lock'
      || name.includes('.manifest.lock.quarantine.')
      || name.includes('.tmp')
    )),
    [],
  );
});

test('rejects stale manifest snapshots without erasing newer artifacts', async (t) => {
  const root = await project(t);
  await initProject(root, 'orders');
  const stale = await loadManifest(root);
  const artifact = await writeArtifact(root, 'newer.md', 'ARCH-ORD-311');
  await registerArtifact(root, artifact);

  await assert.rejects(
    () => saveManifest(root, stale),
    /stale|revision|conflict/i,
  );
  assert.equal(
    Object.hasOwn((await loadManifest(root)).artifacts, 'ARCH-ORD-311'),
    true,
  );
});

test('CAS prevents a waiting stale save from overwriting concurrent registration', async (t) => {
  const root = await project(t);
  await initProject(root, 'orders');
  const stale = await loadManifest(root);
  const artifact = await writeArtifact(root, 'concurrent.md', 'ARCH-ORD-312');

  const originalRename = fs.promises.rename;
  let releaseRegistration;
  const registrationMayCommit = new Promise((resolve) => {
    releaseRegistration = resolve;
  });
  let signalRegistrationReady;
  const registrationReady = new Promise((resolve) => {
    signalRegistrationReady = resolve;
  });
  fs.promises.rename = async (source, destination, ...rest) => {
    if (
      path.basename(String(source)).startsWith('.manifest.json.')
      && path.basename(String(destination)) === 'manifest.json'
    ) {
      const candidate = await readFile(source, 'utf8');
      if (candidate.includes('"ARCH-ORD-312"')) {
        signalRegistrationReady();
        await registrationMayCommit;
      }
    }
    return originalRename(source, destination, ...rest);
  };
  syncBuiltinESMExports();

  let registration;
  let staleSave;
  try {
    registration = registerArtifact(root, artifact);
    await withTimeout(
      registrationReady,
      2_000,
      'registration did not reach the commit barrier',
    );
    staleSave = saveManifest(root, stale);
    releaseRegistration();
    await registration;
    await assert.rejects(staleSave, /stale|revision|conflict/i);
  } finally {
    releaseRegistration();
    fs.promises.rename = originalRename;
    syncBuiltinESMExports();
    await Promise.allSettled([registration, staleSave].filter(Boolean));
  }

  assert.equal(
    Object.hasOwn((await loadManifest(root)).artifacts, 'ARCH-ORD-312'),
    true,
  );
});

test('does not steal a healthy lock whose metadata write pauses past 100ms', async (t) => {
  const root = await project(t);
  await initProject(root, 'orders');
  const firstArtifact = await writeArtifact(root, 'slow-lock.md', 'ARCH-ORD-321');
  const secondArtifact = await writeArtifact(root, 'waiter.md', 'ARCH-ORD-322');
  const lockPath = path.join(controlDir(root), 'manifest.lock');

  const originalOpen = fs.promises.open;
  let releaseMetadataWrite;
  const metadataWriteMayProceed = new Promise((resolve) => {
    releaseMetadataWrite = resolve;
  });
  let signalLockOpened;
  const lockOpened = new Promise((resolve) => {
    signalLockOpened = resolve;
  });
  let pausedFirstLock = false;
  fs.promises.open = async (target, flags, ...rest) => {
    const handle = await originalOpen(target, flags, ...rest);
    if (
      !pausedFirstLock
      && path.basename(String(target)) === 'manifest.lock'
      && flags === 'wx'
    ) {
      pausedFirstLock = true;
      signalLockOpened();
      return new Proxy(handle, {
        get(fileHandle, property) {
          if (property === 'write') {
            return async (...arguments_) => {
              await metadataWriteMayProceed;
              return fileHandle.write(...arguments_);
            };
          }
          const value = Reflect.get(fileHandle, property, fileHandle);
          return typeof value === 'function' ? value.bind(fileHandle) : value;
        },
      });
    }
    return handle;
  };
  syncBuiltinESMExports();

  let firstRegistration;
  let secondRegistration;
  let initialIdentity;
  let identityAfterPause;
  try {
    firstRegistration = registerArtifact(root, firstArtifact);
    await lockOpened;
    initialIdentity = await fs.promises.lstat(lockPath);
    secondRegistration = registerArtifact(root, secondArtifact);
    await wait(300);
    identityAfterPause = await fs.promises.lstat(lockPath).catch(() => undefined);
  } finally {
    releaseMetadataWrite();
    fs.promises.open = originalOpen;
    syncBuiltinESMExports();
  }

  const results = await Promise.allSettled([
    firstRegistration,
    secondRegistration,
  ]);
  assert.equal(identityAfterPause?.dev, initialIdentity.dev);
  assert.equal(identityAfterPause?.ino, initialIdentity.ino);
  assert.deepEqual(
    results.map((result) => result.status),
    ['fulfilled', 'fulfilled'],
  );
  assert.deepEqual(
    Object.keys((await loadManifest(root)).artifacts).sort(),
    ['ARCH-ORD-321', 'ARCH-ORD-322'],
  );
});

test('idempotent registration preserves mutable workflow state and audit history', async (t) => {
  const root = await project(t);
  await initProject(root, 'orders');
  const artifact = await writeArtifact(
    root,
    'ARCH-ORD-401.md',
    'ARCH-ORD-401',
    { status: 'ready' },
  );
  await registerArtifact(root, artifact);

  const advanced = await loadManifest(root);
  const contentHash = advanced.artifacts['ARCH-ORD-401'].content_hash;
  advanced.artifacts['ARCH-ORD-401'].status = 'completed';
  advanced.invalidations.push({
    source: 'ARCH-ORD-401',
    reason: 'historical audit record',
    affected: [],
  });
  await saveManifest(root, advanced);

  await registerArtifact(root, artifact);
  const registered = await loadManifest(root);
  assert.equal(registered.artifacts['ARCH-ORD-401'].content_hash, contentHash);
  assert.equal(registered.artifacts['ARCH-ORD-401'].status, 'completed');
  assert.deepEqual(registered.invalidations, advanced.invalidations);
});

test('changed registration replaces the source revision and transitively stales only reverse dependents', async (t) => {
  const root = await project(t);
  await initProject(root, 'orders');
  const design = await writeArtifact(
    root,
    'DLD-ORD-401.md',
    'DLD-ORD-401',
    { artifact_type: 'detailed-design', status: 'ready' },
  );
  const testSpec = await writeArtifact(
    root,
    'TEST-ORD-401.md',
    'TEST-ORD-401',
    {
      artifact_type: 'test-spec',
      status: 'ready',
      depends_on: ['DLD-ORD-401'],
    },
  );
  const task = await writeArtifact(
    root,
    'TASK-ORD-401.md',
    'TASK-ORD-401',
    {
      artifact_type: 'task',
      status: 'ready',
      depends_on: ['TEST-ORD-401'],
    },
  );
  for (const file of [design, testSpec, task]) {
    await registerArtifact(root, file);
  }

  const approved = await loadManifest(root);
  const priorHash = approved.artifacts['DLD-ORD-401'].content_hash;
  approved.artifacts['DLD-ORD-401'].status = 'approved';
  approved.artifacts['TASK-ORD-401'].status = 'in-progress';
  approved.execution_state.active_tasks = ['TASK-ORD-401'];
  approved.approvals.push({
    artifact_id: 'DLD-ORD-401',
    approved_by: 'unit-test',
    reason: 'approve the old revision',
    content_hash: priorHash,
  });
  await saveManifest(root, approved);

  await writeFile(design, artifactSource(
    'DLD-ORD-401',
    'changed registered revision',
    { artifact_type: 'detailed-design', status: 'ready' },
  ));
  await registerArtifact(root, design);

  const registered = await loadManifest(root);
  assert.notEqual(
    registered.artifacts['DLD-ORD-401'].content_hash,
    priorHash,
  );
  assert.equal(registered.artifacts['DLD-ORD-401'].status, 'ready');
  assert.equal(registered.artifacts['TEST-ORD-401'].status, 'stale');
  assert.equal(registered.artifacts['TASK-ORD-401'].status, 'stale');
  assert.deepEqual(registered.execution_state, {
    active_tasks: [],
    completed_tasks: [],
  });
  assert.deepEqual(registered.approvals, approved.approvals);
  assert.notEqual(
    registered.approvals[0].content_hash,
    registered.artifacts['DLD-ORD-401'].content_hash,
  );
  assert.deepEqual(registered.invalidations.at(-1), {
    source: 'DLD-ORD-401',
    reason: 'registered content hash changed',
    affected: ['TASK-ORD-401', 'TEST-ORD-401'],
  });
});

test('changed registration save failure preserves the previous Manifest bytes', async (t) => {
  const root = await project(t);
  await initProject(root, 'orders');
  const design = await writeArtifact(
    root,
    'DLD-ORD-402.md',
    'DLD-ORD-402',
    { artifact_type: 'detailed-design', status: 'ready' },
  );
  const task = await writeArtifact(
    root,
    'TASK-ORD-402.md',
    'TASK-ORD-402',
    {
      artifact_type: 'task',
      status: 'ready',
      depends_on: ['DLD-ORD-402'],
    },
  );
  await registerArtifact(root, design);
  await registerArtifact(root, task);
  const before = await readFile(manifestPath(root));

  await writeFile(design, artifactSource(
    'DLD-ORD-402',
    'changed before failed commit',
    { artifact_type: 'detailed-design', status: 'ready' },
  ));
  const originalRename = fs.promises.rename;
  fs.promises.rename = async (source, destination, ...rest) => {
    if (
      path.basename(String(source)).startsWith('.manifest.json.')
      && path.basename(String(destination)) === 'manifest.json'
    ) {
      throw new Error('injected changed-registration save failure');
    }
    return originalRename(source, destination, ...rest);
  };
  syncBuiltinESMExports();
  try {
    await assert.rejects(
      () => registerArtifact(root, design),
      /injected changed-registration save failure/i,
    );
  } finally {
    fs.promises.rename = originalRename;
    syncBuiltinESMExports();
  }

  assert.deepEqual(await readFile(manifestPath(root)), before);
});

test('changed registration snapshot failure preserves the previous Manifest bytes', async (t) => {
  const root = await project(t);
  await initProject(root, 'orders');
  const design = await writeArtifact(
    root,
    'DLD-ORD-403.md',
    'DLD-ORD-403',
    { artifact_type: 'detailed-design', status: 'ready' },
  );
  const task = await writeArtifact(
    root,
    'TASK-ORD-403.md',
    'TASK-ORD-403',
    {
      artifact_type: 'task',
      status: 'ready',
      depends_on: ['DLD-ORD-403'],
    },
  );
  await registerArtifact(root, design);
  await registerArtifact(root, task);
  const before = await readFile(manifestPath(root));

  await writeFile(design, artifactSource(
    'DLD-ORD-403',
    'candidate changed revision',
    { artifact_type: 'detailed-design', status: 'ready' },
  ));
  await assert.rejects(
    () => registerArtifact(root, design, {
      afterRead: async () => writeFile(design, artifactSource(
        'DLD-ORD-403',
        'raced changed revision',
        { artifact_type: 'detailed-design', status: 'ready' },
      )),
    }),
    /changed|snapshot|stable/i,
  );
  assert.deepEqual(await readFile(manifestPath(root)), before);
});

test('generic registration cannot revise Task lifecycle state or revive a superseded Task', async (t) => {
  for (const [priorStatus, candidateStatus] of [
    ['ready', 'delivered'],
    ['superseded', 'ready'],
  ]) {
    await t.test(`${priorStatus} -> ${candidateStatus}`, async (t) => {
      const root = await project(t);
      await initProject(root, 'orders');
      const task = await writeArtifact(
        root,
        'TASK-ORD-404.md',
        'TASK-ORD-404',
        { artifact_type: 'task', status: 'ready' },
      );
      await registerArtifact(root, task);
      if (priorStatus !== 'ready') {
        const manifest = await loadManifest(root);
        manifest.artifacts['TASK-ORD-404'].status = priorStatus;
        await saveManifest(root, manifest);
      }
      const before = await readFile(manifestPath(root));
      await writeFile(task, artifactSource(
        'TASK-ORD-404',
        `attempt ${priorStatus} to ${candidateStatus}`,
        { artifact_type: 'task', status: candidateStatus },
      ));

      await assert.rejects(
        () => registerArtifact(root, task),
        /Task.*(?:materialize|revision|register)/i,
      );
      assert.deepEqual(await readFile(manifestPath(root)), before);
      const current = await loadManifest(root);
      assert.equal(current.artifacts['TASK-ORD-404'].status, priorStatus);
      assert.deepEqual(current.execution_state, {
        active_tasks: [],
        completed_tasks: [],
      });
    });
  }
});

test('changed registration cannot change an existing artifact type', async (t) => {
  const root = await project(t);
  await initProject(root, 'orders');
  const artifact = await writeArtifact(
    root,
    'ARCH-ORD-405.md',
    'ARCH-ORD-405',
    { artifact_type: 'architecture', status: 'ready' },
  );
  await registerArtifact(root, artifact);
  const before = await readFile(manifestPath(root));
  await writeFile(artifact, artifactSource(
    'ARCH-ORD-405',
    'attempt type replacement',
    { artifact_type: 'task', status: 'ready' },
  ));

  await assert.rejects(
    () => registerArtifact(root, artifact),
    /artifact_type.*(?:change|existing)|type.*immutable/i,
  );
  assert.deepEqual(await readFile(manifestPath(root)), before);
  assert.equal(
    (await loadManifest(root)).artifacts['ARCH-ORD-405'].artifact_type,
    'architecture',
  );
});

test('same-hash registration rejects immutable Manifest drift instead of preserving it', async (t) => {
  const root = await project(t);
  await initProject(root, 'orders');
  const artifact = await writeArtifact(
    root,
    'ARCH-ORD-406.md',
    'ARCH-ORD-406',
    { artifact_type: 'architecture', status: 'ready' },
  );
  await registerArtifact(root, artifact);
  const drifted = await loadManifest(root);
  drifted.artifacts['ARCH-ORD-406'].depends_on = ['REQ-GHOST-406'];
  await saveManifest(root, drifted);
  const before = await readFile(manifestPath(root));

  await assert.rejects(
    () => registerArtifact(root, artifact),
    /immutable|depends_on|frontmatter.*Manifest/i,
  );
  assert.deepEqual(await readFile(manifestPath(root)), before);
});
