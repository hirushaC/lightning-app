/**
 * Pure decision logic for the proximity engine. No React Native imports, so it is unit tested.
 * None of this is authoritative: the backend re-checks everything. These rules only decide when
 * the device should spend battery and network on an attempt.
 */
import { distanceMeters, osGeofenceRadius, type CheckInOutcome, type MyEventDto } from '@lightning/shared';

export const IOS_MAX_REGIONS = 20;
export const ANDROID_MAX_REGIONS = 100;
/** Register geofences this long before check-in opens, so an early arrival is still noticed. */
export const PRE_OPEN_WINDOW_MS = 2 * 3600_000;
/** How long high-accuracy tracking runs after a wake-up before giving up. */
export const BOOST_DURATION_MS = 20 * 60_000;
/** Minimum spacing between automatic attempts for one event. */
export const MIN_ATTEMPT_INTERVAL_MS = 15_000;

export interface Region {
  identifier: string;
  latitude: number;
  longitude: number;
  radius: number;
}

/** Events worth monitoring: not yet checked in, and check-in open or opening soon. */
export function eventsToMonitor(events: MyEventDto[], now: Date): MyEventDto[] {
  const t = now.getTime();
  return events.filter((e) => {
    if (e.checkIn || e.event.status !== 'active') return false;
    const opens = Date.parse(e.event.checkinOpensAt);
    const closes = Date.parse(e.event.checkinClosesAt);
    return t <= closes && t >= opens - PRE_OPEN_WINDOW_MS;
  });
}

export function regionsFor(events: MyEventDto[], now: Date, platform: 'ios' | 'android'): Region[] {
  const max = platform === 'ios' ? IOS_MAX_REGIONS : ANDROID_MAX_REGIONS;
  return eventsToMonitor(events, now)
    .sort((a, b) => a.event.checkinOpensAt.localeCompare(b.event.checkinOpensAt))
    .slice(0, max)
    .map((e) => ({
      identifier: e.event.id,
      latitude: e.event.latitude,
      longitude: e.event.longitude,
      radius: osGeofenceRadius(e.event.wakeRadiusM),
    }));
}

/**
 * Decides whether a background/foreground fix is worth sending. The server decides the outcome;
 * this only avoids hammering it with fixes that are obviously too far or too imprecise.
 */
export function shouldAttempt(
  event: Pick<MyEventDto['event'], 'latitude' | 'longitude' | 'checkinRadiusM' | 'maxAccuracyM'>,
  fix: { latitude: number; longitude: number; accuracy: number | null },
  lastAttemptAt: number | null,
  now: number,
): boolean {
  if (lastAttemptAt != null && now - lastAttemptAt < MIN_ATTEMPT_INTERVAL_MS) return false;
  const accuracy = fix.accuracy ?? Infinity;
  if (accuracy > event.maxAccuracyM * 2) return false;
  const d = distanceMeters(event, fix);
  // Allow for measurement error so the server sees borderline fixes and logs them.
  return d <= event.checkinRadiusM + Math.max(accuracy, 10);
}

/** Outcomes after which it is worth keeping high-accuracy tracking alive. */
export function keepTracking(outcome: CheckInOutcome): boolean {
  return outcome === 'too_far' || outcome === 'accuracy_too_low' || outcome === 'stale_location' || outcome === 'event_not_open';
}

export function isFinal(outcome: CheckInOutcome): boolean {
  return outcome === 'checked_in' || outcome === 'already_checked_in' || outcome === 'not_registered' || outcome === 'mock_location';
}

/** How long to keep tracking after a wake-up, extended to cover an arrival shortly before opening. */
export function boostUntil(event: Pick<MyEventDto['event'], 'checkinOpensAt' | 'checkinClosesAt'>, now: number): number {
  const opens = Date.parse(event.checkinOpensAt);
  const closes = Date.parse(event.checkinClosesAt);
  const base = Math.max(now, Math.min(opens, now + 30 * 60_000)) + BOOST_DURATION_MS;
  return Math.min(base, closes);
}

export type TrackingMode = 'off' | 'standby' | 'boost';

/**
 * boost: high-accuracy updates after a wake-up near the venue (both platforms).
 * standby: Android only. A low-power location foreground service while check-in is open, because
 * Android does not restart a terminated app for geofence events (see docs/GEOFENCING.md).
 */
export function desiredTrackingMode(
  events: MyEventDto[],
  local: Record<string, { boostUntil?: number; checkedIn?: boolean }>,
  now: number,
  platform: 'ios' | 'android',
  autoEnabled: boolean,
): TrackingMode {
  if (!autoEnabled) return 'off';
  const pending = events.filter((e) => !e.checkIn && !local[e.event.id]?.checkedIn && e.event.status === 'active');
  if (pending.some((e) => (local[e.event.id]?.boostUntil ?? 0) > now)) return 'boost';
  if (platform === 'android') {
    const open = pending.some((e) => now >= Date.parse(e.event.checkinOpensAt) && now <= Date.parse(e.event.checkinClosesAt));
    if (open) return 'standby';
  }
  return 'off';
}
