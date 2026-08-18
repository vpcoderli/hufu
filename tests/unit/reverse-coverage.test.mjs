import assert from 'node:assert/strict';
import test from 'node:test';

import {
  approveArtifact,
  coverage,
  diagnoseManifest,
} from '../../lib/graph.mjs';
import { newManifest } from '../../lib/manifest.mjs';

const HASH = `sha256:${'a'.repeat(64)}`;

function node(id, type, status, relations = {}) {
  return {
    artifact_id: id,
    artifact_type: type,
    status,
    path: `.ai-sdlc/artifacts/${id}.md`,
    content_hash: HASH,
    depends_on: [],
    satisfies: [],
    verified_by: [],
    implemented_by: [],
    supersedes: [],
    ...relations,
  };
}

function addApprovedRequirement(manifest, id) {
  manifest.artifacts[id] = node(id, 'requirements', 'approval-required');
  approveArtifact(manifest, id, 'reviewer', 'approved exact Requirement bytes');
  return manifest.artifacts[id];
}

function assertBlockingRelationDiagnostic(manifest, messagePattern) {
  const diagnostics = diagnoseManifest(manifest);
  assert.ok(
    diagnostics.some((diagnostic) => (
      diagnostic.blocking === true
      && messagePattern.test(diagnostic.message)
    )),
    `missing blocking wrong-kind diagnostic matching ${messagePattern}: ${JSON.stringify(diagnostics)}`,
  );
  assert.throws(
    () => coverage(manifest),
    /wrong-kind|incompatible|relation.*type|coverage.*type/i,
    'coverage must fail closed instead of silently counting an invalid relation',
  );
}

test('test-spec.satisfies contributes reverse Requirement test coverage', () => {
  const manifest = newManifest('reverse-tests');
  const requirement = addApprovedRequirement(manifest, 'REQ-REV-001');
  manifest.artifacts['TEST-REV-001'] = node(
    'TEST-REV-001',
    'test-spec',
    'verified',
    { satisfies: ['REQ-REV-001'] },
  );

  assert.deepEqual(requirement.verified_by, []);
  assert.deepEqual(requirement.implemented_by, []);
  assert.deepEqual(coverage(manifest), {
    requirements: 1,
    with_tests: 1,
    with_tasks: 0,
    verified: 1,
    implemented: 0,
  });
});

test('task.satisfies contributes reverse Requirement implementation coverage', () => {
  const manifest = newManifest('reverse-tasks');
  const requirement = addApprovedRequirement(manifest, 'REQ-REV-001');
  manifest.artifacts['TASK-REV-001'] = node(
    'TASK-REV-001',
    'task',
    'completed',
    { satisfies: ['REQ-REV-001'] },
  );

  assert.deepEqual(requirement.verified_by, []);
  assert.deepEqual(requirement.implemented_by, []);
  assert.deepEqual(coverage(manifest), {
    requirements: 1,
    with_tests: 0,
    with_tasks: 1,
    verified: 0,
    implemented: 1,
  });
});

test('compatible legacy and reverse coverage are a de-duplicated union', () => {
  const manifest = newManifest('coverage-union');
  const unionRequirement = addApprovedRequirement(manifest, 'REQ-UNION-001');
  const duplicateRequirement = addApprovedRequirement(manifest, 'REQ-DEDUP-001');
  addApprovedRequirement(manifest, 'REQ-REVERSE-001');
  unionRequirement.verified_by = ['TEST-LEGACY-001', 'TEST-BOTH-001'];
  unionRequirement.implemented_by = ['TASK-LEGACY-001', 'TASK-BOTH-001'];
  duplicateRequirement.verified_by = ['TEST-BOTH-001'];
  duplicateRequirement.implemented_by = ['TASK-BOTH-001'];

  manifest.artifacts['TEST-LEGACY-001'] = node(
    'TEST-LEGACY-001', 'test-spec', 'ready',
  );
  manifest.artifacts['TEST-BOTH-001'] = node(
    'TEST-BOTH-001',
    'test-spec',
    'verified',
    { satisfies: ['REQ-UNION-001', 'REQ-DEDUP-001'] },
  );
  manifest.artifacts['TEST-REVERSE-001'] = node(
    'TEST-REVERSE-001',
    'test-spec',
    'verified',
    { satisfies: ['REQ-UNION-001', 'REQ-REVERSE-001'] },
  );
  manifest.artifacts['TASK-LEGACY-001'] = node(
    'TASK-LEGACY-001', 'task', 'ready',
  );
  manifest.artifacts['TASK-BOTH-001'] = node(
    'TASK-BOTH-001',
    'task',
    'completed',
    { satisfies: ['REQ-UNION-001', 'REQ-DEDUP-001'] },
  );
  manifest.artifacts['TASK-REVERSE-001'] = node(
    'TASK-REVERSE-001',
    'task',
    'completed',
    { satisfies: ['REQ-UNION-001', 'REQ-REVERSE-001'] },
  );

  assert.deepEqual(coverage(manifest), {
    requirements: 3,
    with_tests: 3,
    with_tasks: 3,
    verified: 2,
    implemented: 2,
  });
});

