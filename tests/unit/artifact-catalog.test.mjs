import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import Ajv2020 from 'ajv/dist/2020.js';

import {
  CATALOG_PROJECTOR_REGISTRY,
  canonicalizeJcs,
  escapeJsonPointerToken,
  projectRegisteredArtifact,
  resolveApprovalLocator,
  resolveContentLocator,
} from '../../lib/artifact-catalog.mjs';
import {
  ARTIFACT_TYPES,
  machineFixture,
  registeredFixture,
  sha256,
} from '../helpers/artifact-catalog-fixtures.mjs';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));

function digest(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function project(fixture) {
  return projectRegisteredArtifact({
    sourceBytes: fixture.bytes,
    manifestNodeSnapshot: fixture.node,
    manifestProjectId: fixture.manifest.project_id,
  });
}

function rebind(fixture, bytes, nodeOverrides = {}) {
  const node = {
    ...fixture.node,
    content_hash: sha256(bytes),
    ...nodeOverrides,
  };
  return {
    ...fixture,
    bytes,
    node,
    manifest: {
      ...fixture.manifest,
      artifacts: { [node.artifact_id]: structuredClone(node) },
    },
  };
}

function replaceSource(fixture, from, to) {
  const text = new TextDecoder().decode(fixture.bytes).replace(from, to);
  return rebind(fixture, new TextEncoder().encode(text));
}

test('full registered Markdown hash is the only artifact content authority', () => {
  const fixture = registeredFixture('architecture');
  const syntheticBytes = new TextEncoder().encode(JSON.stringify({
    artifact_id: fixture.node.artifact_id,
    fields: {},
    records: {},
  }));
  assert.notEqual(digest(fixture.bytes), digest(syntheticBytes));

  const receipt = project(fixture);
  assert.deepEqual(
    Object.keys(receipt),
    ['projection', 'projectionBytes', 'projectionHash'],
  );
  assert.equal(
    receipt.projection.artifact_content_hash,
    digest(fixture.bytes),
  );
  assert.equal(receipt.projectionHash, digest(receipt.projectionBytes));
  assert.notEqual(receipt.projectionHash, receipt.projection.artifact_content_hash);
  const changedCopy = receipt.projectionBytes;
  changedCopy[0] ^= 0xff;
  assert.equal(receipt.projectionHash, digest(receipt.projectionBytes));
});

test('caller hash fields cannot replace manifestNodeSnapshot.content_hash', () => {
  const fixture = registeredFixture('architecture');
  const staleNode = {
    ...fixture.node,
    content_hash: `sha256:${'0'.repeat(64)}`,
  };
  assert.throws(
    () => projectRegisteredArtifact({
      sourceBytes: fixture.bytes,
      manifestNodeSnapshot: staleNode,
      manifestProjectId: fixture.manifest.project_id,
    }),
    /content hash.*registered authority/i,
  );
});

test('the pure projection API rejects every extra caller authority input', () => {
  const fixture = registeredFixture('architecture');
  const request = {
    sourceBytes: fixture.bytes,
    manifestNodeSnapshot: fixture.node,
    manifestProjectId: fixture.manifest.project_id,
  };
  for (const [key, value] of [
    ['expectedContentHash', fixture.node.content_hash],
    ['catalog', {}],
    ['sourceByteMap', {}],
    ['selectedArtifactIds', [fixture.node.artifact_id]],
  ]) {
    assert.throws(
      () => projectRegisteredArtifact({ ...request, [key]: value }),
      /request|input|closed|shape|authority|unexpected/i,
      key,
    );
  }
});

test('extracts the exact Machine block and identity for all nine artifact types', () => {
  for (const artifactType of ARTIFACT_TYPES) {
    const fixture = registeredFixture(artifactType);
    const receipt = project(fixture);
    assert.equal(receipt.projection.artifact_id, fixture.node.artifact_id);
    assert.equal(receipt.projection.artifact_type, artifactType);
    assert.equal(receipt.projection.declared_status, fixture.text.match(/status: ([^\n]+)/)[1]);
    assert.equal(receipt.projection.effective_status, fixture.node.status);
    assert.equal(
      new TextDecoder().decode(receipt.projectionBytes),
      canonicalizeJcs(receipt.projection),
    );
  }
});

test('the checked-in Projection v1 schema accepts every emitted closed projection', async () => {
  const schema = JSON.parse(await readFile(path.join(
    packageRoot,
    'schemas/catalog-projection.schema.json',
  )));
  const validate = new Ajv2020({
    allErrors: true,
    allowUnionTypes: true,
    strict: false,
  }).compile(schema);
  assert.equal(schema.additionalProperties, false);
  assert.equal(schema.properties.projection_hash, undefined);
  for (const artifactType of ARTIFACT_TYPES) {
    const projection = project(registeredFixture(artifactType)).projection;
    assert.equal(Object.hasOwn(projection, 'projection_hash'), false);
    assert.equal(validate(projection), true, JSON.stringify(validate.errors));
  }

  const impossible = structuredClone(
    project(registeredFixture('architecture')).projection,
  );
  impossible.artifact_id = 'HLD-CMP-001';
  impossible.machine_heading = 'Machine Execution Plan';
  impossible.machine_contract_version = 'project-profile/1';
  impossible.declared_status = 'delivered';
  for (const record of Object.values(impossible.records)) {
    record.kind = 'spoofed';
  }
  assert.equal(validate(impossible), false, 'schema accepted a cross-type chimera');

  const impossibleProfile = structuredClone(
    project(registeredFixture('project-profile')).projection,
  );
  impossibleProfile.records['ACT-000001'] = {
    kind: 'actor',
    pointer: '/actors/0',
    value: { actor_id: 'ACT-000001' },
  };
  assert.equal(validate(impossibleProfile), false, 'Profile cannot own records');
});

test('Profile owns no records and Requirements projects its frozen owned maps', () => {
  const profile = project(registeredFixture('project-profile')).projection;
  assert.deepEqual(profile.records, {});

  const requirements = project(registeredFixture('requirements')).projection;
  for (const [id, kind] of [
    ['REQ-ORD-001', 'requirement'],
    ['ACT-000001', 'actor'],
    ['TRM-000001', 'term'],
    ['ASM-ORD-001', 'assumption'],
    ['BQ-ORD-001', 'blocking-question'],
    ['QLT-000001', 'quality-requirement'],
  ]) {
    assert.equal(requirements.records[id].kind, kind, id);
  }
  assert.equal(
    requirements.records['ACT-000001'].pointer,
    '/concept_catalog/ACT-000001',
  );
  assert.equal(
    requirements.records['REQ-ORD-001'].pointer,
    '/requirements/0',
  );
});

test('the frozen registry projects every audited owned container and semantic kind', () => {
  assert.equal(Object.isFrozen(CATALOG_PROJECTOR_REGISTRY), true);
  assert.deepEqual(Object.keys(CATALOG_PROJECTOR_REGISTRY), ARTIFACT_TYPES);

  const expected = {
    architecture: {
      SRC: 'evidence-source', DEC: 'decision', ACT: 'actor', STR: 'store',
      TRZ: 'trust-zone', BND: 'system-boundary', RSP: 'responsibility',
      IFC: 'interface-contract', DAT: 'data-ownership',
      TOP: 'runtime-topology', NOD: 'runtime-node', QLT: 'quality-contract',
      FLR: 'failure-handling', SEC: 'security-boundary', DEP: 'deployment',
      OBS: 'observability', RSK: 'risk', UNK: 'blocking-unknown',
    },
    'high-level-design': {
      SRC: 'evidence-source', CMP: 'component', CRS: 'component-responsibility',
      DEP: 'dependency', IAL: 'interface-allocation',
      DOR: 'data-ownership-reference', DFL: 'data-flow',
      HOP: 'data-flow-hop', SEQ: 'sequence', STP: 'sequence-step',
      FBR: 'failure-branch', UNK: 'blocking-unknown',
    },
    'detailed-design': {
      SRC: 'evidence-source', LAY: 'source-layout', FIL: 'file-change',
      SYM: 'symbol-change', SIG: 'signature', BEH: 'behavior',
      STA: 'state-transition', ERR: 'error-mapping', TXN: 'transaction-rule',
      DEP: 'dependency-change', SEC: 'security-boundary',
      OBS: 'observability-change', MIG: 'migration-rule',
      CON: 'concurrency-rule', UNK: 'blocking-unknown',
    },
    'test-spec': {
      SRC: 'evidence-source', FIX: 'fixture', SCH: 'schedule-fixture',
      FLT: 'fault-injection', TCS: 'test-case', STP: 'step',
      UNK: 'blocking-unknown',
    },
    'execution-plan': {
      SRC: 'evidence-source', TSK: 'task', UNK: 'blocking-unknown',
    },
    'increment-intent': {
      ACC: 'acceptance-criterion', DEC: 'decision',
    },
    'increment-design': {
      DEC: 'decision',
    },
  };

  for (const [artifactType, prefixKinds] of Object.entries(expected)) {
    const records = project(registeredFixture(artifactType)).projection.records;
    for (const [prefix, kind] of Object.entries(prefixKinds)) {
      const matches = Object.entries(records).filter(([id]) => id.startsWith(`${prefix}-`));
      assert.ok(matches.length > 0, `${artifactType} missing ${prefix}`);
      assert.ok(matches.every(([, descriptor]) => descriptor.kind === kind));
      assert.ok(matches.every(([, descriptor]) => (
        Object.keys(descriptor).join(',') === 'kind,pointer,value'
      )));
    }
  }
});

test('field projection uses RFC 6901 escaping and includes null primitive leaves', () => {
  const machine = machineFixture('architecture');
  machine.decision_brief.tradeoffs = {
    'a/b': { 'm~n': null },
  };
  const projection = project(registeredFixture('architecture', { machine })).projection;
  assert.equal(
    projection.fields['/decision_brief/tradeoffs/a~1b/m~0n'],
    null,
  );
  assert.equal(escapeJsonPointerToken('a/b~c'), 'a~1b~0c');
});

test('qualified references, coverage values, retired IDs and assertion IDs are fields, not owned records', () => {
  const machine = machineFixture('high-level-design');
  machine.components[0].responsibilities[0]
    .architecture_responsibility_refs = [{
      artifact_id: 'ARCH-ARC-001',
      record_id: 'RSP-999999',
    }];
  machine.id_ledger.retired_ids = ['CRS-999999'];
  machine.responsibility_coverage = [{
    upstream_ref: {
      artifact_id: 'ARCH-ARC-001', record_id: 'RSP-999999',
    },
    record_ids: ['CRS-000001'],
  }];
  const records = project(registeredFixture('high-level-design', { machine }))
    .projection.records;
  assert.equal(Object.hasOwn(records, 'RSP-999999'), false);
  assert.equal(Object.hasOwn(records, 'CRS-999999'), false);
});

test('effective status comes only from the registered node, not source frontmatter', () => {
  const fixture = registeredFixture('test-spec', {
    declaredStatus: 'ready',
    effectiveStatus: 'stale',
  });
  const projection = project(fixture).projection;
  assert.equal(projection.declared_status, 'ready');
  assert.equal(projection.effective_status, 'stale');
});

test('declared source status follows the type policy while effective status remains independent', () => {
  for (const [artifactType, declaredStatus] of [
    ['project-profile', 'draft'],
    ['requirements', 'blocked'],
    ['architecture', 'ready'],
    ['high-level-design', 'approval-required'],
    ['detailed-design', 'approval-required'],
    ['test-spec', 'approval-required'],
    ['execution-plan', 'approval-required'],
    ['increment-intent', 'ready'],
    // Both increment gates are approval gates: 'ready' is the status the
    // router's GATE_RULES map to 'author', so it can never open a gate.
    ['increment-design', 'ready'],
  ]) {
    assert.throws(
      () => project(registeredFixture(artifactType, { declaredStatus })),
      /declared status.*artifact type/i,
      artifactType,
    );
  }
});

test('hash verification occurs before UTF-8 decoding', () => {
  const fixture = registeredFixture('architecture');
  const invalid = Uint8Array.from([0xff, 0xfe, 0xfd]);
  assert.throws(
    () => projectRegisteredArtifact({
      sourceBytes: invalid,
      manifestNodeSnapshot: fixture.node,
      manifestProjectId: fixture.manifest.project_id,
    }),
    /content hash/i,
  );
});

test('rejects invalid UTF-8 and UTF-8 BOM after an exact full hash match', () => {
  const fixture = registeredFixture('architecture');
  const invalid = rebind(fixture, Uint8Array.from([0xff]));
  assert.throws(() => project(invalid), /UTF-8/i);

  const bom = rebind(fixture, Uint8Array.from([0xef, 0xbb, 0xbf, ...fixture.bytes]));
  assert.throws(() => project(bom), /BOM/i);
});

test('rejects missing, duplicate, wrongly-cased, nested, wrong-label, and unclosed Machine blocks', () => {
  const fixture = registeredFixture('architecture');
  const cases = [
    replaceSource(fixture, '## Machine Architecture', '## Narrative'),
    replaceSource(
      fixture,
      '## Machine Architecture',
      '## Machine Architecture\n```json\n{}\n```\n\n## Machine Architecture',
    ),
    replaceSource(fixture, '## Machine Architecture', '## machine architecture'),
    replaceSource(fixture, '## Machine Architecture', '### Machine Architecture'),
    replaceSource(fixture, '```json', '```JSON'),
    replaceSource(fixture, '\n```\n', '\n~~~\n'),
  ];
  for (const item of cases) {
    assert.throws(() => project(item), /Machine|heading|fence|block/i);
  }
});

test('Machine extraction follows CommonMark structure, not heading-like source lines', () => {
  const fixture = registeredFixture('architecture');
  const blockStart = '## Machine Architecture\n```json';
  const commented = replaceSource(
    replaceSource(fixture, blockStart, `<!--\n${blockStart}`),
    '\n```\n',
    '\n```\n-->\n',
  );
  assert.throws(() => project(commented), /Machine|CommonMark|heading|block/i);

  const indentedNarrative = replaceSource(
    fixture,
    '## Machine Architecture',
    '    ## Machine Architecture\n    ```json\n    {}\n    ```\n\n## Machine Architecture',
  );
  assert.equal(project(indentedNarrative).projection.artifact_type, 'architecture');

  const invalidBacktickInfoParagraph = replaceSource(
    fixture,
    '## Machine Architecture',
    '```foo`bar\nnot a CommonMark fence\n\n## Machine Architecture',
  );
  assert.equal(
    project(invalidBacktickInfoParagraph).projection.artifact_type,
    'architecture',
  );
});

test('Machine Markdown rejects mixed LF and CRLF line endings', () => {
  const fixture = registeredFixture('architecture');
  const mixed = rebind(
    fixture,
    new TextEncoder().encode(fixture.text.replace('# Fixture\n', '# Fixture\r\n')),
  );
  assert.throws(() => project(mixed), /line ending|LF|CRLF|mixed/i);
});

test('rejects duplicate JSON keys including escape-equivalent member names', () => {
  for (const machineJson of [
    '{"schema_version":"1.0","schema_version":"1.0"}',
    '{"schema_version":"1.0","schema_\\u0076ersion":"1.0"}',
  ]) {
    const fixture = registeredFixture('architecture', { machineJson });
    assert.throws(() => project(fixture), /duplicate object key/i);
  }
});

test('rejects escaped lone surrogates and non-finite JSON number results', () => {
  for (const machineJson of [
    '{"text":"\\ud800"}',
    '{"text":"\\udc00"}',
    '{"number":1e400}',
  ]) {
    assert.throws(
      () => project(registeredFixture('architecture', { machineJson })),
      /Machine JSON is invalid/i,
    );
  }
});

test('rejects oversized, over-deep, and non-object Machine JSON', () => {
  const tooLarge = `{"x":"${'a'.repeat((2 * 1024 * 1024) + 1)}"}`;
  assert.throws(
    () => project(registeredFixture('architecture', { machineJson: tooLarge })),
    /byte|size|limit/i,
  );

  let deep = '0';
  for (let index = 0; index < 130; index += 1) deep = `[${deep}]`;
  assert.throws(
    () => project(registeredFixture('architecture', { machineJson: deep })),
    /depth|nesting/i,
  );
  assert.throws(
    () => project(registeredFixture('architecture', { machineJson: '[]' })),
    /object/i,
  );
});

test('frontmatter and the immutable registered Manifest snapshot must agree', () => {
  const fixture = registeredFixture('architecture');
  assert.throws(
    () => project(replaceSource(fixture, 'project_id: catalog-project', 'project_id: other')),
    /project/i,
  );
  assert.throws(
    () => project(replaceSource(fixture, 'depends_on: []', 'depends_on: ["REQ-ORD-001"]')),
    /depends_on|relation/i,
  );
  const incompleteNode = structuredClone(fixture.node);
  delete incompleteNode.path;
  assert.throws(
    () => projectRegisteredArtifact({
      sourceBytes: fixture.bytes,
      manifestNodeSnapshot: incompleteNode,
      manifestProjectId: fixture.manifest.project_id,
    }),
    /node|snapshot|path/i,
  );

  const extraNode = structuredClone(fixture.node);
  extraNode.parallel_hash = fixture.node.content_hash;
  assert.throws(
    () => projectRegisteredArtifact({
      sourceBytes: fixture.bytes,
      manifestNodeSnapshot: extraNode,
      manifestProjectId: fixture.manifest.project_id,
    }),
    /node|snapshot|closed|shape/i,
  );

  let getterInvoked = false;
  const accessorNode = structuredClone(fixture.node);
  Object.defineProperty(accessorNode, 'content_hash', {
    enumerable: true,
    get() {
      getterInvoked = true;
      return fixture.node.content_hash;
    },
  });
  assert.throws(
    () => projectRegisteredArtifact({
      sourceBytes: fixture.bytes,
      manifestNodeSnapshot: accessorNode,
      manifestProjectId: fixture.manifest.project_id,
    }),
    /node|snapshot|data propert|accessor/i,
  );
  assert.equal(getterInvoked, false);

  let hashCoercionInvoked = false;
  const hostileHashNode = structuredClone(fixture.node);
  hostileHashNode.content_hash = {
    toString() {
      hashCoercionInvoked = true;
      return fixture.node.content_hash;
    },
  };
  assert.throws(
    () => projectRegisteredArtifact({
      sourceBytes: fixture.bytes,
      manifestNodeSnapshot: hostileHashNode,
      manifestProjectId: fixture.manifest.project_id,
    }),
    /content hash|nonempty string|snapshot/i,
  );
  assert.equal(hashCoercionInvoked, false);

  const proxiedNode = new Proxy(structuredClone(fixture.node), {});
  assert.throws(
    () => projectRegisteredArtifact({
      sourceBytes: fixture.bytes,
      manifestNodeSnapshot: proxiedNode,
      manifestProjectId: fixture.manifest.project_id,
    }),
    /proxy|clone|ordinary|snapshot/i,
  );

  const duplicateRelation = structuredClone(fixture.node);
  duplicateRelation.depends_on = ['REQ-ORD-001', 'REQ-ORD-001'];
  assert.throws(
    () => projectRegisteredArtifact({
      sourceBytes: fixture.bytes,
      manifestNodeSnapshot: duplicateRelation,
      manifestProjectId: fixture.manifest.project_id,
    }),
    /relation|unique|depends_on/i,
  );
});

test('Machine grammar permits blank lines but full Markdown has a fixed size limit', () => {
  const fixture = registeredFixture('architecture');
  const blankLine = replaceSource(
    fixture,
    '## Machine Architecture\n```json',
    '## Machine Architecture\n\n```json',
  );
  assert.equal(project(blankLine).projection.artifact_type, 'architecture');

  const oversizedText = `${new TextDecoder().decode(fixture.bytes)}\n${'x'.repeat((4 * 1024 * 1024) + 1)}`;
  const oversized = rebind(fixture, new TextEncoder().encode(oversizedText));
  assert.throws(() => project(oversized), /Markdown.*size|source.*limit/i);
});

test('rejects frontmatter/Machine/Manifest identity mismatch', () => {
  const fixture = registeredFixture('architecture');
  assert.throws(
    () => project(replaceSource(fixture, 'artifact_id: ARCH-ARC-001', 'artifact_id: ARCH-ARC-002')),
    /artifact_id|identity/i,
  );

  const machine = machineFixture('architecture');
  machine.architecture_id = 'ARCH-ARC-002';
  assert.throws(
    () => project(registeredFixture('architecture', { machine })),
    /Machine|identity|architecture_id/i,
  );
});

test('rejects projection-record spoofing, unsupported schemas, wrong containers and duplicate ownership', () => {
  const spoofed = machineFixture('architecture');
  spoofed.records = { 'ACT-999999': { kind: 'actor' } };
  assert.throws(
    () => project(registeredFixture('architecture', { machine: spoofed })),
    /root|key|shape|records/i,
  );

  const unsupported = machineFixture('architecture');
  unsupported.schema_version = '2.0';
  assert.throws(
    () => project(registeredFixture('architecture', { machine: unsupported })),
    /schema/i,
  );

  const wrongContainer = machineFixture('architecture');
  wrongContainer.actors[0].actor_id = 'RSP-000001';
  assert.throws(
    () => project(registeredFixture('architecture', { machine: wrongContainer })),
    /prefix|container|actor_id|identity/i,
  );

  const duplicate = machineFixture('test-spec');
  duplicate.cases[0].teardown[0].step_id = 'STP-000001';
  assert.throws(
    () => project(registeredFixture('test-spec', { machine: duplicate })),
    /duplicate|ownership/i,
  );
});

test('JCS follows RFC 8785 UTF-16 ordering, string escaping, -0 and finite number rendering', () => {
  const ordered = {};
  ordered['\u{1f600}'] = 'astral';
  ordered['\ufffd'] = 'replacement';
  ordered.a = '\b\t\n\f\r"\\';
  ordered.negativeZero = -0;
  ordered.boundary = 333333333.33333329;
  ordered.large = 1e30;
  assert.equal(
    canonicalizeJcs(ordered),
    '{"a":"\\b\\t\\n\\f\\r\\\"\\\\","boundary":333333333.3333333,"large":1e+30,"negativeZero":0,"😀":"astral","�":"replacement"}',
  );
  assert.equal(canonicalizeJcs(JSON.parse('{"n":1.0}')), '{"n":1}');
  assert.equal(canonicalizeJcs(JSON.parse('{"n":1e0}')), '{"n":1}');
  assert.equal(
    canonicalizeJcs(JSON.parse('[333333333.33333329,1E30,4.50,2e-3,1e-27]')),
    '[333333333.3333333,1e+30,4.5,0.002,1e-27]',
  );
  assert.equal(
    canonicalizeJcs([Number.MIN_VALUE, Number.MAX_VALUE]),
    '[5e-324,1.7976931348623157e+308]',
  );
  assert.throws(() => canonicalizeJcs({ n: Infinity }), /finite/i);
  assert.throws(() => canonicalizeJcs({ text: '\ud800' }), /Unicode|surrogate/i);
  assert.throws(() => canonicalizeJcs({ '\udc00': 1 }), /Unicode|surrogate/i);
});

test('record and field locators resolve only from the same projection', () => {
  const fixture = registeredFixture('architecture');
  const receipt = project(fixture);
  assert.equal(
    resolveContentLocator(receipt, { kind: 'record', value: 'ACT-000001' }).kind,
    'actor',
  );
  assert.equal(
    resolveContentLocator(receipt, {
      kind: 'field', value: '/architecture_id',
    }),
    'ARCH-ARC-001',
  );
  assert.throws(
    () => resolveContentLocator(receipt, { kind: 'record', value: 'ACT-999999' }),
    /resolve|record/i,
  );
  assert.throws(
    () => resolveContentLocator(
      { projection: receipt.projection },
      { kind: 'record', value: 'ACT-000001' },
    ),
    /projector-issued|receipt/i,
  );

  let getterInvoked = false;
  const accessorLocator = { kind: 'record' };
  Object.defineProperty(accessorLocator, 'value', {
    enumerable: true,
    get() {
      getterInvoked = true;
      return 'ACT-000001';
    },
  });
  assert.throws(
    () => resolveContentLocator(receipt, accessorLocator),
    /data property|locator|ordinary/i,
  );
  assert.equal(getterInvoked, false);

  const nullPrototypeLocator = Object.assign(Object.create(null), {
    kind: 'record',
    value: 'ACT-000001',
  });
  assert.throws(
    () => resolveContentLocator(receipt, nullPrototypeLocator),
    /ordinary|locator/i,
  );
});

test('approval locators resolve only through a matching exact-hash Manifest ledger', () => {
  const base = registeredFixture('architecture', { effectiveStatus: 'approved' });
  const approval = {
    artifact_id: base.node.artifact_id,
    approved_by: 'human-reviewer',
    reason: 'reviewed exact bytes',
    content_hash: base.node.content_hash,
  };
  const fixture = {
    ...base,
    manifest: { ...base.manifest, approvals: [approval] },
  };
  const receipt = project(fixture);
  assert.deepEqual(
    resolveApprovalLocator(
      receipt,
      { kind: 'approval', value: base.node.artifact_id },
      fixture.manifest,
    ),
    approval,
  );

  const stale = structuredClone(fixture.manifest);
  stale.approvals[0].content_hash = `sha256:${'0'.repeat(64)}`;
  assert.throws(
    () => resolveApprovalLocator(
      receipt,
      { kind: 'approval', value: base.node.artifact_id },
      stale,
    ),
    /approval|hash/i,
  );

  const wrongStatus = structuredClone(fixture.manifest);
  wrongStatus.artifacts[base.node.artifact_id].status = 'stale';
  assert.throws(
    () => resolveApprovalLocator(
      receipt,
      { kind: 'approval', value: base.node.artifact_id },
      wrongStatus,
    ),
    /approved|status|snapshot/i,
  );

  const profile = registeredFixture('project-profile', { effectiveStatus: 'approved' });
  const profileManifest = structuredClone(profile.manifest);
  profileManifest.approvals = [{
    artifact_id: profile.node.artifact_id,
    approved_by: 'human-reviewer',
    reason: 'not an approval-bearing type',
    content_hash: profile.node.content_hash,
  }];
  assert.throws(
    () => resolveApprovalLocator(
      project(profile),
      { kind: 'approval', value: profile.node.artifact_id },
      profileManifest,
    ),
    /requirements|architecture|approval-bearing|type/i,
  );

  const incomplete = {
    artifacts: structuredClone(fixture.manifest.artifacts),
    approvals: structuredClone(fixture.manifest.approvals),
  };
  assert.throws(
    () => resolveApprovalLocator(
      receipt,
      { kind: 'approval', value: base.node.artifact_id },
      incomplete,
    ),
    /Manifest|schema_version|project_id|workflow_state|edges|execution_state/i,
  );

  const splicedProject = structuredClone(fixture.manifest);
  splicedProject.project_id = 'different-project';
  assert.throws(
    () => resolveApprovalLocator(
      receipt,
      { kind: 'approval', value: base.node.artifact_id },
      splicedProject,
    ),
    /project|snapshot|authority/i,
  );

  const splicedNode = structuredClone(fixture.manifest);
  splicedNode.artifacts[base.node.artifact_id].depends_on = ['REQ-ALT-001'];
  splicedNode.artifacts['REQ-ALT-001'] = {
    artifact_id: 'REQ-ALT-001',
    artifact_type: 'requirements',
    status: 'approved',
    path: '.ai-sdlc/artifacts/REQ-ALT-001.md',
    content_hash: `sha256:${'a'.repeat(64)}`,
    depends_on: [],
    satisfies: [],
    verified_by: [],
    implemented_by: [],
    supersedes: [],
  };
  assert.throws(
    () => resolveApprovalLocator(
      receipt,
      { kind: 'approval', value: base.node.artifact_id },
      splicedNode,
    ),
    /node|relation|snapshot|authority|bytes/i,
  );

  const invalidLedger = structuredClone(fixture.manifest);
  invalidLedger.invalidations.push({
    source: base.node.artifact_id,
    affected: ['ARCH-GHO-999'],
    reason: 'ghost target',
  });
  assert.throws(
    () => resolveApprovalLocator(
      receipt,
      { kind: 'approval', value: base.node.artifact_id },
      invalidLedger,
    ),
    /invalidation|registered|ledger|artifact_id/i,
  );
});

test('execution-plan projection rejects materialization-critical shape confusion', () => {
  const malformedCoverage = machineFixture('execution-plan');
  malformedCoverage.coverage = 'not-an-object';
  assert.throws(
    () => project(registeredFixture('execution-plan', { machine: malformedCoverage })),
    /coverage|shape|object/i,
  );

  const malformedWrites = machineFixture('execution-plan');
  malformedWrites.tasks[0].authorized_writes = 'not-an-array';
  assert.throws(
    () => project(registeredFixture('execution-plan', { machine: malformedWrites })),
    /authorized_writes|task|array|shape/i,
  );
});

function intentMachine(options = {}) {
  return machineFixture('increment-intent', options);
}

function designMachine(options = {}) {
  return machineFixture('increment-design', options);
}

function projectIncrement(artifactType, machine, options = {}) {
  return project(registeredFixture(artifactType, { machine, ...options }));
}

function rejectsIntent(mutate, pattern, { machine: variant, ...options } = {}) {
  const machine = intentMachine(variant ?? {});
  mutate(machine);
  assert.throws(
    () => projectIncrement('increment-intent', machine, options),
    pattern,
  );
}

function rejectsDesign(mutate, pattern, { machine: variant, ...options } = {}) {
  const machine = designMachine(variant ?? {});
  mutate(machine);
  assert.throws(
    () => projectIncrement('increment-design', machine, options),
    pattern,
  );
}

test('both increment Machine roots are closed and bound to their exact ID family', () => {
  assert.equal(
    projectIncrement('increment-intent', intentMachine()).projection
      .machine_heading,
    'Machine Increment Intent',
  );
  assert.equal(
    projectIncrement('increment-design', designMachine()).projection
      .machine_heading,
    'Machine Increment Design',
  );

  rejectsIntent((m) => { m.status = 'blocked'; }, /root|closed|shape/i);
  rejectsIntent((m) => { delete m.non_goals; }, /root|closed|shape/i);
  rejectsIntent((m) => { m.artifact_type = 'increment-design'; }, /artifact_type/i);
  rejectsIntent((m) => { m.schema_version = '2.0'; }, /schema/i);
  rejectsDesign((m) => { m.upstream_artifacts = []; }, /root|closed|shape/i);
  rejectsDesign((m) => { delete m.red_bindings; }, /root|closed|shape/i);

  for (const [artifactType, artifactId] of [
    ['increment-intent', 'DSN-INC-001'],
    ['increment-intent', 'INT-INC-1'],
    ['increment-design', 'INT-INC-001'],
    ['increment-design', 'DSN-inc-001'],
  ]) {
    assert.throws(
      () => project(registeredFixture(artifactType, { artifactId })),
      /identity|invalid for its type/i,
      `${artifactType}:${artifactId}`,
    );
  }
});

test('impact_probe is one closed four-dimension record of observed triples', () => {
  for (const state of ['unknown', 'assumed', 'observed ', 'Observed']) {
    rejectsIntent(
      (m) => { m.impact_probe.data_model_reach.state = state; },
      /observed|state/i,
    );
  }
  rejectsIntent(
    (m) => { delete m.impact_probe.module_boundary_reach; },
    /impact_probe|closed|shape/i,
  );
  rejectsIntent(
    (m) => { m.impact_probe.extra_reach = { value: false, state: 'observed', source: 'x' }; },
    /impact_probe|closed|shape/i,
  );
  rejectsIntent(
    (m) => { m.impact_probe.data_model_reach.value = 'false'; },
    /value|boolean/i,
  );
  rejectsIntent(
    (m) => { m.impact_probe.data_model_reach.source = ''; },
    /source|nonempty/i,
  );
  rejectsIntent(
    (m) => { m.impact_probe.data_model_reach.confidence = 'high'; },
    /probe|closed|shape/i,
  );
  rejectsIntent(
    (m) => { m.impact_probe = [m.impact_probe]; },
    /impact_probe|object|shape/i,
  );
});

test('the shared decision node is closed with a fixed provenance enum', () => {
  for (const provenance of ['agent-decided', 'inferred', 'user decided', '']) {
    rejectsIntent(
      (m) => { m.decisions[0].provenance = provenance; },
      /provenance/i,
    );
    rejectsDesign(
      (m) => { m.decisions[0].provenance = provenance; },
      /provenance/i,
    );
  }
  for (const provenance of [
    'user-decided', 'recommended-accepted', 'agent-observed',
  ]) {
    const machine = designMachine();
    machine.decisions[0].provenance = provenance;
    assert.equal(
      projectIncrement('increment-design', machine).projection.artifact_type,
      'increment-design',
    );
  }

  rejectsIntent((m) => { m.decisions[0].confidence = 1; }, /decision|closed|shape/i);
  rejectsIntent((m) => { m.decisions[0].options[0].weight = 1; }, /option|closed|shape/i);
  rejectsIntent(
    (m) => { m.decisions[0].options = [{ label: 'light', rejected_reason: null }]; },
    /option/i,
  );
  rejectsIntent(
    (m) => { m.decisions[0].options[1].rejected_reason = null; },
    /rejected_reason|option/i,
  );
  rejectsIntent(
    (m) => { m.decisions[0].options[0].rejected_reason = 'chosen anyway'; },
    /rejected_reason|option/i,
  );
  rejectsIntent((m) => { m.decisions[0].chosen = 'neither'; }, /chosen|option/i);
  rejectsIntent(
    (m) => { m.decisions[0].options[1].label = 'light'; },
    /label|unique|option/i,
  );
  rejectsIntent((m) => { m.decisions[0].decision_id = 'DEC-0001'; }, /DEC|decision_id|identity|prefix/i);
});

test('the increment-intent status chain binds probe, track, questions and status', () => {
  const light = projectIncrement('increment-intent', intentMachine());
  assert.equal(light.projection.declared_status, 'approval-required');

  const blocked = projectIncrement(
    'increment-intent',
    intentMachine({ track: 'full_chain' }),
    { declaredStatus: 'blocked' },
  );
  assert.equal(blocked.projection.declared_status, 'blocked');

  rejectsIntent(
    (m) => { m.impact_probe.public_interface_reach.value = true; },
    /blocking_questions|track|probe|dimension/i,
  );
  rejectsIntent(
    (m) => {
      m.blocking_questions.push({
        question_id: 'BQ-000001',
        question: 'Does this cross a boundary?',
        reason: 'REQUIRES_FULL_CHAIN',
        fact_refs: ['module_boundary_reach'],
      });
    },
    /blocking_questions|track|probe|dimension/i,
  );
  rejectsIntent(
    (m) => { m.impact_probe.public_interface_reach.value = false; },
    /blocking_questions|track|probe|dimension/i,
    { machine: { track: 'full_chain' }, declaredStatus: 'blocked' },
  );
  rejectsIntent(
    (m) => { m.blocking_questions[0].fact_refs = ['data_model_reach']; },
    /blocking_questions|fact_refs|dimension/i,
    { machine: { track: 'full_chain' }, declaredStatus: 'blocked' },
  );
  rejectsIntent(
    (m) => { m.blocking_questions[0].reason = 'NEEDS_REVIEW'; },
    /reason|REQUIRES_FULL_CHAIN/,
    { machine: { track: 'full_chain' }, declaredStatus: 'blocked' },
  );
  rejectsIntent(
    (m) => { m.blocking_questions[0].fact_refs = ['lib/fixture.mjs:1']; },
    /fact_refs|dimension/i,
    { machine: { track: 'full_chain' }, declaredStatus: 'blocked' },
  );
  rejectsIntent(
    () => {},
    /status|blocked|approval-required/i,
    { machine: { track: 'full_chain' }, declaredStatus: 'approval-required' },
  );
  rejectsIntent(() => {}, /status|blocked|approval-required/i, {
    declaredStatus: 'blocked',
  });
});

test('track_decision resolves to its own decision and carries the fixed reason', () => {
  rejectsIntent((m) => { m.track_decision.value = 'full-chain'; }, /track_decision|value/i);
  rejectsIntent((m) => { m.track_decision.reason = 'REQUIRES_FULL_CHAIN'; }, /reason/i);
  rejectsIntent(
    (m) => { m.track_decision.reason = null; },
    /reason/i,
    { machine: { track: 'full_chain' }, declaredStatus: 'blocked' },
  );
  rejectsIntent(
    (m) => { m.track_decision.reason = 'BECAUSE'; },
    /reason/i,
    { machine: { track: 'full_chain' }, declaredStatus: 'blocked' },
  );
  rejectsIntent((m) => { m.track_decision.decision_ref = 'DEC-000009'; }, /decision_ref|resolve/i);
  rejectsIntent((m) => { m.decisions[0].chosen = 'full_chain'; }, /chosen|decision_ref|option/i);
  rejectsIntent((m) => { m.track_decision.owner = 'agent'; }, /track_decision|closed|shape/i);
});

test('acceptance and question identities are unique, well-formed and container-bound', () => {
  rejectsIntent((m) => { m.acceptance[0].acceptance_id = 'ACC-1'; }, /ACC|acceptance_id|identity|prefix/i);
  rejectsIntent((m) => { m.acceptance[0].acceptance_id = 'DEC-000002'; }, /acceptance_id|prefix|container|identity/i);
  rejectsIntent((m) => { m.acceptance[0].then = ''; }, /then|nonempty/i);
  rejectsIntent((m) => { m.acceptance[0].and = 'extra'; }, /acceptance|closed|shape/i);
  rejectsIntent((m) => { m.acceptance = []; }, /acceptance/i);
  rejectsIntent(
    (m) => { m.acceptance.push(structuredClone(m.acceptance[0])); },
    /duplicate|unique|ownership/i,
  );
  rejectsIntent(
    (m) => { m.decisions.push(structuredClone(m.decisions[0])); },
    /duplicate|unique|ownership/i,
  );
  rejectsIntent((m) => { m.non_goals = []; }, /non_goals/i);
  rejectsIntent((m) => { m.non_goals = ['a', 'a']; }, /non_goals|unique/i);
  rejectsIntent(
    (m) => { m.blocking_questions[0].question_id = 'BQ-INC-001'; },
    /BQ|question_id|identity|prefix/i,
    { machine: { track: 'full_chain' }, declaredStatus: 'blocked' },
  );
});

test('delta_scope paths reuse the detailed-design path-safety rule set', () => {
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
    const machine = designMachine();
    machine.delta_scope[0].path = `lib${separator}fixture.mjs`;
    assert.throws(
      () => projectIncrement('increment-design', machine),
      /path|confusable|separator|POSIX/i,
      label,
    );
  }

  for (const unsafe of [
    '/lib/fixture.mjs',
    'C:/lib/fixture.mjs',
    'c:/lib/fixture.mjs',
    'C:outside',
    'lib\\fixture.mjs',
    '\\\\host\\share\\fixture.mjs',
    'lib/../etc/passwd',
    './lib/fixture.mjs',
    'lib//fixture.mjs',
    'lib/fixture.mjs/',
    'lib/fixture\u0000.mjs',
    'lib/fixture.mjs:stream',
    'lib/cafe\u0301.mjs',
    '',
    '   ',
  ]) {
    const machine = designMachine();
    machine.delta_scope[0].path = unsafe;
    assert.throws(
      () => projectIncrement('increment-design', machine),
      /path|separator|traversal|control|colon|relative|normaliz|NFC|nonempty/i,
      JSON.stringify(unsafe),
    );
  }

  rejectsDesign((m) => { m.delta_scope[0].change_kind = 'update'; }, /change_kind/i);
  rejectsDesign((m) => { m.delta_scope = []; }, /delta_scope/i);
  rejectsDesign((m) => { m.delta_scope[0].acceptance_refs = []; }, /acceptance_refs/i);
  rejectsDesign((m) => { m.delta_scope[0].rationale = ''; }, /rationale/i);
  rejectsDesign(
    (m) => { m.delta_scope[0].rationale = m.delta_scope[0].path; },
    /rationale/i,
  );
  rejectsDesign((m) => { m.delta_scope[0].owner = 'team'; }, /delta_scope|closed|shape/i);

  const wholeFile = designMachine();
  wholeFile.delta_scope[0].symbol = null;
  assert.equal(
    projectIncrement('increment-design', wholeFile).projection.artifact_type,
    'increment-design',
  );
  rejectsDesign((m) => { m.delta_scope[0].symbol = ''; }, /symbol/i);
});

