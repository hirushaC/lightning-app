import { sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app';
import { loadConfig } from '../src/config';
import { createDb, type Db } from '../src/db/client';
import { runMigrations } from '../src/db/migrate';
import { hashPassword } from '../src/auth/crypto';
import { AppError } from '../src/errors';
import { events, eventOrganizers, participants, users } from '../src/db/schema';
import type { CellValue, SheetsGateway } from '../src/services/sheets/gateway';

export const TEST_DB_URL = process.env.TEST_DATABASE_URL ?? 'postgres://lightning:lightning@localhost:5432/lightning_test';

export const VENUE = { latitude: 6.9271, longitude: 79.8612 };

export class FakeSheets implements SheetsGateway {
  serviceAccountEmail = 'svc@test.iam.gserviceaccount.com';
  source: string[][] = [];
  written = new Map<string, CellValue[][]>();
  failWrites = false;
  async getValues() {
    return this.source;
  }
  async replaceWorksheet(spreadsheetId: string, worksheet: string, rows: CellValue[][]) {
    if (this.failWrites) throw new Error('quota exceeded');
    this.written.set(`${spreadsheetId}/${worksheet}`, rows);
  }
}

export interface Harness {
  app: FastifyInstance;
  db: Db;
  sheets: FakeSheets;
  mail: { to: string; text: string }[];
  close(): Promise<void>;
}

let migrated = false;

export async function createHarness(): Promise<Harness> {
  if (!migrated) {
    await runMigrations(TEST_DB_URL);
    migrated = true;
  }
  const config = loadConfig({
    NODE_ENV: 'test',
    DATABASE_URL: TEST_DB_URL,
    JWT_SECRET: 'test-secret-test-secret-test-secret-123',
  });
  const { db, pool } = createDb(TEST_DB_URL);
  await db.execute(sql`truncate users, events, otp_codes, refresh_tokens, rate_limits cascade`);
  const sheets = new FakeSheets();
  const mail: Harness['mail'] = [];
  const app = await buildApp(
    {
      config,
      db,
      sheets,
      realtime: null,
      googleVerifier: async (credential) => {
        if (!credential.startsWith('google:')) throw new AppError(401, 'unauthorized', 'bad token');
        return { email: credential.slice(7).toLowerCase(), name: null };
      },
      mailer: { send: async (to, _s, text) => void mail.push({ to, text }) },
    },
    { logger: false },
  );
  return {
    app,
    db,
    sheets,
    mail,
    async close() {
      await app.close();
      await pool.end();
    },
  };
}

export async function createOrganizer(h: Harness, email = 'org@example.com', role: 'organizer' | 'admin' = 'organizer') {
  const [u] = await h.db
    .insert(users)
    .values({ email, role, name: 'Org', passwordHash: await hashPassword('correct horse battery') })
    .returning();
  return u!;
}

export async function login(h: Harness, email: string, password = 'correct horse battery') {
  const res = await h.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email, password } });
  if (res.statusCode !== 200) throw new Error(`login failed: ${res.body}`);
  return res.json().accessToken as string;
}

let ipCounter = 1;
/** Distinct client IPs keep per-IP auth rate limits from interfering with multi-user tests. */
const nextIp = () => `10.0.${Math.floor(ipCounter / 250)}.${(ipCounter++ % 250) + 1}`;

export async function participantToken(h: Harness, email: string) {
  const remoteAddress = nextIp();
  await h.app.inject({ method: 'POST', url: '/api/v1/auth/otp/request', payload: { email }, remoteAddress });
  const msg = [...h.mail].reverse().find((m) => m.to === email);
  const code = msg?.text.match(/\b(\d{6})\b/)?.[1];
  if (!code) throw new Error('no otp mailed');
  const res = await h.app.inject({ method: 'POST', url: '/api/v1/auth/otp/verify', payload: { email, code }, remoteAddress });
  if (res.statusCode !== 200) throw new Error(`otp verify failed: ${res.body}`);
  return res.json().accessToken as string;
}

export async function createEvent(h: Harness, organizerId: string, overrides: Partial<typeof events.$inferInsert> = {}) {
  const [e] = await h.db
    .insert(events)
    .values({
      name: 'Test Event',
      ...VENUE,
      checkinRadiusM: 10,
      maxAccuracyM: 25,
      wakeRadiusM: 150,
      status: 'active',
      checkinOpensAt: new Date(Date.now() - 3600_000),
      checkinClosesAt: new Date(Date.now() + 3600_000),
      ...overrides,
    })
    .returning();
  await h.db.insert(eventOrganizers).values({ eventId: e!.id, userId: organizerId });
  return e!;
}

export async function addParticipant(h: Harness, eventId: string, email: string, fullName = email.split('@')[0]!) {
  const [p] = await h.db.insert(participants).values({ eventId, email, fullName }).returning();
  return p!;
}

export const bearer = (token: string) => ({ authorization: `Bearer ${token}` });

/** A location `meters` north of the venue. */
export function northOf(meters: number) {
  return { latitude: VENUE.latitude + meters / 111_195, longitude: VENUE.longitude };
}

export function fix(meters: number, extra: Record<string, unknown> = {}) {
  return { ...northOf(meters), accuracyM: 5, recordedAt: new Date().toISOString(), platform: 'android', trigger: 'geofence', ...extra };
}
