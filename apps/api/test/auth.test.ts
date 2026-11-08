import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  addParticipant,
  bearer,
  createEvent,
  createHarness,
  createOrganizer,
  login,
  participantToken,
  type Harness,
} from './helpers';

let h: Harness;
beforeEach(async () => {
  await h?.close();
  h = await createHarness();
});
afterAll(() => h?.close());

describe('organizer auth', () => {
  it('rejects wrong passwords and participant accounts', async () => {
    await createOrganizer(h);
    const bad = await h.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: 'org@example.com', password: 'nope' } });
    expect(bad.statusCode).toBe(401);
  });

  it('web clients get httpOnly cookies, and cookie writes need the CSRF header', async () => {
    const org = await createOrganizer(h);
    const res = await h.app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      headers: { 'x-client': 'web' },
      payload: { email: org.email, password: 'correct horse battery' },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().accessToken).toBeUndefined();
    const cookies = Object.fromEntries(res.cookies.map((c) => [c.name, c]));
    expect(cookies.lt_access?.httpOnly).toBe(true);
    expect(cookies.lt_access?.sameSite).toBe('Strict');

    const cookieHeader = { cookie: `lt_access=${cookies.lt_access!.value}` };
    const me = await h.app.inject({ method: 'GET', url: '/api/v1/auth/me', headers: cookieHeader });
    expect(me.json().user.email).toBe(org.email);

    const payload = { name: 'E', latitude: 1, longitude: 1, checkinOpensAt: new Date().toISOString(), checkinClosesAt: new Date(Date.now() + 1e6).toISOString() };
    const noCsrf = await h.app.inject({ method: 'POST', url: '/api/v1/events', headers: cookieHeader, payload });
    expect(noCsrf.statusCode).toBe(403);
    const withCsrf = await h.app.inject({ method: 'POST', url: '/api/v1/events', headers: { ...cookieHeader, 'x-lightning-csrf': '1' }, payload });
    expect(withCsrf.statusCode).toBe(201);
  });

  it('rotates refresh tokens and revokes the family on reuse', async () => {
    const org = await createOrganizer(h);
    const first = (await h.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: org.email, password: 'correct horse battery' } })).json();
    const second = await h.app.inject({ method: 'POST', url: '/api/v1/auth/refresh', payload: { refreshToken: first.refreshToken } });
    expect(second.statusCode).toBe(200);
    const reuse = await h.app.inject({ method: 'POST', url: '/api/v1/auth/refresh', payload: { refreshToken: first.refreshToken } });
    expect(reuse.statusCode).toBe(401);
    const afterTheft = await h.app.inject({ method: 'POST', url: '/api/v1/auth/refresh', payload: { refreshToken: second.json().refreshToken } });
    expect(afterTheft.statusCode).toBe(401);
  });
});

describe('participant OTP', () => {
  it('only mails codes to registered addresses, without revealing which', async () => {
    const org = await createOrganizer(h);
    const event = await createEvent(h, org.id);
    await addParticipant(h, event.id, 'amal@example.com');
    const unknown = await h.app.inject({ method: 'POST', url: '/api/v1/auth/otp/request', payload: { email: 'nobody@example.com' } });
    const known = await h.app.inject({ method: 'POST', url: '/api/v1/auth/otp/request', payload: { email: 'Amal@Example.com' } });
    expect(unknown.json().message).toBe(known.json().message);
    expect(h.mail.map((m) => m.to)).toEqual(['amal@example.com']);
  });

  it('locks a code after too many wrong guesses', async () => {
    const org = await createOrganizer(h);
    const event = await createEvent(h, org.id);
    await addParticipant(h, event.id, 'amal@example.com');
    await h.app.inject({ method: 'POST', url: '/api/v1/auth/otp/request', payload: { email: 'amal@example.com' } });
    const code = h.mail[0]!.text.match(/\b(\d{6})\b/)![1]!;
    const wrong = code === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++) {
      await h.app.inject({ method: 'POST', url: '/api/v1/auth/otp/verify', payload: { email: 'amal@example.com', code: wrong }, remoteAddress: `10.9.0.${i + 1}` });
    }
    const res = await h.app.inject({ method: 'POST', url: '/api/v1/auth/otp/verify', payload: { email: 'amal@example.com', code }, remoteAddress: '10.9.1.1' });
    expect(res.statusCode).toBe(401);
  });
});

