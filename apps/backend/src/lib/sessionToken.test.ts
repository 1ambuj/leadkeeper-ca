import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyFailedLoginAttempt,
  createSessionToken,
  hashSessionToken,
  isCurrentlyLocked,
  LOCKOUT_MINUTES,
  MAX_FAILED_LOGINS,
  resetLockoutState,
} from './sessionToken';

describe('session token hashing', () => {
  it('hashes the same raw token to the same hex digest', () => {
    const { raw, hash } = createSessionToken();
    assert.equal(hash.length, 64);
    assert.match(hash, /^[0-9a-f]+$/);
    assert.equal(hashSessionToken(raw), hash);
    assert.notEqual(hash, raw);
  });

  it('produces different hashes for different tokens', () => {
    const a = createSessionToken();
    const b = createSessionToken();
    assert.notEqual(a.raw, b.raw);
    assert.notEqual(a.hash, b.hash);
  });
});

describe('login lockout logic', () => {
  it('increments the counter without locking before the limit', () => {
    let state = { failedLoginCount: 0, lockedUntil: null as Date | null };
    for (let i = 1; i < MAX_FAILED_LOGINS; i++) {
      const next = applyFailedLoginAttempt(state);
      assert.equal(next.failedLoginCount, i);
      assert.equal(next.justLocked, false);
      assert.equal(next.lockedUntil, null);
      state = next;
    }
  });

  it('locks for 15 minutes on the 5th failed attempt', () => {
    const now = new Date('2026-01-15T10:00:00.000Z');
    const next = applyFailedLoginAttempt(
      { failedLoginCount: MAX_FAILED_LOGINS - 1, lockedUntil: null },
      now
    );
    assert.equal(next.failedLoginCount, MAX_FAILED_LOGINS);
    assert.equal(next.justLocked, true);
    assert.ok(next.lockedUntil);
    assert.equal(
      next.lockedUntil!.getTime(),
      now.getTime() + LOCKOUT_MINUTES * 60 * 1000
    );
    assert.equal(isCurrentlyLocked(next.lockedUntil, now), true);
    assert.equal(
      isCurrentlyLocked(next.lockedUntil, new Date(now.getTime() + LOCKOUT_MINUTES * 60 * 1000 + 1)),
      false
    );
  });

  it('resets the counter and clears the lock', () => {
    const cleared = resetLockoutState();
    assert.deepEqual(cleared, { failedLoginCount: 0, lockedUntil: null });
  });
});
