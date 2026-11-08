import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { and, eq, isNull } from 'drizzle-orm';
import { checkIns, clanAssignmentHistory, clans } from '../src/db/schema';
import { evaluateProximity } from '../src/services/checkin';
import { pickClan } from '../src/services/clans';
import {
  addParticipant,
  bearer,
  createEvent,
  createHarness,
  createOrganizer,
  fix,
  participantToken,
  VENUE,
  type Harness,
} from './helpers';

let h: Harness;
beforeEach(async () => {
  await h?.close();
  h = await createHarness();
});
afterAll(() => h?.close());

describe('evaluateProximity (pure rules)', () => {
  const now = new Date('2026-11-08T10:00:00Z');
  const event = {
    ...VENUE,
    status: 'active' as const,
    checkinOpensAt: new Date('2026-11-08T09:00:00Z'),
    checkinClosesAt: new Date('2026-11-08T12:00:00Z'),
    checkinRadiusM: 10,
    maxAccuracyM: 25,
  };
  const policy = { maxFixAgeSeconds: 120 };
  const at = (lat: number, accuracyM = 5, recordedAt = now.toISOString(), mocked = false) => ({
    latitude: lat,
    longitude: VENUE.longitude,
    accuracyM,
    recordedAt,
    mocked,
  });

  it('accepts a fresh, precise fix inside the radius', () => {
    expect(evaluateProximity(event, at(VENUE.latitude + 8 / 111_195), policy, now).ok).toBe(true);
  });
  it('rejects outside the radius and reports the distance', () => {
    const r = evaluateProximity(event, at(VENUE.latitude + 12 / 111_195), policy, now);
    expect(r).toMatchObject({ ok: false, outcome: 'too_far' });
    expect(r.ok ? 0 : r.distanceM).toBeCloseTo(12, 0);
  });
  it('rejects imprecise fixes', () => {
    expect(evaluateProximity(event, at(VENUE.latitude, 40), policy, now)).toMatchObject({ outcome: 'accuracy_too_low' });
  });
  it('rejects stale and future fixes', () => {
    expect(evaluateProximity(event, at(VENUE.latitude, 5, '2026-11-08T09:57:00Z'), policy, now)).toMatchObject({ outcome: 'stale_location' });
    expect(evaluateProximity(event, at(VENUE.latitude, 5, '2026-11-08T10:05:00Z'), policy, now)).toMatchObject({ outcome: 'stale_location' });
  });
  it('rejects mock locations', () => {
    expect(evaluateProximity(event, at(VENUE.latitude, 5, now.toISOString(), true), policy, now)).toMatchObject({ outcome: 'mock_location' });
  });
  it('rejects outside the window or when not active', () => {
    expect(evaluateProximity({ ...event, status: 'draft' }, at(VENUE.latitude), policy, now)).toMatchObject({ outcome: 'event_not_open' });
    expect(evaluateProximity(event, at(VENUE.latitude), policy, new Date('2026-11-08T13:00:00Z'))).toMatchObject({ outcome: 'event_not_open' });
  });
});

describe('pickClan', () => {
  const c = (id: string, memberCount: number, capacity: number | null = null, sortOrder = 0) => ({ id, name: id, memberCount, capacity, sortOrder });
  it('picks the smallest clan, ties by sort order', () => {
    expect(pickClan([c('a', 3), c('b', 2), c('c', 2, null, -1)], 'balanced')?.id).toBe('c');
  });
  it('skips full clans and returns null when all are full', () => {
    expect(pickClan([c('a', 1, 1), c('b', 5)], 'balanced')?.id).toBe('b');
    expect(pickClan([c('a', 1, 1)], 'balanced')).toBeNull();
  });
  it('random only chooses open clans', () => {
    expect(pickClan([c('a', 1, 1), c('b', 0)], 'random', () => 0.99)?.id).toBe('b');
  });
});

