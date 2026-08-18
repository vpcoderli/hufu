import { createHash } from 'node:crypto';
import {
  readFile,
  writeFile,
} from 'node:fs/promises';
import path from 'node:path';
import {
  fileURLToPath,
  pathToFileURL,
} from 'node:url';
import { parseRequirements } from '../lib/requirements.mjs';

const packageRoot = fileURLToPath(new URL('..', import.meta.url));
const policyPath = path.join(
  packageRoot,
  'policies',
  'requirements-label-policy-v38.json',
);
const runtimePath = path.join(packageRoot, 'lib', 'requirements.mjs');
const schemaPath = path.join(
  packageRoot,
  'schemas',
  'requirements.schema.json',
);
// The reviewed policy generations this generator accepts, each pinned to the
// Machine schema version it carries. A closed table rather than one hard-coded
// pair: v38 is the current source of truth for the schema, and v37 remains in
// the tree as the recorded generation the v34 quality-hardening contract drives
// through this generator. Any other pairing fails closed.
const REVIEWED_POLICY_GENERATIONS = new Map([
  [37, '3.7'],
  [38, '3.8'],
]);
const CANONICAL_LABEL_PATTERN =
  '^[a-z][a-z0-9]{0,31}(?:_[a-z][a-z0-9]{0,31})?$';
const POLICY_ROOT_KEYS = new Set([
  'policy_version',
  'machine_schema_version',
  'policy_kind',
  'grammar_label_aliases',
  'reviewed_verb_bases',
  'verb_form_overrides',
  'reviewed_expression_aliases',
  'technology_label_aliases',
  'secret_family_label_aliases',
]);
const OVERRIDE_KEYS = new Set([
  'third_person_singular',
  'past',
  'gerund',
  'additional',
]);
const POLICY_STRUCTURE_ERRORS = Object.freeze({
  ordinaryObject:
    'Policy structure error: policy must be an ordinary object',
  exactKeys:
    'Policy structure error: policy keys must exactly match reviewed keys',
  dataProperties:
    'Policy structure error: policy fields must be enumerable data properties',
});
const OVERRIDE_MAP_STRUCTURE_ERRORS = Object.freeze({
  ordinaryObject:
    'Policy structure error: verb_form_overrides must be an ordinary object',
  exactKeys:
    'Policy structure error: verb_form_overrides keys must exactly match reviewed keys',
  dataProperties:
    'Policy structure error: verb_form_overrides fields must be enumerable data properties',
});
const SINGLE_OVERRIDE_STRUCTURE_ERRORS = Object.freeze({
  ordinaryObject:
    'Policy structure error: verb override must be an ordinary object',
  exactKeys:
    'Policy structure error: verb override keys must exactly match reviewed keys',
  dataProperties:
    'Policy structure error: verb override fields must be enumerable data properties',
});
function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function assertUniqueStrings(values, name, { min = 1 } = {}) {
  if (
    !Array.isArray(values)
    || values.length < min
    || values.some((value) => (
      typeof value !== 'string'
      || !/^[a-z0-9]+(?:_[a-z0-9]+)*$/.test(value)
    ))
    || new Set(values).size !== values.length
  ) {
    throw new Error(`${name} must contain unique lowercase aliases`);
  }
}

function closedDataValues(value, expectedKeys, errors) {
  if (
    value === null
    || typeof value !== 'object'
    || Array.isArray(value)
    || Object.getPrototypeOf(value) !== Object.prototype
  ) {
    throw new Error(errors.ordinaryObject);
  }
  const ownKeys = Reflect.ownKeys(value);
  if (
    ownKeys.length !== expectedKeys.size
    || ownKeys.some((key) => (
      typeof key !== 'string'
      || !expectedKeys.has(key)
    ))
  ) {
    throw new Error(errors.exactKeys);
  }
  const descriptors = Object.getOwnPropertyDescriptors(value);
  if ([...expectedKeys].some((key) => {
    const descriptor = descriptors[key];
    return (
      descriptor === undefined
      || !Object.hasOwn(descriptor, 'value')
      || descriptor.enumerable !== true
    );
  })) {
    throw new Error(errors.dataProperties);
  }
  return new Map(
    [...expectedKeys].map((key) => [key, descriptors[key].value]),
  );
}

