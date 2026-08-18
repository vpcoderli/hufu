import assert from 'node:assert/strict';
import test from 'node:test';

import {
  approveArtifact,
  coverage,
  invalidateArtifact,
  readyTasks,
  validateManifest,
} from '../../lib/graph.mjs';
import {
  ARTIFACT_STATUSES,
  ARTIFACT_TYPES,
  newManifest,
} from '../../lib/manifest.mjs';

function node(id, type, status, fields = {}) {
  return {
    artifact_id: id,
    artifact_type: type,
    status,
    path: `.ai-sdlc/artifacts/${id}.md`,
    content_hash: `sha256:${'a'.repeat(64)}`,
    depends_on: [],
    satisfies: [],
    verified_by: [],
    implemented_by: [],
    supersedes: [],
    ...fields,
  };
}

function addApprovedDesign(manifest) {
  manifest.artifacts['REQ-SYS-001'] = node(
    'REQ-SYS-001',
    'requirements',
    'approval-required',
  );
  manifest.artifacts['ARCH-SYS-001'] = node(
    'ARCH-SYS-001',
    'architecture',
    'approval-required',
    {
      depends_on: ['REQ-SYS-001'],
    },
  );
  approveArtifact(manifest, 'REQ-SYS-001', 'reviewer', 'test approval');
  approveArtifact(manifest, 'ARCH-SYS-001', 'reviewer', 'test approval');
}

function throwingElementArray(onRead) {
  const value = [];
  Object.defineProperty(value, '0', {
    configurable: true,
    enumerable: true,
    get() {
      onRead();
      throw new Error('element getter trap');
    },
  });
  return value;
}

test('detects missing references and dependency cycles', () => {
  const manifest = newManifest('orders');
  manifest.artifacts['REQ-A-001'] = node('REQ-A-001', 'requirements', 'draft', {
    depends_on: ['REQ-MISSING-001'],
  });
  assert.match(
    validateManifest(manifest).join('\n'),
    /missing reference REQ-MISSING-001/,
  );

  manifest.artifacts['REQ-MISSING-001'] = node(
    'REQ-MISSING-001',
    'architecture',
    'draft',
    {
      depends_on: ['REQ-A-001'],
    },
  );
  assert.match(validateManifest(manifest).join('\n'), /dependency cycle/);
});

test('propagates invalidation through every reference relation', () => {
  const manifest = newManifest('orders');
  manifest.artifacts['REQ-SYS-001'] = node(
    'REQ-SYS-001',
    'requirements',
    'approved',
  );
  manifest.artifacts['ARCH-SYS-001'] = node(
    'ARCH-SYS-001',
    'architecture',
    'approved',
    {
      depends_on: ['REQ-SYS-001'],
    },
  );
  manifest.artifacts['TEST-SYS-001'] = node(
    'TEST-SYS-001',
    'test-spec',
    'ready',
    {
      satisfies: ['REQ-SYS-001'],
      depends_on: ['ARCH-SYS-001'],
    },
  );

  const changed = invalidateArtifact(
    manifest,
    'REQ-SYS-001',
    'requirement changed',
  );

  assert.deepEqual(
    changed.sort(),
    ['ARCH-SYS-001', 'REQ-SYS-001', 'TEST-SYS-001'],
  );
  assert.equal(manifest.artifacts['TEST-SYS-001'].status, 'stale');
});

test('enforces approvals and returns only executable ready tasks', () => {
  const manifest = newManifest('orders');
  manifest.artifacts['REQ-SYS-001'] = node(
    'REQ-SYS-001',
    'requirements',
    'approval-required',
  );
  manifest.artifacts['ARCH-SYS-001'] = node(
    'ARCH-SYS-001',
    'architecture',
    'approval-required',
    {
      depends_on: ['REQ-SYS-001'],
    },
  );
  manifest.artifacts['TASK-SYS-001'] = node('TASK-SYS-001', 'task', 'ready', {
    depends_on: ['REQ-SYS-001', 'ARCH-SYS-001'],
  });

  assert.deepEqual(readyTasks(manifest), []);
  approveArtifact(manifest, 'REQ-SYS-001', 'user', 'test approval');
  approveArtifact(manifest, 'ARCH-SYS-001', 'user', 'test approval');
  assert.deepEqual(
    readyTasks(manifest).map((item) => item.artifact_id),
    ['TASK-SYS-001'],
  );
});

test('computes requirement verification and implementation coverage', () => {
  const manifest = newManifest('orders');
  manifest.artifacts['REQ-SYS-001'] = node('REQ-SYS-001', 'requirements', 'approved', {
    verified_by: ['TEST-SYS-001'],
    implemented_by: ['TASK-SYS-001'],
  });
  manifest.artifacts['TEST-SYS-001'] = node(
    'TEST-SYS-001',
    'test-spec',
    'verified',
  );
  manifest.artifacts['TASK-SYS-001'] = node(
    'TASK-SYS-001',
    'task',
    'completed',
  );

  assert.deepEqual(coverage(manifest), {
    requirements: 1,
    with_tests: 1,
    with_tasks: 1,
    verified: 1,
    implemented: 1,
  });
});

