import { parseFrontmatter } from './frontmatter.mjs';
import { sanitizeStream } from './project-profile.mjs';

const SOURCE_STATES = new Set(['observed', 'approved', 'assumed', 'unknown']);
const CONCEPT_KINDS = new Set([
  'actor',
  'domain_entity',
  'state',
  'event',
  'metric',
  'value',
  'rule',
  'request',
  'outcome',
  'quality_attribute',
  'unknown',
  'redaction',
]);
const QUALITY_ATTRIBUTES = new Set([
  'performance',
  'latency',
  'throughput',
  'response_time',
  'resilience',
  'robustness',
  'reliability',
  'availability',
  'scalability',
  'efficiency',
  'safety',
  'security',
  'usability',
  'fault_tolerance',
]);
const RESERVED_GRAMMAR_SYMBOLS = new Set([
  'and',
  'or',
  'if',
  'then',
  'when',
  'while',
  'before',
  'after',
  'but',
  'because',
  'unless',
  'until',
  'during',
  'where',
  'which',
  'who',
]);
const KNOWN_TECHNOLOGY_SYMBOLS = new Set([
  'kafka',
  'rabbitmq',
  'sqs',
  'queue',
  'dynamodb',
  'postgres',
  'postgresql',
  'mysql',
  'mongodb',
  'redis',
  'database',
  'file',
  'api',
  'endpoint',
  'rest',
  'graphql',
  'algorithm',
  'two_phase_commit',
  'quicksort',
  'component',
  'service',
  'class',
  'module',
  'function',
  'runtime',
  'data_platform',
  'infrastructure',
  'platform',
  'framework',
  'library',
  'engine',
  'broker',
  'store',
  'cluster',
  'container',
  'message_broker',
  'docker',
  'redpanda',
  'snowflake',
  'deno',
  'terraform',
  'kubernetes',
  'aws',
  'azure',
  'gcp',
]);
const RESERVED_QUALITY_SYMBOLS = new Set([
  ...QUALITY_ATTRIBUTES,
  'fast',
  'performant',
  'resilient',
  'robust',
  'reliable',
  'available',
  'scalable',
  'efficient',
  'safe',
  'secure',
  'usable',
  'intuitive',
  'responsive',
  'user_friendly',
  'easy_to_use',
  'low_latency',
  'near_instant',
  'high_throughput',
  'fault_tolerant',
]);
const FORBIDDEN_ORDINARY_SYMBOLS = new Set([
  ...RESERVED_GRAMMAR_SYMBOLS,
  ...KNOWN_TECHNOLOGY_SYMBOLS,
  ...RESERVED_QUALITY_SYMBOLS,
]);
const REDACTION_SYMBOLS = new Set([
  'redacted_bearer_token',
  'redacted_openai_api_key',
  'redacted_github_token',
  'redacted_private_key',
  'redacted_connection_credential',
  'redacted_generic_secret',
]);
const ROOT_KEYS = new Set([
  'artifact_type',
  'assumptions',
  'blocking_questions',
  'global_constraints',
  'goals',
  'non_goals',
  'requirements',
  'schema_version',
  'terminology',
]);
const FRAME_KEYS = new Set([
  'object',
  'predicate',
  'qualifiers',
  'semantic_classification',
  'source_refs',
  'source_state',
  'subject',
]);
const CONCEPT_KEYS = new Set(['concept_kind', 'symbol']);
const PREDICATE_KEYS = new Set(['lemma', 'polarity']);
const TERM_KEYS = new Set(['definition', 'term']);
const ASSUMPTION_KEYS = new Set([
  'assumption_id',
  'blocking',
  'impact',
  'statement',
]);
const QUESTION_KEYS = new Set([
  'impact',
  'question',
  'question_id',
  'resolves',
]);
const REQUIREMENT_KEYS = new Set([
  'acceptance',
  'actor',
  'blocking',
  'constraints',
  'failure_behavior',
  'outcomes',
  'preconditions',
  'requirement_id',
  'statement',
  'trigger',
]);
const ACCEPTANCE_KEYS = new Set(['given', 'then', 'when']);
const BEHAVIORAL_CONSTRAINT_KEYS = new Set(['kind', 'statement']);
const QUALITY_CONSTRAINT_KEYS = new Set([
  'attribute',
  'kind',
  'load_unit',
  'load_value',
  'measurement_end',
  'measurement_start',
  'operator',
  'percentile',
  'population',
  'threshold',
  'unit',
]);
const REQUIREMENTS_FRONTMATTER_KEYS = new Set([
  'artifact_id',
  'artifact_type',
  'depends_on',
  'implemented_by',
  'project_id',
  'satisfies',
  'schema_version',
  'status',
  'supersedes',
  'verified_by',
]);
const EMPTY_REQUIREMENTS_RELATIONS = [
  'satisfies',
  'verified_by',
  'implemented_by',
  'supersedes',
];
const REQUIREMENT_ID = /^REQ-[A-Z0-9]+-[0-9]{3}$/;
const ASSUMPTION_ID = /^ASM-[A-Z0-9]+-[0-9]{3}$/;
const QUESTION_ID = /^BQ-[A-Z0-9]+-[0-9]{3}$/;
const CONDITION_ID = /^(?:REQ|ASM)-[A-Z0-9]+-[0-9]{3}$/;
const TEMPORAL_ID = /^REQ-[A-Z0-9]+-[0-9]{3}$/;
const LEXEME = /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/;

