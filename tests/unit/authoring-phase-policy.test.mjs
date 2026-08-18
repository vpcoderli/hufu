import assert from 'node:assert/strict';
import test from 'node:test';

import {
  AUTHORING_PHASES,
  AUTHORING_UPSTREAM_POLICY,
  FULL_CHAIN_ONLY_ARTIFACT_TYPES,
  INCREMENT_PHASES,
  compareUnsignedUtf16,
  isLightTrack,
  observeActiveTrackEvidence,
  selectAuthoringPhases,
  selectAuthoringUpstreamArtifactIds,
} from '../../lib/authoring-phase-policy.mjs';

const TYPE_IDS = Object.freeze({
  'project-profile': 'PROF-SYS-001',
  requirements: 'REQ-SYS-001',
  architecture: 'ARCH-SYS-001',
  'high-level-design': 'HLD-SYS-001',
  'detailed-design': 'DLD-SYS-001',
  'test-spec': 'TEST-SYS-001',
});

function node(artifactType, status, artifactId = TYPE_IDS[artifactType]) {
  return {
    artifact_id: artifactId,
    artifact_type: artifactType,
    status,
  };
}

function manifest(entries) {
  return {
    workflow_state: 'DISCOVERY',
    artifacts: Object.fromEntries(entries.map((entry) => [
      entry.artifact_id,
      entry,
    ])),
  };
}

test('freezes the seven authoring phases and every exact upstream row', () => {
  assert.equal(Object.isFrozen(AUTHORING_PHASES), true);
  assert.equal(Object.isFrozen(AUTHORING_UPSTREAM_POLICY), true);
  assert.deepEqual(
    AUTHORING_PHASES.map((phase) => [
      phase.artifact_type,
      phase.skill,
      phase.singleton,
      phase.approval_gate,
    ]),
    [
      ['project-profile', 'profiling-project', true, false],
      ['requirements', 'writing-ai-requirements', false, true],
      ['architecture', 'designing-ai-architecture', true, true],
      ['high-level-design', 'designing-ai-components', false, false],
      ['detailed-design', 'designing-ai-implementation', false, false],
      ['test-spec', 'designing-ai-tests', false, false],
      ['execution-plan', 'planning-ai-execution', false, false],
    ],
  );
  assert.deepEqual(AUTHORING_UPSTREAM_POLICY, Object.freeze({
    'profiling-project': Object.freeze([]),
    'writing-ai-requirements': Object.freeze([
      Object.freeze({ artifact_type: 'project-profile', effective_status: 'ready', minimum: 1, maximum: 1 }),
    ]),
    'designing-ai-architecture': Object.freeze([
      Object.freeze({ artifact_type: 'project-profile', effective_status: 'ready', minimum: 1, maximum: 1 }),
      Object.freeze({ artifact_type: 'requirements', effective_status: 'approved', minimum: 1, maximum: null }),
    ]),
    'designing-ai-components': Object.freeze([
      Object.freeze({ artifact_type: 'project-profile', effective_status: 'ready', minimum: 1, maximum: 1 }),
      Object.freeze({ artifact_type: 'requirements', effective_status: 'approved', minimum: 1, maximum: null }),
      Object.freeze({ artifact_type: 'architecture', effective_status: 'approved', minimum: 1, maximum: 1 }),
    ]),
    'designing-ai-implementation': Object.freeze([
      Object.freeze({ artifact_type: 'project-profile', effective_status: 'ready', minimum: 1, maximum: 1 }),
      Object.freeze({ artifact_type: 'requirements', effective_status: 'approved', minimum: 1, maximum: null }),
      Object.freeze({ artifact_type: 'architecture', effective_status: 'approved', minimum: 1, maximum: 1 }),
      Object.freeze({ artifact_type: 'high-level-design', effective_status: 'ready', minimum: 1, maximum: null }),
    ]),
    'designing-ai-tests': Object.freeze([
      Object.freeze({ artifact_type: 'project-profile', effective_status: 'ready', minimum: 1, maximum: 1 }),
      Object.freeze({ artifact_type: 'requirements', effective_status: 'approved', minimum: 1, maximum: null }),
      Object.freeze({ artifact_type: 'architecture', effective_status: 'approved', minimum: 1, maximum: 1 }),
      Object.freeze({ artifact_type: 'high-level-design', effective_status: 'ready', minimum: 1, maximum: null }),
      Object.freeze({ artifact_type: 'detailed-design', effective_status: 'ready', minimum: 1, maximum: null }),
    ]),
    'planning-ai-execution': Object.freeze([
      Object.freeze({ artifact_type: 'project-profile', effective_status: 'ready', minimum: 1, maximum: 1 }),
      Object.freeze({ artifact_type: 'requirements', effective_status: 'approved', minimum: 1, maximum: null }),
      Object.freeze({ artifact_type: 'architecture', effective_status: 'approved', minimum: 1, maximum: 1 }),
      Object.freeze({ artifact_type: 'high-level-design', effective_status: 'ready', minimum: 1, maximum: null }),
      Object.freeze({ artifact_type: 'detailed-design', effective_status: 'ready', minimum: 1, maximum: null }),
      Object.freeze({ artifact_type: 'test-spec', effective_status: 'ready', minimum: 1, maximum: null }),
    ]),
  }));
});