test('requires current hash-bound approval records for design gates', () => {
  const manual = newManifest('orders');
  manual.workflow_state = 'DESIGN_DERIVATION';
  manual.artifacts['REQ-SYS-001'] = node(
    'REQ-SYS-001',
    'requirements',
    'approved',
  );
  manual.artifacts['ARCH-SYS-001'] = node(
    'ARCH-SYS-001',
    'architecture',
    'approved',
    {
      depends_on: ['REQ-SYS-001'],
    },
  );
  manual.artifacts['TASK-SYS-001'] = node(
    'TASK-SYS-001',
    'task',
    'ready',
    {
      depends_on: ['REQ-SYS-001', 'ARCH-SYS-001'],
    },
  );

  const manualErrors = validateManifest(manual).join('\n');
  assert.match(manualErrors, /requirements approval is required/);
  assert.match(manualErrors, /architecture approval is required/);
  assert.deepEqual(readyTasks(manual), []);

  const approved = newManifest('orders');
  approved.workflow_state = 'DESIGN_DERIVATION';
  addApprovedDesign(approved);
  approved.artifacts['TASK-SYS-001'] = node('TASK-SYS-001', 'task', 'ready', {
    depends_on: ['REQ-SYS-001', 'ARCH-SYS-001'],
  });

  assert.deepEqual(validateManifest(approved), []);
  assert.deepEqual(
    readyTasks(approved).map((item) => item.artifact_id),
    ['TASK-SYS-001'],
  );

  approved.artifacts['REQ-SYS-001'].content_hash =
    `sha256:${'b'.repeat(64)}`;
  assert.match(
    validateManifest(approved).join('\n'),
    /REQ-SYS-001.*current approval|REQ-SYS-001.*content_hash/,
  );
  assert.deepEqual(readyTasks(approved), []);
});

test('approves only after all approval preflight checks succeed', () => {
  for (const approvedBy of ['', '   ']) {
    const manifest = newManifest('orders');
    manifest.artifacts['REQ-SYS-001'] = node(
      'REQ-SYS-001',
      'requirements',
      'approval-required',
    );

    assert.throws(
      () => approveArtifact(manifest, 'REQ-SYS-001', approvedBy),
      /approved_by.*nonempty|approved_by.*non-empty/i,
    );
    assert.equal(
      manifest.artifacts['REQ-SYS-001'].status,
      'approval-required',
    );
    assert.deepEqual(manifest.approvals, []);
  }

  const malformed = newManifest('orders');
  malformed.artifacts['REQ-SYS-001'] = node(
    'REQ-SYS-001',
    'requirements',
    'approval-required',
  );
  malformed.approvals = null;
  assert.throws(
    () => approveArtifact(malformed, 'REQ-SYS-001', 'reviewer', 'test approval'),
    /approvals.*array/i,
  );
  assert.equal(
    malformed.artifacts['REQ-SYS-001'].status,
    'approval-required',
  );

  malformed.approvals = [];
  approveArtifact(malformed, 'REQ-SYS-001', 'reviewer', 'test approval');
  assert.equal(malformed.approvals.length, 1);
  assert.throws(
    () => approveArtifact(malformed, 'REQ-SYS-001', 'reviewer', 'test approval'),
    /cannot be approved from status approved/,
  );
  assert.equal(malformed.approvals.length, 1);
});

test('approval requires a nonempty explicit reason', () => {
  const manifest = newManifest('orders');
  manifest.artifacts['REQ-SYS-001'] = node(
    'REQ-SYS-001',
    'requirements',
    'approval-required',
  );
  const before = structuredClone(manifest);
  assert.throws(
    () => approveArtifact(manifest, 'REQ-SYS-001', 'reviewer'),
    /reason/i,
  );
  assert.deepEqual(manifest, before);
  assert.throws(
    () => approveArtifact(manifest, 'REQ-SYS-001', 'reviewer', '   '),
    /reason/i,
  );
  assert.deepEqual(manifest, before);
});

test('rejects ready tasks with a missing reference in any relation', () => {
  const manifest = newManifest('orders');
  addApprovedDesign(manifest);

  for (const [index, field] of [
    'depends_on',
    'satisfies',
    'verified_by',
    'implemented_by',
    'supersedes',
  ].entries()) {
    const sequence = String(index + 1).padStart(3, '0');
    const id = `TASK-MISSING-${sequence}`;
    manifest.artifacts[id] = node(id, 'task', 'ready', {
      [field]: [`REQ-MISSING-${sequence}`],
    });
  }

  assert.deepEqual(readyTasks(manifest), []);
});

test('requires directly referenced design artifacts to have current approval', () => {
  const manifest = newManifest('orders');
  addApprovedDesign(manifest);
  manifest.artifacts['REQ-DRAFT-001'] = node(
    'REQ-DRAFT-001',
    'requirements',
    'draft',
  );
  manifest.artifacts['ARCH-MANUAL-001'] = node(
    'ARCH-MANUAL-001',
    'architecture',
    'approved',
  );
  manifest.artifacts['TASK-DRAFT-001'] = node('TASK-DRAFT-001', 'task', 'ready', {
    satisfies: ['REQ-DRAFT-001'],
  });
  manifest.artifacts['TASK-MANUAL-001'] = node('TASK-MANUAL-001', 'task', 'ready', {
    supersedes: ['ARCH-MANUAL-001'],
  });
  manifest.artifacts['TASK-CURRENT-001'] = node(
    'TASK-CURRENT-001',
    'task',
    'ready',
    {
      depends_on: ['REQ-SYS-001', 'ARCH-SYS-001'],
    },
  );

  assert.deepEqual(
    readyTasks(manifest).map((item) => item.artifact_id),
    ['TASK-CURRENT-001'],
  );
});

test('counts only correctly typed verification and implementation links', () => {
  const manifest = newManifest('orders');
  addApprovedDesign(manifest);
  manifest.artifacts['REQ-SYS-001'].verified_by = ['TEST-WRONG-001'];
  manifest.artifacts['REQ-SYS-001'].implemented_by = ['TASK-WRONG-001'];
  manifest.artifacts['TEST-WRONG-001'] = node(
    'TEST-WRONG-001',
    'task',
    'verified',
  );
  manifest.artifacts['TASK-WRONG-001'] = node(
    'TASK-WRONG-001',
    'test-spec',
    'completed',
  );

  assert.deepEqual(coverage(manifest), {
    requirements: 1,
    with_tests: 0,
    with_tasks: 0,
    verified: 0,
    implemented: 0,
  });

  manifest.workflow_state = 'DELIVERED';
  const errors = validateManifest(manifest).join('\n');
  assert.match(errors, /all requirements must have verified tests/);
  assert.match(errors, /all requirements must have completed tasks/);
});

