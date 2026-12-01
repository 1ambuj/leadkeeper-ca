import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ConsoleEmailProvider } from './emailProvider';

describe('ConsoleEmailProvider', () => {
  it('reports ok without throwing', async () => {
    const provider = new ConsoleEmailProvider();
    const result = await provider.send({
      to: 'test@example.com',
      subject: 'Hello',
      body: 'Body',
    });
    assert.equal(result.ok, true);
  });
});
