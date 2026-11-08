import { describe, expect, it } from 'vitest';
import type { MyEventDto } from '@lightning/shared';
import { boostUntil, eventsToMonitor, regionsFor, shouldAttempt } from './policy';

const NOW = new Date('2026-11-08T10:00:00Z');
function mk(id: string, over: Partial<MyEventDto['event']> = {}, checkedIn = false): MyEventDto {
  return {
    event: {
      id,
      name: id,
      description: null,
      venueName: null,
      latitude: 6.9271,
      longitude: 79.8612,
      checkinRadiusM: 10,
      maxAccuracyM: 25,
      wakeRadiusM: 150,
      checkinOpensAt: '2026-11-08T09:00:00Z',
      checkinClosesAt: '2026-11-08T12:00:00Z',
      status: 'active',
      timezone: 'UTC',
      ...over,
    },
    participant: { id: 'p', fullName: 'P', email: 'p@x.com' },
    checkIn: checkedIn ? { id: 'c', checkedInAt: NOW.toISOString(), method: 'proximity', distanceM: 1, accuracyM: 5 } : null,
    clan: null,
    checkInOpen: !checkedIn,
    serverTime: NOW.toISOString(),
  };
}

describe('eventsToMonitor', () => {
  it('includes open and soon-opening events, excludes checked-in, closed, draft and far-future', () => {
    const list = [
      mk('open'),
      mk('soon', { checkinOpensAt: '2026-11-08T11:00:00Z' }),
      mk('later', { checkinOpensAt: '2026-11-09T11:00:00Z', checkinClosesAt: '2026-11-09T12:00:00Z' }),
      mk('done', {}, true),
      mk('past', { checkinOpensAt: '2026-11-07T09:00:00Z', checkinClosesAt: '2026-11-07T12:00:00Z' }),
      mk('closed', { status: 'closed' }),
    ];
    expect(eventsToMonitor(list, NOW).map((e) => e.event.id)).toEqual(['open', 'soon']);
  });
});

describe('regionsFor', () => {
  it('never registers a region under 100 m and caps iOS at 20', () => {
    const list = Array.from({ length: 25 }, (_, i) => mk(`e${i}`, { wakeRadiusM: 100 }));
    const regions = regionsFor(list, NOW, 'ios');
    expect(regions).toHaveLength(20);
    expect(Math.min(...regions.map((r) => r.radius))).toBeGreaterThanOrEqual(100);
    expect(regionsFor(list, NOW, 'android')).toHaveLength(25);
  });
});

describe('shouldAttempt', () => {
  const e = mk('x').event;
  const at = (m: number, accuracy: number) => ({ latitude: e.latitude + m / 111_195, longitude: e.longitude, accuracy });
  it('sends plausible fixes and skips obvious misses', () => {
    expect(shouldAttempt(e, at(8, 5), null, 0)).toBe(true);
    expect(shouldAttempt(e, at(18, 10), null, 0)).toBe(true);
    expect(shouldAttempt(e, at(80, 10), null, 0)).toBe(false);
    expect(shouldAttempt(e, at(2, 80), null, 0)).toBe(false);
  });
  it('throttles repeated attempts', () => {
    expect(shouldAttempt(e, at(2, 5), 1000, 5000)).toBe(false);
    expect(shouldAttempt(e, at(2, 5), 1000, 20_000)).toBe(true);
  });
});

describe('boostUntil', () => {
  it('extends tracking to cover an arrival shortly before opening, bounded by close', () => {
    const now = Date.parse('2026-11-08T08:50:00Z');
    const until = boostUntil({ checkinOpensAt: '2026-11-08T09:00:00Z', checkinClosesAt: '2026-11-08T12:00:00Z' }, now);
    expect(new Date(until).toISOString()).toBe('2026-11-08T09:20:00.000Z');
    const late = boostUntil({ checkinOpensAt: '2026-11-08T09:00:00Z', checkinClosesAt: '2026-11-08T11:55:00Z' }, Date.parse('2026-11-08T11:50:00Z'));
    expect(new Date(late).toISOString()).toBe('2026-11-08T11:55:00.000Z');
  });
});

import { desiredTrackingMode } from './policy';

describe('desiredTrackingMode', () => {
  const now = NOW.getTime();
  it('is off when auto check-in is disabled or everything is checked in', () => {
    expect(desiredTrackingMode([mk('a')], {}, now, 'android', false)).toBe('off');
    expect(desiredTrackingMode([mk('a', {}, true)], {}, now, 'android', true)).toBe('off');
    expect(desiredTrackingMode([mk('a')], { a: { checkedIn: true, boostUntil: now + 1 } }, now, 'ios', true)).toBe('off');
  });
  it('boosts after a wake-up and stands by on Android while check-in is open', () => {
    expect(desiredTrackingMode([mk('a')], { a: { boostUntil: now + 1000 } }, now, 'ios', true)).toBe('boost');
    expect(desiredTrackingMode([mk('a')], {}, now, 'android', true)).toBe('standby');
    expect(desiredTrackingMode([mk('a')], {}, now, 'ios', true)).toBe('off');
  });
});
