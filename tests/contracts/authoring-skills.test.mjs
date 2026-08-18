import test from 'node:test';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { assertAuthoringSkillContract } from './authoring-skill-contract.mjs';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const contracts = {
  'using-ai-sdlc': ['Workflow State Router', 'stale', 'approval'],
  'profiling-project': ['Project Profile Contract', 'observed', 'unknown'],
  'writing-ai-requirements': ['Requirements Contract', 'acceptance', 'non-goals'],
  'designing-ai-architecture': ['Architecture Contract', 'data ownership', 'Decision Brief'],
  'designing-ai-components': ['High-Level Design Contract', 'dependency direction', 'sequence'],
  'designing-ai-implementation': ['Detailed Design Contract', 'exact file', 'concurrency'],
  'designing-ai-tests': ['Test Spec Contract', 'oracle', 'covers'],
  'writing-ai-increment': ['Increment Intent Contract', 'impact probe', 'Machine Increment Intent'],
  'designing-ai-increment': ['Increment Design Contract', 'path-safety', 'Machine Increment Design'],
  'planning-ai-execution': ['Execution Plan Contract', 'Task DAG', 'RED'],
  'executing-ai-plan': ['Task Execution Contract', 'authorized writes', 'RED observation'],
  'reviewing-ai-delivery': ['Delivery Review Contract', 'blocking finding', 'Machine Delivery Report'],
  'validating-ai-delivery': ['Delivery Validation Contract', 'finalize-delivery', 'Machine Delivery Evidence'],
};

for (const [name, requiredText] of Object.entries(contracts)) {
  test(`${name} has valid discovery metadata and its required contract`, async () => {
    const file = path.join(packageRoot, 'skills', name, 'SKILL.md');
    const text = await readFile(file, 'utf8');
    assertAuthoringSkillContract(text, { name, requiredText });
  });
}
