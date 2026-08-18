import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  AUTHORING_PHASES,
  AUTHORING_ROUTE_MATRIX,
  routeManifest,
} from '../../lib/router.mjs';
import { ARTIFACT_STATUSES, newManifest } from '../../lib/manifest.mjs';
import { parseFrontmatter } from '../../lib/frontmatter.mjs';

const skillFile = fileURLToPath(
  new URL('../../skills/using-ai-sdlc/SKILL.md', import.meta.url),
);
const TYPE_IDS = {
  'project-profile': 'PROF-MTX-001',
  requirements: 'REQ-MTX-001',
  architecture: 'ARCH-MTX-001',
  'high-level-design': 'HLD-MTX-001',
  'detailed-design': 'DLD-MTX-001',
  'test-spec': 'TEST-MTX-001',
  'execution-plan': 'PLAN-MTX-001',
};
const NON_GATE_RULES = {
  draft: 'author',
  'approval-required': 'author',
  approved: 'satisfied',
  stale: 'author',
  ready: 'satisfied',
  'in-progress': 'author',
  implemented: 'satisfied',
  completed: 'satisfied',
  verified: 'satisfied',
  delivered: 'satisfied',
  blocked: 'blocked',
  superseded: 'ignored',
};
/*
 * Hand-written, deliberately NOT imported from lib/router.mjs (GATE_RULES
 * is not even exported there) - this is the verifier-independence mirror
 * the deepEqual below checks the real AUTHORING_ROUTE_MATRIX against, so it
 * must be updated by hand whenever the real table changes, never copied.
 *
 * verified reads 'satisfied' here, mirroring NON_GATE_RULES.verified below,
 * for the same reason lib/router.mjs:66-84 documents at the real row:
 * finalizeDelivery (lib/delivery-transaction.mjs:441) is the ONLY site in
 * lib/ that ever writes status 'verified', and only onto
 * TRACK_TYPE_POLICY[track].coverage_tests ('test-spec' or
 * 'increment-design', lib/graph.mjs) - never 'requirements' or
 * 'architecture', the two gated types this file's manifestAt() drives
 * through every status. test-spec is a NON-gate phase (NON_GATE_RULES
 * already reads 'satisfied' here); increment-design is a gate phase but is
 * not one of AUTHORING_PHASES, so this file's loop never reaches it either
 * - this row is exercised here only for completeness of the status/rule
 * matrix, not because a live requirements/architecture node can reach
 * 'verified'.
 */
const GATE_RULES = {
  draft: 'author',
  'approval-required': 'approval',
  approved: 'satisfied',
  stale: 'author',
  ready: 'author',
  'in-progress': 'author',
  implemented: 'author',
  completed: 'author',
  verified: 'satisfied',
  delivered: 'author',
  blocked: 'blocked',
  superseded: 'ignored',
};

function node(id, type, status) {
  return {
    artifact_id: id,
    artifact_type: type,
    status,
    path: `.ai-sdlc/artifacts/${id}.md`,
    content_hash: `sha256:${'b'.repeat(64)}`,
    depends_on: [],
    satisfies: [],
    verified_by: [],
    implemented_by: [],
    supersedes: [],
  };
}

function add(manifest, phase, status) {
  const id = TYPE_IDS[phase.artifact_type];
  manifest.artifacts[id] = node(id, phase.artifact_type, status);
  if (phase.approval_gate && status === 'approved') {
    manifest.approvals.push({
      artifact_id: id,
      approved_by: 'reviewer',
      reason: 'test approval',
      content_hash: manifest.artifacts[id].content_hash,
    });
  }
}

function manifestAt(phaseIndex, status) {
  const manifest = newManifest('matrix');
  manifest.workflow_state = 'DESIGN_DERIVATION';
  for (let index = 0; index < phaseIndex; index += 1) {
    const phase = AUTHORING_PHASES[index];
    add(manifest, phase, phase.approval_gate ? 'approved' : 'ready');
  }
  add(manifest, AUTHORING_PHASES[phaseIndex], status);
  return manifest;
}

