import type { NextFunction, Request, Response } from 'express';
import { AppError, FieldsValidationError } from '../lib/errors';

function isProduction(): boolean {
  return process.env.NODE_ENV === 'production';
}

/** Central error handler: { error: message }, no stack/SQL in production. */
export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  console.error('[server error]', err);

  if (err instanceof FieldsValidationError) {
    res.status(err.statusCode).json({ error: err.message, fields: err.fields });
    return;
  }

  if (err instanceof AppError) {
    res.status(err.statusCode).json({ error: err.message });
    return;
  }

  if (err && typeof err === 'object' && 'code' in err) {
    const pgErr = err as { code?: string; message?: string };
    if (pgErr.code === '23505') {
      res.status(409).json({ error: 'Conflict: duplicate value violates a unique constraint.' });
      return;
    }
    if (pgErr.code === '23503') {
      res.status(400).json({ error: 'Invalid reference: related record does not exist.' });
      return;
    }
  }

  const message = isProduction()
    ? 'Internal server error'
    : err instanceof Error
      ? err.message
      : 'Internal server error';

  res.status(500).json({ error: message });
}
