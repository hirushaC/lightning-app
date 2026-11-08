'use client';

import { useParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useCountUp } from '@/components/glitch';
import { fmtTime } from '@/lib/format';
import { useAttempts, useEvent, useStats } from '@/lib/queries';
import { Badge, Card, Stat } from '@/components/ui';
import { VenueCode } from '@/components/venue-code';

const OUTCOME_LABEL: Record<string, string> = {
  checked_in: 'checked in',
  already_checked_in: 'already in',
  too_far: 'too far',
  accuracy_too_low: 'low accuracy',
  stale_location: 'stale fix',
  mock_location: 'mock location',
  event_not_open: 'not open',
  not_registered: 'not registered',
};

export default function AttendancePage() {
  const { eventId } = useParams<{ eventId: string }>();
  const event = useEvent(eventId);
  const stats = useStats(eventId);
  const attempts = useAttempts(eventId);
  const s = stats.data;
  const pct = s && s.registered ? Math.round((s.checkedIn / s.registered) * 100) : 0;
  const maxClan = Math.max(1, ...(s?.clans.map((c) => c.capacity ?? c.memberCount) ?? [1]));
  const registered = useCountUp(s?.registered);
  const checkedIn = useCountUp(s?.checkedIn);
  const notHere = useCountUp(s ? s.registered - s.checkedIn : undefined);
  const unassigned = useCountUp(s?.unassigned);

  // Rows that appear after the first load are new arrivals: highlight them with the strip.
  const seen = useRef<Set<string> | null>(null);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (!s) return;
    const ids = s.recent.map((r) => r.participantId);
    if (seen.current) {
      const added = ids.filter((id) => !seen.current!.has(id));
      if (added.length) {
        setFresh(new Set(added));
        const t = setTimeout(() => setFresh(new Set()), 2700);
        ids.forEach((id) => seen.current!.add(id));
        return () => clearTimeout(t);
      }
    } else {
      seen.current = new Set(ids);
    }
  }, [s]);

  return (
    <div className="space-y-12">
      <div className="grid grid-cols-2 gap-x-6 gap-y-8 md:grid-cols-4">
        <Stat label="registered" value={s ? registered : '…'} />
        <Stat label="checked in" value={s ? checkedIn : '…'} sub={`${pct}% of registered`} />
        <Stat label="not yet here" value={s ? notHere : '…'} />
        <Stat label="in, no clan" value={s ? unassigned : '…'} sub={s?.unassigned ? 'add clans or raise capacity' : undefined} />
      </div>

      <div className="grid gap-10 lg:grid-cols-2">
        <Card title="clans">
          {s?.clans.length === 0 && <p className="text-sm tracking-[0.08em] text-dim">no clans yet.</p>}
          <ul className="space-y-5">
            {s?.clans.map((c) => (
              <li key={c.id}>
                <div className="flex items-center justify-between gap-3">
                  <span className="keep-case flex items-center gap-2.5 text-lg font-medium tracking-[0.05em]">
                    <span className="dot" style={{ background: c.color }} />
                    {c.name}
                  </span>
                  <span className="tabular-nums tracking-[0.08em] text-dim">
                    {c.memberCount}
                    {c.capacity ? ` / ${c.capacity}` : ''}
                  </span>
                </div>
                <div className="mt-2 h-[3px] overflow-hidden bg-line">
                  <div className="h-full bg-fg transition-[width] duration-700" style={{ width: `${(c.memberCount / maxClan) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="latest arrivals" className="panel-live">
          {s?.recent.length === 0 && <p className="text-sm tracking-[0.08em] text-dim">no check-ins yet.</p>}
          <ul className="rows -mt-2 !border-t-0">
            {s?.recent.map((r) => (
              <li key={r.participantId} className={`flex items-center justify-between gap-3 py-3 ${fresh.has(r.participantId) ? 'arrive' : ''}`}>
                <div className="min-w-0">
                  <div className="keep-case truncate text-[17px] font-medium">{r.fullName}</div>
                  <div className="text-xs tracking-[0.12em] text-dim">
                    {fmtTime(r.checkedInAt)} · {r.method === 'organizer' ? 'manual' : r.method === 'qr' ? 'venue code' : 'proximity'}
                  </div>
                </div>
                {r.clan ? <Badge color={r.clan.color}>{r.clan.name}</Badge> : <Badge>no clan</Badge>}
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <VenueCode eventId={eventId} />

      <Card title="proximity attempts">
        <p className="mb-4 text-xs leading-relaxed tracking-[0.06em] text-dim">
          every location the app sent, including rejected ones · radius {event.data?.checkinRadiusM ?? '…'} m · max accuracy{' '}
          {event.data?.maxAccuracyM ?? '…'} m. use this to tune the radius and verify background behaviour on real devices.
        </p>
        <div className="-mx-2 overflow-x-auto px-2">
          <table className="w-full text-left text-sm">
            <thead className="label">
              <tr className="border-b border-line">
                <th className="py-2 pr-4 font-medium">time</th>
                <th className="py-2 pr-4 font-medium">participant</th>
                <th className="py-2 pr-4 font-medium">outcome</th>
                <th className="py-2 pr-4 font-medium">trigger</th>
                <th className="py-2 pr-4 font-medium">platform</th>
                <th className="py-2 pr-4 text-right font-medium">distance</th>
                <th className="py-2 text-right font-medium">accuracy</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {attempts.data?.map((a) => (
                <tr key={a.id} className="border-b border-line">
                  <td className="whitespace-nowrap py-2.5 pr-4">{fmtTime(a.createdAt)}</td>
                  <td className="keep-case py-2.5 pr-4">{a.participantName ?? 'unknown'}</td>
                  <td className="py-2.5 pr-4">
                    <span className={a.outcome === 'checked_in' ? 'pill pill-on' : ''}>{OUTCOME_LABEL[a.outcome] ?? a.outcome}</span>
                  </td>
                  <td className="py-2.5 pr-4 text-dim">{a.trigger.replace('_', ' ')}</td>
                  <td className="py-2.5 pr-4 text-dim">{a.platform ?? ''}</td>
                  <td className="py-2.5 pr-4 text-right">{a.distanceM == null ? '' : `${a.distanceM.toFixed(1)} m`}</td>
                  <td className="py-2.5 text-right">{a.accuracyM == null ? '' : `${a.accuracyM.toFixed(0)} m`}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {attempts.data?.length === 0 && <p className="py-6 text-center text-sm tracking-[0.12em] text-dim">no attempts yet</p>}
        </div>
      </Card>
    </div>
  );
}
