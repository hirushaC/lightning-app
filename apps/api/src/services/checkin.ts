import { and, eq, isNull } from 'drizzle-orm';
import {
  checkInRequestSchema,
  distanceMeters,
  type CheckInDto,
  type CheckInOutcome,
  type CheckInResultDto,
} from '@lightning/shared';
import type { z } from 'zod';
import type { Db, DbOrTx } from '../db/client';
import { checkIns, checkInAttempts, events, participants } from '../db/schema';
import { AppError, notFound } from '../errors';
import { currentClan, ensureClan } from './clans';
import { lockEvent } from './locks';
import { notifyLive } from './realtime';
import { markExportDirty } from './sheets/dirty';

type EventRow = typeof events.$inferSelect;
type CheckInRow = typeof checkIns.$inferSelect;

export const OUTCOME_MESSAGES: Record<CheckInOutcome, string> = {
  checked_in: 'You are checked in.',
  already_checked_in: 'You were already checked in.',
  too_far: 'You are not close enough to the venue yet.',
  accuracy_too_low: 'Your location is not precise enough yet. Move to an open area or wait a moment.',
  stale_location: 'The location fix was too old. Please try again.',
  mock_location: 'Mock locations are not accepted.',
  event_not_open: 'Check-in is not open for this event right now.',
  not_registered: 'You are not registered for this event.',
};

export function isCheckInWindowOpen(event: Pick<EventRow, 'status' | 'checkinOpensAt' | 'checkinClosesAt'>, now: Date) {
  return event.status === 'active' && now >= event.checkinOpensAt && now <= event.checkinClosesAt;
}

export function toCheckInDto(row: CheckInRow): CheckInDto {
  return {
    id: row.id,
    checkedInAt: row.checkedInAt.toISOString(),
    method: row.method,
    distanceM: row.distanceM,
    accuracyM: row.accuracyM,
  };
}

export async function activeCheckIn(db: DbOrTx, eventId: string, participantId: string) {
  return db.query.checkIns.findFirst({
    where: and(eq(checkIns.eventId, eventId), eq(checkIns.participantId, participantId), isNull(checkIns.revokedAt)),
  });
}

export interface ProximityPolicy {
  maxFixAgeSeconds: number;
  /** Tolerated clock skew for fixes reported slightly in the future. */
  maxFutureSkewSeconds?: number;
}

export type ProximityEvaluation =
  | { ok: true; distanceM: number; fixAgeSeconds: number }
  | { ok: false; outcome: CheckInOutcome; distanceM: number | null; fixAgeSeconds: number };

/**
 * Pure rule evaluation for a proximity attempt. The backend is the only place these rules run;
 * clients only report a location fix.
 */
export function evaluateProximity(
  event: Pick<EventRow, 'status' | 'checkinOpensAt' | 'checkinClosesAt' | 'latitude' | 'longitude' | 'checkinRadiusM' | 'maxAccuracyM'>,
  fix: { latitude: number; longitude: number; accuracyM: number; recordedAt: string; mocked?: boolean },
  policy: ProximityPolicy,
  now: Date,
): ProximityEvaluation {
  const fixAgeSeconds = (now.getTime() - new Date(fix.recordedAt).getTime()) / 1000;
  if (!isCheckInWindowOpen(event, now)) return { ok: false, outcome: 'event_not_open', distanceM: null, fixAgeSeconds };
  if (fix.mocked) return { ok: false, outcome: 'mock_location', distanceM: null, fixAgeSeconds };
  if (fixAgeSeconds > policy.maxFixAgeSeconds || fixAgeSeconds < -(policy.maxFutureSkewSeconds ?? 30)) {
    return { ok: false, outcome: 'stale_location', distanceM: null, fixAgeSeconds };
  }
  const distanceM = distanceMeters(event, fix);
  if (fix.accuracyM > event.maxAccuracyM) return { ok: false, outcome: 'accuracy_too_low', distanceM, fixAgeSeconds };
  if (distanceM > event.checkinRadiusM) return { ok: false, outcome: 'too_far', distanceM, fixAgeSeconds };
  return { ok: true, distanceM, fixAgeSeconds };
}

export interface ProximityCheckInArgs {
  eventId: string;
  user: { id: string; email: string };
  input: z.input<typeof checkInRequestSchema>;
  policy: ProximityPolicy;
  now?: Date;
}

