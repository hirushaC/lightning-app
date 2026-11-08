import { and, eq, inArray, isNull } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { qrCheckInSchema, type MyEventDto } from '@lightning/shared';
import { parse } from '../http/validate';
import type { AppContext } from '../context';
import { checkIns, clanAssignments, clans, events, participants } from '../db/schema';
import { notFound } from '../errors';
import { requireUser } from '../http/auth';
import { ipLimit, userLimit } from '../services/ratelimit';
import { isCheckInWindowOpen, proximityCheckIn, qrCheckIn, toCheckInDto } from '../services/checkin';

type EventParams = { Params: { eventId: string } };

/**
 * Participant-facing endpoints. A participant only ever sees registrations that match the
 * email address they verified, so there is no way to read or act on someone else's data.
 */
export async function meRoutes(app: FastifyInstance, ctx: AppContext) {
  async function myEvents(email: string, eventId?: string): Promise<MyEventDto[]> {
    const conds = [eq(participants.email, email)];
    if (eventId) conds.push(eq(participants.eventId, eventId));
    const rows = await ctx.db
      .select({ p: participants, e: events, c: checkIns, clan: { id: clans.id, name: clans.name, color: clans.color } })
      .from(participants)
      .innerJoin(events, eq(events.id, participants.eventId))
      .leftJoin(checkIns, and(eq(checkIns.participantId, participants.id), isNull(checkIns.revokedAt)))
      .leftJoin(
        clanAssignments,
        and(eq(clanAssignments.participantId, participants.id), eq(clanAssignments.eventId, participants.eventId)),
      )
      .leftJoin(clans, eq(clans.id, clanAssignments.clanId))
      .where(and(...conds, inArray(events.status, ['active', 'closed'])));
    const now = new Date();
    return rows.map(({ p, e, c, clan }) => ({
      event: {
        id: e.id,
        name: e.name,
        description: e.description,
        venueName: e.venueName,
        latitude: e.latitude,
        longitude: e.longitude,
        checkinRadiusM: e.checkinRadiusM,
        maxAccuracyM: e.maxAccuracyM,
        wakeRadiusM: e.wakeRadiusM,
        checkinOpensAt: e.checkinOpensAt.toISOString(),
        checkinClosesAt: e.checkinClosesAt.toISOString(),
        status: e.status,
        timezone: e.timezone,
      },
      participant: { id: p.id, fullName: p.fullName, email: p.email },
      checkIn: c ? toCheckInDto(c) : null,
      clan: clan?.id ? { id: clan.id, name: clan.name!, color: clan.color! } : null,
      checkInOpen: !c && isCheckInWindowOpen(e, now),
      serverTime: now.toISOString(),
    }));
  }

  app.get('/me/events', async (req) => {
    const user = requireUser(req);
    const list = await myEvents(user.email);
    list.sort((a, b) => a.event.checkinOpensAt.localeCompare(b.event.checkinOpensAt));
    return { events: list };
  });

  /** Change marker for the runner's own page; same shape as the organiser one. */
  app.get<EventParams>('/me/events/:eventId/version', async (req, reply) => {
    const user = requireUser(req);
    const [row] = await ctx.db
      .select({ version: events.changeVersion })
      .from(participants)
      .innerJoin(events, eq(events.id, participants.eventId))
      .where(and(eq(participants.email, user.email), eq(participants.eventId, req.params.eventId)));
    if (!row) throw notFound('Registration');
    reply.header('Cache-Control', 'no-store');
    return { version: row.version };
  });

  app.get<EventParams>('/me/events/:eventId', async (req) => {
    const user = requireUser(req);
    const [item] = await myEvents(user.email, req.params.eventId);
    if (!item) throw notFound('Registration');
    return item;
  });

  app.post<EventParams>(
    '/me/events/:eventId/check-in/qr',
    { preHandler: [ipLimit(ctx.limiter, 'check-in-qr', 30, 60), userLimit(ctx.limiter, 'check-in-qr', 10, 60)] },
    async (req) => {
      const user = requireUser(req);
      const { token } = parse(qrCheckInSchema, req.body);
      return qrCheckIn(ctx.db, { eventId: req.params.eventId, user, token, secret: ctx.config.jwtSecret });
    },
  );

  app.post<EventParams>(
    '/me/events/:eventId/check-in',
    { preHandler: [ipLimit(ctx.limiter, 'check-in', 60, 60), userLimit(ctx.limiter, 'check-in', 30, 60)] },
    async (req) => {
      const user = requireUser(req);
      return proximityCheckIn(ctx.db, {
        eventId: req.params.eventId,
        user,
        input: req.body as never,
        policy: { maxFixAgeSeconds: ctx.config.maxFixAgeSeconds },
      });
    },
  );
}
