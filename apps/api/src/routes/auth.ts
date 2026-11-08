import { eq } from 'drizzle-orm';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { changePasswordSchema, loginSchema, otpRequestSchema, otpVerifySchema, refreshSchema, type AuthTokensDto } from '@lightning/shared';
import type { AppContext } from '../context';
import { participants, refreshTokens, users } from '../db/schema';
import { AppError, unauthorized } from '../errors';
import { hashPassword, verifyPassword } from '../auth/crypto';
import { toUserDto } from '../auth/tokens';
import {
  REFRESH_COOKIE,
  clearAuthCookies,
  isWebClient,
  requireUser,
  setAuthCookies,
} from '../http/auth';
import { parse } from '../http/validate';
import { ipLimit, tooManyRequests } from '../services/ratelimit';

const googleSignInSchema = z.object({ credential: z.string().min(20).max(4000) });

export async function authRoutes(app: FastifyInstance, ctx: AppContext) {
  const authLimit = (name: string, max: number) => ({ preHandler: ipLimit(ctx.limiter, name, max, 60) });
  const dummyHash = await hashPassword('timing-equaliser');

  async function respondWithSession(
    req: FastifyRequest,
    reply: FastifyReply,
    pair: Awaited<ReturnType<typeof ctx.tokens.issuePair>>,
  ) {
    if (isWebClient(req)) {
      setAuthCookies(reply, ctx.config, pair);
      return { user: pair.user };
    }
    const body: AuthTokensDto = {
      accessToken: pair.access.token,
      accessTokenExpiresAt: pair.access.expiresAt.toISOString(),
      refreshToken: pair.refresh.token,
      user: pair.user,
    };
    return body;
  }

  /** Organizer sign-in (web dashboard). */
  app.post('/auth/login', authLimit('login', 10), async (req, reply) => {
    const { email, password } = parse(loginSchema, req.body);
    await ctx.loginLockout.assertOpen(email);
    const user = await ctx.db.query.users.findFirst({ where: eq(users.email, email) });
    const ok = await verifyPassword(password, user?.passwordHash ?? dummyHash);
    if (!user || !ok || !user.passwordHash || (user.role !== 'organizer' && user.role !== 'admin')) {
      await ctx.loginLockout.recordFailure(email);
      throw unauthorized('Invalid email or password');
    }
    await ctx.loginLockout.clear(email);
    return respondWithSession(req, reply, await ctx.tokens.issuePair(user, req.headers['user-agent'] ?? null));
  });

  /** Participant sign-in step 1 (mobile): email a one-time code to a registered address. */
  app.post('/auth/otp/request', authLimit('otp-request', 5), async (req) => {
    const { email } = parse(otpRequestSchema, req.body);
    // Per address, whether or not it is registered, so this cannot be used to flood someone's inbox.
    const sent = await ctx.limiter.hit(`email:otp-request:${email}`, 5, 3600);
    if (!sent.allowed) throw tooManyRequests(sent.retryAfterSec);
    const { devCode } = await ctx.otp.request(email);
    return { ok: true, message: 'If this email is registered, a code has been sent.', ...(devCode ? { devCode } : {}) };
  });

  /** Participant sign-in step 2. */
  app.post('/auth/otp/verify', authLimit('otp-verify', 10), async (req, reply) => {
    const { email, code } = parse(otpVerifySchema, req.body);
    await ctx.otpLockout.assertOpen(email);
    let user;
    try {
      user = await ctx.otp.verify(email, code);
    } catch (err) {
      if (err instanceof AppError && err.statusCode === 401) await ctx.otpLockout.recordFailure(email);
      throw err;
    }
    await ctx.otpLockout.clear(email);
    return respondWithSession(req, reply, await ctx.tokens.issuePair(user, req.headers['user-agent'] ?? null));
  });

  /** Public sign-in settings the browser needs before it can show the Google button. */
  app.get('/auth/config', async () => ({
    googleClientId: ctx.config.googleClientId,
    // Email codes only work once real email delivery (or the demo domain) is configured.
    emailCodes: !!ctx.config.smtpUrl || !!ctx.config.demoEmailDomain || ctx.config.devOtpEcho,
  }));

  /**
   * Google sign-in for runners and organisers. Google proves the email address; we then sign in
   * the organiser account with that email, or the runner registered with it.
   */
  app.post('/auth/google', authLimit('google', 20), async (req, reply) => {
    if (!ctx.google) throw new AppError(503, 'google_not_configured', 'Google sign-in is not set up yet');
    const { credential } = parse(googleSignInSchema, req.body);
    const identity = await ctx.google(credential);

    let user = await ctx.db.query.users.findFirst({ where: eq(users.email, identity.email) });
    if (!user || (user.role !== 'organizer' && user.role !== 'admin')) {
      const registered = await ctx.db.query.participants.findFirst({ where: eq(participants.email, identity.email), columns: { id: true } });
      if (!registered && !user) {
        throw new AppError(403, 'not_registered', `${identity.email} is not registered for any event. Use the email you gave on the registration form.`);
      }
      user = await ctx.otp.userForVerifiedEmail(identity.email);
    }
    return respondWithSession(req, reply, await ctx.tokens.issuePair(user, req.headers['user-agent'] ?? null));
  });

  app.post('/auth/refresh', authLimit('refresh', 30), async (req, reply) => {
    const body = parse(refreshSchema, req.body);
    let presented = body.refreshToken;
    if (!presented && req.cookies[REFRESH_COOKIE]) {
      if (req.headers['x-lightning-csrf'] !== '1') throw new AppError(403, 'csrf', 'Missing CSRF header');
      presented = req.cookies[REFRESH_COOKIE];
    }
    if (!presented) throw unauthorized('No refresh token');
    try {
      return await respondWithSession(req, reply, await ctx.tokens.rotate(presented, req.headers['user-agent'] ?? null));
    } catch (err) {
      if (isWebClient(req)) clearAuthCookies(reply);
      throw err;
    }
  });

  app.post('/auth/logout', async (req, reply) => {
    const body = parse(refreshSchema, req.body);
    const presented = body.refreshToken ?? req.cookies[REFRESH_COOKIE];
    if (presented) await ctx.tokens.revoke(presented);
    clearAuthCookies(reply);
    return reply.status(204).send();
  });

  /** Organizer password change. Signs out every other session of the account. */
  app.post('/auth/password', authLimit('password', 10), async (req, reply) => {
    const user = requireUser(req);
    const { currentPassword, newPassword } = parse(changePasswordSchema, req.body);
    const row = await ctx.db.query.users.findFirst({ where: eq(users.id, user.id) });
    if (!row?.passwordHash || !(await verifyPassword(currentPassword, row.passwordHash))) {
      throw unauthorized('Current password is incorrect');
    }
    await ctx.db.update(users).set({ passwordHash: await hashPassword(newPassword) }).where(eq(users.id, user.id));
    await ctx.db.update(refreshTokens).set({ revokedAt: new Date() }).where(eq(refreshTokens.userId, user.id));
    // The caller's own session is replaced, so it stays signed in.
    return respondWithSession(req, reply, await ctx.tokens.issuePair(row, req.headers['user-agent'] ?? null));
  });

  app.get('/auth/me', async (req) => {
    const user = requireUser(req);
    const row = await ctx.db.query.users.findFirst({ where: eq(users.id, user.id) });
    return { user: row ? toUserDto(row) : user };
  });
}