const PRODUCT_RULES = Object.freeze({
  product_behavior: {
    subjectKinds: new Set(['actor', 'domain_entity', 'request', 'event']),
    objectKinds: new Set([
      'domain_entity',
      'state',
      'event',
      'request',
      'outcome',
      'value',
      'unknown',
      'redaction',
    ]),
    lemmas: new Set([
      'allows',
      'accepts',
      'rejects',
      'reports',
      'exposes',
      'produces',
      'preserves',
      'changes',
    ]),
    polarities: new Set(['positive']),
  },
  product_state: {
    subjectKinds: new Set(['domain_entity', 'state', 'request', 'outcome']),
    objectKinds: new Set(['state', 'value', 'outcome', 'unknown']),
    lemmas: new Set(['is', 'has', 'remains']),
    polarities: new Set(['positive']),
  },
  product_rule: {
    subjectKinds: new Set(['actor', 'domain_entity', 'rule', 'request']),
    objectKinds: new Set([
      'actor',
      'domain_entity',
      'state',
      'event',
      'value',
      'rule',
      'request',
      'outcome',
      'unknown',
      'redaction',
    ]),
    lemmas: new Set(['requires', 'permits', 'prohibits']),
  },
});

const FRAME_RULES = Object.freeze({
  non_goal: {
    subjectKinds: new Set(['rule', 'unknown']),
    objectKinds: new Set(['rule', 'unknown']),
    lemmas: new Set(['selects', 'chooses', 'implements']),
    polarities: new Set(['negative']),
    sourceStates: new Set(['approved', 'observed']),
  },
  quality_claim: {
    subjectKinds: new Set(['domain_entity', 'request', 'outcome']),
    objectKinds: new Set(['quality_attribute']),
    lemmas: new Set(['constrains']),
    polarities: new Set(['positive']),
  },
  definition: {
    subjectKinds: new Set([
      'domain_entity',
      'state',
      'event',
      'metric',
      'value',
      'rule',
      'request',
      'outcome',
      'unknown',
    ]),
    objectKinds: new Set([
      'domain_entity',
      'state',
      'event',
      'metric',
      'value',
      'rule',
      'request',
      'outcome',
      'unknown',
    ]),
    lemmas: new Set(['defines']),
    polarities: new Set(['positive']),
    sourceStates: new Set(['approved', 'observed']),
  },
  assumption: {
    subjectKinds: new Set([
      'domain_entity',
      'state',
      'event',
      'metric',
      'value',
      'rule',
      'request',
      'outcome',
      'unknown',
    ]),
    objectKinds: new Set([
      'domain_entity',
      'state',
      'event',
      'metric',
      'value',
      'rule',
      'request',
      'outcome',
      'unknown',
    ]),
    lemmas: new Set(['assumes']),
    polarities: new Set(['positive']),
    sourceStates: new Set(['assumed', 'unknown']),
  },
  assumption_impact: {
    subjectKinds: new Set([
      'domain_entity',
      'state',
      'event',
      'metric',
      'value',
      'rule',
      'request',
      'outcome',
      'unknown',
    ]),
    objectKinds: new Set(['state', 'metric', 'rule', 'request', 'outcome', 'unknown']),
    lemmas: new Set(['blocks', 'changes']),
    polarities: new Set(['positive']),
    sourceStates: new Set(['assumed', 'unknown']),
  },
  question: {
    subjectKinds: new Set(['unknown']),
    objectKinds: new Set(['unknown']),
    lemmas: new Set(['requires_resolution']),
    polarities: new Set(['positive']),
    sourceStates: new Set(['unknown']),
  },
  question_impact: {
    subjectKinds: new Set(['unknown']),
    objectKinds: new Set(['state', 'metric', 'rule', 'request', 'outcome', 'unknown']),
    lemmas: new Set(['blocks', 'changes']),
    polarities: new Set(['positive']),
    sourceStates: new Set(['unknown']),
  },
  actor: {
    subjectKinds: new Set(['actor']),
    objectKinds: new Set(['actor']),
    lemmas: new Set(['acts_as']),
    polarities: new Set(['positive']),
  },
  precondition: {
    subjectKinds: new Set([
      'actor',
      'domain_entity',
      'state',
      'request',
      'outcome',
      'rule',
    ]),
    objectKinds: new Set(['state', 'event', 'rule', 'value', 'unknown']),
    lemmas: new Set(['exists', 'requires', 'is']),
  },
  trigger: {
    subjectKinds: new Set(['actor', 'event', 'request']),
    objectKinds: new Set(['request', 'event']),
    lemmas: new Set(['initiates']),
    polarities: new Set(['positive']),
  },
  outcome: {
    subjectKinds: new Set(['domain_entity', 'event', 'request']),
    objectKinds: new Set([
      'domain_entity',
      'state',
      'event',
      'request',
      'outcome',
      'value',
      'unknown',
      'redaction',
    ]),
    lemmas: new Set(['produces', 'reports', 'preserves']),
  },
  failure_behavior: {
    subjectKinds: new Set(['event', 'request', 'outcome', 'unknown']),
    objectKinds: new Set([
      'state',
      'request',
      'outcome',
      'value',
      'unknown',
      'redaction',
    ]),
    lemmas: new Set(['reports', 'preserves', 'rejects']),
  },
  measurement_unit: {
    subjectKinds: new Set(['metric']),
    objectKinds: new Set(['value']),
    lemmas: new Set(['measured_in']),
    polarities: new Set(['positive']),
  },
  measurement_population: {
    subjectKinds: new Set(['metric']),
    objectKinds: new Set(['actor', 'domain_entity', 'request', 'outcome']),
    lemmas: new Set(['applies_to']),
    polarities: new Set(['positive']),
  },
});

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function ownDataProperty(object, key, expected) {
  try {
    const descriptor = Object.getOwnPropertyDescriptor(object, key);
    if (
      descriptor === undefined
      || !Object.hasOwn(descriptor, 'value')
      || descriptor.enumerable !== expected.enumerable
      || descriptor.writable !== expected.writable
      || descriptor.configurable !== expected.configurable
    ) {
      return { valid: false, value: undefined };
    }
    return { valid: true, value: descriptor.value };
  } catch {
    return { valid: false, value: undefined };
  }
}

