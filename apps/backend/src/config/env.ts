import { z } from 'zod';

export type AppEnv = {
  NODE_ENV: 'development' | 'production' | 'test';
  DATABASE_URL: string;
  CORS_ORIGIN: string;
  PORT: number;
  SESSION_ABSOLUTE_HOURS: number;
  SESSION_IDLE_HOURS: number;
};

let cached: AppEnv | null = null;

const PLACEHOLDER_RE = /change-me/i;

function isPlaceholder(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length === 0 || PLACEHOLDER_RE.test(trimmed);
}

function rejectPlaceholder(varName: string) {
  return (value: string, ctx: z.RefinementCtx) => {
    if (isPlaceholder(value)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `${varName} is missing or still set to a placeholder (e.g. change-me). Set a real value before starting the server.`,
      });
    }
  };
}

const corsOriginSchema = z
  .string()
  .min(1)
  .superRefine(rejectPlaceholder('CORS_ORIGIN'))
  .refine((value) => value !== '*', {
    message: 'CORS_ORIGIN must be an exact origin (no wildcard).',
  })
  .refine(
    (value) => {
      try {
        const url = new URL(value);
        return url.origin === value;
      } catch {
        return false;
      }
    },
    {
      message:
        'CORS_ORIGIN must be a full origin URL with no path (e.g. http://localhost:3000).',
    }
  );

const databaseUrlSchema = z
  .string()
  .min(1)
  .superRefine(rejectPlaceholder('DATABASE_URL'))
  .refine(
    (value) => value.startsWith('postgres://') || value.startsWith('postgresql://'),
    { message: 'DATABASE_URL must be a postgres:// or postgresql:// connection string.' }
  );

function buildSchema(nodeEnv: 'development' | 'production' | 'test') {
  const isTest = nodeEnv === 'test';

  return z.object({
    NODE_ENV: z.enum(['development', 'production', 'test']).default(nodeEnv),
    DATABASE_URL: isTest
      ? databaseUrlSchema.default('postgres://test:test@127.0.0.1:5432/testdb')
      : databaseUrlSchema,
    CORS_ORIGIN: isTest
      ? corsOriginSchema.default('http://localhost:3000')
      : corsOriginSchema,
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    SESSION_ABSOLUTE_HOURS: z.coerce.number().positive().default(12),
    SESSION_IDLE_HOURS: z.coerce.number().positive().default(2),
  });
}

/**
 * Validate process env (or a test double). Throws with variable names on failure.
 * In NODE_ENV=test, supplies safe defaults for DATABASE_URL / CORS_ORIGIN.
 */
export function validateEnv(
  raw: Record<string, string | undefined> = process.env
): AppEnv {
  const nodeEnvRaw = raw.NODE_ENV || 'development';
  const nodeEnv =
    nodeEnvRaw === 'production' || nodeEnvRaw === 'test' || nodeEnvRaw === 'development'
      ? nodeEnvRaw
      : null;

  if (!nodeEnv) {
    throw new Error(
      'Invalid environment configuration:\nNODE_ENV must be development, production, or test.'
    );
  }

  const parsed = buildSchema(nodeEnv).safeParse({
    NODE_ENV: nodeEnv,
    DATABASE_URL: raw.DATABASE_URL,
    CORS_ORIGIN: raw.CORS_ORIGIN,
    PORT: raw.PORT,
    SESSION_ABSOLUTE_HOURS: raw.SESSION_ABSOLUTE_HOURS,
    SESSION_IDLE_HOURS: raw.SESSION_IDLE_HOURS,
  });

  if (!parsed.success) {
    const lines = parsed.error.issues.map((issue) => {
      const key = issue.path[0] ? String(issue.path[0]) : 'ENV';
      return issue.message.includes(key) ? issue.message : `${key}: ${issue.message}`;
    });
    throw new Error(`Invalid environment configuration:\n${lines.join('\n')}`);
  }

  return parsed.data;
}

/** Load and cache env for the running process. Call once at startup. */
export function loadEnv(
  raw: Record<string, string | undefined> = process.env
): AppEnv {
  cached = validateEnv(raw);
  return cached;
}

export function getEnv(): AppEnv {
  if (!cached) {
    throw new Error('Environment not loaded. Call loadEnv() before starting the server.');
  }
  return cached;
}

/** Test helper — clear cached env between cases. */
export function resetEnvCache(): void {
  cached = null;
}