test('acceptance and red_bindings hold a bidirectional coverage iff', () => {
  rejectsDesign(
    (m) => { m.red_bindings[0].acceptance_id = 'ACC-000002'; },
    /coverage|acceptance|binding|resolve/i,
  );
  rejectsDesign((m) => { m.red_bindings = []; }, /coverage|acceptance|binding/i);
  rejectsDesign(
    (m) => {
      m.delta_scope[0].acceptance_refs = ['ACC-000001', 'ACC-000002'];
    },
    /coverage|acceptance|binding/i,
  );
  rejectsDesign(
    (m) => { m.red_bindings.push(structuredClone(m.red_bindings[0])); },
    /duplicate|unique|acceptance/i,
  );
  rejectsDesign(
    (m) => {
      m.blocking_questions.push({
        question_id: 'BQ-000001',
        question: 'Can this RED be observed here?',
        affected_acceptance_ids: ['ACC-000001'],
        fact_refs: [],
      });
    },
    /coverage|acceptance|binding|blocked/i,
    { declaredStatus: 'blocked' },
  );
  rejectsDesign(
    (m) => { m.blocking_questions[0].affected_acceptance_ids = ['ACC-000002']; },
    /coverage|acceptance|affected/i,
    { machine: { blocked: true }, declaredStatus: 'blocked' },
  );
  rejectsDesign(
    (m) => { m.blocking_questions[0].affected_acceptance_ids = []; },
    /affected_acceptance_ids/i,
    { machine: { blocked: true }, declaredStatus: 'blocked' },
  );
  rejectsDesign(
    (m) => { m.blocking_questions[0].reason = 'REQUIRES_FULL_CHAIN'; },
    /blocking|closed|shape/i,
    { machine: { blocked: true }, declaredStatus: 'blocked' },
  );

  const blocked = projectIncrement(
    'increment-design',
    designMachine({ blocked: true }),
    { declaredStatus: 'blocked' },
  );
  assert.equal(blocked.projection.declared_status, 'blocked');

  // A boundary that cannot yet be safely scoped has no delta_scope entry at
  // all; the contract still requires that artifact to register as blocked.
  const unscopable = designMachine();
  unscopable.blocking_questions.push({
    question_id: 'BQ-000001',
    question: 'Which write boundary can safely carry the second acceptance?',
    affected_acceptance_ids: ['ACC-000002'],
    fact_refs: ['lib/fixture.mjs:1'],
  });
  const unscopableProjection = projectIncrement(
    'increment-design',
    unscopable,
    { declaredStatus: 'blocked' },
  ).projection;
  assert.equal(unscopableProjection.declared_status, 'blocked');
  assert.equal(unscopableProjection.records['BQ-000001'].kind, 'blocking-question');
  /*
   * The status iff runs in both directions against the *approval gate*
   * pair of statuses: an unblocked Design declares approval-required (it
   * is an approval gate, exactly like increment-intent and architecture),
   * a blocked one declares blocked. 'ready' is not a legal declared status
   * for this type at all - the router's GATE_RULES map it to 'author', so
   * a 'ready' Design could never open the gate.
   */
  rejectsDesign(() => {}, /status|blocked/i, { declaredStatus: 'blocked' });
  rejectsDesign(() => {}, /status|blocked/i, {
    machine: { blocked: true },
    declaredStatus: 'approval-required',
  });
  rejectsDesign(() => {}, /declared status.*artifact type/i, {
    declaredStatus: 'ready',
  });
  assert.equal(
    projectIncrement('increment-design', designMachine()).projection
      .declared_status,
    'approval-required',
  );
});

