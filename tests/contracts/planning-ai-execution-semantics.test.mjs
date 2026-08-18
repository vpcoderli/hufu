import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test, { after } from 'node:test';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

import { createStableAuthoringContext } from '../../lib/catalog-context.mjs';
import { selectAuthoringUpstreamArtifactIds } from '../../lib/authoring-phase-policy.mjs';
import { parseFrontmatter } from '../../lib/frontmatter.mjs';
import { approveArtifact } from '../../lib/graph.mjs';
import { parseStrictJson } from '../../lib/strict-json.mjs';
import {
  initProject,
  loadManifest,
  registerArtifact,
  saveManifest,
} from '../../lib/manifest.mjs';
import {
  machineFixture,
  registeredFixture,
} from '../helpers/artifact-catalog-fixtures.mjs';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const skillPath = path.join(packageRoot, 'skills/planning-ai-execution/SKILL.md');
const referencePath = path.join(
  packageRoot,
  'skills/planning-ai-execution/references/execution-plan-contract.md',
);

const ROOT_KEYS = [
  'schema_version', 'artifact_type', 'execution_plan_id', 'upstream_artifacts',
  'id_ledger', 'evidence_sources', 'tasks', 'coverage', 'blocking_unknowns',
];
const TASK_KEYS = [
  'artifact_id', 'task_id', 'title', 'dependency_ids', 'upstream_bindings', 'preconditions',
  'authorized_writes', 'red', 'green', 'verifications', 'resource_claims',
  'rollback', 'completion_evidence', 'source_refs', 'requirement_refs',
  'design_refs', 'test_refs',
];
const COMMAND_KEYS = [
  'executable', 'arguments', 'working_directory', 'executable_source_id',
];
const QUALIFIED_KEYS = ['artifact_id', 'record_id'];
const LOCATOR_KEYS = ['kind', 'value'];
const DESIGN_KINDS = new Set([
  'source-layout', 'file-change', 'symbol-change', 'signature', 'behavior',
  'state-transition', 'error-mapping', 'transaction-rule',
  'dependency-change', 'security-boundary', 'observability-change',
  'migration-rule', 'concurrency-rule',
]);
const DESIGN_PREFIX_KIND = {
  LAY: 'source-layout', FIL: 'file-change', SYM: 'symbol-change',
  SIG: 'signature', BEH: 'behavior', STA: 'state-transition',
  ERR: 'error-mapping', TXN: 'transaction-rule', DEP: 'dependency-change',
  SEC: 'security-boundary', OBS: 'observability-change',
  MIG: 'migration-rule', CON: 'concurrency-rule',
};
const RESOLUTION_MATRIX = {
  'Task.requirement_refs': { REQ: ['requirements'] },
  'Task.design_refs': Object.fromEntries(
    Object.keys(DESIGN_PREFIX_KIND).map((prefix) => [prefix, ['detailed-design']]),
  ),
  'Task.test_refs': { TCS: ['test-spec'] },
  'Write authorization.file_ref': { FIL: ['detailed-design'] },
  'Write authorization.symbol_refs': { SYM: ['detailed-design'] },
  'RED.assertion_ref': { TCS: ['test-spec'] },
  'Test case.behavior_refs': { BEH: ['detailed-design'] },
  'Behavior owner': { SYM: ['detailed-design'] },
  'Blocking unknown.resolution_owner': { ACT: ['architecture'] },
  'Blocking unknown.requirement_refs': { REQ: ['requirements'] },
};
const ARTIFACT_ID = /^(?:PROF|REQ|ARCH|HLD|DLD|TEST|PLAN)-[A-Z]{3}-[0-9]{3}$/;
const TASK_ARTIFACT_ID = /^TASK-[A-Z0-9]+-[0-9]{3}$/;
const LOCAL_ID = /^(?:SRC|TSK|UNK|LAY|FIL|SYM|SIG|BEH|STA|ERR|TXN|DEP|SEC|OBS|MIG|CON|TCS|ACT)-[0-9]{6}$/;
const SHA256 = /^sha256:[a-f0-9]{64}$/;
const UNICODE_SEPARATOR_CONFUSABLE = /[\u2044\u2215\u2216\u29F5\u29F8\uFF0F\uFE68\uFF3C]/u;
const ALL_SEPARATOR_CONFUSABLES = Object.freeze([
  ['U+2044', '\u2044'],
  ['U+2215', '\u2215'],
  ['U+2216', '\u2216'],
  ['U+29F5', '\u29F5'],
  ['U+29F8', '\u29F8'],
  ['U+FE68', '\uFE68'],
  ['U+FF0F', '\uFF0F'],
  ['U+FF3C', '\uFF3C'],
]);

const qualified = (artifact_id, record_id) => ({ artifact_id, record_id });
const refKey = (ref) => `${ref.artifact_id}#${ref.record_id}`;
const hashBytes = (bytes) => `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
const fakeHash = (digit) => `sha256:${digit.repeat(64)}`;

function assertExactKeys(value, keys, label) {
  assert.ok(value !== null && typeof value === 'object' && !Array.isArray(value), `${label} must be an object`);
  assert.deepEqual(Object.keys(value).sort(), [...keys].sort(), `${label} must be closed`);
}

function assertString(value, label) {
  assert.equal(typeof value, 'string', `${label} must be a string`);
  assert.ok(value.trim(), `${label} must be nonempty`);
}

function assertDenseArray(value, label, { nonempty = false } = {}) {
  assert.ok(Array.isArray(value), `${label} must be an array`);
  if (nonempty) assert.ok(value.length > 0, `${label} must contain 1..n values`);
  for (let index = 0; index < value.length; index += 1) {
    assert.ok(Object.hasOwn(value, index), `${label} must be dense`);
  }
}

function assertStringArray(value, label, options = {}) {
  assertDenseArray(value, label, options);
  for (const item of value) assertString(item, `${label}[]`);
  assert.equal(new Set(value).size, value.length, `${label} must be unique`);
}

function assertQualified(value, label) {
  assertExactKeys(value, QUALIFIED_KEYS, label);
  assert.match(value.artifact_id, ARTIFACT_ID, `${label}.artifact_id is invalid`);
  assert.ok(
    LOCAL_ID.test(value.record_id) || /^REQ-[A-Z]{3}-[0-9]{3}$/.test(value.record_id),
    `${label}.record_id is invalid`,
  );
}

function assertQualifiedArray(value, label, options = {}) {
  assertDenseArray(value, label, options);
  for (const item of value) assertQualified(item, `${label}[]`);
  assert.equal(new Set(value.map(refKey)).size, value.length, `${label} must be unique`);
}

function assertSafeRepositoryPath(value, label) {
  assertString(value, label);
  assert.equal(value, value.normalize('NFC'), `${label} must be NFC-normalized`);
  assert.ok(!path.posix.isAbsolute(value), `${label} must be repository-relative`);
  assert.ok(!/^[A-Za-z]:/.test(value), `${label} must reject a drive designator`);
  assert.ok(!value.includes('\\'), `${label} must use POSIX separators`);
  assert.ok(!/[\u0000-\u001F\u007F]/u.test(value), `${label} must reject ASCII controls`);
  assert.ok(!UNICODE_SEPARATOR_CONFUSABLE.test(value), `${label} must reject Unicode separator confusables`);
  assert.ok(!value.includes('//') && !value.endsWith('/'), `${label} must be normalized`);
  const segments = value.split('/');
  assert.ok(!segments.some((segment) => segment === '.' || segment === '..'), `${label} must reject traversal`);
  assert.ok(!segments.some((segment) => segment.includes(':')), `${label} must reject colon-bearing segments and ADS`);
  assert.equal(path.posix.normalize(value), value, `${label} must equal POSIX normalization`);
}

function machineContract(text) {
  const matches = [...text.matchAll(
    /(?:^|\n)## Skill Contract\s*\n+```yaml\s*\n([\s\S]*?)\n```(?:\n|$)/g,
  )];
  assert.equal(matches.length, 1, 'must have exactly one Skill Contract block');
  return parseFrontmatter(`---\n${matches[0][1]}\n---\n`).attributes.skill_contract;
}

function configureMachine(artifactType, artifactId) {
  const machine = machineFixture(artifactType);
  if (artifactType === 'requirements') {
    machine.requirements[0].requirement_id = artifactId;
  } else if (artifactType === 'architecture') {
    machine.architecture_id = artifactId;
    machine.blocking_unknowns = [];
  } else if (artifactType === 'high-level-design') {
    machine.high_level_design_id = artifactId;
    machine.blocking_unknowns = [];
  } else if (artifactType === 'detailed-design') {
    machine.detailed_design_id = artifactId;
    machine.blocking_unknowns = [];
    machine.files[0].path = 'src/alpha.mjs';
    machine.files[0].change_kind = 'modify';
    machine.files[0].symbol_ids = ['SYM-000001'];
    machine.symbols[0].file_id = 'FIL-000001';
    machine.symbols[0].qualified_name = 'Alpha.run';
    machine.symbols[0].change_kind = 'modify';
    machine.symbols[0].behavior_ids = ['BEH-000001'];
    machine.behaviors[0].symbol_id = 'SYM-000001';
  } else if (artifactType === 'test-spec') {
    machine.test_spec_id = artifactId;
    machine.blocking_unknowns = [];
    const testCase = machine.cases[0];
    testCase.name = 'Alpha RED behavior';
    testCase.target = {
      kind: 'behavior',
      upstream_ref: qualified('DLD-EXE-001', 'BEH-000001'),
      public_locator: 'Alpha.run',
    };
    testCase.level = 'unit';
    testCase.command = {
      executable: '/usr/bin/env',
      executable_source_id: 'SRC-000001',
      arguments: ['node', '--test', 'tests/alpha.test.mjs'],
      working_directory: 'tests',
    };
    testCase.red_observation = {
      expected_exit_code: 1,
      assertion_id: `${artifactId}#${testCase.case_id}::red`,
      operator: 'strict-not-equal',
      expected_value: 'ready',
      observed_value: 'missing',
    };
    testCase.configuration = { files: [], environment: ['TZ=UTC'], options: [] };
    testCase.action = { operation: 'invoke Alpha.run', inputs: ['fixture:alpha'] };
    testCase.oracle = {
      observation: 'Alpha.run return value',
      observation_point: 'public-interface',
      comparator: 'strict-equal',
      expected: 'ready',
      basis_ref: qualified('REQ-EXE-001', 'REQ-EXE-001'),
    };
    testCase.behavior_refs = [qualified('DLD-EXE-001', 'BEH-000001')];
    testCase.determinism = {
      clock: 'fixed', randomness: 'seeded', scheduling: 'serial',
      external_io: 'none', repeat_policy: 'one deterministic run',
    };
    testCase.evidence = { captures: ['exit-code'], redactions: [], retention: 'plan run' };
    testCase.source_refs = ['SRC-000001'];
    testCase.requirement_refs = [qualified('REQ-EXE-001', 'REQ-EXE-001')];
  }
  return machine;
}

function replaceStringDeep(value, from, to) {
  if (Array.isArray(value)) {
    for (let index = 0; index < value.length; index += 1) {
      if (value[index] === from) value[index] = to;
      else replaceStringDeep(value[index], from, to);
    }
  } else if (value !== null && typeof value === 'object') {
    for (const key of Object.keys(value)) {
      if (value[key] === from) value[key] = to;
      else replaceStringDeep(value[key], from, to);
    }
  }
}

