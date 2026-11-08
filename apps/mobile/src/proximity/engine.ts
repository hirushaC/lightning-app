import { Platform } from 'react-native';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { ApiError, distanceMeters, type CheckInResultDto, type CheckInTrigger, type MyEventDto } from '@lightning/shared';
import { GEOFENCE_TASK, LOCATION_TASK } from '../config';
import { api, getSession } from '../session';
import { getRegionSignature, isAutoEnabled, loadEvents, loadLocal, saveEvents, setRegionSignature, updateLocal } from '../storage';
import {
  boostUntil,
  desiredTrackingMode,
  isFinal,
  keepTracking,
  regionsFor,
  shouldAttempt,
  type TrackingMode,
} from './policy';

const platform = Platform.OS === 'ios' ? 'ios' : 'android';
const inFlight = new Map<string, Promise<CheckInResultDto | null>>();
let currentMode: TrackingMode | null = null;

function log(...args: unknown[]) {
  if (__DEV__) console.log('[proximity]', ...args);
}

export async function notify(title: string, body: string) {
  try {
    await Notifications.scheduleNotificationAsync({ content: { title, body }, trigger: null });
  } catch {
    // Notifications are best-effort feedback only.
  }
}

/** Fetches the participant's registrations and re-arms monitoring. Safe to call from tasks. */
export async function refreshEvents(): Promise<MyEventDto[]> {
  const { events } = await api<{ events: MyEventDto[] }>('/me/events');
  await saveEvents(events);
  for (const e of events) {
    if (e.checkIn) await updateLocal(e.event.id, (s) => ({ ...s, checkedIn: true, boostUntil: undefined }));
  }
  await syncMonitoring(events);
  return events;
}

export async function permissionsReady() {
  const fg = await Location.getForegroundPermissionsAsync();
  const bg = await Location.getBackgroundPermissionsAsync();
  const precise = fg.android ? fg.android.accuracy === 'fine' : fg.ios ? fg.ios.accuracy !== 'reduced' : fg.granted;
  return { foreground: fg.granted, background: bg.granted, precise };
}

/** Registers OS geofences for upcoming events and starts or stops location updates as needed. */
export async function syncMonitoring(events?: MyEventDto[]) {
  const list = events ?? (await loadEvents());
  const auto = await isAutoEnabled();
  const perms = await permissionsReady();
  const session = await getSession();
  const allowed = auto && perms.background && !!session;

  const regions = allowed ? regionsFor(list, new Date(), platform) : [];
  const geofencing = await Location.hasStartedGeofencingAsync(GEOFENCE_TASK).catch(() => false);
  const signature = JSON.stringify(regions);
  if (regions.length > 0) {
    // Only re-register when the set changed (or monitoring was lost, e.g. after a reboot),
    // so frequent calls from location callbacks do not churn the OS geofences.
    if (!geofencing || signature !== (await getRegionSignature())) {
      await Location.startGeofencingAsync(GEOFENCE_TASK, regions.map((r) => ({ ...r, notifyOnEnter: true, notifyOnExit: true })));
      await setRegionSignature(signature);
    }
  } else if (geofencing) {
    await Location.stopGeofencingAsync(GEOFENCE_TASK);
    await setRegionSignature('');
  }

  const mode = desiredTrackingMode(list, await loadLocal(), Date.now(), platform, allowed);
  await applyTrackingMode(mode);
  log('monitoring', { regions: regions.length, mode });
}

async function applyTrackingMode(mode: TrackingMode) {
  const running = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK).catch(() => false);
  if (mode === 'off') {
    if (running) await Location.stopLocationUpdatesAsync(LOCATION_TASK);
    currentMode = 'off';
    return;
  }
  if (running && currentMode === mode) return;
  const boost = mode === 'boost';
  await Location.startLocationUpdatesAsync(LOCATION_TASK, {
    accuracy: boost ? Location.Accuracy.BestForNavigation : Location.Accuracy.Balanced,
    distanceInterval: boost ? 3 : 25,
    timeInterval: boost ? 5_000 : 30_000,
    pausesUpdatesAutomatically: false,
    activityType: Location.ActivityType.Other,
    showsBackgroundLocationIndicator: true,
    foregroundService: {
      notificationTitle: boost ? 'Checking you in' : 'Ready to check you in',
      notificationBody: boost
        ? 'Lightning is confirming that you are at the venue.'
        : 'Lightning will check you in automatically when you arrive.',
      killServiceOnDestroy: false,
    },
  });
  currentMode = mode;
}

/**
 * Sends one check-in attempt. Duplicate protection on the device: one request in flight per
 * event, and no requests once checked in. The server enforces uniqueness regardless.
 */