export async function proximityCheckIn(db: Db, args: ProximityCheckInArgs): Promise<CheckInResultDto> {
  const input = checkInRequestSchema.parse(args.input);
  const now = args.now ?? new Date();
  const event = await db.query.events.findFirst({ where: eq(events.id, args.eventId) });
  if (!event) throw notFound('Event');

  const participant = await db.query.participants.findFirst({
    where: and(eq(participants.eventId, event.id), eq(participants.email, args.user.email)),
  });

  const log = (outcome: CheckInOutcome, distanceM: number | null, fixAgeSeconds: number | null) =>
    db.insert(checkInAttempts).values({
      eventId: event.id,
      participantId: participant?.id ?? null,
      userId: args.user.id,
      outcome,
      trigger: input.trigger,
      platform: input.platform,
      latitude: input.latitude,
      longitude: input.longitude,
      accuracyM: input.accuracyM,
      distanceM,
      fixAgeSeconds,
      mocked: input.mocked ?? null,
      clientRequestId: input.clientRequestId ?? null,
    });

  if (!participant) {
    await log('not_registered', null, null);
    throw new AppError(403, 'not_registered', OUTCOME_MESSAGES.not_registered);
  }

  // A participant who is already checked in gets the same answer regardless of where they are now.
  const existing = await activeCheckIn(db, event.id, participant.id);
  if (existing) {
    await log('already_checked_in', null, null);
    return {
      outcome: 'already_checked_in',
      message: OUTCOME_MESSAGES.already_checked_in,
      distanceM: null,
      checkIn: toCheckInDto(existing),
      clan: await currentClan(db, event.id, participant.id),
    };
  }

  const verdict = evaluateProximity(event, input, args.policy, now);
  if (!verdict.ok) {
    await log(verdict.outcome, verdict.distanceM, verdict.fixAgeSeconds);
    return {
      outcome: verdict.outcome,
      message: OUTCOME_MESSAGES[verdict.outcome],
      distanceM: verdict.distanceM == null ? null : Math.round(verdict.distanceM * 10) / 10,
      checkIn: null,
      clan: null,
    };
  }

  const result = await db.transaction(async (tx) => {
    await lockEvent(tx, event.id);
    const already = await activeCheckIn(tx, event.id, participant.id);
    if (already) {
      return { outcome: 'already_checked_in' as const, row: already, clan: await ensureClan(tx, event, participant.id) };
    }
    const [row] = await tx
      .insert(checkIns)
      .values({
        eventId: event.id,
        participantId: participant.id,
        checkedInAt: now,
        method: 'proximity',
        latitude: input.latitude,
        longitude: input.longitude,
        accuracyM: input.accuracyM,
        distanceM: verdict.distanceM,
        platform: input.platform,
        trigger: input.trigger,
        actorUserId: args.user.id,
      })
      .returning();
    const clan = await ensureClan(tx, event, participant.id);
    await markExportDirty(tx, event.id);
    await notifyLive(tx, { type: 'check_in', eventId: event.id, participantId: participant.id });
    return { outcome: 'checked_in' as const, row: row!, clan };
  });

  await log(result.outcome, verdict.distanceM, verdict.fixAgeSeconds);
  return {
    outcome: result.outcome,
    message: OUTCOME_MESSAGES[result.outcome],
    distanceM: Math.round(verdict.distanceM * 10) / 10,
    checkIn: toCheckInDto(result.row),
    clan: result.clan,
  };
}

/** Manual check-in by an organizer (fallback when proximity check-in is not possible). */
export async function organizerCheckIn(db: Db, args: { eventId: string; participantId: string; actorUserId: string }) {
  return db.transaction(async (tx) => {
    const event = await tx.query.events.findFirst({ where: eq(events.id, args.eventId) });
    if (!event) throw notFound('Event');
    const participant = await tx.query.participants.findFirst({
      where: and(eq(participants.id, args.participantId), eq(participants.eventId, args.eventId)),
    });
    if (!participant) throw notFound('Participant');
    await lockEvent(tx, event.id);
    const existing = await activeCheckIn(tx, event.id, participant.id);
    if (existing) {
      return { outcome: 'already_checked_in' as const, checkIn: toCheckInDto(existing), clan: await ensureClan(tx, event, participant.id) };
    }
    const [row] = await tx
      .insert(checkIns)
      .values({ eventId: event.id, participantId: participant.id, method: 'organizer', actorUserId: args.actorUserId })
      .returning();
    const clan = await ensureClan(tx, event, participant.id);
    await markExportDirty(tx, event.id);
    await notifyLive(tx, { type: 'check_in', eventId: event.id, participantId: participant.id });
    return { outcome: 'checked_in' as const, checkIn: toCheckInDto(row!), clan };
  });
}

/** Undo a check-in. The row is kept (revoked) for auditing; the clan assignment is left unchanged. */
export async function revokeCheckIn(db: Db, args: { eventId: string; participantId: string; actorUserId: string }) {
  return db.transaction(async (tx) => {
    await lockEvent(tx, args.eventId);
    const updated = await tx
      .update(checkIns)
      .set({ revokedAt: new Date(), revokedById: args.actorUserId })
      .where(
        and(eq(checkIns.eventId, args.eventId), eq(checkIns.participantId, args.participantId), isNull(checkIns.revokedAt)),
      )
      .returning({ id: checkIns.id });
    if (updated.length === 0) throw notFound('Active check-in');
    await markExportDirty(tx, args.eventId);
    await notifyLive(tx, { type: 'check_in_revoked', eventId: args.eventId, participantId: args.participantId });
  });
}
