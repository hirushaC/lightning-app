'use client';

import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { distanceMeters, type CheckInResultDto, type ClanRefDto, type MyEventDto } from '@lightning/shared';
import { api, errorMessage } from '@/lib/api';
import { fmtDateTime, fmtWindow } from '@/lib/format';
import { InstallApp } from '@/components/install-app';
import { useLiveRegistration } from '@/lib/live';
import { Bolt } from '@/components/bolt';
import { GlitchText } from '@/components/glitch';
import { useLightning } from '@/components/lightning';

type Fix = { latitude: number; longitude: number; accuracy: number; timestamp: number };
type Perm = 'unknown' | 'prompt' | 'granted' | 'denied' | 'unsupported';

const toFix = (p: GeolocationPosition): Fix => ({
  latitude: p.coords.latitude,
  longitude: p.coords.longitude,
  accuracy: p.coords.accuracy,
  timestamp: p.timestamp,
});

function currentFix(): Promise<Fix> {
  return new Promise((resolve, reject) =>
    navigator.geolocation.getCurrentPosition((p) => resolve(toFix(p)), reject, {
      enableHighAccuracy: true,
      maximumAge: 0,
      timeout: 10_000,
    }),
  );
}

export default function RunnerEventPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const qc = useQueryClient();
  const strike = useLightning();
  const key = ['me', 'event', eventId];
  const q = useQuery({ queryKey: key, queryFn: () => api<MyEventDto>(`/me/events/${eventId}`), refetchInterval: 60_000 });
  useLiveRegistration(eventId);
  const consent = useQuery({ queryKey: ['me', 'consent'], queryFn: () => api<{ consented: boolean; version: string }>('/me/consent') });
  const data = q.data;
  const event = data?.event;
  const checkedIn = !!data?.checkIn;

  const [perm, setPerm] = useState<Perm>('unknown');
  const [fix, setFixState] = useState<Fix | null>(null);
  const lastFix = useRef<Fix | null>(null);
  const setFix = useCallback((f: Fix) => {
    lastFix.current = f;
    setFixState(f);
    setNow(Date.now());
  }, []);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ text: string; ok: boolean } | null>(null);
  const [shake, setShake] = useState(0);
  const [celebrate, setCelebrate] = useState(0);
  // Re-evaluates how old the last GPS fix is.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 5_000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!('geolocation' in navigator)) return setPerm('unsupported');
    navigator.permissions
      ?.query({ name: 'geolocation' })
      .then((s) => {
        setPerm(s.state as Perm);
        s.onchange = () => setPerm(s.state as Perm);
      })
      .catch(() => setPerm('prompt'));
  }, []);

  // While the page is open and location is allowed, show how far away the runner is.
  useEffect(() => {
    if (perm !== 'granted' || checkedIn || !event) return;
    const id = navigator.geolocation.watchPosition((p) => setFix(toFix(p)), () => undefined, {
      enableHighAccuracy: true,
      maximumAge: 5_000,
    });
    return () => navigator.geolocation.clearWatch(id);
  }, [perm, checkedIn, event, setFix]);

  // Opening the venue QR link (/me/<event>?code=...) checks the runner in with no location needed.
  const code = useSearchParams().get('code');
  const qrTried = useRef<string | null>(null);
  useEffect(() => {
    if (!code || !event || checkedIn || qrTried.current === code) return;
    qrTried.current = code;
    setBusy(true);
    api<CheckInResultDto>(`/me/events/${event.id}/check-in/qr`, { method: 'POST', body: { token: code } })
      .then(async (r) => {
        if (r.outcome === 'checked_in' || r.outcome === 'already_checked_in') {
          strike({ intensity: 1.2, x: 0.5, depth: 0.5 });
          setCelebrate((n) => n + 1);
          await qc.invalidateQueries({ queryKey: ['me'] });
        } else {
          setResult({ text: r.message, ok: false });
        }
      })
      .catch((err) => setResult({ text: errorMessage(err), ok: false }))
      .finally(() => setBusy(false));
  }, [code, event, checkedIn, qc, strike]);

  const checkIn = useCallback(async () => {
    if (!event) return;
    setBusy(true);
    setResult(null);
    try {
      // Prefer a fresh fix; if the browser cannot produce one, a fix from the live watch that is
      // under 30 s old is still accepted (the server rejects anything older than its own limit).
      const recentWatch = lastFix.current && Date.now() - lastFix.current.timestamp < 5_000 ? lastFix.current : null;
      const f = recentWatch ?? await currentFix().catch((err: GeolocationPositionError) => {
        const recent = lastFix.current;
        if (err?.code !== 1 && recent && Date.now() - recent.timestamp < 30_000) return recent;
        throw err;
      });
      setFix(f);
      setPerm('granted');
      const r = await api<CheckInResultDto>(`/me/events/${event.id}/check-in`, {
        method: 'POST',
        body: {
          latitude: f.latitude,
          longitude: f.longitude,
          accuracyM: f.accuracy,
          recordedAt: new Date(f.timestamp).toISOString(),
          platform: 'web',
          trigger: 'manual',
          clientRequestId: `${event.id}:${f.timestamp}`,
        },
      });
      if (r.outcome === 'checked_in' || r.outcome === 'already_checked_in') {
        strike({ intensity: 1.2, x: 0.5, depth: 0.5 });
        setCelebrate((n) => n + 1);
        await qc.invalidateQueries({ queryKey: ['me'] });
      } else {
        const hint =
          r.outcome === 'too_far' && r.distanceM != null
            ? ` you're about ${Math.round(r.distanceM)} m away (gps ±${Math.round(f.accuracy)} m). get within ${event.checkinRadiusM} m.`
            : r.outcome === 'accuracy_too_low'
              ? ` your gps is ±${Math.round(f.accuracy)} m; it needs to be within ${event.maxAccuracyM} m. step outside or near a window.`
              : '';
        setResult({ text: r.message + hint, ok: false });
        setShake((n) => n + 1);
      }
    } catch (err) {
      const geo = err as GeolocationPositionError;
      if (typeof geo?.code === 'number') {
        if (geo.code === 1) setPerm('denied');
        setResult({
          text:
            geo.code === 1
              ? 'location is blocked for this site. allow it in your browser settings, then try again.'
              : 'could not get a gps fix. try again outside or near a window.',
          ok: false,
        });
      } else {
        setResult({ text: errorMessage(err), ok: false });
      }
      setShake((n) => n + 1);
    } finally {
      setBusy(false);
    }
  }, [event, qc, strike, setFix]);

  if (q.isError) {
    return (
      <div className="space-y-6 py-10 text-center">
        <p className="notice">{errorMessage(q.error)}</p>
        <Link href="/me" className="btn">
          back to my runs
        </Link>
      </div>
    );
  }
  if (!data || !event) {
    return (
      <div className="grid place-items-center py-24">
        <Bolt className="h-[50px] w-[28px]" charging />
      </div>
    );
  }

  // Mirror the server's rule exactly (inside the radius, with a precise enough fix) so the screen
  // never invites a tap the server will turn down. A fix older than 20 s is treated as unknown, so
  // a stalled GPS watch can never leave the button stuck.
  const liveFix = fix && now - fix.timestamp < 20_000 ? fix : null;
  const distance = fix ? distanceMeters(event, fix) : null;
  const vague = !!liveFix && liveFix.accuracy > event.maxAccuracyM;
  const tooFar = !!liveFix && !vague && distance != null && distance > event.checkinRadiusM;
  const inRange = !!liveFix && !vague && !tooFar;
  const toGo = distance != null ? Math.max(1, Math.ceil(distance - event.checkinRadiusM)) : null;

  return (
    <div className="space-y-10">
      <div>
        <Link href="/me" className="btn btn-ghost -ml-2">
          ← my runs
        </Link>
        <h1 className="display keep-case mt-3 break-words text-[clamp(44px,11vw,96px)]">
          <GlitchText text={event.name} onMount />
        </h1>
        <p className="mt-3 text-[17px] text-dim">
          <span className="keep-case">{event.venueName ?? 'venue tba'}</span>
          <br />
          check-in {fmtWindow(event.checkinOpensAt, event.checkinClosesAt, event.timezone)}
        </p>
      </div>

      {checkedIn ? (
        <ClanReveal clan={data.clan} at={data.checkIn!.checkedInAt} tz={event.timezone} celebrate={celebrate} />
      ) : (
        <section className="panel space-y-6 text-center">
          <span className="panel-legend">check in</span>
          <h2 className="display text-5xl sm:text-6xl">
            <GlitchText text={data.checkInOpen ? 'not in yet' : event.status === 'closed' ? 'closed' : 'not open yet'} trigger={shake} />
          </h2>

          {data.checkInOpen && consent.data && !consent.data.consented && (
            <div className="space-y-5">
              <p className="text-[17px] leading-relaxed">
                to check you in, we look at where you are when you tap the button. organisers of this run can see it.
              </p>
              <button
                className="btn btn-solid btn-lg w-full"
                onClick={async () => {
                  await api('/me/consent', { method: 'POST', body: { version: consent.data!.version } });
                  await consent.refetch();
                }}
              >
                allow location for check-in
              </button>
              <p className="text-sm leading-relaxed text-dim">
                exact coordinates are erased after 90 days.{' '}
                <Link href="/privacy" className="underline underline-offset-4">
                  how we use location
                </Link>
                . rather not? ask an organiser to check you in, or scan the code at the door.
              </p>
            </div>
          )}

          {data.checkInOpen && (!consent.data || consent.data.consented) && (
            <>
              <div aria-live="polite">
                {distance != null ? (
                  <>
                    <p className="text-6xl font-medium tabular-nums leading-none sm:text-7xl">
                      {distance < 1000 ? Math.round(distance) : (distance / 1000).toFixed(1)}
                      <span className="ml-1 text-2xl">{distance < 1000 ? 'm' : 'km'}</span>
                    </p>
                    <p className="mt-3 text-[17px] font-medium">
                      {vague
                        ? `gps is too vague (±${Math.round(fix!.accuracy)} m). step into the open.`
                        : tooFar
                          ? `${toGo} m to go. get within ${event.checkinRadiusM} m of the start.`
                          : inRange
                            ? "you're in range. tap to check in."
                            : 'checking where you are…'}
                    </p>
                    <p className="mt-1 text-sm text-dim">from the check-in point · gps ±{Math.round(fix!.accuracy)} m</p>
                  </>
                ) : (
                  <p className="text-[17px] leading-relaxed">
                    get within {event.checkinRadiusM} m of the start and tap the button. your location is only used for
                    this check-in.
                  </p>
                )}
              </div>
              {/* Errors sit directly above the button so they are seen without scrolling. */}
              {result && (
                <p role="alert" className="notice bg-ink/40 text-left text-[15px] font-medium">
                  {result.text}
                </p>
              )}
              <button
                key={shake}
                className={`btn btn-lg w-full ${tooFar || vague ? 'btn-quiet btn-wait' : 'btn-solid'} ${shake ? 'shake' : ''}`}
                disabled={busy || tooFar || vague}
                onClick={checkIn}
              >
                {busy ? 'locating…' : tooFar ? 'get closer to check in' : vague ? 'waiting for better gps' : 'check me in'}
              </button>
              <p className="text-sm leading-relaxed text-dim">
                gps playing up? scan the qr code on the organiser&apos;s screen at the door with your phone camera.
              </p>
              {perm === 'denied' && (
                <p className="text-[15px] font-medium">location is blocked for this site. allow it in your browser settings.</p>
              )}
            </>
          )}

          {result && !(data.checkInOpen && (!consent.data || consent.data.consented)) && (
            <p role="alert" className="notice bg-ink/40 text-left text-[15px] font-medium">
              {result.text}
            </p>
          )}
        </section>
      )}

      <InstallApp className="btn btn-quiet mx-auto flex" label="add lightning to your home screen" />
    </div>
  );
}

function ClanReveal({ clan, at, tz, celebrate }: { clan: ClanRefDto | null; at: string; tz: string; celebrate: number }) {
  return (
    <section className="space-y-6">
      <div className="text-center">
        <h2 className="display text-[clamp(64px,18vw,150px)]">
          <GlitchText text="you're in" trigger={celebrate} onMount />
        </h2>
        <p className="mt-3 tracking-[0.04em] text-dim">checked in {fmtDateTime(at, tz)}</p>
      </div>
      {clan ? (
        <div key={celebrate} className="reveal relative overflow-hidden rounded-[4px] border border-fg bg-pacer px-6 py-10 text-center">
          <Bolt className="absolute -right-6 -top-6 h-[180px] w-[100px] opacity-15" />
          <p className="label !text-fg">your clan</p>
          <p className="display keep-case mt-4 break-words text-[clamp(56px,16vw,128px)]">{clan.name}</p>
          <span className="mt-6 inline-flex items-center gap-2 text-sm tracking-[0.16em]">
            <span className="dot !size-4" style={{ background: clan.color }} />
            wear your colours
          </span>
        </div>
      ) : (
        <p className="notice text-center">your clan will appear here as soon as the organisers assign one.</p>
      )}
    </section>
  );
}
