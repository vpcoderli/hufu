import { sanitizeStream } from './project-profile.mjs';

const SOURCE_STATES = new Set(['observed', 'approved', 'assumed', 'unknown']);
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
const SOURCE_TEXT_KEYS = new Set(['source_refs', 'source_state', 'text']);
const TERM_KEYS = new Set([
  'definition',
  'source_refs',
  'source_state',
  'term',
]);
const ASSUMPTION_KEYS = new Set([
  'assumption_id',
  'blocking',
  'impact',
  'source_refs',
  'source_state',
  'statement',
]);
const QUESTION_KEYS = new Set([
  'impact',
  'question',
  'question_id',
  'resolves',
  'source_refs',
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
  'source_refs',
  'source_state',
  'statement',
  'trigger',
]);
const ACCEPTANCE_KEYS = new Set(['given', 'then', 'when']);
const REQUIREMENT_ID = /^REQ-[A-Z0-9]+-[0-9]{3}$/;
const ASSUMPTION_ID = /^ASM-[A-Z0-9]+-[0-9]{3}$/;
const QUESTION_ID = /^BQ-[A-Z0-9]+-[0-9]{3}$/;
const QUALITY_WORDS = ['fast', 'secure', 'robust', 'user-friendly'];
const MEASUREMENT =
  /(?:<=|>=|<|>|=)\s*\d|\b\d+(?:\.\d+)?\s*(?:ms|milliseconds?|s|seconds?|%|percent|rps|requests?\/s|minutes?|hours?)\b/i;
const IMPLEMENTATION_CHOICE_PATTERNS = [
  /\buse\s+(?:kafka|postgres(?:ql)?|mysql|mongodb|redis|rabbitmq|sqs|rest|graphql)\b/i,
  /\bstor(?:e|ing)\b.{0,40}\b(?:postgres(?:ql)?|mysql|mongodb|redis|database)\b/i,
  /\b(?:create|expose)\b.{0,40}\b(?:api|endpoint|queue|database|file|function|algorithm)\b/i,
  /\bimplement(?:ed|ation)?\s+with\b.{0,40}\b(?:api|endpoint|queue|database|file|function|algorithm)\b/i,
];

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function closeObject(value, expected, currentPath, errors) {
  if (!isObject(value)) {
    errors.push(`${currentPath} must be an object`);
    return false;
  }
  for (const key of Object.keys(value)) {
    if (!expected.has(key)) errors.push(`${currentPath}.${key} is not allowed`);
  }
  for (const key of expected) {
    if (!Object.hasOwn(value, key)) errors.push(`${currentPath}.${key} is required`);
  }
  return true;
}

function nonempty(value, currentPath, errors) {
  if (typeof value !== 'string' || value.trim() === '') {
    errors.push(`${currentPath} must be a nonempty string`);
    return false;
  }
  return true;
}

function stringArray(value, currentPath, errors, { min = 0 } = {}) {
  if (!Array.isArray(value)) {
    errors.push(`${currentPath} must be a string array`);
    return false;
  }
  if (value.length < min) errors.push(`${currentPath} must not be empty`);
  value.forEach((item, index) => nonempty(item, `${currentPath}[${index}]`, errors));
  return value.every((item) => typeof item === 'string' && item.trim() !== '');
}

function sourceFields(value, currentPath, errors) {
  if (!SOURCE_STATES.has(value.source_state)) {
    errors.push(`${currentPath}.source_state is invalid`);
  }
  stringArray(value.source_refs, `${currentPath}.source_refs`, errors, { min: 1 });
}

function sourceText(value, currentPath, errors) {
  if (!closeObject(value, SOURCE_TEXT_KEYS, currentPath, errors)) return;
  nonempty(value.text, `${currentPath}.text`, errors);
  sourceFields(value, currentPath, errors);
}

function arrayOf(value, currentPath, errors, validate, { min = 0 } = {}) {
  if (!Array.isArray(value)) {
    errors.push(`${currentPath} must be an array`);
    return;
  }
  if (value.length < min) errors.push(`${currentPath} must not be empty`);
  value.forEach((item, index) => validate(item, `${currentPath}[${index}]`, errors));
}

function validateTerm(value, currentPath, errors) {
  if (!closeObject(value, TERM_KEYS, currentPath, errors)) return;
  nonempty(value.term, `${currentPath}.term`, errors);
  nonempty(value.definition, `${currentPath}.definition`, errors);
  sourceFields(value, currentPath, errors);
}

function validateAssumption(value, currentPath, errors) {
  if (!closeObject(value, ASSUMPTION_KEYS, currentPath, errors)) return;
  if (!ASSUMPTION_ID.test(value.assumption_id)) {
    errors.push(`${currentPath}.assumption_id is invalid`);
  }
  nonempty(value.statement, `${currentPath}.statement`, errors);
  nonempty(value.impact, `${currentPath}.impact`, errors);
  sourceFields(value, currentPath, errors);
  if (typeof value.blocking !== 'boolean') {
    errors.push(`${currentPath}.blocking must be a boolean`);
  }
}