test('wrong-kind Requirement outbound coverage relations fail closed', () => {
  const manifest = newManifest('wrong-outbound-kind');
  const requirement = addApprovedRequirement(manifest, 'REQ-WRONG-001');
  requirement.verified_by = ['TASK-WRONG-001'];
  requirement.implemented_by = ['TEST-WRONG-001'];
  manifest.artifacts['TASK-WRONG-001'] = node(
    'TASK-WRONG-001', 'task', 'completed',
  );
  manifest.artifacts['TEST-WRONG-001'] = node(
    'TEST-WRONG-001', 'test-spec', 'verified',
  );

  assertBlockingRelationDiagnostic(
    manifest,
    /REQ-WRONG-001.*verified_by.*TASK-WRONG-001.*test-spec/i,
  );
  assertBlockingRelationDiagnostic(
    manifest,
    /REQ-WRONG-001.*implemented_by.*TEST-WRONG-001.*task/i,
  );
});

test('Test and Task satisfies relations to non-Requirements fail closed', () => {
  const manifest = newManifest('wrong-reverse-target');
  addApprovedRequirement(manifest, 'REQ-CURRENT-001');
  manifest.artifacts['ARCH-WRONG-001'] = node(
    'ARCH-WRONG-001', 'architecture', 'ready',
  );
  manifest.artifacts['DLD-WRONG-001'] = node(
    'DLD-WRONG-001', 'detailed-design', 'ready',
  );
  manifest.artifacts['TEST-WRONG-001'] = node(
    'TEST-WRONG-001',
    'test-spec',
    'verified',
    { satisfies: ['ARCH-WRONG-001'] },
  );
  manifest.artifacts['TASK-WRONG-001'] = node(
    'TASK-WRONG-001',
    'task',
    'completed',
    { satisfies: ['DLD-WRONG-001'] },
  );

  assertBlockingRelationDiagnostic(
    manifest,
    /TEST-WRONG-001.*satisfies.*ARCH-WRONG-001.*requirements/i,
  );
  assertBlockingRelationDiagnostic(
    manifest,
    /TASK-WRONG-001.*satisfies.*DLD-WRONG-001.*requirements/i,
  );
});

test('missing or malformed legacy coverage contributors fail closed even beside valid contributors', () => {
  const manifest = newManifest('invalid-legacy-coverage');
  const requirement = addApprovedRequirement(manifest, 'REQ-MIXED-001');
  requirement.verified_by = [
    'TEST-VALID-001',
    'TEST-MISSING-001',
    'TEST-MALFORMED-001',
  ];
  requirement.implemented_by = [
    'TASK-VALID-001',
    'TASK-MISSING-001',
  ];
  manifest.artifacts['TEST-VALID-001'] = node(
    'TEST-VALID-001', 'test-spec', 'verified',
  );
  manifest.artifacts['TASK-VALID-001'] = node(
    'TASK-VALID-001', 'task', 'completed',
  );
  manifest.artifacts['TEST-MALFORMED-001'] = {};

  const diagnostics = diagnoseManifest(manifest);
  assert.ok(diagnostics.some(({ code }) => code === 'MISSING_REFERENCE'));
  assert.ok(diagnostics.some(({ code }) => code === 'ARTIFACT_INVALID'));
  assert.throws(
    () => coverage(manifest),
    /coverage.*(?:incompatible|invalid)|existing valid|relation.*invalid/i,
  );
});