function deepFreeze(value, seen = new Set()) {
  if (value === null || typeof value !== 'object' || seen.has(value)) return value;
  seen.add(value);
  for (const child of Object.values(value)) deepFreeze(child, seen);
  return Object.freeze(value);
}

const temporaryRoots = [];
const PUBLIC_CONTEXT_INSTANCES = new WeakSet();
const EXECUTABLE_RECEIPTS = new WeakSet();
const REGISTERED_PLAN_ARTIFACT_RECEIPTS = new WeakSet();
const REGISTERED_PLAN_ARTIFACT_SNAPSHOTS = new WeakMap();
const PRIOR_PLAN_MAPPING_RECEIPTS = new WeakSet();
const PRIOR_PLAN_MAPPING_SNAPSHOTS = new WeakMap();

after(async () => {
  await Promise.all(temporaryRoots.map((root) => rm(root, { recursive: true, force: true })));
});

async function installArtifact(root, artifactType, artifactId, relations = {}, mutate) {
  const machine = configureMachine(artifactType, artifactId);
  if (artifactType === 'requirements') {
    replaceStringDeep(machine, 'REQ-ORD-001', artifactId);
  }
  mutate?.(machine);
  const fixture = registeredFixture(artifactType, {
    artifactId,
    machine,
    relations,
  });
  const artifactPath = path.join(root, `${artifactId}.md`);
  await writeFile(artifactPath, fixture.bytes);
  await registerArtifact(root, artifactPath);
}

async function buildPlanContext({ extraBehavior = false, extraTestCommand = null } = {}) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ai-sdlc-plan-context-'));
  temporaryRoots.push(root);
  await initProject(root, 'catalog-project');
  await installArtifact(root, 'project-profile', 'PROF-EXE-001');
  await installArtifact(root, 'requirements', 'REQ-EXE-001', {
    depends_on: ['PROF-EXE-001'],
  });
  let manifest = await loadManifest(root);
  approveArtifact(manifest, 'REQ-EXE-001', 'test-authority', 'approved exact full Markdown');
  await saveManifest(root, manifest);
  await installArtifact(root, 'architecture', 'ARCH-EXE-001', {
    depends_on: ['PROF-EXE-001', 'REQ-EXE-001'],
    satisfies: ['REQ-EXE-001'],
  });
  manifest = await loadManifest(root);
  approveArtifact(manifest, 'ARCH-EXE-001', 'test-authority', 'approved exact full Markdown');
  await saveManifest(root, manifest);
  await installArtifact(root, 'high-level-design', 'HLD-EXE-001', {
    depends_on: ['PROF-EXE-001', 'REQ-EXE-001', 'ARCH-EXE-001'],
    satisfies: ['REQ-EXE-001'],
  });
  await installArtifact(root, 'detailed-design', 'DLD-EXE-001', {
    depends_on: ['PROF-EXE-001', 'REQ-EXE-001', 'ARCH-EXE-001', 'HLD-EXE-001'],
    satisfies: ['REQ-EXE-001'],
  }, (machine) => {
    if (extraBehavior) {
      machine.behaviors.push({
        ...structuredClone(machine.behaviors[0]),
        behavior_id: 'BEH-000002',
      });
    }
  });
  await installArtifact(root, 'test-spec', 'TEST-EXE-001', {
    depends_on: [
      'PROF-EXE-001', 'REQ-EXE-001', 'ARCH-EXE-001', 'HLD-EXE-001',
      'DLD-EXE-001',
    ],
    satisfies: ['REQ-EXE-001'],
  }, (machine) => {
    if (extraTestCommand !== null) {
      const secondCase = structuredClone(machine.cases[0]);
      secondCase.case_id = 'TCS-000002';
      secondCase.red_observation.assertion_id = 'TEST-EXE-001#TCS-000002::red';
      secondCase.setup[0].step_id = 'STP-000003';
      secondCase.teardown[0].step_id = 'STP-000004';
      if (extraTestCommand === 'distinct') {
        secondCase.command.arguments = ['node', '--test', 'tests/beta.test.mjs'];
      }
      machine.cases.push(secondCase);
      machine.id_ledger.high_water_marks.TCS = 2;
      machine.id_ledger.high_water_marks.STP = 4;
    }
  });
  manifest = await loadManifest(root);
  assert.deepEqual(
    [...selectAuthoringUpstreamArtifactIds(manifest, 'planning-ai-execution')],
    [
      'PROF-EXE-001', 'REQ-EXE-001', 'ARCH-EXE-001', 'HLD-EXE-001',
      'DLD-EXE-001', 'TEST-EXE-001',
    ],
  );
  const context = await createStableAuthoringContext({
    root,
    expectedSkill: 'planning-ai-execution',
  });
  PUBLIC_CONTEXT_INSTANCES.add(context);
  return { root, context };
}

function issueExecutableAuthority() {
  const receipt = deepFreeze({
    authority_version: 'ai-sdlc/executable-authority/1',
    status: 'ready',
    reason_code: null,
    entries: [{ source_id: 'SRC-000001', executable: '/usr/bin/env' }],
  });
  EXECUTABLE_RECEIPTS.add(receipt);
  return receipt;
}

function registeredPlanBytes(plan) {
  return registeredFixture('execution-plan', {
    artifactId: plan.execution_plan_id,
    declaredStatus: 'ready',
    effectiveStatus: 'ready',
    machine: plan,
    projectId: 'catalog-project',
    relations: {
      depends_on: plan.upstream_artifacts.map(({ artifact_id }) => artifact_id),
    },
  }).bytes;
}

function observeRegisteredPlanArtifact({
  authoringContext,
  registeredPlanMarkdown,
}) {
  assert.ok(
    PUBLIC_CONTEXT_INSTANCES.has(authoringContext),
    'registered Plan observer requires the exact public context instance',
  );
  assert.ok(
    registeredPlanMarkdown === null
      || registeredPlanMarkdown instanceof Uint8Array,
    'registered Plan observer requires full Markdown bytes or explicit null',
  );
  const status = registeredPlanMarkdown === null ? 'absent' : 'present';
  const receipt = deepFreeze({
    observation_version: 'ai-sdlc/registered-plan-artifact-observation/1',
    status,
  });
  REGISTERED_PLAN_ARTIFACT_RECEIPTS.add(receipt);
  REGISTERED_PLAN_ARTIFACT_SNAPSHOTS.set(receipt, {
    authoringContext,
    sourceBytes: registeredPlanMarkdown === null
      ? null
      : new Uint8Array(registeredPlanMarkdown),
    status,
  });
  return receipt;
}

function parseRegisteredPlanMarkdown(registeredPlanMarkdown) {
  assert.ok(
    registeredPlanMarkdown instanceof Uint8Array,
    'registered prior Plan observation must contain full Markdown bytes',
  );
  const source = new TextDecoder('utf-8', { fatal: true })
    .decode(registeredPlanMarkdown);
  const { attributes, body } = parseFrontmatter(source);
  assertExactKeys(attributes, [
    'schema_version', 'artifact_id', 'artifact_type', 'project_id', 'status',
    'depends_on', 'satisfies', 'verified_by', 'implemented_by', 'supersedes',
  ], 'Registered prior Plan frontmatter');
  assert.equal(attributes.schema_version, '1.0');
  assert.equal(attributes.artifact_type, 'execution-plan');
  assert.match(attributes.artifact_id, /^PLAN-[A-Z]{3}-[0-9]{3}$/);
  assert.equal(attributes.project_id, 'catalog-project');
  assert.ok(['ready', 'blocked'].includes(attributes.status));

  const matches = [...body.matchAll(
    /(?:^|\n)## Machine Execution Plan\n```json\n([\s\S]*?)\n```(?:\n|$)/g,
  )];
  assert.equal(matches.length, 1, 'registered prior Plan must contain exactly one Machine Execution Plan JSON block');
  const document = parseStrictJson(matches[0][1], 'Registered prior Plan Machine JSON');
  assertExactKeys(document, ROOT_KEYS, 'Registered prior Plan');
  assert.equal(document.schema_version, '1.0');
  assert.equal(document.artifact_type, 'execution-plan');
  assert.equal(
    document.execution_plan_id,
    attributes.artifact_id,
    'registered prior Plan machine identity must equal frontmatter identity',
  );
  assertDenseArray(document.tasks, 'Registered prior Plan tasks', { nonempty: true });
  for (const task of document.tasks) {
    assertExactKeys(task, TASK_KEYS, 'Registered prior Plan Task');
  }
  return document;
}

function issuePriorPlanMappingAuthority(input) {
  assertExactKeys(
    input,
    ['authoringContext', 'registeredPlanArtifactReceipt'],
    'Prior Plan mapping issuer input must be closed and contain one registered Plan artifact receipt',
  );
  const { authoringContext, registeredPlanArtifactReceipt } = input;
  assert.ok(
    PUBLIC_CONTEXT_INSTANCES.has(authoringContext),
    'prior Plan mapping authority requires the exact public context instance',
  );
  assert.ok(
    REGISTERED_PLAN_ARTIFACT_RECEIPTS.has(registeredPlanArtifactReceipt),
    'prior Plan mapping issuer requires the exact runtime-observed registered Plan artifact receipt',
  );
  const observed = REGISTERED_PLAN_ARTIFACT_SNAPSHOTS.get(
    registeredPlanArtifactReceipt,
  );
  assert.notEqual(observed, undefined, 'registered Plan artifact private observation is missing');
  assert.equal(
    observed.authoringContext,
    authoringContext,
    'registered Plan artifact observation is bound to a different public context',
  );
  assert.equal(registeredPlanArtifactReceipt.status, observed.status);
  const absent = observed.status === 'absent';

  let priorPlanId = null;
  let priorPlanContentHash = null;
  let taskMappings = [];
  if (!absent) {
    const registeredPlanSnapshot = parseRegisteredPlanMarkdown(
      observed.sourceBytes,
    );
    const artifactIds = new Set();
    const taskIds = new Set();
    taskMappings = registeredPlanSnapshot.tasks.map((task) => {
      assert.match(task.artifact_id, TASK_ARTIFACT_ID, 'Registered prior Task.artifact_id is invalid');
      assert.match(task.task_id, /^TSK-[0-9]{6}$/, 'Registered prior Task.task_id is invalid');
      assert.ok(
        !artifactIds.has(task.artifact_id) && !taskIds.has(task.task_id),
        'registered prior Task mapping must be one-to-one',
      );
      artifactIds.add(task.artifact_id);
      taskIds.add(task.task_id);
      return { artifact_id: task.artifact_id, task_id: task.task_id };
    });
    priorPlanId = registeredPlanSnapshot.execution_plan_id;
    priorPlanContentHash = hashBytes(observed.sourceBytes);
  }

  const receipt = deepFreeze({
    authority_version: 'ai-sdlc/prior-plan-mapping-authority/1',
    status: absent ? 'absent' : 'present',
    reason_code: absent ? 'NO_REGISTERED_PRIOR_PLAN' : null,
    prior_plan_id: priorPlanId,
    prior_plan_content_hash: priorPlanContentHash,
    task_mappings: taskMappings,
  });
  PRIOR_PLAN_MAPPING_RECEIPTS.add(receipt);
  PRIOR_PLAN_MAPPING_SNAPSHOTS.set(receipt, deepFreeze({
    authoringContext,
    registeredPlanArtifactReceipt,
    status: receipt.status,
    reasonCode: receipt.reason_code,
    priorPlanId,
    priorPlanContentHash,
    taskMappings: structuredClone(taskMappings),
  }));
  return receipt;
}

