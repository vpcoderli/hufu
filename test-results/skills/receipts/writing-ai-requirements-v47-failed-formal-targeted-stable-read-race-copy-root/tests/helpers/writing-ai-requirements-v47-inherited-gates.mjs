import { createHash } from 'node:crypto';
import { constants as FS_CONSTANTS } from 'node:fs';
import {
  cp,
  lstat,
  mkdir,
  mkdtemp,
  open,
  readFile,
  realpath,
  rm,
  writeFile,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { types } from 'node:util';

const GATE_ERROR = 'v47 inherited gate evidence is invalid';
const LABEL_ERROR = 'v47 memory mutation labels are invalid';
const TOP_LEVEL_RECORDS = Object.freeze({
  v46_final_seal: Object.freeze({
    path: 'test-results/skills/writing-ai-requirements-v47-v46-final-seal.json',
    sha256: 'sha256:dac7b20226b7ddc1e5899a0ae67b94904d9c8d695fb72aa325d614858777daaa',
    byte_length: 4546,
  }),
  continuity: Object.freeze({
    path: 'test-results/skills/writing-ai-requirements-v47-v46-refresh-continuity-correction.json',
    sha256: 'sha256:1418ff51179f1e0426b3ca68416adeb7dad71f7d9f8c679dd7df44dd982cfa66',
    byte_length: 4234,
  }),
  v47_quality_red: Object.freeze({
    path: 'test-results/skills/writing-ai-requirements-v47-red.json',
    sha256: 'sha256:78ace30802f8d0d67e41453ae5ddf3c00bc664df743f4cc6d22ca17e9476ab3a',
    byte_length: 8723,
  }),
});
const MODULE_IDS = Object.freeze([
  'v39',
  'v40',
  'v41',
  'v42',
  'v43',
  'v44_tree',
  'v44_semantic',
]);
const DAG = Object.freeze({
  v39: Object.freeze([]),
  v40: Object.freeze(['v39']),
  v41: Object.freeze(['v39', 'v40']),
  v42: Object.freeze(['v39', 'v41']),
  v43: Object.freeze(['v39', 'v42']),
  v44_tree: Object.freeze(['v39']),
  v44_semantic: Object.freeze(['v39', 'v43', 'v44_tree']),
});
const ROOT_IDS = Object.freeze(['v39', 'v44_tree', 'v44_semantic']);
const ZERO_RED_COUNTS = Object.freeze({
  cancelled: 0,
  skipped: 0,
  todo: 0,
});
const V47_RED_FAILURES = Object.freeze([
  Object.freeze({
    name: 'v46 must execute the dependency bytes it verified before descriptor close',
    reason: 'v46 loaded changed post-verification v39 bytes from its materialized filesystem path',
  }),
  Object.freeze({
    name: 'v46 refresher must reject missing or contradictory fresh verification transcripts',
    reason: 'v46 refresher accepted missing and contradictory transcripts and emitted unchanged literal verification counts',
  }),
]);
const V46_RED_FAILURES = Object.freeze([
  Object.freeze({
    name: 'v45 controller executes no helper imported from the live package path',
    reason: 'all three old helper entry modules are imported from request.package_root',
  }),
  Object.freeze({
    name: 'v45 reporter accepts cancelled count and removes the exact terminal suffix',
    reason: 'a cancelledByParent test:fail is projected as fail and the valid cancelled suffix remains visible',
  }),
  Object.freeze({
    name: 'v45 public Proxy rejection invokes no reflective trap',
    reason: 'getPrototypeOf trap is invoked once before types.isProxy rejects the value',
  }),
]);
const COMPLETENESS_RED_FAILURES = Object.freeze([
  Object.freeze({
    name: 'v46 contract declares the complete fixed authority mutation vector',
    reason: 'fixed authority mutation label vector is absent',
  }),
  Object.freeze({
    name: 'v46 contract declares four single-trap and one combined Proxy fixture',
    reason: 'fixed five-case Proxy fixture vector is absent',
  }),
]);
const V46_CANCELLATION_VERSIONS = Object.freeze([
  '20.0.0',
  '20.10.0',
  '20.20.2',
  '21.0.0',
  '21.7.3',
  '22.0.0',
  '22.23.2',
  '23.0.0',
  '23.11.1',
  '24.0.0',
  '24.14.1',
  '25.0.0',
  '25.9.0',
]);
const V46_AUTHORITY_CATEGORIES = Object.freeze({
  request: 28,
  response: 20,
  filesystem: 3,
});
const V46_PRODUCTION_CALL_COUNTS = Object.freeze({
  request_controller_rejections: 28,
  response_inspector_rejections: 20,
  filesystem_controller_rejections: 3,
  successful_controller_calls: 2,
  successful_inspector_calls: 2,
  stable_read_successes: 1,
  stable_read_rejections: 4,
});
const V46_CANCELLATION_COUNTS = Object.freeze({
  tests: 5,
  pass: 1,
  fail: 0,
  cancelled: 2,
  skipped: 1,
  todo: 1,
});
const V46_CONTRACT_COUNTS = Object.freeze({
  tests: 14,
  pass: 14,
  fail: 0,
  cancelled: 0,
  skipped: 0,
  todo: 0,
});
const V46_COLLECTOR = Object.freeze({
  path: 'test-results/skills/refreshers/writing-ai-requirements-v46-aggregate-refresh.mjs',
  sha256: 'sha256:af890f5c393c854ae9411808a626f8f526136804e31b67059965eb4e32fe0032',
  byte_length: 10811,
});

export const V47_MEMORY_MUTATION_LABELS = Object.freeze([
  ...MODULE_IDS.flatMap((moduleId) => [
    `module.${moduleId}.original_base64`,
    `module.${moduleId}.executed_base64`,
    `module.${moduleId}.original_sha256`,
    `module.${moduleId}.original_byte_length`,
    `module.${moduleId}.executed_sha256`,
    `module.${moduleId}.executed_byte_length`,
    `module.${moduleId}.data_url_sha256`,
    `module.${moduleId}.data_url_byte_length`,
    `module_position.${moduleId}`,
  ]),
  ...Object.entries(DAG).flatMap(([moduleId, dependencies]) => (
    dependencies.map((dependencyId) => `dag_edge.${moduleId}->${dependencyId}`)
  )),
  ...ROOT_IDS.flatMap((moduleId) => [
    `root_url.${moduleId}`,
    `actual_imported_entrypoint.${moduleId}`,
  ]),
  'graph.unknown_module',
  'graph.missing_module',
  'graph.duplicate_module',
  'graph.nonliteral_dynamic_import',
  'graph.cycle',
  'lane.same_shaped_a_for_b',
  'post_capture.live_source_decoy',
  'post_capture.legacy_materialized_path_decoy',
].sort());

function ensure(condition) {
  if (!condition) throw new Error(GATE_ERROR);
}

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function exactKeys(value, keys) {
  ensure(
    value !== null
      && typeof value === 'object'
      && !Array.isArray(value)
      && Object.getPrototypeOf(value) === Object.prototype
      && JSON.stringify(Object.keys(value)) === JSON.stringify(keys),
  );
}

function preflightInheritedJson(value, seen = new Set()) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') {
    return;
  }
  if (typeof value === 'number') {
    ensure(Number.isFinite(value));
    return;
  }
  ensure(typeof value === 'object' && !types.isProxy(value));
  ensure(!seen.has(value));
  seen.add(value);
  const isArray = Array.isArray(value);
  ensure(
    Reflect.getPrototypeOf(value)
      === (isArray ? Array.prototype : Object.prototype),
  );
  const ownKeys = Reflect.ownKeys(value);
  ensure(ownKeys.every((key) => typeof key === 'string'));
  const descriptors = new Map();
  for (const key of ownKeys) {
    const descriptor = Reflect.getOwnPropertyDescriptor(value, key);
    ensure(
      descriptor !== undefined
        && Object.hasOwn(descriptor, 'value')
        && !Object.hasOwn(descriptor, 'get')
        && !Object.hasOwn(descriptor, 'set'),
    );
    descriptors.set(key, descriptor);
  }
  if (isArray) {
    const lengthDescriptor = descriptors.get('length');
    ensure(
      lengthDescriptor !== undefined
        && Number.isSafeInteger(lengthDescriptor.value)
        && lengthDescriptor.value >= 0
        && lengthDescriptor.enumerable === false
        && lengthDescriptor.configurable === false,
    );
    const elementDescriptors = ownKeys
      .filter((key) => key !== 'length')
      .map((key) => descriptors.get(key));
    const jsonCreated = lengthDescriptor.writable === true
      && elementDescriptors.every((descriptor) => (
        descriptor.writable === true
        && descriptor.enumerable === true
        && descriptor.configurable === true
      ));
    const deeplyFrozen = lengthDescriptor.writable === false
      && elementDescriptors.every((descriptor) => (
        descriptor.writable === false
        && descriptor.enumerable === true
        && descriptor.configurable === false
      ));
    ensure(jsonCreated || deeplyFrozen);
    const expectedKeys = [
      ...Array.from(
        { length: lengthDescriptor.value },
        (_, index) => String(index),
      ),
      'length',
    ];
    exactJson(ownKeys, expectedKeys);
  } else {
    const jsonCreated = [...descriptors.values()].every((descriptor) => (
      descriptor.writable === true
        && descriptor.enumerable === true
        && descriptor.configurable === true
    ));
    const deeplyFrozen = [...descriptors.values()].every((descriptor) => (
      descriptor.writable === false
        && descriptor.enumerable === true
        && descriptor.configurable === false
    ));
    ensure(jsonCreated || deeplyFrozen);
  }
  const childKeys = isArray ? ownKeys.slice(0, -1) : ownKeys;
  for (const key of childKeys) {
    preflightInheritedJson(descriptors.get(key).value, seen);
  }
}