export function parsePolicyBytes(bytes) {
  const source = Buffer.isBuffer(bytes)
    ? bytes.toString('utf8')
    : String(bytes);
  return parseRequirements(
    `## Machine Requirements\n\`\`\`json\n${source}\n\`\`\`\n`,
  );
}

export function validatePolicy(policy) {
  const fields = closedDataValues(
    policy,
    POLICY_ROOT_KEYS,
    POLICY_STRUCTURE_ERRORS,
  );
  const policyVersion = fields.get('policy_version');
  const machineSchemaVersion = fields.get('machine_schema_version');
  const policyKind = fields.get('policy_kind');
  const grammarLabelAliases = fields.get('grammar_label_aliases');
  const reviewedVerbBases = fields.get('reviewed_verb_bases');
  const verbFormOverrides = fields.get('verb_form_overrides');
  const reviewedExpressionAliases =
    fields.get('reviewed_expression_aliases');
  const technologyLabelAliases = fields.get('technology_label_aliases');
  const secretFamilyLabelAliases =
    fields.get('secret_family_label_aliases');
  if (
    !REVIEWED_POLICY_GENERATIONS.has(policyVersion)
    || REVIEWED_POLICY_GENERATIONS.get(policyVersion) !== machineSchemaVersion
    || policyKind !== 'closed_reviewed_requirements_label_policy'
  ) {
    throw new Error('Policy version, kind, or Machine schema version is invalid');
  }
  assertUniqueStrings(grammarLabelAliases, 'grammar_label_aliases');
  assertUniqueStrings(reviewedVerbBases, 'reviewed_verb_bases');
  assertUniqueStrings(
    reviewedExpressionAliases,
    'reviewed_expression_aliases',
  );
  assertUniqueStrings(
    technologyLabelAliases,
    'technology_label_aliases',
  );
  assertUniqueStrings(
    secretFamilyLabelAliases,
    'secret_family_label_aliases',
  );
  const reviewedBaseSet = new Set(reviewedVerbBases);
  const overrideValues = closedDataValues(
    verbFormOverrides,
    reviewedBaseSet,
    OVERRIDE_MAP_STRUCTURE_ERRORS,
  );
  for (const base of reviewedVerbBases) {
    const override = overrideValues.get(base);
    const overrideFields = closedDataValues(
      override,
      OVERRIDE_KEYS,
      SINGLE_OVERRIDE_STRUCTURE_ERRORS,
    );
    assertUniqueStrings(
      overrideFields.get('third_person_singular'),
      `third_person_singular override for ${base}`,
    );
    assertUniqueStrings(
      overrideFields.get('past'),
      `past override for ${base}`,
    );
    assertUniqueStrings(
      overrideFields.get('gerund'),
      `gerund override for ${base}`,
    );
    assertUniqueStrings(
      overrideFields.get('additional'),
      `additional override for ${base}`,
      { min: 0 },
    );
  }
  return policy;
}

export function generatedVerbForms(policy) {
  validatePolicy(policy);
  const forms = new Set();
  for (const base of policy.reviewed_verb_bases) {
    const override = policy.verb_form_overrides[base];
    const groups = [
      [base],
      override.third_person_singular,
      override.past,
      override.gerund,
      override.additional,
    ];
    for (const [index, group] of groups.entries()) {
      assertUniqueStrings(
        group,
        `verb forms for ${base}`,
        { min: index === groups.length - 1 ? 0 : 1 },
      );
      for (const form of group) forms.add(form);
    }
  }
  return [...forms].sort();
}

function compact(value) {
  return value.replaceAll('_', '');
}