function ordinaryArraySnapshot(value) {
  try {
    if (
      !Array.isArray(value)
      || Object.getPrototypeOf(value) !== Array.prototype
    ) {
      return { valid: false, values: [] };
    }
  } catch {
    return { valid: false, values: [] };
  }
  const length = ownDataProperty(value, 'length', {
    configurable: false,
    enumerable: false,
    writable: true,
  });
  if (
    !length.valid
    || !Number.isSafeInteger(length.value)
    || length.value < 0
  ) {
    return { valid: false, values: [] };
  }
  let keys;
  try {
    keys = Reflect.ownKeys(value);
  } catch {
    return { valid: false, values: [] };
  }
  const expectedKeys = Array.from(
    { length: length.value },
    (_, index) => String(index),
  );
  expectedKeys.push('length');
  if (
    keys.length !== expectedKeys.length
    || keys.some((key, index) => key !== expectedKeys[index])
  ) {
    return { valid: false, values: [] };
  }
  const values = [];
  for (let index = 0; index < length.value; index += 1) {
    const entry = ownDataProperty(value, String(index), {
      configurable: true,
      enumerable: true,
      writable: true,
    });
    if (!entry.valid) return { valid: false, values: [] };
    values.push(entry.value);
  }
  return { valid: true, values };
}

function closeObject(value, keys, currentPath, errors) {
  try {
    if (
      !isObject(value)
      || Object.getPrototypeOf(value) !== Object.prototype
    ) {
      errors.push(`${currentPath} must be an ordinary object`);
      return false;
    }
    const ownKeys = Reflect.ownKeys(value);
    if (
      ownKeys.length !== keys.size
      || ownKeys.some((key) => typeof key !== 'string' || !keys.has(key))
    ) {
      errors.push(`${currentPath} must have exactly the required own string keys`);
      return false;
    }
    for (const key of keys) {
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (
        descriptor === undefined
        || !Object.hasOwn(descriptor, 'value')
        || descriptor.enumerable !== true
        || descriptor.writable !== true
        || descriptor.configurable !== true
      ) {
        if (currentPath === '$') {
          throw new Error('unsafe root descriptor');
        }
        errors.push(`${currentPath}.${key} must be an ordinary own data property`);
        return false;
      }
    }
  } catch (error) {
    if (currentPath === '$') throw error;
    errors.push(`${currentPath} must be an object`);
    return false;
  }
  return true;
}

function safeString(value, currentPath, errors, pattern) {
  if (
    typeof value !== 'string'
    || value.trim() === ''
    || (pattern !== undefined && !pattern.test(value))
  ) {
    errors.push(`${currentPath} is invalid`);
    return false;
  }
  if (sanitizeStream(value).value !== value) {
    errors.push(`${currentPath} contains an unsanitized secret`);
    return false;
  }
  return true;
}

function stringArray(value, currentPath, errors, { min = 0 } = {}) {
  const snapshot = ordinaryArraySnapshot(value);
  if (!snapshot.valid) {
    errors.push(`${currentPath} must be an ordinary dense string array`);
    return [];
  }
  if (snapshot.values.length < min) {
    errors.push(`${currentPath} must not be empty`);
  }
  snapshot.values.forEach(
    (item, index) => safeString(item, `${currentPath}[${index}]`, errors),
  );
  return snapshot.values;
}