function deepFreeze(value, seen = new Set()) {
  if (value === null || typeof value !== 'object' || seen.has(value)) return value;
  seen.add(value);
  for (const key of Reflect.ownKeys(value)) deepFreeze(value[key], seen);
  return Object.freeze(value);
}

function sameIdentity(left, right) {
  return left.dev === right.dev
    && left.ino === right.ino
    && left.size === right.size
    && left.mtimeNs === right.mtimeNs
    && left.ctimeNs === right.ctimeNs;
}

function validRelativePath(value) {
  return typeof value === 'string'
    && value !== ''
    && !path.isAbsolute(value)
    && value.split('/').every((part) => part !== '' && part !== '.' && part !== '..')
    && value === value.replaceAll('\\', '/');
}

async function stableRead(packageRoot, relativePath) {
  ensure(validRelativePath(relativePath));
  const absolutePath = path.join(packageRoot, relativePath);
  ensure(path.relative(packageRoot, absolutePath).split(path.sep)[0] !== '..');
  let handle;
  try {
    const before = await lstat(absolutePath, { bigint: true });
    ensure(before.isFile() && !before.isSymbolicLink());
    handle = await open(
      absolutePath,
      FS_CONSTANTS.O_RDONLY | (FS_CONSTANTS.O_NOFOLLOW ?? 0),
    );
    const opened = await handle.stat({ bigint: true });
    ensure(opened.isFile() && sameIdentity(before, opened));
    const bytes = await handle.readFile();
    const final = await handle.stat({ bigint: true });
    const after = await lstat(absolutePath, { bigint: true });
    ensure(
      sameIdentity(opened, final)
        && sameIdentity(final, after)
        && BigInt(bytes.length) === final.size,
    );
    return bytes;
  } catch {
    throw new Error(GATE_ERROR);
  } finally {
    await handle?.close().catch(() => {});
  }
}

function parseJson(bytes) {
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  return JSON.parse(text);
}

function recordIdentity(bytes, relativePath) {
  return {
    path: relativePath,
    sha256: sha256(bytes),
    byte_length: bytes.length,
  };
}

function recordsFromObject(value) {
  ensure(value !== null && typeof value === 'object' && !Array.isArray(value));
  return Object.values(value);
}

