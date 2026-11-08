import { inArray } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { AppContext } from '../context';
import { users } from '../db/schema';
import { AppError } from '../errors';
import { hashPassword } from '../auth/crypto';
import { isWebClient, setAuthCookies } from '../http/auth';
import { parse } from '../http/validate';
import { ipLimit, tooManyRequests } from '../services/ratelimit';

const email = z.email().transform((v) => v.trim().toLowerCase());
const requestSchema = z.object({ email });
const completeSchema = z.object({
  email,
  code: z.string().regex(/^\d{6}$/),
  password: z.string().min(12, 'Use at least 12 characters').max(200),
  name: z.string().trim().max(200).optional(),
});

/**
 * First-run setup. While no admin exists, the address in BOOTSTRAP_ADMIN_EMAIL can
 * prove ownership with an emailed code and choose a password, creating the first admin. Once an
 * admin exists these endpoints refuse, so the flow cannot be used to take over an account.
 */
export async function bootstrapRoutes(app: FastifyInstance, ctx: AppContext) {
  const limit = (name: string) => ({ preHandler: ipLimit(ctx.limiter, `bootstrap-${name}`, 5, 60) });

  async function available() {
    if (!ctx.config.bootstrapAdminEmail) return false;
    // Open until an admin exists, so demo or invited organizers do not lock the owner out.
    const admin = await ctx.db.query.users.findFirst({ where: inArray(users.role, ['admin']), columns: { id: true } });
    return !admin;
  }

  app.get('/auth/bootstrap', async () => ({ available: await available() }));

  app.post('/auth/bootstrap/request', limit('request'), async (req) => {
    const body = parse(requestSchema, req.body);
    if ((await available()) && body.email === ctx.config.bootstrapAdminEmail) {
      const { devCode } = await ctx.otp.request(body.email, { allowUnknown: true });
      return { ok: true, ...(devCode ? { devCode } : {}) };
    }
    return { ok: true };
  });

  app.post('/auth/bootstrap/complete', limit('complete'), async (req, reply) => {
    const body = parse(completeSchema, req.body);
    if (!(await available()) || body.email !== ctx.config.bootstrapAdminEmail) {
      throw new AppError(403, 'bootstrap_closed', 'Setup is not available');
    }
    const lock = await ctx.limiter.peek(`acct:bootstrap:${body.email}`, 10, 900);
    if (!lock.allowed) throw tooManyRequests(lock.retryAfterSec);
    try {
      await ctx.otp.consume(body.email, body.code);
    } catch (err) {
      await ctx.limiter.hit(`acct:bootstrap:${body.email}`, 10, 900);
      throw err;
    }
    const [user] = await ctx.db
      .insert(users)
      .values({ email: body.email, name: body.name ?? null, role: 'admin', passwordHash: await hashPassword(body.password) })
      .onConflictDoUpdate({ target: users.email, set: { role: 'admin', passwordHash: await hashPassword(body.password) } })
      .returning();
    const pair = await ctx.tokens.issuePair(user!, req.headers['user-agent'] ?? null);
    if (isWebClient(req)) {
      setAuthCookies(reply, ctx.config, pair);
      return { user: pair.user };
    }
    return { user: pair.user, accessToken: pair.access.token, refreshToken: pair.refresh.token };
  });
}