function arrayOf(value, currentPath, errors, validate, { min = 0 } = {}) {
  const snapshot = ordinaryArraySnapshot(value);
  if (!snapshot.valid) {
    errors.push(`${currentPath} must be an ordinary dense array`);
    return [];
  }
  if (snapshot.values.length < min) {
    errors.push(`${currentPath} must not be empty`);
  }
  snapshot.values.forEach(
    (item, index) => validate(item, `${currentPath}[${index}]`, errors),
  );
  return snapshot.values;
}

function validateConcept(value, currentPath, errors) {
  if (!closeObject(value, CONCEPT_KEYS, currentPath, errors)) return;
  if (!CONCEPT_KINDS.has(value.concept_kind)) {
    errors.push(`${currentPath}.concept_kind is invalid for Requirements`);
  }
  if (
    !safeString(value.symbol, `${currentPath}.symbol`, errors, LEXEME)
    || value.symbol.length > 80
  ) {
    errors.push(`${currentPath}.symbol must be one bounded lower_snake identifier`);
    return;
  }
  if (value.concept_kind === 'redaction') {
    if (!REDACTION_SYMBOLS.has(value.symbol)) {
      errors.push(`${currentPath}.symbol is not a canonical redaction`);
    }
    return;
  }
  if (value.concept_kind === 'quality_attribute') {
    if (!QUALITY_ATTRIBUTES.has(value.symbol)) {
      errors.push(`${currentPath}.symbol is not a canonical quality attribute`);
    }
    return;
  }
  if (FORBIDDEN_ORDINARY_SYMBOLS.has(value.symbol)) {
    errors.push(`${currentPath}.symbol is reserved for grammar, architecture, or quality`);
  }
}

function validatePredicate(value, currentPath, errors, rule) {
  if (!closeObject(value, PREDICATE_KEYS, currentPath, errors)) return;
  safeString(value.lemma, `${currentPath}.lemma`, errors, LEXEME);
  if (!['positive', 'negative'].includes(value.polarity)) {
    errors.push(`${currentPath}.polarity is invalid`);
  }
  if (!rule.lemmas.has(value.lemma)) {
    errors.push(`${currentPath}.lemma is invalid for this field`);
  }
  if (
    rule.polarities !== undefined
    && !rule.polarities.has(value.polarity)
  ) {
    errors.push(`${currentPath}.polarity is invalid for this field`);
  }
}

function validateQualifier(value, currentPath, errors) {
  if (!isObject(value)) {
    errors.push(`${currentPath} must be an object`);
    return;
  }
  if (value.qualifier_kind === 'scope') {
    const keys = new Set(['concept', 'qualifier_kind']);
    if (closeObject(value, keys, currentPath, errors)) {
      validateConcept(value.concept, `${currentPath}.concept`, errors);
      if (
        ['quality_attribute', 'redaction'].includes(
          value.concept?.concept_kind,
        )
      ) {
        errors.push(`${currentPath}.concept is invalid for a scope qualifier`);
      }
    }
    return;
  }
  if (value.qualifier_kind === 'cardinality') {
    const keys = new Set(['operator', 'qualifier_kind', 'value']);
    if (!closeObject(value, keys, currentPath, errors)) return;
    if (!['exactly', 'at_least', 'at_most'].includes(value.operator)) {
      errors.push(`${currentPath}.operator is invalid`);
    }
    if (!Number.isSafeInteger(value.value) || value.value < 0) {
      errors.push(`${currentPath}.value must be a nonnegative integer`);
    }
    return;
  }
  if (value.qualifier_kind === 'comparison') {
    const keys = new Set([
      'operator',
      'qualifier_kind',
      'unit',
      'value',
    ]);
    if (!closeObject(value, keys, currentPath, errors)) return;
    if (!['lt', 'lte', 'eq', 'gte', 'gt'].includes(value.operator)) {
      errors.push(`${currentPath}.operator is invalid`);
    }
    if (typeof value.value !== 'number' || !Number.isFinite(value.value)) {
      errors.push(`${currentPath}.value must be finite`);
    }
    validateConcept(value.unit, `${currentPath}.unit`, errors);
    if (
      ['quality_attribute', 'redaction'].includes(value.unit?.concept_kind)
    ) {
      errors.push(`${currentPath}.unit is invalid for a comparison qualifier`);
    }
    return;
  }
  if (value.qualifier_kind === 'condition_ref') {
    const keys = new Set(['qualifier_kind', 'reference']);
    if (closeObject(value, keys, currentPath, errors)) {
      safeString(
        value.reference,
        `${currentPath}.reference`,
        errors,
        CONDITION_ID,
      );
    }
    return;
  }
  if (value.qualifier_kind === 'temporal_ref') {
    const keys = new Set(['qualifier_kind', 'reference', 'relation']);
    if (!closeObject(value, keys, currentPath, errors)) return;
    if (!['before', 'after', 'during', 'until'].includes(value.relation)) {
      errors.push(`${currentPath}.relation is invalid`);
    }
    safeString(
      value.reference,
      `${currentPath}.reference`,
      errors,
      TEMPORAL_ID,
    );
    return;
  }
  errors.push(`${currentPath}.qualifier_kind is invalid`);
}

