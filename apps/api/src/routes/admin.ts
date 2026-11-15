import { and, eq, inArray, ne } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { organizerImportSchema, type ImportResultDto } from '@lightning/shared';
import type { AppContext } from '../context';
import { refreshTokens, users } from '../db/schema';
import { badRequest, forbidden, notFound } from '../errors';
import { requireUser } from '../http/auth';
import { parse } from '../http/validate';

const email = z.email().transform((v) => v.trim().toLowerCase());
const createSchema = z.object({
  email,
  name: z.string().trim().max(200).nullish(),
  role: z.enum(['organizer', 'admin']).default('organizer'),
});
const updateSchema = z.object({ role: z.enum(['organizer', 'admin']) });

/**
 * Organiser account management. Only admins can add, change or remove organisers. Organisers sign
 * in with Google (or a password set up earlier), so adding one is just recording their email.
 */
export async function adminRoutes(app: FastifyInstance, ctx: AppContext) {
  function requireAdmin(req: Parameters<typeof requireUser>[0]) {
    const user = requireUser(req);
    if (user.role !== 'admin') throw forbidden('Only admins can manage organisers');
    return user;
  }

  app.get('/admin/organizers', async (req) => {
    requireAdmin(req);
    const rows = await ctx.db
      .select({ id: users.id, email: users.email, name: users.name, role: users.role, hasPassword: users.passwordHash, createdAt: users.createdAt })
      .from(users)
      .where(inArray(users.role, ['organizer', 'admin']))
      .orderBy(users.email);
    return {
      organizers: rows.map((r) => ({ id: r.id, email: r.email, name: r.name, role: r.role, hasPassword: !!r.hasPassword, createdAt: r.createdAt.toISOString() })),
    };
  });

  app.post('/admin/organizers', async (req, reply) => {
    requireAdmin(req);
    const body = parse(createSchema, req.body);
    const existing = await ctx.db.query.users.findFirst({ where: eq(users.email, body.email) });
    if (existing) {
      // Promote a runner (or re-affirm an organiser); never downgrade an admin through this route.
      const role = existing.role === 'admin' ? 'admin' : body.role;
      await ctx.db.update(users).set({ role, name: existing.name ?? body.name ?? null }).where(eq(users.id, existing.id));
    } else {
      await ctx.db.insert(users).values({ email: body.email, name: body.name ?? null, role: body.role });
    }
    return reply.status(204).send();
  });

  /** Bulk add organisers from a CSV. Same rules as adding one: runners are promoted, admins never downgraded. */
  app.post('/admin/organizers/import', async (req): Promise<ImportResultDto> => {
    requireAdmin(req);
    const { rows } = parse(organizerImportSchema, req.body);
    const seen = new Set<string>();
    const unique = rows.filter((r) => (seen.has(r.email) ? false : (seen.add(r.email), true)));
    let added = 0;
    await ctx.db.transaction(async (tx) => {
      const found = await tx.query.users.findMany({ where: inArray(users.email, unique.map((r) => r.email)) });
      const byEmail = new Map(found.map((u) => [u.email, u]));
      for (const r of unique) {
        const existing = byEmail.get(r.email);
        if (!existing) {
          await tx.insert(users).values({ email: r.email, name: r.name ?? null, role: r.role });
          added++;
        } else {
          const role = existing.role === 'admin' ? 'admin' : r.role;
          await tx.update(users).set({ role, name: existing.name ?? r.name ?? null }).where(eq(users.id, existing.id));
        }
      }
    });
    return { added, existing: unique.length - added, duplicates: rows.length - unique.length };
  });

  app.patch<{ Params: { userId: string } }>('/admin/organizers/:userId', async (req, reply) => {
    const me = requireAdmin(req);
    const { role } = parse(updateSchema, req.body);
    const target = await ctx.db.query.users.findFirst({ where: eq(users.id, req.params.userId) });
    if (!target || (target.role !== 'organizer' && target.role !== 'admin')) throw notFound('Organizer');
    if (target.id === me.id && role !== 'admin') throw badRequest('You cannot remove your own admin access');
    await ctx.db.update(users).set({ role }).where(eq(users.id, target.id));
    await ctx.db.update(refreshTokens).set({ revokedAt: new Date() }).where(eq(refreshTokens.userId, target.id));
    return reply.status(204).send();
  });

  app.delete<{ Params: { userId: string } }>('/admin/organizers/:userId', async (req, reply) => {
    const me = requireAdmin(req);
    if (req.params.userId === me.id) throw badRequest('You cannot remove yourself');
    const target = await ctx.db.query.users.findFirst({ where: and(eq(users.id, req.params.userId), ne(users.role, 'participant')) });
    if (!target) throw notFound('Organizer');
    // Back to a plain runner account: they lose dashboard access and every session ends.
    await ctx.db.update(users).set({ role: 'participant', passwordHash: null }).where(eq(users.id, target.id));
    await ctx.db.update(refreshTokens).set({ revokedAt: new Date() }).where(eq(refreshTokens.userId, target.id));
    return reply.status(204).send();
  });
}
