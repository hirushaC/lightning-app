import { eq, lt, sql } from 'drizzle-orm';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Db } from '../db/client';
import { rateLimits } from '../db/schema';
import { AppError } from '../errors';

export interface LimitResult {
  allowed: boolean;
  count: number;
  retryAfterSec: number;
}

/**
 * Fixed-window rate limiter backed by Postgres, so counters are shared by every serverless
 * instance (in-memory counters reset whenever a new instance starts).
 */
export class RateLimiter {
  constructor(private readonly db: Db) {}

  /** Counts one hit against `key` and reports whether it is within `max` per `windowSec`. */
  async hit(key: string, max: number, windowSec: number): Promise<LimitResult> {
    const rows = await this.db.execute<{ count: number; window_start: Date }>(sql`
      insert into rate_limits (key, window_start, count, expires_at)
      values (
        ${key},
        to_timestamp(floor(extract(epoch from now()) / ${windowSec}::int) * ${windowSec}::int),
        1,
        now() + make_interval(secs => ${windowSec * 2}::int)
      )
      on conflict (key, window_start) do update set count = rate_limits.count + 1
      returning count, window_start
    `);
    const row = rows.rows[0]!;
    if (Math.random() < 0.01) void this.cleanup().catch(() => undefined);
    return this.result(Number(row.count), new Date(row.window_start), max, windowSec);
  }

  /** Reads the current count without counting a hit (used for account lockouts). */
  async peek(key: string, max: number, windowSec: number): Promise<LimitResult> {
    const rows = await this.db.execute<{ count: number; window_start: Date }>(sql`
      select count, window_start from rate_limits
      where key = ${key}
        and window_start = to_timestamp(floor(extract(epoch from now()) / ${windowSec}::int) * ${windowSec}::int)
    `);
    const row = rows.rows[0];
    if (!row) return { allowed: true, count: 0, retryAfterSec: 0 };
    return this.result(Number(row.count), new Date(row.window_start), max, windowSec, true);
  }

  async reset(key: string): Promise<void> {
    await this.db.delete(rateLimits).where(eq(rateLimits.key, key));
  }

  async cleanup(): Promise<number> {
    const gone = await this.db.delete(rateLimits).where(lt(rateLimits.expiresAt, new Date())).returning({ key: rateLimits.key });
    return gone.length;
  }

  private result(count: number, windowStart: Date, max: number, windowSec: number, lockout = false): LimitResult {
    // A hit is allowed while the count is within max; a lockout check blocks once max is reached.
    const allowed = lockout ? count < max : count <= max;
    const retryAfterSec = Math.max(1, Math.ceil((windowStart.getTime() + windowSec * 1000 - Date.now()) / 1000));
    return { allowed, count, retryAfterSec };
  }
}

export const tooManyRequests = (retryAfterSec: number) =>
  new AppError(429, 'too_many_requests', 'Too many attempts. Please wait a moment and try again.', { retryAfterSec });

/** Per-IP limit for a route, usable as a Fastify preHandler. */
export function ipLimit(limiter: RateLimiter, name: string, max: number, windowSec: number) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    const r = await limiter.hit(`ip:${name}:${req.ip}`, max, windowSec);
    if (!r.allowed) {
      reply.header('Retry-After', String(r.retryAfterSec));
      throw tooManyRequests(r.retryAfterSec);
    }
  };
}

/** Limit keyed by signed-in user (falls back to IP), for example check-ins. */
export function userLimit(limiter: RateLimiter, name: string, max: number, windowSec: number) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    const r = await limiter.hit(`user:${name}:${req.user?.id ?? req.ip}`, max, windowSec);
    if (!r.allowed) {
      reply.header('Retry-After', String(r.retryAfterSec));
      throw tooManyRequests(r.retryAfterSec);
    }
  };
}

/**
 * Per-account lockout: after `max` recorded failures inside the window the account refuses
 * further attempts until the window rolls over, however many IPs the attacker uses.
 */
export class AccountLockout {
  constructor(
    private readonly limiter: RateLimiter,
    private readonly name: string,
    private readonly max: number,
    private readonly windowSec: number,
  ) {}

  private key(id: string) {
    return `acct:${this.name}:${id.toLowerCase()}`;
  }

  async assertOpen(id: string): Promise<void> {
    const r = await this.limiter.peek(this.key(id), this.max, this.windowSec);
    if (!r.allowed) throw tooManyRequests(r.retryAfterSec);
  }

  async recordFailure(id: string): Promise<void> {
    await this.limiter.hit(this.key(id), this.max, this.windowSec);
  }

  async clear(id: string): Promise<void> {
    await this.limiter.reset(this.key(id));
  }
}

