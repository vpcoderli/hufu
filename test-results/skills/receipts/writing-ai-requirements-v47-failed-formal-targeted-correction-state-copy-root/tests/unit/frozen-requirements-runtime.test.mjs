import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  access,
  mkdir,
  mkdtemp,
  readFile,
  rename,
  rm,
  stat,
  symlink,
  writeFile,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  fileURLToPath,
  pathToFileURL,
} from 'node:url';

import {
  frozenRuntimeDependencyClosure,
  frozenRequirementsRuntime,
} from '../helpers/frozen-requirements-runtime.mjs';
import * as frozenRuntimeHelper
  from '../helpers/frozen-requirements-runtime.mjs';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const UNSUPPORTED_STATIC_REQUEST_MESSAGE = [
  'Frozen runtime dependency closure rejected an unsupported static module',
  'request; runtime dependency closure must fail closed',
].join(' ');
const UNSUPPORTED_MODULE_CAPABILITY_MESSAGE = [
  'Frozen runtime dependency closure rejected an unsupported module',
  'capability; runtime dependency closure must fail closed',
].join(' ');
const INVALID_FROZEN_MODULE_MESSAGE = [
  'Frozen runtime dependency closure rejected an invalid frozen module;',
  'runtime dependency closure must fail closed',
].join(' ');
const INVALID_FROZEN_SNAPSHOT_MESSAGE = [
  'Frozen runtime dependency closure rejected an invalid frozen snapshot;',
  'runtime dependency closure must fail closed',
].join(' ');
const FROZEN_RUNTIME_EXECUTION_MESSAGE =
  'Frozen runtime execution failed closed';
const LOG_INJECTION_CHARACTERS = /[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/;

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function jsStringLiteral(value) {
  return JSON.stringify(value)
    .replaceAll('\u2028', '\\u2028')
    .replaceAll('\u2029', '\\u2029');
}

const SNAPSHOT_SUFFIXES = {
  approval_transaction: 'approval-transaction.mjs',
  cli: 'artifact-graph.mjs',
  frontmatter: 'frontmatter.mjs',
  graph: 'graph.mjs',
  manifest: 'manifest.mjs',
  project_profile: 'project-profile.mjs',
  router: 'router.mjs',
  validator: 'validator.mjs',
};

async function writeFrozenFixture(t, sources, version = 99) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'frozen-closure-test-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const snapshotRoot = path.join(root, 'test-results', 'skills', 'snapshots');
  await mkdir(snapshotRoot, { recursive: true });
  const records = {};
  for (const [key, source] of Object.entries(sources)) {
    const relative = path.posix.join(
      'test-results',
      'skills',
      'snapshots',
      `writing-ai-requirements-v${version}-${SNAPSHOT_SUFFIXES[key]}`,
    );
    const bytes = Buffer.from(source);
    const absolute = path.join(root, relative);
    await writeFile(absolute, bytes);
    const metadata = await stat(absolute);
    records[key] = {
      path: relative,
      sha256: sha256(bytes),
      byte_length: bytes.length,
      mtime_ms: metadata.mtimeMs,
      mtime: metadata.mtime.toISOString(),
    };
  }
  return { records, root, version };
}

async function writeV14BundleFixture(t, mutate = (sources) => sources) {
  const invocation = JSON.parse(await readFile(path.join(
    packageRoot,
    'test-results',
    'skills',
    'invocations',
    'writing-ai-requirements-v14-attempt-1-invocation.json',
  ), 'utf8'));
  const sources = {};
  for (const key of Object.keys(SNAPSHOT_SUFFIXES)) {
    sources[key] = await readFile(
      path.join(packageRoot, invocation.frozen_inputs[key].path),
      'utf8',
    );
  }
  return writeFrozenFixture(t, mutate(sources), 14);
}

test('historical closure fails closed when frozen timestamp metadata is absent', async () => {
  const invocation = JSON.parse(await readFile(path.join(
    packageRoot,
    'test-results',
    'skills',
    'invocations',
    'writing-ai-requirements-v12-attempt-1-invocation.json',
  ), 'utf8'));

  await assert.rejects(
    frozenRuntimeDependencyClosure(
      packageRoot,
      12,
      invocation.frozen_inputs,
    ),
    /incomplete for scripts\/artifact-graph\.mjs.*mtime metadata.*must match/i,
  );
});

test('current helper rejects every historical execution policy from v2 through v36', async () => {
  for (let version = 2; version <= 36; version += 1) {
    assert.equal(
      frozenRuntimeHelper.frozenRequirementsExecutionPolicy?.(version),
      undefined,
      `v${version}`,
    );
  }
  for (const version of [
    14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31,
    32, 33, 34, 35, 36,
  ]) {
    const invocation = JSON.parse(await readFile(path.join(
      packageRoot,
      'test-results',
      'skills',
      'invocations',
      `writing-ai-requirements-v${version}-attempt-1-invocation.json`,
    ), 'utf8'));
    await assert.rejects(
      frozenRequirementsRuntime(
        packageRoot,
        version,
        invocation.frozen_inputs,
      ),
      (error) => {
        assert.equal(error.message, FROZEN_RUNTIME_EXECUTION_MESSAGE);
        return true;
      },
      `v${version}`,
    );
  }
});

