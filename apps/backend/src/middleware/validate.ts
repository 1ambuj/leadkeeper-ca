import type { NextFunction, Request, Response } from 'express';
import type { ZodSchema } from 'zod';
import { ValidationError } from '../lib/errors';

type RequestPart = 'body' | 'query' | 'params';

/**
 * Validates req[part] with a Zod schema. On success, replaces that part with
 * the parsed value so handlers get typed, coerced data.
 */
export function validate<T>(schema: ZodSchema<T>, part: RequestPart = 'body') {
  return (req: Request, _res: Response, next: NextFunction) => {
    const result = schema.safeParse(req[part]);
    if (!result.success) {
      const message = result.error.issues
        .map((issue) => `${issue.path.join('.') || part}: ${issue.message}`)
        .join('; ');
      return next(new ValidationError(message));
    }
    (req as Request & Record<string, unknown>)[part] = result.data;
    return next();
  };
}
