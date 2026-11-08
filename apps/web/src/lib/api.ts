'use client';

import { ApiError, createApiClient } from '@lightning/shared';

let refreshing: Promise<boolean> | null = null;

/** Rotates the httpOnly refresh cookie. Concurrent 401s share one refresh request. */
function refreshSession(): Promise<boolean> {
  refreshing ??= fetch('/api/v1/auth/refresh', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'X-Client': 'web', 'X-Lightning-CSRF': '1', 'Content-Type': 'application/json' },
    body: '{}',
  })
    .then((r) => r.ok)
    .catch(() => false)
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

export const api = createApiClient({
  baseUrl: '/api/v1',
  credentials: 'same-origin',
  headers: { 'X-Client': 'web' },
  onUnauthorized: refreshSession,
});

export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.code === 'validation_error' && Array.isArray(err.details)) {
      return (err.details as { path: string; message: string }[]).map((d) => `${d.path}: ${d.message}`).join('; ');
    }
    return err.message;
  }
  return err instanceof Error ? err.message : 'Something went wrong';
}

export { ApiError };
