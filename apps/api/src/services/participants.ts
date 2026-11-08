import { and, asc, desc, eq, ilike, isNotNull, isNull, or, sql } from 'drizzle-orm';
import type { EventStatsDto, ParticipantDto } from '@lightning/shared';
import type { DbOrTx } from '../db/client';
import { checkIns, clanAssignments, clans, participants } from '../db/schema';

const activeCheckInJoin = and(
  eq(checkIns.participantId, participants.id),
  eq(checkIns.eventId, participants.eventId),
  isNull(checkIns.revokedAt),
);

function baseQuery(db: DbOrTx) {
  return db
    .select({ p: participants, c: checkIns, clan: { id: clans.id, name: clans.name, color: clans.color } })
    .from(participants)
    .leftJoin(checkIns, activeCheckInJoin)
    .leftJoin(
      clanAssignments,
      and(eq(clanAssignments.participantId, participants.id), eq(clanAssignments.eventId, participants.eventId)),
    )
    .leftJoin(clans, eq(clans.id, clanAssignments.clanId));
}

type Row = Awaited<ReturnType<ReturnType<typeof baseQuery>['execute']>>[number];

function toDto(r: Row): ParticipantDto {
  return {
    id: r.p.id,
    eventId: r.p.eventId,
    email: r.p.email,
    fullName: r.p.fullName,
    phone: r.p.phone,
    source: r.p.source,
    formData: r.p.formData,
    checkIn: r.c
      ? {
          id: r.c.id,
          checkedInAt: r.c.checkedInAt.toISOString(),
          method: r.c.method,
          distanceM: r.c.distanceM,
          accuracyM: r.c.accuracyM,
          reviewFlags: r.c.reviewFlags,
          reviewedAt: r.c.reviewedAt?.toISOString() ?? null,
        }
      : null,
    clan: r.clan?.id ? { id: r.clan.id, name: r.clan.name!, color: r.clan.color! } : null,
    createdAt: r.p.createdAt.toISOString(),
    updatedAt: r.p.updatedAt.toISOString(),
  };
}

export interface ParticipantFilter {
  q?: string;
  status?: 'checked_in' | 'not_checked_in';
  clanId?: string;
}

export async function listParticipants(db: DbOrTx, eventId: string, f: ParticipantFilter = {}) {
  const conds = [eq(participants.eventId, eventId)];
  if (f.q) {
    const like = `%${f.q.replace(/[%_\\]/g, (m) => `\\${m}`)}%`;
    conds.push(or(ilike(participants.fullName, like), ilike(participants.email, like))!);
  }
  if (f.status === 'checked_in') conds.push(isNotNull(checkIns.id));
  if (f.status === 'not_checked_in') conds.push(isNull(checkIns.id));
  if (f.clanId) conds.push(eq(clanAssignments.clanId, f.clanId));
  const rows = await baseQuery(db).where(and(...conds)).orderBy(asc(participants.fullName));
  return rows.map(toDto);
}

export async function getParticipant(db: DbOrTx, eventId: string, participantId: string) {
  const [row] = await baseQuery(db).where(and(eq(participants.eventId, eventId), eq(participants.id, participantId)));
  return row ? toDto(row) : null;
}

export async function eventStats(db: DbOrTx, eventId: string): Promise<EventStatsDto> {
  const [counts] = await db
    .select({
      registered: sql<number>`count(*)::int`,
      checkedIn: sql<number>`count(${checkIns.id})::int`,
      unassigned: sql<number>`count(*) filter (where ${checkIns.id} is not null and ${clanAssignments.clanId} is null)::int`,
    })
    .from(participants)
    .leftJoin(checkIns, activeCheckInJoin)
    .leftJoin(
      clanAssignments,
      and(eq(clanAssignments.participantId, participants.id), eq(clanAssignments.eventId, participants.eventId)),
    )
    .where(eq(participants.eventId, eventId));

  const clanRows = await db
    .select({
      id: clans.id,
      name: clans.name,
      color: clans.color,
      capacity: clans.capacity,
      memberCount: sql<number>`count(${clanAssignments.participantId})::int`,
    })
    .from(clans)
    .leftJoin(clanAssignments, eq(clanAssignments.clanId, clans.id))
    .where(eq(clans.eventId, eventId))
    .groupBy(clans.id)
    .orderBy(asc(clans.sortOrder), asc(clans.name));

  const recent = await baseQuery(db)
    .where(and(eq(participants.eventId, eventId), isNotNull(checkIns.id)))
    .orderBy(desc(checkIns.checkedInAt))
    .limit(20);

  return {
    registered: counts?.registered ?? 0,
    checkedIn: counts?.checkedIn ?? 0,
    unassigned: counts?.unassigned ?? 0,
    clans: clanRows,
    recent: recent.map((r) => {
      const d = toDto(r);
      return {
        participantId: d.id,
        fullName: d.fullName,
        checkedInAt: d.checkIn!.checkedInAt,
        clan: d.clan,
        method: d.checkIn!.method,
      };
    }),
  };
}
