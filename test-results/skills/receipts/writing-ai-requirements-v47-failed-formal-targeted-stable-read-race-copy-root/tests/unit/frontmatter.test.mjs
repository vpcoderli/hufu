import assert from 'node:assert/strict';
import test from 'node:test';

import {
  parseFrontmatter,
  renderFrontmatter,
} from '../../lib/frontmatter.mjs';

test('parses scalar values and JSON arrays from constrained YAML', () => {
  const artifact = `---
schema_version: "1.0"
artifact_id: "REQ-ORD-001"
status: draft
depends_on: ["PROF-SYS-001"]
---
# Requirement
`;

  const result = parseFrontmatter(artifact);

  assert.deepEqual(result.attributes, {
    schema_version: '1.0',
    artifact_id: 'REQ-ORD-001',
    status: 'draft',
    depends_on: ['PROF-SYS-001'],
  });
  assert.equal(result.body, '# Requirement\n');
});

test('rejects nested YAML and duplicate keys', () => {
  assert.throws(
    () => parseFrontmatter('---\na:\n  b: 1\n---\n'),
    /flat frontmatter/,
  );
  assert.throws(
    () => parseFrontmatter('---\na: 1\n  b: 1\n---\n'),
    /Only flat frontmatter/,
  );
  assert.throws(
    () => parseFrontmatter('---\na: 1\na: 2\n---\n'),
    /Duplicate frontmatter key/,
  );
});

test('renders content that round-trips', () => {
  const attributes = {
    artifact_id: 'TEST-ORD-001',
    status: 'draft',
    covers: ['REQ-ORD-001'],
  };
  const body = '# Test\n';

  const rendered = renderFrontmatter(attributes, body);
  const parsed = parseFrontmatter(rendered);

  assert.deepEqual(parsed.attributes, attributes);
  assert.equal(parsed.body, body);
});

test('rejects dangerous top-level keys without prototype injection or duplicate bypass', () => {
  for (const key of ['__proto__', 'constructor', 'prototype']) {
    assert.throws(
      () => parseFrontmatter(`---\n${key}: {"polluted":true}\n---\n`),
      new RegExp(`Invalid frontmatter key.*${key}`),
    );

    const attributes = Object.fromEntries([[key, 'value']]);
    assert.throws(
      () => renderFrontmatter(attributes, ''),
      new RegExp(`Invalid frontmatter key.*${key}`),
    );
  }

  assert.throws(
    () => parseFrontmatter(
      '---\n__proto__: {"polluted":true}\n__proto__: {"bypass":true}\n---\n',
    ),
    /Invalid frontmatter key.*__proto__/,
  );

  const parsed = parseFrontmatter('---\nsafe: value\n---\n');
  assert.equal(Object.getPrototypeOf(parsed.attributes), Object.prototype);
  assert.equal('polluted' in parsed.attributes, false);
  assert.equal({}.polluted, undefined);
});

test('round-trips the supported JSON data model without loss', () => {
  const attributes = {
    object_value: {
      enabled: true,
      retries: 3,
      fallback: null,
      nested: {
        label: 'line\n"quoted"\\slash',
      },
    },
    boolean_value: false,
    null_value: null,
    number_value: -1250.5,
    string_value: 'escaped\n"string"\\value',
    array_value: ['item', true, null, 0, { nested: 'value' }],
  };

  const parsed = parseFrontmatter(renderFrontmatter(attributes, '# Body\n'));

  assert.deepEqual(parsed.attributes, attributes);
  assert.equal(parsed.body, '# Body\n');
});

test('rejects unsupported or lossy values before rendering', () => {
  const sparseArray = [];
  sparseArray[1] = 'value';

  const cyclicObject = {};
  cyclicObject.self = cyclicObject;

  class CustomValue {
    constructor() {
      this.value = 'custom';
    }
  }

  const unsupportedValues = [
    ['undefined', undefined],
    ['function', () => 'value'],
    ['symbol', Symbol('value')],
    ['bigint', 1n],
    ['NaN', Number.NaN],
    ['Infinity', Number.POSITIVE_INFINITY],
    ['sparse array', sparseArray],
    ['Date', new Date('2026-01-01T00:00:00.000Z')],
    ['Map', new Map([['key', 'value']])],
    ['Set', new Set(['value'])],
    ['custom prototype', new CustomValue()],
    ['lossy toJSON', { value: 'kept', toJSON: () => 'lost' }],
    ['cycle', cyclicObject],
  ];

  for (const [label, value] of unsupportedValues) {
    assert.throws(
      () => renderFrontmatter({ value }, ''),
      /Unsupported frontmatter value/,
      label,
    );
  }
});