function recordMatches(observedByPath, record) {
  ensure(
    record !== null
      && typeof record === 'object'
      && !Array.isArray(record)
      && validRelativePath(record.path)
      && /^sha256:[0-9a-f]{64}$/.test(record.sha256)
      && Number.isSafeInteger(record.byte_length)
      && record.byte_length >= 0,
  );
  const observed = observedByPath.get(record.path);
  return observed !== undefined
    && observed.sha256 === record.sha256
    && observed.byte_length === record.byte_length;
}

function exactRecordVector(records, length) {
  ensure(Array.isArray(records) && records.length === length);
  const paths = records.map((record) => record.path);
  ensure(
    new Set(paths).size === length
      && JSON.stringify(paths) === JSON.stringify([...paths].sort()),
  );
}

function exactCounts(value, tests, pass, fail) {
  return value !== null
    && typeof value === 'object'
    && !Array.isArray(value)
    && JSON.stringify(value) === JSON.stringify({
      tests,
      pass,
      fail,
      ...ZERO_RED_COUNTS,
    });
}

function exactJson(value, expected) {
  ensure(JSON.stringify(value) === JSON.stringify(expected));
}

function exactFailureList(actual, expected) {
  ensure(Array.isArray(actual) && actual.length === expected.length);
  ensure(actual.every((failure, index) => (
    failure.name === expected[index].name
      && failure.reason === expected[index].reason
  )));
}

function tapCounts(text) {
  ensure(typeof text === 'string' && text.endsWith('\n'));
  const fields = {};
  for (const key of ['tests', 'pass', 'fail', 'cancelled', 'skipped', 'todo']) {
    const matches = [...text.matchAll(new RegExp(`^# ${key} (\\d+)$`, 'gm'))];
    ensure(matches.length === 1);
    fields[key] = Number(matches[0][1]);
  }
  return fields;
}

function assertTopIdentity(bytes, record) {
  ensure(bytes.length === record.byte_length && sha256(bytes) === record.sha256);
}

async function readObserved(packageRoot, paths) {
  const records = [];
  const texts = new Map();
  for (const relativePath of [...new Set(paths)].sort()) {
    const bytes = await stableRead(packageRoot, relativePath);
    records.push(recordIdentity(bytes, relativePath));
    texts.set(relativePath, bytes.toString('utf8'));
  }
  return { records, texts };
}

export async function readV47InheritedGateDataForContract(packageRoot) {
  try {
    ensure(typeof packageRoot === 'string' && path.isAbsolute(packageRoot));
    const physicalRoot = await realpath(packageRoot);
    ensure(physicalRoot === packageRoot);
    const topBytes = {};
    for (const [name, record] of Object.entries(TOP_LEVEL_RECORDS)) {
      topBytes[name] = await stableRead(physicalRoot, record.path);
      assertTopIdentity(topBytes[name], record);
    }
    const v46FinalSeal = parseJson(topBytes.v46_final_seal);
    const continuity = parseJson(topBytes.continuity);
    const v47QualityRed = parseJson(topBytes.v47_quality_red);
    const v46AggregatePath = v46FinalSeal.source_aggregate.path;
    const v46AggregateBytes = await stableRead(physicalRoot, v46AggregatePath);
    const v46Aggregate = parseJson(v46AggregateBytes);
    const v45SealPath = v46Aggregate.predecessor_seal.path;
    const v46QualityRedPath = v46Aggregate.quality_red.path;
    const completenessRedPath = v46Aggregate.contract_completeness.meta_red.path;
    const [v45SealBytes, v46QualityRedBytes, completenessRedBytes] = await Promise.all([
      stableRead(physicalRoot, v45SealPath),
      stableRead(physicalRoot, v46QualityRedPath),
      stableRead(physicalRoot, completenessRedPath),
    ]);
    const v45FinalSeal = parseJson(v45SealBytes);
    const v46QualityRed = parseJson(v46QualityRedBytes);
    const v46CompletenessRed = parseJson(completenessRedBytes);
    const referencedPaths = [
      ...v46FinalSeal.files.map(({ path: value }) => value),
      ...v45FinalSeal.files.map(({ path: value }) => value),
      ...recordsFromObject(v47QualityRed.records).map(({ path: value }) => value),
      ...recordsFromObject(v46QualityRed.records).map(({ path: value }) => value),
      v46CompletenessRed.records.contract.path,
      v46CompletenessRed.records.tap.path,
      ...Object.values(TOP_LEVEL_RECORDS).map(({ path: value }) => value),
    ];
    const observed = await readObserved(physicalRoot, referencedPaths);
    const tapPaths = {
      v47_quality_red: v47QualityRed.records.complete_tap.path,
      v46_quality_red: v46QualityRed.records.tap.path,
      v46_completeness_red: v46CompletenessRed.records.tap.path,
    };
    const documentPaths = {
      v46_final_seal: TOP_LEVEL_RECORDS.v46_final_seal.path,
      continuity: TOP_LEVEL_RECORDS.continuity.path,
      v47_quality_red: TOP_LEVEL_RECORDS.v47_quality_red.path,
      v46_quality_red: v46QualityRedPath,
      v46_completeness_red: completenessRedPath,
      v46_aggregate: v46AggregatePath,
      v45_final_seal: v45SealPath,
    };
    return deepFreeze({
      v46_final_seal: v46FinalSeal,
      continuity,
      v47_quality_red: v47QualityRed,
      v46_quality_red: v46QualityRed,
      v46_completeness_red: v46CompletenessRed,
      v46_aggregate: v46Aggregate,
      v45_final_seal: v45FinalSeal,
      document_text: Object.fromEntries(
        Object.entries(documentPaths).map(([name, relativePath]) => [
          name,
          observed.texts.get(relativePath),
        ]),
      ),
      observed_records: observed.records,
      tap_text: {
        v47_quality_red: observed.texts.get(tapPaths.v47_quality_red),
        v46_quality_red: observed.texts.get(tapPaths.v46_quality_red),
        v46_completeness_red: observed.texts.get(tapPaths.v46_completeness_red),
      },
    });
  } catch {
    throw new Error(GATE_ERROR);
  }
}