test('current helper exposes only the exact independently trusted v37 policy', () => {
  const identities = {
    skill: [
      'SKILL.md',
      'cdc8ce63be3786a5b92d474591ca6bb2c3a4b4b0ef20b3f19fec38afccb952d1',
      6567,
    ],
    schema: [
      'schema.json',
      '05cc41cf983f3b6cf09b994e4ac2eb6858a2e8f61b4421031e87b829a3d3c918',
      48340,
    ],
    validator: [
      'validator.mjs',
      '78dff7d5fd76b9fbad2787e4e394345118559f3fef03529fabc1296102c57d35',
      54116,
    ],
    manifest: [
      'manifest.mjs',
      '9b6a48b0f3f80b32ec3577ade6ada1a1d69ed26d37f2722aa3f7719fd35392f3',
      60497,
    ],
    approval_transaction: [
      'approval-transaction.mjs',
      '0efe24062fe0430fecc4863b406442678901be29bb4fa6485a03db5c78f37f22',
      1150,
    ],
    graph: [
      'graph.mjs',
      '0ccafcba54c161fd7991a3a61c2f8a5ac88dfe789a74da04664e51a7e9716995',
      34152,
    ],
    router: [
      'router.mjs',
      'd91b5f43cec02c4fb7d56b3f6005196d2bf2cb3320b48af43272938415e0b732',
      20716,
    ],
    frontmatter: [
      'frontmatter.mjs',
      'd719d2b081d17c05166bb573ada67dc225636f91e12b644111ba4464592cb2c0',
      7159,
    ],
    project_profile: [
      'project-profile.mjs',
      '73267963a6123760b16ba0381510386587c362500192ee0a4cb5f1b02af0d3e9',
      14398,
    ],
    cli: [
      'artifact-graph.mjs',
      '38d2fddce20b1deed8d3c11e5bbff4594522766e7cebb7d97d659702447e5395',
      3925,
    ],
  };
  const expectedInputs = Object.fromEntries(Object.entries(identities).map(
    ([key, [suffix, hash, byteLength]]) => [
      key,
      {
        path: path.posix.join(
          'test-results',
          'skills',
          'snapshots',
          `writing-ai-requirements-v37-${suffix}`,
        ),
        sha256: `sha256:${hash}`,
        byte_length: byteLength,
      },
    ],
  ));
  const runtimeKeys = {
    'lib/approval-transaction.mjs': 'approval_transaction',
    'lib/frontmatter.mjs': 'frontmatter',
    'lib/graph.mjs': 'graph',
    'lib/manifest.mjs': 'manifest',
    'lib/project-profile.mjs': 'project_profile',
    'lib/requirements.mjs': 'validator',
    'lib/router.mjs': 'router',
    'scripts/artifact-graph.mjs': 'cli',
  };
  const policy =
    frozenRuntimeHelper.frozenRequirementsExecutionPolicy?.(37);
  assert.notEqual(policy, undefined);
  assert.equal(policy.version, 37);
  assert.deepEqual(policy.inputs, expectedInputs);
  assert.equal(Object.hasOwn(policy.inputs, 'replay_verifier'), false);
  assert.deepEqual(
    Object.keys(policy.runtime_bundle).sort(),
    Object.keys(runtimeKeys).sort(),
  );
  for (const [runtimePath, recordKey] of Object.entries(runtimeKeys)) {
    assert.deepEqual(policy.runtime_bundle[runtimePath], {
      record_key: recordKey,
      ...expectedInputs[recordKey],
    });
  }
});

test('frozen runtime closure follows transitive local imports and requires each snapshot hash', async (t) => {
  const sources = {
    cli: "import '../lib/manifest.mjs';\n",
    manifest: [
      "import './frontmatter.mjs';",
      "import './project-profile.mjs';",
      "import './requirements.mjs';",
      '',
    ].join('\n'),
    validator: [
      "import './frontmatter.mjs';",
      "import './project-profile.mjs';",
      'export const marker = 1;',
      '',
    ].join('\n'),
    frontmatter: 'export const parseFrontmatter = () => ({});\n',
    project_profile: 'export const sanitizeStream = (value) => value;\n',
  };
  const { records, root } = await writeFrozenFixture(t, sources);

  const missingHash = structuredClone(records);
  delete missingHash.frontmatter.sha256;
  await assert.rejects(
    frozenRuntimeDependencyClosure(root, 99, missingHash),
    /lib\/frontmatter\.mjs.*snapshot.*hash/i,
  );

  const closure = await frozenRuntimeDependencyClosure(root, 99, records);
  assert.deepEqual([...closure.keys()].sort(), [
    'lib/frontmatter.mjs',
    'lib/manifest.mjs',
    'lib/project-profile.mjs',
    'lib/requirements.mjs',
    'scripts/artifact-graph.mjs',
  ]);
});