const baseContextFixture = await buildPlanContext();
const expandedContextFixture = await buildPlanContext({ extraBehavior: true });
const sharedTestCommandContextFixture = await buildPlanContext({
  extraTestCommand: 'shared',
});
const distinctTestCommandContextFixture = await buildPlanContext({
  extraTestCommand: 'distinct',
});

function authorityModel({
  executableReady = false,
  expanded = false,
  extraTestCommand = null,
  registeredPlanMarkdown = null,
} = {}) {
  const authoringContext = extraTestCommand === 'shared'
    ? sharedTestCommandContextFixture.context
    : extraTestCommand === 'distinct'
      ? distinctTestCommandContextFixture.context
      : expanded
        ? expandedContextFixture.context
        : baseContextFixture.context;
  const registeredPlanArtifactReceipt = observeRegisteredPlanArtifact({
    authoringContext,
    registeredPlanMarkdown,
  });
  return Object.freeze({
    authoringContext,
    executableAuthority: executableReady
      ? issueExecutableAuthority()
      : authoringContext.authority_receipts.executable,
    priorPlanMappingAuthority: issuePriorPlanMappingAuthority({
      authoringContext,
      registeredPlanArtifactReceipt,
    }),
  });
}

function authoritativeProjections(model) {
  assert.notEqual(
    model?.priorPlanMappingAuthority,
    undefined,
    'prior Plan mapping authority receipt is required',
  );
  assertExactKeys(
    model,
    ['authoringContext', 'executableAuthority', 'priorPlanMappingAuthority'],
    'PLAN authority input',
  );
  const context = model.authoringContext;
  assert.ok(PUBLIC_CONTEXT_INSTANCES.has(context), 'public createStableAuthoringContext instance is required');
  assert.equal(context.context_version, 'ai-sdlc/authoring-context/1');
  assert.equal(context.expected_skill, 'planning-ai-execution');
  assert.deepEqual(
    context.ordered_projections.map(({ artifact_id }) => artifact_id),
    context.ordered_artifact_ids,
    'every phase-selected artifact needs one ordered projection',
  );
  const projections = new Map();
  for (const row of context.ordered_projections) {
    assert.equal(row.artifact_id, row.projection.artifact_id);
    assert.equal(row.artifact_type, row.projection.artifact_type);
    assert.equal(row.artifact_content_hash, row.projection.artifact_content_hash);
    assert.match(row.projection_hash, SHA256);
    assert.equal(row.projection.projection_version, 'ai-sdlc/catalog-projection/1');
    assert.ok(Object.isFrozen(row.projection), 'public context Projection v1 must be frozen');
    projections.set(row.artifact_id, row.projection);
  }
  return projections;
}

function deriveDomains(projections, upstreams) {
  const domains = { requirements: [], designs: [], tests: [] };
  for (const upstream of upstreams) {
    const projection = projections.get(upstream.artifact_id);
    for (const [recordId, descriptor] of Object.entries(projection.records)) {
      if (projection.artifact_type === 'requirements' && descriptor.kind === 'requirement') {
        domains.requirements.push(qualified(upstream.artifact_id, recordId));
      }
      if (projection.artifact_type === 'detailed-design' && DESIGN_KINDS.has(descriptor.kind)) {
        domains.designs.push(qualified(upstream.artifact_id, recordId));
      }
      if (projection.artifact_type === 'test-spec' && descriptor.kind === 'test-case') {
        domains.tests.push(qualified(upstream.artifact_id, recordId));
      }
    }
  }
  return domains;
}

function validateExecutableAuthority(receipt, authoringContext) {
  if (receipt === authoringContext.authority_receipts.executable) {
    assert.equal(receipt.status, 'blocked', 'public context default executable authority must be blocked');
  } else {
    assert.ok(EXECUTABLE_RECEIPTS.has(receipt), 'closed executable authority must come from its independent issuer');
  }
  assertExactKeys(receipt, ['authority_version', 'status', 'reason_code', 'entries'], 'Executable authority receipt');
  assert.equal(receipt.authority_version, 'ai-sdlc/executable-authority/1');
  assert.ok(['ready', 'blocked'].includes(receipt.status));
  assertDenseArray(receipt.entries, 'Executable authority entries');
  const ids = new Set();
  for (const entry of receipt.entries) {
    assertExactKeys(entry, ['source_id', 'executable'], 'Executable authority entry');
    assert.match(entry.source_id, /^SRC-[0-9]{6}$/);
    assert.ok(path.posix.isAbsolute(entry.executable), 'authorized executable must be absolute');
    assert.ok(!ids.has(entry.source_id), 'executable authority source IDs must be unique');
    ids.add(entry.source_id);
  }
  if (receipt.status === 'ready') assert.equal(receipt.reason_code, null);
  if (receipt.status === 'blocked') {
    assertString(receipt.reason_code, 'Executable authority reason_code');
    assert.equal(receipt.entries.length, 0, 'blocked executable authority must be closed empty');
  }
  return new Map(receipt.entries.map((entry) => [entry.source_id, entry.executable]));
}

function validatePriorPlanMappingAuthority(receipt, authoringContext) {
  assert.ok(
    PRIOR_PLAN_MAPPING_RECEIPTS.has(receipt),
    'prior Plan mapping authority must be the exact receipt from its independent runtime issuer',
  );
  assertExactKeys(receipt, [
    'authority_version', 'status', 'reason_code', 'prior_plan_id',
    'prior_plan_content_hash', 'task_mappings',
  ], 'Prior Plan mapping authority receipt');
  assert.equal(receipt.authority_version, 'ai-sdlc/prior-plan-mapping-authority/1');
  assert.ok(['absent', 'present'].includes(receipt.status));
  assertDenseArray(receipt.task_mappings, 'Prior Plan mapping authority task_mappings');

  const issued = PRIOR_PLAN_MAPPING_SNAPSHOTS.get(receipt);
  assert.notEqual(issued, undefined, 'prior Plan mapping authority private snapshot is missing');
  assert.equal(
    issued.authoringContext,
    authoringContext,
    'prior Plan mapping authority is bound to a different public context',
  );
  assert.equal(receipt.status, issued.status);
  assert.equal(receipt.reason_code, issued.reasonCode);
  assert.equal(receipt.prior_plan_id, issued.priorPlanId);
  assert.equal(receipt.prior_plan_content_hash, issued.priorPlanContentHash);
  assert.deepEqual(receipt.task_mappings, issued.taskMappings);

  if (receipt.status === 'absent') {
    assert.equal(receipt.reason_code, 'NO_REGISTERED_PRIOR_PLAN');
    assert.equal(receipt.prior_plan_id, null);
    assert.equal(receipt.prior_plan_content_hash, null);
    assert.deepEqual(receipt.task_mappings, []);
  } else {
    assert.equal(receipt.reason_code, null);
    assert.match(receipt.prior_plan_id, /^PLAN-[A-Z]{3}-[0-9]{3}$/);
    assert.match(receipt.prior_plan_content_hash, SHA256);
    assertDenseArray(receipt.task_mappings, 'Prior Plan mapping authority task_mappings', { nonempty: true });
    const artifactIds = new Set();
    const taskIds = new Set();
    for (const mapping of receipt.task_mappings) {
      assertExactKeys(mapping, ['artifact_id', 'task_id'], 'Prior Plan Task mapping');
      assert.match(mapping.artifact_id, TASK_ARTIFACT_ID);
      assert.match(mapping.task_id, /^TSK-[0-9]{6}$/);
      assert.ok(
        !artifactIds.has(mapping.artifact_id) && !taskIds.has(mapping.task_id),
        'prior Plan Task mapping must be one-to-one',
      );
      artifactIds.add(mapping.artifact_id);
      taskIds.add(mapping.task_id);
    }
  }
  return issued;
}

function enforcePriorPlanTaskMapping(document, issuedAuthority) {
  if (issuedAuthority.status === 'absent') return;
  assert.equal(
    document.execution_plan_id,
    issuedAuthority.priorPlanId,
    'repair Plan identity must equal the registered prior Plan identity',
  );
  const artifactByTask = new Map(
    issuedAuthority.taskMappings.map(({ task_id, artifact_id }) => [task_id, artifact_id]),
  );
  const taskByArtifact = new Map(
    issuedAuthority.taskMappings.map(({ artifact_id, task_id }) => [artifact_id, task_id]),
  );
  for (const task of document.tasks) {
    const priorArtifactId = artifactByTask.get(task.task_id);
    const priorTaskId = taskByArtifact.get(task.artifact_id);
    assert.ok(
      (priorArtifactId === undefined || priorArtifactId === task.artifact_id)
      && (priorTaskId === undefined || priorTaskId === task.task_id),
      'stable repair must not rebind Task artifact_id or task_id',
    );
  }
}

function resolveProjectionLocator(projection, locator) {
  assertExactKeys(locator, LOCATOR_KEYS, 'Projection locator');
  if (locator.kind === 'record') {
    assert.ok(Object.hasOwn(projection.records, locator.value), 'Catalog record locator does not resolve');
    return projection.records[locator.value];
  }
  if (locator.kind === 'field') {
    assert.ok(locator.value.startsWith('/'), 'field locator must be an RFC 6901 JSON Pointer');
    assert.ok(Object.hasOwn(projection.fields, locator.value), 'Catalog field locator does not resolve');
    return projection.fields[locator.value];
  }
  assert.fail(`unsupported Projection content locator: ${locator.kind}`);
}

function resolveQualifiedReference(ref, field, upstreamById, projections) {
  assertQualified(ref, field);
  const prefix = ref.record_id.slice(0, ref.record_id.indexOf('-'));
  const allowed = RESOLUTION_MATRIX[field];
  assert.notEqual(allowed, undefined, `missing resolution policy: ${field}`);
  assert.ok(Object.hasOwn(allowed, prefix), `wrong semantic kind for ${field}`);
  const upstream = upstreamById.get(ref.artifact_id);
  assert.notEqual(upstream, undefined, `qualified reference artifact is not selected: ${field}`);
  assert.ok(allowed[prefix].includes(upstream.artifact_type), `wrong artifact type for ${field}`);
  if (prefix === 'REQ') {
    assert.equal(ref.record_id, ref.artifact_id, 'Requirement record_id must equal artifact_id');
  }
  const descriptor = resolveProjectionLocator(
    projections.get(ref.artifact_id),
    { kind: 'record', value: ref.record_id },
  );
  const expectedKind = prefix === 'REQ' ? 'requirement'
    : prefix === 'TCS' ? 'test-case'
      : prefix === 'ACT' ? 'actor'
        : DESIGN_PREFIX_KIND[prefix];
  assert.equal(descriptor.kind, expectedKind, `projection semantic kind mismatch for ${field}`);
  return descriptor;
}

