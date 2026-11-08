/**
 * Runs the same Fastify app inside a serverless host (the Next.js deployment on Vercel).
 * Requests are forwarded with fastify.inject, so routes, auth and business rules are identical to
 * the standalone server. Differences: no long-lived worker (Sheets sync runs after requests and on
 * a cron), and live updates use one Postgres LISTEN connection per open dashboard stream.
 */
import { timingSafeEqual } from 'node:crypto';
import pg from 'pg';
import type { FastifyInstance } from 'fastify';
import type { LiveEventMessage } from '@lightning/shared';
import { buildApp } from './app';
import { createMailer } from './auth/mailer';
import { ensureJwtSecret } from './secrets';
import { configWarnings, loadConfig, type AppConfig } from './config';
import { createDb, type Db } from './db/client';
import { pgConfig } from './db/connection';
import { LIVE_CHANNEL } from './services/realtime';
import { createGoogleSheetsGateway } from './services/sheets/gateway';
import { SheetsWorker } from './services/sheets/worker';

interface Runtime {
  app: FastifyInstance;
  db: Db;
  pool: pg.Pool;
  config: AppConfig;
  worker: SheetsWorker;
  lastTick: number;
}

let runtime: Promise<Runtime> | null = null;

async function init(): Promise<Runtime> {
  const { db, pool } = createDb(process.env.DATABASE_URL!, { max: Number(process.env.DATABASE_POOL_MAX ?? 3), idleTimeoutMillis: 5_000 });
  const config = await ensureJwtSecret(db, loadConfig());
  const sheets = config.googleServiceAccountJson ? createGoogleSheetsGateway(config.googleServiceAccountJson) : null;
  if (config.env === 'production' && !config.smtpUrl && !config.allowConsoleMail) {
    throw new Error('SMTP_URL is required in production (or set ALLOW_CONSOLE_MAIL=true to log codes)');
  }
  for (const w of configWarnings(config)) console.warn(`[config] ${w}`);
  const mailer = createMailer(config.smtpUrl, config.mailFrom, (m) => console.log(m));
  const app = await buildApp({ config, db, mailer, sheets, realtime: null }, { logger: true });
  await app.ready();
  const worker = new SheetsWorker(db, sheets, 0, app.log);
  return { app, db, pool, config, worker, lastTick: 0 };
}

export function getRuntime(): Promise<Runtime> {
  runtime ??= init().catch((err) => {
    runtime = null;
    throw err;
  });
  return runtime;
}

const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const TICK_EVERY_MS = 60_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface HandleOptions {
  /** Keeps the function alive for work after the response (Next.js `after`, Vercel `waitUntil`). */
  waitUntil?: (task: Promise<unknown>) => void;
}

const notConfigured = () =>
  Response.json(
    { error: { code: 'not_configured', message: 'The server has no database yet. Set DATABASE_URL in the hosting environment.' } },
    { status: 503 },
  );