function alternatives(values) {
  return [...new Set(values)]
    .sort((left, right) => (
      right.length - left.length || left.localeCompare(right)
    ))
    .map((value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|');
}

function splitResistantAlternatives(values) {
  return [...new Set(values.map(compact))]
    .sort((left, right) => (
      right.length - left.length || left.localeCompare(right)
    ))
    .map((value) => [...value].map((character) => (
      character.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    )).join('_?'))
    .join('|');
}

export function generatedPolicy(policy, digest) {
  const verbForms = generatedVerbForms(policy);
  const runtimeVerbForms = [
    ...verbForms,
    ...policy.reviewed_expression_aliases,
  ].sort();
  const allReviewed = [
    ...policy.grammar_label_aliases,
    ...runtimeVerbForms,
    ...policy.technology_label_aliases,
    ...policy.secret_family_label_aliases,
  ];
  const segment = '[a-z][a-z0-9]{0,31}';
  const segmentAlternatives = alternatives(allReviewed);
  const compactAlternatives = splitResistantAlternatives(allReviewed);
  const schemaCanonicalLabel = {
    $comment: 'generated from requirements-label-policy-v'
      + `${policy.policy_version} ${digest}`,
    allOf: [
      {
        type: 'string',
        pattern: CANONICAL_LABEL_PATTERN,
      },
      {
        not: {
          anyOf: [
            {
              pattern:
                `^(?:(?:${segmentAlternatives})(?:_${segment})?`
                + `|${segment}_(?:${segmentAlternatives}))$`,
            },
            {
              pattern: `^(?:${compactAlternatives})$`,
            },
          ],
        },
      },
    ],
  };
  return {
    digest,
    grammarForms: [...policy.grammar_label_aliases].sort(),
    runtimeVerbForms,
    schemaCanonicalLabel,
    secretForms: [...policy.secret_family_label_aliases].sort(),
    technologyForms: [...policy.technology_label_aliases].sort(),
  };
}

function setLiteral(name, values) {
  const lines = values.map((value) => `  ${JSON.stringify(value)},`);
  return `const ${name} = new Set([\n${lines.join('\n')}\n]);`;
}

function runtimeBlock(policy, generated) {
  const BEGIN_MARKER =
    `// BEGIN GENERATED REQUIREMENTS LABEL POLICY v${policy.policy_version}`;
  const END_MARKER =
    `// END GENERATED REQUIREMENTS LABEL POLICY v${policy.policy_version}`;
  return [
    BEGIN_MARKER,
    `const REQUIREMENTS_LABEL_POLICY_VERSION = ${policy.policy_version};`,
    `const REQUIREMENTS_LABEL_POLICY_SHA256 = ${JSON.stringify(
      generated.digest,
    )};`,
    setLiteral('FORBIDDEN_LABEL_GRAMMAR', generated.grammarForms),
    setLiteral('FORBIDDEN_LABEL_VERBS', generated.runtimeVerbForms),
    setLiteral('FORBIDDEN_LABEL_SECRET_FORMS', generated.secretForms),
    setLiteral('KNOWN_TECH_LABEL_FORMS', generated.technologyForms),
    END_MARKER,
  ].join('\n');
}

function replaceRuntimePolicy(source, block) {
  const generatedPattern =
    /\/\/ BEGIN GENERATED REQUIREMENTS LABEL POLICY v\d+[\s\S]*?\/\/ END GENERATED REQUIREMENTS LABEL POLICY v\d+/;
  if (generatedPattern.test(source)) {
    return source.replace(generatedPattern, block);
  }
  const legacyPattern =
    /const FORBIDDEN_LABEL_GRAMMAR = new Set\(\[[\s\S]*?const KNOWN_TECH_LABEL_FORMS = new Set\(\[[\s\S]*?\]\);/;
  if (!legacyPattern.test(source)) {
    throw new Error('Runtime label policy block was not found');
  }
  return source.replace(legacyPattern, block);
}

function updateSchema(schema, policy, generated) {
  const next = structuredClone(schema);
  next.$comment =
    `Requirements machine schema ${policy.machine_schema_version}. `
    + 'The concept catalog is authoritative; '
    + 'canonical labels use a byte-bound closed reviewed deny policy and '
    + 'approved label provenance. Unknown verbs, technologies, and secret '
    + 'formats are not algorithmically classified. Runtime resolves the graph.';
  next.properties.schema_version = {
    const: policy.machine_schema_version,
  };
  next.$defs.canonicalLabel = generated.schemaCanonicalLabel;
  next.$defs.catalogEntry.properties.source_state = {
    const: 'approved',
  };
  next.$defs.catalogEntry.properties.source_refs = {
    $comment:
      'generated provenance boundary from requirements-label-policy-v'
      + `${policy.policy_version} ${generated.digest}`,
    allOf: [
      { $ref: '#/$defs/sourceRefs' },
    ],
    contains: {
      type: 'object',
      required: ['kind', 'source_id'],
      properties: {
        kind: { const: 'approved' },
        source_id: { pattern: '^APR-[0-9]{6}$' },
      },
    },
    minContains: 1,
  };
  return next;
}

export async function build(selectedPolicyPath = policyPath) {
  const [policyBytes, runtimeSource, schemaSource] = await Promise.all([
    readFile(selectedPolicyPath),
    readFile(runtimePath, 'utf8'),
    readFile(schemaPath, 'utf8'),
  ]);
  const policy = parsePolicyBytes(policyBytes);
  const generated = generatedPolicy(policy, sha256(policyBytes));
  const expectedRuntime = replaceRuntimePolicy(
    runtimeSource,
    runtimeBlock(policy, generated),
  );
  const expectedSchemaObject = updateSchema(
    JSON.parse(schemaSource),
    policy,
    generated,
  );
  const expectedSchema = `${JSON.stringify(expectedSchemaObject, null, 2)}\n`;
  return {
    expectedRuntime,
    expectedSchema,
    runtimeSource,
    schemaSource,
  };
}

async function main(argv) {
  const mode = argv[0] ?? '--write';
  let selectedPolicyPath = policyPath;
  if (argv.length > 1) {
    if (argv.length !== 3 || argv[1] !== '--policy') {
      throw new Error(
        'Usage: generate-requirements-label-policy.mjs '
        + '--write|--check [--policy path]; --policy applies to --check only',
      );
    }
    selectedPolicyPath = path.resolve(argv[2]);
  }
  // Writing is pinned to the default reviewed generation. --check may examine
  // any reviewed policy — the historical quality-hardening contract drives
  // mutated copies of the superseded generation through it — but a selected
  // policy must never be able to publish itself over the current schema and
  // runtime, which is how a superseded generation could silently regress the
  // Machine schema version.
  if (mode === '--write' && selectedPolicyPath !== policyPath) {
    throw new Error(
      'Refusing to write generated artifacts from a selected policy: '
      + '--write always regenerates from the default reviewed policy',
    );
  }
  const built = await build(selectedPolicyPath);
  if (mode === '--check') {
    const errors = [];
    if (built.runtimeSource !== built.expectedRuntime) {
      errors.push('lib/requirements.mjs generated policy block is stale');
    }
    if (built.schemaSource !== built.expectedSchema) {
      errors.push('schemas/requirements.schema.json generated policy is stale');
    }
    if (errors.length > 0) {
      process.stderr.write(`${errors.join('\n')}\n`);
      process.exitCode = 1;
    }
  } else if (mode === '--write') {
    await Promise.all([
      writeFile(runtimePath, built.expectedRuntime),
      writeFile(schemaPath, built.expectedSchema),
    ]);
  } else {
    throw new Error(
      'Usage: generate-requirements-label-policy.mjs '
      + '--write|--check [--policy path]',
    );
  }
}

if (
  process.argv[1] !== undefined
  && import.meta.url === pathToFileURL(process.argv[1]).href
) {
  await main(process.argv.slice(2));
}
