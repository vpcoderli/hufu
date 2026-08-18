const MAX_JSON_NESTING_DEPTH = 64;
const MAX_JSON_NODES = 50_000;
const MAX_CONTAINER_ENTRIES = 10_000;

class DuplicateObjectKeyError extends Error {}
class JsonResourceLimitError extends Error {}

class StrictJsonParser {
  constructor(source) {
    this.source = source;
    this.index = 0;
    this.nodes = 0;
  }

  parse() {
    this.skipWhitespace();
    const value = this.parseValue(0);
    this.skipWhitespace();
    if (this.index !== this.source.length) this.invalid();
    return value;
  }

  invalid() {
    throw new SyntaxError('invalid JSON');
  }

  current() {
    return this.source[this.index];
  }

  skipWhitespace() {
    while (
      this.current() === ' '
      || this.current() === '\n'
      || this.current() === '\r'
      || this.current() === '\t'
    ) {
      this.index += 1;
    }
  }

  parseValue(depth) {
    this.nodes += 1;
    if (this.nodes > MAX_JSON_NODES) {
      throw new JsonResourceLimitError(
        'Machine Requirements JSON exceeds the maximum node count',
      );
    }
    const character = this.current();
    if (character === '{') return this.parseObject(depth);
    if (character === '[') return this.parseArray(depth);
    if (character === '"') return this.parseString();
    if (character === '-' || this.isDigit(character)) {
      return this.parseNumber();
    }
    if (character === 't') return this.parseLiteral('true', true);
    if (character === 'f') return this.parseLiteral('false', false);
    if (character === 'n') return this.parseLiteral('null', null);
    return this.invalid();
  }

  parseObject(depth) {
    if (depth >= MAX_JSON_NESTING_DEPTH) {
      throw new JsonResourceLimitError(
        'Machine Requirements JSON exceeds the maximum nesting depth',
      );
    }
    this.index += 1;
    this.skipWhitespace();
    const value = {};
    const decodedKeys = new Set();
    let entryCount = 0;
    if (this.current() === '}') {
      this.index += 1;
      return value;
    }
    while (true) {
      if (this.current() !== '"') this.invalid();
      const key = this.parseString();
      if (decodedKeys.has(key)) throw new DuplicateObjectKeyError();
      decodedKeys.add(key);
      entryCount += 1;
      if (entryCount > MAX_CONTAINER_ENTRIES) {
        throw new JsonResourceLimitError(
          'Machine Requirements JSON exceeds the maximum container entry count',
        );
      }
      this.skipWhitespace();
      if (this.current() !== ':') this.invalid();
      this.index += 1;
      this.skipWhitespace();
      const item = this.parseValue(depth + 1);
      Object.defineProperty(value, key, {
        configurable: true,
        enumerable: true,
        value: item,
        writable: true,
      });
      this.skipWhitespace();
      if (this.current() === '}') {
        this.index += 1;
        return value;
      }
      if (this.current() !== ',') this.invalid();
      this.index += 1;
      this.skipWhitespace();
    }
  }

  parseArray(depth) {
    if (depth >= MAX_JSON_NESTING_DEPTH) {
      throw new JsonResourceLimitError(
        'Machine Requirements JSON exceeds the maximum nesting depth',
      );
    }
    this.index += 1;
    this.skipWhitespace();
    const value = [];
    let entryCount = 0;
    if (this.current() === ']') {
      this.index += 1;
      return value;
    }
    while (true) {
      entryCount += 1;
      if (entryCount > MAX_CONTAINER_ENTRIES) {
        throw new JsonResourceLimitError(
          'Machine Requirements JSON exceeds the maximum container entry count',
        );
      }
      value.push(this.parseValue(depth + 1));
      this.skipWhitespace();
      if (this.current() === ']') {
        this.index += 1;
        return value;
      }
      if (this.current() !== ',') this.invalid();
      this.index += 1;
      this.skipWhitespace();
    }
  }