test('authoring route matrix implements every status for every phase', () => {
  assert.deepEqual(
    [...ARTIFACT_STATUSES].sort(),
    Object.keys(NON_GATE_RULES).sort(),
  );
  assert.deepEqual(
    [...ARTIFACT_STATUSES].sort(),
    Object.keys(GATE_RULES).sort(),
  );

  for (const [phaseIndex, phase] of AUTHORING_PHASES.entries()) {
    const expectedRules = phase.approval_gate
      ? GATE_RULES
      : NON_GATE_RULES;
    assert.deepEqual(
      AUTHORING_ROUTE_MATRIX[phase.artifact_type],
      expectedRules,
      `${phase.artifact_type} matrix`,
    );

    for (const status of ARTIFACT_STATUSES) {
      const result = routeManifest(manifestAt(phaseIndex, status));
      const rule = expectedRules[status];
      if (rule === 'author') {
        assert.equal(result.action, 'invoke-skill');
        assert.equal(result.next_skill, phase.skill);
        assert.deepEqual(result.selected_artifact_ids, [
          TYPE_IDS[phase.artifact_type],
        ]);
      } else if (rule === 'approval') {
        assert.equal(result.action, 'request-approval');
        assert.equal(result.next_skill, null);
      } else if (rule === 'blocked') {
        assert.equal(result.blocked, true);
        assert.equal(result.reason_code, 'ARTIFACT_BLOCKED');
      } else if (rule === 'ignored') {
        assert.equal(result.action, 'invoke-skill');
        assert.equal(result.next_skill, phase.skill);
        assert.equal(result.reason_code, 'MISSING_ARTIFACT');
        assert.deepEqual(result.selected_artifact_ids, []);
      } else {
        assert.notEqual(
          result.reason_code,
          'ARTIFACT_BLOCKED',
          `${phase.artifact_type}/${status}`,
        );
        if (phaseIndex < AUTHORING_PHASES.length - 1) {
          assert.equal(
            result.next_skill,
            AUTHORING_PHASES[phaseIndex + 1].skill,
            `${phase.artifact_type}/${status}`,
          );
        }
      }
    }
  }
});

test('using-ai-sdlc declares a parseable machine contract and portable route command', async () => {
  const text = await readFile(skillFile, 'utf8');
  const match = text.match(
    /```yaml\n(skill_contract: \{[^\n]+\})\n```/,
  );
  assert.notEqual(match, null, 'missing one-line skill_contract YAML');
  const wrapped = `---\n${match[1]}\n---\n`;
  const { attributes } = parseFrontmatter(wrapped);
  assert.deepEqual(attributes.skill_contract, {
    reads: [
      '.ai-sdlc/manifest.json',
      'registered artifact files',
    ],
    preconditions: ['project root is discoverable'],
    writes: [],
    validators: [
      'artifact-graph route <project-root>',
    ],
    on_success: 'perform returned action and invoke only returned next_skill',
    on_failure: 'stop only when route action is blocked',
    next_state: 'determined by route result',
  });
  assert.doesNotMatch(text, /\bgit\b|\$\(/i);
  assert.doesNotMatch(text, /node scripts\/artifact-graph\.mjs/);
  assert.match(text, /artifact-graph route <project-root>/);
  assert.match(
    text,
    /runtime adapter[\s\S]*absolute launcher/i,
  );
  assert.match(
    text,
    /must not assume[\s\S]*target project[\s\S]*launcher/i,
  );
  assert.match(text, /stop only when .*blocked/i);
  assert.match(
    text,
    /raw stdout[\s\S]*exit code[\s\S]*canonical `next_skill`/i,
  );
  assert.match(
    text,
    /whether code is authorized[\s\S]*whether any file\s+changed/i,
  );
  assert.match(text, /state the handoff/i);
});
