const FRONTMATTER_KEY_PATTERN = /^[A-Za-z_][A-Za-z0-9_-]*$/;
const DANGEROUS_KEYS = new Set([
  '__proto__',
  'constructor',
  'prototype',
]);

function validateFrontmatterKey(key, lineNumber) {
  if (
    typeof key !== 'string'
    || !FRONTMATTER_KEY_PATTERN.test(key)
    || DANGEROUS_KEYS.has(key)
  ) {
    const location = lineNumber === undefined ? '' : ` at line ${lineNumber}`;
    throw new Error(
      `Invalid frontmatter key: ${JSON.stringify(key)}${location}`,
    );
  }

  return key;
}

function unsupportedValue(path, detail) {
  throw new TypeError(`Unsupported frontmatter value at ${path}: ${detail}`);
}

function validateDataProperty(object, key, path) {
  const descriptor = Object.getOwnPropertyDescriptor(object, key);

  if (
    descriptor === undefined
    || !descriptor.enumerable
    || !Object.hasOwn(descriptor, 'value')
  ) {
    unsupportedValue(path, 'properties must be enumerable data properties');
  }

  return descriptor.value;
}

function validateArray(value, path, ancestors) {
  if (Object.getPrototypeOf(value) !== Array.prototype) {
    unsupportedValue(path, 'arrays must use the standard Array prototype');
  }

  for (const key of Reflect.ownKeys(value)) {
    if (key === 'length') {
      continue;
    }

    if (typeof key !== 'string') {
      unsupportedValue(path, 'symbol-keyed array properties are not supported');
    }

    const index = Number(key);
    if (
      !/^(?:0|[1-9]\d*)$/.test(key)
      || !Number.isSafeInteger(index)
      || index < 0
      || index >= value.length
    ) {
      unsupportedValue(path, `array property ${JSON.stringify(key)} is not supported`);
    }
  }

  for (let index = 0; index < value.length; index += 1) {
    if (!Object.hasOwn(value, index)) {
      unsupportedValue(path, `sparse array hole at index ${index}`);
    }

    const itemPath = `${path}[${index}]`;
    const item = validateDataProperty(value, String(index), itemPath);
    validateJsonValue(item, itemPath, ancestors);
  }
}

function validatePlainObject(value, path, ancestors) {
  if (Object.getPrototypeOf(value) !== Object.prototype) {
    unsupportedValue(path, 'objects must use the standard Object prototype');
  }

  for (const key of Reflect.ownKeys(value)) {
    if (typeof key !== 'string') {
      unsupportedValue(path, 'symbol-keyed object properties are not supported');
    }

    if (DANGEROUS_KEYS.has(key)) {
      unsupportedValue(path, `dangerous key ${JSON.stringify(key)} is not supported`);
    }

    const propertyPath = `${path}.${key}`;
    const propertyValue = validateDataProperty(value, key, propertyPath);
    validateJsonValue(propertyValue, propertyPath, ancestors);
  }
}

function validateJsonValue(value, path, ancestors = new Set()) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') {
    return;
  }

  if (typeof value === 'number') {
    if (Object.is(value, -0)) {
      unsupportedValue(path, 'negative zero is not supported');
    }

    if (!Number.isFinite(value)) {
      unsupportedValue(path, 'number must be a finite number');
    }
    return;
  }

  if (typeof value !== 'object') {
    unsupportedValue(path, `type ${typeof value} is not JSON-compatible`);
  }

  if (ancestors.has(value)) {
    unsupportedValue(path, 'cyclic references are not supported');
  }

  ancestors.add(value);
  try {
    if (Array.isArray(value)) {
      validateArray(value, path, ancestors);
    } else {
      validatePlainObject(value, path, ancestors);
    }
  } finally {
    ancestors.delete(value);
  }
}

export function parseValue(raw) {
  const value = raw.trim();

  if (value.length === 0) {
    throw new Error('Only flat frontmatter values are supported');
  }

  if (
    value.startsWith('[')
    || value.startsWith('{')
    || value.startsWith('"')
    || /^(?:true|false|null|-?\d)/.test(value)
  ) {
    let parsed;
    try {
      parsed = JSON.parse(value);
    } catch {
      throw new Error(`Invalid JSON-compatible value: ${value}`);
    }

    validateJsonValue(parsed, 'parsed value');
    return parsed;
  }

  return value;
}

function openingLength(text) {
  if (text.startsWith('---\r\n')) {
    return 5;
  }

  if (text.startsWith('---\n')) {
    return 4;
  }

  throw new Error('Artifact must begin with YAML frontmatter');
}

export function parseFrontmatter(text) {
  const attributes = new Map();
  let cursor = openingLength(text);
  let lineNumber = 2;

  while (cursor <= text.length) {
    const newlineIndex = text.indexOf('\n', cursor);
    const hasNewline = newlineIndex !== -1;
    let lineEnd = hasNewline ? newlineIndex : text.length;

    if (hasNewline && text[lineEnd - 1] === '\r') {
      lineEnd -= 1;
    }

    const line = text.slice(cursor, lineEnd);
    const nextCursor = hasNewline ? newlineIndex + 1 : text.length;

    if (line === '---') {
      return {
        attributes: Object.fromEntries(attributes),
        body: text.slice(nextCursor),
      };
    }

    if (/^\s*$/.test(line)) {
      if (!hasNewline) {
        break;
      }
    } else {
      if (/^\s/.test(line)) {
        throw new Error(
          `Only flat frontmatter is supported at line ${lineNumber}`,
        );
      }

      const separatorIndex = line.indexOf(':');
      if (separatorIndex === -1) {
        throw new Error(`Invalid frontmatter line: ${line} at line ${lineNumber}`);
      }

      const key = validateFrontmatterKey(
        line.slice(0, separatorIndex),
        lineNumber,
      );

      if (attributes.has(key)) {
        throw new Error(`Duplicate frontmatter key: ${key} at line ${lineNumber}`);
      }

      attributes.set(key, parseValue(line.slice(separatorIndex + 1)));
    }

    if (!hasNewline) {
      break;
    }

    cursor = nextCursor;
    lineNumber += 1;
  }

  throw new Error('Artifact frontmatter is not closed');
}

function frontmatterEntries(attributes) {
  if (
    attributes === null
    || typeof attributes !== 'object'
    || Array.isArray(attributes)
    || Object.getPrototypeOf(attributes) !== Object.prototype
  ) {
    unsupportedValue(
      'frontmatter attributes',
      'attributes must be a plain object',
    );
  }

  const entries = [];
  const ancestors = new Set([attributes]);

  for (const key of Reflect.ownKeys(attributes)) {
    if (typeof key !== 'string') {
      unsupportedValue(
        'frontmatter attributes',
        'symbol-keyed attributes are not supported',
      );
    }

    validateFrontmatterKey(key);
    const value = validateDataProperty(
      attributes,
      key,
      `frontmatter key ${JSON.stringify(key)}`,
    );
    validateJsonValue(
      value,
      `frontmatter key ${JSON.stringify(key)}`,
      ancestors,
    );
    entries.push([key, value]);
  }

  return entries;
}

function renderValue(value) {
  return JSON.stringify(value);
}

export function renderFrontmatter(attributes, body) {
  if (typeof body !== 'string') {
    throw new TypeError('Frontmatter body must be a string');
  }

  const lines = frontmatterEntries(attributes)
    .map(([key, value]) => `${key}: ${renderValue(value)}`)
    .join('\n');

  return `---\n${lines}\n---\n${body}`;
}
