import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createHarness, createOrganizer, type Harness } from './helpers';
import { RateLimiter } from '../src/services/ratelimit';

let h: Harness;
beforeEach(async () => {
  await h?.close();
  h = await createHarness();
});
afterAll(() => h?.close());

const loginAs = (email: string, password: string, remoteAddress: string) =>
  h.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email, password }, remoteAddress });

describe('postgres rate limiter', () => {
  it('counts hits per key and window, and expires old rows', async () => {
    const limiter = new RateLimiter(h.db);
    const results = [];
    for (let i = 0; i < 4; i++) results.push(await limiter.hit('k:a', 3, 60));
    expect(results.map((r) => r.allowed)).toEqual([true, true, true, false]);
    expect(results[3]!.retryAfterSec).toBeGreaterThan(0);
    expect((await limiter.hit('k:b', 3, 60)).allowed).toBe(true);
    expect(await limiter.cleanup()).toBe(0);
  });

  it('answers repeated wrong logins from one IP with 429 and Retry-After', async () => {
    await createOrganizer(h);
    const codes: number[] = [];
    for (let i = 0; i < 12; i++) codes.push((await loginAs('org@example.com', 'wrong-password', '203.0.113.5')).statusCode);
    expect(codes.slice(0, 8)).toEqual(Array(8).fill(401));
    expect(codes.slice(8).every((c) => c === 429)).toBe(true);
    const blocked = await loginAs('org@example.com', 'wrong-password', '203.0.113.5');
    expect(blocked.statusCode).toBe(429);
    expect(blocked.headers['retry-after']).toBeDefined();
    expect(blocked.json().error.code).toBe('too_many_requests');
  });

  it('locks an account after repeated failures even across many IPs', async () => {
    await createOrganizer(h);
    for (let i = 0; i < 8; i++) {
      expect((await loginAs('org@example.com', 'wrong-password', `198.51.100.${i + 1}`)).statusCode).toBe(401);
    }
    const right = await loginAs('org@example.com', 'correct horse battery', '198.51.100.99');
    expect(right.statusCode).toBe(429);
  });

  it('a successful sign-in clears the failure count', async () => {
    await createOrganizer(h);
    for (let i = 0; i < 5; i++) await loginAs('org@example.com', 'wrong-password', `192.0.2.${i + 1}`);
    expect((await loginAs('org@example.com', 'correct horse battery', '192.0.2.50')).statusCode).toBe(200);
    for (let i = 0; i < 5; i++) {
      expect((await loginAs('org@example.com', 'wrong-password', `192.0.2.${i + 60}`)).statusCode).toBe(401);
    }
  });

  it('limits sign-in code requests per address and locks wrong code guesses', async () => {
    await createOrganizer(h, 'runner@example.com');
    const ip = (n: number) => `203.0.113.${n}`;
    const statuses: number[] = [];
    for (let i = 0; i < 7; i++) {
      const r = await h.app.inject({ method: 'POST', url: '/api/v1/auth/otp/request', payload: { email: 'runner@example.com' }, remoteAddress: ip(10 + i) });
      statuses.push(r.statusCode);
    }
    expect(statuses).toContain(429);

    const wrong = [];
    for (let i = 0; i < 12; i++) {
      const r = await h.app.inject({ method: 'POST', url: '/api/v1/auth/otp/verify', payload: { email: 'runner@example.com', code: '000000' }, remoteAddress: ip(50 + i) });
      wrong.push(r.statusCode);
    }
    expect(wrong.slice(0, 10).every((c) => c === 401)).toBe(true);
    expect(wrong.slice(10).every((c) => c === 429)).toBe(true);
  });
});

describe('unknown routes', () => {
  it('uses the shared error shape', async () => {
    const res = await h.app.inject({ method: 'GET', url: '/api/v1/nope' });
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ error: { code: 'not_found', message: 'Not found.' } });
  });

  it('never echoes framework error text for malformed requests', async () => {
    const res = await h.app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      headers: { 'content-type': 'application/json' },
      payload: '{"email": ',
    });
    expect(res.statusCode).toBe(400);
    expect(res.body).not.toMatch(/FST_|JSON|Unexpected|Body is not/i);
    expect(res.json().error.code).toBe('bad_request');
  });
});