function validateFrame(value, classification, rule, currentPath, errors) {
  if (!closeObject(value, FRAME_KEYS, currentPath, errors)) return;
  if (value.semantic_classification !== classification) {
    errors.push(
      `${currentPath}.semantic_classification must be ${classification}`,
    );
  }
  validateConcept(value.subject, `${currentPath}.subject`, errors);
  validatePredicate(value.predicate, `${currentPath}.predicate`, errors, rule);
  validateConcept(value.object, `${currentPath}.object`, errors);
  const qualifiers = arrayOf(
    value.qualifiers,
    `${currentPath}.qualifiers`,
    errors,
    validateQualifier,
  );
  if (!SOURCE_STATES.has(value.source_state)) {
    errors.push(`${currentPath}.source_state is invalid`);
  }
  if (
    rule.sourceStates !== undefined
    && !rule.sourceStates.has(value.source_state)
  ) {
    errors.push(`${currentPath}.source_state is invalid for this field`);
  }
  stringArray(value.source_refs, `${currentPath}.source_refs`, errors, {
    min: 1,
  });
  if (
    rule.subjectKinds !== undefined
    && !rule.subjectKinds.has(value.subject?.concept_kind)
  ) {
    errors.push(`${currentPath}.subject.concept_kind is invalid for this field`);
  }
  if (
    rule.objectKinds !== undefined
    && !rule.objectKinds.has(value.object?.concept_kind)
  ) {
    errors.push(`${currentPath}.object.concept_kind is invalid for this field`);
  }
  return qualifiers;
}

function validateProductFrame(value, currentPath, errors) {
  const rule = PRODUCT_RULES[value?.semantic_classification];
  if (rule === undefined) {
    errors.push(`${currentPath}.semantic_classification is invalid for product frame`);
    return;
  }
  validateFrame(
    value,
    value.semantic_classification,
    rule,
    currentPath,
    errors,
  );
}

function validateNamedFrame(
  value,
  classification,
  currentPath,
  errors,
  overrides,
) {
  validateFrame(
    value,
    classification,
    overrides ?? FRAME_RULES[classification],
    currentPath,
    errors,
  );
}

function validateTerm(value, currentPath, errors) {
  if (!closeObject(value, TERM_KEYS, currentPath, errors)) return;
  safeString(value.term, `${currentPath}.term`, errors, LEXEME);
  validateNamedFrame(
    value.definition,
    'definition',
    `${currentPath}.definition`,
    errors,
  );
}

function validateAssumption(value, currentPath, errors) {
  if (!closeObject(value, ASSUMPTION_KEYS, currentPath, errors)) return;
  safeString(value.assumption_id, `${currentPath}.assumption_id`, errors, ASSUMPTION_ID);
  validateNamedFrame(
    value.statement,
    'assumption',
    `${currentPath}.statement`,
    errors,
  );
  validateNamedFrame(
    value.impact,
    'assumption_impact',
    `${currentPath}.impact`,
    errors,
  );
  if (typeof value.blocking !== 'boolean') {
    errors.push(`${currentPath}.blocking must be a boolean`);
  }
}

function validateQuestion(value, currentPath, errors) {
  if (!closeObject(value, QUESTION_KEYS, currentPath, errors)) return;
  safeString(value.question_id, `${currentPath}.question_id`, errors, QUESTION_ID);
  validateNamedFrame(
    value.question,
    'question',
    `${currentPath}.question`,
    errors,
  );
  validateNamedFrame(
    value.impact,
    'question_impact',
    `${currentPath}.impact`,
    errors,
  );
  stringArray(value.resolves, `${currentPath}.resolves`, errors, { min: 1 })
    .forEach((id) => {
      if (!/^(?:REQ|ASM)-[A-Z0-9]+-[0-9]{3}$/.test(id)) {
        errors.push(`${currentPath}.resolves contains an invalid ID`);
      }
    });
}

function validateAcceptance(value, currentPath, errors) {
  if (!closeObject(value, ACCEPTANCE_KEYS, currentPath, errors)) return;
  validateNamedFrame(
    value.given,
    'precondition',
    `${currentPath}.given`,
    errors,
  );
  validateNamedFrame(
    value.when,
    'trigger',
    `${currentPath}.when`,
    errors,
  );
  validateNamedFrame(
    value.then,
    'outcome',
    `${currentPath}.then`,
    errors,
  );
}

function measurementBoundaryRule(lemma) {
  return {
    subjectKinds: new Set(['metric']),
    objectKinds: new Set(['event']),
    lemmas: new Set([lemma]),
    polarities: new Set(['positive']),
  };
}

