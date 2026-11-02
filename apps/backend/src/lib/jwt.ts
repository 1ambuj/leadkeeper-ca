import jwt from 'jsonwebtoken';
import { AppError } from './errors';

export const ACCESS_COOKIE_NAME = 'ssa_access_token';

export type AccessTokenPayload = {
  sub: string;
  email: string;
  role: 'admin' | 'consultant';
  name: string;
};

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret === 'change-me') {
    if (process.env.NODE_ENV === 'production') {
      throw new AppError('JWT_SECRET is not configured', 500, false);
    }
  }
  return secret || 'dev-only-insecure-jwt-secret';
}

export function signAccessToken(payload: AccessTokenPayload): string {
  const expiresIn = process.env.JWT_EXPIRES_IN || '8h';
  return jwt.sign(payload, getJwtSecret(), { expiresIn } as jwt.SignOptions);
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  try {
    const decoded = jwt.verify(token, getJwtSecret());
    if (!decoded || typeof decoded === 'string') {
      throw new AppError('Invalid token', 401);
    }
    const { sub, email, role, name } = decoded as AccessTokenPayload;
    if (!sub || !email || !role) {
      throw new AppError('Invalid token payload', 401);
    }
    return { sub, email, role, name };
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError('Invalid or expired session', 401);
  }
}

export function accessCookieOptions() {
  const isProd = process.env.NODE_ENV === 'production';
  const maxAgeMs = 8 * 60 * 60 * 1000; // match default 8h JWT
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax' as const,
    path: '/',
    maxAge: maxAgeMs,
  };
}
