import pg from 'pg';
import { eq, sql } from 'drizzle-orm';
import type { LiveEventMessage } from '@lightning/shared';
import type { DbOrTx } from '../db/client';
import { pgConfig } from '../db/connection';
import { events } from '../db/schema';

export const LIVE_CHANNEL = 'lightning_live';
const CHANNEL = LIVE_CHANNEL;

/**
 * Queues a live update. pg_notify is transactional: when called inside a transaction the
 * message is only delivered if the transaction commits, so dashboards never see phantom check-ins.
 */
export async function notifyLive(db: DbOrTx, message: LiveEventMessage) {
  // The change counter is what browsers poll (GET .../version); Sheets status churn does not count.
  if (message.type !== 'sheet_status') {
    await db.update(events).set({ changeVersion: sql`${events.changeVersion} + 1` }).where(eq(events.id, message.eventId));
  }
  await db.execute(sql`select pg_notify(${CHANNEL}, ${JSON.stringify(message)})`);
}

type Listener = (msg: LiveEventMessage) => void;

/**
 * Fans out Postgres notifications to SSE subscribers in this process. Every API instance runs
 * its own hub, so horizontal scaling works without extra infrastructure.
 */
export class RealtimeHub {
  private client: pg.Client | null = null;
  private readonly listeners = new Map<string, Set<Listener>>();
  private stopped = false;

  constructor(
    private readonly databaseUrl: string,
    private readonly log: { error: (o: unknown, m?: string) => void; info: (m: string) => void },
  ) {}

  async start() {
    this.stopped = false;
    await this.connect();
  }

  private async connect() {
    const client = new pg.Client(pgConfig(this.databaseUrl));
    client.on('notification', (n) => {
      if (n.channel !== CHANNEL || !n.payload) return;
      try {
        const msg = JSON.parse(n.payload) as LiveEventMessage;
        this.listeners.get(msg.eventId)?.forEach((fn) => fn(msg));
      } catch (err) {
        this.log.error(err, 'bad realtime payload');
      }
    });
    client.on('error', (err) => {
      this.log.error(err, 'realtime listener connection error');
      this.client = null;
      client.end().catch(() => undefined);
      if (!this.stopped) setTimeout(() => this.connect().catch((e) => this.log.error(e, 'reconnect failed')), 2000);
    });
    await client.connect();
    await client.query(`LISTEN ${CHANNEL}`);
    this.client = client;
  }

  subscribe(eventId: string, fn: Listener): () => void {
    let set = this.listeners.get(eventId);
    if (!set) this.listeners.set(eventId, (set = new Set()));
    set.add(fn);
    return () => {
      set!.delete(fn);
      if (set!.size === 0) this.listeners.delete(eventId);
    };
  }

  async stop() {
    this.stopped = true;
    await this.client?.end().catch(() => undefined);
    this.client = null;
  }
}