test('keeps stale requirements in coverage and excludes superseded ones', () => {
  const manifest = newManifest('orders');
  manifest.artifacts['TEST-SYS-001'] = node(
    'TEST-SYS-001',
    'test-spec',
    'verified',
  );
  manifest.artifacts['TASK-SYS-001'] = node(
    'TASK-SYS-001',
    'task',
    'completed',
  );
  manifest.artifacts['REQ-STALE-001'] = node(
    'REQ-STALE-001',
    'requirements',
    'stale',
    {
      verified_by: ['TEST-SYS-001'],
      implemented_by: ['TASK-SYS-001'],
    },
  );
  manifest.artifacts['REQ-OLD-001'] = node(
    'REQ-OLD-001',
    'requirements',
    'superseded',
    {
      verified_by: ['TEST-SYS-001'],
      implemented_by: ['TASK-SYS-001'],
    },
  );

  assert.deepEqual(coverage(manifest), {
    requirements: 1,
    with_tests: 1,
    with_tasks: 1,
    verified: 0,
    implemented: 0,
  });
});

test('reports malformed manifest shapes deterministically without throwing', () => {
  let nullErrors;
  assert.doesNotThrow(() => {
    nullErrors = validateManifest(null);
  });
  assert.deepEqual(validateManifest(null), nullErrors);
  assert.match(nullErrors.join('\n'), /manifest.*plain object/i);

  const malformedArtifacts = newManifest('orders');
  malformedArtifacts.artifacts = [];
  assert.match(
    validateManifest(malformedArtifacts).join('\n'),
    /artifacts.*plain object/i,
  );

  const malformedNode = newManifest('orders');
  malformedNode.artifacts['REQ-A-001'] = null;
  assert.match(
    validateManifest(malformedNode).join('\n'),
    /REQ-A-001.*plain object/i,
  );

  const malformedRelations = newManifest('orders');
  malformedRelations.artifacts['REQ-A-001'] = node('REQ-A-001', 'task', 'draft', {
    depends_on: 'REQ-SYS-001',
    satisfies: [1],
    verified_by: [''],
    implemented_by: null,
    supersedes: {},
  });
  assert.deepEqual(validateManifest(malformedRelations), [
    'REQ-A-001 field depends_on must be an array of nonempty strings',
    'REQ-A-001 field satisfies must be an array of nonempty strings',
    'REQ-A-001 field verified_by must be an array of nonempty strings',
    'REQ-A-001 field implemented_by must be an array of nonempty strings',
    'REQ-A-001 field supersedes must be an array of nonempty strings',
  ]);
});

test('ignores inherited artifacts and rejects prototype-only mutation targets', () => {
  const manifest = newManifest('orders');
  const artifacts = Object.create({
    'REQ-PROTO-001': node('REQ-PROTO-001', 'task', 'draft', {
      depends_on: ['REQ-A-001'],
    }),
  });
  artifacts['REQ-A-001'] = node('REQ-A-001', 'task', 'draft', {
    depends_on: ['REQ-PROTO-001'],
  });
  manifest.artifacts = artifacts;

  const errors = validateManifest(manifest).join('\n');
  assert.match(errors, /artifacts.*plain object/i);
  assert.doesNotMatch(errors, /dependency cycle/);

  Object.defineProperty(Object.prototype, 'REQ-GHOST-001', {
    configurable: true,
    value: node('REQ-GHOST-001', 'requirements', 'approval-required'),
  });
  try {
    const clean = newManifest('orders');
    assert.throws(
      () => approveArtifact(clean, 'REQ-GHOST-001', 'reviewer', 'test approval'),
      /Unknown artifact: REQ-GHOST-001/,
    );
    assert.throws(
      () => invalidateArtifact(clean, 'REQ-GHOST-001', 'changed'),
      /Unknown artifact: REQ-GHOST-001/,
    );
  } finally {
    delete Object.prototype['REQ-GHOST-001'];
  }
});

test('keeps audit mutations atomic when logs or relations are malformed', () => {
  const badApprovals = newManifest('orders');
  badApprovals.artifacts['REQ-SYS-001'] = node(
    'REQ-SYS-001',
    'requirements',
    'approval-required',
  );
  badApprovals.approvals = [null];
  assert.throws(
    () => approveArtifact(badApprovals, 'REQ-SYS-001', 'reviewer', 'test approval'),
    /approvals.*plain object/i,
  );
  assert.equal(
    badApprovals.artifacts['REQ-SYS-001'].status,
    'approval-required',
  );
  assert.deepEqual(badApprovals.approvals, [null]);

  const badInvalidations = newManifest('orders');
  badInvalidations.artifacts['REQ-SYS-001'] = node(
    'REQ-SYS-001',
    'requirements',
    'approved',
  );
  badInvalidations.invalidations = null;
  assert.throws(
    () => invalidateArtifact(badInvalidations, 'REQ-SYS-001', 'changed'),
    /invalidations.*array/i,
  );
  assert.equal(badInvalidations.artifacts['REQ-SYS-001'].status, 'approved');

  const badRelations = newManifest('orders');
  badRelations.artifacts['REQ-SYS-001'] = node(
    'REQ-SYS-001',
    'requirements',
    'approved',
  );
  badRelations.artifacts['ARCH-SYS-001'] = node(
    'ARCH-SYS-001',
    'architecture',
    'approved',
    {
      depends_on: 'REQ-SYS-001',
    },
  );
  assert.throws(
    () => invalidateArtifact(badRelations, 'REQ-SYS-001', 'changed'),
    /ARCH-SYS-001 field depends_on.*array of nonempty strings/i,
  );
  assert.equal(badRelations.artifacts['REQ-SYS-001'].status, 'approved');
  assert.deepEqual(badRelations.invalidations, []);
});

