import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHarness, createOrganizer, TEST_DB_URL, type Harness } from './helpers';

let h: Harness;
beforeAll(async () => {
  h = await createHarness();
  await createOrganizer(h, 'org@example.com');
  Object.assign(process.env, {
    NODE_ENV: 'test',
    DATABASE_URL: TEST_DB_URL,
    JWT_SECRET: 'test-secret-test-secret-test-secret-123',
    CRON_SECRET: 'cron-secret-value',
    TRUST_PROXY: 'true',
  });
});
afterAll(async () => {
  const { getRuntime } = await import('../src/serverless');
  const rt = await getRuntime();
  await rt.app.close();
  await rt.pool.end();
  await h.close();
});

describe('serverless adapter', () => {
  it('forwards requests through fastify.inject, including cookies and status codes', async () => {
    const { handleApiRequest } = await import('../src/serverless');
    const tasks: Promise<unknown>[] = [];
    const login = await handleApiRequest(
      new Request('https://app.example/api/v1/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-client': 'web', 'x-real-ip': '203.0.113.9' },
        body: JSON.stringify({ email: 'org@example.com', password: 'correct horse battery' }),
      }),
      { waitUntil: (t) => tasks.push(t) },
    );
    expect(login.status).toBe(200);
    const cookies = login.headers.getSetCookie();
    expect(cookies.some((c) => c.startsWith('lt_access=') && c.includes('HttpOnly'))).toBe(true);
    expect(tasks).toHaveLength(1); // a Sheets sync is scheduled after a write
    await Promise.all(tasks);

    const access = cookies.find((c) => c.startsWith('lt_access='))!.split(';')[0]!;
    const me = await handleApiRequest(new Request('https://app.example/api/v1/auth/me', { headers: { cookie: access } }));
    expect(((await me.json()) as { user: { email: string } }).user.email).toBe('org@example.com');

    const anon = await handleApiRequest(new Request('https://app.example/api/v1/events'));
    expect(anon.status).toBe(401);
  });

  it('refuses the cron endpoint in production when no secret is configured', async () => {
    const { handleCron } = await import('../src/serverless');
    const saved = process.env.CRON_SECRET;
    delete process.env.CRON_SECRET;
    process.env.VERCEL = '1';
    try {
      expect((await handleCron(new Request('https://app.example/api/cron/sheets'))).status).toBe(401);
      const empty = new Request('https://app.example/api/cron/sheets', { headers: { authorization: 'Bearer ' } });
      expect((await handleCron(empty)).status).toBe(401);
    } finally {
      process.env.CRON_SECRET = saved;
      delete process.env.VERCEL;
    }
  });

  it('protects the cron endpoint', async () => {
    const { handleCron } = await import('../src/serverless');
    expect((await handleCron(new Request('https://app.example/api/cron/sheets'))).status).toBe(401);
    const ok = await handleCron(new Request('https://app.example/api/cron/sheets', { headers: { authorization: 'Bearer cron-secret-value' } }));
    expect(ok.status).toBe(200);
  });

  it('streams live updates for authorized organizers only', async () => {
    const { handleApiRequest, handleLiveStream } = await import('../src/serverless');
    const login = await handleApiRequest(
      new Request('https://app.example/api/v1/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-real-ip': '203.0.113.10' },
        body: JSON.stringify({ email: 'org@example.com', password: 'correct horse battery' }),
      }),
    );
    const { accessToken } = (await login.json()) as { accessToken: string };
    const auth = { authorization: `Bearer ${accessToken}` };
    const created = await handleApiRequest(
      new Request('https://app.example/api/v1/events', {
        method: 'POST',
        headers: { ...auth, 'content-type': 'application/json' },
        body: JSON.stringify({ name: 'E', latitude: 1, longitude: 1, checkinOpensAt: new Date().toISOString(), checkinClosesAt: new Date(Date.now() + 1e6).toISOString() }),
      }),
    );
    const { event } = (await created.json()) as { event: { id: string } };

    expect((await handleLiveStream(new Request('https://app.example/x'), event.id)).status).toBe(401);

    const res = await handleLiveStream(new Request('https://app.example/x', { headers: auth }), event.id, 3_000);
    expect(res.headers.get('content-type')).toContain('text/event-stream');
    const reader = res.body!.getReader();
    const decoder = new TextDecoder();
    let text = '';
    while (!text.includes('event: ready')) text += decoder.decode((await reader.read()).value);

    await handleApiRequest(
      new Request(`https://app.example/api/v1/events/${event.id}/clans`, {
        method: 'POST',
        headers: { ...auth, 'content-type': 'application/json' },
        body: JSON.stringify({ name: 'Red' }),
      }),
    );
    while (!text.includes('clans_changed')) text += decoder.decode((await reader.read()).value);
    expect(text).toContain(event.id);
    await reader.cancel();
  });
});