function validateConstraint(value, currentPath, errors) {
  if (!isObject(value)) {
    errors.push(`${currentPath} must be an object`);
    return;
  }
  if (value.kind === 'behavioral') {
    if (!closeObject(value, BEHAVIORAL_CONSTRAINT_KEYS, currentPath, errors)) {
      return;
    }
    validateNamedFrame(
      value.statement,
      'product_rule',
      `${currentPath}.statement`,
      errors,
      PRODUCT_RULES.product_rule,
    );
    return;
  }
  if (value.kind !== 'quality') {
    errors.push(`${currentPath}.kind must be behavioral or quality`);
    return;
  }
  if (!closeObject(value, QUALITY_CONSTRAINT_KEYS, currentPath, errors)) return;
  if (!QUALITY_ATTRIBUTES.has(value.attribute)) {
    errors.push(`${currentPath}.attribute is invalid`);
  }
  if (!['<', '<=', '=', '>=', '>'].includes(value.operator)) {
    errors.push(`${currentPath}.operator is invalid`);
  }
  for (const field of ['threshold', 'load_value', 'percentile']) {
    if (typeof value[field] !== 'number' || !Number.isFinite(value[field])) {
      errors.push(`${currentPath}.${field} must be finite`);
    }
  }
  if (!(value.load_value > 0)) {
    errors.push(`${currentPath}.load_value must be positive`);
  }
  if (!(value.percentile > 0 && value.percentile <= 100)) {
    errors.push(`${currentPath}.percentile must be greater than 0 and at most 100`);
  }
  validateNamedFrame(
    value.unit,
    'measurement_unit',
    `${currentPath}.unit`,
    errors,
  );
  validateNamedFrame(
    value.load_unit,
    'measurement_unit',
    `${currentPath}.load_unit`,
    errors,
  );
  validateNamedFrame(
    value.measurement_start,
    'measurement_boundary',
    `${currentPath}.measurement_start`,
    errors,
    measurementBoundaryRule('starts_at'),
  );
  validateNamedFrame(
    value.measurement_end,
    'measurement_boundary',
    `${currentPath}.measurement_end`,
    errors,
    measurementBoundaryRule('ends_at'),
  );
  validateNamedFrame(
    value.population,
    'measurement_population',
    `${currentPath}.population`,
    errors,
  );
}

function validateRequirement(value, currentPath, errors) {
  if (!closeObject(value, REQUIREMENT_KEYS, currentPath, errors)) return;
  safeString(value.requirement_id, `${currentPath}.requirement_id`, errors, REQUIREMENT_ID);
  validateProductFrame(value.statement, `${currentPath}.statement`, errors);
  validateNamedFrame(value.actor, 'actor', `${currentPath}.actor`, errors);
  arrayOf(
    value.preconditions,
    `${currentPath}.preconditions`,
    errors,
    (item, itemPath, itemErrors) => validateNamedFrame(
      item,
      'precondition',
      itemPath,
      itemErrors,
    ),
    { min: 1 },
  );
  validateNamedFrame(value.trigger, 'trigger', `${currentPath}.trigger`, errors);
  arrayOf(
    value.outcomes,
    `${currentPath}.outcomes`,
    errors,
    (item, itemPath, itemErrors) => validateNamedFrame(
      item,
      'outcome',
      itemPath,
      itemErrors,
    ),
    { min: 1 },
  );
  arrayOf(
    value.failure_behavior,
    `${currentPath}.failure_behavior`,
    errors,
    (item, itemPath, itemErrors) => validateNamedFrame(
      item,
      'failure_behavior',
      itemPath,
      itemErrors,
    ),
    { min: 1 },
  );
  arrayOf(
    value.constraints,
    `${currentPath}.constraints`,
    errors,
    validateConstraint,
    { min: 1 },
  );
  arrayOf(
    value.acceptance,
    `${currentPath}.acceptance`,
    errors,
    validateAcceptance,
    { min: 1 },
  );
  if (typeof value.blocking !== 'boolean') {
    errors.push(`${currentPath}.blocking must be a boolean`);
  }
}

function walkFrames(value, visit, currentPath = '$') {
  if (Array.isArray(value)) {
    const snapshot = ordinaryArraySnapshot(value);
    if (!snapshot.valid) return;
    snapshot.values.forEach(
      (item, index) => walkFrames(item, visit, `${currentPath}[${index}]`),
    );
    return;
  }
  if (!isObject(value)) return;
  if (
    Object.hasOwn(value, 'semantic_classification')
    && Object.hasOwn(value, 'subject')
    && Object.hasOwn(value, 'predicate')
    && Object.hasOwn(value, 'object')
  ) {
    visit(value, currentPath);
  }
  let entries;
  try {
    entries = Object.entries(value);
  } catch {
    return;
  }
  entries.forEach(
    ([key, item]) => walkFrames(item, visit, `${currentPath}.${key}`),
  );
}

