import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getDashboard } from './dashboard.service';
import type { RequestUser } from '../../middleware/requireAuth';

const consultant: RequestUser = {
  id: '00000000-0000-4000-8000-000000000002',
  role: 'consultant',
  active: true,
  name: 'Amit',
};

describe('dashboard consultant scope', () => {
  it('returns 403 when consultantId is another person', async () => {
    await assert.rejects(
      () =>
        getDashboard(consultant, {
          from: '2026-12-01',
          to: '2026-12-31',
          consultantId: '00000000-0000-4000-8000-000000000003',
        }),
      (err: unknown) => {
        assert.ok(err instanceof Error);
        assert.match(err.message, /Forbidden/i);
        return true;
      }
    );
  });
});
