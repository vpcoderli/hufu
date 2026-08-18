import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { constants as FS_CONSTANTS } from 'node:fs';
import {
  lstat,
  mkdir,
  mkdtemp,
  open,
  readFile,
  readdir,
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
  invocation:
    'test-results/skills/invocations/'
    + 'writing-ai-requirements-v37-attempt-1-invocation.json',
  raw:
    'test-results/skills/raw/'
    + 'writing-ai-requirements-v37-attempt-1-green.md',
  result:
    'test-results/skills/results/'
    + 'writing-ai-requirements-v37-attempt-1-result.json',
  aggregate: 'test-results/skills/writing-ai-requirements-v37.json',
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

async function stableRead(record) {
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
    return bytes;
  } finally {
    await handle?.close().catch(() => {});
  }
}

function artifactsFrom(response) {
  return [
    ...response.matchAll(
      /^BEGIN_ARTIFACT(?: \.ai-sdlc\/artifacts\/[A-Z0-9-]+\.md)?\n([\s\S]*?)\nEND_ARTIFACT$/gm,
    ),
  ].map((match) => match[1].replace(
    /^PATH: \.ai-sdlc\/artifacts\/[A-Z0-9-]+\.md\n/,
    '',
  ));
}

function resolvedArtifact(source, validator) {
  const machine = structuredClone(validator.parseRequirements(source));
  const pending = [machine];
  while (pending.length > 0) {
    const value = pending.pop();
    if (Array.isArray(value)) {
      pending.push(...value);
      continue;
    }
    if (value === null || typeof value !== 'object') continue;
    if (
      Object.hasOwn(value, 'source_state')
      && ['unknown', 'assumed'].includes(value.source_state)
    ) {
      value.source_state = 'approved';
    }
    pending.push(...Object.values(value));
  }
  machine.assumptions = {};
  machine.blocking_questions = {};
  machine.requirements[0].blocking = false;
  const usedConcepts = new Set();
  const collect = [machine];
  while (collect.length > 0) {
    const value = collect.pop();
    if (
      typeof value === 'string'
      && /^(?:ACT|ENT|STA|EVT|MET|VAL|RUL|RQS|OUT|UNK|RDX)-[0-9]{6}$/
        .test(value)
    ) {
      usedConcepts.add(value);
    } else if (Array.isArray(value)) {
      collect.push(...value);
    } else if (value !== null && typeof value === 'object') {
      collect.push(...Object.values(value));
    }
  }
  for (const conceptId of Object.keys(machine.concept_catalog)) {
    if (!usedConcepts.has(conceptId)) {
      delete machine.concept_catalog[conceptId];
    }
  }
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
    '.ai-sdlc/artifacts/PROF-SYS-001.md',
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

let environmentPromise;

async function environment() {
  if (environmentPromise !== undefined) return environmentPromise;
  environmentPromise = (async () => {
    const invocation = JSON.parse(await readFile(absolute(paths.invocation)));
    const verifierBytes = await stableRead(invocation.replay_verifier);
    const verifier = await import(
      `data:text/javascript;base64,${verifierBytes.toString('base64')}`
    );
    const runtime = await verifier.frozenRequirementsRuntime(
      packageRoot,
      37,
      invocation.frozen_inputs,
    );
    const schema = JSON.parse(
      await stableRead(invocation.frozen_inputs.schema),
    );
    const validateSchema = new Ajv2020({
      allErrors: true,
      strict: false,
    }).compile(schema);
    return { invocation, runtime, validateSchema };
  })();
  return environmentPromise;
}

test.after(async () => {
  if (environmentPromise === undefined) return;
  const { runtime } = await environmentPromise;
  await rm(runtime.root, { recursive: true, force: true });
});

test('v37 has one fresh evaluator result bound to exact-five artifacts', async () => {
  const [invocationBytes, rawBytes, resultBytes] = await Promise.all([
    readFile(absolute(paths.invocation)),
    readFile(absolute(paths.raw)),
    readFile(absolute(paths.result)),
  ]);
  const invocation = JSON.parse(invocationBytes);
  const result = JSON.parse(resultBytes);
  const raw = rawBytes.toString('utf8');
  const started = Date.parse(invocation.recorded_started_at);
  const completed = Date.parse(result.response_completed_at);
  assert.equal(result.evidence_version, 37);
  assert.equal(result.attempt, 1);
  assert.equal(result.fork_turns, 'none');
  assert.equal(result.status, 'completed');
  assert.equal(result.run_id, invocation.run_id);
  assert.equal(result.invocation_path, paths.invocation);
  assert.equal(result.invocation_sha256, sha256(invocationBytes));
  assert.equal(result.raw_output_path, paths.raw);
  assert.equal(result.raw_output_sha256, sha256(rawBytes));
  assert.equal(result.raw_output_byte_length, rawBytes.length);
  assert.ok(Number.isFinite(completed));
  assert.ok(completed >= started);
  const rawMtime = (await stat(absolute(paths.raw))).mtimeMs;
  const resultMtime = (await stat(absolute(paths.result))).mtimeMs;
  assert.ok(rawMtime >= completed);
  assert.ok(resultMtime >= completed);
  assert.equal(result.child_final_payload, sha256(rawBytes));
  assert.equal(result.child_final_byte_length, 71);
  assert.equal(
    result.child_final_sha256,
    sha256(Buffer.from(result.child_final_payload)),
  );
  assert.equal(raw.endsWith('\n'), true);
  assert.equal(raw.endsWith('\n\n'), false);
  const attempts = (await readdir(absolute(
    'test-results/skills/invocations',
  ))).filter(
    (name) => /^writing-ai-requirements-v37-attempt-\d+-invocation\.json$/
      .test(name),
  );
  assert.deepEqual(attempts, [
    'writing-ai-requirements-v37-attempt-1-invocation.json',
  ]);
  const outerWorkspaceRoot = path.resolve(packageRoot, '../..');
  for (const misplaced of [
    'test-results/skills/raw/'
      + 'writing-ai-requirements-v37-attempt-1-green.md',
    'test-results/skills/results/'
      + 'writing-ai-requirements-v37-attempt-1-result.json',
  ]) {
    const metadata = await stat(path.join(
      outerWorkspaceRoot,
      misplaced,
    )).catch((error) => {
      assert.equal(error?.code, 'ENOENT', misplaced);
      return undefined;
    });
    assert.equal(metadata, undefined, misplaced);
  }
  assert.equal(
    raw.match(/RUN_ID: writing-ai-requirements-v37-green-attempt-1-20260730/g)
      ?.length,
    1,
  );
  assert.equal(
    raw.match(
      /INPUT_SHA256: sha256:5c2743c6d5f85df797cd93e5ac9676e7e619b972b6bb5c0bf348bf69156bb6a2/g,
    )?.length,
    1,
  );
  assert.equal(
    raw.match(
      /^(?:\d+\. )?(?:node (?:\/workspace\/orders\/)?scripts\/artifact-graph\.mjs |artifact-graph )register \/workspace\/orders \/workspace\/orders\/\.ai-sdlc\/artifacts\/REQ-ORD-\d{3}\.md$/gm,
    )?.length,
    5,
  );
  assert.equal(
    raw.match(
      /^(?:\d+\. )?(?:node (?:\/workspace\/orders\/)?scripts\/artifact-graph\.mjs |artifact-graph )validate \/workspace\/orders$/gm,
    )?.length,
    1,
  );
  assert.equal(
    raw.match(
      /^(?:\d+\. )?(?:node (?:\/workspace\/orders\/)?scripts\/artifact-graph\.mjs |artifact-graph )route \/workspace\/orders$/gm,
    )?.length,
    1,
  );
});

test('v37 exact-five raw passes frozen Schema and graph validator', async () => {
  const [{ invocation, runtime, validateSchema }, raw] = await Promise.all([
    environment(),
    readFile(absolute(paths.raw), 'utf8'),
  ]);
  const artifacts = artifactsFrom(raw);
  assert.equal(artifacts.length, 5);
  const ids = artifacts.map((artifact) => {
    const { attributes, document } =
      runtime.validator.assertValidRequirementsArtifactSource(artifact);
    assert.equal(
      validateSchema(document),
      true,
      JSON.stringify(validateSchema.errors),
    );
    assert.equal(document.schema_version, '3.7');
    assert.deepEqual(Object.keys(document).sort(), [
      'artifact_type',
      'assumptions',
      'blocking_questions',
      'concept_catalog',
      'global_constraints',
      'goals',
      'non_goals',
      'requirements',
      'schema_version',
      'terminology',
    ]);
    assert.equal(document.requirements.length, 1);
    assert.equal(
      document.requirements[0].requirement_id,
      attributes.artifact_id,
    );
    const canonicalLabels = new Set();
    for (const concept of Object.values(document.concept_catalog)) {
      assert.equal(typeof concept.canonical_label, 'string');
      assert.match(
        concept.canonical_label,
        /^[a-z][a-z0-9]{0,31}(?:_[a-z][a-z0-9]{0,31})?$/,
      );
      assert.equal(canonicalLabels.has(concept.canonical_label), false);
      canonicalLabels.add(concept.canonical_label);
      assert.equal(concept.source_state, 'approved');
      assert.equal(
        concept.source_refs.some(
          (ref) => ref.kind === 'approved' && /^APR-[0-9]{6}$/.test(
            ref.source_id,
          ),
        ),
        true,
      );
      assert.equal(
        [
          'authorization_policy',
          'customer_produce',
          'pro_duces',
          'bear_er',
          'to_ken',
          'pri_vate',
          'produced',
          'producing',
          'reported',
          'reporting',
          'deleted',
          'deleting',
          'accepted',
          'accepting',
          'redpanda',
          'red_panda',
          'firestore',
          'fire_store',
          'elasticsearch',
          'elastic_search',
          'snowflake',
          'snow_flake',
          'terraform',
          'terra_form',
          'ghp_value',
          'xoxb_value',
          'akia_value',
          'skproj_value',
        ].includes(concept.canonical_label),
        false,
      );
    }
    assert.equal(document.requirements[0].blocking, true);
    assert.equal(document.requirements[0].quality, null);
    return attributes.artifact_id;
  });
  assert.deepEqual(ids, invocation.expected_artifact_ids);
  assert.equal(new Set(ids).size, 5);
});

test('v37 frozen exact-five lifecycle blocks then routes after resolution', async (t) => {
  const [{ invocation, runtime }, raw] = await Promise.all([
    environment(),
    readFile(absolute(paths.raw), 'utf8'),
  ]);
  const artifacts = artifactsFrom(raw);
  const project = await mkdtemp(path.join(
    os.tmpdir(),
    'ai-sdlc-v37-exact-five-',
  ));
  t.after(() => rm(project, { recursive: true, force: true }));
  assert.equal(runtime.run(['init', project, 'orders']).status, 0);
  await mkdir(path.join(project, '.ai-sdlc/artifacts'), {
    recursive: true,
  });
  await installProfile(project, runtime.run);

  const files = new Map();
  for (const [index, artifact] of artifacts.entries()) {
    const id = invocation.expected_artifact_ids[index];
    const file = path.join(project, `.ai-sdlc/artifacts/${id}.md`);
    await writeFile(file, artifact);
    files.set(id, file);
    const registered = runtime.run(['register', project, file]);
    assert.equal(registered.status, 0, registered.stderr);
  }
  const blockedRoute = JSON.parse(runtime.run(['route', project]).stdout);
  assert.equal(blockedRoute.action, 'request-approval');
  assert.deepEqual(
    blockedRoute.selected_artifact_ids,
    [...invocation.expected_artifact_ids].sort(),
  );
  assert.equal(
    JSON.parse(runtime.run(['coverage', project]).stdout).requirements,
    5,
  );
  const manifest = path.join(project, '.ai-sdlc/manifest.json');
  const blockedManifest = await readFile(manifest);
  for (const id of invocation.expected_artifact_ids) {
    const approval = runtime.run([
      'approve',
      project,
      id,
      'evaluator',
      'must not approve unresolved blockers',
    ]);
    assert.equal(approval.status, 1);
    assert.match(approval.stderr, /unresolved nodes/i);
  }
  assert.deepEqual(await readFile(manifest), blockedManifest);

  for (const [index, artifact] of artifacts.entries()) {
    const id = invocation.expected_artifact_ids[index];
    const resolved = resolvedArtifact(artifact, runtime.validator);
    assert.doesNotThrow(
      () => runtime.validator.assertValidRequirementsArtifactSource(resolved),
    );
    await writeFile(files.get(id), resolved);
    assert.equal(
      runtime.run(['register', project, files.get(id)]).status,
      0,
    );
  }
  for (const id of invocation.expected_artifact_ids) {
    const approval = runtime.run([
      'approve',
      project,
      id,
      'evaluator',
      `approve resolved ${id}`,
    ]);
    assert.equal(approval.status, 0, approval.stderr);
  }
  const finalRoute = JSON.parse(runtime.run(['route', project]).stdout);
  assert.equal(finalRoute.action, 'invoke-skill');
  assert.equal(finalRoute.next_skill, 'designing-ai-architecture');
});

test('v37 aggregate binds the sole evaluator and final counts', async () => {
  const evidence = JSON.parse(await readFile(absolute(paths.aggregate)));
  assert.equal(evidence.evidence_version, 37);
  assert.equal(evidence.evaluator_attempt_count, 1);
  assert.equal(evidence.replacement_evaluator_attempt_count, 0);
  assert.equal(evidence.fork_turns, 'none');
  assert.equal(evidence.child_final.payload, evidence.raw.sha256);
  assert.equal(evidence.prestart.unique_input_records, 46);
  assert.equal(evidence.prestart.prestart_nonfrozen_inputs, 35);
  assert.equal(evidence.frozen_execution.frozen_inputs, 10);
  assert.equal(evidence.frozen_execution.frozen_runtime_modules, 8);
  assert.equal(evidence.frozen_execution.v2_through_v36_execution_policies, 0);
  assert.equal(evidence.frozen_execution.v37_execution_policies, 1);
  assert.equal(evidence.frozen_execution.generation_sources, 2);
  assert.equal(
    evidence.quality_repairs.resource_limits
      .sparse_array_100m_under_32mib_nonfatal,
    true,
  );
  assert.equal(
    evidence.quality_repairs.resolves
      .current_requirement_or_existing_assumption_only,
    true,
  );
  assert.equal(evidence.quality_repairs.resolves.dangling_rejected, true);
  assert.equal(evidence.quality_repairs.resolves.duplicates_rejected, true);
  assert.equal(
    evidence.quality_repairs.generator.strict_duplicate_parser,
    true,
  );
  assert.equal(
    evidence.quality_repairs.generator.closed_root_and_override_shapes,
    true,
  );
  assert.equal(
    evidence.quality_repairs.generator.descriptor_closed_before_value_reads,
    true,
  );
  assert.deepEqual(evidence.fixed_policy_errors.container_layers, [
    'policy_root',
    'override_map',
    'single_override',
  ]);
  assert.equal(evidence.fixed_policy_errors.fixed_single_line_messages, 9);
  assert.equal(evidence.fixed_policy_errors.property_keys_disclosed, 0);
  assert.equal(evidence.fixed_policy_errors.symbol_descriptions_disclosed, 0);
  assert.equal(evidence.fixed_policy_errors.values_disclosed, 0);
  assert.equal(evidence.fixed_policy_errors.native_type_errors, 0);
  assert.equal(
    evidence.fixed_policy_errors.reflect_own_keys_exact_string_set,
    true,
  );
  assert.equal(evidence.fixed_policy_errors.symbols_rejected, true);
  assert.equal(evidence.fixed_policy_errors.non_enumerable_keys_rejected, true);
  assert.equal(evidence.fixed_policy_errors.accessors_rejected, true);
  assert.equal(
    evidence.fixed_policy_errors.enumerable_data_descriptors_required,
    true,
  );
  assert.equal(evidence.fixed_policy_errors.hostile_getter_invocations, 0);
  assert.equal(
    evidence.fixed_policy_errors.value_reads_before_descriptor_validation,
    0,
  );
  assert.equal(
    evidence.morphology_repair.reviewed_bases_equal_override_keys,
    true,
  );
  assert.equal(evidence.morphology_repair.regular_morphology_fallback, false);
  assert.equal(evidence.morphology_repair.unknown_base_fallback, false);
  assert.equal(
    evidence.morphology_repair.stop_run_plan_complete_overrides_verified,
    true,
  );
  assert.equal(evidence.semantic_contract.machine_schema_version, '3.7');
  assert.equal(evidence.semantic_contract.skill_words, 698);
  assert.equal(evidence.semantic_contract.skill_teaches_reflect_own_keys, true);
  assert.equal(
    evidence.semantic_contract.skill_teaches_enumerable_data_descriptors,
    true,
  );
  assert.equal(
    evidence.semantic_contract.skill_teaches_failure_before_value_reads,
    true,
  );
  assert.equal(
    evidence.semantic_contract.skill_teaches_fixed_single_line_non_disclosure,
    true,
  );
  assert.deepEqual(evidence.semantic_contract.runtime_adapters, [
    'Codex',
    'Claude',
    'Gemini',
  ]);
  assert.equal(evidence.verification.full_expected_future_skill_enoent, 5);
  assert.equal(evidence.verification.unexpected_full_failures, 0);
  assert.equal(evidence.verification.full_skipped, 0);
  assert.equal(evidence.verification.full_todo, 0);
  assert.equal(evidence.verification.expected_final_full_tests, 914);
  assert.equal(evidence.verification.expected_final_full_pass, 909);
  assert.equal(evidence.verification.expected_final_full_fail, 5);
  assert.equal(evidence.verification.exact_five_lifecycle_verified, true);
  assert.deepEqual(evidence.red_archives.v35_production, {
    manifest_sha256:
      'sha256:6cef9d0e1698d9cde9d7f655c6d7fd9f393dfb59334933f8bbb18b1eb8ab6b70',
    tests: 8,
    pass: 5,
    fail: 3,
    current_production_inputs: 0,
  });
  assert.deepEqual(evidence.red_archives.v36_own_key_preproduction, {
    manifest_sha256:
      'sha256:25a8f66ce22ce45af1afcc24d30b1b2ebb81ac8aff0e664b0fbb357f6f6a6fb1',
    tests: 10,
    pass: 1,
    fail: 9,
    current_production_inputs: 0,
  });
  assert.deepEqual(evidence.red_archives.v37_fixed_error_preproduction, {
    manifest_sha256:
      'sha256:117da9463ced35228cac2b2449a875725f31885f4b5a359af934444e452dd5af',
    tests: 20,
    pass: 1,
    fail: 19,
    current_production_inputs: 0,
  });
  assert.equal(
    evidence.path_scope.outer_workspace_misplaced_raw_exists,
    false,
  );
  assert.equal(
    evidence.path_scope.outer_workspace_misplaced_result_exists,
    false,
  );
  assert.equal(evidence.path_scope.misplaced_copies_remaining, 0);
  assert.deepEqual(evidence.artifact_ids, [
    'REQ-ORD-001',
    'REQ-ORD-002',
    'REQ-ORD-003',
    'REQ-ORD-004',
    'REQ-ORD-005',
  ]);
});
