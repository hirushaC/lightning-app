'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { MyEventDto } from '@lightning/shared';
import { api, errorMessage } from '@/lib/api';
import { fmtDateTime } from '@/lib/format';
import { InstallApp } from '@/components/install-app';
import { useMe } from '@/lib/queries';
import { Badge } from '@/components/ui';
import { GlitchText } from '@/components/glitch';

function MyData() {
  const router = useRouter();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function download() {
    setBusy(true);
    setError(null);
    try {
      const data = await api<unknown>('/me/data');
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'my-lightning-data.json';
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!confirm('Delete your account and anonymise your registrations? This cannot be undone.')) return;
    setBusy(true);
    setError(null);
    try {
      await api('/me', { method: 'DELETE' });
      qc.clear();
      router.replace('/login');
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <section className="panel space-y-4">
      <span className="panel-legend">my data</span>
      <p className="text-sm leading-relaxed tracking-[0.04em] text-dim">
        download a copy of everything we hold about you, or delete your account. deleting anonymises your registrations; event
        totals stay.
      </p>
      <div className="flex flex-wrap gap-3">
        <button className="btn btn-quiet btn-sm" disabled={busy} onClick={download}>
          download my data
        </button>
        <button className="btn btn-danger btn-sm" disabled={busy} onClick={remove}>
          delete my account…
        </button>
      </div>
      {error && <p role="alert" className="text-sm font-medium">{error}</p>}
    </section>
  );
}

export default function RunnerHome() {
  const me = useMe();
  const events = useQuery({
    queryKey: ['me', 'events'],
    queryFn: () => api<{ events: MyEventDto[] }>('/me/events').then((r) => r.events),
    refetchInterval: 60_000,
  });
  const first = events.data?.[0]?.participant.fullName.split(' ')[0];

  return (
    <div className="space-y-10">
      <div>
        <p className="heading text-sm">{first ? `hey ${first}` : 'hey runner'}</p>
        <h1 className="display mt-3 text-[clamp(56px,15vw,120px)]">
          <GlitchText text="your runs" onMount />
        </h1>
        <p className="keep-case mt-3 text-sm tracking-[0.04em] text-dim">{me.data?.email}</p>
      </div>

      {events.isLoading && <p className="heading text-center text-sm">loading</p>}
      {events.data?.length === 0 && (
        <p className="notice">
          no events are linked to this email yet. if you registered with a different address, sign in with that one.
        </p>
      )}

      {!!events.data?.length && (
        <ul className="rows">
          {events.data.map((e) => (
            <li key={e.event.id} className="strip">
              {/* The full title always shows; the status sits under it instead of squeezing it. */}
              <Link href={`/me/${e.event.id}`} className="block px-1 py-5">
                <span className="keep-case block text-[22px] font-medium leading-tight">{e.event.name}</span>
                <span className="mt-1 block text-[15px] text-dim">
                  <span className="keep-case">{e.event.venueName ?? 'venue tba'}</span> · {fmtDateTime(e.event.checkinOpensAt, e.event.timezone)}
                </span>
                <span className="mt-3 flex items-center gap-3">
                  {e.checkIn ? (
                    <Badge color={e.clan?.color}>
                      <span aria-hidden>✓</span> {e.clan ? `in · ${e.clan.name}` : 'checked in'}
                    </Badge>
                  ) : e.checkInOpen ? (
                    <Badge on>check-in open · tap to check in</Badge>
                  ) : (
                    <Badge>{e.event.status === 'closed' ? 'closed' : 'not open yet'}</Badge>
                  )}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <InstallApp className="btn btn-quiet mx-auto flex" label="add lightning to your home screen" />

      <MyData />
    </div>
  );
}
