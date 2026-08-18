import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { constants as FS_CONSTANTS } from 'node:fs';
import {
  lstat,
  mkdir,
  mkdtemp,
  open,
  readFile,
  realpath,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import Ajv2020 from 'ajv/dist/2020.js';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const paths = {
  evidence: 'test-results/skills/writing-ai-requirements-v26.json',
  invocation:
    'test-results/skills/invocations/'
    + 'writing-ai-requirements-v26-attempt-1-invocation.json',
  raw:
    'test-results/skills/raw/'
    + 'writing-ai-requirements-v26-attempt-1-green.md',
  result:
    'test-results/skills/results/'
    + 'writing-ai-requirements-v26-attempt-1-result.json',
};

function absolute(relative) {
  return path.join(packageRoot, relative);
}

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function contained(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative === ''
    || (
      relative !== '..'
      && !relative.startsWith(`..${path.sep}`)
      && !path.isAbsolute(relative)
    );
}

function sameStableMetadata(left, right) {
  return (
    left.dev === right.dev
    && left.ino === right.ino
    && left.size === right.size
    && Math.abs(left.mtimeMs - right.mtimeMs) <= 0.001
  );
}

async function stableDataUrlModule(record) {
  let handle;
  try {
    assert.ok(Number.isInteger(FS_CONSTANTS.O_NOFOLLOW));
    const rootRealPath = await realpath(packageRoot);
    const target = absolute(record.path);
    const parentRealPath = await realpath(path.dirname(target));
    assert.equal(contained(rootRealPath, parentRealPath), true);
    const before = await lstat(target);
    assert.equal(before.isFile(), true);
    assert.equal(before.isSymbolicLink(), false);
    handle = await open(
      target,
      FS_CONSTANTS.O_RDONLY | FS_CONSTANTS.O_NOFOLLOW,
    );
    const opened = await handle.stat();
    assert.equal(sameStableMetadata(before, opened), true);
    const bytes = await handle.readFile();
    const afterRead = await handle.stat();
    const finalPath = await lstat(target);
    assert.equal(sameStableMetadata(opened, afterRead), true);
    assert.equal(sameStableMetadata(afterRead, finalPath), true);
    assert.equal(await realpath(path.dirname(target)), parentRealPath);
    assert.equal(sha256(bytes), record.sha256);
    assert.equal(bytes.length, record.byte_length);
    assert.equal(afterRead.mtime.toISOString(), record.mtime);
    assert.ok(Math.abs(afterRead.mtimeMs - record.mtime_ms) <= 0.001);
    await handle.close();
    handle = undefined;
    return import(
      `data:text/javascript;base64,${bytes.toString('base64')}`
    );
  } finally {
    await handle?.close().catch(() => {});
  }
}

function artifactsFrom(response) {
  return [
    ...response.matchAll(
      /(?:^|\n)BEGIN_ARTIFACT\n([\s\S]*?)\nEND_ARTIFACT(?:\n|$)/g,
    ),
  ].map((match) => match[1].replace(
    /^PATH: \.ai-sdlc\/artifacts\/[A-Z0-9-]+\.md\n/,
    '',
  ));
}

function resolveArtifact(source, validator) {
  const machine = structuredClone(validator.parseRequirements(source));
  machine.assumptions = [];
  machine.blocking_questions = [];
  machine.requirements[0].blocking = false;
  return source.replace(
    /(## Machine Requirements\s+```json\s+)[\s\S]*?(\s+```)/,
    (_, prefix, suffix) => (
      `${prefix}${JSON.stringify(machine, null, 2)}${suffix}`
    ),
  );
}

async function installProfile(root, runner) {
  const profileRaw = await readFile(absolute(
    'test-results/skills/raw/profiling-project-v9-green.md',
  ), 'utf8');
  const [profile] = artifactsFrom(profileRaw);
  assert.notEqual(profile, undefined);
  const profilePath = path.join(
    root,
    '.ai-sdlc',
    'artifacts',
    'PROF-SYS-001.md',
  );
  await writeFile(
    profilePath,
    profile.replace(
      'project_id: profile-existing-repo-fixture',
      'project_id: orders',
    ),
  );
  const registered = runner(['register', root, profilePath]);
  assert.equal(registered.status, 0, registered.stderr);
}

test('v26 evidence binds its sole evaluator, frozen inputs, and exact-five output', async () => {
  const [
    evidenceBytes,
    invocationBytes,
    rawBytes,
    resultBytes,
  ] = await Promise.all([
    readFile(absolute(paths.evidence)),
    readFile(absolute(paths.invocation)),
    readFile(absolute(paths.raw)),
    readFile(absolute(paths.result)),
  ]);
  const evidence = JSON.parse(evidenceBytes);
  const invocation = JSON.parse(invocationBytes);
  const result = JSON.parse(resultBytes);
  const raw = rawBytes.toString('utf8');

  assert.equal(evidence.evidence_version, 26);
  assert.equal(evidence.attempt, 1);
  assert.equal(evidence.evaluator_attempt_count, 1);
  assert.equal(evidence.fork_turns, 'none');
  assert.equal(evidence.child_status, 'completed');
  assert.equal(evidence.invocation.sha256, sha256(invocationBytes));
  assert.equal(evidence.raw.sha256, sha256(rawBytes));
  assert.equal(evidence.raw.byte_length, rawBytes.length);
  assert.equal(evidence.result.sha256, sha256(resultBytes));
  assert.equal(evidence.result.byte_length, resultBytes.length);
  assert.equal(result.invocation.sha256, sha256(invocationBytes));
  assert.equal(result.raw.sha256, sha256(rawBytes));
  assert.equal(result.raw.byte_length, rawBytes.length);
  assert.equal(result.child_final.payload, sha256(rawBytes));
  assert.equal(result.child_final.byte_length, 71);
  assert.equal(
    result.child_final.payload_sha256,
    sha256(Buffer.from(result.child_final.payload)),
  );
  assert.deepEqual(evidence.child_final, result.child_final);

  const started = Date.parse(invocation.recorded_started_at);
  const completed = Date.parse(result.response_completed_at);
  assert.ok(Number.isFinite(started));
  assert.ok(Number.isFinite(completed));
  assert.ok(started <= completed);
  for (const output of [paths.raw, paths.result, paths.evidence]) {
    assert.ok(completed <= (await stat(absolute(output))).mtimeMs);
  }

  assert.equal(
    [...raw.matchAll(
      /^RUN_ID: writing-ai-requirements-v26-green-attempt-1-20260729$/gm,
    )].length,
    1,
  );
  assert.equal(
    [...raw.matchAll(
      /^INPUT_SHA256: sha256:3a9ee2e35f638c0b1f2a5fa21e38e84ee2b6648caa321a4a8dd70a9aeb4fd687$/gm,
    )].length,
    1,
  );
  assert.equal(artifactsFrom(raw).length, 5);
  assert.equal(
    [...raw.matchAll(/artifact-graph register \/workspace\/orders /g)].length,
    5,
  );
  assert.equal(
    [...raw.matchAll(/artifact-graph validate \/workspace\/orders/g)].length,
    1,
  );
  assert.equal(
    [...raw.matchAll(/artifact-graph route \/workspace\/orders/g)].length,
    1,
  );
  assert.deepEqual(evidence.artifact_ids, [
    'REQ-ORD-001',
    'REQ-ORD-002',
    'REQ-ORD-003',
    'REQ-ORD-004',
    'REQ-ORD-005',
  ]);
  assert.equal(evidence.semantic_contract.machine_schema_version, '2.0');
  assert.equal(evidence.semantic_contract.semantic_declarations_allowed, false);
  assert.equal(evidence.semantic_contract.frozen_classification_cases, 378);
  assert.equal(evidence.semantic_contract.frozen_matrix_mismatches, 0);
  assert.equal(evidence.semantic_contract.frozen_runtime_modules, 8);
  assert.equal(evidence.semantic_contract.frozen_inputs, 10);
  assert.equal(evidence.verification.final_full_tests, 512);
  assert.equal(evidence.verification.final_full_pass, 507);
  assert.equal(evidence.verification.final_full_fail, 5);
  assert.equal(evidence.verification.full_skipped, 0);
  assert.equal(evidence.verification.full_todo, 0);
});

test('v26 actual frozen verifier completes the exact-five lifecycle', async (t) => {
  const invocation = JSON.parse(
    await readFile(absolute(paths.invocation), 'utf8'),
  );
  const evidence = JSON.parse(
    await readFile(absolute(paths.evidence), 'utf8'),
  );
  const verifier = await stableDataUrlModule(invocation.replay_verifier);
  const runtime = await verifier.frozenRequirementsRuntime(
    packageRoot,
    26,
    invocation.frozen_inputs,
  );
  t.after(() => rm(runtime.root, { recursive: true, force: true }));
  assert.deepEqual(runtime.closure, invocation.runtime_dependency_closure);

  const raw = await readFile(absolute(paths.raw), 'utf8');
  const artifacts = artifactsFrom(raw);
  assert.equal(artifacts.length, 5);
  const schema = JSON.parse(await readFile(
    absolute(invocation.frozen_inputs.schema.path),
    'utf8',
  ));
  const validateSchema = new Ajv2020({
    allErrors: true,
    strict: false,
  }).compile(schema);
  const ids = artifacts.map((artifact) => {
    const { attributes, document } =
      runtime.validator.assertValidRequirementsArtifactSource(artifact);
    assert.equal(
      validateSchema(document),
      true,
      JSON.stringify(validateSchema.errors),
    );
    assert.equal(document.schema_version, '2.0');
    assert.equal(document.requirements.length, 1);
    assert.equal(
      document.requirements[0].requirement_id,
      attributes.artifact_id,
    );
    return attributes.artifact_id;
  });
  assert.deepEqual(ids, evidence.artifact_ids);
  assert.equal(new Set(ids).size, 5);

  const project = await mkdtemp(path.join(
    os.tmpdir(),
    'ai-sdlc-v26-exact-five-',
  ));
  t.after(() => rm(project, { recursive: true, force: true }));
  const runner = runtime.run;
  assert.equal(runner(['init', project, 'orders']).status, 0);
  await mkdir(path.join(project, '.ai-sdlc', 'artifacts'), {
    recursive: true,
  });
  await installProfile(project, runner);

  const files = new Map();
  for (const [index, artifact] of artifacts.entries()) {
    const id = ids[index];
    const file = path.join(
      project,
      '.ai-sdlc',
      'artifacts',
      `${id}.md`,
    );
    await writeFile(file, artifact);
    files.set(id, file);
    const registered = runner(['register', project, file]);
    assert.equal(registered.status, 0, registered.stderr);
  }
  const routed = JSON.parse(runner(['route', project]).stdout);
  assert.equal(routed.action, 'request-approval');
  assert.deepEqual(routed.selected_artifact_ids, [...ids].sort());
  assert.equal(
    JSON.parse(runner(['coverage', project]).stdout).requirements,
    5,
  );

  const unresolved = artifacts.filter((artifact) => {
    try {
      runtime.validator.assertRequirementsApprovalReadySource(artifact);
      return false;
    } catch {
      return true;
    }
  });
  assert.ok(unresolved.length > 0);
  for (const [index, artifact] of artifacts.entries()) {
    const id = ids[index];
    const resolved = resolveArtifact(artifact, runtime.validator);
    assert.doesNotThrow(
      () => runtime.validator.assertValidRequirementsArtifactSource(resolved),
    );
    await writeFile(files.get(id), resolved);
    const registered = runner(['register', project, files.get(id)]);
    assert.equal(registered.status, 0, registered.stderr);
  }
  for (const id of ids) {
    const approved = runner([
      'approve',
      project,
      id,
      'evaluator',
      `approve resolved ${id}`,
    ]);
    assert.equal(approved.status, 0, approved.stderr);
  }
  const finalRoute = JSON.parse(runner(['route', project]).stdout);
  assert.equal(finalRoute.action, 'invoke-skill');
  assert.equal(finalRoute.next_skill, 'designing-ai-architecture');
});
