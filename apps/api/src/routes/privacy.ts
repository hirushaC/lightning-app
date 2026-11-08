import { desc, eq, inArray } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { LOCATION_CONSENT_VERSION } from '@lightning/shared';
import type { AppContext } from '../context';
import { auditLog, participants, users } from '../db/schema';
import { forbidden } from '../errors';
import { clearAuthCookies, requireOrganizer, requireUser } from '../http/auth';
import { parse } from '../http/validate';
import { requireEventAccess } from '../services/events';
import { deleteMyData, exportMyData, purgeEventPersonalData } from '../services/privacy';

/** Consent, "download my data", "delete my data", event-level personal data deletion, activity log. */
export async function privacyRoutes(app: FastifyInstance, ctx: AppContext) {
  app.get('/me/consent', async (req) => {
    const user = requireUser(req);
    const row = await ctx.db.query.users.findFirst({ where: eq(users.id, user.id) });
    const current = row?.locationConsentVersion === LOCATION_CONSENT_VERSION && !!row.locationConsentAt;
    return { consented: current, consentedAt: row?.locationConsentAt?.toISOString() ?? null, version: LOCATION_CONSENT_VERSION };
  });

  app.post('/me/consent', async (req, reply) => {
    const user = requireUser(req);
    const { version } = parse(z.object({ version: z.string().max(40) }), req.body);
    if (version !== LOCATION_CONSENT_VERSION) throw forbidden('Please read the current privacy notice and try again');
    await ctx.db.update(users).set({ locationConsentAt: new Date(), locationConsentVersion: version }).where(eq(users.id, user.id));
    return reply.status(204).send();
  });

  app.get('/me/data', async (req, reply) => {
    const user = requireUser(req);
    reply.header('Cache-Control', 'no-store');
    reply.header('Content-Disposition', 'attachment; filename="my-lightning-data.json"');
    return exportMyData(ctx.db, user);
  });

  app.delete('/me', async (req, reply) => {
    const user = requireUser(req);
    if (user.role !== 'participant') throw forbidden('Organiser accounts are removed by an admin');
    await deleteMyData(ctx.db, user);
    clearAuthCookies(reply);
    return reply.status(204).send();
  });

  app.post<{ Params: { eventId: string } }>('/events/:eventId/purge-personal-data', async (req) => {
    const event = await requireEventAccess(ctx.db, requireOrganizer(req), req.params.eventId);
    parse(z.object({ confirm: z.literal(true) }), req.body);
    return purgeEventPersonalData(ctx.db, event);
  });

  app.get<{ Params: { eventId: string }; Querystring: { limit?: string } }>('/events/:eventId/audit', async (req) => {
    const event = await requireEventAccess(ctx.db, requireOrganizer(req), req.params.eventId);
    const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 500);
    const rows = await ctx.db.select().from(auditLog).where(eq(auditLog.eventId, event.id)).orderBy(desc(auditLog.createdAt)).limit(limit);
    const ids = [...new Set(rows.map((r) => r.targetId).filter((v): v is string => !!v))];
    const names = ids.length
      ? await ctx.db.select({ id: participants.id, name: participants.fullName }).from(participants).where(inArray(participants.id, ids))
      : [];
    const nameOf = new Map(names.map((n) => [n.id, n.name]));
    return {
      entries: rows.map((r) => ({
        id: r.id,
        at: r.createdAt.toISOString(),
        actor: r.actorEmail,
        action: r.action,
        targetId: r.targetId,
        targetName: r.targetId ? (nameOf.get(r.targetId) ?? null) : null,
      })),
    };
  });
}
