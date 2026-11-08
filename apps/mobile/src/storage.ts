import AsyncStorage from '@react-native-async-storage/async-storage';
import type { CheckInOutcome, MyEventDto } from '@lightning/shared';

/**
 * Small persisted state shared by the UI and the headless background tasks.
 * Nothing here is authoritative; the server is. It exists so a task woken by the OS can act
 * without first fetching, and so the UI can show what happened while it was closed.
 */
const EVENTS_KEY = 'lightning:events';
const LOCAL_KEY = 'lightning:local';
const AUTO_KEY = 'lightning:auto-enabled';
const REGIONS_KEY = 'lightning:regions';

export interface LastAttempt {
  outcome: CheckInOutcome;
  message: string;
  distanceM: number | null;
  trigger: string;
  at: number;
}

export interface LocalEventState {
  lastAttempt?: LastAttempt;
  lastAttemptAt?: number;
  /** Epoch ms until which high-accuracy tracking may run for this event. */
  boostUntil?: number;
  checkedIn?: boolean;
}

async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export const loadEvents = () => readJson<MyEventDto[]>(EVENTS_KEY, []);
export const saveEvents = (events: MyEventDto[]) => AsyncStorage.setItem(EVENTS_KEY, JSON.stringify(events));

export const loadLocal = () => readJson<Record<string, LocalEventState>>(LOCAL_KEY, {});

let writeChain: Promise<unknown> = Promise.resolve();
/** Serialised read-modify-write so concurrent task callbacks do not clobber each other. */
export function updateLocal(eventId: string, patch: (s: LocalEventState) => LocalEventState) {
  const next = writeChain.then(async () => {
    const all = await loadLocal();
    all[eventId] = patch(all[eventId] ?? {});
    await AsyncStorage.setItem(LOCAL_KEY, JSON.stringify(all));
    return all[eventId]!;
  });
  writeChain = next.catch(() => undefined);
  return next;
}

export const isAutoEnabled = async () => (await AsyncStorage.getItem(AUTO_KEY)) === '1';
export const setAutoEnabled = (on: boolean) => AsyncStorage.setItem(AUTO_KEY, on ? '1' : '0');

export const getRegionSignature = async () => (await AsyncStorage.getItem(REGIONS_KEY)) ?? '';
export const setRegionSignature = (sig: string) => AsyncStorage.setItem(REGIONS_KEY, sig);

export async function clearAll() {
  await AsyncStorage.multiRemove([EVENTS_KEY, LOCAL_KEY, AUTO_KEY, REGIONS_KEY]);
}
