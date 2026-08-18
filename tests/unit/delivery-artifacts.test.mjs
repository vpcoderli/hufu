import assert from 'node:assert/strict';
import test from 'node:test';

import {
  parseDeliveryEvidenceArtifact,
  parseDeliveryReportArtifact,
} from '../../lib/delivery-artifacts.mjs';

const projectId = 'delivery-parser-project';
const taskId = 'TASK-ALPHA-001';
const reportId = 'REPORT-ALPHA-001';
const evidenceId = 'EVID-ALPHA-001';

function machine() {
  return {
    schema_version: '1.0',
    artifact_type: 'delivery-report',
    artifact_id: reportId,
    project_id: projectId,
    reviewed_task_ids: [taskId],
    execution_authority_sha256: `sha256:${'a'.repeat(64)}`,
    reviewed_sources: [{
      path: 'src/alpha.mjs',
      state: 'present',
      sha256: `sha256:${'b'.repeat(64)}`,
    }],
    review_status: 'changes-required',
    checks: [{
      check_id: 'RVW-000001',
      task_id: taskId,
      command: 'node --test',
      result: 'fail',
      observation: 'verification failed',
    }],
    findings: [{
      finding_id: 'FND-000001',
      task_id: taskId,
      severity: 'P1',
      status: 'open',
      statement: 'repair required',
      evidence: 'test output hash',
    }],
    blockers: [{
      blocker_id: 'BLK-000001',
      task_id: taskId,
      statement: 'cannot accept current implementation',
    }],
  };
}

function sourceBytes(value) {
  return Buffer.from([
    '---',
    'schema_version: "1.0"',
    `artifact_id: ${reportId}`,
    'artifact_type: delivery-report',
    `project_id: ${projectId}`,
    'status: ready',
    `depends_on: ${JSON.stringify([taskId])}`,
    'satisfies: []',
    'verified_by: []',
    'implemented_by: []',
    'supersedes: []',
    '---',
    `# ${reportId}`,
    '',
    '## Machine Delivery Report',
    '```json',
    JSON.stringify(value, null, 2),
    '```',
    '',
  ].join('\n'));
}

function parse(value) {
  return parseDeliveryReportArtifact({
    sourceBytes: sourceBytes(value),
    manifestProjectId: projectId,
    manifestNodeSnapshot: {
      artifact_id: reportId,
      artifact_type: 'delivery-report',
      status: 'ready',
      path: `.ai-sdlc/artifacts/${reportId}.md`,
      depends_on: [taskId],
      satisfies: [],
      verified_by: [],
      implemented_by: [],
      supersedes: [],
    },
  });
}

test('Delivery Report parser accepts unique nested identities', () => {
  assert.equal(parse(machine()).machine.review_status, 'changes-required');
});

test('Delivery Report parser rejects duplicate reviewed source paths', () => {
  const candidate = machine();
  candidate.reviewed_sources.push(structuredClone(candidate.reviewed_sources[0]));
  assert.throws(() => parse(candidate), /reviewed_sources|source.*unique/i);
});

for (const [label, field, identity] of [
  ['check', 'checks', 'check_id'],
  ['finding', 'findings', 'finding_id'],
  ['blocker', 'blockers', 'blocker_id'],
]) {
  test(`Delivery Report parser rejects duplicate ${label} IDs`, () => {
    const candidate = machine();
    candidate[field].push(structuredClone(candidate[field][0]));
    assert.throws(() => parse(candidate), new RegExp(`${identity}.*unique`, 'i'));
  });
}

/*
 * Light-track Task commands are pinned to the repository root by identity
 * ('.'), and Delivery Evidence test_runs must deep-equal those Task commands,
 * so Evidence on this track carries '.' too. The full chain never does, and
 * its rule - a safe repository-relative POSIX path, no '.' segment anywhere -
 * must stay exactly as strict, including for every path-shaped value that is
 * not the light track's one pinned root.
 */
const evidenceCommand = Object.freeze({
  executable: '/usr/bin/env',
  executable_source_id: 'SRC-000001',
  arguments: ['node', '--test'],
  working_directory: 'tests',
});

function evidenceMachine(workingDirectory = 'tests') {
  return {
    schema_version: '1.0',
    artifact_type: 'delivery-evidence',
    artifact_id: evidenceId,
    project_id: projectId,
    report_ids: [reportId],
    source_files: [{
      path: 'src/alpha.mjs',
      state: 'present',
      sha256: `sha256:${'b'.repeat(64)}`,
    }],
    test_runs: [{
      run_id: 'RUN-000001',
      task_id: taskId,
      run_kind: 'verification',
      run_index: 0,
      command: { ...evidenceCommand, working_directory: workingDirectory },
      expected_exit_code: 0,
      stdout_sha256: `sha256:${'c'.repeat(64)}`,
      stderr_sha256: `sha256:${'d'.repeat(64)}`,
    }],
    delivery_decision: 'delivered',
    blockers: [],
  };
}

function parseEvidence(value, options = {}) {
  const source = Buffer.from([
    '---',
    'schema_version: "1.0"',
    `artifact_id: ${evidenceId}`,
    'artifact_type: delivery-evidence',
    `project_id: ${projectId}`,
    'status: ready',
    `depends_on: ${JSON.stringify([reportId, taskId])}`,
    'satisfies: []',
    'verified_by: []',
    'implemented_by: []',
    'supersedes: []',
    '---',
    `# ${evidenceId}`,
    '',
    '## Machine Delivery Evidence',
    '```json',
    JSON.stringify(value, null, 2),
    '```',
    '',
  ].join('\n'));
  return parseDeliveryEvidenceArtifact({
    sourceBytes: source,
    manifestProjectId: projectId,
    manifestNodeSnapshot: {
      artifact_id: evidenceId,
      artifact_type: 'delivery-evidence',
      status: 'ready',
      path: `.ai-sdlc/artifacts/${evidenceId}.md`,
      depends_on: [reportId, taskId],
      satisfies: [],
      verified_by: [],
      implemented_by: [],
      supersedes: [],
    },
    ...options,
  });
}

test('Delivery Evidence accepts the light track root working directory by identity', () => {
  assert.equal(
    parseEvidence(evidenceMachine('.'), { track: 'light' })
      .machine.test_runs[0].command.working_directory,
    '.',
  );
  // A real subdirectory still parses on the light track.
  assert.equal(
    parseEvidence(evidenceMachine('tests'), { track: 'light' })
      .machine.test_runs[0].command.working_directory,
    'tests',
  );
});

test('Delivery Evidence rejects the root working directory on the full chain', () => {
  for (const options of [{}, { track: 'full-chain' }]) {
    assert.throws(
      () => parseEvidence(evidenceMachine('.'), options),
      /working_directory must be a safe repository-relative POSIX path/,
      JSON.stringify(options),
    );
  }
});

test('Delivery Evidence accepts the root only as the exact single-dot path', () => {
  for (const candidate of [
    './',
    './/',
    'tests/.',
    './tests',
    '../',
    '..',
    '/',
    '',
    'tests/../.',
  ]) {
    assert.throws(
      () => parseEvidence(evidenceMachine(candidate), { track: 'light' }),
      /command working_directory must be/,
      candidate,
    );
  }
});

test('Delivery Evidence rejects an unknown track fail-closed', () => {
  for (const track of ['LIGHT', 'increment', null, 1, {}]) {
    assert.throws(
      () => parseEvidence(evidenceMachine('.'), { track }),
      /track/i,
      String(track),
    );
  }
});
