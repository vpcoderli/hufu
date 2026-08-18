import assert from 'node:assert/strict';
import test from 'node:test';

test('passing runtime control', () => {
  assert.equal(
    process.versions.node,
    process.env.AI_SDLC_V46_REQUESTED_VERSION,
  );
});

test('timed parent cancels child', { timeout: 20 }, async (context) => {
  await context.test('cancelled child', async () => {
    await new Promise(() => {});
  });
});

test('skipped control', { skip: true }, () => {});
test('todo control', { todo: true }, () => {});
