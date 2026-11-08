import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, Linking, Platform, RefreshControl, ScrollView, View } from 'react-native';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { ApiError, distanceMeters, type MyEventDto } from '@lightning/shared';
import { attemptCheckIn, permissionsReady, syncMonitoring } from '../proximity/engine';
import { shouldAttempt } from '../proximity/policy';
import { api } from '../session';
import { isAutoEnabled, loadLocal, setAutoEnabled, type LocalEventState } from '../storage';
import { Button, Card, H1, Label, P, brand, useTheme } from '../ui';

type Perms = Awaited<ReturnType<typeof permissionsReady>>;

const fmt = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function EventScreen({ eventId, onBack }: { eventId: string; onBack: () => void }) {
  const t = useTheme();
  const [data, setData] = useState<MyEventDto | null>(null);
  const [local, setLocal] = useState<LocalEventState>({});
  const [auto, setAuto] = useState(false);
  const [perms, setPerms] = useState<Perms | null>(null);
  const [live, setLive] = useState<{ distance: number; accuracy: number | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lastAuto = useRef<number | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await api<MyEventDto>(`/me/events/${eventId}`));
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not reach the server.');
    }
    setLocal((await loadLocal())[eventId] ?? {});
    setAuto(await isAutoEnabled());
    setPerms(await permissionsReady());
  }, [eventId]);

  // Refresh on open, every 30 s, and when returning to the app, so organizer changes show up.
  useEffect(() => {
    void load();
    const timer = setInterval(load, 30_000);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && void load());
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [load]);

  const checkedIn = !!data?.checkIn;
  const event = data?.event;

  // Foreground proximity: while this screen is open, watch precisely and attempt when close.
  useEffect(() => {
    if (!event || checkedIn || !perms?.foreground) return;
    let sub: Location.LocationSubscription | null = null;
    let cancelled = false;
    void Location.watchPositionAsync(
      { accuracy: Location.Accuracy.BestForNavigation, distanceInterval: 2, timeInterval: 3_000 },
      (loc) => {
        const coords = { latitude: loc.coords.latitude, longitude: loc.coords.longitude, accuracy: loc.coords.accuracy };
        setLive({ distance: distanceMeters(event, coords), accuracy: loc.coords.accuracy });
        if (data?.checkInOpen && shouldAttempt(event, coords, lastAuto.current, Date.now())) {
          lastAuto.current = Date.now();
          void attemptCheckIn(event.id, 'foreground', loc)
            .then(() => load())
            .catch(() => undefined);
        }
      },
    ).then((s) => (cancelled ? s.remove() : (sub = s)));
    return () => {
      cancelled = true;
      sub?.remove();
    };
  }, [event, checkedIn, perms?.foreground, data?.checkInOpen, load]);

  async function enableAuto() {
    const fg = await Location.requestForegroundPermissionsAsync();
    if (!fg.granted) {
      Alert.alert('Location needed', 'Allow location access to check in at the venue.');
      return;
    }
    const bg = await Location.requestBackgroundPermissionsAsync();
    if (!bg.granted) {
      Alert.alert(
        'Allow "Always" location',
        Platform.OS === 'ios'
          ? 'In Settings, set Location to "Always" and turn on "Precise Location" so Lightning can check you in while the app is closed.'
          : 'In Settings, set Location to "Allow all the time" and turn on "Use precise location" so Lightning can check you in while the app is closed.',
        [{ text: 'Not now' }, { text: 'Open Settings', onPress: () => void Linking.openSettings() }],
      );
    }
    await Notifications.requestPermissionsAsync().catch(() => undefined);
    await setAutoEnabled(true);
    await syncMonitoring();
    await load();
  }

  async function disableAuto() {
    await setAutoEnabled(false);
    await syncMonitoring();
    await load();
  }

  async function checkInNow() {
    if (!event) return;
    setBusy(true);
    try {
      const fg = perms?.foreground ? true : (await Location.requestForegroundPermissionsAsync()).granted;
      if (!fg) return;
      const result = await attemptCheckIn(event.id, 'manual');
      if (!result) Alert.alert('No location yet', 'Could not get a GPS fix. Try again outside or near a window.');
      await load();
    } catch (err) {
      Alert.alert('Check-in failed', err instanceof ApiError ? err.message : 'Could not reach the server.');
    } finally {
      setBusy(false);
    }
  }

  if (!data || !event) {
    return (
      <View style={{ flex: 1, backgroundColor: t.bg, padding: 20, gap: 12, justifyContent: 'center' }}>
        <P muted>{error ?? 'Loading…'}</P>
        <Button title="Back" variant="secondary" onPress={onBack} />
      </View>
    );
  }

  const last = local.lastAttempt;
  return (
    <ScrollView
      style={{ backgroundColor: t.bg }}
      contentContainerStyle={{ padding: 24, gap: 26, paddingBottom: 48 }}
      refreshControl={<RefreshControl refreshing={false} onRefresh={load} tintColor={brand.fg} colors={[brand.bg]} />}
    >
      <View style={{ alignItems: 'flex-start' }}>
        <Button title="‹ events" variant="secondary" onPress={onBack} />
      </View>
      <H1 size={48}>{event.name}</H1>
      {event.venueName && <P muted>{event.venueName}</P>}
      <P muted>
        Check-in {fmt(event.checkinOpensAt)} to {fmt(event.checkinClosesAt)}
      </P>

      <Card title="check-in">
        {checkedIn ? (
          <>
            <H1 size={56}>you're in</H1>
            <P muted>{fmt(data.checkIn!.checkedInAt)}</P>
            {data.clan ? (
              <View style={{ marginTop: 10, marginHorizontal: -18, paddingVertical: 22, paddingHorizontal: 18, backgroundColor: brand.blue, gap: 6 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <View style={{ width: 10, height: 10, borderRadius: 5, borderWidth: 1, borderColor: brand.fg, backgroundColor: data.clan.color }} />
                  <Label>your clan</Label>
                </View>
                <H1 size={60}>{data.clan.name}</H1>
              </View>
            ) : (
              <P muted>your clan will appear here once organizers assign one.</P>
            )}
          </>
        ) : (
          <>
            <H1 size={40}>not in yet</H1>
            <P muted>
              {data.checkInOpen
                ? `Get within ${event.checkinRadiusM} m of the check-in point.`
                : event.status === 'closed'
                  ? 'Check-in for this event has closed.'
                  : 'Check-in is not open right now.'}
            </P>
            {live && (
              <P>
                About {Math.round(live.distance)} m away
                {live.accuracy != null ? ` (GPS ±${Math.round(live.accuracy)} m)` : ''}
              </P>
            )}
            {live?.accuracy != null && live.accuracy > event.maxAccuracyM && (
              <P style={{ color: t.warn }}>GPS signal is weak. Move outdoors or near a window.</P>
            )}
            <Button title="Check in now" onPress={checkInNow} busy={busy} disabled={!data.checkInOpen} />
          </>
        )}
      </Card>

      {!checkedIn && (
        <Card title="automatic check-in">
          {auto ? (
            <>
              <PermRow ok={!!perms?.foreground} label="Location access" />
              <PermRow ok={!!perms?.background} label={Platform.OS === 'ios' ? 'Location set to "Always"' : 'Location "Allow all the time"'} />
              <PermRow ok={!!perms?.precise} label="Precise location" />
              {perms && (!perms.background || !perms.precise) && (
                <Button title="Open Settings" variant="secondary" onPress={() => void Linking.openSettings()} />
              )}
              <P muted>
                {Platform.OS === 'android'
                  ? 'While check-in is open a notification shows that Lightning is ready. Keep battery optimisation off for Lightning so the system does not stop it.'
                  : 'iOS wakes Lightning when you approach the venue, even if the app is closed. Do not disable Background App Refresh.'}
              </P>
              <P muted>Automatic check-in can be delayed or missed by the operating system. If you are at the venue and not checked in, tap "Check in now".</P>
              <Button title="Turn off" variant="secondary" onPress={disableAuto} />
            </>
          ) : (
            <>
              <P muted>
                Lightning can check you in automatically when you arrive. To do that it uses your location in the
                background, including when the app is closed, but only for events you registered for and only while
                check-in is open. Your location is sent to the event server only when you are near the venue.
              </P>
              <Button title="Enable automatic check-in" onPress={enableAuto} />
            </>
          )}
        </Card>
      )}

      {last && (
        <Card title="last attempt">
          <P muted>
            {new Date(last.at).toLocaleTimeString()} · {last.trigger}
            {last.distanceM != null ? ` · ${last.distanceM} m` : ''}
          </P>
          <P>{last.message}</P>
        </Card>
      )}
    </ScrollView>
  );
}

function PermRow({ ok, label }: { ok: boolean; label: string }) {
  const t = useTheme();
  return (
    <P style={{ color: ok ? t.success : t.warn }}>
      {ok ? '✓' : '○'} {label}
    </P>
  );
}
