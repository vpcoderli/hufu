import { createHash } from 'node:crypto';
import { constants as FS_CONSTANTS } from 'node:fs';
import { lstat, open, realpath } from 'node:fs/promises';
import path from 'node:path';
import { TextDecoder, types } from 'node:util';

const GRAPH_ERROR = 'memory module graph is invalid';
const DATA_URL_PREFIX = 'data:text/javascript;base64,';
const ROOT_IDS = Object.freeze(['v39', 'v44_tree', 'v44_semantic']);
const REQUEST_KEYS = Object.freeze([
  'id',
  'path',
  'dependencies',
  'original_base64',
  'original_sha256',
  'original_byte_length',
  'executed_base64',
  'executed_sha256',
  'executed_byte_length',
  'data_url',
  'data_url_sha256',
  'data_url_byte_length',
]);

function frozenSource(record) {
  return Object.freeze({
    ...record,
    dependencies: Object.freeze([...record.dependencies]),
    dependency_specifiers: Object.freeze([...record.dependency_specifiers]),
  });
}

export const MEMORY_MODULE_RECORDS = Object.freeze([
  frozenSource({
    id: 'v39',
    path: 'tests/helpers/writing-ai-requirements-v39-sealed-child-environment.mjs',
    dependencies: [],
    dependency_specifiers: [],
    original_sha256:
      'sha256:c4852da42126703d5ce70d1e6fc64daf6315d1f2465b00d45f930180eaba40dd',
    original_byte_length: 27724,
  }),
  frozenSource({
    id: 'v40',
    path: 'tests/helpers/writing-ai-requirements-v40-transcript-integrity.mjs',
    dependencies: ['v39'],
    dependency_specifiers: [
      './writing-ai-requirements-v39-sealed-child-environment.mjs',
    ],
    original_sha256:
      'sha256:132391eadf002052f3877a4785ff5d251fb74993e555ff6fe6f2ce6ef1017834',
    original_byte_length: 10209,
  }),
  frozenSource({
    id: 'v41',
    path: 'tests/helpers/writing-ai-requirements-v41-portable-transcript.mjs',
    dependencies: ['v39', 'v40'],
    dependency_specifiers: [
      './writing-ai-requirements-v39-sealed-child-environment.mjs',
      './writing-ai-requirements-v40-transcript-integrity.mjs',
    ],
    original_sha256:
      'sha256:42683d8fe4fc2de72b1beaa7d6e1418be13378bcea93b307ebfb292f776ee1c8',
    original_byte_length: 12702,
  }),
  frozenSource({
    id: 'v42',
    path: 'tests/helpers/writing-ai-requirements-v42-node-transcript-family.mjs',
    dependencies: ['v39', 'v41'],
    dependency_specifiers: [
      './writing-ai-requirements-v39-sealed-child-environment.mjs',
      './writing-ai-requirements-v41-portable-transcript.mjs',
    ],
    original_sha256:
      'sha256:beadc192c770e232a267fc2945586a5386ea19acf788fea2d2935e06b35e0b6a',
    original_byte_length: 19398,
  }),
  frozenSource({
    id: 'v43',
    path: 'tests/helpers/writing-ai-requirements-v43-semantic-protocol.mjs',
    dependencies: ['v39', 'v42'],
    dependency_specifiers: [
      './writing-ai-requirements-v39-sealed-child-environment.mjs',
      './writing-ai-requirements-v42-node-transcript-family.mjs',
    ],
    original_sha256:
      'sha256:07320badeb0169016f2ea533ac93b9248630ebb9edc2a9ac493dc170d995b092',
    original_byte_length: 25896,
  }),
  frozenSource({
    id: 'v44_tree',
    path: 'tests/helpers/writing-ai-requirements-v44-copied-tree.mjs',
    dependencies: ['v39'],
    dependency_specifiers: [
      './writing-ai-requirements-v39-sealed-child-environment.mjs',
    ],
    original_sha256:
      'sha256:a98aedb74c22b6a9d9ac71492c57e8ac12ead29968bb163f5fedc1bed1a06afc',
    original_byte_length: 10133,
  }),
  frozenSource({
    id: 'v44_semantic',
    path:
      'tests/helpers/writing-ai-requirements-v44-isolated-semantic-protocol.mjs',
    dependencies: ['v39', 'v43', 'v44_tree'],
    dependency_specifiers: [
      './writing-ai-requirements-v39-sealed-child-environment.mjs',
      './writing-ai-requirements-v43-semantic-protocol.mjs',
      './writing-ai-requirements-v44-copied-tree.mjs',
    ],
    original_sha256:
      'sha256:cd80d55959882d8a9534f5e223385ddc28d18d5518b6cdeb97dc038c631c9dcf',
    original_byte_length: 36377,
  }),
]);