export function attemptCheckIn(
  eventId: string,
  trigger: CheckInTrigger,
  fix?: Location.LocationObject,
): Promise<CheckInResultDto | null> {
  const existing = inFlight.get(eventId);
  if (existing) return existing;
  const run = (async () => {
    const local = (await loadLocal())[eventId];
    if (local?.checkedIn && trigger !== 'manual') return null;
    const location = fix ?? (await freshFix());
    if (!location) {
      await updateLocal(eventId, (s) => ({ ...s, boostUntil: Math.max(s.boostUntil ?? 0, Date.now() + 5 * 60_000) }));
      return null;
    }
    await updateLocal(eventId, (s) => ({ ...s, lastAttemptAt: Date.now() }));
    let result: CheckInResultDto;
    try {
      result = await api<CheckInResultDto>(`/me/events/${eventId}/check-in`, {
        method: 'POST',
        body: {
          latitude: location.coords.latitude,
          longitude: location.coords.longitude,
          accuracyM: location.coords.accuracy ?? 9999,
          recordedAt: new Date(location.timestamp).toISOString(),
          mocked: location.mocked ?? false,
          platform,
          trigger,
          clientRequestId: `${eventId}:${location.timestamp}`,
        },
      });
    } catch (err) {
      if (err instanceof ApiError && err.code === 'not_registered') {
        await updateLocal(eventId, (s) => ({ ...s, checkedIn: false, boostUntil: undefined }));
      }
      throw err;
    }
    await recordResult(eventId, trigger, result);
    return result;
  })().finally(() => inFlight.delete(eventId));
  inFlight.set(eventId, run);
  return run;
}

async function recordResult(eventId: string, trigger: CheckInTrigger, result: CheckInResultDto) {
  const events = await loadEvents();
  const event = events.find((e) => e.event.id === eventId);
  const done = result.outcome === 'checked_in' || result.outcome === 'already_checked_in';
  await updateLocal(eventId, (s) => ({
    ...s,
    checkedIn: done || s.checkedIn,
    lastAttempt: { outcome: result.outcome, message: result.message, distanceM: result.distanceM, trigger, at: Date.now() },
    boostUntil: isFinal(result.outcome)
      ? undefined
      : keepTracking(result.outcome) && event
        ? Math.max(s.boostUntil ?? 0, boostUntil(event.event, Date.now()))
        : s.boostUntil,
  }));
  if (done && event) {
    await saveEvents(events.map((e) => (e.event.id === eventId ? { ...e, checkIn: result.checkIn, clan: result.clan, checkInOpen: false } : e)));
  }
  if (result.outcome === 'checked_in' && trigger !== 'manual' && trigger !== 'foreground') {
    await notify(
      `Checked in to ${event?.event.name ?? 'your event'}`,
      result.clan ? `Welcome! Your clan is ${result.clan.name}.` : 'Welcome! Your clan will be shown in the app.',
    );
  }
  await syncMonitoring();
}

/** A fresh high-accuracy fix, bounded so a background wake-up does not run out of time. */
async function freshFix(timeoutMs = 8_000): Promise<Location.LocationObject | null> {
  const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs));
  const fix = Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.BestForNavigation }).catch(() => null);
  return Promise.race([fix, timeout]);
}

export async function handleGeofenceEvent(type: Location.GeofencingEventType, eventId: string) {
  if (type === Location.GeofencingEventType.Enter) {
    const events = await loadEvents();
    const event = events.find((e) => e.event.id === eventId);
    if (!event || event.checkIn) return;
    // Start high-accuracy tracking first: the immediate attempt below usually lands well outside a
    // small check-in radius because the geofence fires at around 100 m or more.
    await updateLocal(eventId, (s) => ({ ...s, boostUntil: Math.max(s.boostUntil ?? 0, boostUntil(event.event, Date.now())) }));
    await syncMonitoring(events);
    await attemptCheckIn(eventId, 'geofence').catch((err) => log('geofence attempt failed', err));
  } else if (type === Location.GeofencingEventType.Exit) {
    await updateLocal(eventId, (s) => ({ ...s, boostUntil: undefined }));
    await syncMonitoring();
  }
}

export async function handleLocationUpdates(locations: Location.LocationObject[]) {
  const latest = locations[locations.length - 1];
  if (!latest) return;
  const events = await loadEvents();
  const local = await loadLocal();
  const now = Date.now();
  for (const e of events) {
    const state = local[e.event.id] ?? {};
    if (e.checkIn || state.checkedIn || e.event.status !== 'active') continue;
    const coords = { latitude: latest.coords.latitude, longitude: latest.coords.longitude, accuracy: latest.coords.accuracy };
    if ((state.boostUntil ?? 0) <= now) {
      // Standby (Android): escalate to boost once inside the wake radius.
      if (distanceMeters(e.event, coords) <= Math.max(e.event.wakeRadiusM, 100)) {
        await updateLocal(e.event.id, (s) => ({ ...s, boostUntil: boostUntil(e.event, now) }));
      }
      continue;
    }
    if (shouldAttempt(e.event, coords, state.lastAttemptAt ?? null, now)) {
      await attemptCheckIn(e.event.id, 'background_tracking', latest).catch((err) => log('tracking attempt failed', err));
    }
  }
  await syncMonitoring(events);
}
