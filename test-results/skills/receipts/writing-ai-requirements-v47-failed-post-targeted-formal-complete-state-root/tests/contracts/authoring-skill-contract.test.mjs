import assert from 'node:assert/strict';
import test from 'node:test';

import { assertAuthoringSkillContract } from './authoring-skill-contract.mjs';

const contract = {
  name: 'example-skill',
  requiredText: ['Example Contract', 'alpha', 'beta'],
};

function skillSource({
  body = '## Example Contract\nalpha beta\n',
  description = 'Use when checking an example skill',
  name = contract.name,
  newline = '\n',
} = {}) {
  return [
    '---',
    `name: ${name}`,
    `description: ${description}`,
    '---',
    body,
  ].join(newline);
}

function padToWordCount(text, target) {
  const current = text.trim().split(/\s+/).filter(Boolean).length;
  assert.ok(current <= target, 'fixture already exceeds target word count');
  return `${text.trimEnd()}\n${'filler '.repeat(target - current)}\n`;
}

test('accepts valid LF and CRLF skill files', () => {
  assert.doesNotThrow(() => {
    assertAuthoringSkillContract(skillSource(), contract);
  });
  assert.doesNotThrow(() => {
    assertAuthoringSkillContract(skillSource({ newline: '\r\n' }), contract);
  });
});

test('rejects junk before the first frontmatter block', () => {
  assert.throws(
    () => assertAuthoringSkillContract(`junk\n${skillSource()}`, contract),
    /begin with YAML frontmatter/i,
  );
});

test('rejects unclosed frontmatter', () => {
  const text = [
    '---',
    `name: ${contract.name}`,
    'description: Use when checking an example skill',
  ].join('\n');

  assert.throws(
    () => assertAuthoringSkillContract(text, contract),
    /frontmatter is not closed/i,
  );
});

test('compares the parsed frontmatter name with the contract name', () => {
  assert.throws(
    () => assertAuthoringSkillContract(
      skillSource({ name: 'different-skill' }),
      contract,
    ),
    /name/i,
  );
});

test('requires the parsed description to start with Use when', () => {
  assert.throws(
    () => assertAuthoringSkillContract(
      skillSource({ description: 'Checks an example skill' }),
      contract,
    ),
    /description/i,
  );
});

test('requires the named contract section to be a real Markdown heading', () => {
  const text = skillSource({
    body: [
      '# Example',
      '```markdown',
      '## Example Contract',
      '```',
      'alpha beta',
    ].join('\n'),
  });

  assert.throws(
    () => assertAuthoringSkillContract(text, contract),
    /Markdown section heading/i,
  );
});

test('rejects contract phrases scattered outside the named section', () => {
  const text = skillSource({
    body: [
      '# Example',
      'alpha',
      '## Example Contract',
      'This section omits the required details.',
      '## Later',
      'beta',
    ].join('\n'),
  });

  assert.throws(
    () => assertAuthoringSkillContract(text, contract),
    /alpha|beta/,
  );
});

test('accepts required phrases inside the named contract section', () => {
  const text = skillSource({
    body: [
      '# Example',
      '## Example Contract',
      'alpha',
      '### Nested detail',
      'beta',
      '## Later',
      'unrelated',
    ].join('\n'),
  });

  assert.doesNotThrow(() => {
    assertAuthoringSkillContract(text, contract);
  });
});

test('rejects required phrases embedded inside larger tokens', () => {
  for (const [phrase, largerToken] of [
    ['observed', 'unobserved'],
    ['unknown', 'unknownish'],
    ['stale', 'stalemate'],
    ['approval', 'disapproval'],
    ['covers', 'discovers'],
    ['RED', 'CREDITS'],
    ['observed', 'éobserved'],
    ['unknown', 'unknown界'],
  ]) {
    assert.throws(
      () => assertAuthoringSkillContract(
        skillSource({
          body: `## Example Contract\n${largerToken}\n`,
        }),
        {
          name: contract.name,
          requiredText: ['Example Contract', phrase],
        },
      ),
      new RegExp(phrase),
      `${largerToken} must not satisfy ${phrase}`,
    );
  }
});

