import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { checkInAttempts, checkIns, events, participants, users } from '../src/db/schema';
import { purgeOldLocations } from '../src/services/privacy';
import { addParticipant, bearer, createEvent, createHarness, createOrganizer, fix, login, participantToken, type Harness } from './helpers';

let h: Harness;
beforeEach(async () => {
  await h?.close();
  h = await createHarness();
});
afterAll(() => h?.close());

const checkIn = (eventId: string, token: string) =>
  h.app.inject({ method: 'POST', url: `/api/v1/me/events/${eventId}/check-in`, headers: bearer(token), payload: fix(3) });

describe('location retention', () => {
  it('wipes coordinates older than the retention window and keeps recent ones', async () => {
    const org = await createOrganizer(h);
    const event = await createEvent(h, org.id);
    await addParticipant(h, event.id, 'runner@example.com');
    await checkIn(event.id, await participantToken(h, 'runner@example.com'));

    expect(await purgeOldLocations(h.db, 90)).toEqual({ attempts: 0, checkIns: 0 });

    const old = new Date(Date.now() - 100 * 86_400_000);
    await h.db.update(checkInAttempts).set({ createdAt: old });
    await h.db.update(checkIns).set({ checkedInAt: old });
    expect(await purgeOldLocations(h.db, 90)).toEqual({ attempts: 1, checkIns: 1 });
    const [attempt] = await h.db.select().from(checkInAttempts);
    expect(attempt!.latitude).toBeNull();
    expect(attempt!.outcome).toBe('checked_in');
  });
});

describe('consent, export and deletion', () => {
  it('records consent only for the current notice version', async () => {
    const org = await createOrganizer(h);
    const event = await createEvent(h, org.id);
    await addParticipant(h, event.id, 'runner@example.com');
    const token = await participantToken(h, 'runner@example.com');
    const before = await h.app.inject({ method: 'GET', url: '/api/v1/me/consent', headers: bearer(token) });
    expect(before.json().consented).toBe(false);
    const wrong = await h.app.inject({ method: 'POST', url: '/api/v1/me/consent', headers: bearer(token), payload: { version: 'old' } });
    expect(wrong.statusCode).toBe(403);
    const ok = await h.app.inject({ method: 'POST', url: '/api/v1/me/consent', headers: bearer(token), payload: { version: before.json().version } });
    expect(ok.statusCode).toBe(204);
    expect((await h.app.inject({ method: 'GET', url: '/api/v1/me/consent', headers: bearer(token) })).json().consented).toBe(true);
  });

  it('exports everything held about the runner and deletes it on request', async () => {
    const org = await createOrganizer(h);
    const event = await createEvent(h, org.id);
    await addParticipant(h, event.id, 'runner@example.com', 'Real Name');
    const token = await participantToken(h, 'runner@example.com');
    await checkIn(event.id, token);

    const data = (await h.app.inject({ method: 'GET', url: '/api/v1/me/data', headers: bearer(token) })).json();
    expect(data.registrations[0].fullName).toBe('Real Name');
    expect(data.checkIns).toHaveLength(1);
    expect(data.locationAttempts.length).toBeGreaterThan(0);

    const del = await h.app.inject({ method: 'DELETE', url: '/api/v1/me', headers: bearer(token) });
    expect(del.statusCode).toBe(204);
    const [p] = await h.db.select().from(participants).where(eq(participants.eventId, event.id));
    expect(p!.fullName).toBe('Deleted runner');
    expect(p!.email).toMatch(/@deleted\.invalid$/);
    expect(await h.db.select().from(users).where(eq(users.email, 'runner@example.com'))).toHaveLength(0);
    expect(await h.db.select().from(checkIns)).toHaveLength(1);
    expect((await h.db.select().from(checkIns))[0]!.latitude).toBeNull();
    expect((await h.app.inject({ method: 'GET', url: '/api/v1/me/data', headers: bearer(token) })).statusCode).toBe(401);
  });

  it('does not let organisers delete themselves through the runner endpoint', async () => {
    const org = await createOrganizer(h);
    const token = await login(h, org.email);
    expect((await h.app.inject({ method: 'DELETE', url: '/api/v1/me', headers: bearer(token) })).statusCode).toBe(403);
  });
});

describe('event personal data deletion', () => {
  it('needs a closed event and an explicit confirmation, then anonymises everyone', async () => {
    const org = await createOrganizer(h);
    const event = await createEvent(h, org.id);
    await addParticipant(h, event.id, 'a@example.com');
    await addParticipant(h, event.id, 'b@example.com');
    const token = await login(h, org.email);
    const url = `/api/v1/events/${event.id}/purge-personal-data`;

    expect((await h.app.inject({ method: 'POST', url, headers: bearer(token), payload: {} })).statusCode).toBe(400);
    expect((await h.app.inject({ method: 'POST', url, headers: bearer(token), payload: { confirm: true } })).statusCode).toBe(400);

    await h.db.update(events).set({ status: 'closed' }).where(eq(events.id, event.id));
    const res = await h.app.inject({ method: 'POST', url, headers: bearer(token), payload: { confirm: true } });
    expect(res.json().anonymised).toBe(2);
    const rows = await h.db.select().from(participants).where(eq(participants.eventId, event.id));
    expect(rows.every((r) => r.fullName === 'Deleted runner')).toBe(true);
  });
});

describe('activity log', () => {
  it('records organiser changes with the actor and hides nothing from the event organisers only', async () => {
    const org = await createOrganizer(h);
    const outsider = await createOrganizer(h, 'outsider@example.com');
    const event = await createEvent(h, org.id);
    const p = await addParticipant(h, event.id, 'runner@example.com');
    const token = await login(h, org.email);

    await h.app.inject({ method: 'POST', url: `/api/v1/events/${event.id}/participants/${p.id}/check-in`, headers: bearer(token) });
    await h.app.inject({ method: 'POST', url: `/api/v1/events/${event.id}/clans`, headers: bearer(token), payload: { name: 'Red' } });
    await h.app.inject({ method: 'GET', url: `/api/v1/events/${event.id}/participants`, headers: bearer(token) });

    const log = (await h.app.inject({ method: 'GET', url: `/api/v1/events/${event.id}/audit`, headers: bearer(token) })).json().entries;
    const actions = log.map((e: { action: string }) => e.action);
    expect(actions).toContain('POST /events/:eventId/participants/:participantId/check-in');
    expect(actions).toContain('POST /events/:eventId/clans');
    expect(actions.some((a: string) => a.startsWith('GET'))).toBe(false);
    expect(log[0].actor).toBe('org@example.com');
    expect(log.find((e: { targetName: string | null }) => e.targetName)?.targetName).toBe('runner');

    const otherToken = await login(h, outsider.email);
    expect((await h.app.inject({ method: 'GET', url: `/api/v1/events/${event.id}/audit`, headers: bearer(otherToken) })).statusCode).toBe(404);
  });
});
