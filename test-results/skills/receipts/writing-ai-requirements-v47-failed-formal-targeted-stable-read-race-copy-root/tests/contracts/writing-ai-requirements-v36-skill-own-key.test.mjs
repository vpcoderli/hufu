import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const skillPath = fileURLToPath(new URL(
  '../../skills/writing-ai-requirements/SKILL.md',
  import.meta.url,
));

test('Skill teaches descriptor-safe policy closure before value reads', async () => {
  const skill = await readFile(skillPath, 'utf8');
  assert.match(skill, /Reflect\.ownKeys/);
  assert.match(skill, /enumerable data descriptors/);
  assert.match(
    skill,
    /symbols, non-enumerable keys, and accessors fail before value reads/,
  );
  const words = skill.trim().split(/\s+/u);
  assert.ok(words.length <= 700, `${words.length} words`);
});
