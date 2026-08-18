import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  parseProjectProfile,
  validateProjectProfile,
} from '../../lib/project-profile.mjs';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const evidencePath = path.join(
  packageRoot,
  'test-results/skills/profiling-project-v5.json',
);

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function artifactFrom(response) {
  const match = response.match(
    /(?:^|\n)BEGIN_ARTIFACT\n([\s\S]*?)\nEND_ARTIFACT(?:\n|$)/,
  );
  assert.notEqual(match, null, 'missing artifact boundaries');
  return match[1];
}

test('v5 preserves its frozen request, embedded governing bytes, and failed raw', async () => {
  const evidence = JSON.parse(await readFile(evidencePath, 'utf8'));
  const [requestBytes, snapshotBytes, inputBytes, rawBytes] =
    await Promise.all([
      readFile(path.join(packageRoot, evidence.request.path)),
      readFile(path.join(packageRoot, evidence.skill.snapshot_path)),
      readFile(path.join(packageRoot, evidence.input.path)),
      readFile(path.join(packageRoot, evidence.run.raw.path)),
    ]);
  const request = JSON.parse(requestBytes);

  assert.equal(evidence.evidence_version, 5);
  assert.equal(evidence.request.sha256, sha256(requestBytes));
  assert.equal(evidence.skill.sha256, sha256(snapshotBytes));
  assert.equal(evidence.input.sha256, sha256(inputBytes));
  assert.equal(evidence.run.raw.sha256, sha256(rawBytes));
  assert.equal(request.run_id, evidence.run_id);
  assert.equal(request.skill.text, snapshotBytes.toString('utf8'));
  assert.equal(request.skill.sha256, sha256(snapshotBytes));
  assert.equal(
    request.schema.sha256,
    sha256(Buffer.from(request.schema.text, 'utf8')),
  );
  assert.equal(evidence.schema.sha256, request.schema.sha256);
  assert.equal(request.input.text, inputBytes.toString('utf8'));
  assert.equal(request.input.sha256, sha256(inputBytes));
  assert.match(rawBytes.toString('utf8'), new RegExp(
    `RUN_ID: ${evidence.run_id}\\nINPUT_SHA256: ${evidence.input.sha256}\\n?$`,
  ));
});

test('v5 remains failed_schema_lifecycle and cannot qualify as green', async () => {
  const evidence = JSON.parse(await readFile(evidencePath, 'utf8'));
  const raw = await readFile(
    path.join(packageRoot, evidence.run.raw.path),
    'utf8',
  );
  const errors = validateProjectProfile(
    parseProjectProfile(artifactFrom(raw)),
  );

  assert.equal(evidence.run.criteria_passed, false);
  assert.equal(evidence.run.outcome, 'failed_schema_lifecycle');
  assert.equal(evidence.run.archival.qualifying, false);
  assert.equal(evidence.run.archival.followup_was_evaluation, false);
  assert.match(errors.join('\n'), /\$\.testing\.value\.frameworks/);
  assert.match(errors.join('\n'), /\$\.testing\.value\.configurations/);
  assert.doesNotMatch(
    raw,
    /do not edit Manifest status directly/i,
  );
  assert.doesNotMatch(
    raw,
    /register persists the Manifest node and ready status/i,
  );
});

test('v5 records honest timestamps and an unsent correction request', async () => {
  const evidence = JSON.parse(await readFile(evidencePath, 'utf8'));
  const correctionBytes = await readFile(
    path.join(packageRoot, evidence.unused_correction_request.path),
  );
  assert.equal(
    evidence.unused_correction_request.sha256,
    sha256(correctionBytes),
  );
  assert.equal(evidence.unused_correction_request.sent, false);
  assert.equal(evidence.unused_correction_request.qualifying, false);
  assert.equal(
    evidence.run.timestamp_provenance,
    'controller wall-clock observations; final arrival time was not independently captured',
  );
  assert.equal(
    Date.parse(evidence.run.recorded_started_at)
      <= Date.parse(evidence.run.recorded_archived_at),
    true,
  );
});
