import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import Ajv2020 from 'ajv/dist/2020.js';

import { projectRegisteredArtifact } from '../../lib/artifact-catalog.mjs';
import {
  incrementDesignMachine,
  incrementIntentMachine,
  registeredFixture,
} from '../helpers/artifact-catalog-fixtures.mjs';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));

async function compile(name) {
  const schema = JSON.parse(await readFile(path.join(
    packageRoot,
    `schemas/${name}.schema.json`,
  )));
  return {
    schema,
    validate: new Ajv2020({ allErrors: true, strict: false }).compile(schema),
  };
}

const intent = await compile('increment-intent');
const design = await compile('increment-design');

const VALIDATORS = {
  'increment-intent': intent.validate,
  'increment-design': design.validate,
};

function runtimeAccepts(artifactType, machine, options) {
  const fixture = registeredFixture(artifactType, { machine, ...options });
  try {
    projectRegisteredArtifact({
      sourceBytes: fixture.bytes,
      manifestNodeSnapshot: fixture.node,
      manifestProjectId: fixture.manifest.project_id,
    });
    return true;
  } catch {
    return false;
  }
}

function assertParity({ artifactType, machine, expected, name, options = {} }) {
  const validate = VALIDATORS[artifactType];
  assert.equal(
    validate(machine),
    expected,
    `schema:${name}:${JSON.stringify(validate.errors)}`,
  );
  assert.equal(
    runtimeAccepts(artifactType, machine, options),
    expected,
    `runtime:${name}`,
  );
}

function intentCase(
  name,
  expected,
  mutate = () => {},
  { machine: variant, ...options } = {},
) {
  const machine = incrementIntentMachine(variant ?? {});
  mutate(machine);
  return {
    artifactType: 'increment-intent', machine, expected, name, options,
  };
}

function designCase(
  name,
  expected,
  mutate = () => {},
  { machine: variant, ...options } = {},
) {
  const machine = incrementDesignMachine(variant ?? {});
  mutate(machine);
  return {
    artifactType: 'increment-design', machine, expected, name, options,
  };
}

test('both checked-in increment schemas declare the 2020-12 dialect', () => {
  for (const { schema } of [intent, design]) {
    assert.equal(schema.$schema, 'https://json-schema.org/draft/2020-12/schema');
    assert.equal(schema.type, 'object');
    assert.equal(schema.additionalProperties, false);
  }
  assert.deepEqual(intent.schema.required, [
    'schema_version', 'artifact_type', 'intent', 'non_goals', 'impact_probe',
    'track_decision', 'acceptance', 'decisions', 'blocking_questions',
  ]);
  assert.deepEqual(design.schema.required, [
    'schema_version', 'artifact_type', 'upstream_refs', 'delta_scope',
    'red_bindings', 'decisions', 'blocking_questions',
  ]);
});