test('validates a 12k dependency chain without recursive overflow', () => {
  const manifest = newManifest('orders');
  for (let index = 0; index < 12_000; index += 1) {
    const id = `TASK-N${index}-001`;
    manifest.artifacts[id] = node(id, 'task', 'draft', {
      depends_on: index === 0 ? [] : [`TASK-N${index - 1}-001`],
    });
  }

  assert.doesNotThrow(() => validateManifest(manifest));
  assert.deepEqual(validateManifest(manifest), []);
});

test('reports only the closed dependency-cycle segment', () => {
  const manifest = newManifest('orders');
  manifest.artifacts['TASK-A-001'] = node('TASK-A-001', 'task', 'draft', {
    depends_on: ['TASK-B-001'],
  });
  manifest.artifacts['TASK-B-001'] = node('TASK-B-001', 'task', 'draft', {
    depends_on: ['TASK-C-001'],
  });
  manifest.artifacts['TASK-C-001'] = node('TASK-C-001', 'task', 'draft', {
    depends_on: ['TASK-B-001'],
  });

  assert.match(
    validateManifest(manifest).join('\n'),
    /dependency cycle: TASK-B-001 -> TASK-C-001 -> TASK-B-001/,
  );
  assert.doesNotMatch(
    validateManifest(manifest).join('\n'),
    /dependency cycle: TASK-A-001 -> TASK-B-001 -> TASK-C-001 -> TASK-B-001/,
  );
});

test('uses immutable snapshots of artifact allowlists', () => {
  const hostileType = 'hostile-type';
  const hostileStatus = 'hostile-status';
  const hadType = ARTIFACT_TYPES.has(hostileType);
  const hadStatus = ARTIFACT_STATUSES.has(hostileStatus);
  ARTIFACT_TYPES.add(hostileType);
  ARTIFACT_STATUSES.add(hostileStatus);

  try {
    const manifest = newManifest('orders');
    manifest.artifacts['TASK-HOSTILE-001'] = node(
      'TASK-HOSTILE-001',
      hostileType,
      hostileStatus,
    );
    const errors = validateManifest(manifest).join('\n');
    assert.match(
      errors,
      /TASK-HOSTILE-001 has unknown artifact_type hostile-type/,
    );
    assert.match(
      errors,
      /TASK-HOSTILE-001 has unknown status hostile-status/,
    );
  } finally {
    if (!hadType) {
      ARTIFACT_TYPES.delete(hostileType);
    }
    if (!hadStatus) {
      ARTIFACT_STATUSES.delete(hostileStatus);
    }
  }
});

test('validates invalidation reasons and propagates once through diamonds and cycles', () => {
  const blank = newManifest('orders');
  blank.artifacts['REQ-SYS-001'] = node(
    'REQ-SYS-001',
    'requirements',
    'approved',
  );
  assert.throws(
    () => invalidateArtifact(blank, 'REQ-SYS-001', '   '),
    /reason.*nonempty|reason.*non-empty/i,
  );
  assert.equal(blank.artifacts['REQ-SYS-001'].status, 'approved');
  assert.deepEqual(blank.invalidations, []);

  const manifest = newManifest('orders');
  manifest.artifacts['REQ-SOURCE-001'] = node(
    'REQ-SOURCE-001',
    'requirements',
    'stale',
  );
  manifest.artifacts['ARCH-BRANCH-001'] = node(
    'ARCH-BRANCH-001',
    'architecture',
    'draft',
    {
      depends_on: ['REQ-SOURCE-001'],
      supersedes: ['TASK-DIAMOND-001'],
    },
  );
  manifest.artifacts['TEST-BRANCH-001'] = node(
    'TEST-BRANCH-001',
    'test-spec',
    'draft',
    {
      satisfies: ['REQ-SOURCE-001'],
    },
  );
  manifest.artifacts['TASK-DIAMOND-001'] = node(
    'TASK-DIAMOND-001',
    'task',
    'draft',
    {
      depends_on: ['ARCH-BRANCH-001'],
      verified_by: ['TEST-BRANCH-001'],
    },
  );

  const changed = invalidateArtifact(manifest, 'REQ-SOURCE-001', 'changed');

  assert.deepEqual(
    changed,
    ['ARCH-BRANCH-001', 'TEST-BRANCH-001', 'TASK-DIAMOND-001'],
  );
  assert.deepEqual(manifest.invalidations, [{
    source: 'REQ-SOURCE-001',
    reason: 'changed',
    affected: [
      'ARCH-BRANCH-001',
      'TEST-BRANCH-001',
      'TASK-DIAMOND-001',
    ],
  }]);
});

test('deduplicates and orders missing-reference errors by artifact and reference', () => {
  const manifest = newManifest('orders');
  manifest.artifacts['TASK-B-001'] = node('TASK-B-001', 'task', 'draft', {
    depends_on: ['REQ-ZETA-001', 'REQ-ZETA-001'],
    satisfies: ['REQ-ZETA-001'],
  });
  manifest.artifacts['TASK-A-001'] = node('TASK-A-001', 'task', 'draft', {
    depends_on: ['REQ-ZETA-001', 'REQ-ALPHA-001', 'REQ-ZETA-001'],
    implemented_by: ['REQ-ALPHA-001'],
  });

  const missingErrors = validateManifest(manifest).filter(
    (error) => error.includes('missing reference'),
  );
  assert.deepEqual(missingErrors, [
    'TASK-A-001 has missing reference REQ-ALPHA-001',
    'TASK-A-001 has missing reference REQ-ZETA-001',
    'TASK-B-001 has missing reference REQ-ZETA-001',
  ]);
});