function sha256(bytes) {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

export const MEMORY_GRAPH_SHA256 =
  'sha256:8941fa359fddde5adff9ec8cf15aec027cb3d24e2b39c1c5223b338939a8b06d';

function ensure(condition) {
  if (!condition) throw new Error(GRAPH_ERROR);
}

function exactKeys(value, expected) {
  ensure(
    value !== null
      && typeof value === 'object'
      && !Array.isArray(value)
      && !types.isProxy(value)
      && Object.getPrototypeOf(value) === Object.prototype,
  );
  const descriptors = Object.getOwnPropertyDescriptors(value);
  const keys = Reflect.ownKeys(descriptors);
  ensure(
    keys.length === expected.length
      && keys.every((key, index) => key === expected[index]),
  );
  const mutable = descriptors[expected[0]]?.writable;
  ensure(typeof mutable === 'boolean');
  for (const key of expected) {
    const descriptor = descriptors[key];
    ensure(
      descriptor !== undefined
        && Object.hasOwn(descriptor, 'value')
        && !Object.hasOwn(descriptor, 'get')
        && !Object.hasOwn(descriptor, 'set')
        && descriptor.enumerable === true
        && descriptor.writable === mutable
        && descriptor.configurable === mutable,
    );
  }
}

function exactDenseArray(value) {
  ensure(
    Array.isArray(value)
      && !types.isProxy(value)
      && Object.getPrototypeOf(value) === Array.prototype,
  );
  const descriptors = Object.getOwnPropertyDescriptors(value);
  const keys = Reflect.ownKeys(descriptors);
  const lengthDescriptor = descriptors.length;
  ensure(
    lengthDescriptor !== undefined
      && Object.hasOwn(lengthDescriptor, 'value')
      && Number.isSafeInteger(lengthDescriptor.value)
      && lengthDescriptor.value >= 0
      && lengthDescriptor.enumerable === false
      && lengthDescriptor.configurable === false,
  );
  const length = lengthDescriptor.value;
  ensure(keys.length === length + 1 && keys.at(-1) === 'length');
  const values = [];
  for (let index = 0; index < length; index += 1) {
    const descriptor = descriptors[String(index)];
    ensure(
      descriptor !== undefined
        && Object.hasOwn(descriptor, 'value')
        && !Object.hasOwn(descriptor, 'get')
        && !Object.hasOwn(descriptor, 'set')
        && descriptor.enumerable === true
        && descriptor.writable === lengthDescriptor.writable
        && descriptor.configurable === lengthDescriptor.writable,
    );
    values.push(descriptor.value);
  }
  return values;
}

function exactStringArray(value) {
  const values = exactDenseArray(value);
  ensure(values.every((entry) => typeof entry === 'string'));
  return values;
}

function canonicalPathSegments(value) {
  ensure(typeof value === 'string' && value.length > 0);
  ensure(!value.includes('\\') && !path.posix.isAbsolute(value));
  const segments = value.split('/');
  ensure(
    segments.every(
      (segment) => segment.length > 0 && segment !== '.' && segment !== '..',
    ) && path.posix.normalize(value) === value,
  );
  return segments;
}

function sameIdentity(left, right) {
  return left.dev === right.dev
    && left.ino === right.ino
    && left.size === right.size
    && left.mtimeNs === right.mtimeNs
    && left.ctimeNs === right.ctimeNs;
}

function contained(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative === ''
    || (
      relative !== '..'
      && !relative.startsWith(`..${path.sep}`)
      && !path.isAbsolute(relative)
    );
}

async function stableRead(packageRoot, source) {
  const segments = canonicalPathSegments(source.path);
  ensure(
    typeof packageRoot === 'string'
      && path.isAbsolute(packageRoot)
      && path.resolve(packageRoot) === packageRoot
      && Number.isInteger(FS_CONSTANTS.O_NOFOLLOW),
  );
  const rootMetadata = await lstat(packageRoot, { bigint: true });
  ensure(rootMetadata.isDirectory() && !rootMetadata.isSymbolicLink());
  const rootReal = await realpath(packageRoot);
  ensure(rootReal === packageRoot);
  const target = path.resolve(rootReal, ...segments);
  const parent = path.dirname(target);
  ensure(contained(rootReal, target));
  ensure(await realpath(parent) === parent && contained(rootReal, parent));

  let handle;
  try {
    const before = await lstat(target, { bigint: true });
    ensure(before.isFile() && !before.isSymbolicLink());
    handle = await open(
      target,
      FS_CONSTANTS.O_RDONLY | FS_CONSTANTS.O_NOFOLLOW,
    );
    const opened = await handle.stat({ bigint: true });
    ensure(opened.isFile() && sameIdentity(before, opened));
    const bytes = await handle.readFile();
    const after = await handle.stat({ bigint: true });
    const finalPath = await lstat(target, { bigint: true });
    ensure(
      sameIdentity(opened, after)
        && sameIdentity(after, finalPath)
        && await realpath(parent) === parent
        && bytes.length === source.original_byte_length
        && sha256(bytes) === source.original_sha256,
    );
    await handle.close();
    handle = undefined;
    return bytes;
  } finally {
    await handle?.close().catch(() => {});
  }
}

function fatalSource(bytes) {
  ensure(Buffer.isBuffer(bytes));
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  ensure(Buffer.from(text, 'utf8').equals(bytes));
  return text;
}

export function canonicalBase64(bytes) {
  ensure(Buffer.isBuffer(bytes) || bytes instanceof Uint8Array);
  return Buffer.from(bytes).toString('base64');
}

export function canonicalDataUrl(bytes) {
  return `${DATA_URL_PREFIX}${canonicalBase64(bytes)}`;
}

function decodeCanonicalBase64(value) {
  ensure(
    typeof value === 'string'
      && value.length % 4 === 0
      && /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value),
  );
  const bytes = Buffer.from(value, 'base64');
  ensure(canonicalBase64(bytes) === value);
  return bytes;
}