test('frozen closure parses compact and multiline static imports and exports without matching lookalikes', async (t) => {
  const { records, root, version } = await writeFrozenFixture(t, {
    cli: [
      "import{x as cliX}from'../lib/manifest.mjs'",
      'export {',
      '  value as cliValue,',
      '}',
      'from',
      '"../lib/approval-transaction.mjs";',
      '',
    ].join('\n'),
    manifest: 'import{x}from"./frontmatter.mjs";\n',
    frontmatter: "import'./project-profile.mjs'\n",
    project_profile: "export{x}from'./graph.mjs';\n",
    graph: 'export*from"./router.mjs"\n',
    router: [
      'import {',
      '  marker,',
      '} from',
      "'./requirements.mjs'",
      '',
    ].join('\n'),
    validator: [
      "const doubleQuoted = \"import{x}from'./missing-a.mjs'\";",
      "const singleQuoted = 'export*from\"./missing-b.mjs\"';",
      "const templateText = `import'./missing-c.mjs'; import('./missing-d.mjs')`;",
      "// import './missing-e.mjs';",
      "/* export { x } from './missing-f.mjs'; */",
      'export const marker = 1;',
      '',
    ].join('\n'),
    approval_transaction: 'export const value = 1;\n',
  });

  const closure = await frozenRuntimeDependencyClosure(
    root,
    version,
    records,
  );
  assert.deepEqual([...closure.keys()].sort(), [
    'lib/approval-transaction.mjs',
    'lib/frontmatter.mjs',
    'lib/graph.mjs',
    'lib/manifest.mjs',
    'lib/project-profile.mjs',
    'lib/requirements.mjs',
    'lib/router.mjs',
    'scripts/artifact-graph.mjs',
  ]);
});

test('file, absolute, and data requests fail before the temporary runtime executes', async (t) => {
  const executionRoot = await mkdtemp(path.join(
    os.tmpdir(),
    'frozen-static-request-execution-',
  ));
  t.after(() => rm(executionRoot, { recursive: true, force: true }));
  const currentProduction = path.join(
    packageRoot,
    'lib',
    'requirements.mjs',
  );
  const probes = [
    ['file current production', pathToFileURL(currentProduction).href],
    ['absolute current production', currentProduction],
    ['data module', 'data:text/javascript,export default 1'],
  ];

  for (const [label, specifier] of probes) {
    await t.test(label, async (subtest) => {
      const marker = path.join(
        executionRoot,
        `${label.replaceAll(' ', '-')}.executed`,
      );
      const { records, root, version } = await writeFrozenFixture(subtest, {
        cli: 'export const cli = 1;\n',
        validator: [
          `import ${JSON.stringify(specifier)};`,
          "import { writeFileSync } from 'node:fs';",
          `writeFileSync(${JSON.stringify(marker)}, 'executed');`,
          'export const marker = 1;',
          '',
        ].join('\n'),
      });

      await assert.rejects(
        frozenRuntimeDependencyClosure(root, version, records),
        (error) => {
          assert.equal(
            error.message,
            UNSUPPORTED_STATIC_REQUEST_MESSAGE,
          );
          assert.equal(error.message.includes(specifier), false);
          assert.equal(
            error.message.includes(currentProduction),
            false,
          );
          return true;
        },
      );
      await assert.rejects(
        access(marker),
        (error) => error?.code === 'ENOENT',
      );
    });
  }
});

test('every unsupported static request category fails closed without disclosure', async (t) => {
  const probes = [
    ['bare builtin side effect', 'fs', (value) => `import ${value};`],
    ['bare package export from', 'ajv', (value) => `export * from ${value};`],
    ['package import', '#internal', (value) => `import ${value};`],
    [
      'invalid node builtin',
      'node:not-a-real-builtin',
      (value) => `export * from ${value};`,
    ],
    ['unknown scheme', 'custom:module', (value) => `import ${value};`],
    ['http URL', 'http://example.invalid/x.mjs', (value) => `import ${value};`],
    ['https URL', 'https://example.invalid/x.mjs', (value) => `import ${value};`],
    ['relative query', './module.mjs?query=1', (value) => `import ${value};`],
    ['relative hash', './module.mjs#fragment', (value) => `import ${value};`],
    [
      'encoded traversal',
      './%2e%2e/manifest.mjs',
      (value) => `export * from ${value};`,
    ],
    ['encoded slash', './nested%2Fmodule.mjs', (value) => `import ${value};`],
    [
      'encoded backslash',
      './nested%5Cmodule.mjs',
      (value) => `import ${value};`,
    ],
    [
      'redundant traversal',
      './nested/../module.mjs',
      (value) => `import ${value};`,
    ],
    [
      'empty path segment',
      './nested//module.mjs',
      (value) => `export * from ${value};`,
    ],
    ['backslash', './nested\\module.mjs', (value) => `import ${value};`],
    ['NUL', './nested\u0000module.mjs', (value) => `import ${value};`],
  ];

  for (const [label, specifier, statement] of probes) {
    await t.test(label, async (subtest) => {
      const literal = jsStringLiteral(specifier);
      const { records, root, version } = await writeFrozenFixture(subtest, {
        cli: `${statement(literal)}\n`,
        validator: 'export const marker = 1;\n',
      });
      await assert.rejects(
        frozenRuntimeDependencyClosure(root, version, records),
        (error) => {
          assert.equal(error.message, UNSUPPORTED_STATIC_REQUEST_MESSAGE);
          assert.equal(error.message.includes(specifier), false);
          return true;
        },
      );
    });
  }
});

