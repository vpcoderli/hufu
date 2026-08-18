import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import Ajv2020 from 'ajv/dist/2020.js';

import { validateRequirements } from '../../lib/requirements.mjs';
import {
  catalogEntry,
  requirementsDocument,
} from '../helpers/requirements-v38.mjs';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));
const schema = JSON.parse(await readFile(path.join(
  packageRoot,
  'schemas/requirements.schema.json',
)));
const validateSchema = new Ajv2020({
  allErrors: true,
  strict: false,
}).compile(schema);

function caseWith(name, expected, mutate = () => {}) {
  const document = requirementsDocument({
    includeQuality: true,
    includeUncertainty: true,
  });
  mutate(document);
  return { document, expected, name };
}

function assertParity({ document, expected, name }) {
  assert.equal(validateSchema(document), expected, `schema:${name}`);
  assert.equal(
    validateRequirements(document).length === 0,
    expected,
    `runtime:${name}:${validateRequirements(document).join('|')}`,
  );
}

test('Draft 2020-12 Schema and runtime agree on schema 3.7 local structure', () => {
  const cases = [
    caseWith('canonical', true),
    caseWith('machine schema v1', false, (d) => { d.schema_version = '1.0'; }),
    caseWith('machine schema v31', false, (d) => { d.schema_version = '3.1'; }),
    caseWith('machine schema v32', false, (d) => { d.schema_version = '3.2'; }),
    caseWith('closed root', false, (d) => { d.extra = true; }),
    caseWith('non-goals required', false, (d) => { d.non_goals = []; }),
    caseWith('closed requirement', false, (d) => {
      d.requirements[0].api = '/cancel';
    }),
    caseWith('closed frame', false, (d) => {
      d.goals[0].display_text = 'goal';
    }),
    caseWith('classification required', false, (d) => {
      delete d.goals[0].semantic_classification;
    }),
    caseWith('classification local', false, (d) => {
      d.requirements[0].actor.semantic_classification = 'outcome';
    }),
    caseWith('prose cannot replace frame', false, (d) => {
      d.requirements[0].statement = 'The system reports a result';
    }),
    caseWith('requirement ID exact', false, (d) => {
      d.requirements[0].requirement_id = 'REQ-AWS3-001';
    }),
    caseWith('assumption ID exact', false, (d) => {
      d.assumptions['ASM-ORD-0001'] = d.assumptions['ASM-ORD-001'];
      delete d.assumptions['ASM-ORD-001'];
    }),
    caseWith('question ID ASCII', false, (d) => {
      d.blocking_questions['BQ-ＯＲＤ-001'] =
        d.blocking_questions['BQ-ORD-001'];
      delete d.blocking_questions['BQ-ORD-001'];
    }),
    caseWith('acceptance required', false, (d) => {
      d.requirements[0].acceptance = [];
    }),
    caseWith('exactly one requirement', false, (d) => {
      d.requirements.push(structuredClone(d.requirements[0]));
    }),
    caseWith('quality is required', false, (d) => {
      delete d.requirements[0].quality;
    }),
    caseWith('quality locally complete', false, (d) => {
      delete d.requirements[0].quality.measurement;
    }),
    caseWith('legacy quality constraint rejected', false, (d) => {
      d.requirements[0].constraints.push({
        kind: 'quality',
        attribute: 'response_time',
      });
    }),
    caseWith('opaque concept ID', false, (d) => {
      d.goals[0].object = 'two_words';
    }),
    caseWith('concept reference is one ID', false, (d) => {
      d.goals[0].object = { concept_id: 'OUT-000001' };
    }),
    caseWith('source state closed', false, (d) => {
      d.requirements[0].statement.source_state = 'guessed';
    }),
    caseWith('source ref closed', false, (d) => {
      d.goals[0].source_refs[0].label = 'goal';
    }),
    caseWith('qualifier union closed', false, (d) => {
      d.goals[0].qualifiers = [{ qualifier_kind: 'if', value: true }];
    }),
  ];
  cases.forEach(assertParity);
});

