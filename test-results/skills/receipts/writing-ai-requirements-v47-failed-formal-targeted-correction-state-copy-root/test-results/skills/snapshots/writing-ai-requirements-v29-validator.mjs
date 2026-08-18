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
const SOURCE_KINDS = new Set(['observed', 'approved', 'scenario', 'profile']);
const COMPARISON_UNITS = new Set([
  'count',
  'percent',
  'milliseconds',
  'seconds',
  'minutes',
  'bytes',
  'kilobytes',
  'megabytes',
  'requests_per_second',
  'events_per_second',
]);
const LOAD_UNITS = new Set([
  'requests_per_second',
  'events_per_second',
  'concurrent_requests',
  'concurrent_users',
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
const CONCEPT_KEYS = new Set(['concept_id', 'concept_kind']);
const PREDICATE_KEYS = new Set(['lemma', 'polarity']);
const TERM_KEYS = new Set(['definition', 'term_id']);
const SOURCE_REF_KEYS = new Set(['kind', 'source_id']);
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
  'quality',
  'requirement_id',
  'statement',
  'trigger',
]);
const ACCEPTANCE_KEYS = new Set(['given', 'then', 'when']);
const BEHAVIORAL_CONSTRAINT_KEYS = new Set(['kind', 'statement']);
const QUALITY_KEYS = new Set([
  'attribute',
  'kind',
  'measurement',
  'operator',
  'quality_id',
  'source_refs',
  'source_state',
  'target',
  'threshold',
  'unit',
]);
const MEASUREMENT_KEYS = new Set([
  'end_event',
  'load_unit',
  'load_value',
  'percentile',
  'population',
  'start_event',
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
const REQUIREMENT_ID = /^REQ-[A-Z]{3}-[0-9]{3}$/;
const ASSUMPTION_ID = /^ASM-[A-Z]{3}-[0-9]{3}$/;
const QUESTION_ID = /^BQ-[A-Z]{3}-[0-9]{3}$/;
const RESOLVABLE_ID = /^(?:REQ|ASM)-[A-Z]{3}-[0-9]{3}$/;
const CONCEPT_ID = /^CPT-[0-9]{6}$/;
const SOURCE_ID = /^SRC-[0-9]{6}$/;
const TERM_ID = /^TRM-[0-9]{6}$/;
const QUALITY_ID = /^QLT-[0-9]{6}$/;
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
  safeString(
    value.concept_id,
    `${currentPath}.concept_id`,
    errors,
    CONCEPT_ID,
  );
}

function validateSourceRef(value, currentPath, errors) {
  if (!closeObject(value, SOURCE_REF_KEYS, currentPath, errors)) return;
  if (!SOURCE_KINDS.has(value.kind)) {
    errors.push(`${currentPath}.kind is invalid`);
  }
  safeString(value.source_id, `${currentPath}.source_id`, errors, SOURCE_ID);
}

function validateSourceRefs(value, currentPath, errors) {
  arrayOf(value, currentPath, errors, validateSourceRef, { min: 1 });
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
    if (!COMPARISON_UNITS.has(value.unit)) {
      errors.push(`${currentPath}.unit is invalid`);
    }
    return;
  }
  if (value.qualifier_kind === 'condition') {
    const keys = new Set(['condition', 'qualifier_kind', 'relation']);
    if (!closeObject(value, keys, currentPath, errors)) return;
    if (!['if', 'unless'].includes(value.relation)) {
      errors.push(`${currentPath}.relation is invalid`);
    }
    const conditionKeys = new Set(['object', 'operator', 'subject']);
    if (
      closeObject(
        value.condition,
        conditionKeys,
        `${currentPath}.condition`,
        errors,
      )
    ) {
      validateConcept(
        value.condition.subject,
        `${currentPath}.condition.subject`,
        errors,
      );
      if (!['is', 'is_not'].includes(value.condition.operator)) {
        errors.push(`${currentPath}.condition.operator is invalid`);
      }
      validateConcept(
        value.condition.object,
        `${currentPath}.condition.object`,
        errors,
      );
    }
    return;
  }
  if (value.qualifier_kind === 'temporal') {
    const keys = new Set(['event', 'qualifier_kind', 'relation']);
    if (!closeObject(value, keys, currentPath, errors)) return;
    if (!['before', 'after', 'during', 'until'].includes(value.relation)) {
      errors.push(`${currentPath}.relation is invalid`);
    }
    validateConcept(value.event, `${currentPath}.event`, errors);
    if (value.event?.concept_kind !== 'event') {
      errors.push(`${currentPath}.event.concept_kind must be event`);
    }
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
  validateSourceRefs(value.source_refs, `${currentPath}.source_refs`, errors);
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
  safeString(value.term_id, `${currentPath}.term_id`, errors, TERM_ID);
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
      if (!RESOLVABLE_ID.test(id)) {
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

function validateConstraint(value, currentPath, errors) {
  if (!closeObject(value, BEHAVIORAL_CONSTRAINT_KEYS, currentPath, errors)) {
    return;
  }
  if (value.kind !== 'behavioral') {
    errors.push(`${currentPath}.kind must be behavioral`);
  }
  validateNamedFrame(
    value.statement,
    'product_rule',
    `${currentPath}.statement`,
    errors,
    PRODUCT_RULES.product_rule,
  );
}

function validateMeasurement(value, currentPath, errors) {
  if (!closeObject(value, MEASUREMENT_KEYS, currentPath, errors)) return;
  validateConcept(value.start_event, `${currentPath}.start_event`, errors);
  if (value.start_event?.concept_kind !== 'event') {
    errors.push(`${currentPath}.start_event.concept_kind must be event`);
  }
  validateConcept(value.end_event, `${currentPath}.end_event`, errors);
  if (value.end_event?.concept_kind !== 'event') {
    errors.push(`${currentPath}.end_event.concept_kind must be event`);
  }
  if (
    typeof value.load_value !== 'number'
    || !Number.isFinite(value.load_value)
    || value.load_value <= 0
  ) {
    errors.push(`${currentPath}.load_value must be finite and positive`);
  }
  if (!LOAD_UNITS.has(value.load_unit)) {
    errors.push(`${currentPath}.load_unit is invalid`);
  }
  validateConcept(value.population, `${currentPath}.population`, errors);
  if (
    !['actor', 'domain_entity', 'request', 'outcome'].includes(
      value.population?.concept_kind,
    )
  ) {
    errors.push(`${currentPath}.population.concept_kind is invalid`);
  }
  if (
    typeof value.percentile !== 'number'
    || !Number.isFinite(value.percentile)
    || value.percentile <= 0
    || value.percentile > 100
  ) {
    errors.push(`${currentPath}.percentile must be finite, positive, and at most 100`);
  }
}

function validateQuality(value, currentPath, errors) {
  if (value === null) return;
  if (!closeObject(value, QUALITY_KEYS, currentPath, errors)) return;
  if (value.kind !== 'quality') {
    errors.push(`${currentPath}.kind must be quality`);
  }
  safeString(value.quality_id, `${currentPath}.quality_id`, errors, QUALITY_ID);
  validateConcept(value.target, `${currentPath}.target`, errors);
  if (
    !['domain_entity', 'request', 'outcome'].includes(
      value.target?.concept_kind,
    )
  ) {
    errors.push(`${currentPath}.target.concept_kind is invalid`);
  }
  if (!QUALITY_ATTRIBUTES.has(value.attribute)) {
    errors.push(`${currentPath}.attribute is invalid`);
  }
  if (!['<', '<=', '=', '>=', '>'].includes(value.operator)) {
    errors.push(`${currentPath}.operator is invalid`);
  }
  if (
    typeof value.threshold !== 'number'
    || !Number.isFinite(value.threshold)
  ) {
    errors.push(`${currentPath}.threshold must be finite`);
  }
  if (!COMPARISON_UNITS.has(value.unit)) {
    errors.push(`${currentPath}.unit is invalid`);
  }
  validateMeasurement(value.measurement, `${currentPath}.measurement`, errors);
  if (!SOURCE_STATES.has(value.source_state)) {
    errors.push(`${currentPath}.source_state is invalid`);
  }
  validateSourceRefs(value.source_refs, `${currentPath}.source_refs`, errors);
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
  validateQuality(value.quality, `${currentPath}.quality`, errors);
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

function validateRequirementsUnsafe(document) {
  const errors = [];
  if (!closeObject(document, ROOT_KEYS, '$', errors)) return errors;
  if (document.schema_version !== '3.2') {
    errors.push('$.schema_version must be "3.2"');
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
    (item, itemPath, itemErrors) => validateNamedFrame(
      item,
      'product_rule',
      itemPath,
      itemErrors,
      PRODUCT_RULES.product_rule,
    ),
    { min: 1 },
  );
  arrayOf(document.terminology, '$.terminology', errors, validateTerm);
  arrayOf(
    document.assumptions,
    '$.assumptions',
    errors,
    validateAssumption,
  );
  arrayOf(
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