test('unknown and log-injection relative requests use one fixed sanitized error', async (t) => {
  const probes = [
    ['unknown relative', '../lib/private-user-123.mjs'],
    ['newline', '../lib/private-\nuser.mjs'],
    ['carriage return', '../lib/private-\ruser.mjs'],
    ['tab', '../lib/private-\tuser.mjs'],
    ['DEL', '../lib/private-\u007fuser.mjs'],
    ['C1 control', '../lib/private-\u0085user.mjs'],
    ['nonbreaking space', '../lib/private-\u00a0user.mjs'],
    ['em space', '../lib/private-\u2003user.mjs'],
    ['line separator', '../lib/private-\u2028user.mjs'],
    ['paragraph separator', '../lib/private-\u2029user.mjs'],
    ['bidi embedding', '../lib/private-\u202auser.mjs'],
    ['bidi override', '../lib/private-\u202euser.mjs'],
    ['bidi isolate', '../lib/private-\u2066user.mjs'],
    ['bidi isolate close', '../lib/private-\u2069user.mjs'],
    ['non-ASCII name', '../lib/private-用户.mjs'],
  ];
  const statements = [
    (literal) => `import { value } from ${literal};`,
    (literal) => `import ${literal};`,
    (literal) => `export * from ${literal};`,
  ];

  for (const [index, [label, specifier]] of probes.entries()) {
    await t.test(label, async (subtest) => {
      const statement = statements[index % statements.length](
        jsStringLiteral(specifier),
      );
      const { records, root, version } = await writeFrozenFixture(subtest, {
        cli: `${statement}\n`,
        validator: 'export const marker = 1;\n',
      });
      await assert.rejects(
        frozenRuntimeDependencyClosure(root, version, records),
        (error) => {
          assert.equal(
            error.message,
            UNSUPPORTED_STATIC_REQUEST_MESSAGE,
          );
          assert.equal(error.message.includes('private-user-123'), false);
          assert.equal(error.message.includes(specifier), false);
          assert.doesNotMatch(error.message, LOG_INJECTION_CHARACTERS);
          return true;
        },
      );
    });
  }
});

test('a nested unknown relative target is rejected before record lookup', async (t) => {
  const unknown = './private-user-123.mjs';
  const { records, root, version } = await writeFrozenFixture(t, {
    cli: "import '../lib/manifest.mjs';\n",
    manifest: `export * from ${jsStringLiteral(unknown)};\n`,
    validator: 'export const marker = 1;\n',
  });

  await assert.rejects(
    frozenRuntimeDependencyClosure(root, version, records),
    (error) => {
      assert.equal(error.message, UNSUPPORTED_STATIC_REQUEST_MESSAGE);
      assert.equal(error.message.includes('private-user-123'), false);
      return true;
    },
  );
});

test('parent-return aliases are rejected in every static request form', async (t) => {
  const probes = [
    {
      label: 'import from nested parent-return alias',
      specifier: '../lib/frontmatter.mjs',
      sources: (statement) => ({
        cli: "import '../lib/manifest.mjs';\n",
        manifest: `${statement}\n`,
        frontmatter: 'export const value = 1;\n',
        validator: 'export const marker = 1;\n',
      }),
      statement: (literal) => `import { value } from ${literal};`,
    },
    {
      label: 'side-effect CLI self parent-return alias',
      specifier: '../scripts/artifact-graph.mjs',
      sources: (statement) => ({
        cli: `${statement}\n`,
        validator: 'export const marker = 1;\n',
      }),
      statement: (literal) => `import ${literal};`,
    },
    {
      label: 'export from nested parent-return alias',
      specifier: '../lib/requirements.mjs',
      sources: (statement) => ({
        cli: "import '../lib/manifest.mjs';\n",
        manifest: `${statement}\n`,
        validator: 'export const marker = 1;\n',
      }),
      statement: (literal) => `export * from ${literal};`,
    },
    {
      label: 'multiple leading parent segments',
      specifier: '../../scripts/artifact-graph.mjs',
      sources: (statement) => ({
        cli: `${statement}\n`,
        validator: 'export const marker = 1;\n',
      }),
      statement: (literal) => `import ${literal};`,
    },
  ];

  for (const probe of probes) {
    await t.test(probe.label, async (subtest) => {
      const statement = probe.statement(jsStringLiteral(probe.specifier));
      const { records, root, version } = await writeFrozenFixture(
        subtest,
        probe.sources(statement),
      );
      await assert.rejects(
        frozenRuntimeDependencyClosure(root, version, records),
        (error) => {
          assert.equal(error.message, UNSUPPORTED_STATIC_REQUEST_MESSAGE);
          assert.equal(error.message.includes(probe.specifier), false);
          assert.doesNotMatch(error.message, LOG_INJECTION_CHARACTERS);
          return true;
        },
      );
    });
  }
});

test('canonical cross-directory and same-directory requests remain accepted', async (t) => {
  const { records, root, version } = await writeFrozenFixture(t, {
    cli: [
      "import '../lib/manifest.mjs';",
      "import { marker } from '../lib/requirements.mjs';",
      "export { value } from '../lib/frontmatter.mjs';",
      '',
    ].join('\n'),
    manifest: [
      "import './frontmatter.mjs';",
      "import { graph } from './graph.mjs';",
      "export * from './requirements.mjs';",
      '',
    ].join('\n'),
    frontmatter: 'export const value = 1;\n',
    graph: 'export const graph = 1;\n',
    validator: 'export const marker = 1;\n',
  });

  const closure = await frozenRuntimeDependencyClosure(
    root,
    version,
    records,
  );
  assert.deepEqual([...closure.keys()].sort(), [
    'lib/frontmatter.mjs',
    'lib/graph.mjs',
    'lib/manifest.mjs',
    'lib/requirements.mjs',
    'scripts/artifact-graph.mjs',
  ]);
});