test('accepts token-delimited single and multi-word phrases next to punctuation', () => {
  for (const [phrase, punctuatedPhrase] of [
    ['observed', '(observed),'],
    ['unknown', '[unknown].'],
    ['stale', '"stale";'],
    ['approval', 'approval:'],
    ['covers', 'covers?'],
    ['RED', '(RED).'],
    ['Task DAG', '[Task DAG]:'],
    ['data ownership', '(data ownership),'],
    ['Decision Brief', '"Decision Brief".'],
  ]) {
    assert.doesNotThrow(
      () => assertAuthoringSkillContract(
        skillSource({
          body: `## Example Contract\n${punctuatedPhrase}\n`,
        }),
        {
          name: contract.name,
          requiredText: ['Example Contract', phrase],
        },
      ),
      phrase,
    );
  }
});

test('does not open a backtick fence whose info string contains a backtick', () => {
  const text = skillSource({
    body: [
      '# Example',
      '```lang`bad',
      '## Example Contract',
      'alpha beta',
    ].join('\n'),
  });

  assert.doesNotThrow(() => {
    assertAuthoringSkillContract(text, contract);
  });
});

test('allows backticks in a tilde fence info string', () => {
  const text = skillSource({
    body: [
      '# Example',
      '~~~lang`ok',
      '## Example Contract',
      'phrases are hidden inside the fence',
      '~~~',
      '## Example Contract',
      'alpha beta',
    ].join('\n'),
  });

  assert.doesNotThrow(() => {
    assertAuthoringSkillContract(text, contract);
  });
});

test('rejects a contract heading inside an unordered list-item fence', () => {
  const text = skillSource({
    body: [
      '- ```markdown',
      '  ## Example Contract',
      '  alpha beta',
      '  ```',
    ].join('\n'),
  });

  assert.throws(
    () => assertAuthoringSkillContract(text, contract),
    /Markdown section heading/i,
  );
});

test('rejects a contract heading inside an ordered list-item fence', () => {
  const text = skillSource({
    body: [
      '1. ```markdown',
      '   ## Example Contract',
      '   alpha beta',
      '   ```',
    ].join('\n'),
  });

  assert.throws(
    () => assertAuthoringSkillContract(text, contract),
    /Markdown section heading/i,
  );
});

test('rejects a contract heading inside an HTML comment', () => {
  const text = skillSource({
    body: [
      '<!--',
      '## Example Contract',
      'alpha beta',
      '-->',
    ].join('\n'),
  });

  assert.throws(
    () => assertAuthoringSkillContract(text, contract),
    /Markdown section heading/i,
  );
});

test('rejects a contract heading inside a case-insensitive pre block', () => {
  const text = skillSource({
    body: [
      '<PrE class="example">',
      '## Example Contract',
      'alpha beta',
      '</pRE>',
    ].join('\n'),
  });

  assert.throws(
    () => assertAuthoringSkillContract(text, contract),
    /Markdown section heading/i,
  );
});

test('rejects required phrases hidden in non-rendered constructs', () => {
  for (const [label, hiddenContent] of [
    ['standalone fence', ['```text', 'alpha beta', '```']],
    ['list-item fence', ['- ```text', '  alpha beta', '  ```']],
    ['HTML comment', ['<!--', 'alpha beta', '-->']],
    ['pre block', ['<pre>', 'alpha beta', '</pre>']],
  ]) {
    const text = skillSource({
      body: [
        '## Example Contract',
        ...hiddenContent,
      ].join('\n'),
    });

    assert.throws(
      () => assertAuthoringSkillContract(text, contract),
      /alpha|beta/,
      label,
    );
  }
});

test('accepts a real contract heading after non-rendered constructs close', () => {
  for (const [label, prefix] of [
    [
      'standalone fence',
      ['```markdown', '## Hidden Contract', '```'],
    ],
    [
      'unordered list-item fence',
      ['- ```markdown', '  ## Hidden Contract', '  ```'],
    ],
    [
      'ordered list-item fence',
      ['1. ```markdown', '   ## Hidden Contract', '   ```'],
    ],
    [
      'single and multiline HTML comments',
      [
        '<!-- ## Hidden Contract -->',
        '<!--',
        '## Hidden Contract',
        '-->',
      ],
    ],
    [
      'case-insensitive pre block',
      ['<PRE>', '## Hidden Contract', '</Pre>'],
    ],
  ]) {
    const text = skillSource({
      body: [
        ...prefix,
        '## Example Contract',
        'alpha beta',
      ].join('\n'),
    });

    assert.doesNotThrow(
      () => assertAuthoringSkillContract(text, contract),
      label,
    );
  }
});