test('Schema and runtime agree on the increment-intent closed structure', () => {
  const blocked = {
    machine: { track: 'full_chain' },
    declaredStatus: 'blocked',
  };
  const cases = [
    intentCase('canonical light', true),
    intentCase('canonical full chain', true, () => {}, blocked),
    intentCase('closed root', false, (m) => { m.status = 'blocked'; }),
    intentCase('root key required', false, (m) => { delete m.non_goals; }),
    intentCase('schema version constant', false, (m) => { m.schema_version = '1.1'; }),
    intentCase('artifact type constant', false, (m) => {
      m.artifact_type = 'increment-design';
    }),
    intentCase('intent nonempty', false, (m) => { m.intent = ''; }),
    intentCase('non-goals required', false, (m) => { m.non_goals = []; }),
    intentCase('non-goals unique', false, (m) => { m.non_goals = ['a', 'a']; }),
    intentCase('probe is one closed record', false, (m) => {
      delete m.impact_probe.module_boundary_reach;
    }),
    intentCase('probe rejects extra dimensions', false, (m) => {
      m.impact_probe.cache_reach = {
        value: false, state: 'observed', source: 'x',
      };
    }),
    intentCase('probe triple is closed', false, (m) => {
      m.impact_probe.data_model_reach.confidence = 'high';
    }),
    intentCase('probe state is observed', false, (m) => {
      m.impact_probe.data_model_reach.state = 'unknown';
    }),
    intentCase('probe value is boolean', false, (m) => {
      m.impact_probe.data_model_reach.value = null;
    }),
    intentCase('probe source is nonempty', false, (m) => {
      m.impact_probe.data_model_reach.source = '';
    }),
    intentCase('track value enum', false, (m) => {
      m.track_decision.value = 'full-chain';
    }),
    intentCase('light track carries no reason', false, (m) => {
      m.track_decision.reason = 'REQUIRES_FULL_CHAIN';
    }),
    intentCase('full chain carries the fixed reason', false, (m) => {
      m.track_decision.reason = null;
    }, blocked),
    intentCase('track decision is closed', false, (m) => {
      m.track_decision.owner = 'agent';
    }),
    intentCase('acceptance ID format', false, (m) => {
      m.acceptance[0].acceptance_id = 'ACC-1';
    }),
    intentCase('acceptance ID family', false, (m) => {
      m.acceptance[0].acceptance_id = 'DEC-000002';
    }),
    intentCase('acceptance is closed', false, (m) => {
      m.acceptance[0].and = 'extra';
    }),
    intentCase('acceptance then nonempty', false, (m) => {
      m.acceptance[0].then = '';
    }),
    intentCase('acceptance required', false, (m) => { m.acceptance = []; }),
    intentCase('decisions required', false, (m) => { m.decisions = []; }),
    intentCase('decision node is closed', false, (m) => {
      m.decisions[0].confidence = 1;
    }),
    intentCase('decision ID format', false, (m) => {
      m.decisions[0].decision_id = 'DEC-0001';
    }),
    intentCase('provenance enum', false, (m) => {
      m.decisions[0].provenance = 'agent-decided';
    }),
    intentCase('two options minimum', false, (m) => {
      m.decisions[0].options = [{ label: 'light', rejected_reason: null }];
    }),
    intentCase('option is closed', false, (m) => {
      m.decisions[0].options[0].weight = 1;
    }),
    intentCase('question ID format', false, (m) => {
      m.blocking_questions[0].question_id = 'BQ-INC-001';
    }, blocked),
    intentCase('question reason constant', false, (m) => {
      m.blocking_questions[0].reason = 'NEEDS_REVIEW';
    }, blocked),
    intentCase('question is closed', false, (m) => {
      m.blocking_questions[0].owner = 'agent';
    }, blocked),
    intentCase('question fact_refs name dimensions', false, (m) => {
      m.blocking_questions[0].fact_refs = ['lib/fixture.mjs:1'];
    }, blocked),
    intentCase('question fact_refs nonempty', false, (m) => {
      m.blocking_questions[0].fact_refs = [];
    }, blocked),
    intentCase('blocked questions require the full chain', false, (m) => {
      m.blocking_questions = [];
    }, blocked),
    intentCase('non-goals reject a whitespace-only entry', false, (m) => {
      m.non_goals = [' '];
    }),
    intentCase('decision fact_refs reject a whitespace-only entry', false, (m) => {
      m.decisions[0].fact_refs = [' '];
    }),
    intentCase('light track forbids blocking questions', false, (m) => {
      m.blocking_questions.push({
        question_id: 'BQ-000001',
        question: 'Does this cross a module boundary?',
        reason: 'REQUIRES_FULL_CHAIN',
        fact_refs: ['module_boundary_reach'],
      });
    }),
  ];
  cases.forEach(assertParity);
});

