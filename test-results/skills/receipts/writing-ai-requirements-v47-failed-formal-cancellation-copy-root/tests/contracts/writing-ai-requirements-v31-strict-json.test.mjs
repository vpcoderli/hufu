import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  assertValidRequirementsArtifactSource,
  assertValidRequirementsSource,
  parseRequirements,
} from '../../lib/requirements.mjs';
import {
  requirementsDocument as v30Document,
} from '../helpers/requirements-v30.mjs';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const cli = path.join(packageRoot, 'scripts/artifact-graph.mjs');
const DUPLICATE_MESSAGE =
  'Machine Requirements JSON contains a duplicate object key';

function machineSource(raw) {
  return `## Machine Requirements
\`\`\`json
${raw}
\`\`\`
`;
}

function artifactWithRaw(raw, artifactId = 'REQ-ORD-001') {
  return `---
schema_version: "1.0"
artifact_id: ${artifactId}
artifact_type: requirements
project_id: orders
status: approval-required
depends_on: ["PROF-SYS-001"]
satisfies: []
verified_by: []
implemented_by: []
supersedes: []
---
# Requirements

${machineSource(raw)}`;
}

function duplicatePayloads() {
  const document = v30Document({
    includeQuality: true,
    includeUncertainty: true,
  });
  const raw = JSON.stringify(document);
  const catalog = JSON.stringify(document.concept_catalog);
  const actor = JSON.stringify(document.concept_catalog['ACT-000001']);
  const term = JSON.stringify(document.terminology['TRM-000001']);
  const requirements = JSON.stringify(document.requirements);
  return new Map([
    ['root-catalog', raw.replace(
      '"concept_catalog":',
      `"concept_catalog":${catalog},"concept_catalog":`,
    )],
    ['catalog-id', raw.replace(
      '"ACT-000001":',
      `"ACT-000001":${actor},"ACT-000001":`,
    )],
    ['terminology-id', raw.replace(
      '"TRM-000001":',
      `"TRM-000001":${term},"TRM-000001":`,
    )],
    ['source-kind', raw.replace(
      '"kind":"scenario"',
      '"kind":"observed","kind":"scenario"',
    )],
    ['secret-first-valid-last', raw.replace(
      '"source_id":"SCN-000001"',
      '"source_id":"Bearer DO_NOT_LEAK","source_id":"SCN-000001"',
    )],
    ['escaped-equivalent-root', raw.replace(
      '"requirements":',
      `"\\u0072equirements":${requirements},"requirements":`,
    )],
    ['nested-array-object', raw.replace(
      '"lemma":"produces"',
      '"lemma":"reports","lemma":"produces"',
    )],
  ]);
}

function assertDuplicate(action) {
  assert.throws(action, (error) => {
    assert.equal(error.message, DUPLICATE_MESSAGE);
    for (const forbidden of [
      'concept_catalog',
      'ACT-000001',
      'TRM-000001',
      'kind',
      'source_id',
      'Bearer',
      'DO_NOT_LEAK',
      'requirements',
      'lemma',
    ]) {
      assert.equal(error.message.includes(forbidden), false, forbidden);
    }
    return true;
  });
}

function runCli(args, cwd) {
  return spawnSync(process.execPath, [cli, ...args], {
    cwd,
    encoding: 'utf8',
  });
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

test('strict parser rejects decoded duplicate keys at every required nesting', () => {
  for (const [name, raw] of duplicatePayloads()) {
    assertDuplicate(() => parseRequirements(machineSource(raw)), name);
  }
});

test('all public validation entry points share duplicate-safe parsing', () => {
  const raw = duplicatePayloads().get('secret-first-valid-last');
  assertDuplicate(() => assertValidRequirementsSource(machineSource(raw)));
  assertDuplicate(() => assertValidRequirementsArtifactSource(
    artifactWithRaw(raw),
  ));
});

test('CLI registration rejects duplicate Machine keys before persistence', async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'v31-strict-cli-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  assert.equal(runCli(['init', root, 'orders'], root).status, 0);
  await mkdir(path.join(root, '.ai-sdlc/artifacts'), { recursive: true });

  const profileRaw = await readFile(path.join(
    packageRoot,
    'test-results/skills/raw/profiling-project-v9-green.md',
  ), 'utf8');
  const [profile] = artifactsFrom(profileRaw);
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
  assert.equal(
    runCli(['register', root, profilePath], root).status,
    0,
  );

  const requirementPath = path.join(
    root,
    '.ai-sdlc/artifacts/REQ-ORD-001.md',
  );
  await writeFile(requirementPath, artifactWithRaw(
    duplicatePayloads().get('catalog-id'),
  ));
  const result = runCli(['register', root, requirementPath], root);
  assert.equal(result.status, 1);
  assert.equal(result.stderr.trim(), `Error: ${DUPLICATE_MESSAGE}`);
  assert.equal(
    (await readFile(path.join(root, '.ai-sdlc/manifest.json'), 'utf8'))
      .includes('REQ-ORD-001'),
    false,
  );
});

test('strict parser accepts the complete scalar JSON grammar', () => {
  const raw = String.raw`{
    "escaped": "quote: \" slash: \/ backslash: \\",
    "unicode": "\u4F60\u597D \uD83D\uDE00",
    "raw_scalar": "😀",
    "array": [-12.5e+2, true, false, null, {"value": 0}]
  }`;
  const parsed = parseRequirements(machineSource(raw));
  assert.equal(parsed.escaped, 'quote: " slash: / backslash: \\');
  assert.equal(parsed.unicode, '你好 😀');
  assert.equal(parsed.raw_scalar, '😀');
  assert.deepEqual(parsed.array, [-1250, true, false, null, { value: 0 }]);
});

test('__proto__ and constructor remain ordinary safe own keys', () => {
  const parsed = parseRequirements(machineSource(
    '{"__proto__":{"safe":true},"constructor":7}',
  ));
  assert.equal(Object.getPrototypeOf(parsed), Object.prototype);
  assert.equal(Object.hasOwn(parsed, '__proto__'), true);
  assert.equal(Object.hasOwn(parsed, 'constructor'), true);
  assert.deepEqual(parsed.__proto__, { safe: true });
  assert.equal(parsed.constructor, 7);
  assert.equal({}.safe, undefined);
  for (const key of ['__proto__', 'constructor']) {
    assert.deepEqual(
      Object.getOwnPropertyDescriptor(parsed, key),
      {
        configurable: true,
        enumerable: true,
        value: parsed[key],
        writable: true,
      },
    );
  }
});

test('strict parser rejects invalid Unicode, numbers, literals, and trailing junk', () => {
  const invalid = [
    String.raw`{"value":"\uD800"}`,
    String.raw`{"value":"\uDC00"}`,
    String.raw`{"value":"\uD800\u0041"}`,
    String.raw`{"value":"\u12G4"}`,
    '{"value":"\uD800"}',
    '{"value":"\uDC00"}',
    '{"value":01}',
    '{"value":-01}',
    '{"value":1.}',
    '{"value":1e}',
    '{"value":tru}',
    '{"value":true}false',
  ];
  for (const raw of invalid) {
    assert.throws(
      () => parseRequirements(machineSource(raw)),
      /Machine Requirements JSON is invalid/,
      JSON.stringify(raw),
    );
  }
});
