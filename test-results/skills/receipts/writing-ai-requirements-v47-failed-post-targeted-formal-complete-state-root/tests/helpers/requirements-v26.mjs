export function semanticLeaf(
  text,
  semanticClassification,
  sourceState = 'approved',
  sourceRefs = ['test:v26'],
) {
  return {
    text,
    semantic_classification: semanticClassification,
    source_state: sourceState,
    source_refs: sourceRefs,
  };
}

export function qualityConstraint(attribute = 'response_time') {
  return {
    kind: 'quality',
    attribute,
    operator: '<=',
    threshold: 250,
    unit: semanticLeaf('milliseconds', 'measurement_unit'),
    measurement_start: semanticLeaf(
      'request accepted',
      'measurement_boundary',
    ),
    measurement_end: semanticLeaf(
      'result observable',
      'measurement_boundary',
    ),
    load_value: 100,
    load_unit: semanticLeaf(
      'requests per second',
      'measurement_unit',
    ),
    population: semanticLeaf(
      'cancellation requests',
      'measurement_population',
    ),
    percentile: 95,
  };
}

export function requirementsDocument({
  blocking = false,
  includeUncertainty = false,
  requirementId = 'REQ-ORD-001',
} = {}) {
  const document = {
    schema_version: '2.0',
    artifact_type: 'requirements',
    goals: [
      semanticLeaf(
        `Expose one observable result for ${requirementId}`,
        'product_behavior',
      ),
    ],
    non_goals: [
      semanticLeaf('Selecting implementation mechanisms', 'non_goal'),
    ],
    global_constraints: [
      semanticLeaf(
        'Never persist raw secrets',
        'product_rule',
        'observed',
      ),
    ],
    terminology: [{
      term: 'result',
      definition: semanticLeaf(
        'An observable request outcome',
        'definition',
      ),
    }],
    assumptions: [],
    blocking_questions: [],
    requirements: [{
      requirement_id: requirementId,
      statement: semanticLeaf(
        'The system reports a cancellation result',
        'product_behavior',
      ),
      actor: semanticLeaf('Cancellation requester', 'actor'),
      preconditions: [
        semanticLeaf('The order exists', 'precondition'),
      ],
      trigger: semanticLeaf(
        'The actor requests cancellation',
        'trigger',
      ),
      outcomes: [
        semanticLeaf(
          'One accepted or rejected result is observable',
          'outcome',
        ),
      ],
      failure_behavior: [
        semanticLeaf(
          'A rejection preserves the prior observable state',
          'failure_behavior',
        ),
      ],
      constraints: [{
        kind: 'behavioral',
        statement: semanticLeaf(
          'Authorization rules require approval',
          'product_rule',
        ),
      }],
      acceptance: [{
        given: semanticLeaf(
          'An existing order',
          'precondition',
        ),
        when: semanticLeaf(
          'Cancellation is requested',
          'trigger',
        ),
        then: semanticLeaf(
          'One accepted or rejected result is observable',
          'outcome',
        ),
      }],
      blocking,
    }],
  };

  if (includeUncertainty) {
    document.assumptions.push({
      assumption_id: 'ASM-ORD-001',
      statement: semanticLeaf(
        'The cancellation actor remains unresolved',
        'assumption',
        'unknown',
      ),
      impact: semanticLeaf(
        'Authorization approval remains blocked',
        'assumption_impact',
        'unknown',
      ),
      blocking: true,
    });
    document.blocking_questions.push({
      question_id: 'BQ-ORD-001',
      question: semanticLeaf(
        'Who may request cancellation?',
        'question',
        'unknown',
      ),
      impact: semanticLeaf(
        'The answer changes authorization behavior',
        'question_impact',
        'unknown',
      ),
      resolves: [requirementId],
    });
  }

  return document;
}
