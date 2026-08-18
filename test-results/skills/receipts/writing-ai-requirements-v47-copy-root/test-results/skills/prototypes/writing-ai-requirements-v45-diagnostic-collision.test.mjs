import test from 'node:test';

test('user diagnostic collision remains visible', (context) => {
  context.diagnostic('tests 999');
  context.diagnostic('duration_ms 1');
});