test('every red binding compiles one currently observed failing command', () => {
  rejectsDesign((m) => { m.red_bindings[0].expected_exit_code = 0; }, /exit_code/i);
  rejectsDesign((m) => { m.red_bindings[0].expected_exit_code = 1.5; }, /exit_code/i);
  rejectsDesign((m) => { m.red_bindings[0].expected_exit_code = '1'; }, /exit_code/i);
  rejectsDesign((m) => { m.red_bindings[0].command = ''; }, /command/i);
  rejectsDesign((m) => { m.red_bindings[0].timeout_ms = 10; }, /binding|closed|shape/i);
  rejectsDesign(
    (m) => { m.red_bindings[0].red_observation.operator = 'not-equal'; },
    /operator/i,
  );
  rejectsDesign(
    (m) => { m.red_bindings[0].red_observation.observed_value = 'observed'; },
    /observed_value|expected_value|unequal/i,
  );
  rejectsDesign(
    (m) => {
      m.red_bindings[0].red_observation.assertion_id = 'INT-INC-001#ACC-000001::red';
    },
    /assertion_id/i,
  );
  rejectsDesign(
    (m) => {
      m.red_bindings[0].red_observation.assertion_id = 'DSN-INC-001#ACC-000002::red';
    },
    /assertion_id/i,
  );
  rejectsDesign(
    (m) => { m.red_bindings[0].red_observation.expected_exit_code = 1; },
    /observation|closed|shape/i,
  );
});