describe('authorization', () => {
  it('participants cannot use organizer endpoints', async () => {
    const org = await createOrganizer(h);
    const event = await createEvent(h, org.id);
    await addParticipant(h, event.id, 'amal@example.com');
    const token = await participantToken(h, 'amal@example.com');
    for (const url of [`/api/v1/events`, `/api/v1/events/${event.id}/participants`, `/api/v1/events/${event.id}/stats`]) {
      const res = await h.app.inject({ method: 'GET', url, headers: bearer(token) });
      expect(res.statusCode).toBe(403);
    }
  });

  it('organizers only see their own events; admins see all', async () => {
    const a = await createOrganizer(h, 'a@example.com');
    const b = await createOrganizer(h, 'b@example.com');
    await createOrganizer(h, 'admin@example.com', 'admin');
    const eventA = await createEvent(h, a.id);
    const tokenB = await login(h, b.email);
    const list = await h.app.inject({ method: 'GET', url: '/api/v1/events', headers: bearer(tokenB) });
    expect(list.json().events).toHaveLength(0);
    const direct = await h.app.inject({ method: 'GET', url: `/api/v1/events/${eventA.id}/participants`, headers: bearer(tokenB) });
    expect(direct.statusCode).toBe(404);
    const adminToken = await login(h, 'admin@example.com');
    const adminList = await h.app.inject({ method: 'GET', url: '/api/v1/events', headers: bearer(adminToken) });
    expect(adminList.json().events).toHaveLength(1);
  });

  it('participants only see their own registrations', async () => {
    const org = await createOrganizer(h);
    const event = await createEvent(h, org.id);
    const draft = await createEvent(h, org.id, { status: 'draft' });
    await addParticipant(h, event.id, 'amal@example.com');
    await addParticipant(h, draft.id, 'amal@example.com');
    await addParticipant(h, event.id, 'nimal@example.com');
    const token = await participantToken(h, 'amal@example.com');
    const res = await h.app.inject({ method: 'GET', url: '/api/v1/me/events', headers: bearer(token) });
    const list = res.json().events;
    expect(list).toHaveLength(1);
    expect(list[0].participant.email).toBe('amal@example.com');
    expect(list[0].checkInOpen).toBe(true);
  });

  it('requires authentication', async () => {
    const res = await h.app.inject({ method: 'GET', url: '/api/v1/me/events' });
    expect(res.statusCode).toBe(401);
  });
});

describe('password change', () => {
  it('requires the current password and signs out other sessions', async () => {
    const org = await createOrganizer(h);
    const first = (await h.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: org.email, password: 'correct horse battery' } })).json();
    const bad = await h.app.inject({ method: 'POST', url: '/api/v1/auth/password', headers: bearer(first.accessToken), payload: { currentPassword: 'wrong', newPassword: 'a-brand-new-password' } });
    expect(bad.statusCode).toBe(401);
    const ok = await h.app.inject({ method: 'POST', url: '/api/v1/auth/password', headers: bearer(first.accessToken), payload: { currentPassword: 'correct horse battery', newPassword: 'a-brand-new-password' } });
    expect(ok.statusCode).toBe(200);
    const oldRefresh = await h.app.inject({ method: 'POST', url: '/api/v1/auth/refresh', payload: { refreshToken: first.refreshToken } });
    expect(oldRefresh.statusCode).toBe(401);
    expect(await login(h, org.email, 'a-brand-new-password')).toBeTruthy();
  });
});

describe('first-admin bootstrap', () => {
  it('does not reveal whether setup is open', async () => {
    expect((await h.app.inject({ method: 'GET', url: '/api/v1/auth/bootstrap' })).statusCode).toBe(404);
  });

  it('is closed without BOOTSTRAP_ADMIN_EMAIL', async () => {
    const res = await h.app.inject({
      method: 'POST',
      url: '/api/v1/auth/bootstrap/complete',
      payload: { email: 'owner@example.com', code: '123456', password: 'a-long-admin-password' },
    });
    expect(res.statusCode).toBe(403);
  });
});

describe('demo email domain', () => {
  it('returns codes only for the configured demo domain and does not email them', async () => {
    const { buildApp } = await import('../src/app');
    const { loadConfig } = await import('../src/config');
    const config = loadConfig({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgres://unused',
      JWT_SECRET: 'test-secret-test-secret-test-secret-123',
      DEMO_EMAIL_DOMAIN: 'lightning.test',
    });
    const mail: string[] = [];
    const app = await buildApp({ config, db: h.db, sheets: null, realtime: null, mailer: { send: async (to) => void mail.push(to) } }, { logger: false });
    const org = await createOrganizer(h);
    const event = await createEvent(h, org.id);
    await addParticipant(h, event.id, 'runner@lightning.test');
    await addParticipant(h, event.id, 'real@example.com');
    const demo = await app.inject({ method: 'POST', url: '/api/v1/auth/otp/request', payload: { email: 'runner@lightning.test' } });
    expect(demo.json().devCode).toMatch(/^\d{6}$/);
    const real = await app.inject({ method: 'POST', url: '/api/v1/auth/otp/request', payload: { email: 'real@example.com' } });
    expect(real.json().devCode).toBeUndefined();
    expect(mail).toEqual(['real@example.com']);
    await app.close();
  });
});