function isIdentifierStart(character) {
  return character !== undefined && /[A-Za-z_$]/.test(character);
}

function isIdentifierPart(character) {
  return character !== undefined && /[A-Za-z0-9_$]/.test(character);
}

function skipQuotedText(source, start, quote) {
  let index = start + 1;
  while (index < source.length) {
    if (source[index] === '\\') {
      index += 2;
    } else if (source[index] === quote) {
      return index + 1;
    } else {
      ensure(source[index] !== '\n' && source[index] !== '\r');
      index += 1;
    }
  }
  ensure(false);
}

function skipTemplateText(source, start) {
  let index = start + 1;
  while (index < source.length) {
    if (source[index] === '\\') {
      index += 2;
    } else if (source[index] === '`') {
      return index + 1;
    } else if (source[index] === '$' && source[index + 1] === '{') {
      index = findTemplateExpressionEnd(source, index + 2) + 1;
    } else {
      index += 1;
    }
  }
  ensure(false);
}

function findTemplateExpressionEnd(source, start) {
  let index = start;
  let braceDepth = 0;
  while (index < source.length) {
    if (source[index] === "'" || source[index] === '"') {
      index = skipQuotedText(source, index, source[index]);
    } else if (source[index] === '`') {
      index = skipTemplateText(source, index);
    } else if (source[index] === '/' && source[index + 1] === '/') {
      index += 2;
      while (index < source.length && source[index] !== '\n') index += 1;
    } else if (source[index] === '/' && source[index + 1] === '*') {
      const end = source.indexOf('*/', index + 2);
      ensure(end !== -1);
      index = end + 2;
    } else if (source[index] === '{') {
      braceDepth += 1;
      index += 1;
    } else if (source[index] === '}') {
      if (braceDepth === 0) return index;
      braceDepth -= 1;
      index += 1;
    } else {
      index += 1;
    }
  }
  ensure(false);
}

