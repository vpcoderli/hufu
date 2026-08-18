import {
  assertValidRequirementsArtifactSource,
} from '../../lib/requirements.mjs';

export function sourceRef(
  kind = 'scenario',
  sourceId = 'SCN-000001',
) {
  return { kind, source_id: sourceId };
}

export function catalogEntry(
  conceptKind,
  lexemes,
  {
    sourceState = 'approved',
    sourceRefs = [sourceRef()],
  } = {},
) {
  return {
    concept_kind: conceptKind,
    canonical_label: {
      modifier: lexemes.length === 1 ? null : lexemes[0],
      head: lexemes.at(-1),
    },
    source_state: sourceState,
    source_refs: sourceRefs,
  };
}

export function propositionFrame({
  classification,
  subject,
  lemma,
  polarity = 'positive',
  object,
  qualifiers = [],
  sourceState = 'approved',
  sourceRefs = [sourceRef()],
}) {
  return {
    semantic_classification: classification,
    subject,
    predicate: { lemma, polarity },
    object,
    qualifiers,
    source_state: sourceState,
    source_refs: sourceRefs,
  };
}

export function qualityNode(attribute = 'response_time') {
  return {
    kind: 'quality',
    quality_id: 'QLT-000001',
    target: 'OUT-000001',
    attribute,
    operator: '<=',
    threshold: 250,
    unit: 'milliseconds',
    measurement: {
      start_event: 'EVT-000001',
      end_event: 'EVT-000002',
      load_value: 100,
      load_unit: 'requests_per_second',
      population: 'RQS-000001',
      percentile: 95,
    },
    source_state: 'approved',
    source_refs: [sourceRef()],
  };
}

function baseCatalog() {
  return {
    'ACT-000001': catalogEntry('actor', ['customer']),
    'ACT-000002': catalogEntry('actor', ['requester']),
    'ENT-000001': catalogEntry('domain_entity', ['order']),
    'STA-000001': catalogEntry('state', ['existing', 'state']),
    'STA-000002': catalogEntry('state', ['unchanged', 'state']),
    'STA-000004': catalogEntry('state', ['eligible', 'state']),
    'EVT-000001': catalogEntry('event', ['receipt', 'event']),
    'EVT-000002': catalogEntry('event', ['observation', 'event']),
    'VAL-000001': catalogEntry('value', ['original', 'value']),
    'RUL-000001': catalogEntry('rule', ['retention', 'policy']),
    'RUL-000002': catalogEntry('rule', ['selection', 'policy']),
    'RUL-000003': catalogEntry('rule', ['eligibility', 'policy']),
    'RQS-000001': catalogEntry('request', ['cancellation', 'request']),
    'OUT-000001': catalogEntry('outcome', ['cancellation', 'result']),
    'OUT-000002': catalogEntry('outcome', ['completion', 'result']),
    'OUT-000003': catalogEntry('outcome', ['failure', 'result']),
    'UNK-000001': catalogEntry('unknown', ['platform', 'choice'], {
      sourceState: 'unknown',
    }),
  };
}

function uncertaintyCatalog() {
  return {
    'STA-000003': catalogEntry('state', ['failure', 'state'], {
      sourceState: 'unknown',
    }),
    'UNK-000002': catalogEntry('unknown', ['eligibility', 'decision'], {
      sourceState: 'unknown',
    }),
    'UNK-000003': catalogEntry('unknown', ['financial', 'decision'], {
      sourceState: 'unknown',
    }),
    'UNK-000004': catalogEntry('unknown', ['authorization', 'decision'], {
      sourceState: 'unknown',
    }),
    'UNK-000005': catalogEntry('unknown', ['timing', 'decision'], {
      sourceState: 'unknown',
    }),
  };
}