test('Schema and runtime agree on the increment-design closed structure', () => {
  const blocked = { machine: { blocked: true }, declaredStatus: 'blocked' };
  const cases = [
    designCase('canonical ready', true),
    designCase('canonical blocked', true, () => {}, blocked),
    designCase('whole-file boundary', true, (m) => {
      m.delta_scope[0].symbol = null;
    }),
    designCase('empty decisions', true, (m) => { m.decisions = []; }),
    designCase('closed root', false, (m) => { m.upstream_artifacts = []; }),
    designCase('root key required', false, (m) => { delete m.red_bindings; }),
    designCase('schema version constant', false, (m) => {
      m.schema_version = '1.1';
    }),
    designCase('artifact type constant', false, (m) => {
      m.artifact_type = 'increment-intent';
    }),
    designCase('upstream pair is fixed', false, (m) => { m.upstream_refs.pop(); }),
    designCase('upstream ref is closed', false, (m) => {
      m.upstream_refs[0].revision = 3;
    }),
    designCase('upstream profile type', false, (m) => {
      m.upstream_refs[0].artifact_type = 'requirements';
    }),
    designCase('upstream profile status', false, (m) => {
      m.upstream_refs[0].status = 'approved';
    }),
    designCase('upstream intent status', false, (m) => {
      m.upstream_refs[1].status = 'ready';
    }),
    designCase('upstream intent ID format', false, (m) => {
      m.upstream_refs[1].artifact_id = 'INT-INC-01';
    }),
    designCase('upstream hash format', false, (m) => {
      m.upstream_refs[0].content_hash = 'sha256:zz';
    }),
    designCase('delta scope required', false, (m) => { m.delta_scope = []; }),
    designCase('delta scope entry is closed', false, (m) => {
      m.delta_scope[0].owner = 'team';
    }),
    designCase('change kind enum', false, (m) => {
      m.delta_scope[0].change_kind = 'update';
    }),
    designCase('acceptance refs nonempty', false, (m) => {
      m.delta_scope[0].acceptance_refs = [];
    }),
    designCase('acceptance refs format', false, (m) => {
      m.delta_scope[0].acceptance_refs = ['ACC-1'];
    }),
    designCase('rationale nonempty', false, (m) => {
      m.delta_scope[0].rationale = '';
    }),
    designCase('symbol nonempty or null', false, (m) => {
      m.delta_scope[0].symbol = '';
    }),
    designCase('absolute path', false, (m) => {
      m.delta_scope[0].path = '/lib/fixture.mjs';
    }),
    designCase('drive designator', false, (m) => {
      m.delta_scope[0].path = 'C:/lib/fixture.mjs';
    }),
    designCase('backslash path', false, (m) => {
      m.delta_scope[0].path = 'lib\\fixture.mjs';
    }),
    designCase('traversal segment', false, (m) => {
      m.delta_scope[0].path = 'lib/../etc/passwd';
    }),
    designCase('doubled separator', false, (m) => {
      m.delta_scope[0].path = 'lib//fixture.mjs';
    }),
    designCase('trailing separator', false, (m) => {
      m.delta_scope[0].path = 'lib/fixture.mjs/';
    }),
    designCase('ASCII control', false, (m) => {
      m.delta_scope[0].path = 'lib/fixture\u0000.mjs';
    }),
    designCase('colon segment', false, (m) => {
      m.delta_scope[0].path = 'lib/fixture.mjs:stream';
    }),
    designCase('binding is closed', false, (m) => {
      m.red_bindings[0].timeout_ms = 10;
    }),
    designCase('nonzero exit code', false, (m) => {
      m.red_bindings[0].expected_exit_code = 0;
    }),
    designCase('integer exit code', false, (m) => {
      m.red_bindings[0].expected_exit_code = 1.5;
    }),
    designCase('command nonempty', false, (m) => {
      m.red_bindings[0].command = '';
    }),
    designCase('command rejects a leading space', false, (m) => {
      m.red_bindings[0].command = ' node --test tests/unit/fixture.test.mjs';
    }),
    designCase('command rejects a trailing space', false, (m) => {
      m.red_bindings[0].command = 'node --test tests/unit/fixture.test.mjs ';
    }),
    designCase('command rejects a doubled space', false, (m) => {
      m.red_bindings[0].command = 'node --test  tests/unit/fixture.test.mjs';
    }),
    designCase('command rejects a tab separator', false, (m) => {
      m.red_bindings[0].command = 'node\t--test tests/unit/fixture.test.mjs';
    }),
    designCase('command accepts a single-space token sequence', true, (m) => {
      m.red_bindings[0].command = '/usr/bin/env node tests/unit/fixture.test.mjs';
    }),
    designCase('observation is closed', false, (m) => {
      m.red_bindings[0].red_observation.expected_exit_code = 1;
    }),
    designCase('observation operator', false, (m) => {
      m.red_bindings[0].red_observation.operator = 'not-equal';
    }),
    designCase('binding acceptance format', false, (m) => {
      m.red_bindings[0].acceptance_id = 'ACC-1';
    }),
    designCase('decision node is closed', false, (m) => {
      m.decisions[0].confidence = 1;
    }),
    designCase('provenance enum', false, (m) => {
      m.decisions[0].provenance = 'agent-decided';
    }),
    designCase('question is closed', false, (m) => {
      m.blocking_questions[0].reason = 'REQUIRES_FULL_CHAIN';
    }, blocked),
    designCase('affected acceptance nonempty', false, (m) => {
      m.blocking_questions[0].affected_acceptance_ids = [];
    }, blocked),
    designCase('affected acceptance format', false, (m) => {
      m.blocking_questions[0].affected_acceptance_ids = ['ACC-1'];
    }, blocked),
    designCase('question ID format', false, (m) => {
      m.blocking_questions[0].question_id = 'BQ-INC-001';
    }, blocked),
    designCase('decision fact_refs reject a whitespace-only entry', false, (m) => {
      m.decisions[0].fact_refs = ['   '];
    }),
    designCase('question fact_refs reject a whitespace-only entry', false, (m) => {
      m.blocking_questions[0].fact_refs = ['\t'];
    }, blocked),
  ];
  cases.forEach(assertParity);
});