function lexicalTokens(source, spanOffset = 0) {
  const tokens = [];
  const parenthesisContexts = [];
  const braceContexts = [];
  let index = 0;
  while (index < source.length) {
    const character = source[index];
    if (/\s/.test(character)) {
      index += 1;
      continue;
    }
    if (character === '/' && source[index + 1] === '/') {
      index += 2;
      while (index < source.length && source[index] !== '\n') index += 1;
      continue;
    }
    if (character === '/' && source[index + 1] === '*') {
      const end = source.indexOf('*/', index + 2);
      ensure(end !== -1);
      index = end + 2;
      continue;
    }
    if (character === '/' && (() => {
      const previous = tokens[tokens.length - 1];
      return previous === undefined
        || previous.closesControl === true
        || previous.closesControlBlock === true
        || (
          previous.type === 'punctuator'
          && '([{:;,=!?&|+-*%^~<>'.includes(previous.value)
        )
        || (
          previous.type === 'identifier'
          && [
            'await',
            'case',
            'delete',
            'do',
            'else',
            'in',
            'instanceof',
            'of',
            'return',
            'throw',
            'typeof',
            'void',
            'yield',
          ].includes(previous.value)
        );
    })()) {
      index += 1;
      let inClass = false;
      let closed = false;
      while (index < source.length) {
        if (source[index] === '\\') {
          index += 2;
        } else if (source[index] === '[') {
          inClass = true;
          index += 1;
        } else if (source[index] === ']' && inClass) {
          inClass = false;
          index += 1;
        } else if (source[index] === '/' && !inClass) {
          index += 1;
          while (/[A-Za-z]/.test(source[index] ?? '')) index += 1;
          closed = true;
          break;
        } else {
          ensure(source[index] !== '\n' && source[index] !== '\r');
          index += 1;
        }
      }
      ensure(closed);
      continue;
    }
    if (character === '`') {
      index += 1;
      let closed = false;
      while (index < source.length) {
        if (source[index] === '\\') {
          index += 2;
        } else if (source[index] === '$' && source[index + 1] === '{') {
          const expressionStart = index + 2;
          const expressionEnd = findTemplateExpressionEnd(
            source,
            expressionStart,
          );
          tokens.push(
            ...lexicalTokens(
              source.slice(expressionStart, expressionEnd),
              spanOffset + expressionStart,
            ),
          );
          index = expressionEnd + 1;
        } else if (source[index] === '`') {
          index += 1;
          closed = true;
          break;
        } else {
          index += 1;
        }
      }
      ensure(closed);
      continue;
    }
    if (character === "'" || character === '"') {
      const quote = character;
      const start = index + 1;
      index += 1;
      let escaped = false;
      let closed = false;
      while (index < source.length) {
        if (source[index] === '\\') {
          escaped = true;
          index += 2;
        } else if (source[index] === quote) {
          tokens.push({
            type: 'string',
            value: source.slice(start, index),
            start: spanOffset + start,
            end: spanOffset + index,
            escaped,
          });
          index += 1;
          closed = true;
          break;
        } else {
          ensure(source[index] !== '\n' && source[index] !== '\r');
          index += 1;
        }
      }
      ensure(closed);
      continue;
    }
    if (isIdentifierStart(character)) {
      const start = index;
      index += 1;
      while (isIdentifierPart(source[index])) index += 1;
      tokens.push({ type: 'identifier', value: source.slice(start, index) });
      continue;
    }
    if (character === '(') {
      const previous = tokens[tokens.length - 1];
      parenthesisContexts.push(
        previous?.type === 'identifier'
          && ['catch', 'for', 'if', 'switch', 'while', 'with'].includes(
            previous.value,
          ),
      );
      tokens.push({ type: 'punctuator', value: character });
    } else if (character === ')') {
      ensure(parenthesisContexts.length > 0);
      tokens.push({
        type: 'punctuator',
        value: character,
        closesControl: parenthesisContexts.pop(),
      });
    } else if (character === '{') {
      const previous = tokens[tokens.length - 1];
      braceContexts.push(
        previous?.closesControl === true
          || (
            previous?.type === 'identifier'
            && ['do', 'else', 'finally', 'try'].includes(previous.value)
          ),
      );
      tokens.push({ type: 'punctuator', value: character });
    } else if (character === '}') {
      ensure(braceContexts.length > 0);
      tokens.push({
        type: 'punctuator',
        value: character,
        closesControlBlock: braceContexts.pop(),
      });
    } else {
      tokens.push({ type: 'punctuator', value: character });
    }
    index += 1;
  }
  return tokens;
}

