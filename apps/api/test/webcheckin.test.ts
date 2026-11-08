import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { events } from '../src/db/schema';
import { qrToken, verifyQrToken } from '../src/services/qr';
import { addParticipant, bearer, createEvent, createHarness, createOrganizer, fix, login, participantToken, type Harness } from './helpers';

let h: Harness;
beforeEach(async () => {
  await h?.close();
  h = await createHarness();
});
afterAll(() => h?.close());

const checkIn = (eventId: string, token: string, payload: object) =>
  h.app.inject({ method: 'POST', url: `/api/v1/me/events/${eventId}/check-in`, headers: bearer(token), payload });

describe('web check-in policy and review flags', () => {
  it('flags web check-ins for review but not app check-ins', async () => {
    const org = await createOrganizer(h);
    const event = await createEvent(h, org.id);
    await addParticipant(h, event.id, 'web@example.com');
    await addParticipant(h, event.id, 'app@example.com');
    const web = await checkIn(event.id, await participantToken(h, 'web@example.com'), fix(4, { platform: 'web', trigger: 'manual' }));
    expect(web.json().outcome).toBe('checked_in');
    expect(web.json().checkIn.reviewFlags).toContain('web');
    const app = await checkIn(event.id, await participantToken(h, 'app@example.com'), fix(4, { platform: 'android' }));
    expect(app.json().checkIn.reviewFlags).toEqual([]);
  });

  it('flags identical coordinates reused by another person and an exact venue position', async () => {
    const org = await createOrganizer(h);
    const event = await createEvent(h, org.id);
    await addParticipant(h, event.id, 'a@example.com');
    await addParticipant(h, event.id, 'b@example.com');
    const spot = fix(4, { platform: 'web', trigger: 'manual' });
    await checkIn(event.id, await participantToken(h, 'a@example.com'), spot);
    const second = await checkIn(event.id, await participantToken(h, 'b@example.com'), spot);
    expect(second.json().checkIn.reviewFlags).toContain('same_coords');

    await addParticipant(h, event.id, 'c@example.com');
    const exact = await checkIn(event.id, await participantToken(h, 'c@example.com'), fix(0, { platform: 'web', trigger: 'manual', accuracyM: 0 }));
    expect(exact.json().checkIn.reviewFlags).toEqual(expect.arrayContaining(['exact_venue', 'accuracy_zero']));
  });

  it('refuses web check-in when the organiser turns it off, but phones still work', async () => {
    const org = await createOrganizer(h);
    const event = await createEvent(h, org.id);
    await h.db.update(events).set({ allowWebCheckin: false }).where(eq(events.id, event.id));
    await addParticipant(h, event.id, 'web@example.com');
    const token = await participantToken(h, 'web@example.com');
    const blocked = await checkIn(event.id, token, fix(4, { platform: 'web', trigger: 'manual' }));
    expect(blocked.statusCode).toBe(403);
    expect(blocked.json().error.code).toBe('web_checkin_disabled');
    const phone = await checkIn(event.id, token, fix(4, { platform: 'ios' }));
    expect(phone.json().outcome).toBe('checked_in');
  });

  it('lets an organiser mark a flagged check-in as reviewed', async () => {
    const org = await createOrganizer(h);
    const event = await createEvent(h, org.id);
    const p = await addParticipant(h, event.id, 'web@example.com');
    await checkIn(event.id, await participantToken(h, 'web@example.com'), fix(4, { platform: 'web', trigger: 'manual' }));
    const orgToken = await login(h, org.email);
    const res = await h.app.inject({ method: 'POST', url: `/api/v1/events/${event.id}/participants/${p.id}/check-in/review`, headers: bearer(orgToken) });
    expect(res.statusCode).toBe(204);
    const list = await h.app.inject({ method: 'GET', url: `/api/v1/events/${event.id}/participants`, headers: bearer(orgToken) });
    expect(list.json().participants[0].checkIn.reviewedAt).not.toBeNull();
  });
});

describe('QR check-in', () => {
  const secret = 'test-secret-test-secret-test-secret-123';

  it('signs per event and expires', () => {
    const now = new Date('2026-11-08T10:00:00Z');
    const t = qrToken(secret, 'event-1', now);
    expect(verifyQrToken(secret, 'event-1', t, now)).toBe(true);
    expect(verifyQrToken(secret, 'event-1', t, new Date(now.getTime() + 50_000))).toBe(true);
    expect(verifyQrToken(secret, 'event-1', t, new Date(now.getTime() + 120_000))).toBe(false);
    expect(verifyQrToken(secret, 'event-2', t, now)).toBe(false);
    expect(verifyQrToken('another-secret', 'event-1', t, now)).toBe(false);
    expect(verifyQrToken(secret, 'event-1', 'garbage', now)).toBe(false);
  });

  it('checks a runner in from the organiser code, without any location', async () => {
    const org = await createOrganizer(h);
    const event = await createEvent(h, org.id);
    await addParticipant(h, event.id, 'runner@example.com');
    const orgToken = await login(h, org.email);
    const code = (await h.app.inject({ method: 'GET', url: `/api/v1/events/${event.id}/qr`, headers: bearer(orgToken) })).json() as { token: string };

    const token = await participantToken(h, 'runner@example.com');
    const bad = await h.app.inject({ method: 'POST', url: `/api/v1/me/events/${event.id}/check-in/qr`, headers: bearer(token), payload: { token: '1.deadbeefdeadbeefdeadbeef' } });
    expect(bad.statusCode).toBe(400);
    const ok = await h.app.inject({ method: 'POST', url: `/api/v1/me/events/${event.id}/check-in/qr`, headers: bearer(token), payload: { token: code.token } });
    expect(ok.json().outcome).toBe('checked_in');
    expect(ok.json().checkIn.method).toBe('qr');
    expect(ok.json().checkIn.reviewFlags).toEqual([]);
  });

  it('only organisers of the event can read the code', async () => {
    const org = await createOrganizer(h);
    const event = await createEvent(h, org.id);
    await addParticipant(h, event.id, 'runner@example.com');
    const token = await participantToken(h, 'runner@example.com');
    const res = await h.app.inject({ method: 'GET', url: `/api/v1/events/${event.id}/qr`, headers: bearer(token) });
    expect(res.statusCode).toBeGreaterThanOrEqual(401);
    expect(res.statusCode).toBeLessThan(500);
  });
});