test('rejects ready tasks whose referenced nodes fail closed validation', () => {
  const manifest = newManifest('orders');
  addApprovedDesign(manifest);
  manifest.artifacts['TASK-NULL-001'] = null;
  manifest.artifacts['TASK-MISMATCH-001'] = node(
    'TASK-OTHER-001',
    'task',
    'completed',
  );
  manifest.artifacts['TASK-TYPE-001'] = node(
    'TASK-TYPE-001',
    'hostile-type',
    'completed',
  );
  manifest.artifacts['TASK-STATUS-001'] = node(
    'TASK-STATUS-001',
    'task',
    'hostile-status',
  );
  manifest.artifacts['TASK-RELATION-001'] = node(
    'TASK-RELATION-001',
    'task',
    'completed',
    {
      depends_on: 'REQ-SYS-001',
    },
  );

  for (const target of [
    'TASK-NULL-001',
    'TASK-MISMATCH-001',
    'TASK-TYPE-001',
    'TASK-STATUS-001',
    'TASK-RELATION-001',
  ]) {
    const taskId = `TASK-REF${target.split('-')[1]}-001`;
    manifest.artifacts[taskId] = node(taskId, 'task', 'ready', {
      satisfies: [target],
    });
  }

  assert.deepEqual(readyTasks(manifest), []);
});

test('requires approval and invalidation audit fields to be own properties', () => {
  const inherited = {
    approved_by: Object.getOwnPropertyDescriptor(
      Object.prototype,
      'approved_by',
    ),
    content_hash: Object.getOwnPropertyDescriptor(
      Object.prototype,
      'content_hash',
    ),
    reason: Object.getOwnPropertyDescriptor(Object.prototype, 'reason'),
    affected: Object.getOwnPropertyDescriptor(Object.prototype, 'affected'),
  };
  const contentHash = `sha256:${'a'.repeat(64)}`;
  Object.defineProperties(Object.prototype, {
    approved_by: {
      configurable: true,
      value: 'prototype-reviewer',
    },
    content_hash: {
      configurable: true,
      value: contentHash,
    },
    reason: {
      configurable: true,
      value: 'prototype-reason',
    },
    affected: {
      configurable: true,
      value: [],
    },
  });

  try {
    const manifest = newManifest('orders');
    manifest.workflow_state = 'DESIGN_DERIVATION';
    manifest.artifacts['REQ-SYS-001'] = node(
      'REQ-SYS-001',
      'requirements',
      'approved',
    );
    manifest.artifacts['ARCH-SYS-001'] = node(
      'ARCH-SYS-001',
      'architecture',
      'approved',
      {
        depends_on: ['REQ-SYS-001'],
      },
    );
    manifest.artifacts['TASK-SYS-001'] = node(
      'TASK-SYS-001',
      'task',
      'ready',
      {
        depends_on: ['REQ-SYS-001', 'ARCH-SYS-001'],
      },
    );
    manifest.approvals = [
      { artifact_id: 'REQ-SYS-001' },
      { artifact_id: 'ARCH-SYS-001' },
    ];
    manifest.invalidations = [{ source: 'REQ-SYS-001' }];

    const errors = validateManifest(manifest).join('\n');
    assert.match(errors, /approvals\[0\].*approved_by.*own/i);
    assert.match(errors, /approvals\[0\].*content_hash.*own/i);
    assert.match(errors, /invalidations\[0\].*reason.*own/i);
    assert.match(errors, /invalidations\[0\].*affected.*own/i);
    assert.deepEqual(readyTasks(manifest), []);
  } finally {
    for (const [field, descriptor] of Object.entries(inherited)) {
      if (descriptor === undefined) {
        delete Object.prototype[field];
      } else {
        Object.defineProperty(Object.prototype, field, descriptor);
      }
    }
  }
});

test('rejects audit IDs and hashes that violate the persisted schema', () => {
  const manifest = newManifest('orders');
  manifest.approvals = [{
    artifact_id: 'not-an-id',
    approved_by: 'reviewer',
      reason: 'test approval',
    content_hash: 'not-a-hash',
  }];
  manifest.invalidations = [{
    source: 'also-not-an-id',
    reason: 'changed',
    affected: ['still-not-an-id'],
  }];

  const errors = validateManifest(manifest).join('\n');
  assert.match(errors, /approvals\[0\].*artifact_id.*invalid/i);
  assert.match(errors, /approvals\[0\].*content_hash.*invalid/i);
  assert.match(errors, /invalidations\[0\].*source.*invalid/i);
  assert.match(errors, /invalidations\[0\].*affected.*invalid/i);
  assert.doesNotMatch(
    errors,
    /not-an-id|not-a-hash|also-not-an-id|still-not-an-id/,
  );
});