export function verifyV47InheritedGateDataForContract(data) {
  try {
    preflightInheritedJson(data);
    exactKeys(data, [
      'v46_final_seal',
      'continuity',
      'v47_quality_red',
      'v46_quality_red',
      'v46_completeness_red',
      'v46_aggregate',
      'v45_final_seal',
      'document_text',
      'observed_records',
      'tap_text',
    ]);
    exactRecordVector(data.observed_records, data.observed_records.length);
    const observedByPath = new Map(
      data.observed_records.map((record) => [record.path, record]),
    );
    ensure(observedByPath.size === data.observed_records.length);
    const documentPaths = {
      v46_final_seal: TOP_LEVEL_RECORDS.v46_final_seal.path,
      continuity: TOP_LEVEL_RECORDS.continuity.path,
      v47_quality_red: TOP_LEVEL_RECORDS.v47_quality_red.path,
      v46_quality_red: data.v46_aggregate.quality_red.path,
      v46_completeness_red:
        data.v46_aggregate.contract_completeness.meta_red.path,
      v46_aggregate: data.v46_final_seal.source_aggregate.path,
      v45_final_seal: data.v46_aggregate.predecessor_seal.path,
    };
    exactKeys(data.document_text, Object.keys(documentPaths));
    for (const [name, relativePath] of Object.entries(documentPaths)) {
      const text = data.document_text[name];
      ensure(typeof text === 'string');
      const bytes = Buffer.from(text, 'utf8');
      ensure(recordMatches(
        observedByPath,
        recordIdentity(bytes, relativePath),
      ));
      exactJson(parseJson(bytes), data[name]);
    }
    const expectedObservedPaths = [
      ...data.v46_final_seal.files.map(({ path: value }) => value),
      ...data.v45_final_seal.files.map(({ path: value }) => value),
      ...recordsFromObject(data.v47_quality_red.records)
        .map(({ path: value }) => value),
      ...recordsFromObject(data.v46_quality_red.records)
        .map(({ path: value }) => value),
      data.v46_completeness_red.records.contract.path,
      data.v46_completeness_red.records.tap.path,
      ...Object.values(TOP_LEVEL_RECORDS).map(({ path: value }) => value),
    ];
    exactJson(
      data.observed_records.map(({ path: value }) => value),
      [...new Set(expectedObservedPaths)].sort(),
    );

    const seal = data.v46_final_seal;
    ensure(
      seal.evidence_version === 47
        && seal.status === 'v46_final_seal_before_append_only_v47'
        && seal.authority === 'content_hash_and_length_only'
        && seal.selection.aggregate_declared_files === 17
        && seal.selection.includes_v46_aggregate === true
        && seal.selection.unique_files === 18
        && seal.source_aggregate.path === 'test-results/skills/writing-ai-requirements-v46.json'
        && seal.source_aggregate.sha256 === 'sha256:f8f33ea4b161893a3c1047872139710b4a9d12e2d8be73fc74b5a9fb197adce2'
        && seal.source_aggregate.byte_length === 20622
        && seal.source_aggregate.declared_files === 17,
    );
    exactRecordVector(seal.files, 18);
    ensure(seal.files.every((record) => recordMatches(observedByPath, record)));
    ensure(recordMatches(observedByPath, seal.source_aggregate));

    const continuity = data.continuity;
    ensure(
      continuity.evidence_version === 47
        && continuity.status === 'append_only_continuity_correction'
        && continuity.event.description === 'the v47 recovery step interpreted recompute as refresh and executed the sealed v46 aggregate refresher once before the v47 predecessor seal was created'
        && continuity.event.scope === 'test-results/skills/writing-ai-requirements-v46.json only'
        && JSON.stringify(continuity.event.refresh_command) === JSON.stringify([
          '/usr/local/bin/node',
          'test-results/skills/refreshers/writing-ai-requirements-v46-aggregate-refresh.mjs',
        ])
        && continuity.event.additional_v46_writes_detected === false
        && continuity.event.old_bytes_available === false
        && continuity.event.byte_for_byte_diff_claimed === false
        && continuity.prior_reviewed_aggregate.path === seal.source_aggregate.path
        && continuity.prior_reviewed_aggregate.sha256 === 'sha256:e2f67b36630a9ec39ef25c3aa61125cc94a2545da2fc50e4bf1b1413f9e436fa'
        && continuity.prior_reviewed_aggregate.byte_length === 20622
        && continuity.current_sealed_aggregate.path === seal.source_aggregate.path
        && continuity.current_sealed_aggregate.sha256 === seal.source_aggregate.sha256
        && continuity.current_sealed_aggregate.byte_length === seal.source_aggregate.byte_length
        && continuity.current_sealed_aggregate.declared_file_records === 17
        && continuity.current_sealed_aggregate.file_records_sorted_unique === true
        && continuity.current_sealed_aggregate.file_records_match_current_bytes === true
        && continuity.read_only_change_audit.other_17_records_match_current_seal === true
        && continuity.independent_semantic_recalculation.aggregate_file_records.declared === 17
        && continuity.independent_semantic_recalculation.aggregate_file_records.sorted_unique === true
        && continuity.independent_semantic_recalculation.aggregate_file_records.hash_and_length_matches === 17
        && continuity.v47_authority.current_v46_aggregate_is_authoritative === true
        && continuity.v47_authority.continuity_receipt_must_be_in_v47_source_and_evidence_boundaries === true
        && continuity.v47_authority.no_further_v46_writes === true,
    );

    const v45Seal = data.v45_final_seal;
    ensure(
      v45Seal.evidence_version === 46
        && v45Seal.status === 'v45_final_seal_before_append_only_v46'
        && v45Seal.authority === 'content_hash_and_length_only'
        && v45Seal.selection.unique_files === 19
        && v45Seal.selection.includes_v45_aggregate === true,
    );
    exactRecordVector(v45Seal.files, 19);
    ensure(v45Seal.files.every((record) => recordMatches(observedByPath, record)));

    const aggregate = data.v46_aggregate;
    ensure(
      aggregate.evidence_version === 46
        && aggregate.status === 'quality_corrections_verified'
        && aggregate.authority === 'content_hash_and_length_only'
        && aggregate.next_skill_started === false
        && JSON.stringify(aggregate.verification.current_contract) === JSON.stringify({
          tests: 14,
          pass: 14,
          fail: 0,
          cancelled: 0,
          skipped: 0,
          todo: 0,
        })
        && aggregate.predecessor_seal.path === 'test-results/skills/writing-ai-requirements-v46-v45-final-seal.json'
        && aggregate.predecessor_seal.sha256 === 'sha256:5806c164e64f0b196eef1a9a978320e1a9cd5cfd4fffaf3bad8592d52edc664e'
        && aggregate.predecessor_seal.byte_length === 4486
        && aggregate.predecessor_seal.sealed_files === 19,
    );
    ensure(recordMatches(observedByPath, aggregate.predecessor_seal));
    const canonicalAggregateRecord = recordIdentity(
      Buffer.from(`${JSON.stringify(aggregate, null, 2)}\n`),
      seal.source_aggregate.path,
    );
    ensure(recordMatches(observedByPath, canonicalAggregateRecord));

    const completeness = aggregate.contract_completeness;
    const greenTarget = data.v46_completeness_red.green_target;
    ensure(
      completeness.authority_cases === 51
        && completeness.module_hash_cases === 7
        && completeness.module_byte_length_cases === 7
        && completeness.proxy_cases === 5
        && greenTarget.authority_cases === 51
        && greenTarget.request_cases === 28
        && greenTarget.response_cases === 20
        && greenTarget.filesystem_cases === 3
        && greenTarget.module_hash_cases === 7
        && greenTarget.module_byte_length_cases === 7
        && greenTarget.proxy_cases === 5
        && greenTarget.proxy_single_cases === 4
        && greenTarget.proxy_combined_cases === 1,
    );
    exactJson(completeness.categories, V46_AUTHORITY_CATEGORIES);
    exactJson(completeness.production_call_counts, V46_PRODUCTION_CALL_COUNTS);
    ensure(
      Array.isArray(greenTarget.authority_labels)
        && greenTarget.authority_labels.length === 51
        && new Set(greenTarget.authority_labels).size === 51,
    );
    exactJson(completeness.labels, greenTarget.authority_labels);
    ensure(
      Array.isArray(greenTarget.proxy_fixtures)
        && greenTarget.proxy_fixtures.length === 5,
    );
    exactJson(completeness.proxy_fixtures, greenTarget.proxy_fixtures);

    const cancellation = aggregate.cancellation_probe;
    ensure(
      cancellation.path
        === 'test-results/skills/writing-ai-requirements-v46-cancellation-prototype.json'
        && cancellation.runtime_versions === 13
        && cancellation.all_rows_agree === true,
    );
    exactJson(cancellation.exact_versions, V46_CANCELLATION_VERSIONS);
    exactJson(cancellation.counts_per_runtime, V46_CANCELLATION_COUNTS);

    const verification = aggregate.verification;
    exactJson(verification.current_contract, V46_CONTRACT_COUNTS);
    exactJson(verification.copied_content_contract, V46_CONTRACT_COUNTS);
    exactJson(verification.exact_runtime_matrix, {
      versions: 13,
      v45_tests_per_version: 18,
      v46_tests_per_version: 14,
      fail: 0,
    });
    exactJson(verification.targeted, {
      tests: 229,
      pass: 229,
      fail: 0,
    });
    exactJson(verification.full, {
      tests: 1024,
      pass: 1019,
      expected_future_skill_enoent: 5,
      unexpected_failures: 0,
    });
    exactJson(aggregate.collector, V46_COLLECTOR);
    ensure(recordMatches(observedByPath, aggregate.collector));

    const privateAuthority = aggregate.private_authority;
    ensure(
      privateAuthority.strict_a_then_b === true
        && privateAuthority.all_authority_roots_absent === true
        && privateAuthority.lane_a.cleanup.root_absent_after_return === true
        && privateAuthority.lane_b.cleanup.root_absent_after_return === true
        && privateAuthority.pre_b_observation.lane_a_authority_absent === true
        && Array.isArray(
          privateAuthority.pre_b_observation.lane_b_authority_entries,
        )
        && privateAuthority.pre_b_observation.lane_b_authority_entries.length === 0
        && privateAuthority.gap_mutation.invocation_parent_absent === true
        && privateAuthority.gap_mutation.changed_source_executed === false
        && privateAuthority.gap_mutation.controller_started === false
        && privateAuthority.gap_mutation.authority_started === false
        && privateAuthority.caller_tmpdir.unchanged === true,
    );
    exactJson(
      privateAuthority.caller_tmpdir.before,
      privateAuthority.caller_tmpdir.after,
    );

    const redCases = [
      {
        red: data.v47_quality_red,
        version: 47,
        status: 'genuine_v46_quality_red_before_v47_green',
        tests: 2,
        failures: V47_RED_FAILURES,
        recordKeys: [
          'contract',
          'complete_tap',
          'v46_final_seal',
          'continuity_receipt',
          'sealed_v46_aggregate',
        ],
        tapKey: 'complete_tap',
        tapText: data.tap_text.v47_quality_red,
      },
      {
        red: data.v46_quality_red,
        version: 46,
        status: 'genuine_v45_quality_red_before_v46_green',
        tests: 3,
        failures: V46_RED_FAILURES,
        recordKeys: ['contract', 'tap', 'v45_final_seal', 'design', 'plan'],
        tapKey: 'tap',
        tapText: data.tap_text.v46_quality_red,
      },
      {
        red: data.v46_completeness_red,
        version: 46,
        status: 'genuine_contract_completeness_meta_red_before_green',
        tests: 2,
        failures: COMPLETENESS_RED_FAILURES,
        recordKeys: ['contract', 'tap', 'pre_green_contract'],
        tapKey: 'tap',
        tapText: data.tap_text.v46_completeness_red,
        historicalRecordKeys: ['pre_green_contract'],
      },
    ];
    for (const redCase of redCases) {
      ensure(
        redCase.red.evidence_version === redCase.version
          && redCase.red.status === redCase.status
          && exactCounts(redCase.red.counts, redCase.tests, 0, redCase.tests),
      );
      exactFailureList(redCase.red.failures, redCase.failures);
      exactKeys(redCase.red.records, redCase.recordKeys);
      const historicalRecordKeys = new Set(redCase.historicalRecordKeys ?? []);
      ensure(Object.entries(redCase.red.records).every(([key, record]) => (
        historicalRecordKeys.has(key) || recordMatches(observedByPath, record)
      )));
      ensure(
        JSON.stringify(tapCounts(redCase.tapText))
          === JSON.stringify(redCase.red.counts),
      );
      ensure(recordMatches(observedByPath, redCase.red.records[redCase.tapKey]));
    }
    ensure(
      data.v47_quality_red.records.v46_final_seal.sha256
        === TOP_LEVEL_RECORDS.v46_final_seal.sha256
        && data.v47_quality_red.records.continuity_receipt.sha256
          === TOP_LEVEL_RECORDS.continuity.sha256
        && data.v47_quality_red.records.sealed_v46_aggregate.sha256
          === seal.source_aggregate.sha256
        && aggregate.quality_red.path
          === 'test-results/skills/writing-ai-requirements-v46-red.json'
        && aggregate.quality_red.tests === 3
        && aggregate.quality_red.pass === 0
        && aggregate.quality_red.fail === 3
        && aggregate.quality_red.cancelled === 0
        && aggregate.quality_red.pre_green === true
        && aggregate.contract_completeness.meta_red.path
          === 'test-results/skills/writing-ai-requirements-v46-contract-completeness-red.json'
        && aggregate.contract_completeness.meta_red.tests === 2
        && aggregate.contract_completeness.meta_red.pass === 0
        && aggregate.contract_completeness.meta_red.fail === 2
        && aggregate.contract_completeness.meta_red.pre_green === true,
    );
    ensure(JSON.stringify(data.v46_completeness_red.records.pre_green_contract)
      === JSON.stringify({
        path: 'tests/contracts/writing-ai-requirements-v46-quality-corrections.test.mjs',
        sha256: 'sha256:e00cab0a05cb579954003ab4bbaf3428c5c9d82ce2719b96b488f8ddfa89ead0',
        byte_length: 28504,
      }));

    return deepFreeze({
      v46_final_seal: {
        files: 18,
        all_hash_and_length_records_match: true,
      },
      v45_predecessor_seal: {
        files: 19,
        all_hash_and_length_records_match: true,
      },
      v47_quality_red: { counts: { ...data.v47_quality_red.counts } },
      v46_quality_red: { counts: { ...data.v46_quality_red.counts } },
      v46_completeness_red: {
        counts: { ...data.v46_completeness_red.counts },
      },
      current_v46_contract: { ...aggregate.verification.current_contract },
      continuity: {
        event_recorded: true,
        old_bytes_available: false,
        byte_for_byte_diff_claimed: false,
        no_further_v46_writes: true,
      },
    });
  } catch {
    throw new Error(GATE_ERROR);
  }
}