function scanModuleSpecifiers(source) {
  const tokens = lexicalTokens(source);
  const specifiers = [];
  let nonliteralDynamic = false;
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (token.type !== 'identifier') continue;
    if (token.value === 'import') {
      const previous = tokens[index - 1];
      const next = tokens[index + 1];
      if (previous?.value === '.') continue;
      if (next?.value === '.') continue;
      if (next?.value === '(') {
        const argument = tokens[index + 2];
        let depth = 0;
        let closingIndex = -1;
        for (let cursor = index + 1; cursor < tokens.length; cursor += 1) {
          if (tokens[cursor].value === '(') depth += 1;
          if (tokens[cursor].value === ')') {
            depth -= 1;
            if (depth === 0) {
              closingIndex = cursor;
              break;
            }
          }
        }
        ensure(closingIndex !== -1);
        if (argument?.type === 'string') {
          ensure(!argument.escaped);
          specifiers.push(argument);
        } else {
          nonliteralDynamic = true;
        }
        continue;
      }
      if (next?.type === 'string') {
        ensure(!next.escaped);
        specifiers.push(next);
        continue;
      }
      for (let cursor = index + 1; cursor < tokens.length; cursor += 1) {
        if (tokens[cursor].value === ';') break;
        if (
          tokens[cursor].type === 'identifier'
            && tokens[cursor].value === 'from'
        ) {
          const specifier = tokens[cursor + 1];
          ensure(specifier?.type === 'string' && !specifier.escaped);
          specifiers.push(specifier);
          break;
        }
      }
    } else if (
      token.value === 'export'
        && (tokens[index + 1]?.value === '{' || tokens[index + 1]?.value === '*')
    ) {
      let braceDepth = 0;
      for (let cursor = index + 1; cursor < tokens.length; cursor += 1) {
        if (tokens[cursor].value === ';') break;
        if (tokens[cursor].value === '{') braceDepth += 1;
        if (tokens[cursor].value === '}') braceDepth -= 1;
        if (
          braceDepth === 0
            && tokens[cursor].type === 'identifier'
            && tokens[cursor].value === 'from'
        ) {
          const specifier = tokens[cursor + 1];
          ensure(specifier?.type === 'string' && !specifier.escaped);
          specifiers.push(specifier);
          break;
        }
      }
    }
  }
  return { specifiers, nonliteralDynamic };
}

function relativeSpecifier(value) {
  return value.startsWith('./') || value.startsWith('../');
}

function inspectOriginalSource(bytes, definition) {
  const source = fatalSource(bytes);
  const scan = scanModuleSpecifiers(source);
  ensure(!scan.nonliteralDynamic);
  const relatives = [];
  for (const specifier of scan.specifiers) {
    if (relativeSpecifier(specifier.value)) {
      relatives.push(specifier);
    } else {
      ensure(specifier.value.startsWith('node:'));
    }
  }
  ensure(relatives.length === definition.dependency_specifiers.length);
  ensure(
    relatives.every(
      (specifier, index) => (
        specifier.value === definition.dependency_specifiers[index]
      ),
    ),
  );
  return { source, relatives };
}

export function validateMemoryModuleSourceForContract(
  bytes,
  expectedRelativeSpecifiers,
) {
  try {
    ensure(
      Array.isArray(expectedRelativeSpecifiers)
        && expectedRelativeSpecifiers.every(
          (specifier) => (
            typeof specifier === 'string' && relativeSpecifier(specifier)
          ),
        ),
    );
    const inspected = inspectOriginalSource(bytes, {
      dependency_specifiers: expectedRelativeSpecifiers,
    });
    return inspected.relatives.map(({ value }) => value);
  } catch {
    throw new Error(GRAPH_ERROR);
  }
}

