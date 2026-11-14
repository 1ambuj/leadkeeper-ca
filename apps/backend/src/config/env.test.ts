import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { resetEnvCache, validateEnv } from './env';

afterEach(() => {
  resetEnvCache();
});

const validBase = {
  NODE_ENV: 'development',
  DATABASE_URL: 'postgres://app:secret@127.0.0.1:5432/ssa',
  CORS_ORIGIN: 'http://localhost:3000',
  PORT: '4000',
};

describe('validateEnv', () => {
  it('fails when a required variable is missing', () => {
    assert.throws(
      () =>
        validateEnv({
          NODE_ENV: 'development',
          CORS_ORIGIN: 'http://localhost:3000',
          PORT: '4000',
        }),
      (err: unknown) => {
        assert.ok(err instanceof Error);
        assert.match(err.message, /DATABASE_URL/);
        return true;
      }
    );
  });

  it('fails when a value is still a change-me placeholder', () => {
    assert.throws(
      () =>
        validateEnv({
          ...validBase,
          CORS_ORIGIN: 'change-me',
        }),
      (err: unknown) => {
        assert.ok(err instanceof Error);
        assert.match(err.message, /CORS_ORIGIN/);
        assert.match(err.message, /change-me/i);
        return true;
      }
    );
  });

  it('accepts a complete development config', () => {
    const env = validateEnv(validBase);
    assert.equal(env.PORT, 4000);
    assert.equal(env.CORS_ORIGIN, 'http://localhost:3000');
    assert.equal(env.SESSION_ABSOLUTE_HOURS, 12);
    assert.equal(env.SESSION_IDLE_HOURS, 2);
  });

  it('allows test defaults when NODE_ENV=test', () => {
    const env = validateEnv({ NODE_ENV: 'test' });
    assert.equal(env.NODE_ENV, 'test');
    assert.ok(env.DATABASE_URL.startsWith('postgres'));
    assert.equal(env.CORS_ORIGIN, 'http://localhost:3000');
  });
});
