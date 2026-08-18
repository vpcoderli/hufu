import assert from 'node:assert/strict';
import { Parser } from 'commonmark';

import { parseFrontmatter } from '../../lib/frontmatter.mjs';

const TOKEN_CHARACTER = String.raw`\p{L}\p{M}\p{N}\p{Pc}`;
const EXCLUDED_VISIBLE_NODES = new Set(['code_block', 'html_block']);
const BLOCK_CONTAINER_NODES = new Set([
  'block_quote',
  'custom_block',
  'heading',
  'item',
  'list',
  'paragraph',
]);
const markdownParser = new Parser();

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasTokenDelimitedPhrase(text, phrase) {
  return new RegExp(
    `(?<![${TOKEN_CHARACTER}])${escapeRegExp(phrase)}(?![${TOKEN_CHARACTER}])`,
    'u',
  ).test(text);
}

function collectVisibleText(node, parts) {
  if (EXCLUDED_VISIBLE_NODES.has(node.type)) {
    return;
  }

  if (node.type === 'text' || node.type === 'code') {
    parts.push(node.literal ?? '');
    return;
  }

  if (node.type === 'softbreak' || node.type === 'linebreak') {
    parts.push(' ');
    return;
  }

  if (node.type === 'html_inline') {
    return;
  }

  for (let child = node.firstChild; child !== null; child = child.next) {
    collectVisibleText(child, parts);
  }

  if (BLOCK_CONTAINER_NODES.has(node.type)) {
    parts.push('\n');
  }
}

function visibleText(node) {
  const parts = [];
  collectVisibleText(node, parts);
  return parts.join('');
}

function contractSection(body, title) {
  const document = markdownParser.parse(body);
  let heading;

  for (
    let candidate = document.firstChild;
    candidate !== null;
    candidate = candidate.next
  ) {
    if (
      candidate.type === 'heading'
      && visibleText(candidate).trim() === title
    ) {
      heading = candidate;
      break;
    }
  }

  assert.notEqual(
    heading,
    undefined,
    `missing Markdown section heading: ${title}`,
  );

  const sectionNodes = [];
  for (
    let node = heading.next;
    node !== null;
    node = node.next
  ) {
    if (node.type === 'heading' && node.level <= heading.level) {
      break;
    }
    sectionNodes.push(visibleText(node));
  }

  return sectionNodes.join('\n');
}

export function assertAuthoringSkillContract(text, contract) {
  const { attributes, body } = parseFrontmatter(text);

  assert.equal(
    attributes.name,
    contract.name,
    `frontmatter name must be ${contract.name}`,
  );
  assert.equal(
    typeof attributes.description,
    'string',
    'frontmatter description must be a string',
  );
  assert.match(
    attributes.description,
    /^Use when /,
    'frontmatter description must start with Use when',
  );
  assert.doesNotMatch(
    attributes.description,
    /\b(?:then|creates|generates|workflows?)\b/i,
    'frontmatter description contains a forbidden discovery term',
  );

  const [sectionTitle, ...requiredPhrases] = contract.requiredText;
  const section = contractSection(body, sectionTitle);

  for (const phrase of requiredPhrases) {
    assert.ok(
      hasTokenDelimitedPhrase(section, phrase),
      `${sectionTitle} section must include ${phrase}`,
    );
  }

  const wordCount = text.trim().split(/\s+/).filter(Boolean).length;
  assert.ok(
    wordCount <= 700,
    `${contract.name} exceeds 700 words`,
  );
}