test('rejects schema-shaped audit references to unregistered artifacts everywhere', () => {
  const manifest = newManifest('orders');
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

  const errors = validateManifest(manifest).join('\n');
  assert.match(
    errors,
    /approvals\[0\] artifact_id is not registered/i,
  );
  assert.match(
    errors,
    /invalidations\[0\] source is not registered/i,
  );
  assert.match(
    errors,
    /invalidations\[0\] affected contains an artifact_id that is not registered/i,
  );
  assert.doesNotMatch(
    errors,
    /REQ-GHOST-999|REQ-GHOST-998|REQ-GHOST-997/,
  );

  const readiness = newManifest('orders');
  addApprovedDesign(readiness);
  readiness.artifacts['TASK-SYS-001'] = node(
    'TASK-SYS-001',
    'task',
    'ready',
    { depends_on: ['REQ-SYS-001', 'ARCH-SYS-001'] },
  );
  readiness.approvals.push({
    artifact_id: 'REQ-GHOST-999',
    approved_by: 'reviewer',
      reason: 'test approval',
    content_hash: `sha256:${'b'.repeat(64)}`,
  });
  assert.deepEqual(readyTasks(readiness), []);

  const approval = newManifest('orders');
  approval.artifacts['REQ-SYS-006'] = node(
    'REQ-SYS-006',
    'requirements',
    'approval-required',
  );
  approval.invalidations = [{
    source: 'REQ-GHOST-998',
    reason: 'changed',
    affected: [],
  }];
  assert.throws(
    () => approveArtifact(approval, 'REQ-SYS-006', 'reviewer', 'test approval'),
    /invalidations\[0\] source is not registered/i,
  );
  assert.equal(
    approval.artifacts['REQ-SYS-006'].status,
    'approval-required',
  );
  assert.deepEqual(approval.approvals, []);
  assert.equal(approval.invalidations.length, 1);

  const invalidation = newManifest('orders');
  invalidation.artifacts['REQ-SYS-007'] = node(
    'REQ-SYS-007',
    'requirements',
    'approved',
  );
  invalidation.approvals = [{
    artifact_id: 'REQ-GHOST-999',
    approved_by: 'reviewer',
      reason: 'test approval',
    content_hash: `sha256:${'b'.repeat(64)}`,
  }];
  assert.throws(
    () => invalidateArtifact(invalidation, 'REQ-SYS-007', 'changed'),
    /approvals\[0\] artifact_id is not registered/i,
  );
  assert.equal(invalidation.artifacts['REQ-SYS-007'].status, 'approved');
  assert.deepEqual(invalidation.invalidations, []);
  assert.equal(invalidation.approvals.length, 1);
});

test('ready tasks fail closed when any approval audit record is schema-invalid', () => {
  const manifest = newManifest('orders');
  manifest.artifacts['REQ-SYS-001'] = node(
    'REQ-SYS-001',
    'requirements',
    'approval-required',
  );
  manifest.artifacts['ARCH-SYS-001'] = node(
    'ARCH-SYS-001',
    'architecture',
    'approval-required',
    { depends_on: ['REQ-SYS-001'] },
  );
  manifest.artifacts['TASK-SYS-001'] = node(
    'TASK-SYS-001',
    'task',
    'ready',
    { depends_on: ['REQ-SYS-001', 'ARCH-SYS-001'] },
  );
  approveArtifact(manifest, 'REQ-SYS-001', 'reviewer', 'test approval');
  approveArtifact(manifest, 'ARCH-SYS-001', 'reviewer', 'test approval');
  manifest.approvals.push({
    artifact_id: 'not-an-id',
    approved_by: 'reviewer',
      reason: 'test approval',
    content_hash: `sha256:${'a'.repeat(64)}`,
  });

  assert.deepEqual(readyTasks(manifest), []);
});

test('ready tasks fail closed when any invalidation audit record is schema-invalid', () => {
  const manifest = newManifest('orders');
  manifest.artifacts['REQ-SYS-001'] = node(
    'REQ-SYS-001',
    'requirements',
    'approval-required',
  );
  manifest.artifacts['ARCH-SYS-001'] = node(
    'ARCH-SYS-001',
    'architecture',
    'approval-required',
    { depends_on: ['REQ-SYS-001'] },
  );
  manifest.artifacts['TASK-SYS-001'] = node(
    'TASK-SYS-001',
    'task',
    'ready',
    { depends_on: ['REQ-SYS-001', 'ARCH-SYS-001'] },
  );
  approveArtifact(manifest, 'REQ-SYS-001', 'reviewer', 'test approval');
  approveArtifact(manifest, 'ARCH-SYS-001', 'reviewer', 'test approval');
  manifest.invalidations.push({
    source: 'not-an-id',
    reason: '   ',
    affected: ['still-not-an-id'],
  });

  assert.deepEqual(readyTasks(manifest), []);
});

test('audit mutators reject schema-invalid existing logs before mutation', () => {
  const approval = newManifest('orders');
  approval.artifacts['REQ-SYS-002'] = node(
    'REQ-SYS-002',
    'requirements',
    'approval-required',
  );
  approval.approvals = [{
    artifact_id: 'not-an-id',
    approved_by: 'reviewer',
      reason: 'test approval',
    content_hash: `sha256:${'a'.repeat(64)}`,
  }];
  assert.throws(
    () => approveArtifact(approval, 'REQ-SYS-002', 'reviewer', 'test approval'),
    /approvals\[0\].*artifact_id.*invalid/i,
  );
  assert.equal(
    approval.artifacts['REQ-SYS-002'].status,
    'approval-required',
  );
  assert.equal(approval.approvals.length, 1);

  const invalidation = newManifest('orders');
  invalidation.artifacts['REQ-SYS-003'] = node(
    'REQ-SYS-003',
    'requirements',
    'approved',
  );
  invalidation.invalidations = [{
    source: 'not-an-id',
    reason: 'changed',
    affected: ['still-not-an-id'],
  }];
  assert.throws(
    () => invalidateArtifact(invalidation, 'REQ-SYS-003', 'changed'),
    /invalidations\[0\].*(?:source|affected).*invalid/i,
  );
  assert.equal(invalidation.artifacts['REQ-SYS-003'].status, 'approved');
  assert.equal(invalidation.invalidations.length, 1);
});

test('audit mutators preflight the opposite audit log before mutation', () => {
  const approval = newManifest('orders');
  approval.artifacts['REQ-SYS-004'] = node(
    'REQ-SYS-004',
    'requirements',
    'approval-required',
  );
  approval.invalidations = [{
    source: 'not-an-id',
    reason: 'changed',
    affected: [],
  }];
  assert.throws(
    () => approveArtifact(approval, 'REQ-SYS-004', 'reviewer', 'test approval'),
    /invalidations\[0\].*source.*invalid/i,
  );
  assert.equal(
    approval.artifacts['REQ-SYS-004'].status,
    'approval-required',
  );
  assert.deepEqual(approval.approvals, []);
  assert.equal(approval.invalidations.length, 1);

  const invalidation = newManifest('orders');
  invalidation.artifacts['REQ-SYS-005'] = node(
    'REQ-SYS-005',
    'requirements',
    'approved',
  );
  invalidation.approvals = [{
    artifact_id: 'not-an-id',
    approved_by: 'reviewer',
      reason: 'test approval',
    content_hash: `sha256:${'a'.repeat(64)}`,
  }];
  assert.throws(
    () => invalidateArtifact(invalidation, 'REQ-SYS-005', 'changed'),
    /approvals\[0\].*artifact_id.*invalid/i,
  );
  assert.equal(invalidation.artifacts['REQ-SYS-005'].status, 'approved');
  assert.deepEqual(invalidation.invalidations, []);
  assert.equal(invalidation.approvals.length, 1);
});

