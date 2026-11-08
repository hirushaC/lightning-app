import type { ApiErrorBody } from './types';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export interface ApiClientOptions {
  /** e.g. "https://api.example.com/api/v1" or "/api/v1" for same-origin web use. */
  baseUrl: string;
  /** Returns a bearer token (mobile). Web relies on httpOnly cookies and omits this. */
  getAccessToken?: () => Promise<string | null> | string | null;
  /** Called once on 401. Return true if credentials were refreshed and the request should be retried. */
  onUnauthorized?: () => Promise<boolean>;
  credentials?: 'include' | 'same-origin' | 'omit';
  headers?: Record<string, string>;
  fetchImpl?: typeof fetch;
}

export type ApiClient = <T>(path: string, init?: { method?: string; body?: unknown; signal?: AbortSignal }) => Promise<T>;

export function createApiClient(opts: ApiClientOptions): ApiClient {
  const doFetch = opts.fetchImpl ?? fetch;

  async function request<T>(
    path: string,
    init: { method?: string; body?: unknown; signal?: AbortSignal } = {},
    retried = false,
  ): Promise<T> {
    const headers: Record<string, string> = { Accept: 'application/json', ...opts.headers };
    const method = init.method ?? 'GET';
    if (init.body !== undefined) headers['Content-Type'] = 'application/json';
    if (method !== 'GET' && method !== 'HEAD') headers['X-Lightning-CSRF'] = '1';
    const token = opts.getAccessToken ? await opts.getAccessToken() : null;
    if (token) headers.Authorization = `Bearer ${token}`;

    const res = await doFetch(`${opts.baseUrl}${path}`, {
      method,
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      credentials: opts.credentials,
      signal: init.signal,
    });

    if (res.status === 401 && !retried && opts.onUnauthorized && (await opts.onUnauthorized())) {
      return request<T>(path, init, true);
    }
    if (res.status === 204) return undefined as T;
    const text = await res.text();
    const data = text ? (JSON.parse(text) as unknown) : undefined;
    if (!res.ok) {
      const err = (data as ApiErrorBody | undefined)?.error;
      throw new ApiError(res.status, err?.code ?? 'http_error', err?.message ?? res.statusText, err?.details);
    }
    return data as T;
  }

  return (path, init) => request(path, init);
}