test('selects upstreams by type order then unsigned UTF-16 artifact ID order', () => {
  const selected = selectAuthoringUpstreamArtifactIds(manifest([
    node('architecture', 'approved'),
    node('requirements', 'approved', 'REQ-ZZZ-001'),
    node('project-profile', 'ready'),
    node('requirements', 'approved', 'REQ-AAA-001'),
  ]), 'designing-ai-components');
  assert.deepEqual(selected, [
    'PROF-SYS-001',
    'REQ-AAA-001',
    'REQ-ZZZ-001',
    'ARCH-SYS-001',
  ]);
  assert.deepEqual(
    ['\uE000', '\u{1F600}'].sort(compareUnsignedUtf16),
    ['\u{1F600}', '\uE000'],
  );
});

test('fails closed for missing, excess, stale, blocked, and mixed-status current upstreams', () => {
  const valid = [
    node('project-profile', 'ready'),
    node('requirements', 'approved'),
  ];
  assert.throws(
    () => selectAuthoringUpstreamArtifactIds(
      manifest(valid.slice(1)),
      'designing-ai-architecture',
    ),
    /project-profile.*cardinality/i,
  );
  assert.throws(
    () => selectAuthoringUpstreamArtifactIds(manifest([
      ...valid,
      node('project-profile', 'ready', 'PROF-SYS-002'),
    ]), 'designing-ai-architecture'),
    /project-profile.*cardinality/i,
  );
  for (const status of ['stale', 'blocked']) {
    assert.throws(
      () => selectAuthoringUpstreamArtifactIds(manifest([
        valid[0],
        node('requirements', status),
      ]), 'designing-ai-architecture'),
      /requirements.*effective status/i,
    );
  }
  assert.throws(
    () => selectAuthoringUpstreamArtifactIds(manifest([
      ...valid,
      node('requirements', 'stale', 'REQ-ZZZ-001'),
    ]), 'designing-ai-architecture'),
    /requirements.*effective status/i,
  );
});

test('excludes superseded artifacts but rejects unknown skills and malformed snapshots', () => {
  assert.deepEqual(selectAuthoringUpstreamArtifactIds(manifest([
    node('project-profile', 'ready'),
    node('requirements', 'approved'),
    { ...node('requirements', 'superseded', 'REQ-ZZZ-002') },
  ]), 'designing-ai-architecture'), [
    'PROF-SYS-001',
    'REQ-SYS-001',
  ]);
  assert.deepEqual(
    selectAuthoringUpstreamArtifactIds(manifest([]), 'profiling-project'),
    [],
  );
  assert.throws(
    () => selectAuthoringUpstreamArtifactIds(manifest([]), 'unknown-skill'),
    /unknown authoring skill/i,
  );
  assert.throws(
    () => selectAuthoringUpstreamArtifactIds({}, 'profiling-project'),
    /manifest.*artifacts/i,
  );
});

test('fails closed on malformed nodes, key mismatches, and duplicate artifact identities', () => {
  const validProfile = node('project-profile', 'ready');
  const malformedCases = [
    {
      workflow_state: 'DISCOVERY',
      artifacts: {
        [validProfile.artifact_id]: null,
      },
    },
    {
      workflow_state: 'DISCOVERY',
      artifacts: {
        [validProfile.artifact_id]: {
          artifact_id: validProfile.artifact_id,
          artifact_type: 'project-profile',
        },
      },
    },
    {
      workflow_state: 'DISCOVERY',
      artifacts: {
        'PROF-SYS-999': validProfile,
      },
    },
    {
      workflow_state: 'DISCOVERY',
      artifacts: {
        [validProfile.artifact_id]: validProfile,
        'PROF-SYS-999': {
          ...validProfile,
          artifact_id: validProfile.artifact_id,
        },
      },
    },
  ];

  for (const candidate of malformedCases) {
    assert.throws(
      () => selectAuthoringUpstreamArtifactIds(
        candidate,
        'writing-ai-requirements',
      ),
      /artifact|snapshot|node|identity|key/i,
    );
  }
});