function resolveEvidence(source, status, projections, executableBySource) {
  const projection = projections.get(source.artifact_id);
  assert.notEqual(projection, undefined, 'Evidence artifact must be phase-selected');
  if (source.locator.kind === 'record' || source.locator.kind === 'field') {
    return resolveProjectionLocator(projection, source.locator);
  }
  if (source.locator.kind === 'approval') {
    assert.ok(['requirements', 'architecture'].includes(projection.artifact_type), 'approval locator needs an approval-bearing projection');
    assert.equal(projection.effective_status, 'approved', 'approval locator needs effective approved status');
    assert.equal(source.locator.value, projection.artifact_id, 'approval locator must name its projected artifact');
    return projection;
  }
  if (source.locator.kind === 'executable') {
    if (executableBySource.size === 0) return null;
    assert.equal(
      executableBySource.get(source.source_id),
      source.locator.value,
      'executable locator must resolve through the separate receipt',
    );
    return source.locator.value;
  }
  assert.fail(`unsupported Evidence locator kind: ${source.locator.kind}`);
}

function assertCommand(command, task, status, evidenceById, executableBySource) {
  assertExactKeys(command, COMMAND_KEYS, 'Command');
  assertString(command.executable, 'Command.executable');
  assert.ok(path.posix.isAbsolute(command.executable), 'Command.executable must be absolute');
  assertStringArray(command.arguments, 'Command.arguments', { nonempty: true });
  assertSafeRepositoryPath(command.working_directory, 'Command.working_directory');
  assert.match(command.executable_source_id, /^SRC-[0-9]{6}$/);
  assert.ok(task.source_refs.includes(command.executable_source_id), 'Command executable source must be Task-bound');
  const evidence = evidenceById.get(command.executable_source_id);
  assert.notEqual(evidence, undefined, 'Command executable source is dangling');
  assert.equal(evidence.locator.kind, 'executable', 'Command executable source must use executable authority');
  if (status === 'ready') {
    assert.equal(
      executableBySource.get(command.executable_source_id),
      command.executable,
      'Command executable must equal executable-authority entry',
    );
  }
}

function ancestors(taskId, tasksById, seen = new Set()) {
  if (seen.has(taskId)) return seen;
  seen.add(taskId);
  const task = tasksById.get(taskId);
  for (const dependencyId of task.dependency_ids) ancestors(dependencyId, tasksById, seen);
  return seen;
}