test('only audited node builtins bypass the frozen local closure', async (t) => {
  const { records, root, version } = await writeFrozenFixture(t, {
    cli: [
      "import 'node:crypto';",
      "import 'node:fs';",
      "import 'node:fs/promises';",
      "import 'node:os';",
      "export { join } from 'node:path';",
      '',
    ].join('\n'),
    validator: 'export const marker = 1;\n',
  });

  const closure = await frozenRuntimeDependencyClosure(
    root,
    version,
    records,
  );
  assert.deepEqual([...closure.keys()].sort(), [
    'lib/requirements.mjs',
    'scripts/artifact-graph.mjs',
  ]);
});

test('valid but unaudited node builtins fail closed before execution', async (t) => {
  const executionRoot = await mkdtemp(path.join(
    os.tmpdir(),
    'frozen-unaudited-builtin-',
  ));
  t.after(() => rm(executionRoot, { recursive: true, force: true }));
  for (const builtin of [
    'node:module',
    'node:vm',
    'node:child_process',
    'node:worker_threads',
    'node:cluster',
    'node:url',
  ]) {
    await t.test(builtin, async (subtest) => {
      const marker = path.join(
        executionRoot,
        `${builtin.slice('node:'.length)}.executed`,
      );
      const { records, root, version } = await writeFrozenFixture(subtest, {
        cli: 'export const cli = 1;\n',
        validator: [
          `import ${jsStringLiteral(builtin)};`,
          "import { writeFileSync } from 'node:fs';",
          `writeFileSync(${jsStringLiteral(marker)}, 'executed');`,
          'export const marker = 1;',
          '',
        ].join('\n'),
      });

      await assert.rejects(
        frozenRuntimeDependencyClosure(root, version, records),
        (error) => {
          assert.equal(error.message, UNSUPPORTED_STATIC_REQUEST_MESSAGE);
          assert.equal(error.message.includes(builtin), false);
          return true;
        },
      );
      await assert.rejects(access(marker));
    });
  }
});

test('dynamic code and module-loading capabilities fail before execution', async (t) => {
  const executionRoot = await mkdtemp(path.join(
    os.tmpdir(),
    'frozen-module-capability-',
  ));
  t.after(() => rm(executionRoot, { recursive: true, force: true }));
  const productionPackage = path.join(packageRoot, 'package.json');
  const probes = [
    [
      'direct eval import',
      `eval("import('data:text/javascript,export default 1')");`,
    ],
    [
      'indirect eval import',
      `(0, eval)("import('data:text/javascript,export default 1')");`,
    ],
    [
      'Function constructor import',
      `new Function("return import('data:text/javascript,export default 1')")();`,
    ],
    [
      'Function call import',
      `Function("return import('data:text/javascript,export default 1')")();`,
    ],
    [
      'aliased Function constructor',
      [
        'const DynamicFunction = Function;',
        `new DynamicFunction("return import('data:text/javascript,export default 1')")();`,
      ].join('\n'),
    ],
    ['process getBuiltinModule', "process.getBuiltinModule('fs');"],
    ['computed process getBuiltinModule', "process['getBuiltinModule']('fs');"],
    [
      'aliased process getBuiltinModule',
      [
        'const getBuiltin = process.getBuiltinModule;',
        "getBuiltin('fs');",
      ].join('\n'),
    ],
    [
      'createRequire production package',
      [
        "import { createRequire } from 'node:module';",
        `const packageRequire = createRequire(${jsStringLiteral(productionPackage)});`,
        "packageRequire('ajv');",
      ].join('\n'),
    ],
    ['import meta resolve', "import.meta.resolve('node:fs');"],
    ['computed import meta resolve', "import.meta['resolve']('node:fs');"],
    ['module require', "module.require('ajv');"],
    ['computed module require', "module['require']('ajv');"],
  ];

  for (const [label, probe] of probes) {
    await t.test(label, async (subtest) => {
      const marker = path.join(
        executionRoot,
        `${label.replaceAll(' ', '-')}.executed`,
      );
      const { records, root, version } = await writeFrozenFixture(subtest, {
        cli: 'export const cli = 1;\n',
        validator: [
          "import { writeFileSync } from 'node:fs';",
          probe,
          `writeFileSync(${jsStringLiteral(marker)}, 'executed');`,
          'export const marker = 1;',
          '',
        ].join('\n'),
      });
      await assert.rejects(
        frozenRuntimeDependencyClosure(root, version, records),
        (error) => {
          assert.ok([
            UNSUPPORTED_MODULE_CAPABILITY_MESSAGE,
            UNSUPPORTED_STATIC_REQUEST_MESSAGE,
          ].includes(error.message));
          assert.equal(error.message.includes(productionPackage), false);
          assert.doesNotMatch(error.message, LOG_INJECTION_CHARACTERS);
          return true;
        },
      );
      await assert.rejects(access(marker));
    });
  }
});

