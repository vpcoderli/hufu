import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { Parser } from 'commonmark';

import { parseFrontmatter } from '../../lib/frontmatter.mjs';

const skillFile = fileURLToPath(
  new URL('../../skills/profiling-project/SKILL.md', import.meta.url),
);

function yamlContracts(body) {
  const parser = new Parser();
  const document = parser.parse(body);
  const contracts = [];
  const walker = document.walker();
  let event;

  while ((event = walker.next())) {
    if (
      event.entering
      && event.node.type === 'code_block'
      && event.node.info === 'yaml'
      && event.node.literal.startsWith('skill_contract: ')
    ) {
      contracts.push(event.node.literal.trim());
    }
  }

  return contracts;
}

test('profiling-project declares one parseable cross-runtime machine contract', async () => {
  const text = await readFile(skillFile, 'utf8');
  const { body } = parseFrontmatter(text);
  const contracts = yamlContracts(body);
  assert.equal(contracts.length, 1);

  const { attributes } = parseFrontmatter(
    `---\n${contracts[0]}\n---\n`,
  );
  assert.deepEqual(attributes.skill_contract, {
    reads: [
      'repository instructions',
      'project files and read-only command results',
      'schemas/project-profile.schema.json',
      '.ai-sdlc/manifest.json when present',
    ],
    preconditions: [
      'project root is known',
      'read-only inspection is available',
    ],
    writes: [
      '.ai-sdlc/artifacts/PROF-SYS-001.md',
      '.ai-sdlc/manifest.json',
    ],
    validators: [
      'artifact-graph init <project-root> <project-id> when Manifest is absent',
      'artifact-graph register <project-root> <project-root>/.ai-sdlc/artifacts/PROF-SYS-001.md',
      'artifact-graph validate <project-root>',
      'artifact-graph route <project-root>',
    ],
    on_success: 'initialize if needed, register ready profile, validate, then route',
    on_failure: 'record observed failures and stop when validation or route is blocked',
    next_state: 'determined by route result',
  });
  assert.doesNotMatch(text, /\bCodex\b|\bClaude\b|\bGemini\b/);
  assert.doesNotMatch(text, /node scripts\/artifact-graph\.mjs|\bgit\b/i);
});

test('profiling-project makes instruction order, evidence triples, and safe failure behavior explicit', async () => {
  const text = await readFile(skillFile, 'utf8');
  const instructionIndex = text.indexOf('Read repository instruction files first');
  const inspectionIndex = text.indexOf('Inspect manifests');
  assert.ok(instructionIndex > 0);
  assert.ok(inspectionIndex > instructionIndex);

  assert.match(text, /Every material field.*`value`, `state`, and `source`/s);
  assert.match(text, /`observed \| approved \| assumed \| unknown`/);
  assert.match(text, /Never infer a command from convention/i);
  assert.match(text, /recursive invariant includes build and rollback/i);
  assert.match(text, /exact command.*stdout.*stderr.*exit code/is);
  assert.match(
    text,
    /Register the profile[\s\S]*Validate the Manifest[\s\S]*Route only after validation/,
  );
});

test('profiling-project emits a ready profile and initializes a missing Manifest before registration', async () => {
  const text = await readFile(skillFile, 'utf8');
  assert.match(text, /literal `schema_version: "1\.0"`/);
  assert.match(text, /`status: ready`/);
  assert.doesNotMatch(text, /`status: draft`/);
  assert.match(
    text,
    /project_id.*observed.*user-approved canonical identifier/is,
  );
  assert.match(text, /ambiguous.*ask one blocking question/is);

  const initIndex = text.indexOf('Init if needed');
  const writeIndex = text.indexOf('Write the ready profile');
  const registerIndex = text.indexOf('Register the profile');
  const validateIndex = text.indexOf('Validate the Manifest');
  const routeIndex = text.indexOf('Route only after validation');
  assert.ok(initIndex > 0);
  assert.ok(writeIndex > initIndex);
  assert.ok(registerIndex > writeIndex);
  assert.ok(validateIndex > registerIndex);
  assert.ok(routeIndex > validateIndex);
  assert.match(
    text,
    /Manifest is absent[\s\S]*artifact-graph init <project-root> <project-id>/,
  );
  const writeStep = text.slice(writeIndex, registerIndex);
  assert.match(writeStep, /only.*artifact/i);
  assert.match(writeStep, /do not.*Manifest status directly/i);
  assert.match(
    text,
    /artifact-graph register <project-root> <project-root>\/\.ai-sdlc\/artifacts\/PROF-SYS-001\.md/,
  );
});

test('profiling-project forbids string sentinels for every unknown Machine Profile node', async () => {
  const text = await readFile(skillFile, 'utf8');
  assert.match(
    text,
    /For every Machine Profile node.*state\s+`unknown`.*JSON `null`.*string `"unknown"`.*forbidden/s,
  );
});

test('profiling-project requires the executable closed schema and canonical nested maps', async () => {
  const text = await readFile(skillFile, 'utf8');
  assert.match(text, /schemas\/project-profile\.schema\.json/);
  assert.match(text, /register.*validates.*Machine Profile/is);
  assert.match(
    text,
    /commands.*exactly.*install.*start.*lint.*typecheck.*build.*test.*deploy.*rollback/is,
  );
  assert.match(text, /`test\.value`.*named map.*command triples/is);
  assert.doesNotMatch(text, /`test_unit`|`test_contract`/);
  assert.match(
    text,
    /testing\.value.*frameworks.*configurations.*named maps/is,
  );
  assert.match(
    text,
    /frameworks.*configurations.*direct named maps.*must not.*wrapper/is,
  );
  assert.match(text, /collection.*item.*value.*state.*source/is);
  assert.match(
    text,
    /baseline.*command.*working_directory.*stdout.*stderr.*exit_code/is,
  );
});

test('profiling-project defines deterministic non-reversible stream redaction', async () => {
  const text = await readFile(skillFile, 'utf8');
  assert.match(text, /ordinary.*preserve.*exact/is);
  assert.match(text, /Bearer.*credential.*URI/is);
  assert.match(text, /`redacted: true`/);
  assert.match(text, /`redaction_reason`/);
  assert.match(text, /never.*raw secret.*hash/is);
  assert.match(text, /sanitizeStream/);
});

test('profiling-project resolves both register paths and fixes simulation persistence wording', async () => {
  const text = await readFile(skillFile, 'utf8');
  assert.match(
    text,
    /resolve.*project-root.*canonical absolute path.*both.*register arguments/is,
  );
  assert.match(
    text,
    /simulation.*Write only.*artifact.*do not edit Manifest status directly/is,
  );
  assert.match(
    text,
    /simulation.*register persists the Manifest node and.*ready.*status/is,
  );
});
