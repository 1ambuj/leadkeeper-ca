import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../lib/errors';
import { ACCESS_COOKIE_NAME } from '../lib/sessionToken';
import { findUserById } from '../modules/auth/auth.service';
import {
  findSessionByRawToken,
  sessionIsValid,
  touchSessionLastSeen,
} from '../modules/auth/sessions.service';

export type RequestUser = {
  id: string;
  role: 'admin' | 'consultant';
  active: boolean;
  name: string;
};

declare global {
  namespace Express {
    interface Request {
      /** Active database user loaded after session verify. */
      user?: RequestUser;
      /** Current session id (optional). */
      sessionId?: string;
    }
  }
}

/** Reads the httpOnly session cookie, validates the DB session, attaches req.user. */
export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const token = req.cookies?.[ACCESS_COOKIE_NAME];
  if (!token || typeof token !== 'string') {
    next(new AppError('Authentication required', 401));
    return;
  }

  try {
    const session = await findSessionByRawToken(token);
    if (!session || !sessionIsValid(session)) {
      next(new AppError('Authentication required', 401));
      return;
    }

    await touchSessionLastSeen(session.id, session.last_seen_at);

    const row = await findUserById(session.user_id);
    if (!row || !row.active) {
      next(new AppError('Authentication required', 401));
      return;
    }

    req.sessionId = session.id;
    req.user = {
      id: row.id,
      role: row.role,
      active: row.active,
      name: row.name,
    };
    next();
  } catch (err) {
    next(err);
  }
}

/** After requireAuth — only admins (role from DB user). */
export function requireAdmin(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) {
    next(new AppError('Authentication required', 401));
    return;
  }
  if (req.user.role !== 'admin') {
    next(new AppError('Admin access required', 403));
    return;
  }
  next();
}
