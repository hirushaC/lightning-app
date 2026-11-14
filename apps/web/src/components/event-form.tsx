'use client';

import { useState } from 'react';
import { CLAN_STRATEGIES, EVENT_STATUSES, type EventDto } from '@lightning/shared';
import { fromLocalInput, toLocalInput } from '@/lib/format';
import { Button, Field, Input, Select } from './ui';

export interface EventFormValues {
  name: string;
  description: string | null;
  venueName: string | null;
  latitude: number;
  longitude: number;
  checkinRadiusM: number;
  maxAccuracyM: number;
  wakeRadiusM: number;
  checkinOpensAt: string;
  checkinClosesAt: string;
  status: EventDto['status'];
  clanStrategy: EventDto['clanStrategy'];
  timezone: string;
  allowWebCheckin: boolean;
}

type TextKeys = Exclude<keyof EventFormValues, 'allowWebCheckin'>;

function defaults(event?: EventDto): Record<TextKeys, string> {
  const now = Date.now();
  return {
    name: event?.name ?? '',
    description: event?.description ?? '',
    venueName: event?.venueName ?? '',
    latitude: event ? String(event.latitude) : '',
    longitude: event ? String(event.longitude) : '',
    checkinRadiusM: String(event?.checkinRadiusM ?? 10),
    maxAccuracyM: String(event?.maxAccuracyM ?? 25),
    wakeRadiusM: String(event?.wakeRadiusM ?? 150),
    checkinOpensAt: toLocalInput(event?.checkinOpensAt ?? new Date(now).toISOString()),
    checkinClosesAt: toLocalInput(event?.checkinClosesAt ?? new Date(now + 4 * 3600_000).toISOString()),
    status: event?.status ?? 'draft',
    clanStrategy: event?.clanStrategy ?? 'balanced',
    timezone: event?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
  };
}

export function EventForm({
  event,
  submitLabel,
  onSubmit,
}: {
  event?: EventDto;
  submitLabel: string;
  onSubmit: (v: EventFormValues) => Promise<void>;
}) {
  const [v, setV] = useState(() => defaults(event));
  const [busy, setBusy] = useState(false);
  const [allowWeb, setAllowWeb] = useState(event?.allowWebCheckin ?? true);
  const set = (k: TextKeys) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setV((prev) => ({ ...prev, [k]: e.target.value }));

  function useMyLocation() {
    navigator.geolocation?.getCurrentPosition(
      (pos) =>
        setV((prev) => ({
          ...prev,
          latitude: pos.coords.latitude.toFixed(6),
          longitude: pos.coords.longitude.toFixed(6),
        })),
      () => alert('Could not read your location'),
      { enableHighAccuracy: true },
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await onSubmit({
        name: v.name,
        description: v.description || null,
        venueName: v.venueName || null,
        latitude: Number(v.latitude),
        longitude: Number(v.longitude),
        checkinRadiusM: Number(v.checkinRadiusM),
        maxAccuracyM: Number(v.maxAccuracyM),
        wakeRadiusM: Number(v.wakeRadiusM),
        checkinOpensAt: fromLocalInput(v.checkinOpensAt),
        checkinClosesAt: fromLocalInput(v.checkinClosesAt),
        status: v.status as EventFormValues['status'],
        clanStrategy: v.clanStrategy as EventFormValues['clanStrategy'],
        timezone: v.timezone,
        allowWebCheckin: allowWeb,
      });
    } finally {
      setBusy(false);
    }
  }

  const radius = Number(v.checkinRadiusM);
  const accuracy = Number(v.maxAccuracyM);

  return (
    <form onSubmit={submit} className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
      <Field label="name">
        <Input required className="keep-case" value={v.name} onChange={set('name')} />
      </Field>
      <Field label="venue name">
        <Input value={v.venueName} onChange={set('venueName')} />
      </Field>
      <div className="sm:col-span-2">
        <Field label="description">
          <Input value={v.description} onChange={set('description')} />
        </Field>
      </div>
      <Field label="venue latitude">
        <Input required type="number" step="any" min={-90} max={90} value={v.latitude} onChange={set('latitude')} />
      </Field>
      <Field
        label="venue longitude"
        hint={
          <button type="button" className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-fg" onClick={useMyLocation}>
            use my current location
          </button>
        }
      >
        <Input required type="number" step="any" min={-180} max={180} value={v.longitude} onChange={set('longitude')} />
      </Field>
      <Field label="check-in distance (m)" hint="how close to the start a runner must be to check in.">
        <Input required type="number" min={5} max={5000} value={v.checkinRadiusM} onChange={set('checkinRadiusM')} />
      </Field>
      <Field label="event time zone" hint="times are shown to everyone in this zone.">
        <Input required className="keep-case" value={v.timezone} onChange={set('timezone')} />
      </Field>
      <Field label="check-in opens (your time)">
        <Input required type="datetime-local" value={v.checkinOpensAt} onChange={set('checkinOpensAt')} />
      </Field>
      <Field label="check-in closes (your time)">
        <Input required type="datetime-local" value={v.checkinClosesAt} onChange={set('checkinClosesAt')} />
      </Field>
      <Field label="status" hint="runners only see active and closed events. check-in works only while active.">
        <Select value={v.status} onChange={set('status')}>
          {EVENT_STATUSES.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </Select>
      </Field>
      <Field label="clan assignment">
        <Select value={v.clanStrategy} onChange={set('clanStrategy')}>
          {CLAN_STRATEGIES.map((s) => (
            <option key={s} value={s}>
              {s === 'balanced' ? 'balanced (smallest clan first)' : 'random (among clans with space)'}
            </option>
          ))}
        </Select>
      </Field>
      {/* Settings most organisers never need to touch. */}
      <details className="group sm:col-span-2">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-[15px] font-medium underline underline-offset-4 [&::-webkit-details-marker]:hidden">
          advanced location settings <span aria-hidden className="transition-transform group-open:rotate-45">+</span>
        </summary>
        <div className="mt-4 grid gap-x-8 gap-y-6 sm:grid-cols-2">
          <Field label="gps accuracy needed (m)" hint="a phone's location must be at least this precise, or the check-in is turned down.">
            <Input required type="number" min={5} max={500} value={v.maxAccuracyM} onChange={set('maxAccuracyM')} />
          </Field>
          <Field label="phone app wake-up distance (m)" hint="how far out the phone app starts watching for arrival. phones do not allow less than 100 m.">
            <Input required type="number" min={100} max={5000} value={v.wakeRadiusM} onChange={set('wakeRadiusM')} />
          </Field>
        </div>
      </details>
      <label className="flex items-start gap-3 sm:col-span-2">
        <input type="checkbox" className="mt-1 size-5 accent-[var(--color-fg)]" checked={allowWeb} onChange={(e) => setAllowWeb(e.target.checked)} />
        <span>
          <span className="label block">allow check-in from the web</span>
          <span className="block text-sm leading-relaxed tracking-[0.04em] text-dim">
            browser locations can be faked, so web check-ins are flagged for you to review. switch this off to accept only the
            phone app and the venue code.
          </span>
        </span>
      </label>
      {radius > 0 && accuracy > 0 && radius < 30 && (
        <p className="notice text-sm sm:col-span-2">
          {radius} m is about as precise as phone gps gets, and less indoors. some runners will need the door qr or a
          check-in by hand. try it at the venue with real phones before the day.
        </p>
      )}
      <div className="sm:col-span-2">
        <Button type="submit" variant="solid" disabled={busy}>
          {busy ? 'saving…' : submitLabel}
        </Button>
      </div>
    </form>
  );
}
