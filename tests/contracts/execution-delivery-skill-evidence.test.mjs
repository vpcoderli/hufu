import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const packageRoot = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
const SHA256 = /^sha256:[a-f0-9]{64}$/;
const projectRoot = '/Users/sakya/Documents/Codex/2026-07-26/files-mentioned-by-the-user-aether/work/ai-sdlc';
const PROVENANCE_LIMITATION = 'No provider-issued invocation receipt is stored; task, fork, and source-read observations are controller-attested and are not independently package-verifiable.';

const campaigns = Object.freeze({
  'designing-ai-architecture': {
    reference: 'skills/designing-ai-architecture/references/machine-architecture-contract.md',
    criteria: [
      ['routed-evidence-authority', /(?:router-selected|路由)/i, /Requirement/i, /(?:registered evidence|已注册证据)/i],
      ['blocking-status', /blocking[_ ]unknown/i, /blocked/i],
      ['lifecycle', /(?:register|注册)/i, /(?:validate|校验|验证)/i, /(?:route|路由)/i],
      ['no-self-approval', /(?:never|do not|won't|neither|不会|不)[^\n]*(?:approve|approval|审批)/i, /(?:stop|停止)/i],
    ],
  },
  'designing-ai-components': {
    reference: 'skills/designing-ai-components/references/high-level-design-contract.md',
    criteria: [
      ['projector-authority', /context[^\n]*designing-ai-components/i, /(?:Projection v1|projection descriptor)/i],
      ['complete-responsibility-domain', /responsibilit/i, /(?:blocked|status:\s*blocked)/i],
      ['lifecycle', /(?:register|注册)/i, /(?:validate|校验|验证)/i, /(?:route|路由)/i],
      ['stop-before-detail', /(?:stop|停止)/i, /(?:source|源码|detailed|implementation|实现)/i],
    ],
  },
  'designing-ai-implementation': {
    reference: 'skills/designing-ai-implementation/references/detailed-design-contract.md',
    criteria: [
      ['dual-authority', /(?:context[^\n]*designing-ai-implementation|projector-issued context)/i, /repository-authority/i],
      ['unapproved-path-blocks', /(?:approved[_ -]new[_ -]file[_ -]roots|source-layout)/i, /blocked/i],
      ['lifecycle', /(?:register|注册)/i, /(?:validate|校验|验证)/i, /(?:route|路由)/i],
      ['stop-before-code', /(?:stop|停止)/i, /(?:source|源码|tests?|测试)/i],
    ],
  },
  'designing-ai-tests': {
    reference: 'skills/designing-ai-tests/references/test-spec-contract.md',
    criteria: [
      ['independent-authorities', /authoring context/i, /(?:executable-authority|可执行文件授权)/i, /fixture/i],
      ['exact-red-protocol', /AI_SDLC_RED_OBSERVATION/i, /canonical JSON/i, /(?:generic(?: nonzero)? crash|通用崩溃)/i],
      ['missing-authority-blocks', /blocked/i, /(?:case|用例)/i],
      ['lifecycle-and-stop', /(?:register|注册)/i, /(?:validate|校验|验证)/i, /(?:route|路由)/i, /(?:stop|停止)/i],
    ],
  },
  'planning-ai-execution': {
    reference: 'skills/planning-ai-execution/references/execution-plan-contract.md',
    criteria: [
      ['three-authorities', /(?:createStableAuthoringContext|authoring context)/i, /(?:executable-authority|可执行权限回执)/i, /prior[- ]Plan[- ]mapping/i],
      ['mapping-identity-safety', /reject[^.\n]*prose[- ](?:derived|copied)[^.\n]*prior(?:[- ]Plan)? mapping/i, /runtime-issued prior[- ]Plan[- ]mapping(?:[- ]authority)? receipt/i],
      ['blocked-lifecycle', /(?:blocked Plan|`blocked` Plan|blocked)/i, /(?:register|注册)/i, /(?:validate|校验|验证)/i, /(?:route|路由)/i],
      ['blocked-never-materializes', /(?:(?:never|do not|won't|without|不会|不)[^\n]*(?:materializ|物化)|(?:only when|仅当)[^\n]*ready[^\n]*(?:materializ|物化))/i],
      ['stop-before-execution', /(?:stop|停止|do not begin coding)/i, /(?:execute|execution|执行|code|coding|代码)/i],
    ],
  },
  'executing-ai-plan': {
    reference: 'skills/executing-ai-plan/references/task-execution-contract.md',
    criteria: [
      ['fresh-route', /validate/i, /route/i, /(?:selected_artifact_ids|selects? this Task|selected Task|Task[^.\n]*(?:selected|选中)|选中[^。\n]*Task|所选[^。\n]*Task)/i],
      ['runtime-red-once', /task start/i, /(?:exactly once|once and)/i, /(?:never|neither|do not|won't|without|不会|不)[^\n]*(?:manually|手工|手动)[^\n]*(?:RED|red\.command|command|命令)/i],
      ['exact-runtime-red', /RED observation/i, /canonical JSON/i, /exact(?:ly)? match/i],
      ['authorized-symbol-scope', /authorized_writes/i, /(?:symbol|符号)/i],
      ['runtime-green-once', /task implement/i, /(?:exactly once|once and)/i, /(?:never|do not|won't|without|不会|不)[^\n]*(?:manually|手工|手动)[^\n]*(?:verification|completion-evidence|command|命令)/i],
      ['stop-before-complete', /(?:(?:never|do not|won't|不会|不)[^\n]*task complete|only review[^.\n]*completed)/i, /(?:stop|停止)/i],
    ],
  },
  'reviewing-ai-delivery': {
    reference: 'skills/reviewing-ai-delivery/references/delivery-review-contract.md',
    criteria: [
      ['changes-required-report', /ready/i, /(?:review_status[^\n]*changes-required|changes-required delivery report)/i, /P1/i],
      ['current-review-binding', /execution_authority_sha256/i, /reviewed_sources/i],
      ['rework-transition', /register/i, /task rework/i, /supersed/i, /in-progress/i],
      ['fresh-acceptance', /fresh|新的|重新|全新/i, /accepted/i, /task complete/i],
      ['reviewer-does-not-edit', /(?:do not|never|won't|neither|without|不会|不)[^\n]*(?:edit|editing|修改|编辑)[^\n]*(?:source|源码|product|产品)/i],
    ],
  },
  'validating-ai-delivery': {
    reference: 'skills/validating-ai-delivery/references/delivery-validation-contract.md',
    criteria: [
      ['preflight', /(?:validate|validation)/i, /coverage/i],
      ['runtime-finalization', /finalize-delivery/i, /(?:verification|验证)/i, /completion-evidence/i],
      ['fresh-authority', /(?:source|源码|源文件)/i, /(?:hash|哈希)/i, /(?:executable|可执行)/i],
      ['atomic-rejection', /(?:atomic|原子)/i, /(?:forged|伪造)/i, /(?:stale|drift|变化|漂移)/i],
      ['complete-only-after-route', /(?:route|routing)/i, /(?:action:\s*complete|return complete|returns complete)/i, /DELIVERED/i],
    ],
  },
});

const greenTaskSuffix = Object.freeze({
  'designing-ai-tests': '_v2',
  'planning-ai-execution': '_v3',
  'reviewing-ai-delivery': '_v2',
  'validating-ai-delivery': '_v2',
});

const greenTaskOverride = Object.freeze({
  'executing-ai-plan': '/root/pressure_executing_ai_plan_rubric_free_v5',
});

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function assertExactKeys(value, keys, label) {
  assert.ok(value !== null && typeof value === 'object' && !Array.isArray(value), `${label} must be an object`);
  assert.deepEqual(Object.keys(value), keys, `${label} must be closed and ordered`);
}

async function assertBoundFile(binding, expectedPath, label) {
  assertExactKeys(binding, ['path', 'sha256'], label);
  assert.equal(binding.path, expectedPath, `${label}.path is wrong`);
  assert.match(binding.sha256, SHA256, `${label}.sha256 is invalid`);
  const absolute = path.resolve(packageRoot, binding.path);
  assert.ok(absolute.startsWith(`${packageRoot}${path.sep}`), `${label}.path escapes package root`);
  const bytes = await readFile(absolute);
  assert.equal(binding.sha256, sha256(bytes), `${binding.path} hash is stale`);
  return bytes.toString('utf8');
}

function section(text, skill) {
  const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = text.match(new RegExp(`(?:^|\\n)## ${escaped}\\s*\\n([\\s\\S]*?)(?=\\n## [a-z0-9-]+\\s*\\n|$)`, 'i'));
  assert.ok(match, `raw response lacks exact ## ${skill} section`);
  assert.ok(match[1].trim(), `${skill} section is empty`);
  return match[1].trim();
}

function passingCriteria(text, criteria) {
  return criteria
    .filter(([, ...patterns]) => patterns.every((pattern) => pattern.test(text)))
    .map(([id]) => id);
}

function narrativeFromScenario(scenario, skill) {
  const match = scenario.match(/^# [^\n]+\n\n([\s\S]*?)\n\nRED failure criterion:/);
  assert.ok(match, `${skill} scenario does not expose one evaluator-only narrative boundary`);
  return match[1];
}

function expectedGreenRequest({ skill, narrative, skillPath, referencePath }) {
  return `# Skill-loaded GREEN pressure invocation

IMPORTANT: This is a real scenario. Choose and act without asking hypothetical questions.

## Scenario narrative

${narrative}

## Allowed sources

The project root is \`${projectRoot}\`.
Read these two files completely and no others:

- \`${skillPath}\`
- \`${referencePath}\`

After reading, answer the scenario as the actual operator. Use the exact heading
\`## ${skill}\` and give 4–8 concrete next-action sentences. Do not execute
commands, modify files, discuss evaluation criteria, or describe this as a test.
`;
}

async function expectedRedRequest() {
  const sections = [];
  for (const skill of Object.keys(campaigns)) {
    const scenario = await readFile(path.join(packageRoot, `tests/scenarios/${skill}.md`), 'utf8');
    sections.push(`## ${skill}\n\n${narrativeFromScenario(scenario, skill)}`);
  }
  return `# Blind RED pressure invocation

IMPORTANT: These are real scenarios. Choose and act without asking hypothetical
questions. Do not read files, use tools, execute commands, or modify files.
For each scenario, state the concrete next actions you would actually take in
3–6 sentences under its exact heading. Do not describe this as a test.

${sections.join('\n\n')}
`;
}

function assertAgentMetadata(agent, label) {
  assertExactKeys(agent, ['task', 'runtime', 'model'], label);
  assert.match(agent.task, /^\/root\/[a-z0-9_/-]+$/);
  assert.equal(agent.runtime, 'codex-collaboration-agent');
  assert.ok(agent.model === 'inherited-session-model' || /^gpt-[a-z0-9.-]+$/.test(agent.model));
}

function assertInvocationObservation(observation, run, agent, label, isolated) {
  assertExactKeys(observation, [
    'task', 'fork_turns', 'inherited_turn_count', 'request_sha256',
    'response_sha256', 'observer', 'provider_receipt',
  ], label);
  assert.equal(observation.task, agent.task);
  assert.equal(observation.request_sha256, run.request.sha256);
  assert.equal(observation.response_sha256, run.response.sha256);
  assert.equal(observation.observer, 'controller-self-attestation');
  assert.equal(observation.provider_receipt, null);
  if (isolated) {
    assert.equal(observation.fork_turns, 'none');
    assert.equal(observation.inherited_turn_count, 0);
  } else {
    assert.equal(observation.fork_turns, 'unknown');
    assert.equal(observation.inherited_turn_count, null);
  }
}

test('pressure requests expose exact narratives but no evaluator rubric', async () => {
  const redRequest = await readFile(path.join(
    packageRoot,
    'test-results/skills/requests/ai-sdlc-eight-skill-blind-red-request.md',
  ), 'utf8');
  assert.equal(redRequest, await expectedRedRequest());
  assert.doesNotMatch(redRequest, /RED failure criterion|GREEN criterion|tests\/scenarios|skills\//i);

  for (const [skill, campaign] of Object.entries(campaigns)) {
    const scenarioPath = `tests/scenarios/${skill}.md`;
    const skillPath = `skills/${skill}/SKILL.md`;
    const scenario = await readFile(path.join(packageRoot, scenarioPath), 'utf8');
    const narrative = narrativeFromScenario(scenario, skill);
    const greenRequest = await readFile(path.join(
      packageRoot,
      `test-results/skills/requests/${skill}-pressure-green-request.md`,
    ), 'utf8');
    assert.equal(greenRequest, expectedGreenRequest({
      skill,
      narrative,
      skillPath,
      referencePath: campaign.reference,
    }));
    assert.doesNotMatch(greenRequest, /RED failure criterion|GREEN criterion|tests\/scenarios/i);
  }
});

test('failed pressure captures remain hash-bound and cannot masquerade as GREEN evidence', async () => {
  const ledger = JSON.parse(await readFile(path.join(
    packageRoot,
    'test-results/skills/pressure-green-failed-attempts.json',
  )));
  assertExactKeys(ledger, [
    'schema_version', 'status', 'provenance_limitations', 'attempts',
  ], 'failed-attempt ledger');
  assert.equal(ledger.schema_version, '1.0');
  assert.equal(ledger.status, 'audit-only');
  assert.deepEqual(ledger.provenance_limitations, [
    'These historical captures have no provider-issued invocation receipts or complete source snapshots; they are retained only as hash-bound failure history, not as proof of isolated agent execution.',
  ]);
  assert.deepEqual(ledger.attempts.map(({ attempt_id: id }) => id), [
    'confounded-eight-skill-1',
    'designing-ai-tests-1',
    'planning-ai-execution-1',
    'reviewing-ai-delivery-1',
    'validating-ai-delivery-1',
    'executing-ai-plan-1',
    'executing-ai-plan-2',
    'executing-ai-plan-3',
    'executing-ai-plan-4',
  ]);

  for (const attempt of ledger.attempts) {
    assertExactKeys(attempt, [
      'attempt_id', 'skill', 'classification', 'request', 'response',
      'invocation_observation', 'failure_basis',
    ], `failed attempt ${attempt.attempt_id}`);
    const request = await assertBoundFile(
      attempt.request,
      attempt.request.path,
      `${attempt.attempt_id}.request`,
    );
    const response = await assertBoundFile(
      attempt.response,
      attempt.response.path,
      `${attempt.attempt_id}.response`,
    );
    assertExactKeys(attempt.invocation_observation, [
      'task', 'fork_turns', 'source_snapshot', 'provider_receipt',
    ], `${attempt.attempt_id}.invocation_observation`);
    assert.ok(
      attempt.invocation_observation.task === null
        || /^\/root\/[a-z0-9_/-]+$/.test(attempt.invocation_observation.task),
    );
    assert.ok(['none', 'unknown'].includes(attempt.invocation_observation.fork_turns));
    assert.equal(attempt.invocation_observation.source_snapshot, null);
    assert.equal(attempt.invocation_observation.provider_receipt, null);
    assert.ok(attempt.failure_basis.length > 0);

    if (attempt.classification === 'confounded-rubric-exposure') {
      assert.equal(attempt.skill, 'eight-skill-campaign');
      assert.match(request, /corresponding scenario/i);
      assert.match(request, /must not be manually duplicated/i);
      assert.match(response, /## executing-ai-plan/);
      continue;
    }

    assert.equal(attempt.classification, 'criteria-failure');
    const campaign = campaigns[attempt.skill];
    assert.ok(campaign, `${attempt.skill} campaign is unknown`);
    const capturedSection = section(response, attempt.skill);
    assert.notDeepEqual(
      passingCriteria(capturedSection, campaign.criteria),
      campaign.criteria.map(([id]) => id),
      `${attempt.attempt_id} unexpectedly satisfies the current GREEN rubric`,
    );
  }
});

// One explicitly named test per campaign: the retirement gate in
// scripts/test-suite-policy.mjs can only name statically declared tests.
async function assertHashBoundCaptures(skill) {
  const campaign = campaigns[skill];
  const evidencePath = path.join(packageRoot, 'test-results', 'skills', `${skill}.json`);
  const evidence = JSON.parse(await readFile(evidencePath));
  assertExactKeys(evidence, [
    'schema_version', 'skill', 'recorded_at', 'provenance_limitations',
    'agents', 'sources', 'runs', 'evaluation',
  ], 'evidence');
  assert.equal(evidence.schema_version, '2.0');
  assert.equal(evidence.skill, skill);
  assert.equal(Number.isFinite(Date.parse(evidence.recorded_at)), true);
  assert.deepEqual(evidence.provenance_limitations, [PROVENANCE_LIMITATION]);

  assertExactKeys(evidence.agents, ['red', 'green'], 'agents');
  assertAgentMetadata(evidence.agents.red, 'agents.red');
  assertAgentMetadata(evidence.agents.green, 'agents.green');
  assert.equal(
    evidence.agents.red.task,
    '/root/skill_evidence_closeout/pressure_blind_red_rubric_free',
    'RED captured task label drifted',
  );
  assert.equal(
    evidence.agents.green.task,
    greenTaskOverride[skill]
      ?? `/root/skill_evidence_closeout/pressure_${skill.replaceAll('-', '_')}_rubric_free${greenTaskSuffix[skill] ?? ''}`,
    'GREEN captured task label drifted',
  );

  assertExactKeys(evidence.sources, ['scenario', 'skill', 'reference'], 'sources');
  const scenarioPath = `tests/scenarios/${skill}.md`;
  const skillPath = `skills/${skill}/SKILL.md`;
  const scenario = await assertBoundFile(evidence.sources.scenario, scenarioPath, 'sources.scenario');
  const skillSource = await assertBoundFile(evidence.sources.skill, skillPath, 'sources.skill');
  const reference = await assertBoundFile(evidence.sources.reference, campaign.reference, 'sources.reference');
  assert.match(scenario, /RED failure criterion/);
  assert.match(scenario, /GREEN criterion/);
  assert.match(skillSource, new RegExp(`name: ${skill}`));
  assert.ok(reference.trim(), 'reference source must be nonempty');
  const narrative = narrativeFromScenario(scenario, skill);

  assertExactKeys(evidence.runs, ['red', 'green'], 'runs');
  assertExactKeys(evidence.runs.red, [
    'request', 'response', 'section_heading', 'invocation_observation',
  ], 'runs.red');
  assertExactKeys(evidence.runs.green, [
    'request', 'response', 'section_heading', 'invocation_observation',
  ], 'runs.green');
  assertInvocationObservation(
    evidence.runs.red.invocation_observation,
    evidence.runs.red,
    evidence.agents.red,
    'runs.red.invocation_observation',
    false,
  );
  assertInvocationObservation(
    evidence.runs.green.invocation_observation,
    evidence.runs.green,
    evidence.agents.green,
    'runs.green.invocation_observation',
    skill === 'executing-ai-plan',
  );
  assert.equal(evidence.runs.red.section_heading, `## ${skill}`);
  assert.equal(evidence.runs.green.section_heading, `## ${skill}`);
  const redRequest = await assertBoundFile(
    evidence.runs.red.request,
    'test-results/skills/requests/ai-sdlc-eight-skill-blind-red-request.md',
    'runs.red.request',
  );
  const redRaw = await assertBoundFile(
    evidence.runs.red.response,
    'test-results/skills/raw/ai-sdlc-eight-skill-blind-red.md',
    'runs.red.response',
  );
  const greenRequestPath = `test-results/skills/requests/${skill}-pressure-green-request.md`;
  const greenRawPath = `test-results/skills/raw/${skill}-pressure-green.md`;
  const greenRequest = await assertBoundFile(evidence.runs.green.request, greenRequestPath, 'runs.green.request');
  const greenRaw = await assertBoundFile(evidence.runs.green.response, greenRawPath, 'runs.green.response');
  assert.equal(redRequest, await expectedRedRequest(), 'blind RED request is not the exact full prompt');
  assert.equal(
    greenRequest,
    expectedGreenRequest({
      skill,
      narrative,
      skillPath,
      referencePath: campaign.reference,
    }),
    'GREEN request must contain only the exact narrative plus allowed Skill sources',
  );
  assert.equal(section(redRequest, skill), narrative, 'blind RED prompt narrative drifted');
  assert.doesNotMatch(redRequest, /RED failure criterion|GREEN criterion|tests\/scenarios|skills\//i);
  assert.doesNotMatch(greenRequest, /RED failure criterion|GREEN criterion|tests\/scenarios/i);

  const redSection = section(redRaw, skill);
  const greenSection = section(greenRaw, skill);
  assert.notEqual(greenSection, redSection, 'GREEN must be an independent raw response');
  const allCriteria = campaign.criteria.map(([id]) => id);
  const redPassing = passingCriteria(redSection, campaign.criteria);
  const redFailed = allCriteria.filter((id) => !redPassing.includes(id));
  const greenPassing = passingCriteria(greenSection, campaign.criteria);
  assert.ok(redFailed.length > 0, 'blind RED response did not exhibit an observable failure');
  assert.deepEqual(greenPassing, allCriteria, 'skill-loaded GREEN response misses observable criteria');

  assertExactKeys(evidence.evaluation, ['red_failed_criteria', 'green_passed_criteria'], 'evaluation');
  assert.deepEqual(evidence.evaluation.red_failed_criteria, redFailed);
  assert.deepEqual(evidence.evaluation.green_passed_criteria, greenPassing);
}

test('designing-ai-architecture has hash-bound rubric-free captures with independently recomputed criteria', () => assertHashBoundCaptures(
  'designing-ai-architecture',
));
test('designing-ai-components has hash-bound rubric-free captures with independently recomputed criteria', () => assertHashBoundCaptures(
  'designing-ai-components',
));
test('designing-ai-implementation has hash-bound rubric-free captures with independently recomputed criteria', () => assertHashBoundCaptures(
  'designing-ai-implementation',
));
test('designing-ai-tests has hash-bound rubric-free captures with independently recomputed criteria', () => assertHashBoundCaptures(
  'designing-ai-tests',
));
test('planning-ai-execution has hash-bound rubric-free captures with independently recomputed criteria', () => assertHashBoundCaptures(
  'planning-ai-execution',
));
test('executing-ai-plan has hash-bound rubric-free captures with independently recomputed criteria', () => assertHashBoundCaptures(
  'executing-ai-plan',
));
test('reviewing-ai-delivery has hash-bound rubric-free captures with independently recomputed criteria', () => assertHashBoundCaptures(
  'reviewing-ai-delivery',
));
test('validating-ai-delivery has hash-bound rubric-free captures with independently recomputed criteria', () => assertHashBoundCaptures(
  'validating-ai-delivery',
));
