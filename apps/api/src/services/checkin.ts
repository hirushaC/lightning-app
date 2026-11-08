import { and, desc, eq, gt, isNotNull, isNull, ne } from 'drizzle-orm';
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
import { verifyQrToken } from './qr';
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
    reviewFlags: row.reviewFlags,
    reviewedAt: row.reviewedAt?.toISOString() ?? null,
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

/** Faster than this between two reported positions cannot be a person on foot or in a car. */
const MAX_PLAUSIBLE_SPEED_MS = 70;

/**
 * Browser location can be faked in dev tools, so web check-ins are always flagged for organiser
 * review, and obviously implausible patterns add their own flag. Flags never block a check-in on
 * their own; they tell the organiser where to look.
 */
export async function webReviewFlags(
  db: DbOrTx,
  event: Pick<EventRow, 'id' | 'latitude' | 'longitude'>,
  userId: string,
  input: { latitude: number; longitude: number; accuracyM: number },
  distanceM: number,
  now: Date,
): Promise<string[]> {
  const flags = ['web'];
  if (input.accuracyM <= 0) flags.push('accuracy_zero');
  if (distanceM < 0.3) flags.push('exact_venue');

  const dayAgo = new Date(now.getTime() - 24 * 3600_000);
  const sameSpot = await db.query.checkInAttempts.findFirst({
    where: and(
      eq(checkInAttempts.eventId, event.id),
      ne(checkInAttempts.userId, userId),
      eq(checkInAttempts.latitude, input.latitude),
      eq(checkInAttempts.longitude, input.longitude),
      gt(checkInAttempts.createdAt, dayAgo),
    ),
    columns: { id: true },
  });
  if (sameSpot) flags.push('same_coords');

  const prev = await db.query.checkInAttempts.findFirst({
    where: and(eq(checkInAttempts.userId, userId), isNotNull(checkInAttempts.latitude), gt(checkInAttempts.createdAt, new Date(now.getTime() - 3600_000))),
    orderBy: desc(checkInAttempts.createdAt),
  });
  if (prev?.latitude != null && prev.longitude != null) {
    const seconds = Math.max((now.getTime() - prev.createdAt.getTime()) / 1000, 1);
    if (distanceMeters(prev as { latitude: number; longitude: number }, input) / seconds > MAX_PLAUSIBLE_SPEED_MS) flags.push('impossible_speed');
  }
  return flags;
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

  if (input.platform === 'web' && !event.allowWebCheckin) {
    throw new AppError(403, 'web_checkin_disabled', 'Check-in from the web is turned off for this event. Use the Lightning app or the code shown at the venue.');
  }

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

  const reviewFlags = input.platform === 'web' ? await webReviewFlags(db, event, args.user.id, input, verdict.distanceM, now) : [];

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
        reviewFlags,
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

/**
 * Check-in by scanning the rotating code the organiser shows at the venue. The code proves the
 * runner is looking at the organiser's screen, which a spoofed browser location cannot fake.
 */
export async function qrCheckIn(
  db: Db,
  args: { eventId: string; user: { id: string; email: string }; token: string; secret: string; now?: Date },
): Promise<CheckInResultDto> {
  const now = args.now ?? new Date();
  const event = await db.query.events.findFirst({ where: eq(events.id, args.eventId) });
  if (!event) throw notFound('Event');
  const participant = await db.query.participants.findFirst({
    where: and(eq(participants.eventId, event.id), eq(participants.email, args.user.email)),
  });
  if (!participant) throw new AppError(403, 'not_registered', OUTCOME_MESSAGES.not_registered);
  if (!verifyQrToken(args.secret, event.id, args.token, now)) {
    throw new AppError(400, 'invalid_qr', 'That code has expired or is not for this event. Scan the screen again.');
  }
  const existing = await activeCheckIn(db, event.id, participant.id);
  if (existing) {
    return { outcome: 'already_checked_in', message: OUTCOME_MESSAGES.already_checked_in, distanceM: null, checkIn: toCheckInDto(existing), clan: await currentClan(db, event.id, participant.id) };
  }
  if (!isCheckInWindowOpen(event, now)) {
    return { outcome: 'event_not_open', message: OUTCOME_MESSAGES.event_not_open, distanceM: null, checkIn: null, clan: null };
  }
  const result = await db.transaction(async (tx) => {
    await lockEvent(tx, event.id);
    const already = await activeCheckIn(tx, event.id, participant.id);
    if (already) return { outcome: 'already_checked_in' as const, row: already, clan: await ensureClan(tx, event, participant.id) };
    const [row] = await tx
      .insert(checkIns)
      .values({ eventId: event.id, participantId: participant.id, checkedInAt: now, method: 'qr', actorUserId: args.user.id })
      .returning();
    const clan = await ensureClan(tx, event, participant.id);
    await markExportDirty(tx, event.id);
    await notifyLive(tx, { type: 'check_in', eventId: event.id, participantId: participant.id });
    return { outcome: 'checked_in' as const, row: row!, clan };
  });
  return { outcome: result.outcome, message: OUTCOME_MESSAGES[result.outcome], distanceM: null, checkIn: toCheckInDto(result.row), clan: result.clan };
}

/** An organiser has looked at a flagged check-in and is happy with it. */
export async function markCheckInReviewed(db: Db, args: { eventId: string; participantId: string; actorUserId: string }) {
  const updated = await db
    .update(checkIns)
    .set({ reviewedAt: new Date(), reviewedById: args.actorUserId })
    .where(and(eq(checkIns.eventId, args.eventId), eq(checkIns.participantId, args.participantId), isNull(checkIns.revokedAt)))
    .returning({ id: checkIns.id });
  if (updated.length === 0) throw notFound('Active check-in');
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