function transformSource(originalBytes, definition, byId) {
  const inspected = inspectOriginalSource(originalBytes, definition);
  let executedSource = inspected.source;
  for (let index = inspected.relatives.length - 1; index >= 0; index -= 1) {
    const specifier = inspected.relatives[index];
    const dependency = byId[definition.dependencies[index]];
    ensure(dependency !== undefined);
    executedSource = executedSource.slice(0, specifier.start)
      + dependency.data_url
      + executedSource.slice(specifier.end);
  }
  const executedBytes = Buffer.from(executedSource, 'utf8');
  const executedScan = scanModuleSpecifiers(fatalSource(executedBytes));
  ensure(!executedScan.nonliteralDynamic);
  const dependencyUrls = executedScan.specifiers
    .filter(({ value }) => !value.startsWith('node:'))
    .map(({ value }) => value);
  ensure(
    executedScan.specifiers.every(
      ({ value }) => value.startsWith('node:') || value.startsWith(DATA_URL_PREFIX),
    ),
  );
  ensure(
    dependencyUrls.length === definition.dependencies.length
      && dependencyUrls.every(
        (value, index) => value === byId[definition.dependencies[index]].data_url,
      ),
  );
  return executedBytes;
}

function graphRecord(definition, originalBytes, executedBytes) {
  const dataUrl = canonicalDataUrl(executedBytes);
  return Object.freeze({
    id: definition.id,
    path: definition.path,
    dependencies: Object.freeze([...definition.dependencies]),
    original_base64: canonicalBase64(originalBytes),
    original_sha256: sha256(originalBytes),
    original_byte_length: originalBytes.length,
    executed_base64: canonicalBase64(executedBytes),
    executed_sha256: sha256(executedBytes),
    executed_byte_length: executedBytes.length,
    data_url: dataUrl,
    data_url_sha256: sha256(dataUrl),
    data_url_byte_length: Buffer.byteLength(dataUrl),
  });
}

function validateLaneNonce(lane, nonce) {
  ensure(lane === 'lane_a' || lane === 'lane_b');
  ensure(
    typeof nonce === 'string'
      && nonce.length >= 1
      && nonce.length <= 256
      && /^[A-Za-z0-9._:-]+$/.test(nonce),
  );
}

function validateDAG(records) {
  const states = Object.create(null);
  const byId = Object.fromEntries(records.map((record) => [record.id, record]));
  function visit(id) {
    ensure(byId[id] !== undefined);
    ensure(states[id] !== 1);
    if (states[id] === 2) return;
    states[id] = 1;
    for (const dependency of byId[id].dependencies) visit(dependency);
    states[id] = 2;
  }
  for (const record of records) visit(record.id);
}

export function validateMemoryModuleDagForContract(records) {
  try {
    const entries = exactDenseArray(records);
    const normalized = entries.map((record) => {
      exactKeys(record, ['id', 'dependencies']);
      ensure(typeof record.id === 'string' && record.id.length > 0);
      return {
        id: record.id,
        dependencies: exactStringArray(record.dependencies),
      };
    });
    ensure(new Set(normalized.map(({ id }) => id)).size === normalized.length);
    validateDAG(normalized);
    return normalized.map(({ id }) => id);
  } catch {
    throw new Error(GRAPH_ERROR);
  }
}

function verifyGraph(records, lane, nonce) {
  validateLaneNonce(lane, nonce);
  const inputRecords = exactDenseArray(records);
  ensure(inputRecords.length === MEMORY_MODULE_RECORDS.length);
  for (let index = 0; index < inputRecords.length; index += 1) {
    const record = inputRecords[index];
    const definition = MEMORY_MODULE_RECORDS[index];
    exactKeys(record, REQUEST_KEYS);
    ensure(record.id === definition.id && record.path === definition.path);
    const dependencies = exactStringArray(record.dependencies);
    ensure(
      dependencies.length === definition.dependencies.length
        && dependencies.every(
          (dependency, dependencyIndex) => (
            dependency === definition.dependencies[dependencyIndex]
          ),
        ),
    );
  }
  ensure(
    new Set(inputRecords.map(({ id }) => id)).size === inputRecords.length,
  );
  validateDAG(inputRecords);

  const byId = Object.create(null);
  const canonicalRecords = [];
  for (let index = 0; index < inputRecords.length; index += 1) {
    const record = inputRecords[index];
    const definition = MEMORY_MODULE_RECORDS[index];
    const originalBytes = decodeCanonicalBase64(record.original_base64);
    ensure(
      record.original_sha256 === definition.original_sha256
        && record.original_byte_length === definition.original_byte_length
        && sha256(originalBytes) === record.original_sha256
        && originalBytes.length === record.original_byte_length,
    );
    const executedBytes = transformSource(originalBytes, definition, byId);
    const expected = graphRecord(definition, originalBytes, executedBytes);
    ensure(
      REQUEST_KEYS.every(
        (key) => JSON.stringify(record[key]) === JSON.stringify(expected[key]),
      ),
    );
    canonicalRecords.push(expected);
    byId[expected.id] = expected;
  }
  const modules = Object.freeze(canonicalRecords);
  const graphSha256 = sha256(JSON.stringify(modules));
  ensure(graphSha256 === MEMORY_GRAPH_SHA256);
  return Object.freeze({
    lane,
    nonce,
    graph_sha256: graphSha256,
    modules,
    byId: Object.freeze(byId),
  });
}

