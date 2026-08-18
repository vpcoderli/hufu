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
const SOURCE_ID_RULES = Object.freeze({
  observed: /^OBS-[0-9]{6}$/,
  approved: /^APR-[0-9]{6}$/,
  scenario: /^SCN-[0-9]{6}$/,
  profile: /^PRF-[0-9]{6}$/,
});
const CONCEPT_PREFIX_KINDS = Object.freeze({
  ACT: 'actor',
  ENT: 'domain_entity',
  STA: 'state',
  EVT: 'event',
  MET: 'metric',
  VAL: 'value',
  RUL: 'rule',
  RQS: 'request',
  OUT: 'outcome',
  UNK: 'unknown',
  RDX: 'redaction',
});
// BEGIN GENERATED REQUIREMENTS LABEL POLICY v38
const REQUIREMENTS_LABEL_POLICY_VERSION = 38;
const REQUIREMENTS_LABEL_POLICY_SHA256 = "sha256:afec9ed75067cce8ec07ab925a35a4aaf7dca2df6816df6578fe00e7013d46f8";
const FORBIDDEN_LABEL_GRAMMAR = new Set([
  "after",
  "and",
  "before",
  "during",
  "however",
  "if",
  "once",
  "or",
  "otherwise",
  "provided",
  "then",
  "unless",
  "until",
  "when",
]);
const FORBIDDEN_LABEL_VERBS = new Set([
  "accept",
  "accepted",
  "accepting",
  "accepts",
  "act",
  "acted",
  "acting",
  "acts",
  "acts_as",
  "allow",
  "allowed",
  "allowing",
  "allows",
  "are",
  "assume",
  "assumed",
  "assumes",
  "assuming",
  "be",
  "been",
  "being",
  "block",
  "blocked",
  "blocking",
  "blocks",
  "change",
  "changed",
  "changes",
  "changing",
  "choose",
  "chooses",
  "choosing",
  "chose",
  "define",
  "defined",
  "defines",
  "defining",
  "delete",
  "deleted",
  "deletes",
  "deleting",
  "exist",
  "existed",
  "existing",
  "exists",
  "expose",
  "exposed",
  "exposes",
  "exposing",
  "had",
  "has",
  "have",
  "having",
  "implement",
  "implemented",
  "implementing",
  "implements",
  "initiate",
  "initiated",
  "initiates",
  "initiating",
  "is",
  "permit",
  "permits",
  "permitted",
  "permitting",
  "preserve",
  "preserved",
  "preserves",
  "preserving",
  "produce",
  "produced",
  "produces",
  "producing",
  "prohibit",
  "prohibited",
  "prohibiting",
  "prohibits",
  "reject",
  "rejected",
  "rejecting",
  "rejects",
  "remain",
  "remained",
  "remaining",
  "remains",
  "report",
  "reported",
  "reporting",
  "reports",
  "require",
  "required",
  "requires",
  "requires_resolution",
  "requiring",
  "select",
  "selected",
  "selecting",
  "selects",
  "was",
  "were",
]);
const FORBIDDEN_LABEL_SECRET_FORMS = new Set([
  "akia",
  "authorization",
  "basic",
  "bearer",
  "credential",
  "credentials",
  "ghp",
  "jwt",
  "key",
  "openai",
  "passwd",
  "password",
  "pk",
  "private",
  "private_key",
  "privatekey",
  "secret",
  "sk",
  "sk_proj",
  "skproj",
  "ssh",
  "token",
  "xoxb",
]);
const KNOWN_TECH_LABEL_FORMS = new Set([
  "2pc",
  "algorithm",
  "angular",
  "api",
  "aws",
  "azure",
  "broker",
  "cassandra",
  "class",
  "cluster",
  "component",
  "container",
  "data_platform",
  "database",
  "deno",
  "docker",
  "dynamo_db",
  "dynamodb",
  "elastic_search",
  "elasticsearch",
  "endpoint",
  "engine",
  "file",
  "fire_store",
  "firestore",
  "framework",
  "function",
  "gcp",
  "graphql",
  "grpc",
  "infrastructure",
  "js",
  "k8s",
  "kafka",
  "kubernetes",
  "library",
  "message_broker",
  "module",
  "mongo_db",
  "mongodb",
  "mq",
  "my_sql",
  "mysql",
  "nats",
  "node",
  "node_js",
  "nodejs",
  "oracle",
  "platform",
  "post_gres",
  "post_gresql",
  "postgres",
  "postgresql",
  "queue",
  "quicksort",
  "rabbit",
  "rabbit_mq",
  "rabbitmq",
  "react",
  "red_panda",
  "redis",
  "redpanda",
  "rest",
  "rocksdb",
  "runtime",
  "s3",
  "service",
  "snow_flake",
  "snowflake",
  "sqlite",
  "sqs",
  "store",
  "terra_form",
  "terraform",
  "two_phase_commit",
  "typescript",
  "vue",
]);
// END GENERATED REQUIREMENTS LABEL POLICY v38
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
  'concept_catalog',
  'decisions',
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
const CATALOG_ENTRY_KEYS = new Set([
  'canonical_label',
  'concept_kind',
  'source_refs',
  'source_state',
]);
const PREDICATE_KEYS = new Set(['lemma', 'polarity']);
const TERM_KEYS = new Set(['definition']);
const SOURCE_REF_KEYS = new Set(['kind', 'source_id']);
const ASSUMPTION_KEYS = new Set(['blocking', 'impact', 'statement']);
const QUESTION_KEYS = new Set([
  'impact',
  'question',
  'resolves',
]);
const DECISION_KEYS = new Set([
  'chosen',
  'decision_id',
  'fact_refs',
  'options',
  'provenance',
  'question',
  'rationale',
]);
const DECISION_OPTION_KEYS = new Set(['label', 'rejected_reason']);
const DECISION_PROVENANCE = new Set([
  'user-decided',
  'recommended-accepted',
  'agent-observed',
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
const DECISION_ID = /^DEC-[0-9]{6}$/;
const RESOLVABLE_ID = /^(?:REQ|ASM)-[A-Z]{3}-[0-9]{3}$/;
const CONCEPT_ID = /^(?:ACT|ENT|STA|EVT|MET|VAL|RUL|RQS|OUT|UNK|RDX)-[0-9]{6}$/;
const TERM_ID = /^TRM-[0-9]{6}$/;
const QUALITY_ID = /^QLT-[0-9]{6}$/;
const LEXEME = /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/;
const CANONICAL_LABEL =
  /^[a-z][a-z0-9]{0,31}(?:_[a-z][a-z0-9]{0,31})?$/;
const MAX_MACHINE_JSON_BYTES = 1_048_576;
const MAX_JSON_NESTING_DEPTH = 64;
const MAX_JSON_NODES = 50_000;
const MAX_CONTAINER_ENTRIES = 10_000;

class DuplicateObjectKeyError extends Error {}
class JsonResourceLimitError extends Error {}

class StrictJsonParser {
  constructor(source) {
    this.source = source;
    this.index = 0;
    this.nodes = 0;
  }

  parse() {
    this.skipWhitespace();
    const value = this.parseValue(0);
    this.skipWhitespace();
    if (this.index !== this.source.length) this.invalid();
    return value;
  }

  invalid() {
    throw new SyntaxError('invalid JSON');
  }

  current() {
    return this.source[this.index];
  }

  skipWhitespace() {
    while (
      this.current() === ' '
      || this.current() === '\n'
      || this.current() === '\r'
      || this.current() === '\t'
    ) {
      this.index += 1;
    }
  }

  parseValue(depth) {
    this.nodes += 1;
    if (this.nodes > MAX_JSON_NODES) {
      throw new JsonResourceLimitError(
        'Machine Requirements JSON exceeds the maximum node count',
      );
    }
    const character = this.current();
    if (character === '{') return this.parseObject(depth);
    if (character === '[') return this.parseArray(depth);
    if (character === '"') return this.parseString();
    if (character === '-' || this.isDigit(character)) {
      return this.parseNumber();
    }
    if (character === 't') return this.parseLiteral('true', true);
    if (character === 'f') return this.parseLiteral('false', false);
    if (character === 'n') return this.parseLiteral('null', null);
    return this.invalid();
  }

  parseObject(depth) {
    if (depth >= MAX_JSON_NESTING_DEPTH) {
      throw new JsonResourceLimitError(
        'Machine Requirements JSON exceeds the maximum nesting depth',
      );
    }
    this.index += 1;
    this.skipWhitespace();
    const value = {};
    const decodedKeys = new Set();
    let entryCount = 0;
    if (this.current() === '}') {
      this.index += 1;
      return value;
    }
    while (true) {
      if (this.current() !== '"') this.invalid();
      const key = this.parseString();
      if (decodedKeys.has(key)) throw new DuplicateObjectKeyError();
      decodedKeys.add(key);
      entryCount += 1;
      if (entryCount > MAX_CONTAINER_ENTRIES) {
        throw new JsonResourceLimitError(
          'Machine Requirements JSON exceeds the maximum container entry count',
        );
      }
      this.skipWhitespace();
      if (this.current() !== ':') this.invalid();
      this.index += 1;
      this.skipWhitespace();
      const item = this.parseValue(depth + 1);
      Object.defineProperty(value, key, {
        configurable: true,
        enumerable: true,
        value: item,
        writable: true,
      });
      this.skipWhitespace();
      if (this.current() === '}') {
        this.index += 1;
        return value;
      }
      if (this.current() !== ',') this.invalid();
      this.index += 1;
      this.skipWhitespace();
    }
  }

  parseArray(depth) {
    if (depth >= MAX_JSON_NESTING_DEPTH) {
      throw new JsonResourceLimitError(
        'Machine Requirements JSON exceeds the maximum nesting depth',
      );
    }
    this.index += 1;
    this.skipWhitespace();
    const value = [];
    let entryCount = 0;
    if (this.current() === ']') {
      this.index += 1;
      return value;
    }
    while (true) {
      entryCount += 1;
      if (entryCount > MAX_CONTAINER_ENTRIES) {
        throw new JsonResourceLimitError(
          'Machine Requirements JSON exceeds the maximum container entry count',
        );
      }
      value.push(this.parseValue(depth + 1));
      this.skipWhitespace();
      if (this.current() === ']') {
        this.index += 1;
        return value;
      }
      if (this.current() !== ',') this.invalid();
      this.index += 1;
      this.skipWhitespace();
    }
  }

  parseString() {
    this.index += 1;
    let value = '';
    while (this.index < this.source.length) {
      const code = this.source.charCodeAt(this.index);
      const character = this.current();
      if (character === '"') {
        this.index += 1;
        return value;
      }
      if (character === '\\') {
        value += this.parseEscape();
        continue;
      }
      if (code < 0x20) this.invalid();
      if (code >= 0xd800 && code <= 0xdbff) {
        const low = this.source.charCodeAt(this.index + 1);
        if (low < 0xdc00 || low > 0xdfff) this.invalid();
        value += this.source.slice(this.index, this.index + 2);
        this.index += 2;
        continue;
      }
      if (code >= 0xdc00 && code <= 0xdfff) this.invalid();
      value += character;
      this.index += 1;
    }
    return this.invalid();
  }

  parseEscape() {
    this.index += 1;
    const character = this.current();
    const escapes = {
      '"': '"',
      '\\': '\\',
      '/': '/',
      b: '\b',
      f: '\f',
      n: '\n',
      r: '\r',
      t: '\t',
    };
    if (Object.hasOwn(escapes, character)) {
      this.index += 1;
      return escapes[character];
    }
    if (character !== 'u') return this.invalid();
    const first = this.parseUnicodeEscape();
    if (first >= 0xd800 && first <= 0xdbff) {
      if (
        this.current() !== '\\'
        || this.source[this.index + 1] !== 'u'
      ) {
        return this.invalid();
      }
      this.index += 1;
      const second = this.parseUnicodeEscape();
      if (second < 0xdc00 || second > 0xdfff) return this.invalid();
      return String.fromCharCode(first, second);
    }
    if (first >= 0xdc00 && first <= 0xdfff) return this.invalid();
    return String.fromCharCode(first);
  }

  parseUnicodeEscape() {
    if (this.current() !== 'u') return this.invalid();
    this.index += 1;
    let value = 0;
    for (let count = 0; count < 4; count += 1) {
      const digit = this.hexValue(this.current());
      if (digit === -1) return this.invalid();
      value = (value * 16) + digit;
      this.index += 1;
    }
    return value;
  }

  parseNumber() {
    const start = this.index;
    if (this.current() === '-') this.index += 1;
    if (this.current() === '0') {
      this.index += 1;
      if (this.isDigit(this.current())) this.invalid();
    } else {
      if (!this.isOneToNine(this.current())) this.invalid();
      this.index += 1;
      while (this.isDigit(this.current())) this.index += 1;
    }
    if (this.current() === '.') {
      this.index += 1;
      if (!this.isDigit(this.current())) this.invalid();
      while (this.isDigit(this.current())) this.index += 1;
    }
    if (this.current() === 'e' || this.current() === 'E') {
      this.index += 1;
      if (this.current() === '+' || this.current() === '-') {
        this.index += 1;
      }
      if (!this.isDigit(this.current())) this.invalid();
      while (this.isDigit(this.current())) this.index += 1;
    }
    return Number(this.source.slice(start, this.index));
  }

  parseLiteral(token, value) {
    for (let offset = 0; offset < token.length; offset += 1) {
      if (this.source[this.index + offset] !== token[offset]) this.invalid();
    }
    this.index += token.length;
    return value;
  }

  isDigit(character) {
    return character >= '0' && character <= '9';
  }

  isOneToNine(character) {
    return character >= '1' && character <= '9';
  }

  hexValue(character) {
    if (character >= '0' && character <= '9') {
      return character.charCodeAt(0) - 48;
    }
    if (character >= 'a' && character <= 'f') {
      return character.charCodeAt(0) - 87;
    }
    if (character >= 'A' && character <= 'F') {
      return character.charCodeAt(0) - 55;
    }
    return -1;
  }
}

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
    || length.value > MAX_CONTAINER_ENTRIES
  ) {
    return { valid: false, values: [] };
  }
  let keys;
  try {
    keys = Reflect.ownKeys(value);
  } catch {
    return { valid: false, values: [] };
  }
  if (keys.length !== length.value + 1 || keys[length.value] !== 'length') {
    return { valid: false, values: [] };
  }
  const values = [];
  for (let index = 0; index < length.value; index += 1) {
    if (keys[index] !== String(index)) {
      return { valid: false, values: [] };
    }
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

function mapOf(
  value,
  currentPath,
  errors,
  keyPattern,
  validate,
  { min = 0 } = {},
) {
  let keys;
  try {
    if (!isObject(value) || Object.getPrototypeOf(value) !== Object.prototype) {
      errors.push(`${currentPath} must be an ordinary object map`);
      return [];
    }
    keys = Reflect.ownKeys(value);
  } catch {
    errors.push(`${currentPath} must be an ordinary object map`);
    return [];
  }
  if (keys.length > MAX_CONTAINER_ENTRIES) {
    errors.push(`${currentPath} exceeds the maximum container entry count`);
    return [];
  }
  if (keys.length < min) {
    errors.push(`${currentPath} must not be empty`);
  }
  const entries = [];
  for (const key of keys) {
    if (typeof key !== 'string' || !keyPattern.test(key)) {
      errors.push(`${currentPath} has an invalid identity key`);
      continue;
    }
    let descriptor;
    try {
      descriptor = Object.getOwnPropertyDescriptor(value, key);
    } catch {
      errors.push(`${currentPath}.${key} could not be safely inspected`);
      continue;
    }
    if (
      descriptor === undefined
      || !Object.hasOwn(descriptor, 'value')
      || descriptor.enumerable !== true
      || descriptor.writable !== true
      || descriptor.configurable !== true
    ) {
      errors.push(`${currentPath}.${key} must be an ordinary own data property`);
      continue;
    }
    entries.push([key, descriptor.value]);
    validate(descriptor.value, key, `${currentPath}.${key}`, errors);
  }
  return entries;
}

function validateConcept(value, currentPath, errors) {
  safeString(value, currentPath, errors, CONCEPT_ID);
}

function validateSourceRef(value, currentPath, errors) {
  if (!closeObject(value, SOURCE_REF_KEYS, currentPath, errors)) return;
  if (!SOURCE_KINDS.has(value.kind)) {
    errors.push(`${currentPath}.kind is invalid`);
  }
  const pattern = SOURCE_ID_RULES[value.kind] ?? /$a/;
  safeString(value.source_id, `${currentPath}.source_id`, errors, pattern);
}

function validateSourceRefs(value, currentPath, errors) {
  const refs = arrayOf(
    value,
    currentPath,
    errors,
    validateSourceRef,
    { min: 1 },
  );
  const seen = new Set();
  for (const ref of refs) {
    const identity = `${ref?.kind}:${ref?.source_id}`;
    if (seen.has(identity)) {
      errors.push(`${currentPath} contains a duplicate source identity`);
    }
    seen.add(identity);
  }
}

function containsReviewedLabelForm(form, reviewed) {
  const segments = form.split(/[ _]/u).filter((segment) => segment !== '');
  const compact = form.replaceAll('_', '').replaceAll(' ', '');
  return reviewed.has(compact) || segments.some((segment) => (
    reviewed.has(segment)
  ));
}

function validateCanonicalLabel(value, currentPath, errors) {
  if (!safeString(value, currentPath, errors, CANONICAL_LABEL)) return;
  const forms = [
    value,
    value.replaceAll('_', ' '),
    value.replaceAll('_', ''),
  ];
  for (const form of forms) {
    if (sanitizeStream(form).value !== form) {
      errors.push(`${currentPath} contains an unsanitized secret`);
      return;
    }
  }
  if (forms.some((form) => containsReviewedLabelForm(
    form,
    FORBIDDEN_LABEL_GRAMMAR,
  ))) {
    errors.push(`${currentPath} contains reserved label grammar`);
  }
  if (forms.some((form) => containsReviewedLabelForm(
    form,
    FORBIDDEN_LABEL_VERBS,
  ))) {
    errors.push(`${currentPath} contains a reviewed predicate verb`);
  }
  if (forms.some((form) => containsReviewedLabelForm(
    form,
    FORBIDDEN_LABEL_SECRET_FORMS,
  ))) {
    errors.push(`${currentPath} contains a reviewed secret prefix`);
  }
  if (forms.some((form) => containsReviewedLabelForm(
    form,
    KNOWN_TECH_LABEL_FORMS,
  ))) {
    errors.push(`${currentPath} contains a known technology label`);
  }
}

function validateCatalogEntry(value, conceptId, currentPath, errors) {
  if (!closeObject(value, CATALOG_ENTRY_KEYS, currentPath, errors)) return;
  if (!CONCEPT_KINDS.has(value.concept_kind)) {
    errors.push(`${currentPath}.concept_kind is invalid`);
  }
  const expectedKind = CONCEPT_PREFIX_KINDS[conceptId.slice(0, 3)];
  if (value.concept_kind !== expectedKind) {
    errors.push(`${currentPath}.concept_kind does not match its ID prefix`);
  }
  validateCanonicalLabel(
    value.canonical_label,
    `${currentPath}.canonical_label`,
    errors,
  );
  if (value.source_state !== 'approved') {
    errors.push(
      `${currentPath}.source_state must approve the canonical label`,
    );
  }
  validateSourceRefs(value.source_refs, `${currentPath}.source_refs`, errors);
  if (
    Array.isArray(value.source_refs)
    && !value.source_refs.some((ref) => (
      ref?.kind === 'approved'
      && /^APR-[0-9]{6}$/.test(ref?.source_id)
    ))
  ) {
    errors.push(
      `${currentPath}.source_refs must include an approved label source`,
    );
  }
}

function validateConceptCatalog(value, currentPath, errors) {
  return mapOf(
    value,
    currentPath,
    errors,
    CONCEPT_ID,
    validateCatalogEntry,
    { min: 1 },
  );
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
  validateNamedFrame(
    value.definition,
    'definition',
    `${currentPath}.definition`,
    errors,
  );
}

function validateAssumption(value, currentPath, errors) {
  if (!closeObject(value, ASSUMPTION_KEYS, currentPath, errors)) return;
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

// Mirrors the canonical closed decision node of lib/artifact-catalog.mjs.
// The two validators stay deliberately independent; the identical accept and
// reject battery in the decision-node contract test is the anti-drift gate.
function validateDecisionOption(value, currentPath, errors) {
  if (!closeObject(value, DECISION_OPTION_KEYS, currentPath, errors)) return;
  safeString(value.label, `${currentPath}.label`, errors);
}

function validateDecision(value, currentPath, errors) {
  if (!closeObject(value, DECISION_KEYS, currentPath, errors)) return;
  safeString(value.decision_id, `${currentPath}.decision_id`, errors, DECISION_ID);
  safeString(value.question, `${currentPath}.question`, errors);
  safeString(value.rationale, `${currentPath}.rationale`, errors);
  if (
    typeof value.provenance !== 'string'
    || !DECISION_PROVENANCE.has(value.provenance)
  ) {
    errors.push(`${currentPath}.provenance is invalid`);
  }
  const factRefs = stringArray(
    value.fact_refs,
    `${currentPath}.fact_refs`,
    errors,
  );
  if (new Set(factRefs).size !== factRefs.length) {
    errors.push(`${currentPath}.fact_refs must contain unique values`);
  }
  const options = arrayOf(
    value.options,
    `${currentPath}.options`,
    errors,
    validateDecisionOption,
  );
  if (options.length < 2) {
    errors.push(`${currentPath}.options must carry at least two options`);
  }
  const chosen = safeString(value.chosen, `${currentPath}.chosen`, errors);
  const labels = options
    .filter((option) => isObject(option) && Object.hasOwn(option, 'label'))
    .map((option) => option.label);
  if (new Set(labels).size !== labels.length) {
    errors.push(`${currentPath}.options must carry unique labels`);
  }
  if (
    chosen
    && labels.filter((label) => label === value.chosen).length !== 1
  ) {
    errors.push(`${currentPath}.chosen must name exactly one option`);
  }
  options.forEach((option, index) => {
    if (!isObject(option) || !Object.hasOwn(option, 'label')) return;
    const optionPath = `${currentPath}.options[${index}]`;
    if (option.label === value.chosen) {
      if (option.rejected_reason !== null) {
        errors.push(`${optionPath}.rejected_reason must be null when chosen`);
      }
      return;
    }
    safeString(option.rejected_reason, `${optionPath}.rejected_reason`, errors);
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
  validateConcept(value.end_event, `${currentPath}.end_event`, errors);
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

function auditConceptReference(
  conceptId,
  currentPath,
  allowedKinds,
  catalog,
  used,
  errors,
) {
  const entry = catalog[conceptId];
  if (entry === undefined) {
    errors.push(`${currentPath} references ${conceptId}, which is absent from concept catalog`);
    return;
  }
  used.add(conceptId);
  if (allowedKinds !== undefined && !allowedKinds.has(entry.concept_kind)) {
    errors.push(
      `${currentPath} must resolve to kind ${[...allowedKinds].sort().join('|')}; `
      + `${conceptId} resolves to ${entry.concept_kind}`,
    );
  }
}

function auditQualifier(
  qualifier,
  currentPath,
  catalog,
  used,
  errors,
) {
  if (qualifier.qualifier_kind === 'scope') {
    auditConceptReference(
      qualifier.concept,
      `${currentPath}.concept`,
      CONCEPT_KINDS,
      catalog,
      used,
      errors,
    );
  } else if (qualifier.qualifier_kind === 'condition') {
    const stateKinds = new Set(['state']);
    auditConceptReference(
      qualifier.condition.subject,
      `${currentPath}.condition.subject`,
      stateKinds,
      catalog,
      used,
      errors,
    );
    auditConceptReference(
      qualifier.condition.object,
      `${currentPath}.condition.object`,
      stateKinds,
      catalog,
      used,
      errors,
    );
  } else if (qualifier.qualifier_kind === 'temporal') {
    auditConceptReference(
      qualifier.event,
      `${currentPath}.event`,
      new Set(['event']),
      catalog,
      used,
      errors,
    );
  }
}

function auditFrame(value, currentPath, rule, catalog, used, errors) {
  auditConceptReference(
    value.subject,
    `${currentPath}.subject`,
    rule.subjectKinds,
    catalog,
    used,
    errors,
  );
  auditConceptReference(
    value.object,
    `${currentPath}.object`,
    rule.objectKinds,
    catalog,
    used,
    errors,
  );
  value.qualifiers.forEach((qualifier, index) => {
    auditQualifier(
      qualifier,
      `${currentPath}.qualifiers[${index}]`,
      catalog,
      used,
      errors,
    );
  });
}

function auditNamedFrames(values, currentPath, rule, catalog, used, errors) {
  values.forEach((value, index) => {
    auditFrame(value, `${currentPath}[${index}]`, rule, catalog, used, errors);
  });
}

function auditRequirement(value, currentPath, catalog, used, errors) {
  auditFrame(
    value.statement,
    `${currentPath}.statement`,
    PRODUCT_RULES[value.statement.semantic_classification],
    catalog,
    used,
    errors,
  );
  auditFrame(
    value.actor,
    `${currentPath}.actor`,
    FRAME_RULES.actor,
    catalog,
    used,
    errors,
  );
  auditNamedFrames(
    value.preconditions,
    `${currentPath}.preconditions`,
    FRAME_RULES.precondition,
    catalog,
    used,
    errors,
  );
  auditFrame(
    value.trigger,
    `${currentPath}.trigger`,
    FRAME_RULES.trigger,
    catalog,
    used,
    errors,
  );
  auditNamedFrames(
    value.outcomes,
    `${currentPath}.outcomes`,
    FRAME_RULES.outcome,
    catalog,
    used,
    errors,
  );
  auditNamedFrames(
    value.failure_behavior,
    `${currentPath}.failure_behavior`,
    FRAME_RULES.failure_behavior,
    catalog,
    used,
    errors,
  );
  value.constraints.forEach((constraint, index) => {
    auditFrame(
      constraint.statement,
      `${currentPath}.constraints[${index}].statement`,
      PRODUCT_RULES.product_rule,
      catalog,
      used,
      errors,
    );
  });
  if (value.quality !== null) {
    auditConceptReference(
      value.quality.target,
      `${currentPath}.quality.target`,
      new Set(['domain_entity', 'request', 'outcome']),
      catalog,
      used,
      errors,
    );
    auditConceptReference(
      value.quality.measurement.start_event,
      `${currentPath}.quality.measurement.start_event`,
      new Set(['event']),
      catalog,
      used,
      errors,
    );
    auditConceptReference(
      value.quality.measurement.end_event,
      `${currentPath}.quality.measurement.end_event`,
      new Set(['event']),
      catalog,
      used,
      errors,
    );
    auditConceptReference(
      value.quality.measurement.population,
      `${currentPath}.quality.measurement.population`,
      new Set(['actor', 'domain_entity', 'request', 'outcome']),
      catalog,
      used,
      errors,
    );
  }
  value.acceptance.forEach((acceptance, index) => {
    auditFrame(
      acceptance.given,
      `${currentPath}.acceptance[${index}].given`,
      FRAME_RULES.precondition,
      catalog,
      used,
      errors,
    );
    auditFrame(
      acceptance.when,
      `${currentPath}.acceptance[${index}].when`,
      FRAME_RULES.trigger,
      catalog,
      used,
      errors,
    );
    auditFrame(
      acceptance.then,
      `${currentPath}.acceptance[${index}].then`,
      FRAME_RULES.outcome,
      catalog,
      used,
      errors,
    );
  });
}

function auditConceptGraph(document, errors) {
  const catalog = document.concept_catalog;
  const used = new Set();
  const resolvableIds = new Set(Object.keys(document.assumptions));
  for (const requirement of document.requirements) {
    resolvableIds.add(requirement.requirement_id);
  }
  const labels = new Map();
  for (const [conceptId, entry] of Object.entries(catalog)) {
    const label = entry.canonical_label;
    if (labels.has(label)) {
      errors.push(
        `$.concept_catalog.${conceptId} has duplicate canonical label `
        + `"${label}" with ${labels.get(label)}`,
      );
    } else {
      labels.set(label, conceptId);
    }
  }
  document.goals.forEach((frame, index) => {
    auditFrame(
      frame,
      `$.goals[${index}]`,
      PRODUCT_RULES[frame.semantic_classification],
      catalog,
      used,
      errors,
    );
  });
  auditNamedFrames(
    document.non_goals,
    '$.non_goals',
    FRAME_RULES.non_goal,
    catalog,
    used,
    errors,
  );
  auditNamedFrames(
    document.global_constraints,
    '$.global_constraints',
    PRODUCT_RULES.product_rule,
    catalog,
    used,
    errors,
  );
  for (const [termId, value] of Object.entries(document.terminology)) {
    auditFrame(
      value.definition,
      `$.terminology.${termId}.definition`,
      FRAME_RULES.definition,
      catalog,
      used,
      errors,
    );
  }
  for (const [assumptionId, value] of Object.entries(document.assumptions)) {
    auditFrame(
      value.statement,
      `$.assumptions.${assumptionId}.statement`,
      FRAME_RULES.assumption,
      catalog,
      used,
      errors,
    );
    auditFrame(
      value.impact,
      `$.assumptions.${assumptionId}.impact`,
      FRAME_RULES.assumption_impact,
      catalog,
      used,
      errors,
    );
  }
  for (const [questionId, value] of Object.entries(document.blocking_questions)) {
    const seenResolves = new Set();
    value.resolves.forEach((target, index) => {
      const targetPath =
        `$.blocking_questions.${questionId}.resolves[${index}]`;
      if (seenResolves.has(target)) {
        errors.push(`${targetPath} resolves contains a duplicate target`);
      } else {
        seenResolves.add(target);
      }
      if (!resolvableIds.has(target)) {
        errors.push(
          `${targetPath} resolves must reference a registered Requirement or assumption`,
        );
      }
    });
    auditFrame(
      value.question,
      `$.blocking_questions.${questionId}.question`,
      FRAME_RULES.question,
      catalog,
      used,
      errors,
    );
    auditFrame(
      value.impact,
      `$.blocking_questions.${questionId}.impact`,
      FRAME_RULES.question_impact,
      catalog,
      used,
      errors,
    );
  }
  document.requirements.forEach((requirement, index) => {
    auditRequirement(
      requirement,
      `$.requirements[${index}]`,
      catalog,
      used,
      errors,
    );
  });
  for (const conceptId of Object.keys(catalog)) {
    if (!used.has(conceptId)) {
      errors.push(`$.concept_catalog.${conceptId} is unused`);
    }
  }
}

function validateRequirementsUnsafe(document) {
  const errors = [];
  if (!closeObject(document, ROOT_KEYS, '$', errors)) {
    if (isObject(document) && document.schema_version !== '3.8') {
      errors.push('$.schema_version must be "3.8"');
    }
    errors.push(
      '$ must use the current semantic_classification, subject, and predicate frame contract',
    );
    return errors;
  }
  if (document.schema_version !== '3.8') {
    errors.push('$.schema_version must be "3.8"');
  }
  if (document.artifact_type !== 'requirements') {
    errors.push('$.artifact_type must be requirements');
  }
  validateConceptCatalog(document.concept_catalog, '$.concept_catalog', errors);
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
  mapOf(
    document.terminology,
    '$.terminology',
    errors,
    TERM_ID,
    (value, _key, itemPath, itemErrors) => {
      validateTerm(value, itemPath, itemErrors);
    },
  );
  mapOf(
    document.assumptions,
    '$.assumptions',
    errors,
    ASSUMPTION_ID,
    (value, _key, itemPath, itemErrors) => {
      validateAssumption(value, itemPath, itemErrors);
    },
  );
  const decisions = arrayOf(
    document.decisions,
    '$.decisions',
    errors,
    validateDecision,
  );
  const decisionIds = decisions
    .filter((decision) => isObject(decision))
    .map((decision) => decision.decision_id);
  if (new Set(decisionIds).size !== decisionIds.length) {
    errors.push('$.decisions must carry unique decision identities');
  }
  mapOf(
    document.blocking_questions,
    '$.blocking_questions',
    errors,
    QUESTION_ID,
    (value, _key, itemPath, itemErrors) => {
      validateQuestion(value, itemPath, itemErrors);
    },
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
  if (errors.length === 0) {
    auditConceptGraph(document, errors);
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
  if (
    matches[0][1].length > MAX_MACHINE_JSON_BYTES
    || Buffer.byteLength(matches[0][1], 'utf8') > MAX_MACHINE_JSON_BYTES
  ) {
    throw new Error(
      'Machine Requirements JSON exceeds the maximum byte length',
    );
  }
  try {
    return new StrictJsonParser(matches[0][1]).parse();
  } catch (error) {
    if (error instanceof DuplicateObjectKeyError) {
      throw new Error(
        'Machine Requirements JSON contains a duplicate object key',
      );
    }
    if (error instanceof JsonResourceLimitError) {
      throw new Error(error.message);
    }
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
    ...Object.entries(document.assumptions)
      .filter(([, item]) => item.blocking)
      .map(([assumptionId]) => assumptionId),
    ...document.requirements
      .filter((item) => item.blocking)
      .map((item) => item.requirement_id),
    ...Object.keys(document.blocking_questions),
  ];
  if (unresolved.length > 0) {
    throw new Error(
      `Requirements approval blocked by unresolved nodes: ${unresolved.sort().join(', ')}`,
    );
  }
  return document;
}