test('Schema and runtime share local classification, predicate, and source rules', () => {
  const cases = [
    ['goal classification', (d) => {
      d.goals[0].semantic_classification = 'actor';
    }],
    ['non-goal polarity', (d) => {
      d.non_goals[0].predicate.polarity = 'positive';
    }],
    ['definition predicate', (d) => {
      d.terminology['TRM-000001'].definition.predicate.lemma = 'reports';
    }],
    ['assumption source', (d) => {
      d.assumptions['ASM-ORD-001'].statement.source_state = 'approved';
    }],
    ['actor predicate', (d) => {
      d.requirements[0].actor.predicate.lemma = 'initiates';
    }],
    ['acceptance predicate', (d) => {
      d.requirements[0].acceptance[0].then.predicate.lemma = 'initiates';
    }],
  ];
  for (const [name, mutate] of cases) {
    assertParity(caseWith(name, false, mutate));
  }
});

test('Schema and runtime share the closed quality attribute enum', () => {
  const attributes = [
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
  ];
  for (const attribute of attributes) {
    const value = requirementsDocument({ includeQuality: true });
    value.requirements[0].quality.attribute = attribute;
    assertParity({ document: value, expected: true, name: attribute });
  }
  const invalid = requirementsDocument({ includeQuality: true });
  invalid.requirements[0].quality.attribute = 'excellent';
  assertParity({ document: invalid, expected: false, name: 'excellent' });
});

test('embedded relation operands have serialized parity with catalog resolution', () => {
  const condition = requirementsDocument({ includeQuality: true });
  condition.goals[0].qualifiers = [{
    qualifier_kind: 'condition',
    relation: 'unless',
    condition: {
      subject: 'STA-000001',
      operator: 'is_not',
      object: 'STA-000004',
    },
  }];
  assertParity({ document: condition, expected: true, name: 'condition' });

  const temporal = requirementsDocument({ includeQuality: true });
  temporal.goals[0].qualifiers = [{
    qualifier_kind: 'temporal',
    relation: 'until',
    event: 'EVT-000001',
  }];
  assertParity({ document: temporal, expected: true, name: 'temporal' });

  const reference = requirementsDocument();
  reference.goals[0].qualifiers = [{
    qualifier_kind: 'condition_ref',
    reference: 'REQ-ORD-999',
  }];
  assertParity({ document: reference, expected: false, name: 'legacy-ref' });
});

test('well-shaped graph errors are intentionally runtime-only', () => {
  const dangling = requirementsDocument();
  dangling.goals[0].subject = 'RQS-999999';
  assert.equal(validateSchema(dangling), true);
  assert.match(validateRequirements(dangling).join('\n'), /catalog/i);

  const wrongKind = requirementsDocument();
  wrongKind.goals[0].subject = 'OUT-000001';
  assert.equal(validateSchema(wrongKind), true);
  assert.match(validateRequirements(wrongKind).join('\n'), /subject.*request/i);

  const orphan = requirementsDocument();
  orphan.concept_catalog['MET-000099'] =
    catalogEntry('metric', ['orphan', 'metric']);
  assert.equal(validateSchema(orphan), true);
  assert.match(validateRequirements(orphan).join('\n'), /unused/i);
});

test('runtime alone fails closed for hostile JavaScript containers', () => {
  const sparse = requirementsDocument();
  sparse.goals = new Array(1);
  assert.notDeepEqual(validateRequirements(sparse), []);

  const accessor = requirementsDocument();
  Object.defineProperty(accessor, 'goals', {
    enumerable: true,
    get() {
      throw new Error('must not escape');
    },
  });
  assert.deepEqual(validateRequirements(accessor), [
    '$ could not be safely inspected',
  ]);

  const custom = requirementsDocument();
  Object.setPrototypeOf(custom.concept_catalog['OUT-000001'], null);
  assert.notDeepEqual(validateRequirements(custom), []);
});
