import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));

test('Skill teaches fixed non-disclosing structural policy errors', async () => {
  const source = await readFile(path.join(
    packageRoot,
    'skills/writing-ai-requirements/SKILL.md',
  ), 'utf8');
  assert.match(source, /fixed single-line structural errors/);
  assert.match(
    source,
    /never include a property key, symbol description, or value/,
  );
  assert.match(
    source,
    /symbols, non-enumerable keys, and accessors fail before value reads/,
  );
});
