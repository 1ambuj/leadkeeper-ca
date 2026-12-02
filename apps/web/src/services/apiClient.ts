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
 * Local `npm run dev` calls the API on port 4000.
 * A production build uses same-origin `/api/...`. Vercel rewrites that prefix
 * to the backend service. Service bindings are runtime-only inside functions,
 * so the browser bundle cannot read a bound URL.
 */
export function apiBase(): string {
  if (import.meta.env.DEV) {
    const configured = (import.meta.env.VITE_API_URL as string | undefined)?.replace(
      /\/$/,
      ''
    );
    return configured || 'http://localhost:4000';
  }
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