function checkPlan(document, status, model) {
  assertExactKeys(document, ROOT_KEYS, 'Root');
  assert.equal(document.schema_version, '1.0');
  assert.equal(document.artifact_type, 'execution-plan');
  assert.match(document.execution_plan_id, /^PLAN-[A-Z]{3}-[0-9]{3}$/);

  assertExactKeys(document.id_ledger, ['high_water_marks', 'retired_ids'], 'ID ledger');
  assertExactKeys(document.id_ledger.high_water_marks, ['PLAN', 'SRC', 'TSK', 'UNK'], 'High-water marks');
  for (const [prefix, value] of Object.entries(document.id_ledger.high_water_marks)) {
    assert.ok(Number.isSafeInteger(value) && value >= 0, `${prefix} high-water must be nonnegative`);
  }
  assertStringArray(document.id_ledger.retired_ids, 'ID ledger.retired_ids');
  const retiredIds = new Set(document.id_ledger.retired_ids);
  for (const retiredId of document.id_ledger.retired_ids) {
    const match = retiredId.match(/^(SRC|TSK|UNK)-([0-9]{6})$/);
    assert.notEqual(match, null, 'retired ID must use SRC, TSK, or UNK');
    assert.ok(Number(match[2]) <= document.id_ledger.high_water_marks[match[1]], 'retired ID exceeds high-water');
  }
  const assertActiveLedgerId = (id, prefix, label) => {
    const suffix = Number(id.slice(id.lastIndexOf('-') + 1));
    assert.ok(suffix <= document.id_ledger.high_water_marks[prefix], `${label} ID exceeds high-water`);
    assert.ok(!retiredIds.has(id), 'retired ID must not remain active or be reused');
  };
  assertActiveLedgerId(document.execution_plan_id, 'PLAN', 'Plan');
  const allActiveIds = new Set([document.execution_plan_id]);

  const projections = authoritativeProjections(model);
  const priorPlanMappingAuthority = validatePriorPlanMappingAuthority(
    model.priorPlanMappingAuthority,
    model.authoringContext,
  );
  const executableReceipt = model.executableAuthority;
  const executableBySource = validateExecutableAuthority(executableReceipt, model.authoringContext);
  if (status === 'ready') {
    assert.equal(executableReceipt.status, 'ready', 'ready Plan requires ready executable authority');
  }
  assertDenseArray(document.upstream_artifacts, 'upstream_artifacts', { nonempty: true });
  const expectedUpstreams = model.authoringContext.ordered_projections.map((row) => ({
    artifact_id: row.artifact_id,
    artifact_type: row.artifact_type,
    status: row.projection.effective_status,
    content_hash: row.artifact_content_hash,
  }));
  assert.deepEqual(document.upstream_artifacts, expectedUpstreams, 'upstream_artifacts must equal phase policy order and hashes');
  const upstreamById = new Map(document.upstream_artifacts.map((entry) => [entry.artifact_id, entry]));

  assertDenseArray(document.evidence_sources, 'evidence_sources', { nonempty: true });
  const evidenceById = new Map();
  for (const source of document.evidence_sources) {
    assertExactKeys(source, ['source_id', 'kind', 'artifact_id', 'locator', 'content_hash'], 'Evidence source');
    assert.match(source.source_id, /^SRC-[0-9]{6}$/);
    assertActiveLedgerId(source.source_id, 'SRC', 'Evidence source');
    assert.ok(!allActiveIds.has(source.source_id), 'active IDs must be unique');
    allActiveIds.add(source.source_id);
    assert.equal(source.kind, 'artifact');
    assertExactKeys(source.locator, LOCATOR_KEYS, 'Evidence locator');
    assert.ok(['record', 'field', 'approval', 'executable'].includes(source.locator.kind));
    assertString(source.locator.value, 'Evidence locator.value');
    const upstream = upstreamById.get(source.artifact_id);
    assert.notEqual(upstream, undefined, 'Evidence artifact is not selected');
    assert.equal(source.content_hash, upstream.content_hash, 'Evidence content hash mismatch');
    assert.ok(!evidenceById.has(source.source_id), 'duplicate Evidence source ID');
    evidenceById.set(source.source_id, source);
    resolveEvidence(source, status, projections, executableBySource);
  }

  assertDenseArray(document.tasks, 'tasks', { nonempty: true });
  const tasksById = new Map();
  const taskBehaviorOwners = new Map();
  const taskIdByArtifactId = new Map();
  const artifactIdByTaskId = new Map();
  const candidateArtifactIds = new Set([
    document.execution_plan_id,
    ...document.upstream_artifacts.map(({ artifact_id }) => artifact_id),
  ]);
  for (const task of document.tasks) {
    assertExactKeys(task, TASK_KEYS, 'Task');
    assert.match(
      task.artifact_id,
      TASK_ARTIFACT_ID,
      'Task.artifact_id must match ^TASK-[A-Z0-9]+-[0-9]{3}$',
    );
    assert.match(task.task_id, /^TSK-[0-9]{6}$/);
    assert.ok(
      !taskIdByArtifactId.has(task.artifact_id)
      && !artifactIdByTaskId.has(task.task_id),
      'Task artifact_id-task_id mapping must be one-to-one',
    );
    assert.ok(!candidateArtifactIds.has(task.artifact_id), 'Task artifact_id must be candidate-global unique');
    taskIdByArtifactId.set(task.artifact_id, task.task_id);
    artifactIdByTaskId.set(task.task_id, task.artifact_id);
    candidateArtifactIds.add(task.artifact_id);
    assertActiveLedgerId(task.task_id, 'TSK', 'Task');
    assert.ok(!allActiveIds.has(task.task_id), 'active IDs must be unique');
    allActiveIds.add(task.task_id);
    tasksById.set(task.task_id, task);
    assertString(task.title, 'Task.title');
    assertStringArray(task.dependency_ids, 'Task.dependency_ids');
    assertStringArray(task.preconditions, 'Task.preconditions', { nonempty: true });
    assertStringArray(task.source_refs, 'Task.source_refs', { nonempty: true });
    assertQualifiedArray(task.requirement_refs, 'Task.requirement_refs', { nonempty: true });
    assertQualifiedArray(task.design_refs, 'Task.design_refs', { nonempty: true });
    assertQualifiedArray(task.test_refs, 'Task.test_refs', { nonempty: true });
    for (const sourceId of task.source_refs) assert.ok(evidenceById.has(sourceId), `dangling Task source ref: ${sourceId}`);
    for (const ref of task.requirement_refs) resolveQualifiedReference(ref, 'Task.requirement_refs', upstreamById, projections);
    for (const ref of task.design_refs) resolveQualifiedReference(ref, 'Task.design_refs', upstreamById, projections);
    for (const ref of task.test_refs) resolveQualifiedReference(ref, 'Task.test_refs', upstreamById, projections);

    assertDenseArray(task.upstream_bindings, 'Task.upstream_bindings', { nonempty: true });
    for (const binding of task.upstream_bindings) {
      assertExactKeys(binding, ['artifact_id', 'content_hash'], 'Task upstream binding');
    }
    const referencedArtifacts = new Set([
      ...task.source_refs.map((sourceId) => evidenceById.get(sourceId).artifact_id),
      ...task.requirement_refs.map(({ artifact_id }) => artifact_id),
      ...task.design_refs.map(({ artifact_id }) => artifact_id),
      ...task.test_refs.map(({ artifact_id }) => artifact_id),
    ]);
    const expectedBindings = document.upstream_artifacts
      .filter(({ artifact_id }) => referencedArtifacts.has(artifact_id))
      .map(({ artifact_id, content_hash }) => ({ artifact_id, content_hash }));
    assert.deepEqual(task.upstream_bindings, expectedBindings, 'Task bindings must be the exact ordered referenced-artifact projection');

    assertExactKeys(task.red, ['command', 'assertion_ref', 'assertion_id', 'expected_failing_observation'], 'RED');
    assertCommand(task.red.command, task, status, evidenceById, executableBySource);
    assert.ok(task.test_refs.some((ref) => refKey(ref) === refKey(task.red.assertion_ref)), 'RED assertion_ref must belong to Task test_refs');
    const testCaseDescriptor = resolveQualifiedReference(task.red.assertion_ref, 'RED.assertion_ref', upstreamById, projections);
    assert.deepEqual(task.red.command, testCaseDescriptor.value.command, 'RED command must equal projected Test case command');
    assert.equal(task.red.assertion_id, `${refKey(task.red.assertion_ref)}::red`, 'RED assertion identity mismatch');
    assertExactKeys(task.red.expected_failing_observation, ['expected_exit_code', 'assertion_id', 'operator', 'expected_value', 'observed_value'], 'RED failing observation');
    assert.ok(Number.isSafeInteger(task.red.expected_failing_observation.expected_exit_code));
    assert.notEqual(task.red.expected_failing_observation.expected_exit_code, 0, 'RED must expect nonzero exit');
    assert.equal(task.red.expected_failing_observation.assertion_id, task.red.assertion_id);
    assert.equal(task.red.expected_failing_observation.operator, 'strict-not-equal');
    assert.notDeepEqual(task.red.expected_failing_observation.expected_value, task.red.expected_failing_observation.observed_value);
    assert.deepEqual(
      task.red.expected_failing_observation,
      testCaseDescriptor.value.red_observation,
      'RED observation must equal projected Test case red_observation',
    );
    const ownerKeys = new Set();
    for (const behaviorRef of testCaseDescriptor.value.behavior_refs) {
      assert.ok(task.design_refs.some((ref) => refKey(ref) === refKey(behaviorRef)), 'Test case behavior must be Task design-bound');
      const behavior = resolveQualifiedReference(behaviorRef, 'Test case.behavior_refs', upstreamById, projections);
      const ownerRef = qualified(behaviorRef.artifact_id, behavior.value.symbol_id);
      resolveQualifiedReference(ownerRef, 'Behavior owner', upstreamById, projections);
      assert.ok(task.design_refs.some((ref) => refKey(ref) === refKey(ownerRef)), 'Behavior owner Symbol must be Task design-bound');
      ownerKeys.add(refKey(ownerRef));
    }
    taskBehaviorOwners.set(task.task_id, ownerKeys);

    assertExactKeys(task.green, ['minimal_action'], 'GREEN');
    assertString(task.green.minimal_action, 'GREEN.minimal_action');
    assertDenseArray(task.authorized_writes, 'Task.authorized_writes', { nonempty: true });
    const authorizedOwnerKeys = new Set();
    const authorizedWritePaths = new Set();
    for (const write of task.authorized_writes) {
      assertExactKeys(write, ['path', 'symbols', 'operation', 'file_ref', 'symbol_refs'], 'Write authorization');
      assertSafeRepositoryPath(write.path, 'Write authorization.path');
      assert.ok(
        !authorizedWritePaths.has(write.path),
        'authorized Write path must be unique',
      );
      authorizedWritePaths.add(write.path);
      assertStringArray(write.symbols, 'Write authorization.symbols', { nonempty: true });
      assert.ok(['create', 'modify', 'delete'].includes(write.operation), 'invalid Write authorization operation');
      const fileDescriptor = resolveQualifiedReference(write.file_ref, 'Write authorization.file_ref', upstreamById, projections);
      assert.equal(fileDescriptor.value.path, write.path, 'write path must equal projected DLD File path');
      assert.equal(fileDescriptor.value.change_kind, write.operation, 'write operation must equal projected DLD File change_kind');
      assertQualifiedArray(write.symbol_refs, 'Write authorization.symbol_refs', { nonempty: true });
      assert.equal(write.symbol_refs.length, write.symbols.length, 'write Symbol identities and names must align');
      write.symbol_refs.forEach((symbolRef, index) => {
        const symbolDescriptor = resolveQualifiedReference(symbolRef, 'Write authorization.symbol_refs', upstreamById, projections);
        assert.equal(symbolRef.artifact_id, write.file_ref.artifact_id, 'write File and Symbol must share DLD artifact');
        assert.equal(symbolDescriptor.value.file_id, write.file_ref.record_id, 'write Symbol must be owned by File');
        assert.equal(symbolDescriptor.value.qualified_name, write.symbols[index], 'write Symbol name must equal DLD projection');
        assert.ok(task.design_refs.some((ref) => refKey(ref) === refKey(symbolRef)), 'authorized Symbol must be Task design-bound');
        authorizedOwnerKeys.add(refKey(symbolRef));
      });
    }
    for (const ownerKey of taskBehaviorOwners.get(task.task_id)) {
      assert.ok(authorizedOwnerKeys.has(ownerKey), 'RED behavior owner must be authorized for write');
    }

    assertDenseArray(task.verifications, 'Task.verifications', { nonempty: true });
    for (const verification of task.verifications) {
      assertExactKeys(verification, ['command', 'expected_observation'], 'Verification');
      assertCommand(verification.command, task, status, evidenceById, executableBySource);
      assertString(verification.expected_observation, 'Verification.expected_observation');
    }
    const referencedCommands = [];
    for (const testRef of task.test_refs) {
      const referencedCase = resolveQualifiedReference(
        testRef,
        'Task.test_refs',
        upstreamById,
        projections,
      );
      if (!referencedCommands.some((command) => (
        isDeepStrictEqual(command, referencedCase.value.command)
      ))) referencedCommands.push(referencedCase.value.command);
    }
    for (const referencedCommand of referencedCommands) {
      assert.ok(task.verifications.some((verification) => (
        isDeepStrictEqual(verification.command, referencedCommand)
      )), 'every distinct Task Test case command needs one exact verification replay');
    }
    assertDenseArray(task.resource_claims, 'Task.resource_claims', { nonempty: true });
    for (const claim of task.resource_claims) {
      assertExactKeys(claim, ['resource', 'lock'], 'Resource claim');
      assertString(claim.resource, 'Resource claim.resource');
      assert.equal(claim.lock, 'exclusive');
    }
    assertExactKeys(task.rollback, ['trigger', 'actions', 'command', 'expected_observation'], 'Rollback');
    assertString(task.rollback.trigger, 'Rollback.trigger');
    assertStringArray(task.rollback.actions, 'Rollback.actions', { nonempty: true });
    assertCommand(task.rollback.command, task, status, evidenceById, executableBySource);
    assertString(task.rollback.expected_observation, 'Rollback.expected_observation');
    assertDenseArray(task.completion_evidence, 'Task.completion_evidence', { nonempty: true });
    for (const evidence of task.completion_evidence) {
      assertExactKeys(evidence, ['claim', 'command', 'expected_observation'], 'Completion evidence');
      assertString(evidence.claim, 'Completion evidence.claim');
      assertCommand(evidence.command, task, status, evidenceById, executableBySource);
      assertString(evidence.expected_observation, 'Completion evidence.expected_observation');
    }
  }

  for (const task of document.tasks) {
    for (const dependencyId of task.dependency_ids) {
      assert.match(
        dependencyId,
        /^TSK-[0-9]{6}$/,
        'Task.dependency_ids must use local task_id',
      );
      assert.ok(tasksById.has(dependencyId), `dangling Task dependency: ${dependencyId}`);
      assert.notEqual(dependencyId, task.task_id, 'Task cannot depend on itself');
    }
    const dependencyClosure = ancestors(task.task_id, tasksById, new Set());
    assert.equal(dependencyClosure.has(task.task_id) && [...task.dependency_ids].some((id) => ancestors(id, tasksById, new Set()).has(task.task_id)), false, 'Task DAG must be acyclic');
  }
  for (let leftIndex = 0; leftIndex < document.tasks.length; leftIndex += 1) {
    for (let rightIndex = leftIndex + 1; rightIndex < document.tasks.length; rightIndex += 1) {
      const left = document.tasks[leftIndex];
      const right = document.tasks[rightIndex];
      const leftPaths = new Set(left.authorized_writes.map(({ path: value }) => value));
      const leftResources = new Set(left.resource_claims.map(({ resource }) => resource));
      assert.ok(!right.resource_claims.some(({ resource }) => leftResources.has(resource)), 'all Tasks must have disjoint resources');
      assert.ok(!right.authorized_writes.some(({ path: value }) => leftPaths.has(value)), 'all Tasks must have disjoint writes');
    }
  }

  assertExactKeys(document.coverage, ['requirements', 'designs', 'tests'], 'Coverage');
  const domains = deriveDomains(projections, document.upstream_artifacts);
  for (const [domain, taskField] of [
    ['requirements', 'requirement_refs'],
    ['designs', 'design_refs'],
    ['tests', 'test_refs'],
  ]) {
    assertDenseArray(document.coverage[domain], `Coverage.${domain}`, { nonempty: true });
    const expectedRefs = new Map(domains[domain].map((ref) => [refKey(ref), ref]));
    assert.equal(document.coverage[domain].length, expectedRefs.size, `Coverage.${domain} must span the dynamic Projection domain`);
    const seen = new Set();
    for (const entry of document.coverage[domain]) {
      assertExactKeys(entry, ['upstream_ref', 'task_ids'], 'Coverage entry');
      assertQualified(entry.upstream_ref, 'Coverage entry.upstream_ref');
      const key = refKey(entry.upstream_ref);
      assert.ok(expectedRefs.has(key), `extra Coverage.${domain} entry: ${key}`);
      assert.ok(!seen.has(key), `duplicate Coverage.${domain} entry: ${key}`);
      seen.add(key);
      assertStringArray(entry.task_ids, 'Coverage entry.task_ids', { nonempty: true });
      for (const taskId of entry.task_ids) {
        assert.match(taskId, /^TSK-[0-9]{6}$/, 'Coverage task_ids must use local task_id');
      }
      const expectedTaskIds = document.tasks
        .filter((task) => task[taskField].some((ref) => refKey(ref) === key))
        .map(({ task_id }) => task_id);
      assert.deepEqual(entry.task_ids, expectedTaskIds, `Coverage.${domain} must be bidirectional iff`);
    }
  }

  assertDenseArray(document.blocking_unknowns, 'blocking_unknowns');
  for (const blocker of document.blocking_unknowns) {
    assertExactKeys(blocker, ['unknown_id', 'question', 'evidence_needed', 'affected_task_ids', 'resolution_owner', 'source_refs', 'requirement_refs'], 'Blocking unknown');
    assert.match(blocker.unknown_id, /^UNK-[0-9]{6}$/);
    assertActiveLedgerId(blocker.unknown_id, 'UNK', 'Blocking unknown');
    assert.ok(!allActiveIds.has(blocker.unknown_id), 'active IDs must be unique');
    allActiveIds.add(blocker.unknown_id);
    assertString(blocker.question, 'Blocking unknown.question');
    assertString(blocker.evidence_needed, 'Blocking unknown.evidence_needed');
    assertStringArray(blocker.affected_task_ids, 'Blocking unknown.affected_task_ids', { nonempty: true });
    for (const taskId of blocker.affected_task_ids) assert.ok(tasksById.has(taskId), `dangling affected Task: ${taskId}`);
    resolveQualifiedReference(blocker.resolution_owner, 'Blocking unknown.resolution_owner', upstreamById, projections);
    assertStringArray(blocker.source_refs, 'Blocking unknown.source_refs', { nonempty: true });
    for (const sourceId of blocker.source_refs) assert.ok(evidenceById.has(sourceId), `dangling blocker source: ${sourceId}`);
    assertQualifiedArray(blocker.requirement_refs, 'Blocking unknown.requirement_refs', { nonempty: true });
    for (const ref of blocker.requirement_refs) resolveQualifiedReference(ref, 'Blocking unknown.requirement_refs', upstreamById, projections);
  }
  assert.ok(['ready', 'blocked'].includes(status));
  assert.equal(status === 'blocked', document.blocking_unknowns.length > 0, 'status and blockers must be biconditional');
  enforcePriorPlanTaskMapping(document, priorPlanMappingAuthority);
  return true;
}