function validateQuestion(value, currentPath, errors) {
  if (!closeObject(value, QUESTION_KEYS, currentPath, errors)) return;
  if (!QUESTION_ID.test(value.question_id)) {
    errors.push(`${currentPath}.question_id is invalid`);
  }
  nonempty(value.question, `${currentPath}.question`, errors);
  nonempty(value.impact, `${currentPath}.impact`, errors);
  stringArray(value.source_refs, `${currentPath}.source_refs`, errors, { min: 1 });
  stringArray(value.resolves, `${currentPath}.resolves`, errors, { min: 1 });
}

function validateAcceptance(value, currentPath, errors) {
  if (!closeObject(value, ACCEPTANCE_KEYS, currentPath, errors)) return;
  for (const field of ACCEPTANCE_KEYS) {
    nonempty(value[field], `${currentPath}.${field}`, errors);
  }
}

function validateRequirement(value, currentPath, errors) {
  if (!closeObject(value, REQUIREMENT_KEYS, currentPath, errors)) return;
  if (!REQUIREMENT_ID.test(value.requirement_id)) {
    errors.push(`${currentPath}.requirement_id is invalid`);
  }
  for (const field of ['statement', 'actor', 'trigger']) {
    nonempty(value[field], `${currentPath}.${field}`, errors);
  }
  for (const field of [
    'preconditions',
    'outcomes',
    'failure_behavior',
    'constraints',
  ]) {
    stringArray(value[field], `${currentPath}.${field}`, errors, { min: 1 });
  }
  arrayOf(
    value.acceptance,
    `${currentPath}.acceptance`,
    errors,
    validateAcceptance,
    { min: 1 },
  );
  sourceFields(value, currentPath, errors);
  if (typeof value.blocking !== 'boolean') {
    errors.push(`${currentPath}.blocking must be a boolean`);
  }
}

function walkStrings(value, visit, currentPath = '$') {
  if (typeof value === 'string') {
    visit(value, currentPath);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => walkStrings(item, visit, `${currentPath}[${index}]`));
    return;
  }
  if (isObject(value)) {
    for (const [key, item] of Object.entries(value)) {
      walkStrings(item, visit, `${currentPath}.${key}`);
    }
  }
}

function validateSemanticText(document, errors) {
  const requirementByPath = new Map(
    document.requirements.map((requirement, index) => [
      `$.requirements[${index}]`,
      requirement,
    ]),
  );
  walkStrings(document, (text, currentPath) => {
    if (sanitizeStream(text).value !== text) {
      errors.push(`${currentPath} contains an unsanitized secret`);
    }
    if (IMPLEMENTATION_CHOICE_PATTERNS.some((pattern) => pattern.test(text))) {
      errors.push(`${currentPath} contains an architecture or implementation choice`);
    }
    if (currentPath.startsWith('$.blocking_questions[') || MEASUREMENT.test(text)) {
      return;
    }
    for (const quality of QUALITY_WORDS) {
      if (!new RegExp(`\\b${quality.replace('-', '[- ]')}\\b`, 'i').test(text)) {
        continue;
      }
      const requirementEntry = [...requirementByPath.entries()].find(
        ([prefix]) => currentPath.startsWith(prefix),
      );
      const requirement = requirementEntry?.[1];
      const resolvedByQuestion = requirement !== undefined
        && requirement.blocking === true
        && document.blocking_questions.some(
          (question) => (
            question.resolves.includes(requirement.requirement_id)
            && new RegExp(`\\b${quality.replace('-', '[- ]')}\\b`, 'i')
              .test(question.question)
          ),
        );
      if (!resolvedByQuestion) {
        errors.push(`${currentPath} uses unmeasured quality ${quality}`);
      }
    }
  });
}

export function validateRequirements(document) {
  const errors = [];
  if (!closeObject(document, ROOT_KEYS, '$', errors)) return errors;
  if (document.schema_version !== '1.0') {
    errors.push('$.schema_version must be "1.0"');
  }
  if (document.artifact_type !== 'requirements') {
    errors.push('$.artifact_type must be requirements');
  }
  for (const field of ['goals', 'non_goals', 'global_constraints']) {
    arrayOf(document[field], `$.${field}`, errors, sourceText, { min: 1 });
  }
  arrayOf(document.terminology, '$.terminology', errors, validateTerm);
  arrayOf(document.assumptions, '$.assumptions', errors, validateAssumption);
  arrayOf(
    document.blocking_questions,
    '$.blocking_questions',
    errors,
    validateQuestion,
  );
  arrayOf(
    document.requirements,
    '$.requirements',
    errors,
    validateRequirement,
    { min: 1 },
  );
  if (!Array.isArray(document.requirements) || !Array.isArray(document.blocking_questions)) {
    return errors;
  }
  const requirementIds = document.requirements.map((item) => item.requirement_id);
  const duplicates = requirementIds.filter(
    (id, index) => requirementIds.indexOf(id) !== index,
  );
  if (duplicates.length > 0) errors.push('$.requirements has duplicate requirement_id');
  const idSet = new Set(requirementIds);
  document.blocking_questions.forEach((question, index) => {
    if (!isObject(question) || !Array.isArray(question.resolves)) return;
    question.resolves.forEach((id) => {
      if (!idSet.has(id)) {
        errors.push(`$.blocking_questions[${index}].resolves references unknown requirement`);
      }
    });
  });
  validateSemanticText(document, errors);
  return errors;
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
