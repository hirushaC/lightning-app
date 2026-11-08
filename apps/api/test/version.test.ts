import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { addParticipant, bearer, createEvent, createHarness, createOrganizer, fix, login, participantToken, type Harness } from './helpers';

let h: Harness;
beforeEach(async () => {
  await h?.close();
  h = await createHarness();
});
afterAll(() => h?.close());

describe('change version endpoints', () => {
  it('moves the organiser version when a runner checks in, and reports the count', async () => {
    const org = await createOrganizer(h);
    const event = await createEvent(h, org.id);
    await addParticipant(h, event.id, 'runner@example.com');
    const orgToken = await login(h, org.email);
    const get = async () =>
      (await h.app.inject({ method: 'GET', url: `/api/v1/events/${event.id}/version`, headers: bearer(orgToken) })).json() as { version: number; checkedIn: number };

    const before = await get();
    expect(before.checkedIn).toBe(0);

    const token = await participantToken(h, 'runner@example.com');
    const res = await h.app.inject({ method: 'POST', url: `/api/v1/me/events/${event.id}/check-in`, headers: bearer(token), payload: fix(3) });
    expect(res.json().outcome).toBe('checked_in');

    const after = await get();
    expect(after.version).toBeGreaterThan(before.version);
    expect(after.checkedIn).toBe(1);
    expect((await get()).version).toBe(after.version);
  });

  it('is private to the event organisers', async () => {
    const org = await createOrganizer(h);
    const other = await createOrganizer(h, 'other@example.com');
    const event = await createEvent(h, org.id);
    const otherToken = await login(h, other.email);
    const res = await h.app.inject({ method: 'GET', url: `/api/v1/events/${event.id}/version`, headers: bearer(otherToken) });
    expect(res.statusCode).toBe(404);
    expect((await h.app.inject({ method: 'GET', url: `/api/v1/events/${event.id}/version` })).statusCode).toBe(401);
  });

  it('serves a runner only for events they are registered in', async () => {
    const org = await createOrganizer(h);
    const event = await createEvent(h, org.id);
    const other = await createEvent(h, org.id, { name: 'Other' });
    await addParticipant(h, event.id, 'runner@example.com');
    const token = await participantToken(h, 'runner@example.com');
    const ok = await h.app.inject({ method: 'GET', url: `/api/v1/me/events/${event.id}/version`, headers: bearer(token) });
    expect(ok.statusCode).toBe(200);
    expect(typeof ok.json().version).toBe('number');
    const no = await h.app.inject({ method: 'GET', url: `/api/v1/me/events/${other.id}/version`, headers: bearer(token) });
    expect(no.statusCode).toBe(404);
  });
});
