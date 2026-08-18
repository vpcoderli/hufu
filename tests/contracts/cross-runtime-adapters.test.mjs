import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const packageRoot = path.dirname(path.dirname(path.dirname(fileURLToPath(import.meta.url))));

async function json(relative) {
  return JSON.parse(await readFile(path.join(packageRoot, relative), 'utf8'));
}

async function text(relative) {
  return readFile(path.join(packageRoot, relative), 'utf8');
}

test('Codex, Claude, and Gemini manifests expose one shared core skill tree', async () => {
  const packageManifest = await json('package.json');
  const codex = await json('.codex-plugin/plugin.json');
  const claude = await json('.claude-plugin/plugin.json');
  const gemini = await json('gemini-extension.json');
  assert.equal(packageManifest.name, 'hufu');

  assert.deepEqual(codex, {
    name: 'hufu',
    version: packageManifest.version,
    description: 'Machine-authoritative AI-first software delivery workflows.',
    author: { name: 'Hufu contributors' },
    skills: './skills/',
    interface: {
      displayName: 'Hufu',
      shortDescription: 'AI-coding requirements, design, tests, and execution.',
      longDescription: 'Produces registered, machine-validated SDLC artifacts and routes coding only from executable state.',
      developerName: 'Hufu contributors',
      category: 'Productivity',
      capabilities: ['Interactive', 'Write'],
      defaultPrompt: 'Use Hufu to route this AI coding task.',
    },
  });
  assert.deepEqual(claude, {
    name: 'hufu',
    version: packageManifest.version,
    description: 'Machine-authoritative AI-first software delivery workflows.',
    author: { name: 'Hufu contributors' },
    skills: './skills/',
  });
  assert.deepEqual(gemini, {
    name: 'hufu',
    version: packageManifest.version,
    description: 'Machine-authoritative AI-first software delivery workflows.',
  });
});

test('adapter documentation changes invocation only and names the public launcher', async () => {
  for (const runtime of ['codex', 'claude', 'gemini']) {
    const guide = await text(`adapters/${runtime}/README.md`);
    assert.match(guide, /skills\//);
    assert.match(guide, /scripts\/artifact-graph\.mjs/);
    assert.match(guide, /absolute/i);
    assert.match(guide, /must not change|不得更改/i);
  }
});

test('every shared skill remains a single canonical directory', async () => {
  const entries = (await readdir(path.join(packageRoot, 'skills'), {
    withFileTypes: true,
  })).filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
  assert.deepEqual(entries, [
    'designing-ai-architecture',
    'designing-ai-components',
    'designing-ai-implementation',
    'designing-ai-increment',
    'designing-ai-tests',
    'executing-ai-plan',
    'planning-ai-execution',
    'profiling-project',
    'reviewing-ai-delivery',
    'using-ai-sdlc',
    'validating-ai-delivery',
    'writing-ai-increment',
    'writing-ai-requirements',
  ]);

  for (const runtime of ['codex', 'claude', 'gemini']) {
    const adapterEntries = await readdir(path.join(packageRoot, 'adapters', runtime));
    assert.deepEqual(adapterEntries, ['README.md']);
  }
  for (const skillName of entries) {
    const skill = await text(`skills/${skillName}/SKILL.md`);
    assert.match(skill, new RegExp(`^---\\nname: ${skillName}\\n`, 'm'));
    assert.match(skill, /^description: .+$/m);
  }
});