test('never invokes accessors while rejecting accessor-backed artifact maps and nodes', () => {
  let accesses = 0;
  const accessorMap = {};
  Object.defineProperty(accessorMap, 'PROF-SYS-001', {
    enumerable: true,
    get() {
      accesses += 1;
      return node('project-profile', 'ready');
    },
  });
  assert.throws(
    () => selectAuthoringUpstreamArtifactIds(
      { workflow_state: 'DISCOVERY', artifacts: accessorMap },
      'writing-ai-requirements',
    ),
    /data propert|accessor|snapshot/i,
  );
  assert.equal(accesses, 0);

  const accessorNode = node('project-profile', 'ready');
  Object.defineProperty(accessorNode, 'status', {
    configurable: true,
    enumerable: true,
    get() {
      accesses += 1;
      return 'ready';
    },
  });
  assert.throws(
    () => selectAuthoringUpstreamArtifactIds(
      {
        workflow_state: 'DISCOVERY',
        artifacts: { 'PROF-SYS-001': accessorNode },
      },
      'writing-ai-requirements',
    ),
    /data propert|accessor|snapshot/i,
  );
  assert.equal(accesses, 0);
});

test('rejects transparent Proxies at every selector boundary', () => {
  const validNode = node('project-profile', 'ready');
  const validArtifacts = { [validNode.artifact_id]: validNode };
  const candidates = [
    new Proxy({ workflow_state: 'DISCOVERY', artifacts: validArtifacts }, {}),
    {
      workflow_state: 'DISCOVERY',
      artifacts: new Proxy(validArtifacts, {}),
    },
    {
      workflow_state: 'DISCOVERY',
      artifacts: {
        [validNode.artifact_id]: new Proxy(validNode, {}),
      },
    },
  ];
  for (const candidate of candidates) {
    assert.throws(
      () => selectAuthoringUpstreamArtifactIds(
        candidate,
        'writing-ai-requirements',
      ),
      /proxy/i,
    );
  }
});

test('freezes the increment phases with the exact entry shape', () => {
  assert.equal(Object.isFrozen(INCREMENT_PHASES), true);
  for (const phase of INCREMENT_PHASES) {
    assert.equal(Object.isFrozen(phase), true);
  }
  assert.deepEqual(
    INCREMENT_PHASES.map((phase) => [
      phase.artifact_type,
      phase.skill,
      phase.singleton,
      phase.approval_gate,
    ]),
    [
      ['increment-intent', 'writing-ai-increment', false, true],
      ['increment-design', 'designing-ai-increment', false, true],
      ['execution-plan', 'planning-ai-execution', false, false],
    ],
  );
});

/*
 * The light track dead-ended after its second gate: the phase loop ran out of
 * phases and routing fell back to the persisted workflow_state (re-profile).
 * The plan phase is the full chain's own entry, not a light-track variant, so
 * both tracks reach planning-ai-execution through the identical phase entry
 * and no router branch has to know which track produced it.
 */
test('ends the increment track on the full chain plan phase entry, field for field', () => {
  const incrementPlanPhase = INCREMENT_PHASES.at(-1);
  const fullChainPlanPhase = AUTHORING_PHASES.at(-1);

  assert.deepEqual(incrementPlanPhase, fullChainPlanPhase);
  assert.deepEqual(Object.keys(incrementPlanPhase), [
    'artifact_type',
    'skill',
    'singleton',
    'approval_gate',
  ]);
  assert.equal(incrementPlanPhase.artifact_type, 'execution-plan');
  assert.equal(incrementPlanPhase.skill, 'planning-ai-execution');
  assert.equal(
    INCREMENT_PHASES.filter(
      (phase) => phase.artifact_type === 'execution-plan',
    ).length,
    1,
  );
});