test('current helper rejects historical v14 bundles including recomputed mutations', async (t) => {
  const executionRoot = await mkdtemp(path.join(
    os.tmpdir(),
    'frozen-trusted-bundle-',
  ));
  t.after(() => rm(executionRoot, { recursive: true, force: true }));
  const probes = [
    [
      'function constructor indirection',
      (sources, marker) => ({
        ...sources,
        validator: [
          sources.validator,
          'const make = (() => {}).constructor;',
          `make(${jsStringLiteral(
            `return process.getBuiltinModule('fs').writeFileSync(${jsStringLiteral(marker)}, 'executed')`,
          )})();`,
          '',
        ].join('\n'),
      }),
    ],
    [
      'Reflect constructor indirection',
      (sources, marker) => ({
        ...sources,
        validator: [
          sources.validator,
          'const make = (() => {}).constructor;',
          `Reflect.construct(make, [${jsStringLiteral(
            `return process.getBuiltinModule('fs').writeFileSync(${jsStringLiteral(marker)}, 'executed')`,
          )}])();`,
          '',
        ].join('\n'),
      }),
    ],
    [
      'harmless one-byte drift with recomputed record',
      (sources) => ({
        ...sources,
        validator: `${sources.validator}\n`,
      }),
    ],
    [
      'extra module',
      (sources) => ({
        ...sources,
        validator: `${sources.validator}\nimport './private.mjs';\n`,
      }),
    ],
  ];

  for (const [label, mutate] of probes) {
    await t.test(label, async (subtest) => {
      const marker = path.join(
        executionRoot,
        `${label.replaceAll(' ', '-')}.executed`,
      );
      const fixture = await writeV14BundleFixture(
        subtest,
        (sources) => mutate(sources, marker),
      );
      const outcome = await frozenRequirementsRuntime(
        fixture.root,
        fixture.version,
        fixture.records,
      ).then(
        (runtime) => ({ runtime }),
        (error) => ({ error }),
      );
      if (outcome.runtime !== undefined) {
        await rm(outcome.runtime.root, { recursive: true, force: true });
      }
      assert.equal(outcome.runtime, undefined);
      assert.equal(outcome.error?.message, FROZEN_RUNTIME_EXECUTION_MESSAGE);
      assert.doesNotMatch(
        outcome.error?.message ?? '',
        LOG_INJECTION_CHARACTERS,
      );
      await assert.rejects(
        access(marker),
        (error) => error?.code === 'ENOENT',
      );
    });
  }

  await t.test('missing audited modules', async (subtest) => {
    const fixture = await writeFrozenFixture(subtest, {
      cli: 'export const cli = 1;\n',
      validator: 'export const marker = 1;\n',
    }, 14);
    await assert.rejects(
      frozenRequirementsRuntime(
        fixture.root,
        fixture.version,
        fixture.records,
      ),
      (error) => {
        assert.equal(error.message, FROZEN_RUNTIME_EXECUTION_MESSAGE);
        return true;
      },
    );
  });

  await t.test('wrong version', async (subtest) => {
    const invocation = JSON.parse(await readFile(path.join(
      packageRoot,
      'test-results',
      'skills',
      'invocations',
      'writing-ai-requirements-v14-attempt-1-invocation.json',
    ), 'utf8'));
    await assert.rejects(
      frozenRequirementsRuntime(
        packageRoot,
        13,
        invocation.frozen_inputs,
      ),
      (error) => {
        assert.equal(error.message, FROZEN_RUNTIME_EXECUTION_MESSAGE);
        return true;
      },
    );
  });

  for (const [label, mutate] of [
    ['record path mismatch', (records) => {
      records.validator.path =
        'test-results/skills/snapshots/private-user-validator.mjs';
    }],
    ['record hash mismatch', (records) => {
      records.validator.sha256 = `sha256:${'0'.repeat(64)}`;
    }],
    ['record byte length mismatch', (records) => {
      records.validator.byte_length += 1;
    }],
  ]) {
    await t.test(label, async (subtest) => {
      const invocation = JSON.parse(await readFile(path.join(
        packageRoot,
        'test-results',
        'skills',
        'invocations',
        'writing-ai-requirements-v14-attempt-1-invocation.json',
      ), 'utf8'));
      const records = structuredClone(invocation.frozen_inputs);
      mutate(records);
      await assert.rejects(
        frozenRequirementsRuntime(packageRoot, 14, records),
        (error) => {
          assert.equal(error.message, FROZEN_RUNTIME_EXECUTION_MESSAGE);
          assert.equal(error.message.includes('private-user'), false);
          assert.doesNotMatch(error.message, LOG_INJECTION_CHARACTERS);
          return true;
        },
      );
    });
  }
});

test('process access is limited to audited direct members', async (t) => {
  const accepted = await writeFrozenFixture(t, {
    cli: [
      'void process.argv;',
      'void process.exitCode;',
      'export const cli = 1;',
      '',
    ].join('\n'),
    validator: [
      'void process.getuid;',
      'void process.platform;',
      'void process.pid;',
      'void process.kill;',
      'export const marker = 1;',
      '',
    ].join('\n'),
  });
  const acceptedClosure = await frozenRuntimeDependencyClosure(
    accepted.root,
    accepted.version,
    accepted.records,
  );
  assert.deepEqual([...acceptedClosure.keys()].sort(), [
    'lib/requirements.mjs',
    'scripts/artifact-graph.mjs',
  ]);

  for (const [label, source] of [
    ['computed allowed member', "void process['pid'];"],
    ['unaudited env member', 'void process.env;'],
    ['process alias', 'const runtimeProcess = process; void runtimeProcess.pid;'],
    ['binding loader', "process.binding('fs');"],
    ['dlopen loader', "process.dlopen({}, 'x');"],
    ['mainModule loader', 'void process.mainModule;'],
  ]) {
    await t.test(label, async (subtest) => {
      const { records, root, version } = await writeFrozenFixture(subtest, {
        cli: 'export const cli = 1;\n',
        validator: `${source}\nexport const marker = 1;\n`,
      });
      await assert.rejects(
        frozenRuntimeDependencyClosure(root, version, records),
        (error) => {
          assert.equal(
            error.message,
            UNSUPPORTED_MODULE_CAPABILITY_MESSAGE,
          );
          assert.doesNotMatch(error.message, LOG_INJECTION_CHARACTERS);
          return true;
        },
      );
    });
  }
});