function representativePlan(model) {
  const context = model.authoringContext;
  assert.ok(PUBLIC_CONTEXT_INSTANCES.has(context), 'representative needs a public stable context');
  const upstreams = context.ordered_projections.map((row) => ({
    artifact_id: row.artifact_id,
    artifact_type: row.artifact_type,
    status: row.projection.effective_status,
    content_hash: row.artifact_content_hash,
  }));
  const projections = new Map(context.ordered_projections.map(
    (row) => [row.artifact_id, row.projection],
  ));
  const domains = deriveDomains(projections, upstreams);
  const contentHash = (artifactId) => projections.get(artifactId).artifact_content_hash;
  const command = structuredClone(
    projections.get('TEST-EXE-001').records['TCS-000001'].value.command,
  );
  const redObservation = structuredClone(
    projections.get('TEST-EXE-001').records['TCS-000001'].value.red_observation,
  );
  const evidenceSources = [
    {
      source_id: 'SRC-000001', kind: 'artifact', artifact_id: 'PROF-EXE-001',
      locator: { kind: 'executable', value: '/usr/bin/env' },
      content_hash: contentHash('PROF-EXE-001'),
    },
    {
      source_id: 'SRC-000002', kind: 'artifact', artifact_id: 'DLD-EXE-001',
      locator: { kind: 'record', value: 'BEH-000001' },
      content_hash: contentHash('DLD-EXE-001'),
    },
    {
      source_id: 'SRC-000003', kind: 'artifact', artifact_id: 'DLD-EXE-001',
      locator: { kind: 'field', value: '/files/0/path' },
      content_hash: contentHash('DLD-EXE-001'),
    },
    {
      source_id: 'SRC-000004', kind: 'artifact', artifact_id: 'REQ-EXE-001',
      locator: { kind: 'approval', value: 'REQ-EXE-001' },
      content_hash: contentHash('REQ-EXE-001'),
    },
  ];
  const referencedArtifacts = new Set([
    'PROF-EXE-001', 'REQ-EXE-001', 'DLD-EXE-001', 'TEST-EXE-001',
  ]);
  const task = {
    artifact_id: 'TASK-ALPHA-001',
    task_id: 'TSK-000001',
    title: 'Implement Alpha.run from projected design and Test case',
    dependency_ids: [],
    upstream_bindings: upstreams
      .filter(({ artifact_id }) => referencedArtifacts.has(artifact_id))
      .map(({ artifact_id, content_hash }) => ({ artifact_id, content_hash })),
    preconditions: ['Every bound Projection v1 receipt remains current.'],
    authorized_writes: [{
      path: 'src/alpha.mjs',
      symbols: ['Alpha.run'],
      operation: 'modify',
      file_ref: qualified('DLD-EXE-001', 'FIL-000001'),
      symbol_refs: [qualified('DLD-EXE-001', 'SYM-000001')],
    }],
    red: {
      command,
      assertion_ref: qualified('TEST-EXE-001', 'TCS-000001'),
      assertion_id: 'TEST-EXE-001#TCS-000001::red',
      expected_failing_observation: redObservation,
    },
    green: { minimal_action: 'Implement only the projected Alpha.run behavior.' },
    verifications: [{ command: structuredClone(command), expected_observation: 'Exit 0 with the Test case passing.' }],
    resource_claims: [{ resource: 'path:src/alpha.mjs', lock: 'exclusive' }],
    rollback: {
      trigger: 'Verification fails.',
      actions: ['Restore the prior registered file bytes.'],
      command: structuredClone(command),
      expected_observation: 'The baseline RED observation is restored.',
    },
    completion_evidence: [{
      claim: 'The projected Test case passes.',
      command: structuredClone(command),
      expected_observation: 'Captured exit 0 and assertion identity.',
    }],
    source_refs: evidenceSources.map(({ source_id }) => source_id),
    requirement_refs: domains.requirements,
    design_refs: domains.designs,
    test_refs: domains.tests,
  };
  return {
    schema_version: '1.0',
    artifact_type: 'execution-plan',
    execution_plan_id: 'PLAN-EXE-001',
    upstream_artifacts: upstreams,
    id_ledger: {
      high_water_marks: { PLAN: 1, SRC: 4, TSK: 1, UNK: 0 },
      retired_ids: [],
    },
    evidence_sources: evidenceSources,
    tasks: [task],
    coverage: Object.fromEntries(Object.entries(domains).map(([domain, refs]) => [
      domain,
      refs.map((upstream_ref) => ({ upstream_ref, task_ids: ['TSK-000001'] })),
    ])),
    blocking_unknowns: [],
  };
}

function addDependentTask(plan) {
  const second = structuredClone(plan.tasks[0]);
  second.artifact_id = 'TASK-ALPHA-002';
  second.task_id = 'TSK-000002';
  second.title = 'Verify the same slice after the first Task';
  second.dependency_ids = ['TSK-000001'];
  plan.tasks.push(second);
  plan.id_ledger.high_water_marks.TSK = 2;
  for (const domain of Object.values(plan.coverage)) {
    for (const entry of domain) entry.task_ids.push('TSK-000002');
  }
  return second;
}

function addBlocker(plan) {
  plan.id_ledger.high_water_marks.UNK = 1;
  plan.blocking_unknowns = [{
    unknown_id: 'UNK-000001',
    question: 'Which executable authority will run the Test case?',
    evidence_needed: 'A ready closed executable-authority receipt.',
    affected_task_ids: ['TSK-000001'],
    resolution_owner: qualified('ARCH-EXE-001', 'ACT-000001'),
    source_refs: ['SRC-000001'],
    requirement_refs: [qualified('REQ-EXE-001', 'REQ-EXE-001')],
  }];
}

test('entry metadata is router-only, cross-runtime, Projection v1, and concise', async () => {
  const [skill, reference] = await Promise.all([
    readFile(skillPath, 'utf8'),
    readFile(referencePath, 'utf8'),
  ]);
  const { attributes } = parseFrontmatter(skill);
  assert.deepEqual(Object.keys(attributes), ['name', 'description']);
  assert.equal(attributes.name, 'planning-ai-execution');
  assert.equal(
    attributes.description,
    'Use when the router explicitly returns invoke-skill with next_skill planning-ai-execution.',
  );
  const contract = machineContract(skill);
  assert.ok(contract.reads.some((entry) => /stable authoring context/i.test(entry)));
  assert.ok(contract.reads.some((entry) => /Projection v1/i.test(entry)));
  assert.ok(contract.reads.some((entry) => /prior-Plan mapping authority/i.test(entry)));
  assert.match(`${skill}\n${reference}`, /Codex.*Claude.*Gemini/is);
  assert.match(`${skill}\n${reference}`, /full registered Markdown/i);
  assert.doesNotMatch(`${skill}\n${reference}`, /RFC 8785|canonical source envelope/i);
  assert.ok(skill.trim().split(/\s+/).length <= 700, 'SKILL.md must stay at or below 700 words');
  assert.ok(reference.trim().split(/\s+/).length <= 700, 'reference must stay at or below 700 words');
});

test('blocked Plan registers, validates, and routes without materialization; only ready Plan materializes', async () => {
  const skill = await readFile(skillPath, 'utf8');
  assert.match(
    skill,
    /blocked Plan[\s\S]*register[\s\S]*validate[\s\S]*route[\s\S]*(?:never|do not)[\s\S]*materialize/i,
  );
  assert.match(
    skill,
    /ready Plan[\s\S]*register[\s\S]*materialize-plan[\s\S]*validate[\s\S]*route/i,
  );
  assert.doesNotMatch(
    machineContract(skill).validators.join('\n'),
    /materialize-plan/,
    'materialization is conditional behavior, not an unconditional validator',
  );
});

