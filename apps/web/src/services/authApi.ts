export type AuthUser = {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'consultant';
  designation: string;
  active: boolean;
};

export class AuthApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'AuthApiError';
    this.status = status;
  }
}

function apiBase(): string {
  return (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ||
    'http://localhost:4000';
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

async function authFetch<T>(path: string, init?: RequestInit): Promise<T> {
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
    throw new AuthApiError(await parseError(res), res.status);
  }
  return (await res.json()) as T;
}

export async function login(email: string, password: string): Promise<AuthUser> {
  const data = await authFetch<{ user: AuthUser }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  return data.user;
}

export async function logout(): Promise<void> {
  await authFetch<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
}

export async function me(): Promise<AuthUser> {
  const data = await authFetch<{ user: AuthUser }>('/api/auth/me');
  return data.user;
}
