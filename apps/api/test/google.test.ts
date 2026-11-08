import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { addParticipant, bearer, createEvent, createHarness, createOrganizer, login, type Harness } from './helpers';

let h: Harness;
beforeEach(async () => {
  await h?.close();
  h = await createHarness();
});
afterAll(() => h?.close());

const google = (email: string, remoteAddress = '203.0.113.77') =>
  h.app.inject({ method: 'POST', url: '/api/v1/auth/google', payload: { credential: `google:${email}` }, remoteAddress });

describe('google sign-in', () => {
  it('signs in a registered runner and creates their account', async () => {
    const org = await createOrganizer(h);
    const event = await createEvent(h, org.id);
    await addParticipant(h, event.id, 'runner@example.com');
    const res = await google('runner@example.com');
    expect(res.statusCode).toBe(200);
    expect(res.json().user.role).toBe('participant');
    const me = await h.app.inject({ method: 'GET', url: '/api/v1/me/events', headers: bearer(res.json().accessToken) });
    expect(me.json().events).toHaveLength(1);
  });

  it('refuses an address that is not registered and says which one Google gave', async () => {
    const res = await google('stranger@example.com');
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe('not_registered');
    expect(res.json().error.message).toContain('stranger@example.com');
  });

  it('rejects tokens the verifier does not accept', async () => {
    const res = await h.app.inject({ method: 'POST', url: '/api/v1/auth/google', payload: { credential: 'forged-token-forged-token-1234' } });
    expect(res.statusCode).toBe(401);
  });

  it('signs in an organiser who has no password', async () => {
    const admin = await createOrganizer(h, 'admin@example.com', 'admin');
    const token = await login(h, admin.email);
    const add = await h.app.inject({ method: 'POST', url: '/api/v1/admin/organizers', headers: bearer(token), payload: { email: 'New.Organiser@Example.com', name: 'New' } });
    expect(add.statusCode).toBe(204);
    const res = await google('new.organiser@example.com');
    expect(res.statusCode).toBe(200);
    expect(res.json().user.role).toBe('organizer');
  });
});

describe('organiser management', () => {
  it('is admin only, lists organisers and removes access', async () => {
    const admin = await createOrganizer(h, 'admin@example.com', 'admin');
    const org = await createOrganizer(h, 'org@example.com');
    const orgToken = await login(h, org.email);
    expect((await h.app.inject({ method: 'GET', url: '/api/v1/admin/organizers', headers: bearer(orgToken) })).statusCode).toBe(403);

    const token = await login(h, admin.email);
    const list = await h.app.inject({ method: 'GET', url: '/api/v1/admin/organizers', headers: bearer(token) });
    expect(list.json().organizers.map((o: { email: string }) => o.email)).toEqual(['admin@example.com', 'org@example.com']);

    const promoted = await h.app.inject({ method: 'PATCH', url: `/api/v1/admin/organizers/${org.id}`, headers: bearer(token), payload: { role: 'admin' } });
    expect(promoted.statusCode).toBe(204);
    expect((await h.app.inject({ method: 'DELETE', url: `/api/v1/admin/organizers/${admin.id}`, headers: bearer(token) })).statusCode).toBe(400);
    expect((await h.app.inject({ method: 'DELETE', url: `/api/v1/admin/organizers/${org.id}`, headers: bearer(token) })).statusCode).toBe(204);
    expect((await h.app.inject({ method: 'GET', url: '/api/v1/events', headers: bearer(orgToken) })).statusCode).toBe(403);
  });

  it('adding an event organiser gives the same answer for unknown accounts', async () => {
    const org = await createOrganizer(h);
    const event = await createEvent(h, org.id);
    const token = await login(h, org.email);
    const unknown = await h.app.inject({ method: 'POST', url: `/api/v1/events/${event.id}/organizers`, headers: bearer(token), payload: { email: 'nobody@example.com' } });
    const known = await h.app.inject({ method: 'POST', url: `/api/v1/events/${event.id}/organizers`, headers: bearer(token), payload: { email: org.email } });
    expect(unknown.statusCode).toBe(204);
    expect(known.statusCode).toBe(204);
  });
});
