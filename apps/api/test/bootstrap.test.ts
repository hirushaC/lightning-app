import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import { buildApp } from '../src/app';
import { loadConfig } from '../src/config';
import { createDb } from '../src/db/client';
import { ensureJwtSecret } from '../src/secrets';
import { createHarness, login, TEST_DB_URL, type Harness } from './helpers';

let h: Harness;
let app: Awaited<ReturnType<typeof buildApp>>;
const mail: { to: string; text: string }[] = [];
const { db, pool } = createDb(TEST_DB_URL);

beforeEach(async () => {
  await h?.close();
  await app?.close();
  h = await createHarness();
  await db.execute(sql`truncate app_settings`);
  mail.length = 0;
  const config = await ensureJwtSecret(
    db,
    loadConfig({ NODE_ENV: 'test', DATABASE_URL: TEST_DB_URL, BOOTSTRAP_ADMIN_EMAIL: 'Owner@Example.com' }),
  );
  app = await buildApp({ config, db, sheets: null, realtime: null, mailer: { send: async (to, _s, text) => void mail.push({ to, text }) } }, { logger: false });
});
afterAll(async () => {
  await app.close();
  await h.close();
  await pool.end();
});

describe('database-generated signing key', () => {
  it('is created once and reused by every instance', async () => {
    const base = loadConfig({ NODE_ENV: 'test', DATABASE_URL: TEST_DB_URL });
    const a = await ensureJwtSecret(db, base);
    const b = await ensureJwtSecret(db, base);
    expect(a.jwtSecret).toMatch(/^[0-9a-f]{96}$/);
    expect(b.jwtSecret).toBe(a.jwtSecret);
  });
});

describe('first-admin bootstrap', () => {
  it('lets only the configured address create the first admin, then closes', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/v1/auth/bootstrap' })).json().available).toBe(true);

    await app.inject({ method: 'POST', url: '/api/v1/auth/bootstrap/request', payload: { email: 'someone@else.com' } });
    expect(mail).toHaveLength(0);

    await app.inject({ method: 'POST', url: '/api/v1/auth/bootstrap/request', payload: { email: 'owner@example.com' } });
    const code = mail[0]!.text.match(/\b(\d{6})\b/)![1]!;

    const wrongEmail = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/bootstrap/complete',
      payload: { email: 'someone@else.com', code, password: 'a-long-admin-password' },
    });
    expect(wrongEmail.statusCode).toBe(403);

    const ok = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/bootstrap/complete',
      payload: { email: 'owner@example.com', code, password: 'a-long-admin-password' },
    });
    expect(ok.statusCode).toBe(200);
    expect(ok.json().user.role).toBe('admin');

    expect((await app.inject({ method: 'GET', url: '/api/v1/auth/bootstrap' })).json().available).toBe(false);
    const again = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/bootstrap/complete',
      payload: { email: 'owner@example.com', code, password: 'another-long-password' },
    });
    expect(again.statusCode).toBe(403);

    const res = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: 'owner@example.com', password: 'a-long-admin-password' } });
    expect(res.statusCode).toBe(200);
    void login;
  });
});
