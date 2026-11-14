import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { NextFunction, Request, Response } from 'express';
import {
  CSRF_HEADER_NAME,
  CSRF_HEADER_VALUE,
  checkCsrf,
  createCsrfMiddleware,
} from './csrf';

const ALLOWED = 'http://localhost:3000';

function mockReq(partial: {
  method?: string;
  headers?: Record<string, string>;
}): Request {
  const headers = Object.fromEntries(
    Object.entries(partial.headers || {}).map(([k, v]) => [k.toLowerCase(), v])
  );
  return {
    method: partial.method || 'GET',
    get(name: string) {
      return headers[name.toLowerCase()];
    },
  } as Request;
}

describe('checkCsrf', () => {
  it('allows GET without the custom header', () => {
    assert.deepEqual(checkCsrf(mockReq({ method: 'GET' }), ALLOWED), { ok: true });
  });

  it('blocks POST without the custom header', () => {
    const result = checkCsrf(
      mockReq({
        method: 'POST',
        headers: { Origin: ALLOWED },
      }),
      ALLOWED
    );
    assert.equal(result.ok, false);
  });

  it('blocks POST with the header but a wrong Origin', () => {
    const result = checkCsrf(
      mockReq({
        method: 'POST',
        headers: {
          [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE,
          Origin: 'http://evil.example',
        },
      }),
      ALLOWED
    );
    assert.equal(result.ok, false);
  });

  it('allows POST with the header and matching Origin', () => {
    const result = checkCsrf(
      mockReq({
        method: 'POST',
        headers: {
          [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE,
          Origin: ALLOWED,
        },
      }),
      ALLOWED
    );
    assert.deepEqual(result, { ok: true });
  });

  it('allows POST when Origin is missing but Referer matches', () => {
    const result = checkCsrf(
      mockReq({
        method: 'POST',
        headers: {
          [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE,
          Referer: `${ALLOWED}/login`,
        },
      }),
      ALLOWED
    );
    assert.deepEqual(result, { ok: true });
  });
});

describe('createCsrfMiddleware', () => {
  it('returns 403 JSON when CSRF check fails', () => {
    const mw = createCsrfMiddleware(ALLOWED);
    let statusCode = 0;
    let body: unknown;
    const res = {
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(payload: unknown) {
        body = payload;
        return this;
      },
    } as unknown as Response;

    let nextCalled = false;
    const next: NextFunction = () => {
      nextCalled = true;
    };

    mw(mockReq({ method: 'POST', headers: {} }), res, next);

    assert.equal(statusCode, 403);
    assert.deepEqual(body, { error: 'Request blocked' });
    assert.equal(nextCalled, false);
  });

  it('calls next when CSRF check passes', () => {
    const mw = createCsrfMiddleware(ALLOWED);
    let nextCalled = false;
    const next: NextFunction = () => {
      nextCalled = true;
    };
    const res = {} as Response;

    mw(
      mockReq({
        method: 'POST',
        headers: {
          [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE,
          Origin: ALLOWED,
        },
      }),
      res,
      next
    );

    assert.equal(nextCalled, true);
  });
});