test('missing reverse coverage targets fail closed even beside a valid Requirement', () => {
  const manifest = newManifest('invalid-reverse-coverage');
  addApprovedRequirement(manifest, 'REQ-MIXED-001');
  manifest.artifacts['TEST-MIXED-001'] = node(
    'TEST-MIXED-001',
    'test-spec',
    'verified',
    { satisfies: ['REQ-MIXED-001', 'REQ-MISSING-001'] },
  );
  manifest.artifacts['TASK-MIXED-001'] = node(
    'TASK-MIXED-001',
    'task',
    'completed',
    { satisfies: ['REQ-MIXED-001', 'REQ-MISSING-002'] },
  );

  assert.ok(
    diagnoseManifest(manifest).filter(
      ({ code }) => code === 'MISSING_REFERENCE',
    ).length >= 2,
  );
  assert.throws(
    () => coverage(manifest),
    /coverage.*incompatible|existing valid|relation.*invalid/i,
  );
});

test('malformed legacy relation arrays cannot be skipped beside complete coverage', () => {
  const manifest = newManifest('malformed-legacy-relations');
  const valid = addApprovedRequirement(manifest, 'REQ-VALID-001');
  valid.verified_by = ['TEST-VALID-001'];
  valid.implemented_by = ['TASK-VALID-001'];
  manifest.artifacts['TEST-VALID-001'] = node(
    'TEST-VALID-001', 'test-spec', 'verified',
  );
  manifest.artifacts['TASK-VALID-001'] = node(
    'TASK-VALID-001', 'task', 'completed',
  );
  manifest.artifacts['REQ-MALFORMED-001'] = node(
    'REQ-MALFORMED-001',
    'requirements',
    'ready',
    {
      verified_by: ['TEST-VALID-001', 7],
      implemented_by: ['TASK-VALID-001', 7],
    },
  );

  assert.ok(
    diagnoseManifest(manifest).some(
      ({ code }) => code === 'RELATION_INVALID',
    ),
  );
  assert.throws(
    () => coverage(manifest),
    /coverage.*incompatible|coverage.*valid|relation.*invalid/i,
  );
});

test('malformed reverse relation arrays cannot be skipped beside complete coverage', () => {
  const manifest = newManifest('malformed-reverse-relations');
  addApprovedRequirement(manifest, 'REQ-VALID-001');
  manifest.artifacts['TEST-VALID-001'] = node(
    'TEST-VALID-001',
    'test-spec',
    'verified',
    { satisfies: ['REQ-VALID-001'] },
  );
  manifest.artifacts['TASK-VALID-001'] = node(
    'TASK-VALID-001',
    'task',
    'completed',
    { satisfies: ['REQ-VALID-001'] },
  );
  manifest.artifacts['TEST-MALFORMED-001'] = node(
    'TEST-MALFORMED-001',
    'test-spec',
    'verified',
    { satisfies: ['REQ-VALID-001', 7] },
  );
  manifest.artifacts['TASK-MALFORMED-001'] = node(
    'TASK-MALFORMED-001',
    'task',
    'completed',
    { satisfies: ['REQ-VALID-001', 7] },
  );

  assert.ok(
    diagnoseManifest(manifest).some(
      ({ code }) => code === 'RELATION_INVALID',
    ),
  );
  assert.throws(
    () => coverage(manifest),
    /coverage.*incompatible|coverage.*valid|relation.*invalid/i,
  );
});

test('design and Plan satisfies relations retain their legal target semantics', () => {
  const manifest = newManifest('design-satisfies');
  manifest.artifacts['REQ-DESIGN-001'] = node(
    'REQ-DESIGN-001', 'requirements', 'ready',
  );
  manifest.artifacts['ARCH-DESIGN-001'] = node(
    'ARCH-DESIGN-001',
    'architecture',
    'ready',
    { satisfies: ['REQ-DESIGN-001'] },
  );
  manifest.artifacts['HLD-DESIGN-001'] = node(
    'HLD-DESIGN-001',
    'high-level-design',
    'ready',
    { satisfies: ['ARCH-DESIGN-001'] },
  );
  manifest.artifacts['DLD-DESIGN-001'] = node(
    'DLD-DESIGN-001',
    'detailed-design',
    'ready',
    { satisfies: ['HLD-DESIGN-001'] },
  );
  manifest.artifacts['PLAN-DESIGN-001'] = node(
    'PLAN-DESIGN-001',
    'execution-plan',
    'ready',
    { satisfies: ['DLD-DESIGN-001'] },
  );

  assert.equal(
    diagnoseManifest(manifest).some(
      ({ code }) => code === 'RELATION_TYPE_INVALID',
    ),
    false,
  );
  assert.doesNotThrow(() => coverage(manifest));
});

