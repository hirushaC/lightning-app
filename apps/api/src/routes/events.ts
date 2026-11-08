import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { eventCreateSchema, eventUpdateSchema, organizerAddSchema, type CheckInAttemptDto } from '@lightning/shared';
import type { AppContext } from '../context';
import { checkInAttempts, checkIns, eventOrganizers, events, participants, users } from '../db/schema';
import { badRequest, notFound } from '../errors';
import { requireOrganizer } from '../http/auth';
import { parse } from '../http/validate';
import { qrToken, QR_WINDOW_SECONDS } from '../services/qr';
import { listEventsFor, requireEventAccess, toEventDto } from '../services/events';
import { eventStats } from '../services/participants';
import { notifyLive } from '../services/realtime';
import { markExportDirty } from '../services/sheets/dirty';

type IdParams = { Params: { eventId: string } };

export async function eventRoutes(app: FastifyInstance, ctx: AppContext) {
  app.get('/events', async (req) => {
    const user = requireOrganizer(req);
    return { events: (await listEventsFor(ctx.db, user)).map(toEventDto) };
  });

  app.post('/events', async (req, reply) => {
    const user = requireOrganizer(req);
    const input = parse(eventCreateSchema, req.body);
    const event = await ctx.db.transaction(async (tx) => {
      const [row] = await tx
        .insert(events)
        .values({
          ...input,
          description: input.description ?? null,
          venueName: input.venueName ?? null,
          checkinOpensAt: new Date(input.checkinOpensAt),
          checkinClosesAt: new Date(input.checkinClosesAt),
          createdById: user.id,
        })
        .returning();
      await tx.insert(eventOrganizers).values({ eventId: row!.id, userId: user.id });
      return row!;
    });
    return reply.status(201).send({ event: toEventDto(event) });
  });

  app.get<IdParams>('/events/:eventId', async (req) => {
    const event = await requireEventAccess(ctx.db, requireOrganizer(req), req.params.eventId);
    return { event: toEventDto(event) };
  });

  app.patch<IdParams>('/events/:eventId', async (req) => {
    const current = await requireEventAccess(ctx.db, requireOrganizer(req), req.params.eventId);
    const input = parse(eventUpdateSchema, req.body);
    const opens = input.checkinOpensAt ? new Date(input.checkinOpensAt) : current.checkinOpensAt;
    const closes = input.checkinClosesAt ? new Date(input.checkinClosesAt) : current.checkinClosesAt;
    if (closes <= opens) throw badRequest('Check-in must close after it opens');
    const [row] = await ctx.db
      .update(events)
      .set({
        ...input,
        checkinOpensAt: opens,
        checkinClosesAt: closes,
        updatedAt: new Date(),
      })
      .where(eq(events.id, current.id))
      .returning();
    if (input.timezone) await markExportDirty(ctx.db, current.id);
    await notifyLive(ctx.db, { type: 'event_changed', eventId: current.id });
    return { event: toEventDto(row!) };
  });

  app.delete<IdParams>('/events/:eventId', async (req, reply) => {
    const event = await requireEventAccess(ctx.db, requireOrganizer(req), req.params.eventId);
    await ctx.db.delete(events).where(eq(events.id, event.id));
    return reply.status(204).send();
  });

  /** Cheap change marker: dashboards poll this and refetch only when `version` moves. */
  app.get<IdParams>('/events/:eventId/version', async (req, reply) => {
    const event = await requireEventAccess(ctx.db, requireOrganizer(req), req.params.eventId);
    const [row] = await ctx.db
      .select({ n: sql<number>`count(*)::int` })
      .from(checkIns)
      .where(and(eq(checkIns.eventId, event.id), isNull(checkIns.revokedAt)));
    reply.header('Cache-Control', 'no-store');
    return { version: event.changeVersion, checkedIn: row?.n ?? 0 };
  });

  /** Rotating code for the organiser's screen at the venue. */
  app.get<IdParams>('/events/:eventId/qr', async (req, reply) => {
    const event = await requireEventAccess(ctx.db, requireOrganizer(req), req.params.eventId);
    reply.header('Cache-Control', 'no-store');
    return { token: qrToken(ctx.config.jwtSecret, event.id), windowSeconds: QR_WINDOW_SECONDS };
  });

  app.get<IdParams>('/events/:eventId/stats', async (req) => {
    const event = await requireEventAccess(ctx.db, requireOrganizer(req), req.params.eventId);
    return { stats: await eventStats(ctx.db, event.id) };
  });

  /** Recent proximity attempts, including rejected ones, for diagnosing device behaviour. */
  app.get<IdParams & { Querystring: { limit?: string } }>('/events/:eventId/attempts', async (req) => {
    const event = await requireEventAccess(ctx.db, requireOrganizer(req), req.params.eventId);
    const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 500);
    const rows = await ctx.db
      .select({ a: checkInAttempts, name: participants.fullName })
      .from(checkInAttempts)
      .leftJoin(participants, eq(participants.id, checkInAttempts.participantId))
      .where(eq(checkInAttempts.eventId, event.id))
      .orderBy(desc(checkInAttempts.createdAt))
      .limit(limit);
    const attempts: CheckInAttemptDto[] = rows.map(({ a, name }) => ({
      id: a.id,
      participantId: a.participantId,
      participantName: name,
      outcome: a.outcome,
      trigger: a.trigger,
      platform: a.platform,
      distanceM: a.distanceM,
      accuracyM: a.accuracyM,
      createdAt: a.createdAt.toISOString(),
    }));
    return { attempts };
  });

  app.get<IdParams>('/events/:eventId/organizers', async (req) => {
    const event = await requireEventAccess(ctx.db, requireOrganizer(req), req.params.eventId);
    const rows = await ctx.db
      .select({ id: users.id, email: users.email, name: users.name, role: users.role })
      .from(eventOrganizers)
      .innerJoin(users, eq(users.id, eventOrganizers.userId))
      .where(eq(eventOrganizers.eventId, event.id));
    return { organizers: rows };
  });

  /** Grants another existing organizer account access to this event. */
  app.post<IdParams>('/events/:eventId/organizers', async (req, reply) => {
    const event = await requireEventAccess(ctx.db, requireOrganizer(req), req.params.eventId);
    const { email } = parse(organizerAddSchema, req.body);
    const user = await ctx.db.query.users.findFirst({ where: eq(users.email, email) });
    // Same answer whether or not the account exists, so this cannot be used to probe for organisers.
    if (user && (user.role === 'organizer' || user.role === 'admin')) {
      await ctx.db.insert(eventOrganizers).values({ eventId: event.id, userId: user.id }).onConflictDoNothing();
    }
    return reply.status(204).send();
  });

  app.delete<{ Params: { eventId: string; userId: string } }>('/events/:eventId/organizers/:userId', async (req, reply) => {
    const event = await requireEventAccess(ctx.db, requireOrganizer(req), req.params.eventId);
    const remaining = await ctx.db.query.eventOrganizers.findMany({ where: eq(eventOrganizers.eventId, event.id) });
    if (remaining.length <= 1) throw badRequest('An event must keep at least one organizer');
    await ctx.db
      .delete(eventOrganizers)
      .where(and(eq(eventOrganizers.eventId, event.id), eq(eventOrganizers.userId, req.params.userId)));
    return reply.status(204).send();
  });
}
