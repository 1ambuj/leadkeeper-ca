import { createHash, randomBytes } from 'node:crypto';

export const ACCESS_COOKIE_NAME = 'ssa_access_token';

export function hashSessionToken(rawToken: string): string {
  return createHash('sha256').update(rawToken, 'utf8').digest('hex');
}

/** 32 random bytes → URL-safe token; store only the hash. */
export function createSessionToken(): { raw: string; hash: string } {
  const raw = randomBytes(32).toString('base64url');
  return { raw, hash: hashSessionToken(raw) };
}

export function sessionAbsoluteMs(): number {
  const hours = Number(process.env.SESSION_ABSOLUTE_HOURS || 12);
  return (Number.isFinite(hours) && hours > 0 ? hours : 12) * 60 * 60 * 1000;
}

export function sessionIdleMs(): number {
  const hours = Number(process.env.SESSION_IDLE_HOURS || 2);
  return (Number.isFinite(hours) && hours > 0 ? hours : 2) * 60 * 60 * 1000;
}

/**
 * Production is split across hosts (Vercel frontend → Render API), so the
 * session cookie must be SameSite=None; Secure. Localhost keeps Lax.
 */
export function accessCookieOptions() {
  const isProd = process.env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: (isProd ? 'none' : 'lax') as 'none' | 'lax',
    path: '/',
    maxAge: sessionAbsoluteMs(),
  };
}

export function clearAccessCookieOptions() {
  const isProd = process.env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: (isProd ? 'none' : 'lax') as 'none' | 'lax',
    path: '/',
  };
}

/** Lockout math (pure) — used by login and unit tests. */
export const MAX_FAILED_LOGINS = 5;
export const LOCKOUT_MINUTES = 15;

export type LockoutState = {
  failedLoginCount: number;
  lockedUntil: Date | null;
};

export function isCurrentlyLocked(
  lockedUntil: Date | string | null | undefined,
  now = new Date()
): boolean {
  if (!lockedUntil) return false;
  const until = lockedUntil instanceof Date ? lockedUntil : new Date(lockedUntil);
  return until.getTime() > now.getTime();
}

/** After one failed password attempt. */
export function applyFailedLoginAttempt(
  current: LockoutState,
  now = new Date()
): LockoutState & { justLocked: boolean } {
  const nextCount = current.failedLoginCount + 1;
  if (nextCount >= MAX_FAILED_LOGINS) {
    return {
      failedLoginCount: nextCount,
      lockedUntil: new Date(now.getTime() + LOCKOUT_MINUTES * 60 * 1000),
      justLocked: true,
    };
  }
  return {
    failedLoginCount: nextCount,
    lockedUntil: current.lockedUntil,
    justLocked: false,
  };
}

export function resetLockoutState(): LockoutState {
  return { failedLoginCount: 0, lockedUntil: null };
}
