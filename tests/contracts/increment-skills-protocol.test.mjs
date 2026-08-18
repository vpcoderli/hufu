import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { Parser } from 'commonmark';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url));

// Every decision-bearing authoring skill that runs grilling frontier rounds
// carries an identical `## Interaction Protocol` section in its reference
// contract. Task 9 seeded this with the two increment carriers; Task 11
// grows it to all seven full-chain carriers (requirements, architecture,
// components, implementation, tests) that now adopt the same protocol text.
const CARRIER_FILES = [
  'skills/writing-ai-increment/references/increment-intent-contract.md',
  'skills/designing-ai-increment/references/increment-design-contract.md',
  'skills/writing-ai-requirements/references/requirements-interaction-protocol.md',
  'skills/designing-ai-architecture/references/machine-architecture-contract.md',
  'skills/designing-ai-components/references/high-level-design-contract.md',
  'skills/designing-ai-implementation/references/detailed-design-contract.md',
  'skills/designing-ai-tests/references/test-spec-contract.md',
];

const HEADING = '## Interaction Protocol';
const [, HEADING_MARKER, HEADING_TEXT] = HEADING.match(/^(#+)\s+(.*)$/);
const HEADING_LEVEL = HEADING_MARKER.length;

const markdownParser = new Parser();

// Concatenates the literal inline text of a heading node (ignoring emphasis,
// code-span, and other inline wrapper nodes), so it can be compared against
// the plain heading title.
function headingText(node) {
  let text = '';

  (function walk(current) {
    if (current.type === 'text' || current.type === 'code') {
      text += current.literal ?? '';
      return;
    }
    for (let child = current.firstChild; child !== null; child = child.next) {
      walk(child);
    }
  })(node);

  return text;
}

// Maps each 1-indexed source line number to the character offset of its
// first character, so a CommonMark node's `sourcepos` ([line, column]) can
// be converted back into an offset into the original raw text.
function lineStartOffsets(text) {
  const offsets = [0];
  for (let index = 0; index < text.length; index += 1) {
    if (text[index] === '\n') {
      offsets.push(index + 1);
    }
  }
  return offsets;
}

function sourceOffset(node, offsets) {
  const [line, column] = node.sourcepos[0];
  return offsets[line - 1] + (column - 1);
}

// Extracts from the `## Interaction Protocol` heading (inclusive) to the
// next heading at the same or a shallower level (exclusive), or end of
// file, whichever comes first. Heading boundaries are found by walking the
// CommonMark AST rather than scanning raw text with a heading regex, so a
// `## `-prefixed line inside a fenced code block (the four full-chain
// contracts each carry fenced JSON examples elsewhere in the document) is
// never misread as a section boundary. The returned slice is still taken
// from the original source text by offset, not reassembled from the AST, so
// the byte-identity comparison below stays exact rather than comparing a
// reformatted/visible-text reconstruction.
function extractInteractionProtocol(text, relativePath) {
  const document = markdownParser.parse(text);
  const offsets = lineStartOffsets(text);

  let start;
  for (let node = document.firstChild; node !== null; node = node.next) {
    if (
      node.type === 'heading'
      && node.level === HEADING_LEVEL
      && headingText(node).trim() === HEADING_TEXT
    ) {
      start = node;
      break;
    }
  }
  assert.ok(start, `${relativePath} is missing a "${HEADING}" heading`);

  let next;
  for (let node = start.next; node !== null; node = node.next) {
    if (node.type === 'heading' && node.level <= start.level) {
      next = node;
      break;
    }
  }

  const startOffset = sourceOffset(start, offsets);
  const endOffset = next ? sourceOffset(next, offsets) : text.length;

  return text.slice(startOffset, endOffset);
}

test('every grilling-protocol carrier reference contract has an Interaction Protocol section', async () => {
  assert.ok(
    CARRIER_FILES.length >= 2,
    'expected at least two carriers to compare for byte-identity',
  );

  for (const relativePath of CARRIER_FILES) {
    const text = await readFile(path.join(packageRoot, relativePath), 'utf8');
    const section = extractInteractionProtocol(text, relativePath);
    assert.ok(
      section.length > HEADING.length,
      `${relativePath} Interaction Protocol section must not be empty`,
    );
  }
});

test('all grilling-protocol carriers share one byte-identical Interaction Protocol section', async () => {
  const sections = await Promise.all(
    CARRIER_FILES.map(async (relativePath) => {
      const text = await readFile(path.join(packageRoot, relativePath), 'utf8');
      return extractInteractionProtocol(text, relativePath);
    }),
  );

  const [referencePath, ...otherPaths] = CARRIER_FILES;
  const [referenceSection, ...otherSections] = sections;

  otherPaths.forEach((relativePath, index) => {
    assert.equal(
      otherSections[index],
      referenceSection,
      `${relativePath} Interaction Protocol section must be byte-identical to ${referencePath}`,
    );
  });
});
