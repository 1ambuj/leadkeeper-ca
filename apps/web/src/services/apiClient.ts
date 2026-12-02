/**
 * Shared cookie + CSRF fetch for authenticated API calls.
 */

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

/**
 * API origin for browser fetch.
 * Local: VITE_API_URL or http://localhost:4000
 * Production on Vercel: leave VITE_API_URL unset so requests stay same-origin
 * (`/api/...`). vercel.json proxies `/api` to Render so the session cookie
 * is first-party (browsers block cross-site cookies to onrender.com).
 */
export function apiBase(): string {
  const configured = (import.meta.env.VITE_API_URL as string | undefined)?.replace(
    /\/$/,
    ''
  );
  if (configured) return configured;
  if (import.meta.env.DEV) return 'http://localhost:4000';
  return '';
}

async function parseError(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { error?: string };
    if (body?.error) return body.error;
  } catch {
    /* ignore */
  }
  return res.statusText || 'Request failed';
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${apiBase()}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'ssa-web',
      ...(init?.headers || {}),
    },
  });
  if (!res.ok) {
    throw new ApiError(await parseError(res), res.status);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}