export function verifyCanonicalMemoryGraph(records, lane, nonce) {
  try {
    return verifyGraph(records, lane, nonce);
  } catch {
    throw new Error(GRAPH_ERROR);
  }
}

export async function captureAndBuildMemoryGraph(
  packageRoot,
  lane,
  nonce,
  captureObserver = undefined,
) {
  try {
    ensure(
      captureObserver === undefined || typeof captureObserver === 'function',
    );
    validateLaneNonce(lane, nonce);
    const originalBuffers = [];
    for (const definition of MEMORY_MODULE_RECORDS) {
      originalBuffers.push(await stableRead(packageRoot, definition));
    }
    const records = [];
    const executedBuffers = [];
    const byId = Object.create(null);
    for (let index = 0; index < MEMORY_MODULE_RECORDS.length; index += 1) {
      const definition = MEMORY_MODULE_RECORDS[index];
      const originalBytes = originalBuffers[index];
      const executedBytes = transformSource(originalBytes, definition, byId);
      executedBuffers.push(executedBytes);
      const record = graphRecord(definition, originalBytes, executedBytes);
      records.push(record);
      byId[record.id] = record;
    }
    const graph = Object.freeze(records);
    verifyGraph(graph, lane, nonce);
    if (captureObserver !== undefined) {
      captureObserver(Object.freeze({
        token: Object.freeze({}),
        graph,
        original_buffers: Object.freeze([...originalBuffers]),
        executed_buffers: Object.freeze([...executedBuffers]),
      }));
    }
    return graph;
  } catch {
    throw new Error(GRAPH_ERROR);
  }
}

export function memoryGraphReceipt(graph, importedEntrypoints) {
  try {
    ensure(
      graph !== null
        && typeof graph === 'object'
        && !Array.isArray(graph)
        && Array.isArray(graph.modules),
    );
    const verified = verifyGraph(graph.modules, graph.lane, graph.nonce);
    ensure(graph.graph_sha256 === verified.graph_sha256);
    ensure(
      Array.isArray(importedEntrypoints)
        && importedEntrypoints.length === ROOT_IDS.length
        && importedEntrypoints.every((id, index) => id === ROOT_IDS[index]),
    );
    return {
      mode: 'memory_data_url_module_graph',
      lane: verified.lane,
      nonce: verified.nonce,
      graph_sha256: verified.graph_sha256,
      module_count: verified.modules.length,
      modules: verified.modules.map((record) => ({
        module_id: record.id,
        original_sha256: record.original_sha256,
        original_byte_length: record.original_byte_length,
        executed_sha256: record.executed_sha256,
        executed_byte_length: record.executed_byte_length,
        data_url_sha256: record.data_url_sha256,
        data_url_byte_length: record.data_url_byte_length,
      })),
      root_entry_urls: ROOT_IDS.map((moduleId) => ({
        module_id: moduleId,
        data_url_sha256: verified.byId[moduleId].data_url_sha256,
        data_url_byte_length: verified.byId[moduleId].data_url_byte_length,
      })),
      actual_imported_entrypoints: [...importedEntrypoints],
    };
  } catch {
    throw new Error(GRAPH_ERROR);
  }
}
