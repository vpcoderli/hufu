import {
  CANONICAL_REDACTION_REASONS,
  sanitizeStream,
} from './project-profile.mjs';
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
const OPTIONAL_ROOT_KEYS = new Set(['semantic_declarations']);
const SEMANTIC_DECLARATION_KEYS = new Set([
  'clause',
  'classification',
  'path',
  'source_state',
]);
const LEGACY_SEMANTIC_DECLARATION_KEYS = new Set([
  'classification',
  'path',
  'source_refs',
  'source_state',
]);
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
const PRODUCT_BEHAVIOR_DECLARABLE_PATH =
  /^\$\.(?:(?:goals|non_goals|global_constraints)\[(?:0|[1-9]\d*)\]\.text|terminology\[(?:0|[1-9]\d*)\]\.definition|assumptions\[(?:0|[1-9]\d*)\]\.(?:statement|impact)|blocking_questions\[(?:0|[1-9]\d*)\]\.(?:question|impact)|requirements\[(?:0|[1-9]\d*)\]\.(?:statement|actor|trigger|(?:preconditions|outcomes|failure_behavior)\[(?:0|[1-9]\d*)\]|constraints\[(?:0|[1-9]\d*)\]\.statement|acceptance\[(?:0|[1-9]\d*)\]\.(?:given|when|then)))$/;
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
const QUALITY_CLAIMS = [
  {
    name: 'performance',
    pattern: /\b(?:fast|performant|performance)\b/i,
    attributes: new Set([
      'performance',
      'latency',
      'throughput',
      'response_time',
    ]),
  },
  {
    name: 'resilience',
    pattern: /\b(?:resilient|resilience)\b/i,
    attributes: new Set(['resilience']),
  },
  {
    name: 'robustness',
    pattern: /\b(?:robust|robustness)\b/i,
    attributes: new Set(['robustness']),
  },
  {
    name: 'reliability',
    pattern: /\b(?:reliable|reliability)\b/i,
    attributes: new Set(['reliability']),
  },
  {
    name: 'availability',
    pattern: /\bavailability\b|\b(?:be|remain|stay)\s+(?:\w+ly\s+)?available\b|\b(?:be|is|are|remain|stay)\s+(?:reliable|secure|scalable|robust|resilient|safe|performant|fast|usable|efficient|intuitive|fault[- ]tolerant)(?:\s*,\s*(?:reliable|secure|scalable|robust|resilient|safe|performant|fast|usable|efficient|intuitive|fault[- ]tolerant))*\s*,?\s+and\s+(?:highly\s+)?available\b|\b(?:system|service|endpoint|feature|cancellation)\s+(?:is|are)\s+(?:\w+ly\s+)?available\b/i,
    attributes: new Set(['availability']),
  },
  {
    name: 'scalability',
    pattern: /\b(?:scalable|scalability)\b/i,
    attributes: new Set(['scalability']),
  },
  {
    name: 'latency',
    pattern: /\blow[- ]latency\b/i,
    attributes: new Set(['latency', 'response_time']),
  },
  {
    name: 'response time',
    pattern: /\b(?:near[- ]instant|responsive|responsiveness)\b/i,
    attributes: new Set(['response_time', 'latency']),
  },
  {
    name: 'throughput',
    pattern: /\b(?:high[- ]throughput|throughput)\b/i,
    attributes: new Set(['throughput', 'performance']),
  },
  {
    name: 'efficiency',
    pattern: /\b(?:efficient|efficiency)\b/i,
    attributes: new Set(['efficiency']),
  },
  {
    name: 'safety',
    pattern: /\b(?:safe|safety)\b/i,
    attributes: new Set(['safety']),
  },
  {
    name: 'security',
    pattern: /\b(?:secure|security)\b/i,
    attributes: new Set(['security']),
  },
  {
    name: 'usability',
    pattern: /\b(?:user[- ]friendly|easy\s+to\s+use|intuitive|usability|usable)\b/i,
    attributes: new Set(['usability']),
  },
  {
    name: 'fault tolerance',
    pattern: /\b(?:fault[- ]tolerant|fault tolerance)\b/i,
    attributes: new Set(['fault_tolerance']),
  },
];
const ALL_ARCHITECTURE_FAMILIES = [
  'algorithm',
  'component',
  'endpoint',
  'file',
  'messaging',
  'path',
  'storage',
  'technology',
];
const ARCHITECTURE_TERMS = [
  {
    family: 'messaging',
    pattern: /\b(?:kafka|rabbitmq|sqs|queues?)\b/gi,
  },
  {
    family: 'storage',
    pattern: /\b(?:dynamodb|postgres(?:ql)?|mysql|mongodb|redis|databases?)\b/gi,
  },
  {
    family: 'file',
    pattern: /\bfiles?\b/gi,
  },
  {
    family: 'endpoint',
    pattern: /\b(?:apis?|endpoints?|rest|graphql)\b/gi,
  },
  {
    family: 'algorithm',
    pattern: /\b(?:algorithms?|two[- ]phase commit|2pc|quicksort)\b/gi,
    direct: /\b(?:two[- ]phase commit|2pc|quicksort)\b/i,
  },
  {
    family: 'component',
    pattern: /\b(?:components?|services?|classes|modules?|functions?)\b/gi,
  },
  {
    family: 'endpoint',
    pattern: /\b(?:get|post|put|patch|delete)\b(?:\s+requests?)?(?:\s+(?:at|to|on))?\s+\/\S+/gi,
    direct: true,
  },
  {
    family: 'path',
    pattern: /(?:^|[\s"'`])(?:\.{0,2}\/)?(?:src|lib|app|packages?)\/[\w./-]+\.[a-z0-9]+\b/gi,
    direct: true,
  },
];
const STRUCTURAL_TECHNOLOGY_TARGETS = [
  {
    bindAction: false,
    mode: 'technology-agent',
    pattern: /^([^;:!?\n.]+?)\s+(?:(?:power(?:s|ed|ing)?)\s+[^;:!?\n.]+|(?:provision(?:s|ed|ing)?)\s+(?:the\s+)?infrastructure\b[^;:!?\n.]*|(?:provid(?:e|es|ed|ing))\s+(?:the\s+)?(?:runtime|(?:data\s+)?platform|infrastructure)\b[^;:!?\n.]*)(?=$|[;:!?\n.])/gi,
  },
  {
    bindAction: false,
    mode: 'technology-passive',
    pattern: /^(?:[^;:!?\n.]+?)\s+(?:is|are|was|were)\s+(?:powered|backed|provided|provisioned)\s+by\s+([^;:!?\n.]+?)(?=$|[;:!?\n.])/gi,
  },
  {
    bindAction: false,
    mode: 'technology-role',
    pattern: /^([^;:!?\n.]+?)\s+(?:is|are)\s+(?:the\s+)?(?:runtime|(?:data\s+)?platform|infrastructure)\b[^;:!?\n.]*(?=$|[;:!?\n.])/gi,
  },
  {
    bindAction: false,
    mode: 'technology-role',
    pattern: /^(?:the\s+)?(?:runtime|(?:data\s+)?platform|infrastructure)\s+(?:is|are)\s+(?!not\b)([^;:!?\n.]+?)(?=$|[;:!?\n.])/gi,
  },
  {
    bindAction: false,
    mode: 'technology-role',
    pattern: /^(?:the\s+)?(?:runtime|(?:data\s+)?platform|infrastructure)\s+requires?\s+([^;:!?\n.]+?)(?=$|[;:!?\n.])/gi,
  },
  {
    bindAction: false,
    mode: 'open-role-complement',
    pattern: /^([^;:!?\n.]+?)\s+(?!(?:is|are|was|were|do|does|did|has|have|had|can|could|may|might|must|shall|should|will|would)\b)[a-z][\w'-]*\s+as\s+(?:the\s+)?(?:runtime|platform|database|queue|service|framework|library|engine|broker|store|cluster|container|infrastructure)\b[^;:!?\n.]*(?=$|[;:!?\n.])/gi,
  },
  {
    bindAction: false,
    mode: 'open-passive-provider',
    pattern: /^(?:[^;:!?\n.]+?)\s+(?:is|are|was|were)\s+(?!not\b)[a-z][\w'-]*(?:ed|en)\s+by\s+([^;:!?\n.]+?)(?=$|[;:!?\n.])/gi,
  },
  {
    bindAction: false,
    mode: 'open-role-relation',
    pattern: /^(?:the\s+)?(?:runtime|platform|database|queue|service|framework|library|engine|broker|store|cluster|container|infrastructure|data\s+platform|message\s+broker)\s+(?:(?:is|are|was|were)\s+)?(?!not\b)[a-z][\w'-]*\s+(?:of|from)\s+([^;:!?\n.]+?)(?=$|[;:!?\n.])/gi,
  },
  {
    bindAction: false,
    mode: 'open-active-subject',
    pattern: /^([A-Z][a-z0-9'-]*[A-Z][A-Za-z0-9'-]*|[A-Z]{2,}[A-Za-z0-9'-]*)\s+(?!(?:is|are|was|were|does|has|can|could|may|might|must|shall|should|will|would)\b)[a-z][\w'-]*(?:s|es)\s+[^;:!?\n.]+?(?=$|[;:!?\n.])/g,
  },
  {
    mode: 'selection',
    pattern: /\b(?:use[ds]?|using|choose[sn]?|choosing|select(?:s|ed|ing)?|adopt(?:s|ed|ing)?|include(?:s|d|ing)?|leverag(?:e|es|ed|ing)|employ(?:s|ed|ing)?|utiliz(?:e|es|ed|ing))\s+(?!of\b)([^;:!?\n.]+?)(?=$|[;:!?\n.])/gi,
  },
  {
    mode: 'selection',
    pattern: /\b(?:standardiz(?:e|es|ed|ing)|depend(?:s|ed|ing)?|rel(?:y|ies|ied|ying))\s+on\s+([^;:!?\n.]+?)(?=$|[;:!?\n.])/gi,
  },
  {
    bindAction: false,
    mode: 'selection',
    pattern: /^([^;:!?\n.]+?)\s+(?:will\s+be\s+used|is\s+selected)\b[^;:!?\n.]*(?=$|[;:!?\n.])/gi,
  },
  {
    bindAction: false,
    mode: 'runtime',
    pattern: /^([^;:!?\n.]+?)\s+(?:is|are)\s+(?:the\s+)?(?:runtime|data\s+platform)\b[^;:!?\n.]*(?=$|[;:!?\n.])/gi,
  },
  {
    bindAction: false,
    mode: 'selection',
    pattern: /^([^;:!?\n.]+?)\s+(?:is|are)\s+required\b[^;:!?\n.]*(?=$|[;:!?\n.])/gi,
  },
  {
    mode: 'storage',
    pattern: /\b(?:persist(?:s|ed|ing)?|stor(?:e|es|ed|ing)|sav(?:e|es|ed|ing)|writ(?:e|es|ing)|wrote|written)\b[^;:!?\n.]*?\b(?:in|on|with)\s+([^;:!?\n.]+?)(?=$|[;:!?\n.])/gi,
  },
  {
    mode: 'messaging',
    pattern: /\b(?:publish(?:es|ed|ing)?|emit(?:s|ted|ting)?|dispatch(?:es|ed|ing)?|rout(?:e|es|ed|ing)|send(?:s|ing)?|sent|enqueu(?:e|es|ed|ing)|communicat(?:e|es|ed|ing))\b[^;:!?\n.]*?\b(?:to|through|via|in)\s+([^;:!?\n.]+?)(?=$|[;:!?\n.])/gi,
  },
  {
    mode: 'invocation',
    pattern: /\b(?:invok(?:e|es|ed|ing)|call(?:s|ed|ing)?)\s+([^;:!?\n.]+?)(?=$|[;:!?\n.])/gi,
  },
  {
    mode: 'invocation',
    pattern: /\bconnect(?:s|ed|ing)?\b[^;:!?\n.]*?\bto\s+([^;:!?\n.]+?)(?=$|[;:!?\n.])/gi,
  },
  {
    mode: 'implementation',
    pattern: /\bimplement(?:s|ed|ing)?\b[^;:!?\n.]*?\b(?:in|with|using)\s+([^;:!?\n.]+?)(?=$|[;:!?\n.])/gi,
  },
  {
    mode: 'implementation',
    pattern: /\b(?:back(?:s|ed|ing)?|power(?:s|ed|ing)?|build(?:s|ing)?|built)\b[^;:!?\n.]*?\bwith\s+([^;:!?\n.]+?)(?=$|[;:!?\n.])/gi,
  },
  {
    mode: 'implementation',
    pattern: /\bbas(?:e|es|ed|ing)\b[^;:!?\n.]*?\bon\s+([^;:!?\n.]+?)(?=$|[;:!?\n.])/gi,
  },
  {
    mode: 'runtime',
    pattern: /\b(?:run|runs|running|ran|deploy(?:s|ed|ing)?|host(?:s|ed|ing)?)\b[^;:!?\n.]*?\b(?:on|in)\s+([^;:!?\n.]+?)(?=$|[;:!?\n.])/gi,
  },
];
const ARCHITECTURE_ACTIONS = [
  {
    families: ALL_ARCHITECTURE_FAMILIES,
    pattern: /\b(?:use[ds]?|using|choose[sn]?|choosing|select(?:s|ed|ing)?|adopt(?:s|ed|ing)?|include(?:s|d|ing)?|leverag(?:e|es|ed|ing)|employ(?:s|ed|ing)?|utiliz(?:e|es|ed|ing))\b/gi,
  },
  {
    families: ['technology'],
    pattern: /\b(?:standardiz(?:e|es|ed|ing)|depend(?:s|ed|ing)?|rel(?:y|ies|ied|ying)|power(?:s|ed|ing)?|provision(?:s|ed|ing)?|provid(?:e|es|ed|ing)|build(?:s|ing)?|built|bas(?:e|es|ed|ing))\b/gi,
  },
  {
    families: ['messaging', 'technology'],
    pattern: /\b(?:rout(?:e|es|ed|ing)|publish(?:es|ed|ing)?|emit(?:s|ted|ting)?|dispatch(?:es|ed|ing)?|communicat(?:e|es|ed|ing)|produc(?:e|es|ed|ing)|send(?:s|ing)?|sent|carr(?:y|ies|ied|ying)|transport(?:s|ed|ing)?|receiv(?:e|es|ed|ing)|handl(?:e|es|ed|ing)|deliver(?:s|ed|ing)?|flow(?:s|ed|ing)?|buffer(?:s|ed|ing)?|enqueu(?:e|es|ed|ing))\b/gi,
  },
  {
    families: ['file', 'storage', 'technology'],
    pattern: /\b(?:persist(?:s|ed|ing)?|stor(?:e|es|ed|ing)|sav(?:e|es|ed|ing)|writ(?:e|es|ing)|wrote|written|read(?:s|ing)?|retriev(?:e|es|ed|ing)|liv(?:e|es|ed|ing)|hold(?:s|ing)?|held|quer(?:y|ies|ied|ying)|back(?:s|ed|ing)?)\b/gi,
  },
  {
    families: ['endpoint', 'storage', 'technology'],
    pattern: /\b(?:call(?:s|ed|ing)?|invok(?:e|es|ed|ing)|connect(?:s|ed|ing)?|expos(?:e|es|ed|ing))\b/gi,
  },
  {
    families: ['algorithm'],
    pattern: /\b(?:execut(?:e|es|ed|ing)|evaluat(?:e|es|ed|ing))\b/gi,
  },
  {
    families: ['component', 'endpoint'],
    pattern: /\b(?:handl(?:e|es|ed|ing)|process(?:es|ed|ing)?)\b/gi,
  },
  {
    families: ALL_ARCHITECTURE_FAMILIES,
    pattern: /\b(?:add(?:s|ed|ing)?|creat(?:e|es|ed|ing)|implement(?:s|ed|ing)?)\b/gi,
  },
  {
    families: ['component', 'technology'],
    pattern: /\b(?:run|runs|running|ran|deploy(?:s|ed|ing)?|host(?:s|ed|ing)?)\b/gi,
  },
];
const QUALITY_CLAUSE_BOUNDARY = new RegExp(
  '[;:!?\\n]+|\\.(?=\\s|$)|\\b(?:but|however|yet|whereas|although|then|while|subsequently|later)\\b',
  'gi',
);
const QUALITY_COORDINATION_BOUNDARY = /,|\band\b/gi;
const QUALITY_NOUN_SOURCE =
  '(?:performance|latency|throughput|response time|resilience|robustness|reliability|availability|scalability|efficiency|safety|security|usability|fault tolerance)';
const QUALITY_SUBJECT_LIST = new RegExp(
  `^\\s*${QUALITY_NOUN_SOURCE}(?:\\s+and\\s+${QUALITY_NOUN_SOURCE})*\\s*$`,
  'i',
);
const QUALITY_POSTFIX_PREDICATE = new RegExp(
  `^\\s*${QUALITY_NOUN_SOURCE}\\s+(?:is|are|was|were)\\b`,
  'i',
);
const COORDINATED_QUALITY_POSTFIX_NEGATION = new RegExp(
  `^\\s*${QUALITY_NOUN_SOURCE}(?:\\s+and\\s+${QUALITY_NOUN_SOURCE})+\\s+`
  + '(?:(?:is|are|was|were)\\s+(?:explicitly\\s+)?not\\s+'
  + '(?:required|needed|necessary)|(?:is|are|was|were)\\s+unnecessary)\\b',
  'i',
);
const INDEPENDENT_QUALITY_PREDICATE =
  /^\s*(?:(?:(?:the|a|an)\s+)?(?:[\w-]+\s+){0,5})?(?:must|shall|will|should|may|can|could|would|cannot|need\s+not|is|are|was|were)\b/i;
const ARCHITECTURE_CLAUSE_BOUNDARY = new RegExp(
  '[;:!?\\n]+|\\.(?=\\s|$)|\\b(?:but|however|yet|whereas|although|then|while|subsequently|later)\\b',
  'gi',
);
const ARCHITECTURE_AND_BOUNDARY = /\band\b/gi;
const INDEPENDENT_ARCHITECTURE_PREDICATE_AFTER_TERM =
  /^\s*(?:(?:cannot|can\s+not|must|shall|will|should|may|could|would|need\s+not)\b|(?:is|are|was|were)\s+(?:not\b|prohibited\b|forbidden\b|disallowed\b))/i;
const MODAL_NEGATION_BEFORE_ACTION =
  /\b(?:(?:do|does|did|is|are|was|were|must|shall|will|should|may|can|could|would)\s+not|need\s+not|never|without|rather\s+than|not)\s*$/i;
const PASSIVE_NEGATION_BETWEEN =
  /^\s*(?:(?:is|are|was|were|must|shall|will|should|may|can|could|would)\s+not|cannot)(?:\s+\w+ly)?(?:\s+be)?\s*$/i;
const POSTFIX_ARCHITECTURE_NEGATION =
  /^\s*(?:(?:is|are|was|were|must|shall|will|should|may|can|could|would)\s+not(?:\s+\w+ly)?(?:\s+be)?\s+(?:required|used|selected|chosen|adopted)|(?:is|are|was|were)\s+(?:prohibited|forbidden|disallowed))\b/i;
const TERM_LOCAL_ARCHITECTURE_NEGATION_AFTER =
  /^\s*(?:(?:cannot|can\s+not)\s+(?:\w+ly\s+)?(?:be\s+)?(?:required|used|selected|chosen|adopted)|(?:is|are|was|were)\s+(?:not\s+permitted|prohibited|forbidden|disallowed)|name\s+(?:is|was)\s+not\s+specified)\b/i;
const AMBIGUITY_NEGATION =
  /\b(?:(?:do|does|did|is|are|was|were|has|have|had|can|could|may|might|must|shall|should|will|would)\s+not|cannot|never|without|prohibited|forbidden|disallowed)\b/i;
const AMBIGUOUS_PASSIVE_PROVIDER =
  /^.+\s+(?:is|are|was|were)\s+(?!not\b)(?:[\w'-]+\s+){0,2}[\w'-]+\s+by\s+.+$/i;
const AMBIGUOUS_RELATION =
  /^(?:.+\s+(?:is|are|was|were|has|have|had)\s+[\w'-]+(?:\s+[\w'-]+){0,3}|.+\s+[\w'-]+s)\s+(?:upon|of|from)\s+.+$/i;
const AMBIGUOUS_BARE_ACTIVE =
  /^([\w'-]+)\s+([\w'-]+)\s+(\S+)\s+(\S+)$/i;
const AMBIGUITY_DETERMINER =
  /^(?:the|an?|this|that|each|every|exactly|no)$/i;
const AMBIGUITY_FUNCTION_WORD =
  /^(?:and|or|for|to|with|without|by|from|of|upon|in|on|at|as|via|through)$/i;
const AMBIGUITY_LATER_PREDICATE =
  /^(?:is|are|was|were|has|have|had|must|shall|will|should|may|can|could|would)$/i;
const PRODUCT_SUBJECT_CONTINUATION =
  /^(?:actor|requester|user|customer|order|cancellation|reason|outcome|decision|option|review|eligibility|policy|rule|schedule|history|result|request)$/i;
const QUANTIFIED_SET_RELATION =
  /^(?:the|an?|this|that|each|every|their|its|our|your|my)\s+.+\s+(?:has|have|had)\s+(?:one|two|three|some|any|none|all|each|every|\d+)\s+of\s+(?:the|an?|this|that|each|every|their|its|our|your|my)\b/i;
const QUALITY_AFFIRMATIVE_ACTION =
  /\b(?:provide(?:s|d|ing)?|ensure(?:s|d|ing)?|deliver(?:s|ed|ing)?|maintain(?:s|ed|ing)?|improv(?:e|es|ed|ing)|support(?:s|ed|ing)?|be)\b|\b(?:is|are|was|were)\s+(?:(?:explicitly\s+)?required|reliable|secure|scalable|robust|resilient|safe|performant|fast|usable|efficient|intuitive|fault[- ]tolerant)\b/i;
const QUALITY_NEGATION_BEFORE =
  /\b(?:(?:do|does|did|is|are|was|were|must|shall|will|should|may|can|could|would)\s+not|cannot|need\s+not|never|no|unsupported|unapproved)\b|\bwithout\s+(?:requiring|needing|being|providing|ensuring|delivering|maintaining)\b/i;
const QUALITY_NEGATION_AFTER =
  /\b(?:(?:is|are|was|were|must|shall|will|should|may|can|could|would)\s+(?:explicitly\s+)?not\s+(?:(?:a\s+)?(?:goal|requirement|objective|claim)|(?:be\s+)?required|needed|necessary)|cannot\s+(?:be\s+)?(?:required|needed|necessary)|need\s+not\s+be|(?:is|are|was|were|must|shall|will|should|may|can|could|would)\s+(?:\w+ly\s+)?(?:be\s+)?unnecessary)\b/i;
const CANONICAL_REDACTION_MARKER = new RegExp(
  `\\[REDACTED:(?:${CANONICAL_REDACTION_REASONS.join('|')})\\]`,
  'g',
);

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function ownDataProperty(object, key) {
  try {
    const descriptor = Object.getOwnPropertyDescriptor(object, key);
    if (
      descriptor === undefined
      || !Object.hasOwn(descriptor, 'value')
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
  const length = ownDataProperty(value, 'length');
  if (
    !length.valid
    || !Number.isSafeInteger(length.value)
    || length.value < 0
  ) {
    return { valid: false, values: [] };
  }
  const values = [];
  for (let index = 0; index < length.value; index += 1) {
    const item = ownDataProperty(value, String(index));
    if (!item.valid) {
      return { valid: false, values: [] };
    }
    values.push(item.value);
  }
  return { valid: true, values };
}

function closeObject(
  value,
  expected,
  currentPath,
  errors,
  { optional = new Set() } = {},
) {
  if (!isObject(value)) {
    errors.push(`${currentPath} must be an object`);
    return false;
  }
  for (const key of Object.keys(value)) {
    if (!expected.has(key) && !optional.has(key)) {
      errors.push(`${currentPath}.${key} is not allowed`);
    }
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
  const snapshot = ordinaryArraySnapshot(value);
  if (!snapshot.valid) {
    errors.push(`${currentPath} must be an ordinary dense string array`);
    return false;
  }
  if (snapshot.values.length < min) {
    errors.push(`${currentPath} must not be empty`);
  }
  snapshot.values.forEach(
    (item, index) => nonempty(item, `${currentPath}[${index}]`, errors),
  );
  return snapshot.values.every(
    (item) => typeof item === 'string' && item.trim() !== '',
  );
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
    if (!QUALITY_ATTRIBUTES.has(value.attribute)) {
      errors.push(`${currentPath}.attribute is invalid`);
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
    const snapshot = ordinaryArraySnapshot(value);
    if (!snapshot.valid) return;
    snapshot.values.forEach(
      (item, index) => walkStrings(item, visit, `${currentPath}[${index}]`),
    );
    return;
  }
  if (isObject(value)) {
    for (const [key, item] of Object.entries(value)) {
      walkStrings(item, visit, `${currentPath}.${key}`);
    }
  }
}

function normalizeSemanticClause(clause) {
  return semanticClassifierText(clause)
    .normalize('NFKC')
    .trim()
    .replace(/\s+/g, ' ');
}

function declarationKey(path, clause) {
  return `${path}\u0000${normalizeSemanticClause(clause)}`;
}

function validatedProductBehaviorClauses(document, errors) {
  if (!Object.hasOwn(document, 'semantic_declarations')) return new Set();
  const declarations = arrayOf(
    document.semantic_declarations,
    '$.semantic_declarations',
    errors,
    (value, currentPath, declarationErrors) => {
      const isExactClauseDeclaration = (
        isObject(value)
        && Object.hasOwn(value, 'clause')
      );
      if (
        !closeObject(
          value,
          isExactClauseDeclaration
            ? SEMANTIC_DECLARATION_KEYS
            : LEGACY_SEMANTIC_DECLARATION_KEYS,
          currentPath,
          declarationErrors,
        )
      ) {
        return;
      }
      nonempty(value.path, `${currentPath}.path`, declarationErrors);
      if (isExactClauseDeclaration) {
        nonempty(value.clause, `${currentPath}.clause`, declarationErrors);
      }
      if (
        typeof value.path !== 'string'
        || !PRODUCT_BEHAVIOR_DECLARABLE_PATH.test(value.path)
      ) {
        declarationErrors.push(
          `${currentPath}.path is not a declarable semantic text path`,
        );
      }
      if (value.classification !== 'product_behavior') {
        declarationErrors.push(
          `${currentPath}.classification must be product_behavior`,
        );
      }
      if (value.source_state !== 'approved') {
        declarationErrors.push(
          `${currentPath}.source_state must be approved`,
        );
      }
      if (!isExactClauseDeclaration) {
        stringArray(
          value.source_refs,
          `${currentPath}.source_refs`,
          declarationErrors,
          { min: 1 },
        );
      }
    },
    { min: 1 },
  );
  const availableTextByPath = new Map();
  walkStrings(document, (text, currentPath) => {
    if (PRODUCT_BEHAVIOR_DECLARABLE_PATH.test(currentPath)) {
      availableTextByPath.set(currentPath, text);
    }
  });
  const approvedClauseKeys = new Set();
  const seenExactKeys = new Set();
  const legacyPathCounts = new Map();
  for (const declaration of declarations) {
    if (
      isObject(declaration)
      && typeof declaration.path === 'string'
      && !Object.hasOwn(declaration, 'clause')
    ) {
      legacyPathCounts.set(
        declaration.path,
        (legacyPathCounts.get(declaration.path) ?? 0) + 1,
      );
    }
  }
  declarations.forEach((declaration, index) => {
    if (!isObject(declaration) || typeof declaration.path !== 'string') return;
    const currentPath = `$.semantic_declarations[${index}]`;
    const availableText = availableTextByPath.get(declaration.path);
    const exactClauseDeclaration = Object.hasOwn(declaration, 'clause');
    if (
      PRODUCT_BEHAVIOR_DECLARABLE_PATH.test(declaration.path)
      && declaration.classification === 'product_behavior'
      && declaration.source_state === 'approved'
    ) {
      if (
        exactClauseDeclaration
        && typeof declaration.clause === 'string'
        && declaration.clause.trim() !== ''
      ) {
        const key = declarationKey(declaration.path, declaration.clause);
        if (seenExactKeys.has(key)) {
          errors.push(`${currentPath} duplicates an exact semantic declaration`);
          return;
        }
        seenExactKeys.add(key);
        if (availableText === undefined) return;
        const availableClauses = new Set(
          splitArchitectureClauses(
            semanticClassifierText(availableText),
          ).map(normalizeSemanticClause),
        );
        if (availableClauses.has(normalizeSemanticClause(declaration.clause))) {
          approvedClauseKeys.add(key);
        }
        return;
      }
      const refs = ordinaryArraySnapshot(declaration.source_refs);
      if (
        !exactClauseDeclaration
        && refs.valid
        && refs.values.length > 0
        && refs.values.every(
          (item) => typeof item === 'string' && item.trim() !== '',
        )
        && legacyPathCounts.get(declaration.path) === 1
        && availableText !== undefined
      ) {
        const clauses = splitArchitectureClauses(
          semanticClassifierText(availableText),
        );
        if (clauses.length === 1) {
          approvedClauseKeys.add(
            declarationKey(declaration.path, clauses[0]),
          );
        }
      }
    }
  });
  return approvedClauseKeys;
}

function qualityCriterionMatches(requirement, quality) {
  const constraints = ordinaryArraySnapshot(requirement?.constraints);
  if (!constraints.valid) return false;
  return constraints.values.some(
    (constraint) => (
      isObject(constraint)
      && constraint.kind === 'quality'
      && typeof constraint.attribute === 'string'
      && quality.attributes.has(constraint.attribute)
      && QUALITY_CONSTRAINT_KEYS.size === Object.keys(constraint).length
      && [...QUALITY_CONSTRAINT_KEYS].every(
        (key) => Object.hasOwn(constraint, key),
      )
    ),
  );
}

function splitSemanticClauses(text) {
  return text
    .split(QUALITY_CLAUSE_BOUNDARY)
    .map((clause) => clause.trim())
    .filter((clause) => clause !== '')
    .flatMap(splitIndependentQualityConjunctions);
}

function splitIndependentQualityConjunctions(clause) {
  const boundaries = [...clause.matchAll(
    new RegExp(
      QUALITY_COORDINATION_BOUNDARY.source,
      QUALITY_COORDINATION_BOUNDARY.flags,
    ),
  )];
  if (boundaries.length === 0) return [clause];
  const clauses = [];
  let clauseStart = 0;
  boundaries.forEach((boundary, index) => {
    const conjunctStart = boundary.index + boundary[0].length;
    const conjunctEnd = boundaries[index + 1]?.index ?? clause.length;
    const left = clause.slice(clauseStart, boundary.index);
    const conjunct = clause.slice(conjunctStart, conjunctEnd);
    if (
      (
        QUALITY_SUBJECT_LIST.test(left)
        && QUALITY_POSTFIX_PREDICATE.test(conjunct)
      )
      || !INDEPENDENT_QUALITY_PREDICATE.test(conjunct)
    ) {
      return;
    }
    clauses.push(left.trim());
    clauseStart = conjunctStart;
  });
  clauses.push(clause.slice(clauseStart).trim());
  return clauses.filter((item) => item !== '');
}

function splitArchitectureClauses(text, productBehaviorDeclared = false) {
  return text
    .split(ARCHITECTURE_CLAUSE_BOUNDARY)
    .map((clause) => clause.trim())
    .filter((clause) => clause !== '')
    .flatMap(
      (clause) => splitPredicateBearingArchitectureConjunctions(
        clause,
        productBehaviorDeclared,
      ),
    );
}

function collectArchitectureActions(clause) {
  return ARCHITECTURE_ACTIONS.flatMap(({ families, pattern }) => (
    [...clause.matchAll(new RegExp(pattern.source, pattern.flags))]
      .map((match) => ({
        end: match.index + match[0].length,
        families,
        index: match.index,
        text: match[0],
      }))
  ));
}

function collectArchitectureTerms(clause, productBehaviorDeclared = false) {
  const lexicalTerms = ARCHITECTURE_TERMS.flatMap(({
    direct,
    family,
    pattern,
  }) => (
    [...clause.matchAll(new RegExp(pattern.source, pattern.flags))]
      .map((match) => ({
        direct: direct === true || (direct instanceof RegExp && direct.test(match[0])),
        end: match.index + match[0].length,
        family,
        index: match.index,
        text: match[0],
      }))
  ));
  const structuralTerms = STRUCTURAL_TECHNOLOGY_TARGETS.flatMap(({
    bindAction = true,
    mode,
    pattern,
  }) => (
    [...clause.matchAll(new RegExp(pattern.source, pattern.flags))]
      .flatMap((match) => {
        const target = match[1];
        if (!technologyTargetIsExplicit(
          target,
          match[0],
          mode,
          clause,
          match.index,
          productBehaviorDeclared,
        )) {
          return [];
        }
        const core = structuralTargetCore(target);
        const targetOffset = match[0].lastIndexOf(target);
        const coreOffset = target.indexOf(core);
        const index = match.index + targetOffset + Math.max(coreOffset, 0);
        return [{
          ...(bindAction ? { actionIndex: match.index } : {}),
          direct: false,
          end: index + core.length,
          family: 'technology',
          index,
          text: core,
        }];
      })
  ));
  const unique = new Map();
  for (const term of [...lexicalTerms, ...structuralTerms]) {
    unique.set(
      `${term.index}:${term.end}:${term.family}`,
      term,
    );
  }
  return [...unique.values()];
}

function structuralTargetCore(target) {
  return target
    .trim()
    .replace(/^["'`([{<]+|["'`\])}>]+$/g, '')
    .split(
      /\s+\b(?:as|for|with|using|via|through)\b\s+|\s+(?=(?:(?:is|are|was|were)\s+(?:not\b|prohibited\b|forbidden\b|disallowed\b)|(?:must|shall|will|should|may|can|could|would)\s+not\b))/i,
      1,
    )[0]
    .trim();
}

function structuralActionHasFiniteSubject(clause, structureIndex) {
  const prefix = clause.slice(0, structureIndex).trim();
  return /^(?:the|an?|this|that|each|every)\s+[\w'-]+(?:\s+[\w'-]+){0,3}$/i.test(
    prefix,
  );
}

function structuralTargetHasTechnologyRole(target) {
  return /\b(?:runtime|platform|database|queue|service|framework|library|engine|broker|store|cluster|container|infrastructure)\b/i.test(
    target,
  );
}

function structuralTargetIsProductLanguage(
  target,
  mode,
  clause,
  structureIndex,
  productBehaviorDeclared,
) {
  const normalized = target
    .trim()
    .replace(/^["'`([{<]+|["'`\])}>]+$/g, '')
    .trim();
  if (
    /^(?:(?:architecture|implementation)(?:\s+or\s+(?:architecture|implementation))?)\s+(?:choices?|details?|mechanisms?)(?:\s+(?:is|are)\s+outside\b.*)?$/i.test(
      normalized,
    )
  ) {
    return true;
  }
  if (
    mode === 'selection'
    && /^(?:an?|the|one|two|\d+)?\s*files?\s+(?:for|to)\s+upload\b/i.test(
      normalized,
    )
  ) {
    return true;
  }
  if (
    mode === 'invocation'
    && structuralActionHasFiniteSubject(clause, structureIndex)
    && !structuralTargetHasTechnologyRole(normalized)
  ) {
    return true;
  }
  if (
    mode === 'selection'
    && structuralActionHasFiniteSubject(clause, structureIndex)
    && !structuralTargetHasTechnologyRole(normalized)
    && productBehaviorDeclared
  ) {
    return true;
  }
  if (
    mode === 'selection'
    && /^(?:an?|the)\s+/i.test(normalized)
    && !structuralTargetHasTechnologyRole(normalized)
  ) {
    return true;
  }
  const core = structuralTargetCore(normalized);
  if (core === '') return true;
  const productWords =
    /\b(?:actor|requester|user|customer|order|cancellation|reason|outcome|decision|option|review|eligibility|policy|rule|schedule|history|result|request|support agent)\b/i;
  if (!productWords.test(core)) return false;
  if (mode === 'storage') {
    return /\b(?:order|cancellation|reason|outcome|decision|history|request)\b/i.test(
      core,
    );
  }
  if (mode === 'messaging') {
    return /\b(?:actor|requester|user|customer|result|outcome|decision)\b/i.test(
      core,
    );
  }
  if (mode === 'implementation') {
    return /\b(?:cancellation|reason|outcome|decision|policy|rule)\b/i.test(core);
  }
  if (mode === 'runtime') {
    return /\b(?:cancellation|review|eligibility|schedule)\b/i.test(core);
  }
  return true;
}

function technologyTargetIsExplicit(
  target,
  _matchedStructure,
  mode,
  clause,
  structureIndex,
  productBehaviorDeclared = false,
) {
  if (/^technology-(?:agent|passive|role)$/.test(mode)) {
    return structuralTargetCore(target) !== '';
  }
  if (/^open-/.test(mode)) {
    if (
      /\b(?:(?:do|does|did|is|are|was|were|can|could|may|might|must|shall|should|will|would)\s+not|cannot|never|prohibited|forbidden|disallowed)\b/i.test(
        clause,
      )
    ) {
      return false;
    }
    if (
      mode === 'open-passive-provider'
      && /^(?:the|an?|this|that|each|every|their|its|our|your|my)\s+/i.test(
        target.trim(),
      )
      && !structuralTargetHasTechnologyRole(target)
    ) {
      return false;
    }
    if (mode === 'open-active-subject' && productBehaviorDeclared) {
      return false;
    }
    return structuralTargetCore(target) !== '';
  }
  return !structuralTargetIsProductLanguage(
    target,
    mode,
    clause,
    structureIndex,
    productBehaviorDeclared,
  );
}

function conjunctHasIndependentArchitecturePredicate(
  conjunct,
  productBehaviorDeclared,
) {
  if (clauseHasUnresolvedSemanticAmbiguity(conjunct, '$')) return true;
  const terms = collectArchitectureTerms(conjunct, productBehaviorDeclared);
  if (terms.length === 0) return false;
  const actions = collectArchitectureActions(conjunct);
  if (terms.some((term) => actions.some(
    (action) => action.families.includes(term.family),
  ))) {
    return true;
  }
  return terms.some((term) => (
    INDEPENDENT_ARCHITECTURE_PREDICATE_AFTER_TERM.test(
      conjunct.slice(term.end),
    )
  ));
}

function splitPredicateBearingArchitectureConjunctions(
  clause,
  productBehaviorDeclared,
) {
  const boundaries = [...clause.matchAll(
    new RegExp(
      ARCHITECTURE_AND_BOUNDARY.source,
      ARCHITECTURE_AND_BOUNDARY.flags,
    ),
  )];
  if (boundaries.length === 0) return [clause];
  const clauses = [];
  let clauseStart = 0;
  boundaries.forEach((boundary, index) => {
    const conjunctStart = boundary.index + boundary[0].length;
    const conjunctEnd = boundaries[index + 1]?.index ?? clause.length;
    if (!conjunctHasIndependentArchitecturePredicate(
      clause.slice(conjunctStart, conjunctEnd),
      productBehaviorDeclared,
    )) {
      return;
    }
    clauses.push(clause.slice(clauseStart, boundary.index).trim());
    clauseStart = conjunctStart;
  });
  clauses.push(clause.slice(clauseStart).trim());
  return clauses.filter((item) => item !== '');
}

function spanDistance(left, right) {
  if (left.end < right.index) return right.index - left.end;
  if (right.end < left.index) return left.index - right.end;
  return 0;
}

function nearestCompatibleAction(term, actions) {
  const compatible = actions
    .filter((action) => action.families.includes(term.family))
  if (Number.isInteger(term.actionIndex)) {
    const originating = compatible.find(
      (action) => action.index === term.actionIndex,
    );
    if (originating !== undefined) return originating;
  }
  return compatible.sort((left, right) => (
      spanDistance(left, term) - spanDistance(right, term)
      || left.index - right.index
    ))[0];
}

function fileTermIsProductInput(clause, term, actions) {
  if (term.family !== 'file') return false;
  const termAndTail = clause.slice(term.index);
  if (
    !(
      /^files?\s+(?:for|to)\s+upload\b/i.test(termAndTail)
      || /^files?\s+attachments?\b/i.test(termAndTail)
      || /^files?\s+labels?\b/i.test(termAndTail)
    )
  ) {
    return false;
  }
  const persistsState = /\b(?:state|data|outcomes?)\b/i.test(clause)
    && actions.some(
      (action) => (
        action.families.includes('file')
        && /\b(?:persist|store|save|write|wrote|written|read)/i.test(action.text)
      ),
    );
  return !persistsState;
}

function messagingTermIsProductValue(clause, term) {
  return (
    term.family === 'messaging'
    && /^queues?$/i.test(term.text)
    && /^queues?\s+(?:position|rank|number)\b/i.test(
      clause.slice(term.index),
    )
  );
}

function architectureTermIsPreciseReference(clause, term) {
  const termAndTail = clause.slice(term.index);
  return (
    (
      term.family === 'messaging'
      && /^queues?$/i.test(term.text)
      && /^queues?\s+wait\s+time\b/i.test(termAndTail)
    )
    || (
      term.family === 'storage'
      && /^databases?$/i.test(term.text)
      && /^databases?\s+policy\s+is\s+outside\b/i.test(termAndTail)
    )
    || (
      term.family === 'endpoint'
      && /^apis?$/i.test(term.text)
      && /^apis?\s+documentation\s+is\s+a\s+source\s+reference\b/i.test(
        termAndTail,
      )
    )
  );
}

function architecturePairIsNegative(clause, term, action) {
  const pairStart = Math.min(term.index, action.index);
  const pairEnd = Math.max(term.end, action.end);
  if (MODAL_NEGATION_BEFORE_ACTION.test(clause.slice(0, action.index))) {
    return true;
  }
  if (
    term.index < action.index
    && PASSIVE_NEGATION_BETWEEN.test(
      clause.slice(term.end, action.index),
    )
  ) {
    return true;
  }
  if (
    action.index < term.index
    && POSTFIX_ARCHITECTURE_NEGATION.test(clause.slice(pairEnd))
  ) {
    return true;
  }
  return (
    pairStart === term.index
    && /^\s*no\b/i.test(clause)
  );
}

function architectureTermIsNegative(clause, term, action) {
  const before = clause.slice(0, term.index);
  const after = clause.slice(term.end);
  if (/\b(?:no|not|without|avoid|exclude)\s*$/i.test(before)) return true;
  if (
    /\b(?:prohibited|forbidden|disallowed)\s+from\s+[\w'-]+\s+as\s+(?:the\s+)?$/i.test(
      before,
    )
  ) {
    return true;
  }
  if (TERM_LOCAL_ARCHITECTURE_NEGATION_AFTER.test(after)) return true;
  return action !== undefined
    && architecturePairIsNegative(clause, term, action);
}

function clauseHasAffirmativeImplementationChoice(
  clause,
  productBehaviorDeclared,
) {
  const actions = collectArchitectureActions(clause);
  return collectArchitectureTerms(clause, productBehaviorDeclared).some((term) => {
    if (fileTermIsProductInput(clause, term, actions)) return false;
    if (messagingTermIsProductValue(clause, term)) return false;
    if (architectureTermIsPreciseReference(clause, term)) return false;
    const action = nearestCompatibleAction(term, actions);
    return !architectureTermIsNegative(clause, term, action);
  });
}

function clauseContainsQualityLanguage(clause) {
  return QUALITY_CLAIMS.some(({ pattern }) => pattern.test(clause));
}

function clauseIsDeterminerBoundedProductPassive(clause) {
  const match = clause.match(
    /^((?:the|an?|this|that|each|every|their|its|our|your|my)\s+.+?)\s+(?:is|are|was|were)\s+(?!not\b)(?:[\w'-]+\s+){0,2}[\w'-]+\s+by\s+((?:the|an?|this|that|each|every|their|its|our|your|my)\s+.+)$/i,
  );
  return match !== null
    && !structuralTargetHasTechnologyRole(match[1]);
}

function clauseHasAmbiguousBareActive(clause) {
  const match = clause.match(AMBIGUOUS_BARE_ACTIVE);
  if (match === null) return false;
  const [, first, second, third] = match;
  return !AMBIGUITY_DETERMINER.test(first)
    && !/ing$/i.test(first)
    && !AMBIGUITY_FUNCTION_WORD.test(second)
    && !PRODUCT_SUBJECT_CONTINUATION.test(second)
    && !AMBIGUITY_LATER_PREDICATE.test(third);
}

function clauseHasUnresolvedSemanticAmbiguity(clause, currentPath) {
  const normalizedClause = clause.trim();
  if (AMBIGUITY_NEGATION.test(normalizedClause)) return false;
  if (
    currentPath.startsWith('$.blocking_questions[')
    && /^(?:who|what|when|where|why|how|which)\b/i.test(normalizedClause)
  ) {
    return false;
  }
  if (
    /^(?:allow|use|choose|select|include)\s+(?:an?|the)\b/i.test(
      normalizedClause,
    )
  ) {
    return false;
  }
  if (/^(?:define|describe|document)\s+(?:an?|the)\b/i.test(normalizedClause)) {
    return false;
  }
  if (clauseContainsQualityLanguage(normalizedClause)) return false;
  if (clauseIsDeterminerBoundedProductPassive(normalizedClause)) return false;
  if (QUANTIFIED_SET_RELATION.test(normalizedClause)) return false;
  return (
    AMBIGUOUS_PASSIVE_PROVIDER.test(normalizedClause)
    || AMBIGUOUS_RELATION.test(normalizedClause)
    || clauseHasAmbiguousBareActive(normalizedClause)
  );
}

function affirmativeImplementationMatches(
  text,
  productBehaviorDeclared = () => false,
  currentPath = '$',
) {
  return splitArchitectureClauses(text)
    .filter(
      (clause) => {
        const declared = productBehaviorDeclared(clause);
        return (
          clauseHasAffirmativeImplementationChoice(clause, declared)
          || (
            !declared
            && clauseHasUnresolvedSemanticAmbiguity(clause, currentPath)
          )
        );
      },
    );
}

function semanticClassifierText(text) {
  return text.replace(CANONICAL_REDACTION_MARKER, ' REDACTED ');
}

function qualityClaimIsNegative(clause, currentPath, match) {
  if (
    currentPath.startsWith('$.non_goals[')
    && !QUALITY_AFFIRMATIVE_ACTION.test(clause)
  ) {
    return true;
  }
  const before = clause.slice(0, match.index);
  const after = clause.slice(match.index + match[0].length);
  return (
    COORDINATED_QUALITY_POSTFIX_NEGATION.test(clause)
    ||
    (
      (
        /^\s*define\b/i.test(clause)
        && /\bmeasur\w*\b/i.test(clause)
      )
      || (
        /^\s*establish\b/i.test(clause)
        && /\b(?:objective|attribute|target|outcomes?)\b/i.test(clause)
      )
    )
    ||
    QUALITY_NEGATION_BEFORE.test(before)
    || QUALITY_NEGATION_AFTER.test(after)
  );
}

function measurableQualityQuestion(text) {
  if (typeof text !== 'string') return false;
  const semanticText = semanticClassifierText(text);
  if (/\bnumeric\s+threshold\b/i.test(semanticText)) return true;
  return [
    /\bthreshold\b/i,
    /\boperator\b/i,
    /\bunit\b/i,
    /\bload\b/i,
    /\bpopulation\b/i,
    /\bpercentile\b/i,
    /\bmeasurement\s+window\b/i,
  ].every((pattern) => pattern.test(semanticText));
}

function authorizedQualityQuestionPaths(document) {
  const requirements = ordinaryArraySnapshot(document.requirements);
  const assumptions = ordinaryArraySnapshot(document.assumptions);
  const questions = ordinaryArraySnapshot(document.blocking_questions);
  if (!requirements.valid || !assumptions.valid || !questions.valid) {
    return new Set();
  }
  const blockingIds = new Set([
    ...requirements.values,
    ...assumptions.values,
  ].filter(
    (node) => (
      isObject(node)
      && node.blocking === true
      && (
        typeof node.requirement_id === 'string'
        || typeof node.assumption_id === 'string'
      )
    ),
  ).map((node) => node.requirement_id ?? node.assumption_id));
  return new Set(questions.values.flatMap((question, index) => {
    if (!isObject(question) || !measurableQualityQuestion(question.question)) {
      return [];
    }
    const resolves = ordinaryArraySnapshot(question.resolves);
    if (
      !resolves.valid
      || !resolves.values.some((id) => blockingIds.has(id))
    ) {
      return [];
    }
    return [`$.blocking_questions[${index}].question`];
  }));
}

function validateSemanticText(document, errors) {
  const requirementSnapshot = ordinaryArraySnapshot(document.requirements);
  const requirements = requirementSnapshot.valid
    ? requirementSnapshot.values.filter(isObject)
    : [];
  const requirementByPath = new Map(
    (requirementSnapshot.valid ? requirementSnapshot.values : [])
      .map((requirement, index) => [
        `$.requirements[${index}]`,
        requirement,
      ])
      .filter(([, requirement]) => isObject(requirement)),
  );
  const authorizedQuestionPaths = authorizedQualityQuestionPaths(document);
  const productBehaviorClauses =
    validatedProductBehaviorClauses(document, errors);
  walkStrings(document, (text, currentPath) => {
    if (sanitizeStream(text).value !== text) {
      errors.push(`${currentPath} contains an unsanitized secret`);
    }
    if (
      /\.source_refs\[\d+\]$/.test(currentPath)
      || /^\$\.terminology\[\d+\]\.term$/.test(currentPath)
      || currentPath.startsWith('$.semantic_declarations[')
    ) {
      return;
    }
    const semanticText = semanticClassifierText(text);
    if (
      affirmativeImplementationMatches(
        semanticText,
        (clause) => productBehaviorClauses.has(
          declarationKey(currentPath, clause),
        ),
        currentPath,
      ).length > 0
    ) {
      errors.push(`${currentPath} contains an architecture or implementation choice`);
    }
    for (const clause of splitSemanticClauses(semanticText)) {
      for (const quality of QUALITY_CLAIMS) {
        const matcher = new RegExp(
          quality.pattern.source,
          quality.pattern.flags.includes('g')
            ? quality.pattern.flags
            : `${quality.pattern.flags}g`,
        );
        for (const match of clause.matchAll(matcher)) {
          if (authorizedQuestionPaths.has(currentPath)) continue;
          if (qualityClaimIsNegative(clause, currentPath, match)) continue;
          const requirementEntry = [...requirementByPath.entries()].find(
            ([prefix]) => currentPath.startsWith(prefix),
          );
          const requirement = requirementEntry?.[1] ?? requirements[0];
          if (qualityCriterionMatches(requirement, quality)) {
            continue;
          }
          errors.push(`${currentPath} uses unmeasured quality ${quality.name}`);
          break;
        }
      }
    }
  });
}

function validateRequirementsUnsafe(document) {
  const errors = [];
  if (
    !closeObject(
      document,
      ROOT_KEYS,
      '$',
      errors,
      { optional: OPTIONAL_ROOT_KEYS },
    )
  ) {
    return errors;
  }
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
  const requirementSnapshot = ordinaryArraySnapshot(document.requirements);
  const assumptionSnapshot = ordinaryArraySnapshot(document.assumptions);
  const questionSnapshot = ordinaryArraySnapshot(document.blocking_questions);
  if (!requirementSnapshot.valid || !questionSnapshot.valid) {
    return errors;
  }
  if (requirementSnapshot.values.length !== 1) {
    errors.push('$.requirements must contain exactly one requirement');
  }
  const requirementIds = requirementSnapshot.values
    .filter(isObject)
    .map((item) => item.requirement_id)
    .filter((item) => typeof item === 'string');
  const duplicates = requirementIds.filter(
    (id, index) => requirementIds.indexOf(id) !== index,
  );
  if (duplicates.length > 0) errors.push('$.requirements has duplicate requirement_id');
  if (assumptionSnapshot.valid) {
    const assumptionIds = assumptionSnapshot.values
      .filter(isObject)
      .map((item) => item.assumption_id)
      .filter((item) => typeof item === 'string');
    if (new Set(assumptionIds).size !== assumptionIds.length) {
      errors.push('$.assumptions has duplicate assumption_id');
    }
  }
  const questionIds = questionSnapshot.values
    .filter(isObject)
    .map((item) => item.question_id)
    .filter((item) => typeof item === 'string');
  if (new Set(questionIds).size !== questionIds.length) {
    errors.push('$.blocking_questions has duplicate question_id');
  }
  const assumptionIds = assumptionSnapshot.valid
    ? assumptionSnapshot.values
      .filter(isObject)
      .map((item) => item.assumption_id)
      .filter((item) => typeof item === 'string')
    : [];
  const idSet = new Set([...requirementIds, ...assumptionIds]);
  questionSnapshot.values.forEach((question, index) => {
    if (!isObject(question)) return;
    const resolves = ordinaryArraySnapshot(question.resolves);
    if (!resolves.valid) return;
    resolves.values.forEach((id) => {
      if (!idSet.has(id)) {
        errors.push(`$.blocking_questions[${index}].resolves references unknown blocking node`);
      }
    });
  });
  validateSemanticText(document, errors);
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
