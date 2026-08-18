import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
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
  parseRequirements,
  validateRequirements,
} from '../../lib/requirements.mjs';
import {
  generatedPolicy,
  parsePolicyBytes,
  validatePolicy,
} from '../../scripts/generate-requirements-label-policy.mjs';
import {
  requirementsDocument,
} from '../helpers/requirements-v37.mjs';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const generator = path.join(
  packageRoot,
  'scripts',
  'generate-requirements-label-policy.mjs',
);
const policyPath = path.join(
  packageRoot,
  'policies',
  'requirements-label-policy-v37.json',
);

function machineSource(raw) {
  return `## Machine Requirements\n\`\`\`json\n${raw}\n\`\`\`\n`;
}

function throwsDiagnostic(raw, expected) {
  assert.throws(
    () => parseRequirements(machineSource(raw)),
    { message: expected },
  );
}

async function policy() {
  return parsePolicyBytes(await readFile(policyPath));
}

async function withPolicyMutation(mutate, assertion, mode = '--check') {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'requirements-v37-'));
  try {
    const value = await policy();
    mutate(value);
    const selected = path.join(directory, 'policy.json');
    await writeFile(selected, `${JSON.stringify(value, null, 2)}\n`);
    const result = spawnSync(
      process.execPath,
      [generator, mode, '--policy', selected],
      {
        cwd: packageRoot,
        encoding: 'utf8',
        timeout: 20_000,
      },
    );
    assertion(result);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

test('sparse attacker-sized arrays fail in a 32 MiB child without fatal OOM', () => {
  const script = `
    import { validateRequirements } from ${JSON.stringify(
      new URL('../../lib/requirements.mjs', import.meta.url).href,
    )};
    import { requirementsDocument } from ${JSON.stringify(
      new URL('../helpers/requirements-v37.mjs', import.meta.url).href,
    )};
    const document = requirementsDocument();
    document.goals = new Array(100000000);
    process.stdout.write(JSON.stringify(validateRequirements(document)));
  `;
  const result = spawnSync(
    process.execPath,
    ['--max-old-space-size=32', '--input-type=module', '--eval', script],
    { encoding: 'utf8', timeout: 20_000 },
  );
  assert.equal(result.signal, null, result.stderr);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /ordinary dense array/);
  assert.doesNotMatch(result.stderr, /heap|out of memory|fatal/i);
});

test('Machine JSON rejects bytes over 1,048,576', () => {
  throwsDiagnostic(
    JSON.stringify({ value: 'x'.repeat(1_048_577) }),
    'Machine Requirements JSON exceeds the maximum byte length',
  );
});

test('Machine JSON rejects nesting deeper than 64 containers', () => {
  throwsDiagnostic(
    `${'['.repeat(65)}0${']'.repeat(65)}`,
    'Machine Requirements JSON exceeds the maximum nesting depth',
  );
});

test('Machine JSON rejects more than 50,000 parsed nodes', () => {
  const entries = Array.from(
    { length: 10_000 },
    (_, index) => `"k${index}":[0,0,0,0]`,
  );
  throwsDiagnostic(
    `{${entries.join(',')}}`,
    'Machine Requirements JSON exceeds the maximum node count',
  );
});

test('Machine JSON rejects arrays longer than 10,000', () => {
  throwsDiagnostic(
    `[${'0,'.repeat(10_000)}0]`,
    'Machine Requirements JSON exceeds the maximum container entry count',
  );
});

test('Machine JSON rejects objects larger than 10,000 entries', () => {
  const entries = Array.from(
    { length: 10_001 },
    (_, index) => `"k${index}":0`,
  );
  throwsDiagnostic(
    `{${entries.join(',')}}`,
    'Machine Requirements JSON exceeds the maximum container entry count',
  );
});

test('bounded JSON and ordinary dense arrays remain valid controls', () => {
  assert.deepEqual(parseRequirements(machineSource('[[0]]')), [[0]]);
  assert.deepEqual(validateRequirements(requirementsDocument()), []);
});

test('resolves accepts the current Requirement and an existing assumption', () => {
  const current = requirementsDocument({ includeUncertainty: true });
  assert.deepEqual(validateRequirements(current), []);
  const assumption = requirementsDocument({ includeUncertainty: true });
  assumption.blocking_questions['BQ-ORD-001'].resolves = ['ASM-ORD-001'];
  assert.deepEqual(validateRequirements(assumption), []);
});

