import { spawnSync } from 'node:child_process';
import { readFile, readdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  activeHistoricalTestPattern,
  ARCHIVED_TEST_GATES,
  assertRetiredTestFile,
  INHERITED_V43_TEST_GATES,
  RETIRED_TEST_FILES,
  SERIAL_CURRENT_TEST_PATHS,
} from './test-suite-policy.mjs';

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
const allTestFiles = (await findTestFiles(
  testsRoot,
  new Set([join(testsRoot, 'fixtures')]),
)).sort();

if (allTestFiles.length === 0) {
  console.error('No test files found');
  process.exit(1);
}

function run(args) {
  const result = spawnSync(process.execPath, ['--test', ...args], {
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
  if (!Number.isInteger(result.status)) {
    console.error('Node test runner exited without a status');
    process.exit(1);
  }
  if (result.status !== 0) process.exit(result.status);
}

const historicalTestGates = [
  ...INHERITED_V43_TEST_GATES,
  ...ARCHIVED_TEST_GATES,
];
const gatedPaths = new Set(
  historicalTestGates.map(({ path: relativePath }) => join(packageRoot, relativePath)),
);
const serialCurrentPaths = new Set(
  SERIAL_CURRENT_TEST_PATHS.map((relativePath) => join(packageRoot, relativePath)),
);
const retiredPaths = new Set();
for (const retirement of RETIRED_TEST_FILES) {
  const retiredPath = join(packageRoot, retirement.path);
  if (!allTestFiles.includes(retiredPath)) {
    console.error(`Retired test file is missing: ${retirement.path}`);
    process.exit(1);
  }
  try {
    assertRetiredTestFile(retirement, await readFile(retiredPath, 'utf8'));
  } catch (error) {
    console.error(`Retired test file ${retirement.path}: ${error.message}`);
    process.exit(1);
  }
  retiredPaths.add(retiredPath);
}
const currentTestFiles = allTestFiles.filter((file) => (
  !gatedPaths.has(file) && !serialCurrentPaths.has(file) && !retiredPaths.has(file)
));
run(currentTestFiles);

async function gateArguments(gate, gatePath) {
  return [
    `--test-name-pattern=${activeHistoricalTestPattern(
      gate,
      await readFile(gatePath, 'utf8'),
    )}`,
    gatePath,
  ];
}

// A serial path keeps its own isolated invocation even when it is also gated;
// the gate only narrows which of its assertions still apply.
for (const serialPath of serialCurrentPaths) {
  if (!allTestFiles.includes(serialPath)) {
    console.error(`Serial current test is missing: ${serialPath}`);
    process.exit(1);
  }
  const gate = historicalTestGates.find(
    ({ path: relativePath }) => join(packageRoot, relativePath) === serialPath,
  );
  run(gate === undefined ? [serialPath] : await gateArguments(gate, serialPath));
}

for (const gate of historicalTestGates) {
  const gatePath = join(packageRoot, gate.path);
  if (!allTestFiles.includes(gatePath)) {
    console.error(`Historical test gate is missing: ${gate.path}`);
    process.exit(1);
  }
  if (serialCurrentPaths.has(gatePath)) continue;
  run(await gateArguments(gate, gatePath));
}
