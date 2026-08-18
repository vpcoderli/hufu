import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { parseFrontmatter } from '../../lib/frontmatter.mjs';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const skillPath = path.join(
  packageRoot,
  'skills/writing-ai-requirements/SKILL.md',
);

function machineContract(text) {
  const matches = [
    ...text.matchAll(
      /(?:^|\n)## Skill Contract\s*\n+```yaml\s*\n([\s\S]*?)\n```(?:\n|$)/g,
    ),
  ];
  assert.equal(matches.length, 1, 'must have exactly one Skill Contract block');
  return parseFrontmatter(`---\n${matches[0][1]}\n---\n`)
    .attributes.skill_contract;
}

test('writing-ai-requirements declares one cross-runtime Skill Contract', async () => {
  const text = await readFile(skillPath, 'utf8');
  assert.deepEqual(machineContract(text), {
    reads: [
      'approved user goal and task boundary',
      'valid Project Profile',
      '.ai-sdlc/manifest.json',
      'schemas/requirements.schema.json',
    ],
    preconditions: [
      'Project Profile is valid',
      'Requirements root and artifact path resolve canonically',
    ],
    writes: ['.ai-sdlc/artifacts/REQ-<AAA>-<NNN>.md'],
    validators: [
      'artifact-graph register <root> <absolute-artifact-path>',
      'artifact-graph validate <root>',
      'artifact-graph route <root>',
      'artifact-graph approve <root> <artifact-id> <actor> <reason>',
    ],
    on_success: 'register approval-required requirements, validate, route to approval, and stop',
    on_failure: 'preserve blockers or report tool failure; do not perform downstream work',
    next_state: 'Requirements approval gate',
  });
  assert.match(text, /cross-runtime core.*Codex.*Claude.*Gemini/is);
  assert.match(text, /Adapters translate.*invocation only.*never.*semantics.*gates/is);
});

test('Skill teaches envelope 1.0 and machine schema 3.8 only', async () => {
  const text = await readFile(skillPath, 'utf8');
  for (const phrase of [
    'schema_version: "1.0"',
    'artifact_type: requirements',
    'status: approval-required',
    'depends_on: ["PROF-SYS-001"]',
    '## Machine Requirements',
    '`schema_version` is `"3.8"`',
    '`concept_catalog`',
    'goals',
    'non_goals',
    'global_constraints',
    'terminology',
    'assumptions',
    '`decisions`',
    'blocking_questions',
    'requirements',
  ]) {
    assert.ok(text.includes(phrase), phrase);
  }
  assert.match(text, /Human explanations.*outside.*Machine Requirements/is);
  assert.match(text, /Earlier versions fail closed/is);
});

test('Skill defines an authoritative catalog and ID-only references', async () => {
  const text = await readFile(skillPath, 'utf8');
  for (const key of [
    'semantic_classification',
    'subject',
    'predicate',
    'object',
    'qualifiers',
    'source_state',
    'source_refs',
    'concept_kind',
    'canonical_label',
    'source_id',
  ]) {
    assert.ok(text.includes(`"${key}"`) || text.includes(`\`${key}\``), key);
  }
  assert.match(text, /concept_catalog.*authoritative/is);
  assert.match(text, /Frame and qualifier references are one ID\s+string/is);
  assert.match(text, /ACT\|ENT\|STA\|EVT\|MET\|VAL\|RUL\|RQS\|OUT\|UNK\|RDX/);
  assert.match(text, /one lowercase ASCII.*noun string.*one or two segments/is);
  assert.match(text, /versioned closed policy.*base\/3sg\/past\/gerund/is);
  assert.match(text, /Unknown verbs.*not algorithmically.*approved audit source/is);
});

test('Skill correlates source identity and teaches graph validation layers', async () => {
  const text = await readFile(skillPath, 'utf8');
  assert.match(text, /observed\/OBS.*approved\/APR.*scenario\/SCN.*profile\/PRF/is);
  assert.match(text, /catalog entry.*source_state.*approved.*approved\/APR/is);
  assert.match(text, /source_refs.*nonempty and unique/is);
  assert.match(text, /identity-keyed maps/is);
  assert.match(text, /Schema validates closed local fields/is);
  assert.match(text, /runtime resolves the graph/is);
  assert.match(text, /dangling.*wrong-kind.*unused.*duplicate catalog/is);
});

test('Skill teaches field-local frames without quality_attribute', async () => {
  const text = await readFile(skillPath, 'utf8');
  for (const token of [
    'product_behavior',
    'product_state',
    'product_rule',
    'non_goal',
    'definition/defines',
    'assumption/assumes',
    'question/requires_resolution',
    'actor/acts_as',
    'precondition/exists|requires|is',
    'trigger/initiates',
    'outcome/produces|reports|preserves',
    'failure_behavior/reports|preserves|rejects',
  ]) {
    assert.ok(text.includes(token), token);
  }
  assert.doesNotMatch(text, /`quality_attribute`/);
  assert.doesNotMatch(text, /`quality_claim`/);
  assert.match(text, /v18–v32 technology aliases/is);
});

test('Skill co-locates quality and embeds relations', async () => {
  const text = await readFile(skillPath, 'utf8');
  for (const qualifier of [
    'scope',
    'cardinality',
    'comparison',
    'condition',
    'temporal',
  ]) {
    assert.ok(text.includes(`\`${qualifier}\``), qualifier);
  }
  assert.doesNotMatch(text, /`condition_ref`|`temporal_ref`/);
  assert.match(text, /condition.*subject.*operator.*object/is);
  assert.match(text, /temporal.*event/is);
  assert.match(text, /quality: null \| one closed node/i);
  assert.match(text, /target.*measurement.*same node/is);
  assert.match(text, /multiple quality attributes.*separate Requirement artifacts/is);
  assert.match(text, /descriptor.*runtime-only/is);
});

test('Skill uses write-register-validate-route and a real approval gate', async () => {
  const text = await readFile(skillPath, 'utf8');
  const write = text.indexOf('Write only the artifact');
  const register = text.indexOf('Register each artifact');
  const validate = text.indexOf('Run `artifact-graph validate`');
  const route = text.indexOf('Run `artifact-graph route`');
  assert.ok(write >= 0);
  assert.ok(register > write);
  assert.ok(validate > register);
  assert.ok(route > validate);
  assert.match(text, /canonical absolute root and artifact paths/i);
  assert.match(text, /content hash, inode,\s+canonical path, and symlink/is);
  assert.match(text, /explicit actor and reason/i);
  assert.match(text, /Approval does\s+not authorize coding/is);
  assert.match(text, /For simulation, emit one artifact and run no command/is);
  assert.ok(
    text.trim().split(/\s+/u).length <= 700,
    'Skill must remain at or below 700 words',
  );
});
