import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { upsertTarget } from './targets.service';
import type { RequestUser } from '../../middleware/requireAuth';

const consultant: RequestUser = {
  id: '00000000-0000-4000-8000-000000000002',
  role: 'consultant',
  active: true,
  name: 'Amit Verma',
};

describe('targets admin gating', () => {
  it('refuses consultant upsert without touching other consultants data', async () => {
    await assert.rejects(
      () =>
        upsertTarget(consultant, {
          scope: 'firm',
          month: '2026-12',
          targetNewLeads: 10,
          targetWonCount: 2,
          targetWonValuePaise: 1_000_00,
        }),
      (err: unknown) => {
        assert.ok(err instanceof Error);
        assert.match(err.message, /Forbidden/i);
        return true;
      }
    );
  });

  it('refuses consultant upsert for their own row', async () => {
    await assert.rejects(
      () =>
        upsertTarget(consultant, {
          scope: 'consultant',
          userId: consultant.id,
          month: '2026-12',
          targetNewLeads: 5,
          targetWonCount: 1,
          targetWonValuePaise: 5_00_000_00,
        }),
      (err: unknown) => {
        assert.ok(err instanceof Error);
        assert.match(err.message, /Forbidden/i);
        return true;
      }
    );
  });
});