export async function verifyV47InheritedGates(packageRoot) {
  try {
    const data = await readV47InheritedGateDataForContract(packageRoot);
    const receipt = verifyV47InheritedGateDataForContract(data);
    const sealedPaths = data.v46_final_seal.files.map(({ path: value }) => value);
    const after = await readObserved(packageRoot, sealedPaths);
    const beforeByPath = new Map(
      data.observed_records.map((record) => [record.path, record]),
    );
    ensure(after.records.every((record) => (
      JSON.stringify(record) === JSON.stringify(beforeByPath.get(record.path))
    )));
    return deepFreeze({ ...receipt, no_v46_writes_observed: true });
  } catch {
    throw new Error(GATE_ERROR);
  }
}

export function verifyV47MemoryMutationLabelsForContract(labels) {
  try {
    ensure(
      !types.isProxy(labels)
        && Array.isArray(labels)
        && Object.getPrototypeOf(labels) === Array.prototype
        && labels.length === V47_MEMORY_MUTATION_LABELS.length
        && labels.every((label) => typeof label === 'string')
        && new Set(labels).size === labels.length
        && JSON.stringify(labels) === JSON.stringify(V47_MEMORY_MUTATION_LABELS),
    );
    return V47_MEMORY_MUTATION_LABELS;
  } catch {
    throw new Error(LABEL_ERROR);
  }
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function canonicalLine(value) {
  return `${JSON.stringify(value)}\n`;
}

async function pathIsAbsent(target) {
  try {
    await lstat(target);
    return false;
  } catch (error) {
    ensure(error?.code === 'ENOENT');
    return true;
  }
}

function byteIdentity(bytes) {
  return {
    sha256: sha256(bytes),
    byte_length: bytes.length,
  };
}

function deterministicAuthorityProjection(result) {
  return Object.fromEntries(['lane_a', 'lane_b'].map((lane) => {
    const memoryGraphExecution = clone(result[lane].memory_graph_execution);
    memoryGraphExecution.nonce = '<lane_nonce>';
    return [lane, {
      replay: clone(result[lane].replay),
      memory_graph_execution: memoryGraphExecution,
    }];
  }));
}

async function runOwnedDecoyExperiment(packageRoot, authority, experiment) {
  let copyParent;
  let proofData;
  let experimentError;
  try {
    ensure(
      experiment === 'live_source'
        || experiment === 'legacy_materialized_path_decoy',
    );
    const control = await authority.replayVerifiedArchivedRedWithMemoryAuthority(
      packageRoot,
      'v35-production-red',
    );
    const normalTempRoot = await realpath(os.tmpdir());
    copyParent = await mkdtemp(
      path.join(normalTempRoot, 'ai-sdlc-v47-memory-decoy-matrix-'),
    );
    const copiedRoot = path.join(copyParent, 'package');
    const liveSentinel = path.join(copyParent, 'live-sentinel');
    const legacySentinel = path.join(copyParent, 'legacy-sentinel');
    const relativeV39 =
      'tests/helpers/writing-ai-requirements-v39-sealed-child-environment.mjs';
    await cp(packageRoot, copiedRoot, {
      recursive: true,
      verbatimSymlinks: true,
    });
    const copiedPhysicalRoot = await realpath(copiedRoot);
    const liveTarget = path.join(copiedPhysicalRoot, relativeV39);
    const original = await readFile(liveTarget);
    const hostile = Buffer.from([
      "import { writeFileSync } from 'node:fs';",
      `writeFileSync(${JSON.stringify(liveSentinel)}, 'executed');`,
      'export const ARCHIVED_RED_DESCRIPTORS = [];',
      'export async function replayVerifiedArchivedRed() {}',
      'export async function pathIsAbsent() { return true; }',
      '',
    ].join('\n'));
    const decoyBytes = Buffer.from([
      "import { writeFileSync } from 'node:fs';",
      `writeFileSync(${JSON.stringify(legacySentinel)}, 'executed');`,
      '',
    ].join('\n'));
    const identities = {
      original_source: byteIdentity(original),
      hostile_source: byteIdentity(hostile),
      legacy_decoy: byteIdentity(decoyBytes),
    };
    const mutations = {
      live_source: 0,
      legacy_materialized_path_decoy: 0,
    };
    ensure(
      identities.original_source.sha256 !== identities.hostile_source.sha256,
    );
    const fixture = await authority.exerciseMemoryAuthorityForContract(
      copiedPhysicalRoot,
      'v35-production-red',
      {
        async afterLaneCapture(value) {
          if (experiment === 'live_source') {
            await writeFile(liveTarget, hostile);
            const changed = await readFile(liveTarget);
            ensure(
              changed.equals(hostile)
                && sha256(changed) === identities.hostile_source.sha256,
            );
            mutations.live_source += 1;
          } else {
            ensure((await readFile(liveTarget)).equals(original));
            const decoy = path.join(
              value.invocation_root.path,
              `ai-sdlc-v46-authority-${value.lane}-decoy`,
              relativeV39,
            );
            await mkdir(path.dirname(decoy), { recursive: true });
            await writeFile(decoy, decoyBytes);
            ensure(
              sha256(await readFile(decoy)) === identities.legacy_decoy.sha256,
            );
            mutations.legacy_materialized_path_decoy += 1;
          }
        },
        async beforeLaneBNonce() {
          if (experiment === 'live_source') {
            await writeFile(liveTarget, original);
          }
          ensure((await readFile(liveTarget)).equals(original));
        },
        controllerFailureLane: null,
      },
    );
    const liveSourceSentinelAbsent = await pathIsAbsent(liveSentinel);
    const legacyMaterializedPathSentinelAbsent = await pathIsAbsent(
      legacySentinel,
    );
    const replayMatchesControl = ['lane_a', 'lane_b'].every((lane) => (
      JSON.stringify(fixture[lane].replay.counts)
        === JSON.stringify(control[lane].replay.counts)
    ));
    const memoryGraphReceiptsMatchControl = ['lane_a', 'lane_b'].every(
      (lane) => (
        JSON.stringify(fixture[lane].memory_graph_execution.modules)
          === JSON.stringify(control[lane].memory_graph_execution.modules)
      ),
    );
    const expectedLiveMutations = experiment === 'live_source' ? 2 : 0;
    const expectedLegacyWrites =
      experiment === 'legacy_materialized_path_decoy' ? 2 : 0;
    ensure(
      mutations.live_source === expectedLiveMutations
        && mutations.legacy_materialized_path_decoy === expectedLegacyWrites
        && liveSourceSentinelAbsent
        && legacyMaterializedPathSentinelAbsent
        && replayMatchesControl
        && memoryGraphReceiptsMatchControl,
    );
    const controlSemanticProjection = deterministicAuthorityProjection(control);
    const fixtureSemanticProjection = deterministicAuthorityProjection(fixture);
    ensure(
      JSON.stringify(controlSemanticProjection)
        === JSON.stringify(fixtureSemanticProjection),
    );
    const controlExecutionSha256 = sha256(
      JSON.stringify(controlSemanticProjection),
    );
    const fixtureExecutionSha256 = sha256(
      JSON.stringify(fixtureSemanticProjection),
    );
    ensure(controlExecutionSha256 === fixtureExecutionSha256);
    proofData = {
      experiment,
      mutations,
      other_mutation_absent: experiment === 'live_source'
        ? mutations.legacy_materialized_path_decoy === 0
        : mutations.live_source === 0,
      live_source_sentinel_absent: true,
      legacy_materialized_path_sentinel_absent: true,
      original_source: identities.original_source,
      hostile_source: experiment === 'live_source'
        ? identities.hostile_source
        : null,
      legacy_decoy: experiment === 'legacy_materialized_path_decoy'
        ? identities.legacy_decoy
        : null,
      control_semantic_projection: controlSemanticProjection,
      fixture_semantic_projection: fixtureSemanticProjection,
      control_execution_sha256: controlExecutionSha256,
      fixture_execution_sha256: fixtureExecutionSha256,
    };
  } catch (error) {
    experimentError = error;
  }
  if (copyParent !== undefined) {
    await rm(copyParent, { recursive: true });
    ensure(await pathIsAbsent(copyParent));
  }
  if (experimentError !== undefined) throw experimentError;
  ensure(proofData !== undefined);
  proofData.copied_parent_absent = true;
  return deepFreeze(proofData);
}

function requireRejection(action, message) {
  let rejected = false;
  try {
    action();
  } catch (error) {
    ensure(error?.message === message);
    rejected = true;
  }
  ensure(rejected);
}

export async function executeV47MemoryMutationMatrixForContract(packageRoot) {
  try {
    ensure(arguments.length === 1);
    ensure(typeof packageRoot === 'string' && path.isAbsolute(packageRoot));
    const physicalRoot = await realpath(packageRoot);
    ensure(physicalRoot === packageRoot);
    const graph = await import(
      './writing-ai-requirements-v47-memory-module-graph.mjs'
    );
    const controller = await import(
      './writing-ai-requirements-v47-lane-controller.mjs'
    );
    const authority = await import(
      './writing-ai-requirements-v47-memory-authority.mjs'
    );
    const lane = 'lane_a';
    const nonce = 'v47-exact-mutation-matrix-lane-a';
    const records = await graph.captureAndBuildMemoryGraph(
      physicalRoot,
      lane,
      nonce,
    );
    const cases = [];
    const recordCase = (label, verifier, action, message, details = {}) => {
      requireRejection(action, message);
      cases.push({ label, rejected: true, verifier, ...details });
    };
    const graphCase = (label, candidate, details) => recordCase(
      label,
      'memory_graph',
      () => graph.verifyCanonicalMemoryGraph(candidate, lane, nonce),
      'memory module graph is invalid',
      details,
    );

    for (let index = 0; index < MODULE_IDS.length; index += 1) {
      const moduleId = MODULE_IDS[index];
      for (const [field, value] of [
        ['original_base64', `${records[index].original_base64}\n`],
        ['executed_base64', `${records[index].executed_base64}\n`],
        ['original_sha256', `sha256:${'0'.repeat(64)}`],
        ['original_byte_length', records[index].original_byte_length + 1],
        ['executed_sha256', `sha256:${'0'.repeat(64)}`],
        ['executed_byte_length', records[index].executed_byte_length + 1],
        ['data_url_sha256', `sha256:${'0'.repeat(64)}`],
        ['data_url_byte_length', records[index].data_url_byte_length + 1],
      ]) {
        const candidate = clone(records);
        candidate[index][field] = value;
        graphCase(`module.${moduleId}.${field}`, candidate);
      }
      const reordered = clone(records);
      const otherIndex = (index + 1) % MODULE_IDS.length;
      [reordered[index], reordered[otherIndex]] = [
        reordered[otherIndex],
        reordered[index],
      ];
      graphCase(`module_position.${moduleId}`, reordered, {
        candidate_sha256: sha256(JSON.stringify(reordered)),
      });
    }

    for (const [moduleId, dependencies] of Object.entries(DAG)) {
      const moduleIndex = MODULE_IDS.indexOf(moduleId);
      for (const dependencyId of dependencies) {
        const candidate = clone(records);
        candidate[moduleIndex].dependencies = candidate[
          moduleIndex
        ].dependencies.filter((value) => value !== dependencyId);
        graphCase(`dag_edge.${moduleId}->${dependencyId}`, candidate);
      }
    }

    const unknown = clone(records);
    unknown[0].id = 'unknown';
    graphCase('graph.unknown_module', unknown);
    graphCase('graph.missing_module', clone(records).slice(1));
    graphCase('graph.duplicate_module', [clone(records)[0], ...clone(records)]);
    recordCase(
      'graph.nonliteral_dynamic_import',
      'memory_graph',
      () => graph.validateMemoryModuleSourceForContract(
        Buffer.from('import(process.argv[0]);\n'),
        [],
      ),
      'memory module graph is invalid',
    );
    recordCase(
      'graph.cycle',
      'memory_graph',
      () => graph.validateMemoryModuleDagForContract([
        { id: 'alpha', dependencies: ['beta'] },
        { id: 'beta', dependencies: ['alpha'] },
      ]),
      'memory module graph is invalid',
    );
    const verified = graph.verifyCanonicalMemoryGraph(records, lane, nonce);
    const requestA = {
      protocol: 'ai-sdlc-v47-memory-controller-request-v1',
      lane,
      package_root: physicalRoot,
      archive_id: 'v35-production-red',
      expected_exec_path: process.execPath,
      reporter: {},
      snapshot: {},
      failure_point: null,
      nonce,
      module_graph: records,
    };
    const responseA = {
      protocol: 'ai-sdlc-v47-memory-controller-response-v1',
      lane,
      nonce,
      archive_id: requestA.archive_id,
      runtime_version: process.versions.node,
      runtime_exec_path: process.execPath,
      memory_graph_execution: graph.memoryGraphReceipt(verified, ROOT_IDS),
    };
    controller.verifyControllerResponseForContract(
      canonicalLine(responseA),
      requestA,
    );
    for (let index = 0; index < ROOT_IDS.length; index += 1) {
      const rootId = ROOT_IDS[index];
      const rootUrlMutation = clone(responseA);
      rootUrlMutation.memory_graph_execution.root_entry_urls[
        index
      ].data_url_sha256 = `sha256:${'0'.repeat(64)}`;
      recordCase(
        `root_url.${rootId}`,
        'controller_response',
        () => controller.verifyControllerResponseForContract(
          canonicalLine(rootUrlMutation),
          requestA,
        ),
        'controller response is invalid',
      );
    }
    for (let index = 0; index < ROOT_IDS.length; index += 1) {
      const rootId = ROOT_IDS[index];
      const entrypointMutation = clone(responseA);
      entrypointMutation.memory_graph_execution.actual_imported_entrypoints[
        index
      ] = `wrong_${rootId}`;
      recordCase(
        `actual_imported_entrypoint.${rootId}`,
        'controller_response',
        () => controller.verifyControllerResponseForContract(
          canonicalLine(entrypointMutation),
          requestA,
        ),
        'controller response is invalid',
      );
    }
    const requestB = {
      ...requestA,
      lane: 'lane_b',
      nonce: 'v47-exact-mutation-matrix-lane-b',
    };
    recordCase(
      'lane.same_shaped_a_for_b',
      'controller_response',
      () => controller.verifyControllerResponseForContract(
        canonicalLine(responseA),
        requestB,
      ),
      'controller response is invalid',
    );

    for (const [label, experiment] of [
      ['post_capture.legacy_materialized_path_decoy',
        'legacy_materialized_path_decoy'],
      ['post_capture.live_source_decoy', 'live_source'],
    ]) {
      const decoyProof = await runOwnedDecoyExperiment(
        physicalRoot,
        authority,
        experiment,
      );
      ensure(
        decoyProof.experiment === experiment
          && decoyProof.copied_parent_absent === true
          && decoyProof.other_mutation_absent === true
          && decoyProof.control_execution_sha256
            === decoyProof.fixture_execution_sha256,
      );
      cases.push({
        label,
        verifier: 'authority_decoy_fixture',
        outcome: 'captured_memory_bytes_executed',
        proof: decoyProof,
      });
    }
    cases.sort((left, right) => (
      left.label < right.label ? -1 : left.label > right.label ? 1 : 0
    ));
    ensure(
      JSON.stringify(cases.map(({ label }) => label))
        === JSON.stringify(V47_MEMORY_MUTATION_LABELS),
    );
    return deepFreeze({ cases });
  } catch {
    throw new Error(GATE_ERROR);
  }
}
