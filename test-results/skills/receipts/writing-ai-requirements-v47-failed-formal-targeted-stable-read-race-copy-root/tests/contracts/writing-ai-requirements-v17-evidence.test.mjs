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
  rename,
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
const evidencePaths = {
  v15CorrectionV2:
    'test-results/skills/writing-ai-requirements-v15-replay-contract-correction-v2.json',
  v16TemporalCorrection:
    'test-results/skills/writing-ai-requirements-v16-temporal-contract-correction.json',
  evidence: 'test-results/skills/writing-ai-requirements-v17.json',
  invocation:
    'test-results/skills/invocations/writing-ai-requirements-v17-attempt-1-invocation.json',
  raw:
    'test-results/skills/raw/writing-ai-requirements-v17-attempt-1-green.md',
  request:
    'test-results/skills/requests/writing-ai-requirements-v17-attempt-1-request.md',
  result:
    'test-results/skills/results/writing-ai-requirements-v17-attempt-1-result.json',
};

const productionBindings = {
  skill: ['skills/writing-ai-requirements/SKILL.md', 'SKILL.md'],
  schema: ['schemas/requirements.schema.json', 'schema.json'],
  validator: ['lib/requirements.mjs', 'validator.mjs'],
  manifest: ['lib/manifest.mjs', 'manifest.mjs'],
  approval_transaction: [
    'lib/approval-transaction.mjs',
    'approval-transaction.mjs',
  ],
  graph: ['lib/graph.mjs', 'graph.mjs'],
  router: ['lib/router.mjs', 'router.mjs'],
  frontmatter: ['lib/frontmatter.mjs', 'frontmatter.mjs'],
  project_profile: ['lib/project-profile.mjs', 'project-profile.mjs'],
  cli: ['scripts/artifact-graph.mjs', 'artifact-graph.mjs'],
};

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function absolute(relative) {
  return path.join(packageRoot, relative);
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
  machine.assumptions = machine.assumptions.map((item) => ({
    ...item,
    blocking: false,
    source_state: item.source_state === 'unknown'
      ? 'approved'
      : item.source_state,
  }));
  machine.blocking_questions = [];
  machine.requirements[0].blocking = false;
  machine.requirements[0].source_state = 'approved';
  return source.replace(
    /(## Machine Requirements\s+```json\s+)[\s\S]*?(\s+```)/,
    (_, prefix, suffix) => (
      `${prefix}${JSON.stringify(machine, null, 2)}${suffix}`
    ),
  );
}

async function recordedFile(absolute, relative) {
  const bytes = await readFile(absolute);
  const metadata = await stat(absolute);
  return {
    path: relative,
    sha256: sha256(bytes),
    byte_length: bytes.length,
    mtime_ms: metadata.mtimeMs,
    mtime: metadata.mtime.toISOString(),
  };
}

function sameIdentity(left, right) {
  return left.dev === right.dev && left.ino === right.ino;
}

function sameStableMetadata(left, right) {
  return (
    sameIdentity(left, right)
    && left.size === right.size
    && Math.abs(left.mtimeMs - right.mtimeMs) <= 0.001
  );
}

function isContained(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative === ''
    || (
      relative !== '..'
      && !relative.startsWith(`..${path.sep}`)
      && !path.isAbsolute(relative)
    );
}

async function stableReadVerifierBytes(root, record) {
  const absolute = path.join(root, record.path);
  let handle;
  try {
    if (!Number.isInteger(FS_CONSTANTS.O_NOFOLLOW)) {
      throw new Error('Frozen verifier stable read failed closed');
    }
    const rootRealPath = await realpath(root);
    const parentRealPath = await realpath(path.dirname(absolute));
    if (!isContained(rootRealPath, parentRealPath)) {
      throw new Error('Frozen verifier stable read failed closed');
    }
    const before = await lstat(absolute);
    if (!before.isFile() || before.isSymbolicLink()) {
      throw new Error('Frozen verifier stable read failed closed');
    }
    handle = await open(
      absolute,
      FS_CONSTANTS.O_RDONLY | FS_CONSTANTS.O_NOFOLLOW,
    );
    const opened = await handle.stat();
    if (!opened.isFile() || !sameStableMetadata(before, opened)) {
      throw new Error('Frozen verifier stable read failed closed');
    }
    const bytes = await handle.readFile();
    const afterRead = await handle.stat();
    const finalPath = await lstat(absolute);
    const finalParentRealPath = await realpath(path.dirname(absolute));
    if (
      !afterRead.isFile()
      || !finalPath.isFile()
      || finalPath.isSymbolicLink()
      || !sameStableMetadata(opened, afterRead)
      || !sameStableMetadata(afterRead, finalPath)
      || parentRealPath !== finalParentRealPath
      || !isContained(rootRealPath, finalParentRealPath)
      || record.sha256 !== sha256(bytes)
      || record.byte_length !== bytes.length
      || record.mtime !== afterRead.mtime.toISOString()
      || Math.abs(record.mtime_ms - afterRead.mtimeMs) > 0.001
    ) {
      throw new Error('Frozen verifier stable read failed closed');
    }
    await handle.close();
    handle = undefined;
    return bytes;
  } catch {
    throw new Error('Frozen verifier stable read failed closed');
  } finally {
    if (handle !== undefined) {
      await handle.close().catch(() => {});
    }
  }
}

async function loadFrozenVerifier(root, record, hooks = {}) {
  const bytes = await stableReadVerifierBytes(root, record);
  await hooks.afterVerification?.({ bytes });
  const dataUrl =
    `data:text/javascript;base64,${bytes.toString('base64')}`;
  return import(dataUrl);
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

async function executeExactFiveLifecycle(
  t,
  runtime,
  replayRoot,
  frozenInputs,
  raw,
  expectedIds,
) {
  const artifacts = artifactsFrom(raw);
  assert.equal(artifacts.length, 5);
  const schema = JSON.parse(await readFile(
    path.join(replayRoot, frozenInputs.schema.path),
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
    assert.equal(document.requirements.length, 1);
    assert.equal(
      document.requirements[0].requirement_id,
      attributes.artifact_id,
    );
    return attributes.artifact_id;
  });
  assert.deepEqual(ids, expectedIds);
  assert.equal(new Set(ids).size, 5);

  const project = await mkdtemp(path.join(
    os.tmpdir(),
    'ai-sdlc-v17-exact-five-',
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
  const manifest = path.join(project, '.ai-sdlc', 'manifest.json');
  const blockedBefore = await readFile(manifest);
  for (const id of ids) {
    const blocked = runner([
      'approve',
      project,
      id,
      'evaluator',
      'must not approve unresolved blockers',
    ]);
    assert.equal(blocked.status, 1);
    assert.match(blocked.stderr, /unresolved nodes/i);
  }
  assert.deepEqual(await readFile(manifest), blockedBefore);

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
}

async function isolatedReplayRoot(t) {
  const root = await mkdtemp(path.join(
    os.tmpdir(),
    'ai-sdlc-v17-isolated-replay-',
  ));
  t.after(() => rm(root, { recursive: true, force: true }));
  const snapshotRoot = path.join(
    root,
    'test-results',
    'skills',
    'snapshots',
  );
  await mkdir(snapshotRoot, { recursive: true });
  const frozenInputs = {};
  for (const [key, [, suffix]] of Object.entries(
    productionBindings,
  )) {
    const relative = path.posix.join(
      'test-results',
      'skills',
      'snapshots',
      `writing-ai-requirements-v17-${suffix}`,
    );
    const absolute = path.join(root, relative);
    await writeFile(
      absolute,
      await readFile(path.join(packageRoot, relative)),
    );
    frozenInputs[key] = await recordedFile(absolute, relative);
  }
  const verifierRelative = path.posix.join(
    'test-results',
    'skills',
    'snapshots',
    'writing-ai-requirements-v17-replay-verifier.mjs',
  );
  const verifierAbsolute = path.join(root, verifierRelative);
  await writeFile(
    verifierAbsolute,
    await readFile(path.join(packageRoot, verifierRelative)),
  );
  const replayVerifier = await recordedFile(
    verifierAbsolute,
    verifierRelative,
  );
  const decoy = path.join(
    root,
    'tests',
    'helpers',
    'frozen-requirements-runtime.mjs',
  );
  await mkdir(path.dirname(decoy), { recursive: true });
  await writeFile(decoy, [
    'globalThis.__V17_REAL_REPLAY_DECOY_LOADED__ = true;',
    'throw new Error("isolated mutable helper decoy must not load");',
    '',
  ].join('\n'));
  return {
    frozenInputs,
    replayVerifier,
    root,
  };
}

test('v17 imports the exact stable-read verifier bytes after its path is replaced', async (t) => {
  const root = await mkdtemp(path.join(
    os.tmpdir(),
    'ai-sdlc-v17-verifier-toctou-',
  ));
  t.after(() => rm(root, { recursive: true, force: true }));
  const relative = 'verifier.mjs';
  const absolute = path.join(root, relative);
  await writeFile(absolute, 'export const identity = "trusted";\n');
  const record = await recordedFile(absolute, relative);

  const verifier = await loadFrozenVerifier(root, record, {
    async afterVerification() {
      const replacement = path.join(root, 'replacement.mjs');
      await writeFile(
        replacement,
        'export const identity = "replacement";\n',
      );
      await rename(replacement, absolute);
    },
  });

  assert.equal(verifier.identity, 'trusted');
});

test('v17 isolated replay root ignores its real mutable-helper decoy', async (t) => {
  const fixture = await isolatedReplayRoot(t);
  delete globalThis.__V17_REAL_REPLAY_DECOY_LOADED__;
  t.after(() => {
    delete globalThis.__V17_REAL_REPLAY_DECOY_LOADED__;
  });
  let verifierBytes;
  const verifier = await loadFrozenVerifier(
    fixture.root,
    fixture.replayVerifier,
    {
      afterVerification({ bytes }) {
        verifierBytes = bytes;
      },
    },
  );
  assert.notEqual(verifierBytes, undefined);
  assert.equal(
    /(?:from\s*|import\s*)['"](?:\.{1,2}\/)/u.test(
      verifierBytes.toString('utf8'),
    ),
    false,
  );
  const runtime = await verifier.frozenRequirementsRuntime(
    fixture.root,
    17,
    fixture.frozenInputs,
  );
  t.after(() => rm(runtime.root, { recursive: true, force: true }));

  assert.equal(globalThis.__V17_REAL_REPLAY_DECOY_LOADED__, undefined);
  assert.equal(runtime.closure.length, 8);
  await executeExactFiveLifecycle(
    t,
    runtime,
    fixture.root,
    fixture.frozenInputs,
    await readFile(absolute(evidencePaths.raw), 'utf8'),
    [
      'REQ-ORD-001',
      'REQ-ORD-002',
      'REQ-ORD-003',
      'REQ-ORD-004',
      'REQ-ORD-005',
    ],
  );
  assert.equal(globalThis.__V17_REAL_REPLAY_DECOY_LOADED__, undefined);
});

test('v17 evidence binds the stable-buffer capture, temporal corrections, and v17-only policy', async (t) => {
  const evidenceBytes = await readFile(absolute(evidencePaths.evidence));
  const evidence = JSON.parse(evidenceBytes);
  const invocationBytes = await readFile(absolute(evidencePaths.invocation));
  const invocation = JSON.parse(invocationBytes);
  const requestBytes = await readFile(absolute(evidencePaths.request));
  const v15CorrectionBytes = await readFile(
    absolute(evidencePaths.v15CorrectionV2),
  );
  const v15Correction = JSON.parse(v15CorrectionBytes);
  const v16CorrectionBytes = await readFile(
    absolute(evidencePaths.v16TemporalCorrection),
  );
  const v16Correction = JSON.parse(v16CorrectionBytes);
  const resultBytes = await readFile(absolute(evidencePaths.result));
  const result = JSON.parse(resultBytes);
  const rawBytes = await readFile(absolute(evidencePaths.raw));

  assert.equal(invocation.fork_turns, 'none');
  assert.equal(result.fork_turns, 'none');
  assert.equal(result.child_status, 'completed');
  assert.equal(result.run_id, invocation.run_id);
  assert.equal(invocation.request.sha256, sha256(requestBytes));
  assert.equal(invocation.request.byte_length, requestBytes.length);
  assert.equal(result.invocation.sha256, sha256(invocationBytes));
  assert.equal(result.raw.sha256, sha256(rawBytes));
  assert.equal(result.raw.byte_length, rawBytes.length);
  assert.equal(result.child_final.payload, sha256(rawBytes));
  assert.equal(result.child_final.byte_length, 71);
  assert.equal(
    result.child_final.byte_length,
    Buffer.byteLength(result.child_final.payload),
  );
  assert.equal(
    result.child_final.payload_sha256,
    sha256(Buffer.from(result.child_final.payload)),
  );

  assert.equal(evidence.evidence_version, 17);
  assert.equal(evidence.status, 'green');
  assert.equal(evidence.capture_status, 'valid');
  assert.equal(evidence.replay_status, 'replayable');
  assert.equal(evidence.artifact_count, 5);
  assert.equal(evidence.invocation.sha256, sha256(invocationBytes));
  assert.equal(evidence.result.sha256, sha256(resultBytes));
  assert.equal(evidence.raw.sha256, sha256(rawBytes));
  assert.equal(
    evidence.child_tool_final_payload,
    result.child_final.payload,
  );
  assert.deepEqual(evidence.child_final, result.child_final);
  assert.equal(v15Correction.status, 'metadata_invalid_superseded');
  assert.equal(v15Correction.metadata_status, 'metadata_invalid');
  assert.equal(v15Correction.capture_status, 'valid');
  assert.equal(
    evidence.v15_replay_correction_v2.sha256,
    sha256(v15CorrectionBytes),
  );
  assert.equal(
    evidence.v15_replay_correction_v2.byte_length,
    v15CorrectionBytes.length,
  );
  assert.equal(v16Correction.status, 'temporal_contract_invalid');
  assert.equal(v16Correction.capture_status, 'valid');
  assert.equal(
    evidence.v16_temporal_correction.sha256,
    sha256(v16CorrectionBytes),
  );
  assert.equal(
    evidence.v16_temporal_correction.byte_length,
    v16CorrectionBytes.length,
  );
  assert.deepEqual(evidence.prestart_inputs, {
    request: invocation.request,
    v15_replay_correction_v2: invocation.temporal_corrections[0],
    v16_temporal_correction: invocation.temporal_corrections[1],
    ...invocation.frozen_inputs,
    replay_verifier: invocation.replay_verifier,
  });
  assert.deepEqual(
    evidence.verifier_loading_policy,
    invocation.verifier_loading_policy,
  );
  assert.equal(
    evidence.verifier_loading_policy.module_url,
    'data:text/javascript;base64,<verified Buffer>',
  );
  assert.equal(evidence.verifier_loading_policy.path_import, 'forbidden');
  assert.equal(evidence.verifier_loading_policy.content_reads, 1);
  assert.deepEqual(
    evidence.prestart_temporal_policy,
    invocation.prestart_temporal_policy,
  );

  const started = Date.parse(result.recorded_started_at);
  for (const [name, record] of Object.entries(evidence.prestart_inputs)) {
    const metadata = await stat(absolute(record.path));
    if (name !== 'replay_verifier') {
      const bytes = await readFile(absolute(record.path));
      assert.equal(record.sha256, sha256(bytes), name);
      assert.equal(record.byte_length, bytes.length, name);
      if (record.path.endsWith('.json')) {
        const json = JSON.parse(bytes);
        if (Object.hasOwn(json, 'recorded_at')) {
          assert.ok(
            Date.parse(json.recorded_at) <= started,
            `${name} internal recorded_at`,
          );
        }
      }
    } else {
      assert.equal(record.byte_length, metadata.size, name);
    }
    assert.equal(record.mtime, metadata.mtime.toISOString(), name);
    assert.ok(Math.abs(record.mtime_ms - metadata.mtimeMs) <= 0.001, name);
    assert.ok(metadata.mtimeMs < started, name);
  }
  assert.ok(
    (await stat(absolute(evidencePaths.invocation))).mtimeMs < started,
  );

  let verifierBytes;
  const verifier = await loadFrozenVerifier(
    packageRoot,
    invocation.replay_verifier,
    {
      afterVerification({ bytes }) {
        verifierBytes = bytes;
      },
    },
  );
  assert.equal(sha256(verifierBytes), invocation.replay_verifier.sha256);
  assert.equal(verifierBytes.length, invocation.replay_verifier.byte_length);
  assert.deepEqual(
    verifier.frozenRequirementsExecutionPolicy(17),
    invocation.trusted_execution_policy,
  );
  assert.deepEqual(
    invocation.trusted_execution_policy,
    evidence.trusted_execution_policy,
  );
  for (let version = 2; version <= 16; version += 1) {
    assert.equal(
      verifier.frozenRequirementsExecutionPolicy(version),
      undefined,
      `v${version}`,
    );
  }
  const runtime = await verifier.frozenRequirementsRuntime(
    packageRoot,
    17,
    invocation.frozen_inputs,
  );
  t.after(() => rm(runtime.root, { recursive: true, force: true }));
  assert.deepEqual(runtime.closure, invocation.runtime_dependency_closure);
  assert.deepEqual(runtime.closure, evidence.runtime_dependency_closure);
  for (const [name, record] of Object.entries(invocation.frozen_inputs)) {
    const bytes = await readFile(absolute(record.path));
    assert.equal(sha256(bytes), record.sha256, name);
    assert.equal(bytes.length, record.byte_length, name);
  }
  assert.notDeepEqual(
    await readFile(absolute(
      'tests/helpers/frozen-requirements-runtime.mjs',
    )),
    verifierBytes,
  );

  const responseCompleted = Date.parse(result.response_completed_at);
  const childFinalObserved = Date.parse(evidence.child_final_observed_at);
  assert.equal(result.recorded_started_at, invocation.recorded_started_at);
  assert.equal(evidence.response_completed_at, result.response_completed_at);
  assert.ok(Number.isFinite(started));
  assert.ok(Number.isFinite(responseCompleted));
  assert.ok(Number.isFinite(childFinalObserved));
  assert.ok(started < responseCompleted);
  assert.ok(responseCompleted <= (await stat(absolute(
    evidencePaths.raw,
  ))).mtimeMs);
  assert.ok(
    (await stat(absolute(evidencePaths.raw))).mtimeMs
      <= (await stat(absolute(evidencePaths.result))).mtimeMs,
  );
  assert.ok(
    (await stat(absolute(evidencePaths.result))).mtimeMs
      <= childFinalObserved,
  );
  assert.equal(
    rawBytes.toString('utf8').match(
      /^RUN_ID: writing-ai-requirements-v17-green-attempt-1-20260728$/gm,
    )?.length,
    1,
  );
  assert.equal(
    rawBytes.toString('utf8').match(
      /^INPUT_SHA256: sha256:b7e47946c3d3d5983e1101e6bd4ef124dc8ae0ed6412f85cc91147d08bb6470d$/gm,
    )?.length,
    1,
  );
});

test('v17 actual frozen verifier completes the exact-five lifecycle from stable bytes', async (t) => {
  const evidence = JSON.parse(
    await readFile(absolute(evidencePaths.evidence), 'utf8'),
  );
  const invocation = JSON.parse(
    await readFile(absolute(evidencePaths.invocation), 'utf8'),
  );
  const verifier = await loadFrozenVerifier(
    packageRoot,
    invocation.replay_verifier,
  );
  const runtime = await verifier.frozenRequirementsRuntime(
    packageRoot,
    17,
    invocation.frozen_inputs,
  );
  t.after(() => rm(runtime.root, { recursive: true, force: true }));
  await executeExactFiveLifecycle(
    t,
    runtime,
    packageRoot,
    invocation.frozen_inputs,
    await readFile(absolute(evidencePaths.raw), 'utf8'),
    evidence.artifact_ids,
  );
});
