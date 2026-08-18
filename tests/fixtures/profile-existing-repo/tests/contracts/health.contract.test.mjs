import { afterAll, describe, expect, it } from 'vitest';

import { server } from '../../src/server.mjs';

afterAll(() => {
  server.close();
});

describe('health contract', () => {
  it('returns the stable health payload', async () => {
    server.listen(0);
    const address = server.address();
    const response = await fetch(`http://127.0.0.1:${address.port}/health`);
    expect(await response.json()).toEqual({ status: 'ok' });
  });
});