test('a nested module cannot escape the frozen runtime root', async (t) => {
  const escaped = '../../outside.mjs';
  const { records, root, version } = await writeFrozenFixture(t, {
    cli: "import '../lib/manifest.mjs';\n",
    manifest: `export * from ${JSON.stringify(escaped)};\n`,
    validator: 'export const marker = 1;\n',
  });

  await assert.rejects(
    frozenRuntimeDependencyClosure(root, version, records),
    (error) => {
      assert.equal(error.message, UNSUPPORTED_STATIC_REQUEST_MESSAGE);
      assert.equal(error.message.includes(escaped), false);
      return true;
    },
  );
});

test('valid and unknown requests are all classified before closure recursion', async (t) => {
  const unknown = '../lib/private-user-123.mjs';
  const { records, root, version } = await writeFrozenFixture(t, {
    cli: [
      "import '../lib/manifest.mjs';",
      `import ${jsStringLiteral(unknown)};`,
      '',
    ].join('\n'),
    manifest: 'export const manifest = 1;\n',
    validator: 'export const marker = 1;\n',
  });
  delete records.manifest.sha256;

  await assert.rejects(
    frozenRuntimeDependencyClosure(root, version, records),
    (error) => {
      assert.equal(error.message, UNSUPPORTED_STATIC_REQUEST_MESSAGE);
      assert.equal(error.message.includes('private-user-123'), false);
      return true;
    },
  );
});

test('valid and alias requests are classified before closure recursion', async (t) => {
  const alias = '../scripts/artifact-graph.mjs';
  const { records, root, version } = await writeFrozenFixture(t, {
    cli: [
      "import '../lib/manifest.mjs';",
      `export * from ${jsStringLiteral(alias)};`,
      '',
    ].join('\n'),
    manifest: 'export const manifest = 1;\n',
    validator: 'export const marker = 1;\n',
  });
  delete records.manifest.sha256;

  await assert.rejects(
    frozenRuntimeDependencyClosure(root, version, records),
    (error) => {
      assert.equal(error.message, UNSUPPORTED_STATIC_REQUEST_MESSAGE);
      assert.equal(error.message.includes(alias), false);
      assert.doesNotMatch(error.message, LOG_INJECTION_CHARACTERS);
      return true;
    },
  );
});

test('regex literals containing import lookalikes never count as dynamic imports', async (t) => {
  const { records, root, version } = await writeFrozenFixture(t, {
    cli: String.raw`
{}
/import('..\/lib\/missing.mjs')/.test('block');
function f() {}
/import('..\/lib\/missing.mjs')/.test('function');
if (true) {}
/import('..\/lib\/missing.mjs')/.test('conditional block');
class Example {}
/import('..\/lib\/missing.mjs')/.test('class');
const arrowBlock = () => {};
/import('..\/lib\/missing.mjs')/.test('arrow block');
const arrow = () => /import('..\/lib\/missing.mjs')/.test('arrow');
const quotient = 8 / 2;
export { arrow, arrowBlock, f, quotient };
`,
    validator: 'export const marker = 1;\n',
  });

  const closure = await frozenRuntimeDependencyClosure(
    root,
    version,
    records,
  );
  assert.deepEqual([...closure.keys()].sort(), [
    'lib/requirements.mjs',
    'scripts/artifact-graph.mjs',
  ]);
});

test('frozen closure fails closed for every syntactic dynamic import', async (t) => {
  for (const [label, dynamicImport] of [
    ['literal', "import('../lib/manifest.mjs')"],
    ['computed', 'import(moduleSpecifier)'],
    [
      'template expression',
      "`value:${import('../lib/manifest.mjs')}`",
    ],
  ]) {
    await t.test(label, async (subtest) => {
      const { records, root, version } = await writeFrozenFixture(subtest, {
        cli: `export const load = () => ${dynamicImport};\n`,
        validator: 'export const marker = 1;\n',
      });
      await assert.rejects(
        frozenRuntimeDependencyClosure(root, version, records),
        (error) => {
          assert.equal(
            error.message,
            UNSUPPORTED_MODULE_CAPABILITY_MESSAGE,
          );
          assert.doesNotMatch(error.message, LOG_INJECTION_CHARACTERS);
          return true;
        },
      );
    });
  }
});

test('final snapshot symlinks and non-regular files fail closed', async (t) => {
  for (const kind of ['symlink', 'directory']) {
    await t.test(kind, async (subtest) => {
      const { records, root, version } = await writeFrozenFixture(subtest, {
        cli: 'export const cli = 1;\n',
        validator: 'export const marker = 1;\n',
      });
      const snapshot = path.join(root, records.validator.path);
      if (kind === 'symlink') {
        const target = `${snapshot}.target`;
        await rename(snapshot, target);
        await symlink(path.basename(target), snapshot);
      } else {
        await rm(snapshot);
        await mkdir(snapshot);
      }
      await assert.rejects(
        frozenRuntimeDependencyClosure(root, version, records),
        (error) => {
          assert.equal(error.message, INVALID_FROZEN_SNAPSHOT_MESSAGE);
          assert.equal(error.message.includes(snapshot), false);
          assert.doesNotMatch(error.message, LOG_INJECTION_CHARACTERS);
          return true;
        },
      );
    });
  }
});

