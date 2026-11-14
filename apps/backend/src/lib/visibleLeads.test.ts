import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { visibleLeadsCondition } from './visibleLeads';

describe('visibleLeadsCondition', () => {
  it('admins see every lead (TRUE, no bind params)', () => {
    const cond = visibleLeadsCondition(
      { id: 'admin-1', role: 'admin' },
      'leads',
      1
    );
    assert.equal(cond.sql, 'TRUE');
    assert.deepEqual(cond.params, []);
  });

  it('consultants see owned leads or Pending follow-ups assigned to them', () => {
    const cond = visibleLeadsCondition(
      { id: 'consultant-9', role: 'consultant' },
      'leads',
      3
    );
    assert.match(cond.sql, /leads\.owner_id = \$3/);
    assert.match(cond.sql, /_vis_fu\.assigned_to_id = \$3/);
    assert.match(cond.sql, /_vis_fu\.status = 'Pending'/);
    assert.deepEqual(cond.params, ['consultant-9']);
  });

  it('uses the provided lead alias', () => {
    const cond = visibleLeadsCondition(
      { id: 'c1', role: 'consultant' },
      'l',
      1
    );
    assert.match(cond.sql, /l\.owner_id = \$1/);
    assert.match(cond.sql, /_vis_fu\.lead_id = l\.id/);
  });
});
