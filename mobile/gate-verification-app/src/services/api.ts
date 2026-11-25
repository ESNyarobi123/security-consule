import { getApiBase } from '@/constants/config';
import {
  getAccessToken,
  getRefreshToken,
  invalidateSession,
  updateTokens,
} from '@/services/auth-store';

export type ApiEnvelope<T> = {
  success: boolean;
  data: T;
  meta?: { requestId?: string; timestamp?: string };
};

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public body?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

type RequestOptions = {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  token?: string | null;
  auth?: boolean;
};

type RefreshOutcome = 'rotated' | 'invalid' | 'transient';

let refreshInflight: Promise<RefreshOutcome> | null = null;

/**
 * One shared refresh, same idea as the web portals: a 401 retries once.
 * Review 2026-11-25 (HIGH): only a definitive server rejection (401/403 from
 * /auth/refresh, or no stored token) ends the session. A network error, 5xx
 * or 429 is 'transient' — the officer stays logged in and the next attempt
 * retries the refresh; an offline gap must never log anyone out.
 */
async function refreshAccessToken(): Promise<RefreshOutcome> {
  if (refreshInflight) return refreshInflight;
  refreshInflight = (async () => {
    try {
      const refreshToken = await getRefreshToken();
      if (!refreshToken) return 'invalid';
      const res = await fetch(`${getApiBase()}/auth/refresh`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ refreshToken }),
      });
      const json = (await res.json().catch(() => null)) as {
        data?: { accessToken?: string; refreshToken?: string };
        accessToken?: string;
        refreshToken?: string;
      } | null;
      const data = json?.data ?? json;
      if (res.status === 401 || res.status === 403) return 'invalid';
      if (!res.ok || !data?.accessToken) return 'transient';
      await updateTokens(data.accessToken, data.refreshToken ?? refreshToken);
      return 'rotated';
    } catch {
      return 'transient';
    } finally {
      refreshInflight = null;
    }
  })();
  return refreshInflight;
}

/**
 * Review 2026-11-25 (HIGH): best-effort server-side revocation of the refresh
 * token on sign-out. Fire-and-forget — a network failure must not block or
 * fail the local sign-out; the token expires server-side anyway.
 */
export async function logoutRemote(): Promise<void> {
  try {
    const refreshToken = await getRefreshToken();
    if (!refreshToken) return;
    await fetch(`${getApiBase()}/auth/logout`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ refreshToken }),
    });
  } catch {
    // Ignore — local sign-out proceeds regardless.
  }
}

function errorMessage(json: unknown, status: number): string {
  if (json && typeof json === 'object') {
    const body = json as {
      message?: unknown;
      error?: { message?: unknown; code?: unknown };
    };
    if (typeof body.message === 'string' && body.message.trim()) {
      return body.message;
    }
    if (Array.isArray(body.message) && body.message.length) {
      return body.message.map(String).join(', ');
    }
    const nested = body.error?.message;
    if (typeof nested === 'string' && nested.trim()) return nested;
    const code = body.error?.code;
    if (typeof code === 'string' && code.trim()) return code;
  }
  return `HTTP ${status}`;
}

async function send(
  path: string,
  options: RequestOptions,
  token: string | null,
): Promise<{ res: Response; json: unknown }> {
  const { method = 'GET', body } = options;
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const url = `${getApiBase()}${path.startsWith('/') ? path : `/${path}`}`;
  const res = await fetch(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json: unknown = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = text;
    }
  }
  return { res, json };
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const { auth = true } = options;
  let token = options.token;
  if (auth && token === undefined) {
    token = await getAccessToken();
  }

  let { res, json } = await send(path, options, auth ? (token ?? null) : null);

  if (res.status === 401 && auth && options.token === undefined) {
    const outcome = await refreshAccessToken();
    if (outcome === 'rotated') {
      const next = await getAccessToken();
      ({ res, json } = await send(path, options, next));
    } else if (outcome === 'invalid') {
      await invalidateSession();
    }
    // 'transient': keep the session — the original 401 propagates as ApiError
    // and the next request retries the refresh.
  }

  if (!res.ok) {
    throw new ApiError(errorMessage(json, res.status), res.status, json);
  }

  if (
    json &&
    typeof json === 'object' &&
    'success' in json &&
    'data' in json
  ) {
    return (json as ApiEnvelope<T>).data;
  }
  return json as T;
}