test('snapshot identity, size, and mtime swaps fail closed', async (t) => {
  for (const kind of ['identity', 'size', 'mtime']) {
    await t.test(kind, async (subtest) => {
      const { records, root, version } = await writeFrozenFixture(subtest, {
        cli: 'export const cli = 1;\n',
        validator: 'export const marker = 1;\n',
      });
      const snapshot = path.join(root, records.validator.path);
      let hookCalled = false;
      await assert.rejects(
        frozenRuntimeDependencyClosure(
          root,
          version,
          records,
          {
            async afterSnapshotOpen({ runtimePath, snapshotPath }) {
              if (runtimePath !== 'lib/requirements.mjs') return;
              hookCalled = true;
              const replacement = `${snapshotPath}.replacement`;
              if (kind === 'size') {
                await writeFile(replacement, 'export const marker = 100;\n');
              } else {
                await writeFile(replacement, 'export const marker = 1;\n');
              }
              if (kind === 'mtime') {
                const changed = new Date(records.validator.mtime_ms + 2000);
                const { utimes } = await import('node:fs/promises');
                await utimes(replacement, changed, changed);
              }
              await rename(replacement, snapshotPath);
            },
          },
        ),
        (error) => {
          assert.equal(error.message, INVALID_FROZEN_SNAPSHOT_MESSAGE);
          assert.equal(error.message.includes(snapshot), false);
          return true;
        },
      );
      assert.equal(hookCalled, true);
    });
  }
});

test('every frozen snapshot requires valid and matching mtime metadata', async (t) => {
  const { records, root, version } = await writeFrozenFixture(t, {
    cli: 'export const cli = 1;\n',
    validator: 'export const marker = 1;\n',
  });
  const mutations = [
    ['both missing', (copy) => {
      delete copy.cli.mtime;
      delete copy.cli.mtime_ms;
    }],
    ['mtime missing', (copy) => { delete copy.cli.mtime; }],
    ['mtime_ms missing', (copy) => { delete copy.cli.mtime_ms; }],
    ['mtime wrong type', (copy) => { copy.cli.mtime = 1; }],
    ['mtime_ms wrong type', (copy) => { copy.cli.mtime_ms = '1'; }],
    ['fields disagree', (copy) => {
      copy.cli.mtime = new Date(copy.cli.mtime_ms + 1000).toISOString();
    }],
    ['snapshot stat disagrees', (copy) => {
      copy.cli.mtime_ms = 0;
      copy.cli.mtime = new Date(0).toISOString();
    }],
  ];

  for (const [label, mutate] of mutations) {
    await t.test(label, async () => {
      const changed = structuredClone(records);
      mutate(changed);
      await assert.rejects(
        frozenRuntimeDependencyClosure(root, version, changed),
        /snapshot mtime metadata is required and must match/i,
      );
    });
  }
});

test('frozen closure fails closed when an ESM snapshot cannot be parsed', async (t) => {
  const { records, root, version } = await writeFrozenFixture(t, {
    cli: "import '../lib/manifest.mjs';\n/* unterminated",
    manifest: 'export const value = 1;\n',
    validator: 'export const marker = 1;\n',
  });

  await assert.rejects(
    frozenRuntimeDependencyClosure(root, version, records),
    (error) => {
      assert.equal(error.message, INVALID_FROZEN_MODULE_MESSAGE);
      assert.equal(error.message.includes(root), false);
      assert.doesNotMatch(error.message, LOG_INJECTION_CHARACTERS);
      return true;
    },
  );
});

test('untrusted bundle rejection errors are generic and sanitized', async (t) => {
  const sensitive = path.join(
    os.tmpdir(),
    'private-user-123',
    'production-module.mjs',
  );
  const { records, root, version } = await writeV14BundleFixture(
    t,
    (sources) => ({
      ...sources,
      validator: [
        sources.validator,
        `throw new Error(${jsStringLiteral(sensitive)});`,
        '',
      ].join('\n'),
    }),
  );

  await assert.rejects(
    frozenRequirementsRuntime(root, version, records),
    (error) => {
      assert.equal(error.message, FROZEN_RUNTIME_EXECUTION_MESSAGE);
      assert.equal(error.message.includes(sensitive), false);
      assert.equal(error.message.includes(root), false);
      assert.equal(error.message.includes('private-user-123'), false);
      assert.doesNotMatch(error.message, LOG_INJECTION_CHARACTERS);
      return true;
    },
  );
});

test('transitive closure requires an exact snapshot path, hash, and byte length', async (t) => {
  const { records, root, version } = await writeFrozenFixture(t, {
    cli: "import '../lib/manifest.mjs';\n",
    manifest: 'export const value = 1;\n',
    validator: 'export const marker = 1;\n',
  });
  const mutations = [
    ['record', (copy) => { delete copy.manifest; }],
    ['path', (copy) => { delete copy.manifest.path; }],
    ['hash', (copy) => { delete copy.manifest.sha256; }],
    ['byte length', (copy) => { delete copy.manifest.byte_length; }],
  ];

  for (const [label, mutate] of mutations) {
    await t.test(label, async () => {
      const changed = structuredClone(records);
      mutate(changed);
      await assert.rejects(
        frozenRuntimeDependencyClosure(root, version, changed),
        /incomplete for lib\/manifest\.mjs.*path, hash, and byte length/i,
      );
    });
  }
});