test('upstream_refs bind the ready Profile and approved intent in frontmatter order', () => {
  rejectsDesign((m) => { m.upstream_refs.reverse(); }, /upstream/i);
  rejectsDesign((m) => { m.upstream_refs[0].status = 'approved'; }, /upstream|status/i);
  rejectsDesign((m) => { m.upstream_refs[1].status = 'ready'; }, /upstream|status/i);
  rejectsDesign((m) => { m.upstream_refs[1].artifact_type = 'requirements'; }, /upstream|artifact_type/i);
  rejectsDesign((m) => { m.upstream_refs[1].artifact_id = 'INT-INC-01'; }, /upstream|artifact_id|identity/i);
  rejectsDesign((m) => { m.upstream_refs[0].content_hash = 'sha256:zz'; }, /hash/i);
  rejectsDesign((m) => { m.upstream_refs[0].revision = 3; }, /upstream|closed|shape/i);
  rejectsDesign((m) => { m.upstream_refs.pop(); }, /upstream/i);
  rejectsDesign(
    (m) => { m.upstream_refs[1].artifact_id = 'INT-INC-002'; },
    /upstream|depends_on/i,
  );
});

test('increment rejections never echo Machine keys or values', () => {
  const marker = 'zzsecretzz';
  const cases = [
    () => {
      const machine = intentMachine();
      machine[marker] = marker;
      return () => projectIncrement('increment-intent', machine);
    },
    () => {
      const machine = intentMachine();
      machine.impact_probe.data_model_reach.state = marker;
      return () => projectIncrement('increment-intent', machine);
    },
    () => {
      const machine = intentMachine();
      machine.decisions[0].provenance = marker;
      return () => projectIncrement('increment-intent', machine);
    },
    () => {
      const machine = designMachine();
      machine.delta_scope[0].path = `lib/${marker}\u2044x.mjs`;
      return () => projectIncrement('increment-design', machine);
    },
    () => {
      const machine = designMachine();
      machine.delta_scope[0].change_kind = marker;
      return () => projectIncrement('increment-design', machine);
    },
    () => {
      const machine = designMachine();
      machine.red_bindings[0].red_observation.operator = marker;
      return () => projectIncrement('increment-design', machine);
    },
  ];
  for (const build of cases) {
    const run = build();
    assert.throws(run, (error) => {
      assert.equal(
        error.message.includes(marker),
        false,
        `message echoed a value: ${error.message}`,
      );
      return true;
    });
  }
});

