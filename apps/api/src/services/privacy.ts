import { and, eq, inArray, lt, sql } from 'drizzle-orm';
import type { Db } from '../db/client';
import { checkInAttempts, checkIns, otpCodes, participants, refreshTokens, users } from '../db/schema';
import { badRequest, notFound } from '../errors';
import { notifyLive } from './realtime';
import { markExportDirty } from './sheets/dirty';

/**
 * Wipes the precise coordinates from old check-in attempts and check-ins. The outcome, time and
 * distance band stay for statistics; where someone stood does not need to outlive the event.
 */
export async function purgeOldLocations(db: Db, retentionDays: number): Promise<{ attempts: number; checkIns: number }> {
  const cutoff = new Date(Date.now() - retentionDays * 86_400_000);
  const attempts = await db
    .update(checkInAttempts)
    .set({ latitude: null, longitude: null, accuracyM: null })
    .where(and(lt(checkInAttempts.createdAt, cutoff), sql`${checkInAttempts.latitude} is not null`))
    .returning({ id: checkInAttempts.id });
  const rows = await db
    .update(checkIns)
    .set({ latitude: null, longitude: null, accuracyM: null })
    .where(and(lt(checkIns.checkedInAt, cutoff), sql`${checkIns.latitude} is not null`))
    .returning({ id: checkIns.id });
  return { attempts: attempts.length, checkIns: rows.length };
}

const anonymise = {
  fullName: 'Deleted runner',
  phone: null,
  formData: {},
  updatedAt: new Date(),
} as const;

/** A runner's own copy of everything we hold about them. */
export async function exportMyData(db: Db, user: { id: string; email: string }) {
  const account = await db.query.users.findFirst({ where: eq(users.id, user.id) });
  const regs = await db.query.participants.findMany({ where: eq(participants.email, user.email) });
  const ids = regs.map((r) => r.id);
  const checkins = ids.length ? await db.query.checkIns.findMany({ where: inArray(checkIns.participantId, ids) }) : [];
  const attempts = await db.query.checkInAttempts.findMany({ where: eq(checkInAttempts.userId, user.id) });
  return {
    exportedAt: new Date().toISOString(),
    account: account && {
      email: account.email,
      name: account.name,
      createdAt: account.createdAt.toISOString(),
      locationConsentAt: account.locationConsentAt?.toISOString() ?? null,
      locationConsentVersion: account.locationConsentVersion,
    },
    registrations: regs.map((r) => ({
      eventId: r.eventId,
      fullName: r.fullName,
      email: r.email,
      phone: r.phone,
      formAnswers: r.formData,
      registeredAt: r.createdAt.toISOString(),
    })),
    checkIns: checkins.map((c) => ({
      eventId: c.eventId,
      at: c.checkedInAt.toISOString(),
      method: c.method,
      latitude: c.latitude,
      longitude: c.longitude,
      accuracyM: c.accuracyM,
    })),
    locationAttempts: attempts.map((a) => ({
      eventId: a.eventId,
      at: a.createdAt.toISOString(),
      outcome: a.outcome,
      platform: a.platform,
      latitude: a.latitude,
      longitude: a.longitude,
      accuracyM: a.accuracyM,
    })),
  };
}

/**
 * Deletes a runner's account and anonymises their registrations. Check-in counts stay so event
 * statistics remain correct, but nothing points back at the person.
 */
export async function deleteMyData(db: Db, user: { id: string; email: string }) {
  await db.transaction(async (tx) => {
    const regs = await tx.query.participants.findMany({ where: eq(participants.email, user.email), columns: { id: true, eventId: true } });
    for (const r of regs) {
      await tx
        .update(participants)
        .set({ ...anonymise, email: `deleted-${r.id}@deleted.invalid`, updatedAt: new Date() })
        .where(eq(participants.id, r.id));
      await markExportDirty(tx, r.eventId);
      await notifyLive(tx, { type: 'participants_changed', eventId: r.eventId });
    }
    const ids = regs.map((r) => r.id);
    if (ids.length) {
      await tx.update(checkIns).set({ latitude: null, longitude: null, accuracyM: null }).where(inArray(checkIns.participantId, ids));
    }
    await tx.delete(checkInAttempts).where(eq(checkInAttempts.userId, user.id));
    await tx.delete(otpCodes).where(eq(otpCodes.email, user.email));
    await tx.update(refreshTokens).set({ revokedAt: new Date() }).where(eq(refreshTokens.userId, user.id));
    await tx.delete(users).where(eq(users.id, user.id));
  });
}

/** After an event: anonymise everyone registered for it and wipe its location data. */
export async function purgeEventPersonalData(db: Db, event: { id: string; status: string }) {
  if (event.status !== 'closed') {
    throw badRequest('Close the event before deleting its personal data');
  }
  return db.transaction(async (tx) => {
    const regs = await tx.query.participants.findMany({ where: eq(participants.eventId, event.id), columns: { id: true } });
    if (regs.length === 0) throw notFound('Participants');
    for (const r of regs) {
      await tx
        .update(participants)
        .set({ ...anonymise, email: `deleted-${r.id}@deleted.invalid`, updatedAt: new Date() })
        .where(eq(participants.id, r.id));
    }
    await tx.update(checkIns).set({ latitude: null, longitude: null, accuracyM: null }).where(eq(checkIns.eventId, event.id));
    await tx
      .update(checkInAttempts)
      .set({ latitude: null, longitude: null, accuracyM: null, userId: null })
      .where(eq(checkInAttempts.eventId, event.id));
    await markExportDirty(tx, event.id);
    await notifyLive(tx, { type: 'participants_changed', eventId: event.id });
    return { anonymised: regs.length };
  });
}
