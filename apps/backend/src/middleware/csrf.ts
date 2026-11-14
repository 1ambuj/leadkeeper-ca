import type { NextFunction, Request, Response } from 'express';

export const CSRF_HEADER_NAME = 'x-requested-with';
export const CSRF_HEADER_VALUE = 'ssa-web';

export function extractRequestOrigin(req: Request): string | null {
  const origin = req.get('origin');
  if (origin && origin.trim()) {
    return origin.trim();
  }

  const referer = req.get('referer');
  if (!referer || !referer.trim()) {
    return null;
  }

  try {
    return new URL(referer.trim()).origin;
  } catch {
    return null;
  }
}

export function isCsrfSafeMethod(method: string): boolean {
  const m = method.toUpperCase();
  return m === 'GET' || m === 'HEAD' || m === 'OPTIONS';
}

/**
 * Cookie-login CSRF defense: custom header + Origin/Referer must match CORS_ORIGIN.
 * Safe methods (GET/HEAD/OPTIONS) always pass.
 */
export function checkCsrf(
  req: Pick<Request, 'method' | 'get'>,
  allowedOrigin: string
): { ok: true } | { ok: false; reason: string } {
  if (isCsrfSafeMethod(req.method)) {
    return { ok: true };
  }

  const header = req.get(CSRF_HEADER_NAME);
  if (header !== CSRF_HEADER_VALUE) {
    return { ok: false, reason: 'missing or invalid X-Requested-With' };
  }

  const requestOrigin = extractRequestOrigin(req as Request);
  if (!requestOrigin || requestOrigin !== allowedOrigin) {
    return { ok: false, reason: 'origin mismatch' };
  }

  return { ok: true };
}

export function createCsrfMiddleware(allowedOrigin: string) {
  return function csrfProtection(req: Request, res: Response, next: NextFunction): void {
    const result = checkCsrf(req, allowedOrigin);
    if (!result.ok) {
      res.status(403).json({ error: 'Request blocked' });
      return;
    }
    next();
  };
}