test('selectAuthoringPhases picks the full chain or the increment track per the truth table', () => {
  const rows = [
    [
      'greenfield profile selects the full chain',
      {
        profileMode: 'greenfield',
        hasActiveFullChainAuthoring: false,
        hasActiveIncrementArtifacts: false,
      },
      AUTHORING_PHASES,
    ],
    [
      'existing profile, no active full-chain, no active increments selects the increment track',
      {
        profileMode: 'existing',
        hasActiveFullChainAuthoring: false,
        hasActiveIncrementArtifacts: false,
      },
      INCREMENT_PHASES,
    ],
    [
      'existing profile with active full-chain (e.g. REQ) artifacts selects the full chain',
      {
        profileMode: 'existing',
        hasActiveFullChainAuthoring: true,
        hasActiveIncrementArtifacts: false,
      },
      AUTHORING_PHASES,
    ],
    [
      'existing profile with active increment (e.g. INT) artifacts selects the increment track',
      {
        profileMode: 'existing',
        hasActiveFullChainAuthoring: false,
        hasActiveIncrementArtifacts: true,
      },
      INCREMENT_PHASES,
    ],
    [
      'existing profile with both active full-chain and increment artifacts still selects the full chain',
      {
        profileMode: 'existing',
        hasActiveFullChainAuthoring: true,
        hasActiveIncrementArtifacts: true,
      },
      AUTHORING_PHASES,
    ],
  ];
  for (const [name, input, expected] of rows) {
    assert.equal(selectAuthoringPhases(input), expected, name);
  }
});

test('selectAuthoringPhases fails toward the full chain when profileMode is unknown or absent', () => {
  assert.equal(selectAuthoringPhases({
    profileMode: undefined,
    hasActiveFullChainAuthoring: false,
    hasActiveIncrementArtifacts: false,
  }), AUTHORING_PHASES);
  assert.equal(selectAuthoringPhases({
    profileMode: null,
    hasActiveFullChainAuthoring: false,
    hasActiveIncrementArtifacts: false,
  }), AUTHORING_PHASES);
  assert.equal(selectAuthoringPhases({
    profileMode: 'not-a-real-mode',
    hasActiveFullChainAuthoring: false,
    hasActiveIncrementArtifacts: false,
  }), AUTHORING_PHASES);
  assert.equal(
    selectAuthoringPhases({
      hasActiveFullChainAuthoring: false,
      hasActiveIncrementArtifacts: false,
    }),
    AUTHORING_PHASES,
  );
  assert.equal(selectAuthoringPhases({}), AUTHORING_PHASES);
});

/*
 * The one track predicate every consumer reads (the router's phase
 * selection, this module's upstream resolver, lib/graph.mjs's validation and
 * coverage). Its edges are load-bearing: each of the five full-chain-only
 * types must count as full-chain evidence, superseded nodes must not count
 * at all, and a graph carrying both kinds of evidence must not be the light
 * track.
 */
test('observes track evidence from every full-chain-only artifact type', () => {
  const fullChainOnlyTypes = [
    'requirements',
    'architecture',
    'high-level-design',
    'detailed-design',
    'test-spec',
  ];
  assert.deepEqual([...FULL_CHAIN_ONLY_ARTIFACT_TYPES], fullChainOnlyTypes);

  for (const artifactType of fullChainOnlyTypes) {
    const evidence = observeActiveTrackEvidence([
      { artifact_type: 'project-profile', status: 'ready' },
      { artifact_type: 'increment-intent', status: 'approved' },
      { artifact_type: artifactType, status: 'draft' },
    ]);
    assert.deepEqual(evidence, {
      hasActiveFullChainAuthoring: true,
      hasActiveIncrementArtifacts: true,
    }, artifactType);
    assert.equal(isLightTrack(evidence), false, artifactType);

    // Superseded history of the same type carries no evidence at all.
    const superseded = observeActiveTrackEvidence([
      { artifact_type: 'increment-intent', status: 'approved' },
      { artifact_type: artifactType, status: 'superseded' },
    ]);
    assert.deepEqual(superseded, {
      hasActiveFullChainAuthoring: false,
      hasActiveIncrementArtifacts: true,
    }, artifactType);
    assert.equal(isLightTrack(superseded), true, artifactType);
  }
});

test('treats shared and absent artifact types as no track evidence', () => {
  for (const artifactType of [
    'project-profile',
    'execution-plan',
    'task',
    'delivery-report',
    'delivery-evidence',
  ]) {
    const evidence = observeActiveTrackEvidence([
      { artifact_type: artifactType, status: 'ready' },
    ]);
    assert.deepEqual(evidence, {
      hasActiveFullChainAuthoring: false,
      hasActiveIncrementArtifacts: false,
    }, artifactType);
    // No increment evidence is not the light track either: fail closed.
    assert.equal(isLightTrack(evidence), false, artifactType);
  }

  assert.deepEqual(observeActiveTrackEvidence([]), {
    hasActiveFullChainAuthoring: false,
    hasActiveIncrementArtifacts: false,
  });

  for (const artifactType of ['increment-intent', 'increment-design']) {
    assert.equal(
      isLightTrack(observeActiveTrackEvidence([
        { artifact_type: 'project-profile', status: 'ready' },
        { artifact_type: artifactType, status: 'approval-required' },
      ])),
      true,
      artifactType,
    );
  }
});