test('every confusable separator is rejected by both layers independently', () => {
  const confusables = [
    ['U+2044', '\u2044'],
    ['U+2215', '\u2215'],
    ['U+2216', '\u2216'],
    ['U+29F5', '\u29f5'],
    ['U+29F8', '\u29f8'],
    ['U+FE68', '\ufe68'],
    ['U+FF0F', '\uff0f'],
    ['U+FF3C', '\uff3c'],
  ];
  for (const [label, separator] of confusables) {
    assertParity(designCase(label, false, (m) => {
      m.delta_scope[0].path = `lib${separator}fixture.mjs`;
    }));
  }
});

test('cross-field and cross-artifact rules are intentionally runtime-only', () => {
  const runtimeOnly = [
    ['increment-intent', (m) => {
      m.decisions[0].options[1].rejected_reason = null;
    }, {}],
    ['increment-intent', (m) => { m.decisions[0].chosen = 'neither'; }, {}],
    ['increment-intent', (m) => {
      m.track_decision.decision_ref = 'DEC-000009';
    }, {}],
    ['increment-intent', (m) => {
      m.impact_probe.public_interface_reach.value = true;
    }, {}],
    ['increment-intent', (m) => {
      m.acceptance.push(structuredClone(m.acceptance[0]));
    }, {}],
    ['increment-design', (m) => {
      m.red_bindings[0].acceptance_id = 'ACC-000002';
    }, {}],
    ['increment-design', (m) => {
      m.delta_scope[0].acceptance_refs = ['ACC-000001', 'ACC-000002'];
    }, {}],
    ['increment-design', (m) => {
      m.red_bindings[0].red_observation.assertion_id =
        'DSN-INC-001#ACC-000002::red';
    }, {}],
    ['increment-design', (m) => {
      m.red_bindings[0].red_observation.observed_value = 'observed';
    }, {}],
    ['increment-design', (m) => {
      m.delta_scope[0].path = 'lib/cafe\u0301.mjs';
    }, {}],
    ['increment-design', (m) => {
      m.upstream_refs[1].artifact_id = 'INT-INC-002';
    }, {}],
  ];
  for (const [artifactType, mutate, options] of runtimeOnly) {
    const machine = artifactType === 'increment-intent'
      ? incrementIntentMachine()
      : incrementDesignMachine();
    mutate(machine);
    assert.equal(
      VALIDATORS[artifactType](machine),
      true,
      `schema:${artifactType}:${JSON.stringify(VALIDATORS[artifactType].errors)}`,
    );
    assert.equal(
      runtimeAccepts(artifactType, machine, options),
      false,
      `runtime:${artifactType}`,
    );
  }
});

test('the frontmatter status chain is outside the Machine schema', () => {
  const intentMachine = incrementIntentMachine();
  assert.equal(intent.validate(intentMachine), true);
  assert.equal(
    runtimeAccepts('increment-intent', intentMachine, {
      declaredStatus: 'blocked',
    }),
    false,
  );

  /*
   * increment-design is an approval gate, so its unblocked declared status
   * is 'approval-required' (not 'ready'): a blocked Machine declaring it
   * is the status-chain violation the runtime must catch while the schema
   * still accepts the Machine root.
   */
  const designMachine = incrementDesignMachine({ blocked: true });
  assert.equal(design.validate(designMachine), true);
  assert.equal(
    runtimeAccepts('increment-design', designMachine, {
      declaredStatus: 'approval-required',
    }),
    false,
  );
  assert.equal(
    runtimeAccepts('increment-design', incrementDesignMachine(), {
      declaredStatus: 'approval-required',
    }),
    true,
  );
});