function validateFrameSemantics(document, errors) {
  const qualityCounts = new Map();
  ordinaryArraySnapshot(document.requirements).values
    .filter(isObject)
    .flatMap((requirement) => ordinaryArraySnapshot(requirement.constraints).values)
    .filter(
      (constraint) => (
        isObject(constraint)
        && constraint.kind === 'quality'
        && QUALITY_ATTRIBUTES.has(constraint.attribute)
      ),
    )
    .forEach((constraint) => {
      qualityCounts.set(
        constraint.attribute,
        (qualityCounts.get(constraint.attribute) ?? 0) + 1,
      );
    });
  const claimCounts = new Map();
  walkFrames(document, (frame, currentPath) => {
    const qualifiers = ordinaryArraySnapshot(frame.qualifiers);
    const concepts = [
      ['subject', frame.subject],
      ['object', frame.object],
    ];
    if (qualifiers.valid) {
      qualifiers.values.forEach((qualifier, index) => {
        if (!isObject(qualifier)) return;
        if (Object.hasOwn(qualifier, 'concept')) {
          concepts.push([`qualifiers[${index}].concept`, qualifier.concept]);
        }
        if (Object.hasOwn(qualifier, 'unit')) {
          concepts.push([`qualifiers[${index}].unit`, qualifier.unit]);
        }
      });
    }
    concepts.forEach(([role, concept]) => {
      const permittedQuality = (
        frame.semantic_classification === 'quality_claim'
        && role === 'object'
        && concept?.concept_kind === 'quality_attribute'
      );
      if (concept?.concept_kind === 'quality_attribute' && !permittedQuality) {
        errors.push(`${currentPath}.${role} hides a quality attribute`);
      }
      if (
        concept?.concept_kind !== 'quality_attribute'
        && FORBIDDEN_ORDINARY_SYMBOLS.has(concept?.symbol)
      ) {
        errors.push(`${currentPath}.${role}.symbol is reserved`);
      }
    });
    if (frame.semantic_classification === 'quality_claim') {
      const attribute = frame.object?.symbol;
      if (!QUALITY_ATTRIBUTES.has(attribute)) {
        errors.push(`${currentPath}.object must name one quality attribute`);
      } else {
        claimCounts.set(attribute, (claimCounts.get(attribute) ?? 0) + 1);
        if (qualityCounts.get(attribute) !== 1) {
          errors.push(
            `${currentPath} must have exactly one matching structured quality constraint`,
          );
        }
      }
    }
  });
  if (claimCounts.size > 0) {
    for (const [attribute, count] of qualityCounts) {
      if (claimCounts.get(attribute) !== 1 || count !== 1) {
        errors.push(
          `quality constraint ${attribute} must have exactly one quality claim`,
        );
      }
    }
  }
}

function validateQualifierReferences(document, idSet, errors) {
  walkFrames(document, (frame, currentPath) => {
    const qualifiers = ordinaryArraySnapshot(frame.qualifiers);
    if (!qualifiers.valid) return;
    qualifiers.values.forEach((qualifier, index) => {
      if (
        isObject(qualifier)
        && ['condition_ref', 'temporal_ref'].includes(qualifier.qualifier_kind)
        && !idSet.has(qualifier.reference)
      ) {
        errors.push(
          `${currentPath}.qualifiers[${index}].reference is unknown`,
        );
      }
    });
  });
}

function validateRequirementsUnsafe(document) {
  const errors = [];
  if (!closeObject(document, ROOT_KEYS, '$', errors)) return errors;
  if (document.schema_version !== '3.1') {
    errors.push('$.schema_version must be "3.1"');
  }
  if (document.artifact_type !== 'requirements') {
    errors.push('$.artifact_type must be requirements');
  }
  arrayOf(
    document.goals,
    '$.goals',
    errors,
    validateProductFrame,
    { min: 1 },
  );
  arrayOf(
    document.non_goals,
    '$.non_goals',
    errors,
    (item, itemPath, itemErrors) => validateNamedFrame(
      item,
      'non_goal',
      itemPath,
      itemErrors,
    ),
    { min: 1 },
  );
  arrayOf(
    document.global_constraints,
    '$.global_constraints',
    errors,
    (item, itemPath, itemErrors) => {
      if (item?.semantic_classification === 'product_rule') {
        validateNamedFrame(
          item,
          'product_rule',
          itemPath,
          itemErrors,
          PRODUCT_RULES.product_rule,
        );
      } else {
        validateNamedFrame(
          item,
          'quality_claim',
          itemPath,
          itemErrors,
        );
      }
    },
    { min: 1 },
  );
  arrayOf(document.terminology, '$.terminology', errors, validateTerm);
  const assumptions = arrayOf(
    document.assumptions,
    '$.assumptions',
    errors,
    validateAssumption,
  );
  const questions = arrayOf(
    document.blocking_questions,
    '$.blocking_questions',
    errors,
    validateQuestion,
  );
  const requirements = arrayOf(
    document.requirements,
    '$.requirements',
    errors,
    validateRequirement,
    { min: 1 },
  );
  if (requirements.length !== 1) {
    errors.push('$.requirements must contain exactly one requirement');
  }
  const requirementIds = requirements
    .filter(isObject)
    .map((item) => item.requirement_id)
    .filter((id) => typeof id === 'string');
  const assumptionIds = assumptions
    .filter(isObject)
    .map((item) => item.assumption_id)
    .filter((id) => typeof id === 'string');
  const questionIds = questions
    .filter(isObject)
    .map((item) => item.question_id)
    .filter((id) => typeof id === 'string');
  for (const [name, ids] of [
    ['requirements', requirementIds],
    ['assumptions', assumptionIds],
    ['blocking_questions', questionIds],
  ]) {
    if (new Set(ids).size !== ids.length) {
      errors.push(`$.${name} has duplicate ID`);
    }
  }
  const idSet = new Set([
    ...requirementIds,
    ...assumptionIds,
    ...questionIds,
  ]);
  questions.forEach((question, index) => {
    const resolves = ordinaryArraySnapshot(question?.resolves);
    if (!resolves.valid) return;
    resolves.values.forEach((id) => {
      if (!idSet.has(id)) {
        errors.push(
          `$.blocking_questions[${index}].resolves references unknown blocking node`,
        );
      }
    });
  });
  validateQualifierReferences(document, idSet, errors);
  validateFrameSemantics(document, errors);
  return errors;
}