test('describes Symbol validation values deterministically without throwing', () => {
  const workflow = newManifest('orders');
  workflow.workflow_state = Symbol('hostile-workflow');
  let workflowErrors;
  assert.doesNotThrow(() => {
    workflowErrors = validateManifest(workflow);
  });
  assert.deepEqual(validateManifest(workflow), workflowErrors);
  assert.match(
    workflowErrors.join('\n'),
    /unknown workflow_state.*Symbol.*hostile-workflow/i,
  );

  const artifact = newManifest('orders');
  artifact.artifacts['TASK-HOSTILE-001'] = node(
    'TASK-HOSTILE-001',
    Symbol('hostile-type'),
    Symbol('hostile-status'),
  );
  let artifactErrors;
  assert.doesNotThrow(() => {
    artifactErrors = validateManifest(artifact);
  });
  assert.match(
    artifactErrors.join('\n'),
    /unknown artifact_type.*Symbol.*hostile-type/i,
  );
  assert.match(
    artifactErrors.join('\n'),
    /unknown status.*Symbol.*hostile-status/i,
  );
});

test('rejects unsafe audit arrays before changing artifact state', () => {
  class ThrowingAuditArray extends Array {}
  Object.defineProperty(ThrowingAuditArray.prototype, '0', {
    configurable: true,
    set() {
      throw new Error('append trap');
    },
  });

  const approval = newManifest('orders');
  approval.artifacts['REQ-SYS-001'] = node(
    'REQ-SYS-001',
    'requirements',
    'approval-required',
  );
  approval.approvals = new ThrowingAuditArray();
  assert.throws(
    () => approveArtifact(approval, 'REQ-SYS-001', 'reviewer', 'test approval'),
    /ordinary array|append trap/i,
  );
  assert.equal(
    approval.artifacts['REQ-SYS-001'].status,
    'approval-required',
  );
  assert.equal(approval.approvals.length, 0);

  const invalidation = newManifest('orders');
  invalidation.artifacts['REQ-SYS-001'] = node(
    'REQ-SYS-001',
    'requirements',
    'approved',
  );
  invalidation.invalidations = new ThrowingAuditArray();
  assert.throws(
    () => invalidateArtifact(invalidation, 'REQ-SYS-001', 'changed'),
    /ordinary array|append trap/i,
  );
  assert.equal(invalidation.artifacts['REQ-SYS-001'].status, 'approved');
  assert.equal(invalidation.invalidations.length, 0);
});

test('requires artifact identity, type, and status to be own properties', () => {
  const inherited = {
    artifact_id: Object.getOwnPropertyDescriptor(
      Object.prototype,
      'artifact_id',
    ),
    artifact_type: Object.getOwnPropertyDescriptor(
      Object.prototype,
      'artifact_type',
    ),
    status: Object.getOwnPropertyDescriptor(Object.prototype, 'status'),
  };
  Object.defineProperties(Object.prototype, {
    artifact_id: {
      configurable: true,
      value: 'TASK-TARGET-001',
    },
    artifact_type: {
      configurable: true,
      value: 'task',
    },
    status: {
      configurable: true,
      value: 'completed',
    },
  });

  try {
    const manifest = newManifest('orders');
    addApprovedDesign(manifest);
    const target = node('TASK-TARGET-001', 'task', 'completed');
    delete target.artifact_id;
    delete target.artifact_type;
    delete target.status;
    manifest.artifacts['TASK-TARGET-001'] = target;
    manifest.artifacts['TASK-SYS-001'] = node('TASK-SYS-001', 'task', 'ready', {
      satisfies: ['TASK-TARGET-001'],
    });

    const errors = validateManifest(manifest).join('\n');
    assert.match(errors, /TASK-TARGET-001.*artifact_id.*own/i);
    assert.match(errors, /TASK-TARGET-001.*artifact_type.*own/i);
    assert.match(errors, /TASK-TARGET-001.*status.*own/i);
    assert.deepEqual(readyTasks(manifest), []);
  } finally {
    for (const [field, descriptor] of Object.entries(inherited)) {
      if (descriptor === undefined) {
        delete Object.prototype[field];
      } else {
        Object.defineProperty(Object.prototype, field, descriptor);
      }
    }
  }
});

test('reports throwing artifact accessors without invoking them', () => {
  const manifest = newManifest('orders');
  const hostile = node('TASK-HOSTILE-001', 'task', 'draft');
  Object.defineProperty(hostile, 'artifact_type', {
    enumerable: true,
    get() {
      throw new Error('getter trap');
    },
  });
  manifest.artifacts['TASK-HOSTILE-001'] = hostile;

  let errors;
  assert.doesNotThrow(() => {
    errors = validateManifest(manifest);
  });
  assert.match(
    errors.join('\n'),
    /TASK-HOSTILE-001.*artifact_type.*data property/i,
  );
});

