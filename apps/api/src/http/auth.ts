import { eq } from 'drizzle-orm';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { UserDto } from '@lightning/shared';
import type { AppConfig } from '../config';
import type { AppContext } from '../context';
import { users } from '../db/schema';
import { AppError, forbidden, unauthorized } from '../errors';
import { toUserDto } from '../auth/tokens';

export const ACCESS_COOKIE = 'lt_access';
export const REFRESH_COOKIE = 'lt_refresh';
export const REFRESH_COOKIE_PATH = '/api/v1/auth';

declare module 'fastify' {
  interface FastifyRequest {
    user: UserDto | null;
  }
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Resolves the caller from a bearer token (mobile) or an httpOnly cookie (web).
 * Cookie-authenticated writes must carry a custom header, which a cross-site form or
 * image request cannot add without a CORS preflight that this API never approves.
 */
export async function authenticate(ctx: AppContext, req: FastifyRequest): Promise<UserDto | null> {
  const header = req.headers.authorization;
  let token: string | undefined;
  let viaCookie = false;
  if (header?.startsWith('Bearer ')) token = header.slice(7);
  else if (req.cookies[ACCESS_COOKIE]) {
    token = req.cookies[ACCESS_COOKIE];
    viaCookie = true;
  }
  if (!token) return null;
  const claims = await ctx.tokens.verifyAccess(token);
  if (viaCookie && !SAFE_METHODS.has(req.method) && req.headers['x-lightning-csrf'] !== '1') {
    throw new AppError(403, 'csrf', 'Missing CSRF header');
  }
  const user = await ctx.db.query.users.findFirst({ where: eq(users.id, claims.sub) });
  if (!user) throw unauthorized();
  return toUserDto(user);
}

export function requireUser(req: FastifyRequest): UserDto {
  if (!req.user) throw unauthorized();
  return req.user;
}

export function requireOrganizer(req: FastifyRequest): UserDto {
  const user = requireUser(req);
  if (user.role !== 'organizer' && user.role !== 'admin') throw forbidden('Organizer access required');
  return user;
}

export function setAuthCookies(
  reply: FastifyReply,
  config: AppConfig,
  pair: { access: { token: string; expiresAt: Date }; refresh: { token: string; expiresAt: Date } },
) {
  const base = { httpOnly: true, secure: config.cookieSecure, sameSite: 'strict' as const };
  reply.setCookie(ACCESS_COOKIE, pair.access.token, { ...base, path: '/', expires: pair.access.expiresAt });
  reply.setCookie(REFRESH_COOKIE, pair.refresh.token, { ...base, path: REFRESH_COOKIE_PATH, expires: pair.refresh.expiresAt });
}

export function clearAuthCookies(reply: FastifyReply) {
  reply.clearCookie(ACCESS_COOKIE, { path: '/' });
  reply.clearCookie(REFRESH_COOKIE, { path: REFRESH_COOKIE_PATH });
}

export const isWebClient = (req: FastifyRequest) => req.headers['x-client'] === 'web';