/*
 * The light track's two gates are approval gates in exactly the sense the
 * full chain's are: an Increment Intent and an Increment Design reach
 * 'approved' through the same hash-bound approval transaction. Their
 * receipts must therefore re-verify against the approval ledger the same
 * way, or nothing downstream (planning contexts, Plan upstream authority,
 * the router's projection pass) can prove the approval it is relying on
 * still binds the projected bytes.
 */
test('approval locators resolve the increment gates against the same exact-hash ledger', () => {
  for (const artifactType of ['increment-intent', 'increment-design']) {
    const base = registeredFixture(artifactType, {
      effectiveStatus: 'approved',
    });
    const approval = {
      artifact_id: base.node.artifact_id,
      approved_by: 'increment-owner',
      reason: 'reviewed exact increment bytes',
      content_hash: base.node.content_hash,
    };
    const manifest = { ...base.manifest, approvals: [approval] };
    const receipt = project({ ...base, manifest });
    const locator = { kind: 'approval', value: base.node.artifact_id };

    assert.deepEqual(
      resolveApprovalLocator(receipt, locator, manifest),
      approval,
      artifactType,
    );
    assert.equal(
      Object.isFrozen(resolveApprovalLocator(receipt, locator, manifest)),
      true,
      artifactType,
    );

    const stale = structuredClone(manifest);
    stale.approvals[0].content_hash = `sha256:${'0'.repeat(64)}`;
    assert.throws(
      () => resolveApprovalLocator(receipt, locator, stale),
      /approval|hash/i,
      artifactType,
    );

    const missing = structuredClone(manifest);
    missing.approvals = [];
    assert.throws(
      () => resolveApprovalLocator(receipt, locator, missing),
      /one exact-hash approval/i,
      artifactType,
    );

    const duplicated = structuredClone(manifest);
    duplicated.approvals.push(structuredClone(approval));
    assert.throws(
      () => resolveApprovalLocator(receipt, locator, duplicated),
      /one exact-hash approval/i,
      artifactType,
    );

    const unapproved = structuredClone(manifest);
    unapproved.artifacts[base.node.artifact_id].status = 'approval-required';
    assert.throws(
      () => resolveApprovalLocator(receipt, locator, unapproved),
      /approved|status|snapshot/i,
      artifactType,
    );
  }

  // Types that carry no approval gate stay rejected.
  const profile = registeredFixture('project-profile', {
    effectiveStatus: 'approved',
  });
  const profileManifest = structuredClone(profile.manifest);
  profileManifest.approvals = [{
    artifact_id: profile.node.artifact_id,
    approved_by: 'human-reviewer',
    reason: 'not an approval-bearing type',
    content_hash: profile.node.content_hash,
  }];
  assert.throws(
    () => resolveApprovalLocator(
      project(profile),
      { kind: 'approval', value: profile.node.artifact_id },
      profileManifest,
    ),
    /approval-bearing|type/i,
  );
});
