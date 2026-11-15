import { and, desc, eq } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { FastifyInstance } from 'fastify';
import {
  clanAssignSchema,
  participantCreateSchema,
  participantUpdateSchema,
  type AssignmentHistoryDto,
  participantImportSchema,
  type ImportResultDto,
} from '@lightning/shared';
import type { AppContext } from '../context';
import { clanAssignmentHistory, clans, participants, users } from '../db/schema';
import { conflict, notFound } from '../errors';
import { requireOrganizer } from '../http/auth';
import { parse } from '../http/validate';
import { markCheckInReviewed, organizerCheckIn, revokeCheckIn } from '../services/checkin';
import { setClan } from '../services/clans';
import { requireEventAccess } from '../services/events';
import { lockEvent } from '../services/locks';
import { getParticipant, listParticipants, type ParticipantFilter } from '../services/participants';
import { notifyLive } from '../services/realtime';
import { markExportDirty } from '../services/sheets/dirty';

type EventParams = { Params: { eventId: string } };
type PParams = { Params: { eventId: string; participantId: string } };

export async function participantRoutes(app: FastifyInstance, ctx: AppContext) {
  const access = (req: Parameters<typeof requireOrganizer>[0], eventId: string) =>
    requireEventAccess(ctx.db, requireOrganizer(req), eventId);

  async function loadParticipant(eventId: string, participantId: string) {
    const p = await getParticipant(ctx.db, eventId, participantId);
    if (!p) throw notFound('Participant');
    return p;
  }

  app.get<EventParams & { Querystring: ParticipantFilter }>('/events/:eventId/participants', async (req) => {
    const event = await access(req, req.params.eventId);
    const { q, status, clanId } = req.query;
    return {
      participants: await listParticipants(ctx.db, event.id, {
        q: q?.slice(0, 200) || undefined,
        status: status === 'checked_in' || status === 'not_checked_in' ? status : undefined,
        clanId: clanId || undefined,
      }),
    };
  });

  app.post<EventParams>('/events/:eventId/participants', async (req, reply) => {
    const event = await access(req, req.params.eventId);
    const input = parse(participantCreateSchema, req.body);
    const [row] = await ctx.db
      .insert(participants)
      .values({ eventId: event.id, email: input.email, fullName: input.fullName, phone: input.phone ?? null, source: 'manual' })
      .onConflictDoNothing()
      .returning();
    if (!row) throw conflict('A participant with this email is already registered for the event');
    await markExportDirty(ctx.db, event.id);
    await notifyLive(ctx.db, { type: 'participants_changed', eventId: event.id });
    return reply.status(201).send({ participant: await loadParticipant(event.id, row.id) });
  });

  /**
   * Bulk add from a CSV the organiser uploaded. New emails are added; emails already registered for
   * the event are left untouched, so re-importing the same file is safe.
   */
  app.post<EventParams>('/events/:eventId/participants/import', { bodyLimit: 3 * 1024 * 1024 }, async (req): Promise<ImportResultDto> => {
    const event = await access(req, req.params.eventId);
    const { rows } = parse(participantImportSchema, req.body);
    const seen = new Set<string>();
    const unique = rows.filter((r) => (seen.has(r.email) ? false : (seen.add(r.email), true)));
    let added = 0;
    await ctx.db.transaction(async (tx) => {
      for (let i = 0; i < unique.length; i += 500) {
        const inserted = await tx
          .insert(participants)
          .values(
            unique.slice(i, i + 500).map((r) => ({
              eventId: event.id,
              email: r.email,
              fullName: r.fullName,
              phone: r.phone ?? null,
              formData: r.formData ?? {},
              source: 'manual' as const,
            })),
          )
          .onConflictDoNothing()
          .returning({ id: participants.id });
        added += inserted.length;
      }
    });
    if (added) {
      await markExportDirty(ctx.db, event.id);
      await notifyLive(ctx.db, { type: 'participants_changed', eventId: event.id });
    }
    return { added, existing: unique.length - added, duplicates: rows.length - unique.length };
  });

  app.get<PParams>('/events/:eventId/participants/:participantId', async (req) => {
    const event = await access(req, req.params.eventId);
    return { participant: await loadParticipant(event.id, req.params.participantId) };
  });

  app.patch<PParams>('/events/:eventId/participants/:participantId', async (req) => {
    const event = await access(req, req.params.eventId);
    const input = parse(participantUpdateSchema, req.body);
    const updated = await ctx.db
      .update(participants)
      .set({ ...input, updatedAt: new Date() })
      .where(and(eq(participants.eventId, event.id), eq(participants.id, req.params.participantId)))
      .returning({ id: participants.id })
      .catch((err: { code?: string }) => {
        if (err.code === '23505') throw conflict('Another participant already uses this email');
        throw err;
      });
    if (updated.length === 0) throw notFound('Participant');
    await markExportDirty(ctx.db, event.id);
    await notifyLive(ctx.db, { type: 'participants_changed', eventId: event.id });
    return { participant: await loadParticipant(event.id, req.params.participantId) };
  });

  app.delete<PParams>('/events/:eventId/participants/:participantId', async (req, reply) => {
    const event = await access(req, req.params.eventId);
    const deleted = await ctx.db
      .delete(participants)
      .where(and(eq(participants.eventId, event.id), eq(participants.id, req.params.participantId)))
      .returning({ id: participants.id });
    if (deleted.length === 0) throw notFound('Participant');
    await markExportDirty(ctx.db, event.id);
    await notifyLive(ctx.db, { type: 'participants_changed', eventId: event.id });
    return reply.status(204).send();
  });

  /** Organizer fallback check-in, e.g. for participants without a compatible phone. */
  app.post<PParams>('/events/:eventId/participants/:participantId/check-in', async (req) => {
    const user = requireOrganizer(req);
    const event = await requireEventAccess(ctx.db, user, req.params.eventId);
    return organizerCheckIn(ctx.db, { eventId: event.id, participantId: req.params.participantId, actorUserId: user.id });
  });

  /** Marks a flagged check-in as reviewed. */
  app.post<PParams>('/events/:eventId/participants/:participantId/check-in/review', async (req, reply) => {
    const user = requireOrganizer(req);
    const event = await requireEventAccess(ctx.db, user, req.params.eventId);
    await markCheckInReviewed(ctx.db, { eventId: event.id, participantId: req.params.participantId, actorUserId: user.id });
    await notifyLive(ctx.db, { type: 'participants_changed', eventId: event.id });
    return reply.status(204).send();
  });

  app.delete<PParams>('/events/:eventId/participants/:participantId/check-in', async (req, reply) => {
    const user = requireOrganizer(req);
    const event = await requireEventAccess(ctx.db, user, req.params.eventId);
    await revokeCheckIn(ctx.db, { eventId: event.id, participantId: req.params.participantId, actorUserId: user.id });
    return reply.status(204).send();
  });

  /** Manual clan change (or removal with clanId: null). Recorded in the assignment history. */
  app.put<PParams>('/events/:eventId/participants/:participantId/clan', async (req) => {
    const user = requireOrganizer(req);
    const event = await requireEventAccess(ctx.db, user, req.params.eventId);
    const { clanId, reason } = parse(clanAssignSchema, req.body);
    await loadParticipant(event.id, req.params.participantId);
    const clan = await ctx.db.transaction(async (tx) => {
      await lockEvent(tx, event.id);
      return setClan(tx, {
        eventId: event.id,
        participantId: req.params.participantId,
        clanId,
        method: 'manual',
        actorUserId: user.id,
        reason: reason ?? null,
      });
    });
    return { clan };
  });

  app.get<PParams>('/events/:eventId/participants/:participantId/history', async (req) => {
    const event = await access(req, req.params.eventId);
    const fromClan = alias(clans, 'from_clan');
    const toClan = alias(clans, 'to_clan');
    const rows = await ctx.db
      .select({
        h: clanAssignmentHistory,
        from: { id: fromClan.id, name: fromClan.name, color: fromClan.color },
        to: { id: toClan.id, name: toClan.name, color: toClan.color },
        actorEmail: users.email,
      })
      .from(clanAssignmentHistory)
      .leftJoin(fromClan, eq(fromClan.id, clanAssignmentHistory.fromClanId))
      .leftJoin(toClan, eq(toClan.id, clanAssignmentHistory.toClanId))
      .leftJoin(users, eq(users.id, clanAssignmentHistory.actorUserId))
      .where(and(eq(clanAssignmentHistory.eventId, event.id), eq(clanAssignmentHistory.participantId, req.params.participantId)))
      .orderBy(desc(clanAssignmentHistory.createdAt));
    const ref = (c: { id: string | null; name: string | null; color: string | null } | null) =>
      c?.id ? { id: c.id, name: c.name!, color: c.color! } : null;
    const history: AssignmentHistoryDto[] = rows.map((r) => ({
      id: r.h.id,
      fromClan: ref(r.from),
      toClan: ref(r.to),
      method: r.h.method,
      actorEmail: r.actorEmail,
      reason: r.h.reason,
      createdAt: r.h.createdAt.toISOString(),
    }));
    return { history };
  });
}