describe('POST /me/events/:id/check-in', () => {
  it('checks in a registered participant within 10 m and assigns a clan', async () => {
    const org = await createOrganizer(h);
    const event = await createEvent(h, org.id);
    await h.db.insert(clans).values([{ eventId: event.id, name: 'Red' }]);
    await addParticipant(h, event.id, 'amal@example.com');
    const token = await participantToken(h, 'amal@example.com');

    const res = await h.app.inject({ method: 'POST', url: `/api/v1/me/events/${event.id}/check-in`, headers: bearer(token), payload: fix(6) });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.outcome).toBe('checked_in');
    expect(body.clan.name).toBe('Red');
    expect(body.distanceM).toBeCloseTo(6, 0);

    const me = await h.app.inject({ method: 'GET', url: `/api/v1/me/events/${event.id}`, headers: bearer(token) });
    expect(me.json()).toMatchObject({ checkIn: { method: 'proximity' }, clan: { name: 'Red' }, checkInOpen: false });
  });

  it('returns too_far without creating a check-in', async () => {
    const org = await createOrganizer(h);
    const event = await createEvent(h, org.id);
    await addParticipant(h, event.id, 'amal@example.com');
    const token = await participantToken(h, 'amal@example.com');
    const res = await h.app.inject({ method: 'POST', url: `/api/v1/me/events/${event.id}/check-in`, headers: bearer(token), payload: fix(40) });
    expect(res.json().outcome).toBe('too_far');
    expect(await h.db.select().from(checkIns)).toHaveLength(0);
  });

  it('rejects users who are not registered for the event', async () => {
    const org = await createOrganizer(h);
    const event = await createEvent(h, org.id);
    const other = await createEvent(h, org.id);
    await addParticipant(h, other.id, 'amal@example.com');
    const token = await participantToken(h, 'amal@example.com');
    const res = await h.app.inject({ method: 'POST', url: `/api/v1/me/events/${event.id}/check-in`, headers: bearer(token), payload: fix(1) });
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe('not_registered');
  });

  it('never creates duplicate check-ins under concurrent requests', async () => {
    const org = await createOrganizer(h);
    const event = await createEvent(h, org.id);
    await h.db.insert(clans).values([{ eventId: event.id, name: 'Red' }, { eventId: event.id, name: 'Blue' }]);
    await addParticipant(h, event.id, 'amal@example.com');
    const token = await participantToken(h, 'amal@example.com');

    const results = await Promise.all(
      Array.from({ length: 15 }, () =>
        h.app.inject({ method: 'POST', url: `/api/v1/me/events/${event.id}/check-in`, headers: bearer(token), payload: fix(2) }),
      ),
    );
    const outcomes = results.map((r) => r.json().outcome);
    expect(outcomes.filter((o) => o === 'checked_in')).toHaveLength(1);
    expect(outcomes.filter((o) => o === 'already_checked_in')).toHaveLength(14);
    expect(await h.db.select().from(checkIns)).toHaveLength(1);
    expect(await h.db.select().from(clanAssignmentHistory)).toHaveLength(1);
    expect(new Set(results.map((r) => r.json().clan.id)).size).toBe(1);
  });

  it('keeps clans balanced under concurrent check-ins and respects capacity', async () => {
    const org = await createOrganizer(h);
    const event = await createEvent(h, org.id);
    await h.db.insert(clans).values([
      { eventId: event.id, name: 'A', sortOrder: 0 },
      { eventId: event.id, name: 'B', sortOrder: 1 },
      { eventId: event.id, name: 'C', sortOrder: 2, capacity: 2 },
    ]);
    const tokens: string[] = [];
    for (let i = 0; i < 12; i++) {
      await addParticipant(h, event.id, `p${i}@example.com`);
      tokens.push(await participantToken(h, `p${i}@example.com`));
    }
    await Promise.all(
      tokens.map((t) => h.app.inject({ method: 'POST', url: `/api/v1/me/events/${event.id}/check-in`, headers: bearer(t), payload: fix(3) })),
    );
    const orgToken = (await h.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: org.email, password: 'correct horse battery' } })).json().accessToken;
    const stats = (await h.app.inject({ method: 'GET', url: `/api/v1/events/${event.id}/stats`, headers: bearer(orgToken) })).json().stats;
    const sizes = Object.fromEntries(stats.clans.map((c: { name: string; memberCount: number }) => [c.name, c.memberCount]));
    expect(stats.checkedIn).toBe(12);
    expect(sizes).toEqual({ A: 5, B: 5, C: 2 });
  });

  it('allows a fresh check-in after an organizer revokes one, keeping the clan', async () => {
    const org = await createOrganizer(h);
    const event = await createEvent(h, org.id);
    await h.db.insert(clans).values([{ eventId: event.id, name: 'Red' }]);
    const p = await addParticipant(h, event.id, 'amal@example.com');
    const token = await participantToken(h, 'amal@example.com');
    const orgToken = (await h.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: org.email, password: 'correct horse battery' } })).json().accessToken;

    await h.app.inject({ method: 'POST', url: `/api/v1/me/events/${event.id}/check-in`, headers: bearer(token), payload: fix(1) });
    const del = await h.app.inject({ method: 'DELETE', url: `/api/v1/events/${event.id}/participants/${p.id}/check-in`, headers: bearer(orgToken) });
    expect(del.statusCode).toBe(204);
    const again = await h.app.inject({ method: 'POST', url: `/api/v1/me/events/${event.id}/check-in`, headers: bearer(token), payload: fix(1) });
    expect(again.json().outcome).toBe('checked_in');
    const active = await h.db.select().from(checkIns).where(and(eq(checkIns.participantId, p.id), isNull(checkIns.revokedAt)));
    expect(active).toHaveLength(1);
    expect(await h.db.select().from(clanAssignmentHistory)).toHaveLength(1);
  });
});