test('resolves rejects a syntactically valid dangling target', () => {
  const document = requirementsDocument({ includeUncertainty: true });
  document.blocking_questions['BQ-ORD-001'].resolves = ['REQ-ORD-999'];
  assert.match(
    validateRequirements(document).join('\n'),
    /resolves.*registered Requirement or assumption/i,
  );
});

test('resolves rejects duplicate targets', () => {
  const document = requirementsDocument({ includeUncertainty: true });
  document.blocking_questions['BQ-ORD-001'].resolves = [
    'REQ-ORD-001',
    'REQ-ORD-001',
  ];
  assert.match(validateRequirements(document).join('\n'), /resolves.*duplicate/i);
});

test('policy parser rejects decoded duplicate keys', async () => {
  const raw = await readFile(policyPath, 'utf8');
  assert.throws(
    () => parsePolicyBytes(
      raw.replace(
        '"policy_version": 37,',
        '"policy_version": 37, "policy_\\u0076ersion": 37,',
      ),
    ),
    /duplicate object key/i,
  );
});

test('--check inherits strict duplicate-key parsing for a selected policy', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'requirements-v37-'));
  try {
    const selected = path.join(directory, 'duplicate.json');
    const raw = await readFile(policyPath, 'utf8');
    await writeFile(
      selected,
      raw.replace(
        '"policy_version": 37,',
        '"policy_version": 37, "policy_\\u0076ersion": 37,',
      ),
    );
    const result = spawnSync(
      process.execPath,
      [generator, '--check', '--policy', selected],
      { cwd: packageRoot, encoding: 'utf8', timeout: 20_000 },
    );
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /duplicate object key/i);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('policy rejects unknown root keys', async () => {
  await withPolicyMutation(
    (value) => { value.typo_root = []; },
    (result) => {
      assert.notEqual(result.status, 0);
      assert.match(
        result.stderr,
        /Policy structure error: policy keys must exactly match reviewed keys/,
      );
    },
  );
});

test('policy rejects empty core reviewed arrays', async () => {
  await withPolicyMutation(
    (value) => { value.reviewed_verb_bases = []; },
    (result) => {
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, /reviewed_verb_bases/i);
    },
  );
});

test('policy rejects typoed inner override keys', async () => {
  await withPolicyMutation(
    (value) => {
      value.verb_form_overrides.be.third_person_singluar =
        value.verb_form_overrides.be.third_person_singular;
      delete value.verb_form_overrides.be.third_person_singular;
    },
    (result) => {
      assert.notEqual(result.status, 0);
      assert.match(
        result.stderr,
        /Policy structure error: verb override keys must exactly match reviewed keys/,
      );
    },
  );
});

test('policy rejects unknown outer override bases', async () => {
  await withPolicyMutation(
    (value) => {
      value.verb_form_overrides.unreviewed = {
        third_person_singular: ['unrevieweds'],
        past: ['unreviewed'],
        gerund: ['unreviewing'],
        additional: [],
      };
    },
    (result) => {
      assert.notEqual(result.status, 0);
      assert.match(
        result.stderr,
        /Policy structure error: verb_form_overrides keys must exactly match reviewed keys/,
      );
    },
  );
});

test('audited consonant doubling rejects admit without an override', async () => {
  await withPolicyMutation(
    (value) => { value.reviewed_verb_bases.push('admit'); },
    (result) => {
      assert.notEqual(result.status, 0);
      assert.match(
        result.stderr,
        /Policy structure error: verb_form_overrides keys must exactly match reviewed keys/,
      );
    },
  );
});

test('valid future verb, technology, and secret additions generate safely', async () => {
  const value = await policy();
  value.reviewed_verb_bases.push('admit');
  value.verb_form_overrides.admit = {
    third_person_singular: ['admits'],
    past: ['admitted'],
    gerund: ['admitting'],
    additional: [],
  };
  value.technology_label_aliases.push('futuredb');
  value.secret_family_label_aliases.push('futuretoken');
  validatePolicy(value);
  const generated = generatedPolicy(value, 'sha256:test');
  assert.ok(generated.runtimeVerbForms.includes('admitted'));
  assert.ok(generated.technologyForms.includes('futuredb'));
  assert.ok(generated.secretForms.includes('futuretoken'));
  assert.ok(!generated.runtimeVerbForms.includes('admited'));
  assert.ok(!generated.runtimeVerbForms.includes('admiting'));
});
