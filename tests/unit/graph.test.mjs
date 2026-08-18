import assert from 'node:assert/strict';
import test from 'node:test';

import {
  approveArtifact,
  coverage,
  diagnoseManifest,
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

function deepFreeze(value, seen = new Set()) {
  if (value === null || typeof value !== 'object' || seen.has(value)) {
    return value;
  }
  seen.add(value);
  for (const key of Reflect.ownKeys(value)) deepFreeze(value[key], seen);
  return Object.freeze(value);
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

function addApprovedIncrement(manifest) {
  manifest.artifacts['INT-SYS-001'] = node(
    'INT-SYS-001',
    'increment-intent',
    'approval-required',
  );
  manifest.artifacts['DSN-SYS-001'] = node(
    'DSN-SYS-001',
    'increment-design',
    'approval-required',
    {
      depends_on: ['INT-SYS-001'],
    },
  );
  approveArtifact(manifest, 'INT-SYS-001', 'reviewer', 'test approval');
  approveArtifact(manifest, 'DSN-SYS-001', 'reviewer', 'test approval');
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

test('fails closed on incorrectly typed coverage links', () => {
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

  assert.throws(
    () => coverage(manifest),
    /Coverage relation type is incompatible/,
  );

  manifest.workflow_state = 'DELIVERED';
  const errors = validateManifest(manifest).join('\n');
  assert.match(
    errors,
    /REQ-SYS-001 verified_by TEST-WRONG-001 must reference test-spec/,
  );
  assert.match(
    errors,
    /REQ-SYS-001 implemented_by TASK-WRONG-001 must reference task/,
  );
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

test('Task blocked_reason is present exactly when status is blocked', () => {
  for (const [status, blockedReason] of [
    ['blocked', undefined],
    ['blocked', '   '],
    ['ready', 'stale reason must not survive'],
  ]) {
    const manifest = newManifest('task-block-reason');
    const task = node('TASK-BLOCK-001', 'task', status);
    if (blockedReason !== undefined) task.blocked_reason = blockedReason;
    manifest.artifacts[task.artifact_id] = task;
    const diagnostics = diagnoseManifest(manifest);
    assert.ok(diagnostics.some((diagnostic) => (
      diagnostic.code === 'TASK_BLOCK_REASON_INVALID'
      && diagnostic.blocking === true
    )));
  }

  const valid = newManifest('task-block-reason-valid');
  valid.artifacts['TASK-BLOCK-001'] = {
    ...node('TASK-BLOCK-001', 'task', 'blocked'),
    blocked_reason: 'Reproducible external dependency failure',
  };
  assert.equal(
    diagnoseManifest(valid).some(
      ({ code }) => code === 'TASK_BLOCK_REASON_INVALID',
    ),
    false,
  );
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

// -- Task 5: gate wiring for increment-intent / increment-design --------

test('gates increment-intent and increment-design through the same approve/status matrix as requirements/architecture', () => {
  const nonApprovableStatuses = [...ARTIFACT_STATUSES].filter(
    (status) => !['draft', 'approval-required'].includes(status),
  );

  for (const [type, id] of [
    ['increment-intent', 'INT-SYS-001'],
    ['increment-design', 'DSN-SYS-001'],
  ]) {
    for (const startStatus of ['draft', 'approval-required']) {
      const manifest = newManifest('orders');
      manifest.artifacts[id] = node(id, type, startStatus);
      const approved = approveArtifact(
        manifest,
        id,
        'reviewer',
        'test approval',
      );
      assert.equal(approved.status, 'approved', `${type} from ${startStatus}`);
      assert.equal(
        manifest.approvals.length,
        1,
        `${type} from ${startStatus}`,
      );
      assert.equal(manifest.approvals[0].artifact_id, id);
    }

    for (const blockedStatus of nonApprovableStatuses) {
      const manifest = newManifest('orders');
      manifest.artifacts[id] = node(id, type, blockedStatus);
      assert.throws(
        () => approveArtifact(manifest, id, 'reviewer', 'test approval'),
        /cannot be approved from status/,
        `${type} from ${blockedStatus}`,
      );
    }
  }

  const manifest = newManifest('orders');
  manifest.artifacts['TASK-SYS-001'] = node('TASK-SYS-001', 'task', 'draft');
  assert.throws(
    () => approveArtifact(manifest, 'TASK-SYS-001', 'reviewer', 'test approval'),
    /Only requirements, architecture, increment-intent, and increment-design/,
  );
});

test('requires current hash-bound approval records for increment gates', () => {
  const manual = newManifest('orders');
  manual.artifacts['INT-SYS-001'] = node(
    'INT-SYS-001',
    'increment-intent',
    'approved',
  );
  assert.match(
    validateManifest(manual).join('\n'),
    /INT-SYS-001 approved status requires a current approval/,
  );

  const approved = newManifest('orders');
  addApprovedIncrement(approved);
  approved.artifacts['TASK-SYS-001'] = node('TASK-SYS-001', 'task', 'ready', {
    depends_on: ['INT-SYS-001', 'DSN-SYS-001'],
  });

  assert.deepEqual(validateManifest(approved), []);
  assert.deepEqual(
    readyTasks(approved).map((item) => item.artifact_id),
    ['TASK-SYS-001'],
  );

  approved.artifacts['INT-SYS-001'].content_hash =
    `sha256:${'b'.repeat(64)}`;
  assert.match(
    validateManifest(approved).join('\n'),
    /INT-SYS-001.*current approval|INT-SYS-001.*content_hash/,
  );
  assert.deepEqual(readyTasks(approved), []);
});

test('enforces approvals and returns only executable ready tasks on the increment light track', () => {
  const manifest = newManifest('orders');
  manifest.artifacts['INT-SYS-001'] = node(
    'INT-SYS-001',
    'increment-intent',
    'approval-required',
  );
  manifest.artifacts['DSN-SYS-001'] = node(
    'DSN-SYS-001',
    'increment-design',
    'approval-required',
    {
      depends_on: ['INT-SYS-001'],
    },
  );
  manifest.artifacts['TASK-SYS-001'] = node('TASK-SYS-001', 'task', 'ready', {
    depends_on: ['INT-SYS-001', 'DSN-SYS-001'],
  });

  assert.deepEqual(readyTasks(manifest), []);
  approveArtifact(manifest, 'INT-SYS-001', 'user', 'test approval');
  assert.deepEqual(readyTasks(manifest), [], 'design gate still open');
  approveArtifact(manifest, 'DSN-SYS-001', 'user', 'test approval');
  assert.deepEqual(
    readyTasks(manifest).map((item) => item.artifact_id),
    ['TASK-SYS-001'],
  );
  // No requirements/architecture pair exists anywhere in this manifest -
  // proves task readiness on the light track does not depend on the
  // full-chain design-approval pair.
  assert.equal(Object.hasOwn(manifest.artifacts, 'REQ-SYS-001'), false);
  assert.equal(Object.hasOwn(manifest.artifacts, 'ARCH-SYS-001'), false);
});

test('requires directly referenced increment artifacts to have current approval', () => {
  const manifest = newManifest('orders');
  addApprovedIncrement(manifest);
  manifest.artifacts['INT-DRAFT-001'] = node(
    'INT-DRAFT-001',
    'increment-intent',
    'draft',
  );
  manifest.artifacts['DSN-MANUAL-001'] = node(
    'DSN-MANUAL-001',
    'increment-design',
    'approved',
  );
  manifest.artifacts['TASK-DRAFT-001'] = node('TASK-DRAFT-001', 'task', 'ready', {
    satisfies: ['INT-DRAFT-001'],
  });
  manifest.artifacts['TASK-MANUAL-001'] = node('TASK-MANUAL-001', 'task', 'ready', {
    supersedes: ['DSN-MANUAL-001'],
  });
  manifest.artifacts['TASK-CURRENT-001'] = node(
    'TASK-CURRENT-001',
    'task',
    'ready',
    {
      depends_on: ['INT-SYS-001', 'DSN-SYS-001'],
    },
  );

  assert.deepEqual(
    readyTasks(manifest).map((item) => item.artifact_id),
    ['TASK-CURRENT-001'],
  );
});

/*
 * The increment gate workflow_state (INTENT_APPROVAL_REQUIRED /
 * DESIGN_APPROVAL_REQUIRED) is derived on the routing path and reported on
 * the route result only - see tests/unit/router.test.mjs. diagnoseManifest
 * must never write it onto the manifest it is handed, because every check
 * inside diagnoseManifest reads the PERSISTED workflow_state: an earlier
 * revision that patched it in first suppressed WORKFLOW_STATE_INVALID and
 * silently skipped the state-gated diagnostics. The tests below pin that
 * purity and those two suppressions.
 */
test('does not write a derived increment gate workflow_state onto the manifest', () => {
  for (const build of [
    // Intent gate open.
    (manifest) => {
      manifest.artifacts['INT-SYS-001'] = node(
        'INT-SYS-001',
        'increment-intent',
        'approval-required',
      );
    },
    // Design gate open behind an approved Intent.
    (manifest) => {
      manifest.artifacts['INT-SYS-001'] = node(
        'INT-SYS-001',
        'increment-intent',
        'approved',
      );
      manifest.artifacts['DSN-SYS-001'] = node(
        'DSN-SYS-001',
        'increment-design',
        'approval-required',
        { depends_on: ['INT-SYS-001'] },
      );
    },
    // Both gates open at once.
    (manifest) => {
      manifest.artifacts['INT-SYS-001'] = node(
        'INT-SYS-001',
        'increment-intent',
        'approval-required',
      );
      manifest.artifacts['DSN-SYS-001'] = node(
        'DSN-SYS-001',
        'increment-design',
        'approval-required',
        { depends_on: ['INT-SYS-001'] },
      );
    },
    // A blocked Intent is not an open approval window either.
    (manifest) => {
      manifest.artifacts['INT-BLOCKED-001'] = node(
        'INT-BLOCKED-001',
        'increment-intent',
        'blocked',
      );
    },
    // Neither type registered.
    () => {},
    // Both gates already cleared.
    addApprovedIncrement,
  ]) {
    const manifest = newManifest('orders');
    manifest.workflow_state = 'DISCOVERY';
    build(manifest);

    diagnoseManifest(manifest);

    assert.equal(manifest.workflow_state, 'DISCOVERY');
  }
});

test('reports COVERAGE_INCOMPLETE from the persisted VERIFYING state while an increment gate is open', () => {
  const manifest = newManifest('orders');
  manifest.workflow_state = 'VERIFYING';
  manifest.artifacts['REQ-SYS-001'] = node(
    'REQ-SYS-001',
    'requirements',
    'approved',
  );
  manifest.approvals.push({
    artifact_id: 'REQ-SYS-001',
    approved_by: 'user',
    reason: 'approved',
    content_hash: manifest.artifacts['REQ-SYS-001'].content_hash,
  });
  // An open increment gate must not rewind the state the coverage check
  // reads; VERIFYING with an unverified, unimplemented requirement is
  // still incomplete coverage.
  manifest.artifacts['INT-SYS-001'] = node(
    'INT-SYS-001',
    'increment-intent',
    'approval-required',
  );

  const diagnostics = diagnoseManifest(manifest);

  assert.deepEqual(
    diagnostics
      .filter((item) => item.code === 'COVERAGE_INCOMPLETE')
      .map((item) => item.message)
      .sort(),
    [
      'all requirements must have completed tasks',
      'all requirements must have verified tests',
    ],
  );
  assert.equal(manifest.workflow_state, 'VERIFYING');
});

test('reports WORKFLOW_STATE_INVALID for a garbage persisted state while an increment gate is open', () => {
  for (const hostile of ['NOT_A_STATE', Symbol('hostile-workflow')]) {
    const manifest = newManifest('orders');
    manifest.workflow_state = hostile;
    manifest.artifacts['INT-SYS-001'] = node(
      'INT-SYS-001',
      'increment-intent',
      'approval-required',
    );

    const diagnostics = diagnoseManifest(manifest);

    assert.equal(
      diagnostics.some((item) => item.code === 'WORKFLOW_STATE_INVALID'),
      true,
      String(hostile),
    );
    assert.equal(manifest.workflow_state, hostile);
  }
});

test('diagnoses a deep-frozen manifest with an open increment gate without throwing', () => {
  const manifest = newManifest('orders');
  manifest.artifacts['INT-SYS-001'] = node(
    'INT-SYS-001',
    'increment-intent',
    'approval-required',
  );
  deepFreeze(manifest);

  assert.deepEqual(diagnoseManifest(manifest), []);
  assert.equal(manifest.workflow_state, 'DISCOVERY');
});

test('keeps the pre-existing DESIGN_APPROVAL_REQUIRED diagnostic code distinct from the gate workflow_state of the same name', () => {
  const manifest = newManifest('orders');
  manifest.workflow_state = 'DESIGN_DERIVATION';
  manifest.artifacts['REQ-SYS-001'] = node('REQ-SYS-001', 'requirements', 'draft');

  const diagnostics = diagnoseManifest(manifest);

  assert.equal(
    diagnostics.some((item) => item.code === 'DESIGN_APPROVAL_REQUIRED'),
    true,
  );
  /*
   * The route-level gate state happens to share its literal string with
   * this pre-existing diagnostic code - two unrelated concepts that must
   * not be conflated. Nothing may rewrite workflow_state here.
   */
  assert.equal(manifest.workflow_state, 'DESIGN_DERIVATION');
});

/*
 * Light-track post-gate world (Profile -> INT -> DSN -> Plan -> Task).
 *
 * A materialized light-track chain used to be rejected by two full-chain-only
 * rules in this file: a Task `satisfies` had to name a `requirements`
 * artifact (it names the Increment Intent here), and every workflow state at
 * or past DESIGN_DERIVATION demanded approved requirements + architecture
 * rather than the track's own approved pair. Track detection is the SAME
 * evidence the router uses - active increment artifacts versus the
 * full-chain-only types - and a manifest carrying both is mixed, so it keeps
 * every full-chain rule (fail closed).
 */
function lightTrackChain({
  taskStatus = 'ready',
  designStatus = 'approved',
  workflowState = 'PLAN_READY',
} = {}) {
  const manifest = newManifest('orders');
  manifest.workflow_state = workflowState;
  manifest.artifacts['PROF-SYS-001'] = node(
    'PROF-SYS-001',
    'project-profile',
    'ready',
  );
  manifest.artifacts['INT-SYS-001'] = node(
    'INT-SYS-001',
    'increment-intent',
    'approval-required',
    { depends_on: ['PROF-SYS-001'] },
  );
  approveArtifact(manifest, 'INT-SYS-001', 'reviewer', 'intent approved');
  manifest.artifacts['DSN-SYS-001'] = node(
    'DSN-SYS-001',
    'increment-design',
    'approval-required',
    { depends_on: ['PROF-SYS-001', 'INT-SYS-001'], satisfies: ['INT-SYS-001'] },
  );
  if (designStatus === 'approved') {
    approveArtifact(manifest, 'DSN-SYS-001', 'reviewer', 'design approved');
  } else {
    manifest.artifacts['DSN-SYS-001'].status = designStatus;
  }
  manifest.artifacts['PLAN-SYS-001'] = node(
    'PLAN-SYS-001',
    'execution-plan',
    'ready',
    {
      depends_on: ['PROF-SYS-001', 'INT-SYS-001', 'DSN-SYS-001'],
      satisfies: ['INT-SYS-001'],
    },
  );
  manifest.artifacts['TASK-SYS-001'] = node(
    'TASK-SYS-001',
    'task',
    taskStatus,
    {
      depends_on: [
        'PLAN-SYS-001',
        'PROF-SYS-001',
        'INT-SYS-001',
        'DSN-SYS-001',
      ],
      satisfies: ['INT-SYS-001'],
    },
  );
  return manifest;
}

test('accepts a Task satisfying an Increment Intent on the light track only', () => {
  assert.deepEqual(validateManifest(lightTrackChain()), []);

  // Full chain: the Task satisfies rule stays byte-identical.
  const fullChain = newManifest('orders');
  fullChain.workflow_state = 'PLAN_READY';
  addApprovedDesign(fullChain);
  fullChain.artifacts['INT-SYS-001'] = node(
    'INT-SYS-001',
    'increment-intent',
    'draft',
  );
  fullChain.artifacts['TASK-SYS-001'] = node('TASK-SYS-001', 'task', 'ready', {
    satisfies: ['INT-SYS-001'],
  });
  assert.match(
    validateManifest(fullChain).join('\n'),
    /TASK-SYS-001 satisfies INT-SYS-001 must reference requirements/,
  );

  /*
   * Mixed track: one active full-chain-only artifact is enough to keep every
   * full-chain rule, so the relaxation cannot be bought by registering an
   * Increment Intent next to a live requirements/architecture chain.
   */
  const mixed = lightTrackChain();
  mixed.artifacts['TEST-SYS-001'] = node('TEST-SYS-001', 'test-spec', 'ready');
  assert.match(
    validateManifest(mixed).join('\n'),
    /TASK-SYS-001 satisfies INT-SYS-001 must reference requirements/,
  );
});

test('gates design derivation on the increment pair on the light track', () => {
  const unapproved = lightTrackChain({ designStatus: 'draft' });

  const messages = validateManifest(unapproved).join('\n');
  assert.match(
    messages,
    /increment-design approval is required before design derivation/,
  );
  assert.doesNotMatch(messages, /requirements approval is required/);
  assert.doesNotMatch(messages, /architecture approval is required/);

  // Both increment approvals current: no design-derivation diagnostic at all.
  assert.deepEqual(
    diagnoseManifest(lightTrackChain())
      .filter((item) => item.code === 'DESIGN_APPROVAL_REQUIRED'),
    [],
  );

  // A light-track Intent whose approval record no longer binds its content
  // hash is not an approval.
  const drifted = lightTrackChain();
  drifted.artifacts['INT-SYS-001'].content_hash = `sha256:${'b'.repeat(64)}`;
  assert.match(
    validateManifest(drifted).join('\n'),
    /increment-intent approval is required before design derivation/,
  );

  // Full chain and mixed manifests keep demanding requirements + architecture.
  const fullChain = newManifest('orders');
  fullChain.workflow_state = 'DESIGN_DERIVATION';
  fullChain.artifacts['REQ-SYS-001'] = node(
    'REQ-SYS-001',
    'requirements',
    'draft',
  );
  const fullChainMessages = validateManifest(fullChain).join('\n');
  assert.match(fullChainMessages, /requirements approval is required/);
  assert.match(fullChainMessages, /architecture approval is required/);

  const mixed = lightTrackChain({ designStatus: 'draft' });
  mixed.artifacts['REQ-SYS-001'] = node('REQ-SYS-001', 'requirements', 'draft');
  const mixedMessages = validateManifest(mixed).join('\n');
  assert.match(mixedMessages, /requirements approval is required/);
  assert.match(mixedMessages, /architecture approval is required/);
  assert.doesNotMatch(
    mixedMessages,
    /increment-\w+ approval is required/,
  );
});

/*
 * RED/GREEN pair, found auditing this invariant against a real
 * finalized (not merely hypothetical) light-track manifest: once
 * finalizeDelivery marks the light track's own Increment Design 'verified'
 * (settled decision - the DSN plays both a gated-design role, tested above,
 * and this track's coverage_tests/verification-authority role, the
 * structural analog of the Test Spec), this same design-derivation
 * invariant used to go permanently unsatisfiable. 'verified' is never
 * 'approved', so no node of type increment-design ever counted as
 * currently approved again after a delivery, and
 * validateManifest/diagnoseManifest reported DESIGN_APPROVAL_REQUIRED
 * forever after - reproduced here (temporarily reverting the fix to
 * confirm) before being fixed by teaching designApprovalPresent to also
 * accept the track's own coverage_tests type at 'verified', backed by the
 * same hash-bound approval record 'approved' already required. The full
 * chain is unaffected by construction: its design_approvals pair
 * (requirements, architecture) never includes its own coverage_tests type
 * (test-spec), so it never reaches this branch at all.
 */
test('a verified Increment Design still satisfies the design-derivation approval invariant', () => {
  const manifest = lightTrackChain({
    designStatus: 'approved',
    taskStatus: 'completed',
    workflowState: 'DELIVERED',
  });
  // Mirrors finalizeDelivery's own mutation (lib/delivery-transaction.mjs:441):
  // only .status changes; the approval record already on file, bound to the
  // same content_hash, is untouched.
  manifest.artifacts['DSN-SYS-001'].status = 'verified';

  assert.deepEqual(
    diagnoseManifest(manifest)
      .filter((item) => item.code === 'DESIGN_APPROVAL_REQUIRED'),
    [],
  );
  assert.deepEqual(validateManifest(manifest), []);

  /*
   * Negative guard: a 'verified' status alone is not enough. A Design that
   * was never actually approved (no matching record in the approval
   * ledger) still fails the invariant - verification does not manufacture
   * an approval, it only survives one that already existed.
   */
  const neverApproved = lightTrackChain({
    designStatus: 'draft',
    taskStatus: 'completed',
    workflowState: 'DELIVERED',
  });
  neverApproved.artifacts['DSN-SYS-001'].status = 'verified';
  assert.match(
    validateManifest(neverApproved).join('\n'),
    /increment-design approval is required before design derivation/,
  );
});

test('reports light-track coverage over Increment Intent domains', () => {
  assert.deepEqual(coverage(lightTrackChain()), {
    requirements: 1,
    with_tests: 1,
    with_tasks: 1,
    verified: 0,
    implemented: 0,
  });

  const completed = lightTrackChain({ taskStatus: 'completed' });
  completed.artifacts['DSN-SYS-001'].status = 'verified';
  assert.deepEqual(coverage(completed), {
    requirements: 1,
    with_tests: 1,
    with_tasks: 1,
    verified: 1,
    implemented: 1,
  });

  // An Intent with no Design binding and no Task is an uncovered domain.
  const uncovered = lightTrackChain();
  uncovered.artifacts['INT-BARE-001'] = node(
    'INT-BARE-001',
    'increment-intent',
    'approval-required',
  );
  approveArtifact(uncovered, 'INT-BARE-001', 'reviewer', 'second intent');
  assert.deepEqual(coverage(uncovered), {
    requirements: 2,
    with_tests: 1,
    with_tasks: 1,
    verified: 0,
    implemented: 0,
  });

  // Superseded Intents leave the domain set; forward verified_by/implemented_by
  // links count exactly like the full chain's.
  const forward = lightTrackChain();
  forward.artifacts['INT-SYS-001'].verified_by = ['DSN-SYS-001'];
  forward.artifacts['INT-SYS-001'].implemented_by = ['TASK-SYS-001'];
  forward.artifacts['INT-OLD-001'] = node(
    'INT-OLD-001',
    'increment-intent',
    'superseded',
  );
  assert.deepEqual(coverage(forward), {
    requirements: 1,
    with_tests: 1,
    with_tasks: 1,
    verified: 0,
    implemented: 0,
  });

  /*
   * A mixed manifest keeps counting requirements domains: the light-track
   * projection is never mixed in, so a live full chain cannot be reported as
   * covered by increment artifacts it never bound.
   */
  const mixed = lightTrackChain();
  mixed.artifacts['REQ-SYS-001'] = node('REQ-SYS-001', 'requirements', 'draft');
  mixed.artifacts['TASK-SYS-001'].satisfies = [];
  assert.deepEqual(coverage(mixed), {
    requirements: 1,
    with_tests: 0,
    with_tasks: 0,
    verified: 0,
    implemented: 0,
  });
});

/*
 * A brownfield repository is exactly where the light track lives, so its
 * manifest legitimately carries superseded full-chain history: an old
 * Requirement, the Test Spec that verified it, and the Task that implemented
 * it. Those relations were valid under the rules of their own era and must
 * not be re-judged by the light track's rules - re-judging them made
 * `validate` fail and `coverage()` throw outright on the very projects this
 * track serves.
 */
function withSupersededFullChainHistory(manifest) {
  manifest.artifacts['REQ-OLD-001'] = node(
    'REQ-OLD-001',
    'requirements',
    'superseded',
    {
      verified_by: ['TEST-OLD-001'],
      implemented_by: ['TASK-OLD-001'],
    },
  );
  manifest.artifacts['TEST-OLD-001'] = node(
    'TEST-OLD-001',
    'test-spec',
    'superseded',
    { satisfies: ['REQ-OLD-001'] },
  );
  manifest.artifacts['TASK-OLD-001'] = node(
    'TASK-OLD-001',
    'task',
    'superseded',
    { satisfies: ['REQ-OLD-001'] },
  );
  return manifest;
}

test('keeps superseded full-chain history out of the light track rules', () => {
  const manifest = withSupersededFullChainHistory(lightTrackChain());

  assert.deepEqual(validateManifest(manifest), []);
  assert.deepEqual(coverage(manifest), {
    requirements: 1,
    with_tests: 1,
    with_tasks: 1,
    verified: 0,
    implemented: 0,
  });

  /*
   * Full-chain control: a superseded source is still judged there, byte for
   * byte as before - the relaxation is the light track's alone.
   */
  const fullChain = newManifest('orders');
  fullChain.workflow_state = 'PLAN_READY';
  addApprovedDesign(fullChain);
  fullChain.artifacts['PROF-SYS-001'] = node(
    'PROF-SYS-001',
    'project-profile',
    'ready',
  );
  fullChain.artifacts['TEST-OLD-001'] = node(
    'TEST-OLD-001',
    'test-spec',
    'superseded',
    { satisfies: ['PROF-SYS-001'] },
  );
  fullChain.artifacts['TASK-OLD-001'] = node(
    'TASK-OLD-001',
    'task',
    'superseded',
    { satisfies: ['PROF-SYS-001'] },
  );
  const fullChainErrors = validateManifest(fullChain).join('\n');
  assert.match(
    fullChainErrors,
    /TEST-OLD-001 satisfies PROF-SYS-001 must reference requirements/,
  );
  assert.match(
    fullChainErrors,
    /TASK-OLD-001 satisfies PROF-SYS-001 must reference requirements/,
  );
  assert.throws(
    () => coverage(fullChain),
    /Coverage relation type is incompatible/,
  );
});

/*
 * The light track's relation topology is the one its own materialization
 * emits: the Increment Design satisfies the Intent, the Tasks materialized
 * from its red bindings satisfy the Intent, and coverage reads the Intent's
 * forward links as Design (verification) and Task (implementation). Anything
 * else is a graph no light-track pipeline produces, and must be rejected
 * rather than pass silently on a relaxed track.
 */
test('rejects light-track coverage links that diverge from the track topology', () => {
  const intentVerifiedByTask = lightTrackChain();
  intentVerifiedByTask.artifacts['INT-SYS-001'].verified_by = ['TASK-SYS-001'];
  assert.match(
    validateManifest(intentVerifiedByTask).join('\n'),
    /INT-SYS-001 verified_by TASK-SYS-001 must reference increment-design/,
  );

  const intentImplementedByDesign = lightTrackChain();
  intentImplementedByDesign.artifacts['INT-SYS-001'].implemented_by = [
    'DSN-SYS-001',
  ];
  assert.match(
    validateManifest(intentImplementedByDesign).join('\n'),
    /INT-SYS-001 implemented_by DSN-SYS-001 must reference task/,
  );

  const designSatisfiesProfile = lightTrackChain();
  designSatisfiesProfile.artifacts['DSN-SYS-001'].satisfies = ['PROF-SYS-001'];
  assert.match(
    validateManifest(designSatisfiesProfile).join('\n'),
    /DSN-SYS-001 satisfies PROF-SYS-001 must reference increment-intent/,
  );

  // The topology materialization actually emits stays clean, including the
  // Task's verified_by pointing at the Design that bound its RED.
  const emitted = lightTrackChain();
  emitted.artifacts['TASK-SYS-001'].verified_by = ['DSN-SYS-001'];
  assert.deepEqual(validateManifest(emitted), []);

  /*
   * Full-chain control: the same three arms keep naming the full chain's own
   * types, so nothing above is buyable by a full-chain manifest.
   */
  const fullChain = newManifest('orders');
  fullChain.workflow_state = 'PLAN_READY';
  addApprovedDesign(fullChain);
  fullChain.artifacts['REQ-SYS-001'].verified_by = ['TASK-WRONG-001'];
  fullChain.artifacts['REQ-SYS-001'].implemented_by = ['TEST-WRONG-001'];
  fullChain.artifacts['TASK-WRONG-001'] = node(
    'TASK-WRONG-001',
    'task',
    'ready',
  );
  fullChain.artifacts['TEST-WRONG-001'] = node(
    'TEST-WRONG-001',
    'test-spec',
    'ready',
  );
  const fullChainErrors = validateManifest(fullChain).join('\n');
  assert.match(
    fullChainErrors,
    /REQ-SYS-001 verified_by TASK-WRONG-001 must reference test-spec/,
  );
  assert.match(
    fullChainErrors,
    /REQ-SYS-001 implemented_by TEST-WRONG-001 must reference task/,
  );
});

test('resolves design approvals from the same fail-closed track policy', () => {
  // Light track: its own approved pair unlocks task readiness.
  const light = lightTrackChain();
  assert.deepEqual(
    readyTasks(light).map((item) => item.artifact_id),
    ['TASK-SYS-001'],
  );

  /*
   * Mixed: an active full-chain artifact means the full chain's pair is the
   * one that must be approved, so an approved increment pair alone no longer
   * unlocks execution. Previously the two pairs were OR-ed and a live,
   * unapproved requirements chain was simply ignored.
   */
  const mixed = lightTrackChain();
  mixed.artifacts['REQ-SYS-001'] = node('REQ-SYS-001', 'requirements', 'draft');
  mixed.artifacts['TASK-SYS-001'].satisfies = [];
  assert.deepEqual(readyTasks(mixed), []);
});
