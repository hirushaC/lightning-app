import { and, eq, inArray } from 'drizzle-orm';
import type { EventDto, UserDto } from '@lightning/shared';
import type { DbOrTx } from '../db/client';
import { eventOrganizers, events } from '../db/schema';
import { forbidden, notFound } from '../errors';

export function toEventDto(e: typeof events.$inferSelect): EventDto {
  return {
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
    clanStrategy: e.clanStrategy,
    timezone: e.timezone,
    allowWebCheckin: e.allowWebCheckin,
    createdAt: e.createdAt.toISOString(),
    updatedAt: e.updatedAt.toISOString(),
  };
}

/**
 * Organizer authorization: admins can manage every event; organizers only events they were
 * added to. Participants never pass this check.
 */
export async function requireEventAccess(db: DbOrTx, user: UserDto, eventId: string) {
  const event = await db.query.events.findFirst({ where: eq(events.id, eventId) });
  if (!event) throw notFound('Event');
  if (user.role === 'admin') return event;
  if (user.role !== 'organizer') throw forbidden();
  const link = await db.query.eventOrganizers.findFirst({
    where: and(eq(eventOrganizers.eventId, eventId), eq(eventOrganizers.userId, user.id)),
  });
  // Respond 404 rather than 403 so organizers cannot probe for other events.
  if (!link) throw notFound('Event');
  return event;
}

export async function listEventsFor(db: DbOrTx, user: UserDto) {
  if (user.role === 'admin') return db.query.events.findMany({ orderBy: (e, { desc }) => desc(e.checkinOpensAt) });
  const links = await db.query.eventOrganizers.findMany({ where: eq(eventOrganizers.userId, user.id) });
  if (links.length === 0) return [];
  return db.query.events.findMany({
    where: inArray(events.id, links.map((l) => l.eventId)),
    orderBy: (e, { desc }) => desc(e.checkinOpensAt),
  });
}