test('validates container elements by descriptor without invoking accessors', () => {
  const reads = {
    artifact: 0,
    approval: 0,
    relation: 0,
    invalidation: 0,
    affected: 0,
  };

  const artifactManifest = newManifest('orders');
  Object.defineProperty(artifactManifest.artifacts, 'TASK-HOSTILE-001', {
    configurable: true,
    enumerable: true,
    get() {
      reads.artifact += 1;
      throw new Error('artifact getter trap');
    },
  });
  let artifactErrors;
  assert.doesNotThrow(() => {
    artifactErrors = validateManifest(artifactManifest);
  });
  assert.match(
    artifactErrors.join('\n'),
    /TASK-HOSTILE-001.*own data property/i,
  );

  const approvalManifest = newManifest('orders');
  approvalManifest.approvals = throwingElementArray(() => {
    reads.approval += 1;
  });
  let approvalErrors;
  assert.doesNotThrow(() => {
    approvalErrors = validateManifest(approvalManifest);
  });
  assert.match(
    approvalErrors.join('\n'),
    /approvals\[0\].*own data property/i,
  );

  const relationManifest = newManifest('orders');
  relationManifest.artifacts['TASK-A-001'] = node('TASK-A-001', 'task', 'draft', {
    depends_on: throwingElementArray(() => {
      reads.relation += 1;
    }),
  });
  let relationErrors;
  assert.doesNotThrow(() => {
    relationErrors = validateManifest(relationManifest);
  });
  assert.match(
    relationErrors.join('\n'),
    /TASK-A-001 field depends_on.*array of nonempty strings/i,
  );

  const invalidationManifest = newManifest('orders');
  invalidationManifest.invalidations = throwingElementArray(() => {
    reads.invalidation += 1;
  });
  let invalidationErrors;
  assert.doesNotThrow(() => {
    invalidationErrors = validateManifest(invalidationManifest);
  });
  assert.match(
    invalidationErrors.join('\n'),
    /invalidations\[0\].*own data property/i,
  );

  const affectedManifest = newManifest('orders');
  affectedManifest.invalidations = [{
    source: 'REQ-SYS-001',
    reason: 'changed',
    affected: throwingElementArray(() => {
      reads.affected += 1;
    }),
  }];
  let affectedErrors;
  assert.doesNotThrow(() => {
    affectedErrors = validateManifest(affectedManifest);
  });
  assert.match(
    affectedErrors.join('\n'),
    /invalidations\[0\].*affected.*own data properties/i,
  );

  assert.deepEqual(reads, {
    artifact: 0,
    approval: 0,
    relation: 0,
    invalidation: 0,
    affected: 0,
  });
});

test('mutators reject accessor containers without reading or changing state', () => {
  const reads = {
    artifact: 0,
    approval: 0,
    relation: 0,
    invalidation: 0,
    affected: 0,
  };

  const accessorArtifact = newManifest('orders');
  const hiddenNode = node(
    'REQ-SYS-001',
    'requirements',
    'approval-required',
  );
  Object.defineProperty(accessorArtifact.artifacts, 'REQ-SYS-001', {
    configurable: true,
    enumerable: true,
    get() {
      reads.artifact += 1;
      throw new Error('artifact getter trap');
    },
  });
  assert.throws(
    () => approveArtifact(accessorArtifact, 'REQ-SYS-001', 'reviewer', 'test approval'),
    /REQ-SYS-001.*own data property/i,
  );
  assert.equal(hiddenNode.status, 'approval-required');

  const accessorApproval = newManifest('orders');
  accessorApproval.artifacts['REQ-SYS-001'] = node(
    'REQ-SYS-001',
    'requirements',
    'approval-required',
  );
  accessorApproval.approvals = throwingElementArray(() => {
    reads.approval += 1;
  });
  assert.throws(
    () => approveArtifact(accessorApproval, 'REQ-SYS-001', 'reviewer', 'test approval'),
    /approvals\[0\].*own data property/i,
  );
  assert.equal(
    accessorApproval.artifacts['REQ-SYS-001'].status,
    'approval-required',
  );

  const accessorRelation = newManifest('orders');
  accessorRelation.artifacts['REQ-SYS-001'] = node(
    'REQ-SYS-001',
    'requirements',
    'approved',
  );
  accessorRelation.artifacts['ARCH-SYS-001'] = node(
    'ARCH-SYS-001',
    'architecture',
    'approved',
    {
      depends_on: throwingElementArray(() => {
        reads.relation += 1;
      }),
    },
  );
  assert.throws(
    () => invalidateArtifact(accessorRelation, 'REQ-SYS-001', 'changed'),
    /ARCH-SYS-001 field depends_on.*array of nonempty strings/i,
  );
  assert.equal(accessorRelation.artifacts['REQ-SYS-001'].status, 'approved');

  const accessorInvalidation = newManifest('orders');
  accessorInvalidation.artifacts['REQ-SYS-001'] = node(
    'REQ-SYS-001',
    'requirements',
    'approved',
  );
  accessorInvalidation.invalidations = throwingElementArray(() => {
    reads.invalidation += 1;
  });
  assert.throws(
    () => invalidateArtifact(
      accessorInvalidation,
      'REQ-SYS-001',
      'changed',
    ),
    /invalidations\[0\].*own data property/i,
  );
  assert.equal(
    accessorInvalidation.artifacts['REQ-SYS-001'].status,
    'approved',
  );

  const accessorAffected = newManifest('orders');
  accessorAffected.artifacts['REQ-SYS-001'] = node(
    'REQ-SYS-001',
    'requirements',
    'approved',
  );
  accessorAffected.invalidations = [{
    source: 'REQ-SYS-001',
    reason: 'older change',
    affected: throwingElementArray(() => {
      reads.affected += 1;
    }),
  }];
  assert.throws(
    () => invalidateArtifact(accessorAffected, 'REQ-SYS-001', 'changed'),
    /invalidations\[0\].*affected.*own data properties/i,
  );
  assert.equal(accessorAffected.artifacts['REQ-SYS-001'].status, 'approved');

  assert.deepEqual(reads, {
    artifact: 0,
    approval: 0,
    relation: 0,
    invalidation: 0,
    affected: 0,
  });
});
