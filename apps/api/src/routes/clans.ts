import { and, eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { clanCreateSchema, clanUpdateSchema } from '@lightning/shared';
import type { AppContext } from '../context';
import { clans } from '../db/schema';
import { conflict, notFound } from '../errors';
import { requireOrganizer } from '../http/auth';
import { parse } from '../http/validate';
import { listClansWithCounts } from '../services/clans';
import { requireEventAccess } from '../services/events';
import { notifyLive } from '../services/realtime';
import { markExportDirty } from '../services/sheets/dirty';

type EventParams = { Params: { eventId: string } };
type ClanParams = { Params: { eventId: string; clanId: string } };

const uniqueViolation = (err: { code?: string }) => {
  if (err.code === '23505') throw conflict('A clan with this name already exists');
  throw err;
};

export async function clanRoutes(app: FastifyInstance, ctx: AppContext) {
  const access = (req: Parameters<typeof requireOrganizer>[0], eventId: string) =>
    requireEventAccess(ctx.db, requireOrganizer(req), eventId);

  app.get<EventParams>('/events/:eventId/clans', async (req) => {
    const event = await access(req, req.params.eventId);
    return { clans: await listClansWithCounts(ctx.db, event.id) };
  });

  app.post<EventParams>('/events/:eventId/clans', async (req, reply) => {
    const event = await access(req, req.params.eventId);
    const input = parse(clanCreateSchema, req.body);
    const [row] = await ctx.db
      .insert(clans)
      .values({ eventId: event.id, name: input.name, color: input.color, capacity: input.capacity ?? null, sortOrder: input.sortOrder })
      .returning()
      .catch(uniqueViolation);
    await notifyLive(ctx.db, { type: 'clans_changed', eventId: event.id });
    return reply.status(201).send({ clan: { ...row!, memberCount: 0 } });
  });

  app.patch<ClanParams>('/events/:eventId/clans/:clanId', async (req) => {
    const event = await access(req, req.params.eventId);
    const input = parse(clanUpdateSchema, req.body);
    const updated = await ctx.db
      .update(clans)
      .set(input)
      .where(and(eq(clans.eventId, event.id), eq(clans.id, req.params.clanId)))
      .returning({ id: clans.id })
      .catch(uniqueViolation);
    if (updated.length === 0) throw notFound('Clan');
    await markExportDirty(ctx.db, event.id);
    await notifyLive(ctx.db, { type: 'clans_changed', eventId: event.id });
    const clan = (await listClansWithCounts(ctx.db, event.id)).find((c) => c.id === req.params.clanId);
    return { clan };
  });

  /** Deleting a clan removes its assignments; affected participants become unassigned. */
  app.delete<ClanParams>('/events/:eventId/clans/:clanId', async (req, reply) => {
    const event = await access(req, req.params.eventId);
    const deleted = await ctx.db
      .delete(clans)
      .where(and(eq(clans.eventId, event.id), eq(clans.id, req.params.clanId)))
      .returning({ id: clans.id });
    if (deleted.length === 0) throw notFound('Clan');
    await markExportDirty(ctx.db, event.id);
    await notifyLive(ctx.db, { type: 'clans_changed', eventId: event.id });
    return reply.status(204).send();
  });
}