export function requirementsDocument({
  blocking = false,
  includeUncertainty = false,
  includeQuality = false,
  requirementId = 'REQ-ORD-001',
} = {}) {
  const document = {
    schema_version: '3.4',
    artifact_type: 'requirements',
    concept_catalog: baseCatalog(),
    goals: [
      propositionFrame({
        classification: 'product_behavior',
        subject: 'RQS-000001',
        lemma: 'produces',
        object: 'OUT-000001',
        qualifiers: [{
          qualifier_kind: 'cardinality',
          operator: 'exactly',
          value: 1,
        }],
      }),
    ],
    non_goals: [
      propositionFrame({
        classification: 'non_goal',
        subject: 'RUL-000002',
        lemma: 'selects',
        polarity: 'negative',
        object: 'UNK-000001',
      }),
    ],
    global_constraints: [
      propositionFrame({
        classification: 'product_rule',
        subject: 'RUL-000001',
        lemma: 'requires',
        object: 'VAL-000001',
        sourceState: 'observed',
        sourceRefs: [sourceRef('observed', 'OBS-000001')],
      }),
    ],
    terminology: {
      'TRM-000001': {
        definition: propositionFrame({
          classification: 'definition',
          subject: 'OUT-000001',
          lemma: 'defines',
          object: 'OUT-000002',
          sourceState: 'observed',
          sourceRefs: [sourceRef('profile', 'PRF-000001')],
        }),
      },
    },
    assumptions: {},
    blocking_questions: {},
    requirements: [{
      requirement_id: requirementId,
      statement: propositionFrame({
        classification: 'product_behavior',
        subject: 'RQS-000001',
        lemma: 'produces',
        object: 'OUT-000001',
      }),
      actor: propositionFrame({
        classification: 'actor',
        subject: 'ACT-000001',
        lemma: 'acts_as',
        object: 'ACT-000002',
      }),
      preconditions: [
        propositionFrame({
          classification: 'precondition',
          subject: 'ENT-000001',
          lemma: 'exists',
          object: 'STA-000001',
        }),
      ],
      trigger: propositionFrame({
        classification: 'trigger',
        subject: 'ACT-000001',
        lemma: 'initiates',
        object: 'RQS-000001',
      }),
      outcomes: [
        propositionFrame({
          classification: 'outcome',
          subject: 'RQS-000001',
          lemma: 'produces',
          object: 'OUT-000001',
        }),
      ],
      failure_behavior: [
        propositionFrame({
          classification: 'failure_behavior',
          subject: 'OUT-000003',
          lemma: 'preserves',
          object: 'STA-000002',
        }),
      ],
      constraints: [{
        kind: 'behavioral',
        statement: propositionFrame({
          classification: 'product_rule',
          subject: 'RUL-000003',
          lemma: 'requires',
          object: 'STA-000004',
        }),
      }],
      quality: includeQuality ? qualityNode() : null,
      acceptance: [{
        given: propositionFrame({
          classification: 'precondition',
          subject: 'ENT-000001',
          lemma: 'exists',
          object: 'STA-000001',
        }),
        when: propositionFrame({
          classification: 'trigger',
          subject: 'ACT-000001',
          lemma: 'initiates',
          object: 'RQS-000001',
        }),
        then: propositionFrame({
          classification: 'outcome',
          subject: 'RQS-000001',
          lemma: 'produces',
          object: 'OUT-000001',
        }),
      }],
      blocking,
    }],
  };

  if (includeQuality) {
    document.concept_catalog['EVT-000001'] =
      catalogEntry('event', ['receipt', 'event']);
    document.concept_catalog['EVT-000002'] =
      catalogEntry('event', ['observation', 'event']);
  } else {
    delete document.concept_catalog['EVT-000001'];
    delete document.concept_catalog['EVT-000002'];
  }

  if (includeUncertainty) {
    Object.assign(document.concept_catalog, uncertaintyCatalog());
    document.assumptions['ASM-ORD-001'] = {
      statement: propositionFrame({
        classification: 'assumption',
        subject: 'UNK-000002',
        lemma: 'assumes',
        object: 'UNK-000003',
        sourceState: 'unknown',
      }),
      impact: propositionFrame({
        classification: 'assumption_impact',
        subject: 'UNK-000002',
        lemma: 'blocks',
        object: 'STA-000003',
        sourceState: 'unknown',
      }),
      blocking: true,
    };
    document.blocking_questions['BQ-ORD-001'] = {
      question: propositionFrame({
        classification: 'question',
        subject: 'UNK-000004',
        lemma: 'requires_resolution',
        object: 'UNK-000005',
        sourceState: 'unknown',
      }),
      impact: propositionFrame({
        classification: 'question_impact',
        subject: 'UNK-000005',
        lemma: 'changes',
        object: 'RUL-000003',
        sourceState: 'unknown',
      }),
      resolves: [requirementId],
    };
  }

  return document;
}

function serializeArtifactSource(
  document,
  {
    artifactId = document.requirements[0].requirement_id,
    dependsOn = 'PROF-SYS-001',
    status = 'approval-required',
  } = {},
) {
  return `---
schema_version: "1.0"
artifact_id: ${artifactId}
artifact_type: requirements
project_id: orders
status: ${status}
depends_on: ["${dependsOn}"]
satisfies: []
verified_by: []
implemented_by: []
supersedes: []
---
# Requirements

## Machine Requirements
\`\`\`json
${JSON.stringify(document, null, 2)}
\`\`\`
`;
}

export function artifactSource(document, options = {}) {
  const source = serializeArtifactSource(document, options);
  assertValidRequirementsArtifactSource(source);
  return source;
}
