import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../lib/errors';
import {
  ACCESS_COOKIE_NAME,
  verifyAccessToken,
  type AccessTokenPayload,
} from '../lib/jwt';

declare global {
  namespace Express {
    interface Request {
      auth?: AccessTokenPayload;
    }
  }
}

/** Reads the httpOnly JWT cookie and attaches req.auth. */
export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const token = req.cookies?.[ACCESS_COOKIE_NAME];
  if (!token || typeof token !== 'string') {
    next(new AppError('Authentication required', 401));
    return;
  }
  try {
    req.auth = verifyAccessToken(token);
    next();
  } catch (err) {
    next(err);
  }
}

/** After requireAuth — only admins. */
export function requireAdmin(req: Request, _res: Response, next: NextFunction): void {
  if (!req.auth) {
    next(new AppError('Authentication required', 401));
    return;
  }
  if (req.auth.role !== 'admin') {
    next(new AppError('Admin access required', 403));
    return;
  }
  next();
}