export function validateRequirements(document) {
  try {
    return validateRequirementsUnsafe(document);
  } catch {
    return ['$ could not be safely inspected'];
  }
}

export function parseRequirements(source) {
  if (typeof source !== 'string') {
    throw new TypeError('Requirements source must be a string');
  }
  const matches = [
    ...source.matchAll(
      /(?:^|\r?\n)## Machine Requirements[^\S\r\n]*\r?\n+(?:[^\S\r\n]*\r?\n)*```json[^\S\r\n]*\r?\n([\s\S]*?)\r?\n```(?:\r?\n|$)/g,
    ),
  ];
  if (matches.length !== 1) {
    throw new Error('Requirements must contain exactly one Machine Requirements JSON block');
  }
  try {
    return JSON.parse(matches[0][1]);
  } catch {
    throw new Error('Machine Requirements JSON is invalid');
  }
}

export function assertValidRequirementsSource(source) {
  const errors = validateRequirements(parseRequirements(source));
  if (errors.length > 0) {
    throw new Error(`Machine Requirements validation failed: ${errors.join('; ')}`);
  }
}

export function assertValidRequirementsArtifactSource(source) {
  const { attributes } = parseFrontmatter(source);
  const keys = Object.keys(attributes);
  if (
    keys.length !== REQUIREMENTS_FRONTMATTER_KEYS.size
    || keys.some((key) => !REQUIREMENTS_FRONTMATTER_KEYS.has(key))
  ) {
    throw new Error('Requirements frontmatter must contain exactly the 10 core keys');
  }
  if (
    attributes.schema_version !== '1.0'
    || attributes.artifact_type !== 'requirements'
    || attributes.status !== 'approval-required'
  ) {
    throw new Error(
      'Requirements frontmatter schema_version, artifact_type, or status is invalid',
    );
  }
  if (
    typeof attributes.artifact_id !== 'string'
    || !REQUIREMENT_ID.test(attributes.artifact_id)
  ) {
    throw new Error('Requirements frontmatter artifact_id is invalid');
  }
  if (
    typeof attributes.project_id !== 'string'
    || attributes.project_id.trim() === ''
  ) {
    throw new Error('Requirements frontmatter project_id is invalid');
  }
  if (
    !Array.isArray(attributes.depends_on)
    || attributes.depends_on.length !== 1
    || typeof attributes.depends_on[0] !== 'string'
  ) {
    throw new Error(
      'Requirements frontmatter depends_on must contain exactly one project profile',
    );
  }
  for (const relation of EMPTY_REQUIREMENTS_RELATIONS) {
    if (!Array.isArray(attributes[relation]) || attributes[relation].length !== 0) {
      throw new Error(`Requirements frontmatter ${relation} must be empty`);
    }
  }
  const document = parseRequirements(source);
  if (
    Array.isArray(document?.requirements)
    && document.requirements.length === 1
    && isObject(document.requirements[0])
    && document.requirements[0].requirement_id !== attributes.artifact_id
  ) {
    throw new Error(
      'Requirements frontmatter artifact_id must equal the sole requirement_id',
    );
  }
  const errors = validateRequirements(document);
  if (errors.length > 0) {
    throw new Error(`Machine Requirements validation failed: ${errors.join('; ')}`);
  }
  return { attributes, document };
}

export function assertRequirementsApprovalReadySource(source) {
  const document = parseRequirements(source);
  const errors = validateRequirements(document);
  if (errors.length > 0) {
    throw new Error(`Machine Requirements validation failed: ${errors.join('; ')}`);
  }
  const unresolved = [
    ...document.assumptions
      .filter((item) => item.blocking)
      .map((item) => item.assumption_id),
    ...document.requirements
      .filter((item) => item.blocking)
      .map((item) => item.requirement_id),
    ...document.blocking_questions.map((item) => item.question_id),
  ];
  if (unresolved.length > 0) {
    throw new Error(
      `Requirements approval blocked by unresolved nodes: ${unresolved.sort().join(', ')}`,
    );
  }
  return document;
}