test('rejects dangerous keys inside JSON objects', () => {
  const dangerousObject = JSON.parse(
    '{"safe":true,"__proto__":{"polluted":true}}',
  );

  assert.throws(
    () => renderFrontmatter({ value: dangerousObject }, ''),
    /dangerous key.*__proto__/i,
  );
  assert.throws(
    () => parseFrontmatter(
      '---\nvalue: {"constructor":{"polluted":true}}\n---\n',
    ),
    /dangerous key.*constructor/i,
  );
});

test('rejects non-finite parsed numbers, invalid JSON, and empty values', () => {
  assert.throws(
    () => parseFrontmatter('---\nvalue: 1e400\n---\n'),
    /finite number/,
  );
  assert.throws(
    () => parseFrontmatter('---\nvalue: [invalid]\n---\n'),
    /Invalid JSON-compatible value/,
  );
  assert.throws(
    () => parseFrontmatter('---\nvalue:\n---\n'),
    /Only flat frontmatter/,
  );
});

test('rejects negative zero during parsing and rendering', () => {
  assert.throws(
    () => parseFrontmatter('---\nvalue: -0\n---\n'),
    /Unsupported frontmatter value.*negative zero/i,
  );
  assert.throws(
    () => renderFrontmatter({ value: -0 }, ''),
    /Unsupported frontmatter value.*negative zero/i,
  );
});

test('accepts CRLF, closing delimiters at EOF, and empty frontmatter', () => {
  const crlf = parseFrontmatter(
    '---\r\nstatus: draft\r\n---\r\n# Body\r\nnext\r\n',
  );
  assert.deepEqual(crlf.attributes, { status: 'draft' });
  assert.equal(crlf.body, '# Body\r\nnext\r\n');

  const atEof = parseFrontmatter('---\nstatus: draft\n---');
  assert.deepEqual(atEof.attributes, { status: 'draft' });
  assert.equal(atEof.body, '');

  const empty = parseFrontmatter('---\n---\n# Empty\n');
  assert.deepEqual(empty.attributes, {});
  assert.equal(empty.body, '# Empty\n');
});

test('skips whitespace-only frontmatter lines', () => {
  const parsed = parseFrontmatter(
    '---\nstatus: draft\n   \n\t\n---\n# Body\n',
  );

  assert.deepEqual(parsed.attributes, { status: 'draft' });
  assert.equal(parsed.body, '# Body\n');
});

test('rejects invalid top-level keys symmetrically', () => {
  for (const line of [': 1', '9bad: 1', 'bad key: 1', 'trailing : 1']) {
    assert.throws(
      () => parseFrontmatter(`---\n${line}\n---\n`),
      /Invalid frontmatter key/,
      line,
    );
  }

  for (const key of [
    '',
    '9bad',
    '-bad',
    'bad key',
    ' leading',
    'trailing ',
    'bad:key',
    'bad\nkey',
  ]) {
    const attributes = Object.fromEntries([[key, 'value']]);
    assert.throws(
      () => renderFrontmatter(attributes, ''),
      /Invalid frontmatter key/,
      key,
    );
  }
});

test('requires the opening delimiter on the first line', () => {
  assert.throws(
    () => parseFrontmatter('\n---\nstatus: draft\n---\n'),
    /Artifact must begin with YAML frontmatter/,
  );
});

test('requires a string body without coercion', () => {
  for (const body of [undefined, null, 0, false]) {
    assert.throws(
      () => renderFrontmatter({}, body),
      (error) => (
        error instanceof TypeError
        && /body must be a string/i.test(error.message)
      ),
    );
  }

  assert.equal(renderFrontmatter({}, ''), '---\n\n---\n');
  assert.equal(
    renderFrontmatter({}, '# Body\n'),
    '---\n\n---\n# Body\n',
  );
});
