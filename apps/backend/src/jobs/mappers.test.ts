import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildDedupeKey, mergeAppSettings } from './mappers';

describe('buildDedupeKey', () => {
  it('is stable per day, type, user, and anchor', () => {
    const key = buildDedupeKey(
      {
        userId: 'u1',
        type: 'due_today',
        followUpId: 'fu-1',
        leadId: 'lead-1',
        createdAt: '2026-11-23T10:00:00.000Z',
      },
      '2026-11-23'
    );
    assert.equal(key, '2026-11-23|due_today|u1|fu-1');
  });

  it('falls back to lead id when follow-up is missing', () => {
    const key = buildDedupeKey(
      {
        userId: 'u1',
        type: 'stale_lead',
        leadId: 'lead-9',
        createdAt: '2026-11-23T10:00:00.000Z',
      },
      '2026-11-23'
    );
    assert.equal(key, '2026-11-23|stale_lead|u1|lead-9');
  });
});

describe('mergeAppSettings', () => {
  it('keeps defaults when settings row is empty', () => {
    const settings = mergeAppSettings(null);
    assert.equal(settings.escalationDays.adminEscalationDays, 7);
    assert.ok(settings.reminderTimes.morningDigestTime);
  });

  it('overrides escalation days from stored JSON', () => {
    const settings = mergeAppSettings({
      escalationDays: { adminEscalationDays: 1, ownerEscalationDays: 2, assigneeReminderDays: 1 },
    });
    assert.equal(settings.escalationDays.adminEscalationDays, 1);
    assert.equal(settings.escalationDays.ownerEscalationDays, 2);
  });
});