test('reverse coverage preserves stale and superseded lifecycle semantics', () => {
  const manifest = newManifest('reverse-statuses');
  manifest.artifacts['REQ-STALE-001'] = node(
    'REQ-STALE-001', 'requirements', 'stale',
  );
  addApprovedRequirement(manifest, 'REQ-CURRENT-001');
  addApprovedRequirement(manifest, 'REQ-OBSOLETE-001');
  manifest.artifacts['REQ-SUPERSEDED-001'] = node(
    'REQ-SUPERSEDED-001', 'requirements', 'superseded',
  );

  for (const [id, status, requirementId] of [
    ['TEST-GOOD-001', 'verified', 'REQ-STALE-001'],
    ['TEST-STALE-001', 'stale', 'REQ-CURRENT-001'],
    ['TEST-OLD-001', 'superseded', 'REQ-OBSOLETE-001'],
    ['TEST-IGNORED-001', 'verified', 'REQ-SUPERSEDED-001'],
  ]) {
    manifest.artifacts[id] = node(id, 'test-spec', status, {
      satisfies: [requirementId],
    });
  }
  for (const [id, status, requirementId] of [
    ['TASK-GOOD-001', 'completed', 'REQ-STALE-001'],
    ['TASK-STALE-001', 'stale', 'REQ-CURRENT-001'],
    ['TASK-OLD-001', 'superseded', 'REQ-OBSOLETE-001'],
    ['TASK-IGNORED-001', 'completed', 'REQ-SUPERSEDED-001'],
  ]) {
    manifest.artifacts[id] = node(id, 'task', status, {
      satisfies: [requirementId],
    });
  }

  assert.deepEqual(coverage(manifest), {
    requirements: 3,
    with_tests: 2,
    with_tasks: 2,
    verified: 0,
    implemented: 0,
  });
});

test('superseded legacy outbound contributors are inactive', () => {
  const manifest = newManifest('legacy-superseded');
  const requirement = addApprovedRequirement(manifest, 'REQ-LEGACY-001');
  requirement.verified_by = ['TEST-OLD-001'];
  requirement.implemented_by = ['TASK-OLD-001'];
  manifest.artifacts['TEST-OLD-001'] = node(
    'TEST-OLD-001', 'test-spec', 'superseded',
  );
  manifest.artifacts['TASK-OLD-001'] = node(
    'TASK-OLD-001', 'task', 'superseded',
  );

  assert.deepEqual(coverage(manifest), {
    requirements: 1,
    with_tests: 0,
    with_tasks: 0,
    verified: 0,
    implemented: 0,
  });
});

test('coverage does not mutate approved Requirement source authority', () => {
  const manifest = newManifest('coverage-immutability');
  const requirement = addApprovedRequirement(manifest, 'REQ-STABLE-001');
  manifest.artifacts['TEST-STABLE-001'] = node(
    'TEST-STABLE-001',
    'test-spec',
    'verified',
    { satisfies: ['REQ-STABLE-001'] },
  );
  manifest.artifacts['TASK-STABLE-001'] = node(
    'TASK-STABLE-001',
    'task',
    'completed',
    { satisfies: ['REQ-STABLE-001'] },
  );
  const approval = manifest.approvals.find(
    ({ artifact_id: artifactId }) => artifactId === 'REQ-STABLE-001',
  );
  const manifestBefore = structuredClone(manifest);
  const requirementBefore = structuredClone(requirement);
  const approvalBefore = structuredClone(approval);
  const requirementPath = requirement.path;
  const requirementHash = requirement.content_hash;

  coverage(manifest);

  assert.strictEqual(manifest.artifacts['REQ-STABLE-001'], requirement);
  assert.strictEqual(
    manifest.approvals.find(
      ({ artifact_id: artifactId }) => artifactId === 'REQ-STABLE-001',
    ),
    approval,
  );
  assert.equal(requirement.path, requirementPath);
  assert.equal(requirement.content_hash, requirementHash);
  assert.deepEqual(requirement, requirementBefore);
  assert.deepEqual(approval, approvalBefore);
  assert.deepEqual(manifest, manifestBefore);
});