export async function handleApiRequest(req: Request, opts: HandleOptions = {}): Promise<Response> {
  if (!process.env.DATABASE_URL) return notConfigured();
  const rt = await getRuntime();
  const url = new URL(req.url);
  const headers: Record<string, string> = {};
  req.headers.forEach((v, k) => {
    headers[k] = v;
  });
  const payload = req.method === 'GET' || req.method === 'HEAD' ? undefined : Buffer.from(await req.arrayBuffer());
  // Client IP headers are only trustworthy behind a proxy that overwrites them (Vercel does).
  const trustProxy = process.env.VERCEL === '1' || rt.config.trustProxy;
  const remoteAddress =
    (trustProxy && (req.headers.get('x-real-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0]?.trim())) || '127.0.0.1';

  // Fastify must not read client-controlled forwarding headers: the IP above is the only source.
  delete headers['x-forwarded-for'];
  delete headers['x-real-ip'];

  const res = await rt.app.inject({
    method: req.method as 'GET',
    url: url.pathname + url.search,
    headers,
    payload,
    remoteAddress,
  });

  const out = new Headers();
  for (const [k, v] of Object.entries(res.headers)) {
    if (v === undefined || k === 'content-length' || k === 'connection' || k === 'transfer-encoding') continue;
    if (Array.isArray(v)) v.forEach((x) => out.append(k, String(x)));
    else out.set(k, String(v));
  }

  // Sheets sync: soon after a change (the worker debounces ~2 s), otherwise at most once a minute.
  if (opts.waitUntil) {
    const now = Date.now();
    if (MUTATING.has(req.method) && res.statusCode < 400) {
      opts.waitUntil(sleep(2_500).then(() => rt.worker.tick()));
    } else if (now - rt.lastTick > TICK_EVERY_MS) {
      rt.lastTick = now;
      opts.waitUntil(rt.worker.tick());
    }
  }

  const noBody = res.statusCode === 204 || res.statusCode === 304 || req.method === 'HEAD';
  return new Response(noBody ? null : new Uint8Array(res.rawPayload), { status: res.statusCode, headers: out });
}

/**
 * Scheduled Sheets export/import. Vercel Cron sends `Authorization: Bearer $CRON_SECRET`.
 * In production the secret is mandatory: with no CRON_SECRET set, every call is refused.
 */
export async function handleCron(req: Request): Promise<Response> {
  if (!process.env.DATABASE_URL) return notConfigured();
  const secret = process.env.CRON_SECRET;
  const production = process.env.NODE_ENV === 'production' || process.env.VERCEL === '1';
  if (secret || production) {
    const given = Buffer.from(req.headers.get('authorization') ?? '');
    const want = Buffer.from(`Bearer ${secret ?? ''}`);
    const ok = !!secret && given.length === want.length && timingSafeEqual(given, want);
    if (!ok) return new Response('Unauthorized', { status: 401 });
  }
  const rt = await getRuntime();
  await rt.worker.tick();
  rt.lastTick = Date.now();
  return Response.json({ ok: true });
}

/**
 * Server-Sent Events for one event. Authorization reuses the API route for the event, then a
 * dedicated LISTEN connection streams hints until `maxMs`; the browser reconnects automatically.
 * LISTEN needs a session-mode connection (DATABASE_LISTEN_URL), not a transaction pooler.
 */
export async function handleLiveStream(req: Request, eventId: string, maxMs = 280_000): Promise<Response> {
  const url = new URL(req.url);
  const probe = await handleApiRequest(new Request(new URL(`/api/v1/events/${encodeURIComponent(eventId)}`, url), { headers: req.headers }));
  if (!probe.ok) return probe;

  const rt = await getRuntime();
  const listenUrl = process.env.DATABASE_LISTEN_URL ?? rt.config.databaseUrl;
  const client = new pg.Client(pgConfig(listenUrl));
  try {
    await client.connect();
    await client.query(`LISTEN ${LIVE_CHANNEL}`);
  } catch (err) {
    rt.app.log.error({ err }, 'live stream unavailable');
    await client.end().catch(() => undefined);
    return Response.json({ error: { code: 'realtime_unavailable', message: 'Live updates unavailable' } }, { status: 503 });
  }

  const encoder = new TextEncoder();
  let cleanup = () => {};
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (text: string) => {
        try {
          controller.enqueue(encoder.encode(text));
        } catch {
          cleanup();
        }
      };
      send('retry: 3000\n\n');
      send(`event: ready\ndata: ${JSON.stringify({ eventId })}\n\n`);
      client.on('notification', (n) => {
        if (n.channel !== LIVE_CHANNEL || !n.payload) return;
        try {
          const msg = JSON.parse(n.payload) as LiveEventMessage;
          if (msg.eventId === eventId) send(`data: ${n.payload}\n\n`);
        } catch {
          /* ignore malformed payloads */
        }
      });
      client.on('error', () => cleanup());
      const heartbeat = setInterval(() => send(': ping\n\n'), 25_000);
      const deadline = setTimeout(() => cleanup(), maxMs);
      let closed = false;
      cleanup = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        clearTimeout(deadline);
        void client.end().catch(() => undefined);
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      };
      req.signal?.addEventListener('abort', () => cleanup());
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
