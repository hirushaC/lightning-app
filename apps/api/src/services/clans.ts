import { and, asc, eq, sql } from 'drizzle-orm';
import type { AssignmentMethod, ClanDto, ClanRefDto, ClanStrategy } from '@lightning/shared';
import type { DbOrTx } from '../db/client';
import { clanAssignmentHistory, clanAssignments, clans } from '../db/schema';
import { AppError, notFound } from '../errors';
import { notifyLive } from './realtime';
import { markExportDirty } from './sheets/dirty';

export async function listClansWithCounts(db: DbOrTx, eventId: string): Promise<ClanDto[]> {
  const rows = await db
    .select({
      id: clans.id,
      eventId: clans.eventId,
      name: clans.name,
      color: clans.color,
      capacity: clans.capacity,
      sortOrder: clans.sortOrder,
      memberCount: sql<number>`count(${clanAssignments.participantId})::int`,
    })
    .from(clans)
    .leftJoin(clanAssignments, eq(clanAssignments.clanId, clans.id))
    .where(eq(clans.eventId, eventId))
    .groupBy(clans.id)
    .orderBy(asc(clans.sortOrder), asc(clans.name));
  return rows;
}

/**
 * Chooses a clan for a newly checked-in participant. Clans at capacity are never chosen.
 * "balanced" picks the clan with the fewest members (ties broken by sort order, then name),
 * so clan sizes never differ by more than one while capacity allows.
 * Callers must hold the event lock so concurrent check-ins see consistent counts.
 */
export function pickClan(
  candidates: Pick<ClanDto, 'id' | 'capacity' | 'memberCount' | 'sortOrder' | 'name'>[],
  strategy: ClanStrategy,
  random: () => number = Math.random,
) {
  const open = candidates.filter((c) => c.capacity == null || c.memberCount < c.capacity);
  if (open.length === 0) return null;
  if (strategy === 'random') return open[Math.floor(random() * open.length)] ?? null;
  return [...open].sort(
    (a, b) => a.memberCount - b.memberCount || a.sortOrder - b.sortOrder || a.name.localeCompare(b.name),
  )[0]!;
}

export async function currentClan(db: DbOrTx, eventId: string, participantId: string): Promise<ClanRefDto | null> {
  const [row] = await db
    .select({ id: clans.id, name: clans.name, color: clans.color })
    .from(clanAssignments)
    .innerJoin(clans, eq(clans.id, clanAssignments.clanId))
    .where(and(eq(clanAssignments.eventId, eventId), eq(clanAssignments.participantId, participantId)));
  return row ?? null;
}

interface AssignArgs {
  eventId: string;
  participantId: string;
  clanId: string | null;
  method: AssignmentMethod;
  actorUserId: string | null;
  reason?: string | null;
  enforceCapacity?: boolean;
}

/** Sets (or clears) a participant's clan and appends to the assignment history. Requires the event lock. */
export async function setClan(tx: DbOrTx, args: AssignArgs): Promise<ClanRefDto | null> {
  const existing = await tx.query.clanAssignments.findFirst({
    where: and(eq(clanAssignments.eventId, args.eventId), eq(clanAssignments.participantId, args.participantId)),
  });
  const fromClanId = existing?.clanId ?? null;
  if (fromClanId === args.clanId) return args.clanId ? currentClan(tx, args.eventId, args.participantId) : null;

  if (args.clanId) {
    const [target] = (await listClansWithCounts(tx, args.eventId)).filter((c) => c.id === args.clanId);
    if (!target) throw notFound('Clan');
    if (args.enforceCapacity !== false && target.capacity != null && target.memberCount >= target.capacity) {
      throw new AppError(409, 'clan_full', `${target.name} is at capacity (${target.capacity})`);
    }
    await tx
      .insert(clanAssignments)
      .values({
        eventId: args.eventId,
        participantId: args.participantId,
        clanId: args.clanId,
        method: args.method,
        assignedById: args.actorUserId,
      })
      .onConflictDoUpdate({
        target: [clanAssignments.eventId, clanAssignments.participantId],
        set: { clanId: args.clanId, method: args.method, assignedById: args.actorUserId, assignedAt: new Date() },
      });
  } else {
    await tx
      .delete(clanAssignments)
      .where(and(eq(clanAssignments.eventId, args.eventId), eq(clanAssignments.participantId, args.participantId)));
  }

  await tx.insert(clanAssignmentHistory).values({
    eventId: args.eventId,
    participantId: args.participantId,
    fromClanId,
    toClanId: args.clanId,
    method: args.method,
    actorUserId: args.actorUserId,
    reason: args.reason ?? null,
  });
  await markExportDirty(tx, args.eventId);
  await notifyLive(tx, { type: 'clan_assigned', eventId: args.eventId, participantId: args.participantId });
  return args.clanId ? currentClan(tx, args.eventId, args.participantId) : null;
}

/** Keeps an existing assignment (e.g. pre-assigned by an organizer); otherwise picks one. Requires the event lock. */
export async function ensureClan(
  tx: DbOrTx,
  event: { id: string; clanStrategy: ClanStrategy },
  participantId: string,
): Promise<ClanRefDto | null> {
  const existing = await currentClan(tx, event.id, participantId);
  if (existing) return existing;
  const choice = pickClan(await listClansWithCounts(tx, event.id), event.clanStrategy);
  if (!choice) return null;
  return setClan(tx, {
    eventId: event.id,
    participantId,
    clanId: choice.id,
    method: 'auto',
    actorUserId: null,
    reason: 'Assigned automatically at check-in',
  });
}
