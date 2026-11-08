import * as SecureStore from 'expo-secure-store';
import { createApiClient, type AuthTokensDto, type UserDto } from '@lightning/shared';
import { API_BASE } from './config';

const KEY = 'lightning.session';
// Readable after the first unlock since boot, so background tasks work while the phone is locked.
const STORE_OPTS: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK };

interface Session {
  accessToken: string;
  accessTokenExpiresAt: string;
  refreshToken: string;
  user: UserDto;
}

let cached: Session | null | undefined;
let refreshing: Promise<boolean> | null = null;
const listeners = new Set<(user: UserDto | null) => void>();

export async function getSession(): Promise<Session | null> {
  if (cached !== undefined) return cached;
  const raw = await SecureStore.getItemAsync(KEY, STORE_OPTS).catch(() => null);
  cached = raw ? (JSON.parse(raw) as Session) : null;
  return cached;
}

export async function saveSession(tokens: AuthTokensDto) {
  cached = tokens;
  await SecureStore.setItemAsync(KEY, JSON.stringify(tokens), STORE_OPTS);
  listeners.forEach((fn) => fn(tokens.user));
}

export async function clearSession() {
  cached = null;
  await SecureStore.deleteItemAsync(KEY, STORE_OPTS).catch(() => undefined);
  listeners.forEach((fn) => fn(null));
}

export function onSessionChange(fn: (user: UserDto | null) => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/**
 * Refresh tokens rotate and the server revokes every session if one is reused, so all refreshes
 * in this JS runtime (UI and background tasks) share one in-flight request.
 */
function refresh(): Promise<boolean> {
  refreshing ??= (async () => {
    const s = await getSession();
    if (!s) return false;
    const res = await fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: s.refreshToken }),
    }).catch(() => null);
    if (!res) return false; // offline: keep the session and try again later
    if (!res.ok) {
      if (res.status === 401) await clearSession();
      return false;
    }
    await saveSession((await res.json()) as AuthTokensDto);
    return true;
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

async function accessToken(): Promise<string | null> {
  const s = await getSession();
  if (!s) return null;
  if (Date.parse(s.accessTokenExpiresAt) - Date.now() < 60_000) {
    await refresh();
    return (await getSession())?.accessToken ?? null;
  }
  return s.accessToken;
}

export const api = createApiClient({
  baseUrl: API_BASE,
  getAccessToken: accessToken,
  onUnauthorized: refresh,
});
