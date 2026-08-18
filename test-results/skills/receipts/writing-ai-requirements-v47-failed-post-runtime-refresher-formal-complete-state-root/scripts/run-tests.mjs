import { spawnSync } from 'node:child_process';
import { readdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

async function findTestFiles(directory, skippedDirectories = new Set()) {
  let entries;

  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch (error) {
    if (error?.code === 'ENOENT') {
      return [];
    }

    throw error;
  }

  const testFiles = [];

  for (const entry of entries) {
    const entryPath = join(directory, entry.name);

    if (entry.isDirectory()) {
      if (!skippedDirectories.has(entryPath)) {
        testFiles.push(...await findTestFiles(entryPath, skippedDirectories));
      }
    } else if (entry.isFile() && entry.name.endsWith('.test.mjs')) {
      testFiles.push(entryPath);
    }
  }

  return testFiles;
}

const packageRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const testsRoot = join(packageRoot, 'tests');
const testFiles = (await findTestFiles(
  testsRoot,
  new Set([join(testsRoot, 'fixtures')]),
)).sort();

if (testFiles.length === 0) {
  console.error('No test files found');
  process.exit(1);
}

const result = spawnSync(process.execPath, ['--test', ...testFiles], {
  stdio: 'inherit',
});

if (result.error) {
  console.error(`Failed to start Node test runner: ${result.error.message}`);
  process.exit(1);
}

if (result.signal) {
  console.error(`Node test runner terminated by signal ${result.signal}`);
  process.exit(1);
}

if (Number.isInteger(result.status)) {
  process.exit(result.status);
}

console.error('Node test runner exited without a status');
process.exit(1);
