export function lexeme(value) {
  return { kind: 'lexeme', value };
}

export function concept(conceptKind, ...values) {
  return {
    concept_kind: conceptKind,
    tokens: values.flat().map(lexeme),
  };
}

export function redactionConcept(reason) {
  return {
    concept_kind: 'redaction',
    tokens: [{ kind: 'redaction', reason }],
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
  sourceRefs = ['test:v27'],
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

export function qualityConstraint(attribute = 'response_time') {
  const metric = concept('metric', attribute);
  return {
    kind: 'quality',
    attribute,
    operator: '<=',
    threshold: 250,
    unit: propositionFrame({
      classification: 'measurement_unit',
      subject: metric,
      lemma: 'measured_in',
      object: concept('value', 'milliseconds'),
    }),
    measurement_start: propositionFrame({
      classification: 'measurement_boundary',
      subject: metric,
      lemma: 'starts_at',
      object: concept('event', 'request_accepted'),
    }),
    measurement_end: propositionFrame({
      classification: 'measurement_boundary',
      subject: metric,
      lemma: 'ends_at',
      object: concept('event', 'result_observable'),
    }),
    load_value: 100,
    load_unit: propositionFrame({
      classification: 'measurement_unit',
      subject: concept('metric', 'request_rate'),
      lemma: 'measured_in',
      object: concept('value', 'requests_per_second'),
    }),
    population: propositionFrame({
      classification: 'measurement_population',
      subject: metric,
      lemma: 'applies_to',
      object: concept('request', 'cancellation_request'),
    }),
    percentile: 95,
  };
}

export function requirementsDocument({
  blocking = false,
  includeUncertainty = false,
  includeQuality = false,
  requirementId = 'REQ-ORD-001',
} = {}) {
  const actor = concept('actor', 'cancellation_requester');
  const request = concept('request', 'cancellation_request');
  const result = concept('outcome', 'cancellation_result');
  const order = concept('domain_entity', 'order');
  const document = {
    schema_version: '3.0',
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
        subject: concept('rule', 'implementation_mechanism'),
        lemma: 'selects',
        polarity: 'negative',
        object: concept('unknown', 'technology'),
      }),
    ],
    global_constraints: [
      propositionFrame({
        classification: 'product_rule',
        subject: concept('rule', 'secret_persistence'),
        lemma: 'prohibits',
        object: concept('value', 'raw_secret'),
        sourceState: 'observed',
      }),
    ],
    terminology: [{
      term: 'result',
      definition: propositionFrame({
        classification: 'definition',
        subject: concept('outcome', 'result'),
        lemma: 'defines',
        object: concept('outcome', 'request_outcome'),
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
        object: concept('actor', 'requester'),
      }),
      preconditions: [
        propositionFrame({
          classification: 'precondition',
          subject: order,
          lemma: 'exists',
          object: concept('state', 'existing'),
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
          subject: concept('outcome', 'rejection'),
          lemma: 'preserves',
          object: concept('state', 'prior_observable_state'),
        }),
      ],
      constraints: [{
        kind: 'behavioral',
        statement: propositionFrame({
          classification: 'product_rule',
          subject: concept('rule', 'authorization'),
          lemma: 'requires',
          object: concept('state', 'approved'),
        }),
      }],
      acceptance: [{
        given: propositionFrame({
          classification: 'precondition',
          subject: order,
          lemma: 'exists',
          object: concept('state', 'existing'),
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

  if (includeQuality) {
    document.global_constraints.push(propositionFrame({
      classification: 'quality_claim',
      subject: result,
      lemma: 'constrains',
      object: concept('quality_attribute', 'response_time'),
    }));
    document.requirements[0].constraints.push(qualityConstraint());
  }

  if (includeUncertainty) {
    document.assumptions.push({
      assumption_id: 'ASM-ORD-001',
      statement: propositionFrame({
        classification: 'assumption',
        subject: concept('unknown', 'cancellation_actor'),
        lemma: 'assumes',
        object: concept('unknown', 'unresolved'),
        sourceState: 'unknown',
      }),
      impact: propositionFrame({
        classification: 'assumption_impact',
        subject: concept('unknown', 'cancellation_actor'),
        lemma: 'blocks',
        object: concept('state', 'authorization_approval'),
        sourceState: 'unknown',
      }),
      blocking: true,
    });
    document.blocking_questions.push({
      question_id: 'BQ-ORD-001',
      question: propositionFrame({
        classification: 'question',
        subject: concept('unknown', 'authorized_actor'),
        lemma: 'requires_resolution',
        object: concept('unknown', 'actor_identity'),
        sourceState: 'unknown',
      }),
      impact: propositionFrame({
        classification: 'question_impact',
        subject: concept('unknown', 'actor_identity'),
        lemma: 'changes',
        object: concept('rule', 'authorization'),
        sourceState: 'unknown',
      }),
      resolves: [requirementId],
    });
  }

  return document;
}
