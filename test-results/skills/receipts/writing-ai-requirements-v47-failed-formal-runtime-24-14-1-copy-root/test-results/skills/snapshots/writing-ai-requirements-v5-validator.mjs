import { sanitizeStream } from './project-profile.mjs';
import { parseFrontmatter } from './frontmatter.mjs';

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
const QUALITY_WORDS = ['fast', 'secure', 'robust', 'user-friendly'];
const IMPLEMENTATION_CHOICE_PATTERNS = [
  /\b(?:get|post|put|patch|delete)\s+\/\S+/i,
  /\b(?:publish|produce|send)\b.{0,60}?\b(?:to\s+)?kafka\b/i,
  /\b(?:persist|store|save)\b.{0,60}?\b(?:dynamodb|postgres(?:ql)?|mysql|mongodb|redis|database)\b/i,
  /(?:^|[\s"'`])(?:\.{0,2}\/)?(?:src|lib|app|packages?)\/[\w./-]+\.[a-z0-9]+\b/i,
  /\b(?:two[- ]phase commit|2pc)\b(?:.{0,40}?\balgorithm\b)?/i,
  /\b(?:add|create|implement|use)\b.{0,60}?\b[A-Z][A-Za-z0-9]*\s+component\b/i,
  /\b(?:use|choose|select)\s+(?:kafka|dynamodb|postgres(?:ql)?|mysql|mongodb|redis|rabbitmq|sqs|rest|graphql)\b/i,
  /\b(?:create|expose|implement)\b.{0,40}?\b(?:api|endpoint|queue|database|file|function|algorithm|component)\b/i,
];
const LOCAL_NEGATION =
  /(?:\bdo\s+not|\bmust\s+not|\bnever|\bno|\bwithout\s+(?:selecting|choosing|using))\b[^,;.!?\n]*$/i;
const CLAUSE_RESET =
  /\b(?:but|however|yet|whereas|although)\b|\band\s+then\b/gi;
const AFFIRMATIVE_AND_RESET =
  /\band\s+(?=(?:use|choose|select|publish|produce|send|persist|store|save|create|expose|implement|add|write)\b)/gi;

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

function validateConstraint(value, currentPath, errors) {
  if (!isObject(value)) {
    errors.push(`${currentPath} must be a constraint object`);
    return;
  }
  if (value.kind === 'behavioral') {
    if (!closeObject(value, BEHAVIORAL_CONSTRAINT_KEYS, currentPath, errors)) {
      return;
    }
    nonempty(value.statement, `${currentPath}.statement`, errors);
    return;
  }
  if (value.kind === 'quality') {
    if (!closeObject(value, QUALITY_CONSTRAINT_KEYS, currentPath, errors)) {
      return;
    }
    for (const field of [
      'attribute',
      'unit',
      'measurement_start',
      'measurement_end',
      'load_unit',
      'population',
    ]) {
      nonempty(value[field], `${currentPath}.${field}`, errors);
    }
    if (!['<', '<=', '=', '>=', '>'].includes(value.operator)) {
      errors.push(`${currentPath}.operator is invalid`);
    }
    if (typeof value.threshold !== 'number' || !Number.isFinite(value.threshold)) {
      errors.push(`${currentPath}.threshold must be a finite number`);
    }
    if (
      typeof value.load_value !== 'number'
      || !Number.isFinite(value.load_value)
      || value.load_value <= 0
    ) {
      errors.push(`${currentPath}.load_value must be a positive finite number`);
    }
    if (
      typeof value.percentile !== 'number'
      || !Number.isFinite(value.percentile)
      || value.percentile <= 0
      || value.percentile > 100
    ) {
      errors.push(`${currentPath}.percentile must be greater than 0 and at most 100`);
    }
    return;
  }
  errors.push(`${currentPath}.kind must be behavioral or quality`);
}

function validateRequirement(value, currentPath, errors) {
  if (!closeObject(value, REQUIREMENT_KEYS, currentPath, errors)) return;
  if (!REQUIREMENT_ID.test(value.requirement_id)) {
    errors.push(`${currentPath}.requirement_id is invalid`);
  }
  for (const field of ['statement', 'actor', 'trigger']) {
    nonempty(value[field], `${currentPath}.${field}`, errors);
  }
  for (const field of ['preconditions', 'outcomes', 'failure_behavior']) {
    stringArray(value[field], `${currentPath}.${field}`, errors, { min: 1 });
  }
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

function qualityCriterionMatches(requirement, quality) {
  if (!Array.isArray(requirement?.constraints)) return false;
  const aliases = {
    fast: /(?:fast|speed|latency|response|duration|throughput)/i,
    secure: /(?:secure|security|confidential|integrity|authorization|authentication)/i,
    robust: /(?:robust|reliab|resilien|availability|recovery|failure)/i,
    'user-friendly': /(?:user[- ]friendly|usability|accessible|learnability|completion)/i,
  };
  return requirement.constraints.some(
    (constraint) => (
      isObject(constraint)
      && constraint.kind === 'quality'
      && typeof constraint.attribute === 'string'
      && aliases[quality].test(constraint.attribute)
      && QUALITY_CONSTRAINT_KEYS.size === Object.keys(constraint).length
      && [...QUALITY_CONSTRAINT_KEYS].every(
        (key) => Object.hasOwn(constraint, key),
      )
    ),
  );
}

function affirmativeImplementationMatches(text) {
  const matches = [];
  for (const pattern of IMPLEMENTATION_CHOICE_PATTERNS) {
    const flags = pattern.flags.includes('g')
      ? pattern.flags
      : `${pattern.flags}g`;
    const matcher = new RegExp(pattern.source, flags);
    for (const match of text.matchAll(matcher)) {
      let localStart = Math.max(
        text.lastIndexOf(',', match.index - 1),
        text.lastIndexOf(';', match.index - 1),
        text.lastIndexOf('.', match.index - 1),
        text.lastIndexOf('!', match.index - 1),
        text.lastIndexOf('?', match.index - 1),
        text.lastIndexOf('\n', match.index - 1),
      ) + 1;
      for (const boundary of text.matchAll(CLAUSE_RESET)) {
        if (boundary.index >= match.index) break;
        localStart = Math.max(
          localStart,
          boundary.index + boundary[0].length,
        );
      }
      for (const boundary of text.matchAll(AFFIRMATIVE_AND_RESET)) {
        if (boundary.index >= match.index) break;
        localStart = Math.max(
          localStart,
          boundary.index + boundary[0].length,
        );
      }
      const localPrefix = text.slice(localStart, match.index);
      if (!LOCAL_NEGATION.test(localPrefix)) {
        matches.push(match[0]);
      }
    }
  }
  return matches;
}

function validateSemanticText(document, errors) {
  const requirements = Array.isArray(document.requirements)
    ? document.requirements.filter(isObject)
    : [];
  const questions = Array.isArray(document.blocking_questions)
    ? document.blocking_questions.filter(isObject)
    : [];
  const requirementByPath = new Map(
    requirements.map((requirement) => {
      const index = document.requirements.indexOf(requirement);
      return [
      `$.requirements[${index}]`,
      requirement,
      ];
    }),
  );
  walkStrings(document, (text, currentPath) => {
    if (sanitizeStream(text).value !== text) {
      errors.push(`${currentPath} contains an unsanitized secret`);
    }
    if (affirmativeImplementationMatches(text).length > 0) {
      errors.push(`${currentPath} contains an architecture or implementation choice`);
    }
    if (currentPath.startsWith('$.blocking_questions[')) {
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
      if (qualityCriterionMatches(requirement, quality)) {
        continue;
      }
      const resolvedByQuestion = requirement !== undefined
        && requirement.blocking === true
        && questions.some(
          (question) => (
            Array.isArray(question.resolves)
            && question.resolves.includes(requirement.requirement_id)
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
  if (
    !Array.isArray(document.requirements)
    || !Array.isArray(document.blocking_questions)
  ) {
    return errors;
  }
  if (document.requirements.length !== 1) {
    errors.push('$.requirements must contain exactly one requirement');
  }
  const requirementIds = document.requirements
    .filter(isObject)
    .map((item) => item.requirement_id)
    .filter((item) => typeof item === 'string');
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
