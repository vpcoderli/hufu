export function concept(conceptKind, conceptId) {
  return {
    concept_kind: conceptKind,
    concept_id: conceptId,
  };
}

export function sourceRef(
  kind = 'scenario',
  sourceId = 'SRC-000001',
) {
  return { kind, source_id: sourceId };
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
    target: concept('outcome', 'CPT-000003'),
    attribute,
    operator: '<=',
    threshold: 250,
    unit: 'milliseconds',
    measurement: {
      start_event: concept('event', 'CPT-000017'),
      end_event: concept('event', 'CPT-000018'),
      load_value: 100,
      load_unit: 'requests_per_second',
      population: concept('request', 'CPT-000002'),
      percentile: 95,
    },
    source_state: 'approved',
    source_refs: [sourceRef()],
  };
}

export function requirementsDocument({
  blocking = false,
  includeUncertainty = false,
  includeQuality = false,
  requirementId = 'REQ-ORD-001',
} = {}) {
  const actor = concept('actor', 'CPT-000001');
  const request = concept('request', 'CPT-000002');
  const result = concept('outcome', 'CPT-000003');
  const order = concept('domain_entity', 'CPT-000004');
  const document = {
    schema_version: '3.2',
    artifact_type: 'requirements',
    goals: [
      propositionFrame({
        classification: 'product_behavior',
        subject: request,
        lemma: 'produces',
        object: result,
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
        subject: concept('rule', 'CPT-000007'),
        lemma: 'selects',
        polarity: 'negative',
        object: concept('unknown', 'CPT-000008'),
      }),
    ],
    global_constraints: [
      propositionFrame({
        classification: 'product_rule',
        subject: concept('rule', 'CPT-000005'),
        lemma: 'prohibits',
        object: concept('value', 'CPT-000006'),
        sourceState: 'observed',
      }),
    ],
    terminology: [{
      term_id: 'TRM-000001',
      definition: propositionFrame({
        classification: 'definition',
        subject: concept('outcome', 'CPT-000009'),
        lemma: 'defines',
        object: concept('outcome', 'CPT-000010'),
        sourceState: 'observed',
      }),
    }],
    assumptions: [],
    blocking_questions: [],
    requirements: [{
      requirement_id: requirementId,
      statement: propositionFrame({
        classification: 'product_behavior',
        subject: request,
        lemma: 'produces',
        object: result,
      }),
      actor: propositionFrame({
        classification: 'actor',
        subject: actor,
        lemma: 'acts_as',
        object: concept('actor', 'CPT-000011'),
      }),
      preconditions: [
        propositionFrame({
          classification: 'precondition',
          subject: order,
          lemma: 'exists',
          object: concept('state', 'CPT-000012'),
        }),
      ],
      trigger: propositionFrame({
        classification: 'trigger',
        subject: actor,
        lemma: 'initiates',
        object: request,
      }),
      outcomes: [
        propositionFrame({
          classification: 'outcome',
          subject: request,
          lemma: 'produces',
          object: result,
          qualifiers: [{
            qualifier_kind: 'cardinality',
            operator: 'exactly',
            value: 1,
          }],
        }),
      ],
      failure_behavior: [
        propositionFrame({
          classification: 'failure_behavior',
          subject: concept('outcome', 'CPT-000013'),
          lemma: 'preserves',
          object: concept('state', 'CPT-000014'),
        }),
      ],
      constraints: [{
        kind: 'behavioral',
        statement: propositionFrame({
          classification: 'product_rule',
          subject: concept('rule', 'CPT-000015'),
          lemma: 'requires',
          object: concept('state', 'CPT-000016'),
        }),
      }],
      quality: includeQuality ? qualityNode() : null,
      acceptance: [{
        given: propositionFrame({
          classification: 'precondition',
          subject: order,
          lemma: 'exists',
          object: concept('state', 'CPT-000012'),
        }),
        when: propositionFrame({
          classification: 'trigger',
          subject: actor,
          lemma: 'initiates',
          object: request,
        }),
        then: propositionFrame({
          classification: 'outcome',
          subject: request,
          lemma: 'produces',
          object: result,
          qualifiers: [{
            qualifier_kind: 'cardinality',
            operator: 'exactly',
            value: 1,
          }],
        }),
      }],
      blocking,
    }],
  };

  if (includeUncertainty) {
    document.assumptions.push({
      assumption_id: 'ASM-ORD-001',
      statement: propositionFrame({
        classification: 'assumption',
        subject: concept('unknown', 'CPT-000019'),
        lemma: 'assumes',
        object: concept('unknown', 'CPT-000020'),
        sourceState: 'unknown',
      }),
      impact: propositionFrame({
        classification: 'assumption_impact',
        subject: concept('unknown', 'CPT-000019'),
        lemma: 'blocks',
        object: concept('state', 'CPT-000021'),
        sourceState: 'unknown',
      }),
      blocking: true,
    });
    document.blocking_questions.push({
      question_id: 'BQ-ORD-001',
      question: propositionFrame({
        classification: 'question',
        subject: concept('unknown', 'CPT-000022'),
        lemma: 'requires_resolution',
        object: concept('unknown', 'CPT-000023'),
        sourceState: 'unknown',
      }),
      impact: propositionFrame({
        classification: 'question_impact',
        subject: concept('unknown', 'CPT-000023'),
        lemma: 'changes',
        object: concept('rule', 'CPT-000015'),
        sourceState: 'unknown',
      }),
      resolves: [requirementId],
    });
  }

  return document;
}

export function artifactSource(
  document,
  {
    artifactId = document.requirements[0].requirement_id,
    dependsOn = 'PROF-SYS-001',
    status = 'draft',
  } = {},
) {
  return `---
schema_version: "1.0"
artifact_id: "${artifactId}"
artifact_type: "requirements"
project_id: "orders"
status: "${status}"
depends_on: ["${dependsOn}"]
---
# Requirements

## Machine Requirements
\`\`\`json
${JSON.stringify(document, null, 2)}
\`\`\`
`;
}
