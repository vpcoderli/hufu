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
import { fileURLToPath } from 'node:url';

import { parseFrontmatter } from '../../lib/frontmatter.mjs';

const cli = fileURLToPath(
  new URL('../../scripts/artifact-graph.mjs', import.meta.url),
);

function run(args) {
  return spawnSync(process.execPath, [cli, ...args], {
    encoding: 'utf8',
  });
}

export async function probeProjectProfileLifecycle(t, artifact) {
  const { attributes } = parseFrontmatter(artifact);
  const root = await mkdtemp(path.join(os.tmpdir(), 'ai-sdlc-profile-probe-'));
  t.after(() => rm(root, { force: true, recursive: true }));

  const initialized = run(['init', root, attributes.project_id]);
  const artifactDirectory = path.join(root, '.ai-sdlc', 'artifacts');
  const artifactPath = path.join(
    artifactDirectory,
    `${attributes.artifact_id}.md`,
  );
  await mkdir(artifactDirectory, { recursive: true });
  await writeFile(artifactPath, artifact);

  const registered = run(['register', root, artifactPath]);
  const validated = registered.status === 0
    ? run(['validate', root])
    : null;
  const manifest = JSON.parse(await readFile(
    path.join(root, '.ai-sdlc', 'manifest.json'),
    'utf8',
  ));

  return {
    root,
    artifactPath,
    attributes,
    initialized,
    registered,
    validated,
    manifest,
  };
}