test('rejects required phrases found only in blockquote fenced code', () => {
  const text = skillSource({
    body: [
      '## Example Contract',
      '> ```text',
      '> alpha beta',
      '> ```',
    ].join('\n'),
  });

  assert.throws(
    () => assertAuthoringSkillContract(text, contract),
    /alpha|beta/,
  );
});

test('rejects required phrases found only in indented code', () => {
  const text = skillSource({
    body: [
      '## Example Contract',
      '    alpha beta',
    ].join('\n'),
  });

  assert.throws(
    () => assertAuthoringSkillContract(text, contract),
    /alpha|beta/,
  );
});

test('rejects required phrases found only in a deeply nested list fence', () => {
  const text = skillSource({
    body: [
      '## Example Contract',
      '- outer',
      '  - inner',
      '    - ```text',
      '      alpha beta',
      '      ```',
    ].join('\n'),
  });

  assert.throws(
    () => assertAuthoringSkillContract(text, contract),
    /alpha|beta/,
  );
});

test('rejects a contract heading and phrases inside a script HTML block', () => {
  const text = skillSource({
    body: [
      '<script>',
      '## Example Contract',
      'alpha beta',
      '</script>',
    ].join('\n'),
  });

  assert.throws(
    () => assertAuthoringSkillContract(text, contract),
    /Markdown section heading/i,
  );
});

test('rejects a contract heading and phrases inside a div HTML block', () => {
  const text = skillSource({
    body: [
      '<div>',
      '## Example Contract',
      'alpha beta',
      '</div>',
    ].join('\n'),
  });

  assert.throws(
    () => assertAuthoringSkillContract(text, contract),
    /Markdown section heading/i,
  );
});

test('requires a rendered contract heading to be top-level', () => {
  const text = skillSource({
    body: [
      '> ## Example Contract',
      '>',
      '> alpha beta',
    ].join('\n'),
  });

  assert.throws(
    () => assertAuthoringSkillContract(text, contract),
    /Markdown section heading/i,
  );
});

test('retains visible prose, list, and table-like text in a section', () => {
  const text = skillSource({
    body: [
      '## Example Contract',
      'Prose records observed evidence.',
      '- A list records unknown values.',
      '| Field | Value |',
      '| --- | --- |',
      '| Plan | Task DAG |',
    ].join('\n'),
  });

  assert.doesNotThrow(() => {
    assertAuthoringSkillContract(text, {
      name: contract.name,
      requiredText: [
        'Example Contract',
        'observed',
        'unknown',
        'Task DAG',
      ],
    });
  });
});

test('counts rendered inline code as visible section text', () => {
  const text = skillSource({
    body: [
      '## Example Contract',
      'Use `alpha` and `beta`.',
    ].join('\n'),
  });

  assert.doesNotThrow(() => {
    assertAuthoringSkillContract(text, contract);
  });
});

test('rejects forbidden description words next to punctuation', () => {
  for (const description of [
    'Use when the check creates.',
    'Use when this workflow, needs attention',
    'Use when one step then; another follows',
    'Use when the skill generates!',
  ]) {
    assert.throws(
      () => assertAuthoringSkillContract(
        skillSource({ description }),
        contract,
      ),
      /description/i,
      description,
    );
  }
});

test('rejects workflows as a complete forbidden description word', () => {
  assert.throws(
    () => assertAuthoringSkillContract(
      skillSource({
        description: 'Use when coordinating workflows across agents.',
      }),
      contract,
    ),
    /description/i,
  );
});

test('allows forbidden substrings inside larger description words', () => {
  assert.doesNotThrow(() => {
    assertAuthoringSkillContract(
      skillSource({
        description: 'Use when a check recreates prior evidence',
      }),
      contract,
    );
  });
});

test('accepts exactly 700 words including a trailing newline', () => {
  const text = padToWordCount(skillSource(), 700);

  assert.doesNotThrow(() => {
    assertAuthoringSkillContract(text, contract);
  });
});

test('rejects 701 words', () => {
  const text = padToWordCount(skillSource(), 701);

  assert.throws(
    () => assertAuthoringSkillContract(text, contract),
    /exceeds 700 words/i,
  );
});