test('reference declares closed Plan shapes and real projected Test case semantics', async () => {
  const reference = await readFile(referencePath, 'utf8');
  for (const phrase of [
    'projectRegisteredArtifact',
    'selectAuthoringUpstreamArtifactIds',
    'Projection v1',
    'RFC 6901',
    'full Manifest approval ledger',
    'executable-authority',
    'Test case.command',
    'Test case.behavior_refs',
    'Behavior.value.symbol_id',
    'bidirectional iff',
  ]) assert.match(reference, new RegExp(phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'));
  assert.match(reference, /exact keys.*schema_version.*artifact_type.*execution_plan_id/is);
  assert.match(reference, /exact values.*create.*modify.*delete/is);
  assert.match(reference, /colon-bearing.*ADS.*Unicode separator confusable.*NFC/is);
  assert.match(reference, /ASCII controls.*U\+0000.*U\+001F.*U\+007F/is);
  for (const [label] of ALL_SEPARATOR_CONFUSABLES) {
    assert.match(reference, new RegExp(label.replace('+', '\\+')));
  }
  assert.match(reference, /every active.*PLAN.*SRC.*TSK.*UNK.*high-water/is);
  assert.match(reference, /retired.*never.*active.*reused/is);
  assert.match(reference, /default.*blocked.*ready Plan.*reject/is);
  assert.match(reference, /ai-sdlc\/prior-plan-mapping-authority\/1/i);
  assert.match(reference, /status `absent`.*NO_REGISTERED_PRIOR_PLAN.*new Plan/is);
  assert.match(reference, /status `present`.*prior Plan ID.*full-Markdown hash.*artifact_id.*task_id/is);
  assert.match(reference, /caller-owned prior.*candidate.*no authority/is);
  assert.match(reference, /(?:every pair of Tasks|Task pairs).*disjoint writes(?:\/|.*)resources/is);
  assert.match(
    reference,
    /one exact runtime-observed\s+registered Plan\s+artifact receipt.*full Markdown.*single strict parse.*Plan ID.*full-source hash.*artifact_id.*task_id/is,
  );
  assert.match(
    reference,
    /no issuer\s+API.*separate.*parsed snapshot.*source bytes/is,
  );
  assert.match(reference, /registered Plan\s+artifact receipt.*same public.*context/is);
  assert.match(
    reference,
    /prior-Plan mapping\s+authority.*separate from.*public.*context.*executable\s+authority/is,
  );
});

test('representative Plan validates every phase-selected real Projection v1 receipt', () => {
  const model = authorityModel({ executableReady: true });
  const plan = representativePlan(model);
  assert.equal(model.priorPlanMappingAuthority.status, 'absent');
  assert.ok(PRIOR_PLAN_MAPPING_RECEIPTS.has(model.priorPlanMappingAuthority));
  assert.equal(checkPlan(plan, 'ready', model), true);
  assert.deepEqual(
    plan.upstream_artifacts.map(({ artifact_id }) => artifact_id),
    model.authoringContext.ordered_artifact_ids,
  );
  const profile = model.authoringContext.ordered_projections
    .find(({ artifact_id }) => artifact_id === 'PROF-EXE-001').projection;
  assert.equal(profile.fields['/mode/value'], 'existing');
  assert.ok(!Object.keys(profile.fields).some((pointer) => /executable/i.test(pointer)), 'Profile must not fabricate executable fields');
});

test('candidate source/hash synchronization and upstream shrink cannot replace authority', () => {
  const model = authorityModel({ executableReady: true });
  const plan = representativePlan(model);
  const candidateMachine = configureMachine('detailed-design', 'DLD-EXE-001');
  candidateMachine.behaviors = [];
  const candidate = registeredFixture('detailed-design', {
    artifactId: 'DLD-EXE-001',
    machine: candidateMachine,
    effectiveStatus: 'ready',
  });
  const candidateHash = hashBytes(candidate.bytes);
  plan.upstream_artifacts.find(({ artifact_id }) => artifact_id === 'DLD-EXE-001').content_hash = candidateHash;
  plan.evidence_sources.filter(({ artifact_id }) => artifact_id === 'DLD-EXE-001')
    .forEach((source) => { source.content_hash = candidateHash; });
  plan.tasks[0].upstream_bindings.find(({ artifact_id }) => artifact_id === 'DLD-EXE-001').content_hash = candidateHash;
  assert.throws(() => checkPlan(plan, 'ready', model), /phase policy order and hashes/);

  const shrinkModel = authorityModel({ executableReady: true });
  const shrinkPlan = representativePlan(shrinkModel);
  shrinkPlan.upstream_artifacts = shrinkPlan.upstream_artifacts
    .filter(({ artifact_id }) => artifact_id !== 'HLD-EXE-001');
  assert.throws(() => checkPlan(shrinkPlan, 'ready', shrinkModel), /phase policy order and hashes/);

  const forgedContext = structuredClone(shrinkModel.authoringContext);
  forgedContext.ordered_artifact_ids = forgedContext.ordered_artifact_ids
    .filter((artifactId) => artifactId !== 'HLD-EXE-001');
  forgedContext.ordered_projections = forgedContext.ordered_projections
    .filter(({ artifact_id }) => artifact_id !== 'HLD-EXE-001');
  const forgedAuthority = {
    authoringContext: deepFreeze(forgedContext),
    executableAuthority: shrinkModel.executableAuthority,
    priorPlanMappingAuthority: shrinkModel.priorPlanMappingAuthority,
  };
  assert.throws(() => checkPlan(shrinkPlan, 'ready', forgedAuthority), /public createStableAuthoringContext instance/);

  for (const forbidden of [
    'projectionReceipts', 'manifestSnapshot', 'sourceBytesByArtifact',
    'authorityHashes', 'recordsByArtifact',
  ]) {
    const callerAuthority = {
      authoringContext: shrinkModel.authoringContext,
      executableAuthority: shrinkModel.executableAuthority,
      priorPlanMappingAuthority: shrinkModel.priorPlanMappingAuthority,
      [forbidden]: new Map(),
    };
    assert.throws(
      () => checkPlan(representativePlan(shrinkModel), 'ready', callerAuthority),
      /PLAN authority input must be closed/,
    );
  }
});

test('fake or missing selected projections and wrong semantic refs fail closed', () => {
  const genuineModel = authorityModel({ executableReady: true });
  const genuinePlan = representativePlan(genuineModel);
  const fakeContext = structuredClone(genuineModel.authoringContext);
  fakeContext.ordered_projections = fakeContext.ordered_projections
    .filter(({ artifact_id }) => artifact_id !== 'ARCH-EXE-001');
  fakeContext.ordered_artifact_ids = fakeContext.ordered_artifact_ids
    .filter((artifactId) => artifactId !== 'ARCH-EXE-001');
  const fakeAuthority = {
    authoringContext: deepFreeze(fakeContext),
    executableAuthority: genuineModel.executableAuthority,
    priorPlanMappingAuthority: genuineModel.priorPlanMappingAuthority,
  };
  assert.throws(() => checkPlan(genuinePlan, 'ready', fakeAuthority), /public createStableAuthoringContext instance/);

  const kindModel = authorityModel({ executableReady: true });
  const wrongKind = representativePlan(kindModel);
  wrongKind.tasks[0].design_refs[0] = qualified('DLD-EXE-001', 'SRC-000001');
  assert.throws(() => checkPlan(wrongKind, 'ready', kindModel), /wrong semantic kind/);
});

test('dynamic coverage grows from authoritative projected records', () => {
  const baseModel = authorityModel({ executableReady: true });
  const expandedModel = authorityModel({ executableReady: true, expanded: true });
  const stalePlan = representativePlan(baseModel);
  const hash = expandedModel.authoringContext.ordered_projections
    .find(({ artifact_id }) => artifact_id === 'DLD-EXE-001').artifact_content_hash;
  stalePlan.upstream_artifacts.find(({ artifact_id }) => artifact_id === 'DLD-EXE-001').content_hash = hash;
  stalePlan.evidence_sources.filter(({ artifact_id }) => artifact_id === 'DLD-EXE-001')
    .forEach((source) => { source.content_hash = hash; });
  stalePlan.tasks[0].upstream_bindings.find(({ artifact_id }) => artifact_id === 'DLD-EXE-001').content_hash = hash;
  assert.throws(() => checkPlan(stalePlan, 'ready', expandedModel), /dynamic Projection domain/);
  assert.equal(checkPlan(representativePlan(expandedModel), 'ready', expandedModel), true);
});

test('record, RFC 6901 field, full-ledger approval, and executable locators are independent', async () => {
  const model = authorityModel({ executableReady: true });
  const plan = representativePlan(model);
  assert.equal(checkPlan(plan, 'ready', model), true);

  const dotted = structuredClone(plan);
  dotted.evidence_sources.find(({ source_id }) => source_id === 'SRC-000003').locator.value = 'files.0.path';
  assert.throws(() => checkPlan(dotted, 'ready', model), /RFC 6901 JSON Pointer/);

  const staleFixture = await buildPlanContext();
  const manifest = await loadManifest(staleFixture.root);
  manifest.approvals.find(({ artifact_id }) => artifact_id === 'REQ-EXE-001').content_hash = fakeHash('f');
  await writeFile(
    path.join(staleFixture.root, '.ai-sdlc/manifest.json'),
    `${JSON.stringify(manifest, null, 2)}\n`,
  );
  await assert.rejects(
    createStableAuthoringContext({
      root: staleFixture.root,
      expectedSkill: 'planning-ai-execution',
    }),
    /approval|route/i,
  );

  const wrongExecutable = structuredClone(plan);
  wrongExecutable.evidence_sources[0].locator.value = '/bin/sh';
  assert.throws(() => checkPlan(wrongExecutable, 'ready', model), /separate receipt/);
});

test('Task upstream bindings are the exact ordered union of Task refs and Evidence', () => {
  const model = authorityModel({ executableReady: true });
  const plan = representativePlan(model);
  plan.tasks[0].upstream_bindings.push({
    artifact_id: 'ARCH-EXE-001',
    content_hash: model.authoringContext.ordered_projections
      .find(({ artifact_id }) => artifact_id === 'ARCH-EXE-001').artifact_content_hash,
  });
  assert.throws(() => checkPlan(plan, 'ready', model), /exact ordered referenced-artifact projection/);
});

test('Task shape requires a stable global artifact_id beside local task_id', async () => {
  const reference = await readFile(referencePath, 'utf8');
  assert.match(
    reference,
    /\*\*Task\*\* — exact keys: `artifact_id`, `task_id`,/,
  );
  assert.match(reference, /\^TASK-\[A-Z0-9\]\+-\[0-9\]\{3\}\$/);
  const model = authorityModel({ executableReady: true });
  assert.equal(representativePlan(model).tasks[0].artifact_id, 'TASK-ALPHA-001');
});

test('Task artifact_id format and artifact_id-task_id mapping are candidate-global one-to-one', () => {
  const model = authorityModel({ executableReady: true });
  for (const invalidArtifactId of [
    'TASK-alpha-001', 'TASK-ALPHA-01', 'TASK-ALPHA_1-001', 'TSK-000001',
  ]) {
    const invalid = representativePlan(model);
    invalid.tasks[0].artifact_id = invalidArtifactId;
    assert.throws(() => checkPlan(invalid, 'ready', model), /Task\.artifact_id must match/);
  }

  const duplicateArtifact = representativePlan(model);
  const secondByArtifact = addDependentTask(duplicateArtifact);
  duplicateArtifact.tasks[0].artifact_id = 'TASK-ALPHA-001';
  secondByArtifact.artifact_id = 'TASK-ALPHA-001';
  assert.throws(() => checkPlan(duplicateArtifact, 'ready', model), /artifact_id-task_id mapping must be one-to-one/);

  const duplicateTask = representativePlan(model);
  const secondByTask = addDependentTask(duplicateTask);
  secondByTask.task_id = 'TSK-000001';
  assert.throws(() => checkPlan(duplicateTask, 'ready', model), /artifact_id-task_id mapping must be one-to-one/);
});

test('stable repair cannot rebind either side of a Task artifact_id-task_id pair', () => {
  const creationModel = authorityModel({ executableReady: true });
  const prior = representativePlan(creationModel);
  const model = authorityModel({
    executableReady: true,
    registeredPlanMarkdown: registeredPlanBytes(prior),
  });
  assert.equal(model.priorPlanMappingAuthority.status, 'present');
  assert.equal(model.priorPlanMappingAuthority.prior_plan_id, prior.execution_plan_id);
  assert.match(model.priorPlanMappingAuthority.prior_plan_content_hash, SHA256);
  assert.equal(checkPlan(structuredClone(prior), 'ready', model), true);

  const reboundArtifact = structuredClone(prior);
  reboundArtifact.tasks[0].artifact_id = 'TASK-BETA-001';
  assert.throws(
    () => checkPlan(reboundArtifact, 'ready', model),
    /stable repair must not rebind Task artifact_id or task_id/,
  );

  const reboundTask = structuredClone(prior);
  reboundTask.tasks[0].task_id = 'TSK-000002';
  reboundTask.id_ledger.high_water_marks.TSK = 2;
  for (const domain of Object.values(reboundTask.coverage)) {
    for (const entry of domain) entry.task_ids = ['TSK-000002'];
  }
  assert.throws(
    () => checkPlan(reboundTask, 'ready', model),
    /stable repair must not rebind Task artifact_id or task_id/,
  );

  const added = structuredClone(prior);
  addDependentTask(added);
  assert.throws(
    () => checkPlan(added, 'ready', model),
    /all Tasks must have disjoint resources/,
    'a fresh pair must also have independent write and resource authority',
  );
});

test('dependencies and coverage keep local task_id references, not Task artifact_id', () => {
  const model = authorityModel({ executableReady: true });
  const dependency = representativePlan(model);
  const dependent = addDependentTask(dependency);
  dependent.dependency_ids = ['TASK-ALPHA-001'];
  assert.throws(
    () => checkPlan(dependency, 'ready', model),
    /Task\.dependency_ids must use local task_id/,
  );

  const coverage = representativePlan(model);
  coverage.coverage.tests[0].task_ids = ['TASK-ALPHA-001'];
  assert.throws(
    () => checkPlan(coverage, 'ready', model),
    /Coverage task_ids must use local task_id/,
  );
});

test('RED binds the projected Test case command, behavior, Symbol owner, and write', () => {
  const model = authorityModel({ executableReady: true });
  const plan = representativePlan(model);

  const commandMismatch = structuredClone(plan);
  commandMismatch.tasks[0].red.command.arguments.push('--changed');
  assert.throws(() => checkPlan(commandMismatch, 'ready', model), /RED command must equal projected Test case command/);

  const observationMismatch = structuredClone(plan);
  observationMismatch.tasks[0].red.expected_failing_observation.observed_value = 'wrong-failure';
  assert.throws(
    () => checkPlan(observationMismatch, 'ready', model),
    /RED observation must equal projected Test case red_observation/,
  );

  const missingBehavior = structuredClone(plan);
  missingBehavior.tasks[0].design_refs = missingBehavior.tasks[0].design_refs
    .filter(({ record_id }) => record_id !== 'BEH-000001');
  assert.throws(() => checkPlan(missingBehavior, 'ready', model), /Test case behavior must be Task design-bound/);

  const wrongOwner = structuredClone(plan);
  wrongOwner.tasks[0].authorized_writes[0].symbol_refs[0] = qualified('DLD-EXE-001', 'SYM-999999');
  assert.throws(() => checkPlan(wrongOwner, 'ready', model), /Catalog record locator does not resolve/);
});

test('verification coverage follows distinct projected Test commands', () => {
  const distinctModel = authorityModel({
    executableReady: true,
    extraTestCommand: 'distinct',
  });
  const missing = representativePlan(distinctModel);
  assert.throws(
    () => checkPlan(missing, 'ready', distinctModel),
    /every distinct Task Test case command needs one exact verification replay/,
  );
  const testProjection = distinctModel.authoringContext.ordered_projections
    .find(({ artifact_id }) => artifact_id === 'TEST-EXE-001').projection;
  missing.tasks[0].verifications.push({
    command: structuredClone(testProjection.records['TCS-000002'].value.command),
    expected_observation: 'Exit 0 with the second Test case passing.',
  });
  assert.equal(checkPlan(missing, 'ready', distinctModel), true);

  const sharedModel = authorityModel({
    executableReady: true,
    extraTestCommand: 'shared',
  });
  assert.equal(checkPlan(representativePlan(sharedModel), 'ready', sharedModel), true);
});

test('write authorization enforces DLD identity, operation, and hostile paths', () => {
  for (const hostile of [
    '/tmp/alpha.mjs',
    'C:outside/alpha.mjs',
    'src/alpha.mjs:secret',
    ...ALL_SEPARATOR_CONFUSABLES.map(([, character]) => `src${character}alpha.mjs`),
    'src/e\u0301.mjs',
    '../src/alpha.mjs',
  ]) {
    const model = authorityModel({ executableReady: true });
    const plan = representativePlan(model);
    plan.tasks[0].authorized_writes[0].path = hostile;
    assert.throws(() => checkPlan(plan, 'ready', model), /Write authorization\.path/);
  }
  const model = authorityModel({ executableReady: true });
  const wrongOperation = representativePlan(model);
  wrongOperation.tasks[0].authorized_writes[0].operation = 'delete';
  assert.throws(() => checkPlan(wrongOperation, 'ready', model), /operation must equal projected DLD File/);
});

test('commands reject unsafe working directories and default blocked executable authority', () => {
  for (const hostile of [
    'C:tests',
    'tests/cache:ads',
    ...ALL_SEPARATOR_CONFUSABLES.map(([, character]) => `tests${character}unit`),
    'te\u0301sts',
    '../tests',
  ]) {
    const model = authorityModel({ executableReady: true });
    const plan = representativePlan(model);
    plan.tasks[0].red.command.working_directory = hostile;
    assert.throws(() => checkPlan(plan, 'ready', model), /Command\.working_directory/);
  }
  const blockedAuthorityModel = authorityModel();
  const readyPlan = representativePlan(blockedAuthorityModel);
  assert.throws(() => checkPlan(readyPlan, 'ready', blockedAuthorityModel), /ready Plan requires ready executable authority/);

  const genuineModel = authorityModel({ executableReady: true });
  const forgedAuthority = {
    authoringContext: genuineModel.authoringContext,
    executableAuthority: deepFreeze({
      authority_version: 'ai-sdlc/executable-authority/1',
      status: 'ready',
      reason_code: null,
      entries: [{ source_id: 'SRC-000001', executable: '/usr/bin/env' }],
    }),
    priorPlanMappingAuthority: genuineModel.priorPlanMappingAuthority,
  };
  assert.throws(
    () => checkPlan(representativePlan(genuineModel), 'ready', forgedAuthority),
    /independent issuer/,
  );
});

test('write paths and working directories reject every ASCII control', () => {
  const controls = [
    ...Array.from({ length: 0x20 }, (_, codePoint) => String.fromCodePoint(codePoint)),
    String.fromCodePoint(0x7f),
  ];
  for (const control of controls) {
    const model = authorityModel({ executableReady: true });

    const writePlan = representativePlan(model);
    writePlan.tasks[0].authorized_writes[0].path = `src/a${control}b.mjs`;
    assert.throws(
      () => checkPlan(writePlan, 'ready', model),
      /Write authorization\.path must reject ASCII controls/,
    );

    const commandPlan = representativePlan(model);
    commandPlan.tasks[0].red.command.working_directory = `tests/a${control}b`;
    assert.throws(
      () => checkPlan(commandPlan, 'ready', model),
      /Command\.working_directory must reject ASCII controls/,
    );
  }
});

test('Task DAG rejects cycles and every cross-Task write or resource overlap', () => {
  const cycleModel = authorityModel({ executableReady: true });
  const cycle = representativePlan(cycleModel);
  addDependentTask(cycle);
  cycle.tasks[0].dependency_ids = ['TSK-000002'];
  assert.throws(() => checkPlan(cycle, 'ready', cycleModel), /acyclic/);

  const overlapModel = authorityModel({ executableReady: true });
  const overlap = representativePlan(overlapModel);
  const second = addDependentTask(overlap);
  second.dependency_ids = [];
  assert.throws(() => checkPlan(overlap, 'ready', overlapModel), /disjoint writes|disjoint resources/);

  for (const conflict of ['write', 'resource']) {
    const orderedModel = authorityModel({ executableReady: true });
    const ordered = representativePlan(orderedModel);
    const orderedSecond = addDependentTask(ordered);
    if (conflict === 'write') {
      orderedSecond.resource_claims[0].resource = 'path:src/beta.mjs';
    }
    assert.throws(
      () => checkPlan(ordered, 'ready', orderedModel),
      new RegExp(
        conflict === 'write'
          ? 'all Tasks must have disjoint writes'
          : 'all Tasks must have disjoint resources',
      ),
    );
  }
});

test('one Task path has one canonical Write with all Symbols merged', () => {
  const model = authorityModel({ executableReady: true });
  const plan = representativePlan(model);
  const duplicatePath = structuredClone(plan.tasks[0].authorized_writes[0]);
  duplicatePath.symbols = ['Alpha.other'];
  plan.tasks[0].authorized_writes.push(duplicatePath);
  assert.throws(
    () => checkPlan(plan, 'ready', model),
    /authorized Write path must be unique/i,
  );
});

test('identity and ledger defects fail before execution semantics', () => {
  const model = authorityModel({ executableReady: true });
  const malformed = representativePlan(model);
  malformed.tasks[0].task_id = 'TSK-1';
  assert.throws(() => checkPlan(malformed, 'ready', model), /TSK-\[0-9\]/);

  const retired = representativePlan(model);
  retired.id_ledger.retired_ids = ['FIL-000001'];
  assert.throws(() => checkPlan(retired, 'ready', model), /retired ID must use SRC, TSK, or UNK/);

  const highWater = representativePlan(model);
  highWater.id_ledger.high_water_marks.TSK = 0;
  assert.throws(() => checkPlan(highWater, 'ready', model), /Task ID exceeds high-water/);

  const planHighWater = representativePlan(model);
  planHighWater.id_ledger.high_water_marks.PLAN = 0;
  assert.throws(() => checkPlan(planHighWater, 'ready', model), /Plan ID exceeds high-water/);

  const sourceHighWater = representativePlan(model);
  sourceHighWater.id_ledger.high_water_marks.SRC = 3;
  assert.throws(() => checkPlan(sourceHighWater, 'ready', model), /Evidence source ID exceeds high-water/);

  const blockedModel = authorityModel();
  const unknownHighWater = representativePlan(blockedModel);
  addBlocker(unknownHighWater);
  unknownHighWater.id_ledger.high_water_marks.UNK = 0;
  assert.throws(() => checkPlan(unknownHighWater, 'blocked', blockedModel), /Blocking unknown ID exceeds high-water/);

  for (const activeId of ['SRC-000001', 'TSK-000001']) {
    const reused = representativePlan(model);
    reused.id_ledger.retired_ids = [activeId];
    assert.throws(() => checkPlan(reused, 'ready', model), /retired ID must not remain active or be reused/);
  }

  const retiredUnknownModel = authorityModel();
  const retiredUnknown = representativePlan(retiredUnknownModel);
  addBlocker(retiredUnknown);
  retiredUnknown.id_ledger.retired_ids = ['UNK-000001'];
  assert.throws(
    () => checkPlan(retiredUnknown, 'blocked', retiredUnknownModel),
    /retired ID must not remain active or be reused/,
  );
});

test('coverage is bidirectional iff with no omissions, extras, or false Task membership', () => {
  const model = authorityModel({ executableReady: true });
  const missing = representativePlan(model);
  missing.coverage.designs.pop();
  assert.throws(() => checkPlan(missing, 'ready', model), /dynamic Projection domain/);

  const falseMembership = representativePlan(model);
  falseMembership.coverage.tests[0].task_ids = ['TSK-999999'];
  assert.throws(() => checkPlan(falseMembership, 'ready', model), /bidirectional iff/);
});

test('blocked and ready states are biconditional and blocked Plan may carry unavailable executable authority', () => {
  const blockedModel = authorityModel();
  const blocked = representativePlan(blockedModel);
  addBlocker(blocked);
  assert.equal(checkPlan(blocked, 'blocked', blockedModel), true);
  assert.throws(() => checkPlan(blocked, 'ready', blockedModel), /status and blockers|ready Plan requires ready executable authority/);

  const readyModel = authorityModel({ executableReady: true });
  const noBlocker = representativePlan(readyModel);
  assert.throws(() => checkPlan(noBlocker, 'blocked', readyModel), /status and blockers/);
});

test('prior Plan mapping authority rejects omission, forgery, caller prior, and candidate-equal self-attestation', () => {
  const issuedModel = authorityModel({ executableReady: true });
  const plan = representativePlan(issuedModel);
  assert.equal(checkPlan.length, 3, 'checker must not accept a caller prior document parameter');
  const omitted = {
    authoringContext: issuedModel.authoringContext,
    executableAuthority: issuedModel.executableAuthority,
  };
  assert.throws(
    () => checkPlan(plan, 'ready', omitted),
    /prior Plan mapping authority receipt is required/,
  );
  assert.throws(
    () => checkPlan(plan, 'ready', omitted, structuredClone(plan)),
    /prior Plan mapping authority receipt is required/,
    'a caller prior identical to the candidate cannot replace the missing receipt',
  );

  const candidateEqualForgedSnapshot = structuredClone(plan);
  candidateEqualForgedSnapshot.tasks[0].artifact_id = 'TASK-BETA-001';
  assert.throws(
    () => issuePriorPlanMappingAuthority({
      authoringContext: issuedModel.authoringContext,
      registeredPlanSnapshot: candidateEqualForgedSnapshot,
      registeredSourceBytes: registeredPlanBytes(plan),
    }),
    /issuer input must be closed.*registered Plan artifact receipt/i,
    'old Alpha Markdown plus a caller-parsed candidate-equal Beta snapshot must have no issuer API',
  );

  const forgedAbsent = {
    ...issuedModel,
    priorPlanMappingAuthority: deepFreeze({
      authority_version: 'ai-sdlc/prior-plan-mapping-authority/1',
      status: 'absent',
      reason_code: 'NO_REGISTERED_PRIOR_PLAN',
      prior_plan_id: null,
      prior_plan_content_hash: null,
      task_mappings: [],
    }),
  };
  assert.throws(
    () => checkPlan(plan, 'ready', forgedAbsent),
    /exact receipt from its independent runtime issuer/,
  );

  const forgedCandidateEqualPresent = {
    ...issuedModel,
    priorPlanMappingAuthority: deepFreeze({
      authority_version: 'ai-sdlc/prior-plan-mapping-authority/1',
      status: 'present',
      reason_code: null,
      prior_plan_id: plan.execution_plan_id,
      prior_plan_content_hash: hashBytes(registeredPlanBytes(plan)),
      task_mappings: plan.tasks.map(({ artifact_id, task_id }) => ({ artifact_id, task_id })),
    }),
  };
  assert.throws(
    () => checkPlan(plan, 'ready', forgedCandidateEqualPresent),
    /exact receipt from its independent runtime issuer/,
  );
});