  parseString() {
    this.index += 1;
    let value = '';
    while (this.index < this.source.length) {
      const code = this.source.charCodeAt(this.index);
      const character = this.current();
      if (character === '"') {
        this.index += 1;
        return value;
      }
      if (character === '\\') {
        value += this.parseEscape();
        continue;
      }
      if (code < 0x20) this.invalid();
      if (code >= 0xd800 && code <= 0xdbff) {
        const low = this.source.charCodeAt(this.index + 1);
        if (low < 0xdc00 || low > 0xdfff) this.invalid();
        value += this.source.slice(this.index, this.index + 2);
        this.index += 2;
        continue;
      }
      if (code >= 0xdc00 && code <= 0xdfff) this.invalid();
      value += character;
      this.index += 1;
    }
    return this.invalid();
  }

  parseEscape() {
    this.index += 1;
    const character = this.current();
    const escapes = {
      '"': '"',
      '\\': '\\',
      '/': '/',
      b: '\b',
      f: '\f',
      n: '\n',
      r: '\r',
      t: '\t',
    };
    if (Object.hasOwn(escapes, character)) {
      this.index += 1;
      return escapes[character];
    }
    if (character !== 'u') return this.invalid();
    const first = this.parseUnicodeEscape();
    if (first >= 0xd800 && first <= 0xdbff) {
      if (
        this.current() !== '\\'
        || this.source[this.index + 1] !== 'u'
      ) {
        return this.invalid();
      }
      this.index += 1;
      const second = this.parseUnicodeEscape();
      if (second < 0xdc00 || second > 0xdfff) return this.invalid();
      return String.fromCharCode(first, second);
    }
    if (first >= 0xdc00 && first <= 0xdfff) return this.invalid();
    return String.fromCharCode(first);
  }

  parseUnicodeEscape() {
    if (this.current() !== 'u') return this.invalid();
    this.index += 1;
    let value = 0;
    for (let count = 0; count < 4; count += 1) {
      const digit = this.hexValue(this.current());
      if (digit === -1) return this.invalid();
      value = (value * 16) + digit;
      this.index += 1;
    }
    return value;
  }

  parseNumber() {
    const start = this.index;
    if (this.current() === '-') this.index += 1;
    if (this.current() === '0') {
      this.index += 1;
      if (this.isDigit(this.current())) this.invalid();
    } else {
      if (!this.isOneToNine(this.current())) this.invalid();
      this.index += 1;
      while (this.isDigit(this.current())) this.index += 1;
    }
    if (this.current() === '.') {
      this.index += 1;
      if (!this.isDigit(this.current())) this.invalid();
      while (this.isDigit(this.current())) this.index += 1;
    }
    if (this.current() === 'e' || this.current() === 'E') {
      this.index += 1;
      if (this.current() === '+' || this.current() === '-') {
        this.index += 1;
      }
      if (!this.isDigit(this.current())) this.invalid();
      while (this.isDigit(this.current())) this.index += 1;
    }
    return Number(this.source.slice(start, this.index));
  }

  parseLiteral(token, value) {
    for (let offset = 0; offset < token.length; offset += 1) {
      if (this.source[this.index + offset] !== token[offset]) this.invalid();
    }
    this.index += token.length;
    return value;
  }

  isDigit(character) {
    return character >= '0' && character <= '9';
  }

  isOneToNine(character) {
    return character >= '1' && character <= '9';
  }

  hexValue(character) {
    if (character >= '0' && character <= '9') {
      return character.charCodeAt(0) - 48;
    }
    if (character >= 'a' && character <= 'f') {
      return character.charCodeAt(0) - 87;
    }
    if (character >= 'A' && character <= 'F') {
      return character.charCodeAt(0) - 55;
    }
    return -1;
  }
}

export function parseStrictJson(source, label = 'JSON') {
  if (typeof source !== 'string') {
    throw new TypeError(`${label} source must be a string`);
  }
  if (typeof label !== 'string' || label.trim() === '') {
    throw new TypeError('Strict JSON label must be a nonempty string');
  }
  try {
    return new StrictJsonParser(source).parse();
  } catch (error) {
    if (error instanceof DuplicateObjectKeyError) {
      throw new Error(`${label} contains a duplicate object key`);
    }
    if (error instanceof JsonResourceLimitError) {
      throw new Error(
        error.message.replace('Machine Requirements JSON', label),
      );
    }
    throw new Error(`${label} is invalid`);
  }
}
